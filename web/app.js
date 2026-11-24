// Router and boot. Screens live in home.js / modules.js; planner in meals.js; groceries in shop.js.
let view = 'home';
const TAB_OF = { home: 'home', notices: 'home', chores: 'home', expenses: 'home', guests: 'home', issues: 'home', plan: 'plan', shop: 'shop', members: 'members' };
const TITLES = { home: 'Home', plan: 'Meal plan', shop: 'Groceries', members: 'Group' };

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
  $('#title').textContent = g ? 'MyHome' : (view === 'home' ? (h?.name || 'Home') : TITLES[view] || h?.name || 'MyHome');
  $('#subtitle').textContent = g || view !== 'home' ? '' : 'MyHome';
  document.querySelectorAll('#tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === TAB_OF[view]));
  const pend = isAdmin() ? pendingMembers().length : 0, pb = $('#badgeGroup');
  pb.textContent = pend; pb.hidden = !pend;
  updateBadge();
  Rem.sync();   // keep the phone's chore reminders in step with the roster
}
function refresh() { render(); }

// Bottom tabs and every [data-act] button inside the dynamic screen.
$('#tabs').innerHTML = [['home', 'home', 'Home'], ['plan', 'meals', 'Meals'], ['shop', 'cart', 'Groceries'], ['members', 'users', 'Group']]
  .map(([t, i, l]) => `<button data-tab="${t}">${icon(i, 24)}<span>${l}</span>${t === 'shop' ? '<b id="badgeShop" class="badge" hidden></b>' : ''}${t === 'members' ? '<b id="badgeGroup" class="badge" hidden></b>' : ''}</button>`).join('');
document.querySelectorAll('#tabs button').forEach(b => b.onclick = () => go(b.dataset.tab));
$('#view-dyn').addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) Acts[el.dataset.act]?.(el.dataset.id, el);
});

// Android back button: close a sheet, or go back toward Home; false lets the app go to the background.
window.handleBack = () => {
  if (!$('#medal').hidden) { closeMedal(); return true; }
  if (sheetOpen()) { closeSheet(); return true; }
  if (gate()) return false;
  if (view !== 'home') { go('home'); return true; }
  return false;
};

// ---------- messages from the Android app (cart result, invite link) ----------
function joinFromInvite(code) {
  code = Sync.clean(code);
  if (!code || code === Sync.code) return;
  const m = myMember();
  if (m && m.status === 'active') {
    if (!confirm(`You're in "${homeInfo()?.name || 'a home'}". Leave it and join the new home?`)) return;
    if (!leaveHome()) return;
  } else if (Sync.code) { Sync.setCode(''); resetLocalPlan(); }
  App.invite = code; App.gtab = 'join'; render();
}

function checkNative() {
  const A = window.Android; if (!A) return;
  const res = A.takeResult && A.takeResult();
  if (res) {
    JSON.parse(res).forEach(name => {            // hide what Blinkit added from the shared list
      const id = name.toLowerCase();
      state.bought[id] = true; Sync.pushBought(id);
      state.checked[id] = false; Sync.pushChecked(id);
    });
    save(); refresh();
  }
  const inv = A.takeInvite && A.takeInvite();
  if (inv) joinFromInvite(inv);
  const open = A.takeOpen && A.takeOpen();   // tapped a reminder notification
  if (open && !gate()) go(open);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkNative(); });
window.addEventListener('focus', checkNative);

render();
Sync.start();
checkNative();
