# HouseMatez

A roommate engagement platform: plan meals, share groceries, and run the flat together, in the spirit of MyGate but for the people inside one home.

```
web/       the app (plain HTML/CSS/JS, no build step), bundled inside the Android app
android/   Android wrapper (notifications, reminders, background alerts, sharing)
docs/      STORE_READINESS.md: what's left before Google Play and the App Store
archive/   code kept for reference only (the old Blinkit automation; never shipped)
HouseMatez-debug.apk   ready-to-install debug build
```

## What's in the app
| Tab / screen | What it does |
|---|---|
| Bottom bar | **Home**, **Pantry**, **Group**. Meals and Groceries open from tiles on Home |
| **Home** | Dashboard: today's meals, groceries to buy, latest notice, balance, join requests for admins, and shortcuts to the services below |
| **Meals** | Mon–Sun planner, 3 meals a day with as many dishes as you like in each, 56 bundled recipes + TheMealDB, ingredient list |
| **Pantry** (tab) | Shared stock list with +/- steppers, categories, search, expiry dates. Groceries leaves out whatever a recipe needs that you already have in stock, and reminds you what's running low; "in cart" then **Restocked** closes the loop with Blinkit |
| Activity alerts | Snappy pings when roommates add a meal, chore, notice, expense, guest, issue or pantry item ("🧹 Shravan added a chore"). Toast when the app is open; a background check about every 15 minutes when it's closed (true instant push needs a server). Choose which kinds in Group → Activity alerts |
| Home help | Housemaid-style services (dishwashing, mopping, bathrooms, laundry...). Share a request with the flat, open the **Snabbit** app with the details copied, then record the booking: door duty (who lets them in), price and an automatic cost split in Expenses, a reminder 30 min before, and a rating for next time. HouseMatez can't place the booking itself: Snabbit has no public API |
| **Groceries** | Pick the days (today by default): lists only the ingredients those days' meals need, minus what's in the pantry. **Start shopping** walks you through the ticked items one at a time: tap to search each in Blinkit or Zepto, add it yourself, note the price. HouseMatez remembers prices, says which shop was cheaper, and **Log grocery spend** adds the bill to Expenses with a monthly budget. Store-safe: no automation, no scraping |
| **Group** | Home name, invite code and share link, **join requests (approve/decline)**, members with **Admin/Member roles**, remove member, house rules, approval on/off, leave home |
| Notices | Notice board, admins can pin |
| Chores | Roster with optional rotation to the next roommate |
| Expenses | Shared costs, equal split, who owes whom, settle up |
| Guests | Pre-announce visitors, mark arrived/left |
| Issues | Raise and track repairs or complaints |

### Roles
- The person who creates a home is its **admin**. Admins can approve/decline join requests, promote/demote, remove members, edit the home name and rules, pin or delete anything.
- Members can add and manage their own items. A home always keeps at least one admin; the last admin can't leave without handing over.
- **Roles are enforced by the server** (`firestore.rules`) once the rules are published, so a modified app can't bypass them. Any active member can still edit any record; the last-admin rule is app-side.

## Setup
1. Firebase: create a project, enable **Firestore**, then follow `docs/FIREBASE_SETUP.md` (turn on email sign-in, publish `firestore.rules`, run `node tools/rules_probe.js`). Copy `web/config.example.js` to `web/config.js` (git-ignored) and put your **Project ID** and **Web API key** in it. Never commit real keys: test mode is open to anyone who has them.
2. Build: `cd android` then `gradle assembleDebug`, install with `adb install -r app/build/outputs/apk/debug/app-debug.apk` (or send the APK to roommates).
3. First run: enter your name, **Create a home** (you're admin) or **Join with code**. Roommates join via the code or the `housematez://join?code=…` link and wait for approval.
4. Shopping: open Groceries, tick items, **Start shopping**. The shop links open Blinkit or Zepto's own search; nothing is automated.
5. Publishing: see `docs/STORE_READINESS.md` (release build, privacy policy, authentication).

## Known limits
- Blinkit and Zepto publish no public API, so HouseMatez can't add items to their carts or read their prices. It opens their search pages and learns prices from what you enter.
- Price comparisons are only as good as the prices you record: compare the same pack size at each shop.
- Accounts are email + password (Firebase). Email isn't verified yet. Any active member can edit any record; admin-only actions are enforced by the server rules.
- Android only. Existing homes from earlier test builds (plain codes with no admin) won't show up: create a new home.
