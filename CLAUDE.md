# HouseMatez: working rules

## How to work (read first)
- **Act as a professional app developer and designer.** Build the whole feature, not a token version of it. If asked for "an invite feature", that means a Home group screen with members, roles, admin controls, join approval and sharing, with empty states and error messages, not just a button.
- **Think one step ahead.** Before building, work out what the request implies (screens, roles and permissions, edge cases such as the last admin leaving, what other users see, data migration, safety and privacy) and include it. Mention the decisions made in the summary. Ask the user only when a choice is really theirs.
- Design for phones first: bottom tab bar, clear hierarchy, big tap targets, light and dark mode, friendly empty states.

## Product direction
- **Today:** a roommate engagement platform, like MyGate/NoBrokerHood but for the people inside one flat. Core: meal planning, pantry and groceries. Community layer: home group with admin and members, notice board, chores roster, shared expenses and settle-up, guest pre-approval, issue tracker, activity alerts, gold medals. **Home help** tracks housemaid bookings made in Snabbit (door duty, cost split, reminders, ratings). Snabbit has no public API, so HouseMatez only hands off to its app.
- **Direction:** a two-sided platform. Households on one side, **home helpers (maids, cooks, cleaners) who sign up themselves** on the other, with on-demand booking inside HouseMatez, not just a hand-off. Helpers go through identity (KYC) and background verification before they can be booked. Trust and safety are the product: a "Verified" badge must mean something.
- Because helpers will hand over sensitive identity data and enter people's homes, **everything below the next heading is binding for any helper, KYC, payment or marketplace work.**

## Safety and identity rules (hard rules)
1. **No helper identity data in the current backend.** HouseMatez now has real sign-in and server-enforced membership rules (`firestore.rules`, see `docs/FIREBASE_SETUP.md`), but that only protects a home's own records from outsiders. It is not the separate, encrypted, audited KYC store this section requires. Do not collect, store or display Aadhaar, PAN, government ID numbers or images, selfies, home addresses, police or court records, or bank details until the Phase 1 foundation below is finished. Build UI against provider sandboxes and fake data only.
2. **Never store a full Aadhaar number** or any biometric. Keep only the provider's verification reference, name, date of birth, gender, address as returned, the masked ID (last 4 digits, shown as XXXX-XXXX-1234) and the verification timestamp.
3. **"Verified" is server-decided.** The badge and any "can be booked" status come from a verification record written by the backend after a provider result. The client can never set or fake it. Never show "verified", "police verified" or "background checked" unless that exact check returned a clear result. Show honest states: not started, in progress, in review, verified, rejected, expired.
4. **Consent first, minimum data.** Every KYC step has a consent screen (purpose, what is collected, who sees it, how long it is kept, how to withdraw), stored versioned and timestamped. Collect only what a step needs.
5. **No PII leaks:** none in git, logs, logcat, analytics, notification text, URLs, crash reports, screenshots or test fixtures. Redact by default. Never paste real KYC data into chat.
6. **Never auto-reject on a single signal.** Adverse results go to a human reviewer, and the helper can respond and appeal. Record the reason for every decision.
7. Helpers must be **18 or older** (checked against verified date of birth). Reject minors.
8. **Never hold money.** Payments go through a licensed payment aggregator, helpers are paid only to a bank or UPI account whose name matches their verified identity, and nothing is paid or collected off-platform.
9. Ask the user before integrating any paid or regulated provider, handling real IDs, or going live with helpers.

