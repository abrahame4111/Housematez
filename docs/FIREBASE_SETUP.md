# Firebase setup: sign-in and security rules

HouseMatez now needs a signed-in account for everything, and Google's servers enforce who can see and change what.
Do these steps **in this order**, then install the new app. About 10 minutes.

> ⚠ **This makes the old test homes unreachable.** Once the rules are published, the open test data is locked (it stays in
> Firestore but nobody can read it). Everyone creates an account and a new home. That is intended: the old data was open to anyone.

## 1. Turn on email sign-in
Firebase console, your project, **Build → Authentication → Get started → Sign-in method → Email/Password → Enable → Save**.
Leave "Email link (passwordless)" off.

Optional but recommended: **Authentication → Settings → Password policy**, require at least 8 characters. (The app already asks for 8.)
Optional: **Authentication → Templates → Password reset** to change the wording of the reset email.

## 2. Publish the security rules
**Build → Firestore Database → Rules**. Replace everything with the contents of [`firestore.rules`](../firestore.rules) and click **Publish**.

## 3. Restrict the API key (recommended)
Google Cloud console, **APIs & Services → Credentials**, open the key that matches `apiKey` in `web/config.js`.
Under **API restrictions** choose "Restrict key" and tick only: *Identity Toolkit API*, *Token Service API* and *Cloud Firestore API*.
(Don't add an "Android apps" restriction: the app calls these APIs from its web view, which can't prove its package name.)

## 4. Check the rules really work
With Node installed, from the project folder:

```powershell
node tools/rules_probe.js
```

It creates three throwaway accounts and a throwaway home, tries ~40 things that must work and must be refused (strangers, pending
joiners, members, admins, people who left or were removed), prints PASS/FAIL for each, and deletes the accounts. A few test documents
remain under `households/probe…`: delete them in the console (the rules forbid deleting from the app on purpose).
**Every line must say PASS.** If any says FAIL, don't publish the app: send me the output.

You can also use the console's **Rules → Rules Playground** to try single requests.

## 5. Install the new app
Build and install as before. First run: **Create account**, then **Create a home** (you become its admin) or **Join with code**.
Roommates each create their own account. Signing in on a new phone brings your home back automatically.

## What the rules guarantee
- Nothing readable or writable without signing in.
- A home's records are only visible to its **active members**.
- Joining needs the home code, then an admin's approval (unless approval is switched off).
- Only admins approve, remove, promote or demote, and only admins change the home's name, rules, approval setting or budget.
- Nobody can make themselves an admin, re-activate themselves, or return after being removed.
- Clients can't delete anything: people are marked "left" or "removed".

## What they can't do (yet)
- **Any active member can edit any record** (chores, expenses, notices…). Fine for a household; a stricter model needs a backend.
- **"The last admin can't leave"** is checked by the app, not the rules (rules can't count).
- **Costs:** Firestore bills reads. The app polls every 3 seconds while open, and every request also costs one read for the membership check.
  That is fine for a few phones; for many users move to real-time listeners or a small backend.
- **Email isn't verified.** Anyone can sign up with any email. That doesn't give access to anyone's home (membership does), but add email
  verification before relying on the email address for anything important.
- This is the Phase 1 foundation in `CLAUDE.md`. The helper/KYC rules there (separate encrypted store, audit logs, reviewers) are **not** covered
  by this and still must be built before any identity data is collected.
