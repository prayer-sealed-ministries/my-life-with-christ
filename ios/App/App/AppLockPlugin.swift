import Capacitor
import Foundation
import LocalAuthentication
import UIKit

/**
 App Lock, on the iPhone side.

 The same bargain as Android, method for method, so that one journal behaves
 one way: the PIN never crosses this boundary in a form the web layer could
 store. It arrives as a string to be checked or set, and what comes back is a
 yes or a no. The verifier, the salt, the key and the attempt penalty all stay
 here, in `AppLockStore`.

 AUTHORISATION IS ENFORCED HERE, NOT IN THE VIEW

 Changing or removing a PIN requires proof: either the current PIN, or a
 device-owner authentication that this plugin itself conducted moments ago. A
 view that simply asked nicely would be one `evaluateJavascript` away from
 being asked nicely by something else, and an already-unlocked session is not
 proof — an unattended phone is exactly the case this is for.

 WHAT IPHONE ADDS, AND WHY

 Face ID and Touch ID. On Android the device credential is a way back in after
 a forgotten PIN; here it is also the ordinary way in, because that is what an
 iPhone owner expects of an app that locks. `LAPolicy.deviceOwnerAuthentication`
 covers all three — Face ID, Touch ID and the passcode — and falls back among
 them by itself, so a failed face does not become a locked journal.

 A FORGOTTEN PIN MUST NEVER TRAP THE JOURNAL

 So App Lock refuses to switch on where there is no device passcode: without
 one there is no Face ID, no Touch ID and no recovery, and a forgotten PIN
 would mean a journal nobody could open. The honest answer is to say that up
 front rather than to accept the PIN and discover it later. Nothing here ever
 erases an entry — not after any number of wrong guesses, not on reset. The
 only thing a reset replaces is the PIN.
 */