## Verification pipeline (target design, one helper's journey)
1. **Account:** phone number OTP (proves SIM ownership), device binding, helper profile (first name, languages, services, areas, availability).
2. **Consent:** versioned notice for identity, background and location data, with a plain-language summary in the helper's language.
3. **Identity proof** through a licensed provider: Aadhaar e-KYC or offline verification, or DigiLocker documents, with the helper's consent each time. Alternatives: Voter ID, driving licence or passport checked against the issuing database. PAN is optional.
4. **Liveness and face match:** a live selfie against the ID photo. Below the threshold goes to manual review.
5. **Age check:** 18 or older from the verified date of birth.
6. **Address verification:** current address through DigiLocker or a utility document, or a field visit with a geotag.
7. **Police and criminal-record check:** police verification where the state offers it, or an accredited background-verification agency covering court and police records.
8. **References:** two previous employers or households contacted, plus any experience letters.
9. **Payout account:** bank or UPI verification (penny drop) with a name match to the verified identity.
10. **Training and conduct:** code of conduct, safety briefing and the platform's rules accepted.
11. **Decision:** automated score plus human review. Outcomes: Verified, Needs more information, Rejected. The helper sees the reason and can appeal.
12. **Staying verified:** re-verify about every 12 months, and sooner after a serious complaint. Watch ratings and incident reports. A suspension is instant and a permanent ban goes on a shared blocklist.
13. **Every booking:**
    - Show the household the helper's verified photo, first name and rating before arrival.
    - Check in at the door with a one-time code or QR so the right person is confirmed.
    - Show live arrival status. Both sides get an SOS button and can share the visit with a trusted contact.
    - Use masked calling so phone numbers aren't exchanged.
    - Collect a rating and an incident report after the visit.
14. **Households are verified too:** phone OTP, home address confirmation, and a way for helpers to report abusive households and see pay standards. Helper safety matters as much as the household's.

## Data protection and security requirements
- **Law and policy to satisfy (India; confirm current rules with counsel before launch, this is not legal advice):**
  - **DPDP Act 2023:** notice and consent, purpose limitation, security safeguards, breach notification, a grievance officer, and the rights to access, correct and erase.
  - **Aadhaar Act 2016 and UIDAI rules:** private entities may use Aadhaar only through a licensed or approved route, with consent. Don't store the number, and mask it on screen.
  - **IT Act 2000 and the SPDI rules** for sensitive personal data.
  - **Child and Adolescent Labour (Prohibition and Regulation) Act**, which is why the 18+ rule exists.
  - **Code on Social Security 2020** for gig and platform workers.
  - **Consumer Protection (E-Commerce) Rules** for the marketplace.
  - **RBI payment-aggregator rules**, which is why we use a licensed aggregator and never hold funds.
  - **State domestic-worker and police-verification rules.**
- **Provider categories to evaluate** (examples, not endorsements; check current status and pricing): KYC and DigiLocker aggregators such as Digio, Signzy, IDfy, Surepass and Karza; background-check agencies such as AuthBridge, SpringVerify and OnGrid. Start in each provider's sandbox.
- **Technical controls before any real PII:**
  - Real authentication (Firebase Auth with phone OTP) and **server-enforced security rules or a backend API**. Roles must stop being app-only.
  - Separate the KYC store from the app data. Encrypt it at rest, with field-level encryption for identifiers. Allow service accounts and an audited reviewer role only. Clients can never read another person's KYC.
  - Documents and selfies live in a private bucket and are served by short-lived signed links.
  - An immutable audit log of every KYC access and decision. Data stays in India. A retention schedule and deletion jobs. Encrypted backups.
  - Secrets in a secret manager, never in the repo or APK. Release signing, R8 obfuscation, no cleartext traffic and no debug APK distribution.
  - Play Integrity or App Check, rate limiting, and a penetration test before launch.
- **Publishing:** the app must stay publishable on Google Play and the App Store. The accessibility automation was removed for that reason. Sign-in and server rules are built; they count only once the rules are published and `tools/rules_probe.js` passes (see `docs/FIREBASE_SETUP.md` and `docs/STORE_READINESS.md`). Keep the in-app privacy screen, Delete my data and `web/privacy.html` accurate whenever data handling changes.
- **Never scrape, reverse-engineer or use unofficial APIs** of Blinkit, Zepto, Instamart or any shop, and never read their screens to collect prices. Neither Blinkit nor Zepto publishes a public developer API.
- **Helper-facing privacy:** show households only first name, verified photo, languages, services, rating and the verification tier. Never show ID details, address, phone number or payout details.

## Roadmap (each phase needs the previous one finished)
- **Phase 0, now:** roommate platform and Home help tracking. No helper data.
- **Phase 1, foundation:** authentication and server-side rules (built, awaiting publish and verification), remove Firestore test mode, privacy policy and terms, consent framework, legal review, grievance officer, company and payment-aggregator onboarding.
- **Phase 2, helper onboarding:** helper sign-up and the KYC pipeline above, built in provider sandboxes first, with the human review console.
- **Phase 3, marketplace:** matching and booking, licensed-aggregator payments, door check-in codes, ratings and disputes.
- **Phase 4, safety operations:** SOS handling, incident response, support staffing, re-verification jobs and the shared blocklist.

