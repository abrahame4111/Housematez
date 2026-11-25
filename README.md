# MyHome

A roommate engagement platform: plan meals, share groceries, and run the flat together, in the spirit of MyGate but for the people inside one home.

```
web/       the app (plain HTML/CSS/JS, no build step), bundled inside the Android app
android/   Android wrapper + accessibility service that adds items to the Blinkit cart
MyHome-debug.apk   ready-to-install debug build
```

## What's in the app
| Tab / screen | What it does |
|---|---|
| Bottom bar | **Home**, **Pantry**, **Group**. Meals and Groceries open from tiles on Home |
| **Home** | Dashboard: today's meals, groceries to buy, latest notice, balance, join requests for admins, and shortcuts to the services below |
| **Meals** | Mon–Sun planner, 3 meals a day, 56 bundled recipes + TheMealDB, ingredient list |
| **Pantry** (tab) | Shared stock list with +/- steppers, categories, search, expiry dates. Out or low items go onto the grocery list by themselves; recipes show "in pantry" for what you already have; "in cart" then **Restocked** closes the loop with Blinkit |
| Activity alerts | Snappy pings when roommates add a meal, chore, notice, expense, guest, issue or pantry item ("🧹 Shravan added a chore"). Toast when the app is open; a background check about every 15 minutes when it's closed (true instant push needs a server). Choose which kinds in Group → Activity alerts |
| **Groceries** | Combined list, tick to buy, **Add ticked items to Blinkit**, items disappear once added, **Pay now** opens the payment screen (you tap Pay) |
| **Group** | Home name, invite code and share link, **join requests (approve/decline)**, members with **Admin/Member roles**, remove member, house rules, approval on/off, leave home |
| Notices | Notice board, admins can pin |
| Chores | Roster with optional rotation to the next roommate |
| Expenses | Shared costs, equal split, who owes whom, settle up |
| Guests | Pre-announce visitors, mark arrived/left |
| Issues | Raise and track repairs or complaints |

### Roles
- The person who creates a home is its **admin**. Admins can approve/decline join requests, promote/demote, remove members, edit the home name and rules, pin or delete anything.
- Members can add and manage their own items. A home always keeps at least one admin; the last admin can't leave without handing over.
- **Roles are enforced in the app only.** Firestore is in test mode, so anyone who knows the project ID could bypass them. Fix before real use: Firebase Authentication + Firestore security rules.

## Setup
1. Firebase: create a project, enable **Firestore** (test mode). Copy `web/config.example.js` to `web/config.js` (git-ignored) and put your **Project ID** and **Web API key** in it. Never commit real keys: test mode is open to anyone who has them.
2. Build: `cd android` then `gradle assembleDebug`, install with `adb install -r app/build/outputs/apk/debug/app-debug.apk` (or send the APK to roommates).
3. First run: enter your name, **Create a home** (you're admin) or **Join with code**. Roommates join via the code or the `myhome://join?code=…` link and wait for approval.
4. Auto-add: sign in to Blinkit, then in Android Settings → Accessibility turn on **MyHome auto-add** (on Android 13+ you may first need App info → ⋮ → *Allow restricted settings*).

## Known limits
- Blinkit has no public add-to-cart API. The accessibility service taps the first ADD on each search result and, for Pay now, the cart and "Proceed" buttons. It never taps Pay or Place order. Screen matching may need tuning: `adb logcat -s MyHome`.
- Automating another app's UI may breach Blinkit's terms: fine for a private proof of concept, not for shipping.
- No sign-in: identity is a per-install random ID plus a display name. Reinstalling creates a new member.
- Android only. Existing homes from earlier test builds (plain codes with no admin) won't show up: create a new home.
