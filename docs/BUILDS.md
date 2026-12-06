# Build log

**How builds are numbered.** The build stamps itself from git (`android/app/build.gradle`), so nobody types a number:
**Build N** = commits on `main` (what GitHub shows). A **+** means uncommitted changes on top of commit N. Then the short commit
hash and the time it was built, e.g. `Build 4+ · d27722c · 5 Dec 12:16`. It shows at the bottom of the Group tab.
Android's internal `versionCode` is the same commit count (it only goes up, which Android requires).

## Commits on GitHub (the numbered milestones)
| Build | Commit | Date | What |
|---|---|---|---|
| 1 | d1e6981 | 24 Nov | First roommate platform (Android + web) |
| 2 | f9b80f7 | 25 Nov | iPhone web install, email sign-in (since replaced), chore and sync improvements |
| 3 | a51448b | 3 Dec | Store-safe shopping, pantry, grocery spend, store readiness |
| 4 | d27722c | 5 Dec | Real sign-in and server-enforced rules, themed dialog |

## Builds on phones
Numbers before today were never recorded: those rows are worked out from the dates and are marked ~.

| Build | What it has | Nothing phone | Pixel |
|---|---|---|---|
| **10+ · aff74bf · 6 Dec 13:54** (current code) | Receipt reader copes with words printed on product photos, a missing price (worked out from the item total), junk where the struck-out price is, and a fee label and amount in one cell. | **installed 6 Dec 13:55** | not installed |
| 10+ · aff74bf · 6 Dec 13:36 | Receipt reader handles wrapped names, "pcs" pack lines, free delivery, and ₹ misread as 7 on prices of 100 or more. | **installed 6 Dec 13:46** | not installed |
| 9+ · cf88569 · 5 Dec 14:28 | Rebranded to HouseMatez. New package id `com.housematez.app`, so it installs as a separate app next to the old MyHome and starts signed out. Invite links are now `housematez://`. | **installed 5 Dec 14:28** (as com.housematez.app; old MyHome app still there) | not installed |
| 4+ · d27722c · 5 Dec 13:03 (old MyHome app) | 13:00 plus receipt reader that copes with the rupee sign being misread by text recognition | **installed 5 Dec 13:03** | not installed |
| 4+ · d27722c · 5 Dec 13:00 | 12:56 plus the recipe link as a pill button beside each dish's remove button | **installed 5 Dec 13:01** | not installed |
| 4+ · d27722c · 5 Dec 12:56 | 12:54 plus ingredient lists stay open when the screen refreshes | **installed 5 Dec 12:58** | not installed |
| 4+ · d27722c · 5 Dec 12:54 | 12:47 plus the scroll-jumps-to-top fix | **installed 5 Dec 12:54** | not installed |
| 4+ · d27722c · 5 Dec 12:47 | 12:32 plus Upload receipt buttons on the Groceries and shopping screens, reads the real Blinkit order summary (item total, fees, pack size), adds what you bought to the pantry | **installed 5 Dec 12:48** | not installed |
| 4+ · d27722c · 5 Dec 12:32 | Build 4+ plus "Record a purchase": add manually, or upload/paste a Blinkit receipt, items auto-sorted by category, review and fix, then saved to Expenses, price book, pantry and list. Adds on-device ML Kit text recognition (APK ~47 MB). | **installed 5 Dec 12:38** | not installed |
| 4+ · d27722c · 5 Dec 12:20 | Everything in 4, plus several dishes per meal, simpler ingredient list (no Select all / Clear / Copy / Show bought again), Start shopping fixed, added items return after 36 hours, build label in the app | **installed 5 Dec 12:22** | not installed |
| ~4+ (multi-dish, 5 Dec 12:08) | Build 4 plus several dishes per meal. Its internal versionCode said 2, because the old counter was never maintained. | replaced by the row above | no |
| ~3+ (sign-in, 5 Dec) | Built on commit 3 with the sign-in work not yet committed. No themed dialog, one dish per meal. | no | **installed** (not connected, can't re-check) |
