import UIKit
import Capacitor

/**
 * The bridge view controller, so in-repository plugins can be registered.
 *
 * Capacitor discovers plugins that ship as packages. This project's plugins
 * live in the app target itself, which nothing scans — the class compiles, the
 * app runs, and the call fails at runtime with
 * `"<name>" plugin is not implemented on ios` because no one introduced them.
 *
 * `capacitorDidLoad()` is the documented place to say so, and it is the exact
 * counterpart of `registerPlugin(…)` in `MainActivity` on Android. Keeping both
 * explicit means the two platforms register the same capability the same way,
 * in a place someone will find.
 *
 * EVERY PLUGIN IN THIS TARGET MUST BE LISTED HERE.
 *
 * That sentence is in capitals because the paragraph above was written for
 * `JourneyDocumentsPlugin`, and then `ScanNotesPlugin` was added and not
 * registered. It compiled, it shipped, and every one of its methods — capture,
 * choose, recognise, recogniseImage, discard, cleanupStale — failed at runtime
 * with exactly the error this comment describes. Scan Notes did not work on
 * iOS at all, and the symptom a reader saw was a scanned page quietly reported
 * as one that could not be read.
 *
 * `scripts/__tests__/native-plugin-registration.test.mjs` now enforces it, so
 * the next plugin cannot repeat this.
 */
class ViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(JourneyDocumentsPlugin())
        bridge?.registerPluginInstance(ScanNotesPlugin())
        bridge?.registerPluginInstance(AppLockPlugin())
    }
}