## Builds and installs
- **Never install a build on a phone without asking first.** Build it, say that it's ready (with its build number), and wait for the user's go-ahead before any `adb install`. This holds for every phone and every build.
- **Always say which build we're on, and take it from the build, never from memory.** A build's identity is stamped by `android/app/build.gradle` from git: **Build N** is the number of commits on `main` (what GitHub shows), a **+** means uncommitted changes on top, then the short commit hash and the time it was built, e.g. "Build 4+ · d27722c · 5 Dec 12:16". It shows at the bottom of the Group tab, so the user can read it off the phone. Never type or invent a build number: read it from the Gradle build output or `dumpsys package` and quote it. Every message that mentions a build, an install or a test states the build and which build each phone has (from `docs/BUILDS.md`, checked against the phone with `adb shell dumpsys package com.housematez.app` when it's connected). Update `docs/BUILDS.md` with every build handed over.
- Before every build run `node tools/load_check.js`: it loads every script in page order in a pretend page and draws every screen, catching mistakes a syntax check can't (a button wired to a function a later script defines, a screen that throws).

## Testing
- **Do not test the app yourself.** No adb taps, typing, screenshots or other driving of the phone or browser to check behaviour, to save credits. Syntax checks and Node unit tests of pure logic are fine.
- Instead, write the **full test checklist in one message** and ask the user to run every item in one pass, then report the results (what passed, what failed, any error text or screenshot).
- Make the checklist short and specific: exact steps, and the expected result for each. Cover every phone they have.
- Building the APK, and reading `adb logcat` after the user has run the tests, are fine. Installing needs the user's go-ahead each time (see Builds and installs).
- Fix the problems the user reports, then give one new checklist for the re-test. Don't re-test item by item.
- Use fake identities and provider sandbox data in tests. Add unit tests for redaction and masking helpers.

## Project
- `website/` is the public marketing site (React + Vite, with components from reactbits.dev, deployed to housematez.live by `.github/workflows/pages.yml`; `npm run build` in that folder; screenshots in `website/public/shots` come from the real app with made-up flatmates). `web/` is the app (plain HTML/CSS/JS, no build step), bundled into the Android app as assets. `android/` is the Android wrapper (notifications, reminders, background alerts, sharing, opening links). The old Blinkit accessibility auto-add is archived in `archive/private-automation/` and must never go back into the shipping app. Publishing status and the store checklists are in `docs/STORE_READINESS.md`.
- Data: Firestore REST, always signed in (Firebase Auth email + password, `web/auth.js`; the account's uid is `UID`). `households/{code}` holds the records, one field per item (prefixes m_ meals, c_ ticked, b_ bought, n_ notices, t_ chores, e_ expenses, g_ guests, i_ issues, k_ gold medals, p_ pantry, s_ home-help bookings, r_ grocery price records; grocery spend is an e_ expense with cat 'groceries'). Members live in `households/{code}/members/{uid}` and the home's name, rules, approval setting and budget in `households/{code}/meta/home`, as typed fields so `firestore.rules` can check roles on the server. `users/{uid}` remembers which home an account is in. Only the owner can read their `users` doc; only active members can read a home's records; only admins can change roles or home info. The rules must be published in the Firebase console by the user, so never assume they are live: ask or run `node tools/rules_probe.js`.
- Build: `android/` with the cached Gradle (`gradle assembleDebug`), then copy `app-debug.apk` to `HouseMatez-debug.apk`. Tell the user the build number and ask before installing on any phone.
- **Store-safe shopping:** the Groceries flow opens a shop's normal search page as a link the person taps and remembers the prices *they* enter (price book, grocery spend and budget). Never automate another app, never touch checkout or payment, never read other apps' screens.
- Event handlers must never return `false` (it cancels Backspace on Android).
- `web/config.js` holds the real Firebase keys and is git-ignored. Never commit it. Never store passwords or tokens in records; passwords only ever go to Firebase Authentication.
