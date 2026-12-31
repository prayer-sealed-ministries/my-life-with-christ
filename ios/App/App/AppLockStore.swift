import CryptoKit
import Foundation
import Security

/**
 Where App Lock keeps its secret on iPhone, which is to say: in the Keychain.

 WHAT IS STORED

 Two Keychain items, both `kSecAttrAccessibleWhenUnlockedThisDeviceOnly`:

   - the key, 32 random bytes, used only to compute an HMAC;
   - the state, one JSON blob holding a per-install random salt, the verifier
     HMAC-SHA256(key, salt ‖ pin), the timeout, and the attempt penalty.

 WHY A KEY IN THE KEYCHAIN, AND WHAT THAT IS NOT

 A six-digit PIN is about twenty bits. No password hash makes a million
 guesses a long wait for somebody holding the file. What helps is making the
 file useless on its own, and that is what the key does: it never appears in
 an iCloud or iTunes backup, never syncs to another device, and is readable
 only by this application on this phone while the phone is unlocked.

 It is honestly weaker than the Android side in one respect, and the
 difference is written here rather than papered over. Android's HMAC key is
 generated inside the Keystore and cannot be read out of it even by this app.
 iOS has no equivalent for a symmetric HMAC key: the Secure Enclave holds
 elliptic-curve keys, not HMAC keys, so this key is ordinary bytes protected
 by the Keychain's own class key. Somebody who extracts the app's Keychain
 contents from an unlocked, compromised phone could test PINs offline; nobody
 with only a backup, or with the device locked, can.

 On the device itself, guessing is bounded by the attempt penalty, which is
 decided by `src/app/lock-policy.ts` and persisted here so that force-quitting
 the app does not shed it.

 WHAT THIS IS NOT

 It is not encryption of the journal. The SQLite database is exactly as
 readable as it was before App Lock existed. This controls access through the
 application's own screens and claims nothing further.

 WHY NOTHING IS IN UserDefaults

 Defaults are carried into iCloud and device-to-device transfers. The key is
 not, because it cannot be. A restored phone that believed App Lock was on
 while the key that could satisfy it had stayed behind would be a journal that
 restores and can never be opened — so "enabled" is read from the presence of
 the state item itself, which travels with the key or not at all.
 */
enum AppLockStore {

    // MARK: - Keychain identity

    private static let service = "org.prayersealed.mylifewithchrist.applock"
    private static let keyAccount = "hmac-key"
    private static let stateAccount = "state"

    // MARK: - The persisted shape

    struct State: Codable {
        var saltB64: String
        var verifierB64: String
        var timeoutMs: Int
        var failures: Int
        /// Milliseconds since boot at the last wrong PIN, or -1 if never.
        var lastFailureElapsedMs: Int
        /// Which boot that reading belongs to, or nil if never.
        var lastFailureBootId: String?
    }

    enum StoreError: Error {
        case keychain(OSStatus)
        case malformed
    }

    // MARK: - The clock

    /**
     Milliseconds since the device booted, sleep included.

     `mach_continuous_time` rather than `mach_absolute_time`: the second stops
     while the phone sleeps, and a timeout that paused overnight would hand
     back an unlocked journal in the morning. This is the counterpart of
     Android's `SystemClock.elapsedRealtime`.
     */
    static func elapsedMs() -> Int {
        var timebase = mach_timebase_info_data_t()
        mach_timebase_info(&timebase)
        let ticks = mach_continuous_time()
        let nanos = ticks * UInt64(timebase.numer) / UInt64(timebase.denom)
        return Int(nanos / 1_000_000)
    }

    /**
     An identifier for this boot.

     A reading from before a restart cannot be compared with one after it, so
     every stored reading carries the boot it belongs to. `kern.boottime` is
     stable within a boot; the seconds are divided to absorb the small drift a
     clock adjustment introduces. An unrecognised boot is treated by the policy
     as "assume the worst", so drift costs a needless wait rather than a free
     unlock.
     */
    static func bootId() -> String {
        var boottime = timeval()
        var size = MemoryLayout<timeval>.stride
        var mib: [Int32] = [CTL_KERN, KERN_BOOTTIME]
        if sysctl(&mib, 2, &boottime, &size, nil, 0) != 0 { return "unknown" }
        return String(Int(boottime.tv_sec) / 10)
    }

    // MARK: - Reading and writing

    /**
     Is there a PIN to satisfy?

     Read from the verifier rather than from the item's presence: a timeout
     can be chosen before App Lock is switched on, and a record holding only
     a timeout must never read as a lock nobody can open.
     */
    static func isEnabled() -> Bool {
        // `try?` on a throwing call that already returns an optional flattens
        // to one level, so this is a State and not a State??.
        guard let state = try? load() else { return false }
        return !state.saltB64.isEmpty && !state.verifierB64.isEmpty
    }

    static func load() throws -> State? {
        guard let data = try read(account: stateAccount) else { return nil }
        guard let state = try? JSONDecoder().decode(State.self, from: data) else {
            throw StoreError.malformed
        }
        return state
    }

    static func save(_ state: State) throws {
        let data = try JSONEncoder().encode(state)
        try write(account: stateAccount, data: data)
    }

    // MARK: - The PIN