@objc(AppLockPlugin)
public class AppLockPlugin: CAPPlugin, CAPBridgedPlugin {
    public let identifier = "AppLockPlugin"
    public let jsName = "AppLock"
    public let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "getState", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "now", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "verifyPin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setPin", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "disable", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setTimeout", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "authenticateDeviceCredential", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "unlockWithDeviceOwner", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "setRecentsPrivacy", returnType: CAPPluginReturnPromise),
    ]

    /**
     How long a successful device-owner authentication stays usable.

     Short, and single use: it carries somebody from "I proved who I am" to
     "here is my new PIN" across one dialog, and is not a standing permission
     left lying around.
     */
    private static let recoveryGrantMs = 60_000

    private var recoveryGrantedAtElapsed = -1
    private var recoveryGrantedBoot: String?

    // MARK: - State

    @objc func getState(_ call: CAPPluginCall) {
        let state = try? AppLockStore.load()
        call.resolve([
            "enabled": AppLockStore.isEnabled(),
            "timeoutMs": state?.timeoutMs ?? 0,
            "failures": state?.failures ?? 0,
            "lastFailureElapsedMs": state?.lastFailureElapsedMs ?? -1,
            "lastFailureBootId": state?.lastFailureBootId ?? NSNull(),
            "recoveryAvailable": Self.deviceOwnerAvailable(),
            "deviceOwnerName": Self.deviceOwnerName() ?? NSNull(),
            "elapsedMs": AppLockStore.elapsedMs(),
            "bootId": AppLockStore.bootId(),
        ])
    }

    /**
     The monotonic clock, for the timeout decision.

     Wall-clock time is not usable here: changing the system clock would
     otherwise be a way to make a fifteen-minute grace period never expire.
     */
    @objc func now(_ call: CAPPluginCall) {
        call.resolve(["elapsedMs": AppLockStore.elapsedMs(), "bootId": AppLockStore.bootId()])
    }

    // MARK: - Verifying

    @objc func verifyPin(_ call: CAPPluginCall) {
        let pin = call.getString("pin") ?? ""

        guard AppLockStore.isEnabled() else {
            call.resolve(["ok": false, "reason": "not-enabled"])
            return
        }

        do {
            let ok = try !pin.isEmpty && AppLockStore.verify(pin)
            if ok {
                try AppLockStore.clearFailures()
            } else {
                try AppLockStore.recordFailure()
            }
            let state = try AppLockStore.load()
            call.resolve([
                "ok": ok,
                "failures": state?.failures ?? 0,
                "lastFailureElapsedMs": state?.lastFailureElapsedMs ?? -1,
                "lastFailureBootId": state?.lastFailureBootId ?? NSNull(),
                "elapsedMs": AppLockStore.elapsedMs(),
                "bootId": AppLockStore.bootId(),
            ])
        } catch {
            // A verifier that cannot be computed must not read as a correct
            // PIN. It also must not read as a wrong one and burn an attempt.
            call.reject("App Lock could not check that PIN.")
        }
    }

    // MARK: - Setting

    /**
     Turn App Lock on, or replace the PIN.

     Replacing requires the current PIN or a fresh device-owner grant. Turning
     it on for the first time requires neither, because there is nothing yet to
     protect — but it does require that this phone HAS a passcode, so that a
     forgotten PIN has a way back.
     */
    @objc func setPin(_ call: CAPPluginCall) {
        let pin = call.getString("pin") ?? ""
        guard pin.count >= 6, pin.count <= 12, pin.allSatisfy({ $0.isNumber }) else {
            call.reject("That PIN does not meet the rules.")
            return
        }

        let alreadyOn = AppLockStore.isEnabled()
        if !alreadyOn && !Self.deviceOwnerAvailable() {
            call.reject(
                "App Lock needs a passcode on this iPhone. Without one there is no Face ID, "
                + "no Touch ID and no way back in if you forget your PIN."
            )
            return
        }
        if alreadyOn && !authorised(call.getString("currentPin")) {
            call.reject("App Lock could not confirm it was you.")
            return
        }

        do {
            let timeout = (try? AppLockStore.load())?.timeoutMs ?? 0
            try AppLockStore.setPin(pin, keepingTimeout: timeout)
            consumeRecoveryGrant()
            call.resolve(["ok": true])
        } catch {
            call.reject("App Lock could not be set up on this device.")
        }
    }

    @objc func disable(_ call: CAPPluginCall) {
        if AppLockStore.isEnabled() && !authorised(call.getString("currentPin")) {
            call.reject("App Lock could not confirm it was you.")
            return
        }
        do {
            try AppLockStore.clearAll()
            consumeRecoveryGrant()
            call.resolve(["ok": true])
        } catch {
            call.reject("App Lock could not be disabled on this device.")
        }
    }

    @objc func setTimeout(_ call: CAPPluginCall) {
        let ms = call.getInt("timeoutMs") ?? 0
        do {
            try AppLockStore.setTimeout(ms)
            call.resolve()
        } catch {
            call.reject("App Lock could not save that timeout.")
        }
    }

    /**
     Is this call allowed to change the lock?

     Two acceptable proofs and no third. In particular there is no "the session
     is unlocked, so it must be them" branch.
     */
    private func authorised(_ currentPin: String?) -> Bool {
        if let pin = currentPin, !pin.isEmpty, (try? AppLockStore.verify(pin)) == true { return true }
        return hasRecoveryGrant()
    }

    // MARK: - The device's owner

    /**
     Recovery is the device's own owner check, and nothing else.

     No secret question, no e-mail, no master PIN, no "forgot?" that simply
     switches the lock off. Somebody who can unlock this iPhone can reset the
     app's PIN; somebody who cannot, cannot. The journal is never erased either
     way.
     */
    @objc func authenticateDeviceCredential(_ call: CAPPluginCall) {
        evaluateOwner(
            reason: "Confirm it is you, to reset your App Lock PIN.",
            call: call,
            grantsRecovery: true
        )
    }

    /// The ordinary way in on an iPhone: Face ID, Touch ID, or the passcode.
    @objc func unlockWithDeviceOwner(_ call: CAPPluginCall) {
        guard AppLockStore.isEnabled() else {
            call.resolve(["ok": false])
            return
        }
        evaluateOwner(
            reason: "Unlock your journal.",
            call: call,
            grantsRecovery: false
        )
    }

    private func evaluateOwner(reason: String, call: CAPPluginCall, grantsRecovery: Bool) {
        let context = LAContext()
        var problem: NSError?
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &problem) else {
            call.reject("This iPhone has no passcode set up.")
            return
        }
        context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: reason) { ok, _ in
            DispatchQueue.main.async {
                if ok && grantsRecovery {
                    self.recoveryGrantedAtElapsed = AppLockStore.elapsedMs()
                    self.recoveryGrantedBoot = AppLockStore.bootId()
                }
                call.resolve(["ok": ok])
            }
        }
    }

    private static func deviceOwnerAvailable() -> Bool {
        LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
    }

    /**
     What to call it on the button, in the words this phone uses.

     The view must not decide this: "Use Face ID" on a Touch ID phone is wrong,
     and branching on the platform inside a view is exactly what the platform
     boundary forbids. So the name travels with the state.
     */
    private static func deviceOwnerName() -> String? {
        let context = LAContext()
        guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: nil) else { return nil }
        // `biometryType` is only populated after a canEvaluatePolicy call, and
        // reads `.none` when biometrics are unavailable or not enrolled — in
        // which case the passcode is still a way in.
        switch context.biometryType {
        case .faceID: return "Face ID"
        case .touchID: return "Touch ID"
        default: return "your passcode"
        }
    }

    private func hasRecoveryGrant() -> Bool {
        guard recoveryGrantedAtElapsed >= 0, recoveryGrantedBoot == AppLockStore.bootId() else {
            return false
        }
        let since = AppLockStore.elapsedMs() - recoveryGrantedAtElapsed
        return since >= 0 && since <= Self.recoveryGrantMs
    }

    private func consumeRecoveryGrant() {
        recoveryGrantedAtElapsed = -1
        recoveryGrantedBoot = nil
    }

    // MARK: - The app switcher

    /**
     Keep the journal out of the app switcher while App Lock is on.

     iOS photographs an app as it goes to the background, and that picture is
     what the switcher shows. There is no flag to turn it off, so the app is
     covered before the photograph is taken: a plain opaque view with the
     product's name, added on `willResignActive` and removed on
     `didBecomeActive`.

     Screenshots the reader takes themselves still work, which is the behaviour
     to want — this hides the journal from somebody flicking through open apps,
     not from its owner.
     */
    @objc func setRecentsPrivacy(_ call: CAPPluginCall) {
        let enabled = call.getBool("enabled") ?? false
        DispatchQueue.main.async {
            RecentsPrivacy.shared.setEnabled(enabled)
            call.resolve()
        }
    }
}

