// Privacy & data. Google Play and the App Store both require that people can see what an app keeps and delete it
// from inside the app. Keep this screen in step with web/privacy.html and docs/STORE_READINESS.md.
const PRIVACY_URL = '';   // set to the hosted web/privacy.html (e.g. https://your-site/privacy.html) before publishing

Screens.privacy = () => sub('Privacy & data').replace('data-act="back"', 'data-act="pv-back"') + `<div class="stack">
  <div class="card"><h3>Your account</h3>
    <p class="muted">Your email address and a password check are held by Google Firebase Authentication. HouseMatez never sees your password.</p></div>
  <div class="card"><h3>Shared with your home</h3>
    <p class="muted">Only people in your home can see these. They are stored online so everyone's phone stays in step.</p>
    <ul class="plain"><li>Your name and role in the home</li><li>Meal plans, grocery lists, pantry and the prices you note</li>
      <li>Chores, notices, expenses, guests, issues and home-help bookings</li><li>Gold medals and your activity in the home</li></ul></div>
  <div class="card"><h3>Only on this phone</h3>
    <ul class="plain"><li>Your reminder and alert settings</li><li>The sign-in that keeps you logged in</li></ul></div>
  <div class="card"><h3>Never collected</h3>
    <ul class="plain"><li>Your contacts, location or microphone. A receipt you pick is read on your phone and is never uploaded or kept; only the items and prices you confirm are saved.</li><li>Payment details or ID documents</li><li>Advertising or tracking data. Nothing is sold.</li></ul>
    <p class="hint">When you search a recipe, the words you type go to the free TheMealDB service. When you tap "Search in Blinkit" or "Search in Zepto", the item name goes to that shop's website.</p></div>
  ${PRIVACY_URL ? `<button class="ghost block" data-act="pv-policy">Read the full privacy policy</button>` : ''}
  <div class="card"><h3>Delete my account and data</h3>
    <p class="muted">Removes you from the home, replaces your name on shared records with "Former member", switches off reminders, deletes your sign-in account and clears everything stored on this phone.
      Things the home shares, like chores or expenses you added, stay so the others' records still add up.</p>
    <button class="danger block" data-act="pv-delete">Delete my account</button></div></div>`;

Acts['pv-open'] = () => go('privacy');
Acts['pv-back'] = () => go('members');
Acts['pv-policy'] = () => { if (window.Android?.openUrl) window.Android.openUrl(PRIVACY_URL); else window.open(PRIVACY_URL, '_blank', 'noopener'); };
Acts['pv-delete'] = () => deleteMyData();

/**
 * Deleting an account needs a recent sign-in, so ask for the password first. Then: leave the home (name scrubbed),
 * remove the profile record, delete the Firebase account, and wipe this phone.
 */
async function deleteMyData() {
  const m = myMember();
  if (m && !canLeave(activeMembers(), UID)) return toast('Make another member an admin before you delete your account.');
  if (!(await ask({ emoji: '⚠️', title: 'Delete your account?', text: 'You will leave the home, your sign-in is deleted and everything on this phone is cleared. This cannot be undone.', ok: 'Continue', danger: true }))) return;
  sheet('Confirm your password', [{ name: 'pw', type: 'password', label: `Password for ${Fb.email()}` }], async v => {
    if (!v.pw) return 'Enter your password.';
    try { await Fb.signIn(Fb.email(), v.pw); } catch (e) { return Fb.friendly(e.message); }   // proves it's you and refreshes the sign-in
    if (m) await Sync.writeMember(UID, { uid: UID, name: 'Former member', role: 'member', status: 'left', joined: m.joined || 0 });
    await Sync.deleteProfile();
    try { window.Android?.setReminders?.('[]'); window.Android?.setActivity?.(JSON.stringify({ on: false })); } catch { /* not in the app */ }
    try { await Fb.deleteAccount(); } catch (e) { return Fb.friendly(e.message); }
    try { localStorage.clear(); } catch { /* private mode */ }
    location.reload();     // starts fresh at the sign-in screen
    return '';
  }, 'Delete everything');
}
