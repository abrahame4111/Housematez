# MyHome: working rules

## How to work (read first)
- **Act as a professional app developer and designer.** Build the whole feature, not a token version of it. If asked for "an invite feature", that means a Home group screen with members, roles, admin controls, join approval and sharing, with empty states and error messages, not just a button.
- **Think one step ahead.** Before building, work out what the request implies (screens, roles and permissions, edge cases such as the last admin leaving, what other users see, data migration) and include it. Mention the decisions made in the summary. Ask the user only when a choice is really theirs.
- **Product vision:** MyHome is a *roommate engagement platform*, like MyGate/NoBrokerHood but for the people inside one flat. Core: meal planning and groceries. Community layer: home group with admin and members, notice board, chores roster, shared expenses and settle-up, guest pre-approval, issue tracker.
- Design for phones first: bottom tab bar, clear hierarchy, big tap targets, light and dark mode, friendly empty states.

## Testing
- **Do not test the app yourself.** No adb taps, typing, screenshots or other driving of the phone or browser to check behaviour, to save credits. Syntax checks and Node unit tests of pure logic are fine.
- Instead, write the **full test checklist in one message** and ask the user to run every item in one pass, then report the results (what passed, what failed, any error text or screenshot).
- Make the checklist short and specific: exact steps, and the expected result for each. Cover every phone they have.
- Building and installing the APK, and reading `adb logcat` after the user has run the tests, are fine.
- Fix the problems the user reports, then give one new checklist for the re-test. Don't re-test item by item.

## Project
- `web/` is the app (plain HTML/CSS/JS, no build step), bundled into the Android app as assets. `android/` is the wrapper plus the accessibility service that taps ADD in Blinkit and opens the cart/payment screen (Blinkit only; Zepto was removed).
- Data: Firestore REST, one document per home (`households/{code}`), one field per record (prefixes m_ meals, c_ ticked, b_ bought, h_ home info, u_ members, n_ notices, t_ chores, e_ expenses, g_ guests, i_ issues, k_ gold medals, p_ pantry). Firestore is in test mode, so **roles are enforced in the app only, not by the server**. Say so when relevant.
- Build: `android/` with the cached Gradle (`gradle assembleDebug`), then copy `app-debug.apk` to `MyHome-debug.apk` and install on connected phones.
- The accessibility switch is a security setting. The user turns it on themselves; never toggle it via adb.
- Never automate checkout or payment: stop at the payment screen.
- Event handlers must never return `false` (it cancels Backspace on Android).