/// The cover, and the two notifications that put it up and take it down.
final class RecentsPrivacy {
    static let shared = RecentsPrivacy()

    private var cover: UIView?
    private var observing = false
    private var enabled = false

    private init() {}

    func setEnabled(_ on: Bool) {
        enabled = on
        if on {
            startObserving()
        } else {
            hide()
        }
    }

    private func startObserving() {
        guard !observing else { return }
        observing = true
        let centre = NotificationCenter.default
        centre.addObserver(
            self, selector: #selector(show),
            name: UIApplication.willResignActiveNotification, object: nil
        )
        centre.addObserver(
            self, selector: #selector(hide),
            name: UIApplication.didBecomeActiveNotification, object: nil
        )
    }

    private func keyWindow() -> UIWindow? {
        UIApplication.shared.connectedScenes
            .compactMap { $0 as? UIWindowScene }
            .flatMap { $0.windows }
            .first { $0.isKeyWindow }
    }

    @objc private func show() {
        guard enabled, cover == nil, let window = keyWindow() else { return }
        let view = UIView(frame: window.bounds)
        view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        view.backgroundColor = UIColor.systemBackground

        let label = UILabel()
        label.text = "My Life With Christ"
        label.font = UIFont.preferredFont(forTextStyle: .headline)
        label.textColor = UIColor.secondaryLabel
        label.textAlignment = .center
        label.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(label)
        NSLayoutConstraint.activate([
            label.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            label.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            label.leadingAnchor.constraint(greaterThanOrEqualTo: view.leadingAnchor, constant: 16),
            label.trailingAnchor.constraint(lessThanOrEqualTo: view.trailingAnchor, constant: -16),
        ])

        window.addSubview(view)
        cover = view
    }

    @objc private func hide() {
        cover?.removeFromSuperview()
        cover = nil
    }
}
