# Export compliance — Apple's words, and our facts

**No answer is chosen here.** This exists so the owner answers App Store
Connect's questions from evidence instead of memory. Apple's text is quoted
verbatim and dated; our side is what the shipped build actually does, read out
of the source and out of the archive, not recalled.

| | |
| --- | --- |
| Apple's pages read | 2026-12-31 |
| Build examined | `1.0 (1)`, commit `762e6da`, the App Store-signed `App.ipa` exported the same day |

---

## What Apple publishes, and what it does not

Apple does **not** publish the export-compliance questionnaire as a list of
question sentences with their answer options. The questions exist only inside
the App Store Connect dialogs. What Apple does publish is quoted below; the
literal wording of each dialog must be read on the screen when the time comes.
(The same gap was recorded for the age-rating questionnaire in
[`STORE-AGE-ANSWERS-DRAFT.md`](STORE-AGE-ANSWERS-DRAFT.md).)

### 1 · *Complying with Encryption Export Regulations* — Apple Developer Documentation

<https://developer.apple.com/documentation/security/complying-with-encryption-export-regulations>

> When you submit your app to TestFlight or the App Store, you upload your app
> to a server in the United States. If you distribute your app outside the U.S.
> or Canada, your app is subject to U.S. export laws, regardless of where your
> legal entity is based. If your app uses, accesses, contains, implements, or
> incorporates encryption, this is considered an export of encryption software,
> which means your app is subject to U.S. export compliance requirements, as
> well as the import compliance requirements of the countries where you
> distribute your app.

> Every time you submit a new version of your app, App Store Connect asks you
> questions to guide you through a compliance review. You can bypass these
> questions and streamline the submission process by providing the required
> information in your app's `Information Property List` file.

> Add the `ITSAppUsesNonExemptEncryption` key to your app's information
> property list with a Boolean value that indicates whether your app uses
> encryption. Set the value to `NO` if your app—including any third-party
> libraries it links against—doesn't use encryption, or if it only uses forms
> of encryption that are exempt from export compliance documentation
> requirements. Otherwise, set it to `YES`.

> Typically, the use of encryption that's built into the operating system—for
> example, when your app makes HTTPS connections using `URLSession`—is exempt
> from export documentation upload requirements, whereas the use of proprietary
> encryption is not.