    /**
     Set or replace the PIN.

     The caller is responsible for having authorised the change; this writes
     what it is told. Salt and verifier go into one Keychain item, so a crash
     between them cannot leave a salt from one PIN beside a verifier from
     another — which would lock the owner out for good.
     */
    static func setPin(_ pin: String, keepingTimeout timeoutMs: Int) throws {
        var salt = Data(count: 16)
        let generated = salt.withUnsafeMutableBytes { raw -> OSStatus in
            SecRandomCopyBytes(kSecRandomDefault, 16, raw.baseAddress!)
        }
        guard generated == errSecSuccess else { throw StoreError.keychain(generated) }

        let verifier = try mac(salt: salt, pin: pin)
        try save(State(
            saltB64: salt.base64EncodedString(),
            verifierB64: verifier.base64EncodedString(),
            timeoutMs: timeoutMs,
            failures: 0,
            lastFailureElapsedMs: -1,
            lastFailureBootId: nil
        ))
    }

    /// Constant-time check of a candidate PIN. Does not touch failure counts.
    static func verify(_ pin: String) throws -> Bool {
        guard isEnabled(),
              let state = try load(),
              let salt = Data(base64Encoded: state.saltB64),
              let expected = Data(base64Encoded: state.verifierB64),
              !salt.isEmpty, !expected.isEmpty else { return false }
        // Recomputes the code over the same message and compares it with the
        // stored one in constant time. `==` on Data is not guaranteed to be,
        // and a comparison that returns early leaks how much of a guess was
        // right.
        return HMAC<SHA256>.isValidAuthenticationCode(
            expected,
            authenticating: salt + Data(pin.utf8),
            using: SymmetricKey(data: try key())
        )
    }

    static func recordFailure() throws {
        guard var state = try load() else { return }
        state.failures += 1
        state.lastFailureElapsedMs = elapsedMs()
        state.lastFailureBootId = bootId()
        try save(state)
    }

    static func clearFailures() throws {
        guard var state = try load() else { return }
        state.failures = 0
        state.lastFailureElapsedMs = -1
        state.lastFailureBootId = nil
        try save(state)
    }

    /// Remembered even before a PIN exists, so choosing one order or the
    /// other in Settings cannot lose the choice.
    static func setTimeout(_ ms: Int) throws {
        if var state = try load() {
            state.timeoutMs = ms
            try save(state)
            return
        }
        try save(State(
            saltB64: "",
            verifierB64: "",
            timeoutMs: ms,
            failures: 0,
            lastFailureElapsedMs: -1,
            lastFailureBootId: nil
        ))
    }

    /**
     Forget everything, including the key.

     Deleting the key matters: leaving it behind would mean a later enable
     reused it, and the point of per-install randomness is that two installs of
     this app share nothing.
     */
    static func clearAll() throws {
        try delete(account: stateAccount)
        try delete(account: keyAccount)
    }

    // MARK: - The key

    private static func mac(salt: Data, pin: String) throws -> Data {
        let secret = SymmetricKey(data: try key())
        let code = HMAC<SHA256>.authenticationCode(for: salt + Data(pin.utf8), using: secret)
        return Data(code)
    }

    /// Created once per install, and never regenerated while state exists.
    private static func key() throws -> Data {
        if let existing = try read(account: keyAccount), existing.count == 32 { return existing }
        var fresh = Data(count: 32)
        let generated = fresh.withUnsafeMutableBytes { raw -> OSStatus in
            SecRandomCopyBytes(kSecRandomDefault, 32, raw.baseAddress!)
        }
        guard generated == errSecSuccess else { throw StoreError.keychain(generated) }
        try write(account: keyAccount, data: fresh)
        return fresh
    }

    // MARK: - Keychain plumbing

    private static func query(account: String) -> [String: Any] {
        [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: account,
        ]
    }

    private static func read(account: String) throws -> Data? {
        var request = query(account: account)
        request[kSecReturnData as String] = true
        request[kSecMatchLimit as String] = kSecMatchLimitOne
        var item: CFTypeRef?
        let status = SecItemCopyMatching(request as CFDictionary, &item)
        if status == errSecItemNotFound { return nil }
        guard status == errSecSuccess, let data = item as? Data else {
            throw StoreError.keychain(status)
        }
        return data
    }

    private static func write(account: String, data: Data) throws {
        let request = query(account: account)
        let attributes: [String: Any] = [
            kSecValueData as String: data,
            // Never in a backup, never on another device, never while locked.
            kSecAttrAccessible as String: kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
        ]
        let updated = SecItemUpdate(request as CFDictionary, attributes as CFDictionary)
        if updated == errSecSuccess { return }
        if updated != errSecItemNotFound { throw StoreError.keychain(updated) }

        var insert = request
        insert[kSecValueData as String] = data
        insert[kSecAttrAccessible as String] = kSecAttrAccessibleWhenUnlockedThisDeviceOnly
        let added = SecItemAdd(insert as CFDictionary, nil)
        guard added == errSecSuccess else { throw StoreError.keychain(added) }
    }

    private static func delete(account: String) throws {
        let status = SecItemDelete(query(account: account) as CFDictionary)
        guard status == errSecSuccess || status == errSecItemNotFound else {
            throw StoreError.keychain(status)
        }
    }
}
