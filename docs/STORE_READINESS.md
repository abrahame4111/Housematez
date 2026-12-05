# Publishing HouseMatez to Google Play and the App Store

Honest status. ✅ done in the code, 🟡 started, ⬜ still to do. Nothing here is legal advice: have the policy and terms reviewed before launch.

## What was removed so the app can be published
- ✅ **The Blinkit auto-add and "Pay now" accessibility service is gone** from the app (kept for reference in `archive/private-automation/`). iOS cannot do this at all, Google Play treats accessibility automation as high-risk, and it can break Blinkit's terms.
- ✅ **No scraping or unofficial APIs.** Shopping is now guided: HouseMatez opens a shop's normal search page (a link the person taps) and remembers the prices *they* enter. It never reads or controls another app.
- ✅ Debug-only artefacts are not needed for release: no cleartext traffic, no backups, shrinking and obfuscation on for release builds.

## Blockers before anything real is published
1. 🟡 **Real authentication and server-enforced rules: built, not yet live.** Firebase email sign-in (`web/auth.js`) and `firestore.rules` are in the code. They count only after the console steps in `docs/FIREBASE_SETUP.md` and a passing `node tools/rules_probe.js`. Original problem: Firestore is in open test mode: anyone with the project ID and key can read, change or delete every home, and roles are enforced only in the app. Test mode also expires. This is the biggest blocker for both stores. Needed: Firebase Authentication (phone OTP or email), security rules (a member may only read and write their own home), then remove the open rules. The old homemade email sign-in (stored password hashes in the shared record) was removed and archived.
2. ⬜ **The Firebase key is bundled in the app.** Web API keys are not secrets, but with open rules they are a door. Fixed by item 1.
3. ⬜ **Hosted privacy policy.** Finish `web/privacy.html` (placeholders in [brackets]), host it, and set `PRIVACY_URL` in `web/privacy.js`. Both stores need a public URL.
4. ⬜ **Developer accounts:** Google Play Console (one-time fee) and Apple Developer Program (yearly fee). Organisations also need a D-U-N-S number for Apple and verification for Play.

## Google Play
- ✅ Target SDK 35, `versionCode` and `versionName` set, adaptive and themed icons, 512 px store icon (`assets/store-icon-512.png`).
- ✅ In-app **Delete my data** (Group → Privacy & data). Play also wants a web URL for account deletion requests: add it to the policy page.
- 🟡 **Release build:** `gradle bundleRelease` makes the Android App Bundle that Play requires. Put your upload key in `android/keystore.properties` (git-ignored; see `android/app/build.gradle`). Test the *release* build on a phone before uploading: shrinking can break things that work in debug.
- ⬜ **Data safety form.** Declare: name (user-provided) and in-app activity data (meals, expenses, chores, etc.), shared with other members of the user's home, stored on Google Firebase; no location, contacts, financial info or ads; photos/PDFs are only picked by the user through the system file picker and read on-device for receipt scanning (not collected or uploaded); data is encrypted in transit; users can request deletion. Update this when auth is added (email or phone becomes collected data).
- ⬜ **Permissions to justify:** notifications (reminders, roommate alerts), run at start-up (restore reminders after reboot). No sensitive permissions remain.
- ⬜ Content rating questionnaire, store listing text, phone screenshots, short and full description, support email, target audience (not for children).
- ⬜ A short **closed test** (Play requires testers for new personal accounts before production; check the current requirement).
- ⚠ The background check for roommate alerts (about every 15 minutes) uses a job scheduler: fine for Play, but real-time alerts need push notifications (Firebase Cloud Messaging) and a small server.

## Apple App Store
- ⬜ **There is no iOS app yet.** Today the iPhone route is the installable web app (`web/manifest.webmanifest`, hosted with `wrangler.jsonc`). For the App Store a native shell is needed: the usual way is Capacitor, which wraps this same `web/` folder. It needs a Mac with Xcode (or a Mac cloud build service), an Apple Developer account, and signing certificates. It can't be built on this Windows PC.
- ⚠ **Review guideline 4.2 (minimum functionality):** Apple can reject apps that are just a website in a frame. HouseMatez helps by working offline with local data, native notifications and sharing, but add native value (push notifications, share sheet, widgets) before submitting.
- ⬜ **Push notifications on iOS** need Apple Push Notification service via a server. iOS does not allow the 15-minute background check used on Android, so roommate alerts and chore reminders must come from push or local notifications scheduled from the app.
- ⬜ **App privacy details ("nutrition labels")** and the privacy policy URL, matching the Play data safety answers.
- ⬜ **Account deletion in the app** is required if the app has accounts: the Delete my data flow covers it for now; revisit once real sign-in exists.
- ⬜ **Sign in with Apple** is only required if a third-party social login (Google, Facebook) is added. Email or phone sign-in does not trigger it.
- ⬜ Screenshots for the required iPhone sizes, listing text, support URL, age rating. App links for invites would use Universal Links instead of the `housematez://` scheme.
- ⚠ Blinkit, Zepto and Snabbit are other companies' names. Use them only to describe what the user opens ("Search in Blinkit"), never in the app name, icon or store title.

## Features that stay out of the store builds
- The Blinkit automation (archived). Any helper or KYC feature until the safety rules in `CLAUDE.md` are met: no helper identity data, background checks or payments until authentication, server rules and a licensed provider are in place.

## Pre-submission checklist
1. Auth and security rules live, open test rules removed.
2. Privacy policy hosted and linked; `PRIVACY_URL` set.
3. Release bundle built and tested on at least two phones, including a fresh install and Delete my data.
4. Data safety form (Play) and privacy labels (Apple) match the policy and the app.
5. Store listing, screenshots and support contact ready.
6. Closed test finished; crash-free; reviewed by a lawyer.