> **Important:** If your app uses exempt forms of encryption, you might
> alternatively be required to submit a year-end self-classification report to
> the U.S. government. (If you use non-exempt encryption and provide
> documentation to Apple, the self-classification report isn't necessary.)

### 2 · *Overview of export compliance* — App Store Connect Help

<https://developer.apple.com/help/app-store-connect/manage-app-information/overview-of-export-compliance>

> If your app uses, accesses, contains, implements, or incorporates encryption,
> and you intend to upload, test, and distribute it, you need to determine your
> export compliance requirements in App Store Connect.

> Examples of apps requiring an export compliance determination include, but
> aren't limited to, apps that use:
>
> - Standard encryption algorithms.
> - Crypto functionality within Apple's operating system.
> - Proprietary or non-standard encryption algorithms. The US Government
>   defines "non-standard cryptography" as any implementation of "cryptography"
>   involving the incorporation or use of proprietary or unpublished
>   cryptographic functionality, including encryption algorithms or protocols
>   that have not been adopted or approved by a duly recognized international
>   standards body (e.g., IEEE, IETF, ISO, ITU, ETSI, 3GPP, TIA, and GSMA) and
>   haven't otherwise been published.

> Please note that it's your responsibility to review the Export Administration
> Regulation to determine whether your app's use of encryption requires a
> formal classification (Commodity Classification Automated Tracking System or
> CCATS) from BIS. you're responsible for all liabilities associated with
> misinterpretation of export regulations or claiming exemption inaccurately.

> The import and export of encryption apps distributed in France are also
> controlled by the French Government. The main items of control for France are
> Secure Storage, Secure Communications, and Security Anti-Virus applications.
> Exemptions include Banking and Medical applications.

> App Store Connect provides a simple way for you to determine your export
> compliance requirements by presenting you with a set of questions about your
> app and where you plan to make it available.

### 3 · *Determine and upload app encryption documentation* — App Store Connect Help

<https://developer.apple.com/help/app-store-connect/manage-app-information/determine-and-upload-app-encryption-documentation>

> App Store Connect provides a set of questions to help you determine whether
> app encryption documentation is required from you, and which forms are
> specifically needed.

> Next to App Encryption Documentation, click the add button (+) and answer the
> questions that appear in the dialogs.

> Apple evaluates export compliance reviews on a case-by-case basis. If you
> provide complete information, Apple expects to review and clear apps in
> approximately two business days.

### 4 · *Provide export compliance information for beta builds* — App Store Connect Help

<https://developer.apple.com/help/app-store-connect/test-a-beta-version/provide-export-compliance-information-for-beta-builds>

> Specify encryption use for your build to avoid the beta being marked as
> Missing Compliance. Answer the export compliance questions or attach
> previously approved documentation in the TestFlight section.

> Click Provide Export Compliance Information, and answer the required
> questions.

> If documentation isn't required, click Save. You can indicate that your app
> doesn't use encryption or is exempt from documentation by specifying
> encryption settings in the app's Info.plist file in Xcode.

### 5 · `ITSAppUsesNonExemptEncryption` — Apple Developer Documentation

<https://developer.apple.com/documentation/bundleresources/information-property-list/itsappusesnonexemptencryption>

> Set the value for this key to `NO` in your app's `Information Property List`
> file to indicate that your app—including any third-party libraries you link
> against—either uses no encryption, or only uses encryption that's exempt from
> export compliance requirements… Set the value to `YES` to indicate that your
> app uses non-exempt encryption.

> If you don't have the `ITSAppUsesNonExemptEncryption` key in your app's
> `Info.plist` file, App Store Connect walks you through an export compliance
> questionnaire every time you upload a new version of your app.

---

## Our facts, beside each thing Apple asks about

| What Apple's text turns on | What this app actually does |
| --- | --- |
| "uses, accesses, contains, implements, or **incorporates** encryption" | **It incorporates some and uses a little.** Both are itemised below. "Incorporates" is the wide word, and the SQLCipher row is the one it catches. |
| Encryption the app performs itself | **None.** There is no `crypto.subtle.encrypt` anywhere in the shipped source. The app never produces an encrypted file. |
| Encryption the app *reads* | **One path, decryption only.** `src/export/protected-transfer.ts` opens a password-protected transfer file written by the companion website: **PBKDF2-SHA256, 600,000 iterations**, deriving an **AES-256-GCM** key, through the operating system's Web Crypto in WKWebView. The reader supplies both the file and the password. |
| "Crypto functionality within Apple's operating system" | **Yes, that one path.** `crypto.subtle` is the system implementation; the app implements no cipher of its own. `crypto.randomUUID()` is used for entry ids. |
| Third-party libraries linked against | **SQLCipher is in the build** — `Frameworks/SQLCipher.framework`, pulled in by `@capacitor-community/sqlite`. **It is not used:** the database is opened `mode: 'no-encryption'`, `encrypted: false` (`src/storage/sqlite.ts`), a deliberate choice recorded in that file — turning it on would mean owning a key. So: encryption *incorporated*, not *used*. |
| "Proprietary or non-standard encryption algorithms" | **None.** Everything named above is published and standardised: AES-GCM, PBKDF2, SHA-256. Nothing proprietary, nothing unpublished, nothing written here. |
| HTTPS / `URLSession` — Apple's own example of an exempt use | **Does not arise.** The app makes **no network calls at all** — rule 6 of `CLAUDE.md`, enforced in CI against the built artefact. The Android build ships without even the `INTERNET` permission. There is no TLS use to classify. |
| "where you plan to make it available" | **United States only** — the owner's decision of 2026-12-31, recorded in [`APP-STORE-CONNECT-SHEET.md`](APP-STORE-CONNECT-SHEET.md). Apple's first quote turns on this: distribution outside the U.S. and Canada is what brings U.S. export law in. It also settles the separate United Kingdom question the KJV raises, by not distributing there (`src/data/kjv/SOURCE.md`). The answers below are still the owner's; this only fixes the fact the questions ask about. |
| France — "Secure Storage, Secure Communications, Security Anti-Virus" | Facts, not a classification: the journal is stored **unencrypted** in the app's sandbox; there are no communications of any kind; it is not anti-virus. The one cryptographic path reads a file the reader already has. |
| `ITSAppUsesNonExemptEncryption` in the `Info.plist` | **Absent.** Verified in the exported `App.ipa`, not in the source. `ITSEncryptionExportComplianceCode` is absent too. So App Store Connect will ask the questions on every upload until the key is added. |
| The year-end self-classification report to BIS | Not filed, not assessed. Apple's note says it "might" be required where exempt encryption is used. That is a question for the ministry, not for this repository. |
| Who is exporting | Prayer Sealed Ministries, Inc., a Florida corporation. Apple's text: U.S. export law applies "regardless of where your legal entity is based". |

---

## What has to happen, whichever answers are given

1. Answer the dialogs in App Store Connect — or add
   `ITSAppUsesNonExemptEncryption` to `ios/App/App/Info.plist` and stop being
   asked. Adding the key is a code change and needs a new build.
2. Until one of those is done, a TestFlight build shows as **Missing
   Compliance** and cannot be given to testers.
