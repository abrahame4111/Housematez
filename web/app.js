// Router and boot. Screens live in home.js / modules.js; planner in meals.js; groceries in shop.js.
let view = 'home';
const TAB_OF = { home: 'home', notices: 'home', chores: 'home', expenses: 'home', guests: 'home', issues: 'home', plan: 'home', shop: 'home', pantry: 'pantry', help: 'home', shopflow: 'home', record: 'home', privacy: 'members', members: 'members' };
const TITLES = { home: 'Home', pantry: 'Pantry', members: 'Group' };

function go(v) { view = v; render(); window.scrollTo(0, 0); }

function render() {
  const g = gate();
  const dyn = $('#view-dyn');
  $('#tabs').hidden = !!g;
  $('#view-plan').hidden = !!g || view !== 'plan';
  $('#view-shop').hidden = !!g || view !== 'shop';
  dyn.hidden = !g && (view === 'plan' || view === 'shop');

  if (g) dyn.innerHTML = Gate[g]();
  else if (view === 'plan') { renderDays(); renderMeals(); }
  else if (view === 'shop') renderShop();
  else dyn.innerHTML = (Screens[view] || Screens.home)();

  const h = homeInfo();
  $('#title').textContent = g ? 'HouseMatez' : (view === 'home' ? (h?.name || 'Home') : TITLES[view] || h?.name || 'HouseMatez');
  $('#subtitle').textContent = g || view !== 'home' ? '' : 'HouseMatez';
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === TAB_OF[view]));
  const pend = isAdmin() ? pendingMembers().length : 0, pb = $('#badgeGroup');
  pb.textContent = pend; pb.hidden = !pend;
  const low = lowCount(), pt = $('#badgePantry');
  pt.textContent = low; pt.hidden = !low;
  updateBadge();
  Rem.sync();   // keep the phone's chore reminders in step with the roster
  Act.sync();   // and tell the Android app what to watch for roommate activity
}
// Redrawing replaces the screen's contents, which can drop the scroll position to the top (a sync from a roommate
// redraws it too). Keep the person where they were; only go() jumps to the top, on purpose.
function refresh() {
  const y = window.scrollY || document.documentElement?.scrollTop || 0;
  const open = [...document.querySelectorAll('details')].map((d, i) => d.open ? i : -1).filter(i => i >= 0);   // e.g. a dish's ingredient list
  render();
  if (open.length) { const all = document.querySelectorAll('details'); open.forEach(i => { if (all[i]) all[i].open = true; }); }
  if (y) window.scrollTo(0, y);
}

// Bottom tabs and every [data-act] button inside the dynamic screen.
$('#tabs').innerHTML = [['home', 'home', 'Home'], ['pantry', 'pantry', 'Pantry'], ['members', 'users', 'Group']]
  .map(([t, i, l]) => `<button data-tab="${t}">${icon(i, 24)}<span>${l}</span>${t === 'pantry' ? '<b id="badgePantry" class="badge" hidden></b>' : ''}${t === 'members' ? '<b id="badgeGroup" class="badge" hidden></b>' : ''}</button>`).join('');
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
document.querySelectorAll('[data-back]').forEach(b => { b.innerHTML = icon('back'); b.onclick = () => go('home'); });   // Meals and Groceries are sub-screens now
$('#view-dyn').addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) Acts[el.dataset.act]?.(el.dataset.id, el);
});

// Android back button: close a sheet, or go back toward Home; false lets the app go to the background.
window.handleBack = () => {
  if (!$('#medal').hidden) { closeMedal(); return true; }
  if (dialogOpen()) { closeDialog(); return true; }
  if (sheetOpen()) { closeSheet(); return true; }
  if (gate()) return false;
  if (view === 'shopflow') { go('shop'); return true; }
  if (view === 'privacy') { go('members'); return true; }
  if (view !== 'home') { go('home'); return true; }
  return false;
};

// ---------- messages from the Android app (cart result, invite link) ----------
async function joinFromInvite(code) {
  code = Sync.clean(code);
  if (!code || code === Sync.code) return;
  try { localStorage.setItem('housematez-invite', code); } catch { /* private mode */ }   // survives the sign-in reload
  if (!Fb.signedIn()) { App.invite = code; App.gtab = 'join'; return render(); }
  const m = myMember();
  if (m && m.status === 'active') {
    if (!(await ask({ emoji: '🏠', title: 'Leave your current home?', text: `You're in "${homeInfo()?.name || 'a home'}". Leaving clears its plan from this phone, then you can join the new one.`, ok: 'Leave and join', cancel: 'Stay' }))) return;
    if (!(await leaveHome())) return;
  } else if (Sync.code) { Sync.setCode(''); resetLocalPlan(); }
  App.invite = code; App.gtab = 'join'; render();
}

function checkNative() {
  const A = window.Android; if (!A) return;
  const inv = A.takeInvite && A.takeInvite();
  if (inv) joinFromInvite(inv);
  const open = A.takeOpen && A.takeOpen();   // tapped a reminder notification
  if (open && !gate()) go(open);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNative(); });
window.addEventListener('focus', checkNative);

// An invite opened before signing in is remembered, then used once the account exists.
try {
  const pending = localStorage.getItem('housematez-invite');
  if (pending && Fb.signedIn() && !Sync.code) { App.invite = pending; App.gtab = 'join'; }
} catch { /* private mode */ }
render();
// A new phone: signed in but no home remembered here yet. The account's profile says which home it belongs to.
if (Fb.signedIn() && !Sync.code && !App.invite) Sync.restoreHome().then(found => { if (found) { render(); Sync.safePull(); } });
Sync.start();
checkNative();

// Invite link opened in a browser (e.g. iPhone): https://host/?join=CODE
try {
  const q = new URLSearchParams(location.search).get('join');
  if (q) { history.replaceState(null, '', location.pathname); joinFromInvite(q); }
} catch { /* old browser: the code can still be typed in */ }
