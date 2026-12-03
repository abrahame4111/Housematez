// Privacy & data. Google Play and the App Store both require that people can see what an app keeps and delete it
// from inside the app. Keep this screen in step with web/privacy.html and docs/STORE_READINESS.md.
const PRIVACY_URL = '';   // set to the hosted web/privacy.html (e.g. https://your-site/privacy.html) before publishing

Screens.privacy = () => sub('Privacy & data').replace('data-act="back"', 'data-act="pv-back"') + `<div class="stack">
  <div class="card"><h3>Shared with your home</h3>
    <p class="muted">Only people in your home can see these. They are stored online so everyone's phone stays in step.</p>
    <ul class="plain"><li>Your name and role in the home</li><li>Meal plans, grocery lists, pantry and the prices you note</li>
      <li>Chores, notices, expenses, guests, issues and home-help bookings</li><li>Gold medals and your activity in the home</li></ul></div>
  <div class="card"><h3>Only on this phone</h3>
    <ul class="plain"><li>Your reminder and alert settings</li><li>A random ID that stands in for an account</li></ul></div>
  <div class="card"><h3>Never collected</h3>
    <ul class="plain"><li>Your contacts, location, photos or microphone</li><li>Payment details or ID documents</li><li>Advertising or tracking data. Nothing is sold.</li></ul>
    <p class="hint">When you search a recipe, the words you type go to the free TheMealDB service. When you tap "Search in Blinkit" or "Search in Zepto", the item name goes to that shop's website.</p></div>
  ${PRIVACY_URL ? `<button class="ghost block" data-act="pv-policy">Read the full privacy policy</button>` : ''}
  <div class="card"><h3>Delete my data</h3>
    <p class="muted">Removes you from the home, replaces your name on shared records with "Former member", switches off reminders and clears everything stored on this phone.
      Things the home shares, like chores or expenses you added, stay so the others' records still add up.</p>
    <button class="danger block" data-act="pv-delete">Delete my data</button></div></div>`;

Acts['pv-open'] = () => go('privacy');
Acts['pv-back'] = () => go('members');
Acts['pv-policy'] = () => { if (window.Android?.openUrl) window.Android.openUrl(PRIVACY_URL); else window.open(PRIVACY_URL, '_blank', 'noopener'); };
Acts['pv-delete'] = () => deleteMyData();

async function deleteMyData() {
  const m = myMember();
  if (m && !canLeave(activeMembers(), UID)) return toast('Make another member an admin before you delete your data.');
  if (!confirm('Delete your data? You will leave the home and everything on this phone is cleared. This cannot be undone.')) return;
  try {
    if (m && Sync.enabled()) await Sync.patch('u_' + UID, JSON.stringify({ uid: UID, name: 'Former member', status: 'left' }));
    window.Android?.setReminders?.('[]');
    window.Android?.setActivity?.(JSON.stringify({ on: false }));
  } catch { /* offline: local data is still cleared below */ }
  try { localStorage.clear(); } catch { /* private mode */ }
  location.reload();   // starts fresh with a new random ID
}
