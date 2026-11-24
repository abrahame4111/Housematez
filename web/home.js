// The home group: onboarding (create / join), approval gate, dashboard, members and roles.
const Screens = {}, Acts = {};
const App = { gtab: 'create', invite: '', err: '' };

const sub = (title, action = '') =>
  `<div class="subhead"><button class="icon-btn" data-act="back" aria-label="Back">${icon('back')}</button><h2>${esc(title)}</h2><span>${action}</span></div>`;
const empty = (title, text) => `<div class="empty"><strong>${esc(title)}</strong><p>${esc(text)}</p></div>`;
const when = ts => new Date(ts).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

function copyText(text) {
  try { if (navigator.clipboard) return navigator.clipboard.writeText(text); } catch { /* fall back below */ }
  const t = document.createElement('textarea'); t.value = text; document.body.append(t); t.select();
  try { document.execCommand('copy'); } catch { /* nothing more to try */ }
  t.remove();
}

function shareInvite() {
  const text = `Join "${homeInfo()?.name || 'my home'}" on MyHome 🏠\nHome code: ${Sync.code}\nOpen MyHome → Join with code, or tap: myhome://join?code=${Sync.code}`;
  if (window.Android?.share) return window.Android.share(text);
  if (navigator.share) return navigator.share({ text }).catch(() => {});
  copyText(text); toast('Invite copied');
}

// ---------- gate: which screen must come before the app ----------
function gate() {
  if (!Sync.code) return 'onboard';
  const m = myMember();
  if (!m) return 'loading';
  if (m.status === 'pending') return 'pending';
  if (m.status === 'removed') return 'removed';
  return m.status === 'active' ? null : 'onboard';
}

const Gate = {
  onboard() {
    const join = App.gtab === 'join';
    return `<div class="gate"><div class="logo"><img src="icon.png" alt="MyHome"></div><h1>MyHome</h1>
      <p class="lead">Plan meals, share groceries and run your flat together.</p>
      <label>Your name<input id="gMe" maxlength="24" placeholder="e.g. Abraham" value="${esc(state.me)}"></label>
      <div class="seg"><button data-act="g-tab" data-id="create" class="${join ? '' : 'on'}">Create a home</button><button data-act="g-tab" data-id="join" class="${join ? 'on' : ''}">Join with code</button></div>
      ${join
        ? `<label>Home code<input id="gCode" autocapitalize="none" autocomplete="off" placeholder="8-character code" value="${esc(App.invite)}"></label>
           <button class="primary block" data-act="g-join">Request to join</button><p class="hint">An admin of that home will approve your request.</p>`
        : `<label>Home name<input id="gHome" maxlength="30" placeholder="e.g. Flat 4B"></label>
           <button class="primary block" data-act="g-create">Create home</button><p class="hint">You become the admin, then invite your roommates.</p>`}
      <p class="err" id="gErr">${esc(App.err)}</p></div>`;
  },
  loading() {
    return `<div class="gate"><div class="logo"><img src="icon.png" alt="MyHome"></div><h1>Loading your home…</h1><p class="lead">Fetching the latest from your roommates.</p>
      <button class="ghost block" data-act="g-check">Try again</button><button class="ghost block" data-act="g-reset">Start over</button></div>`;
  },
  pending() {
    const admins = activeMembers().filter(m => m.role === 'admin').map(m => m.name);
    return `<div class="gate"><div class="logo">⏳</div><h1>Waiting for approval</h1>
      <p class="lead">${esc(homeInfo()?.name || 'This home')} needs an admin${admins.length ? ` (${esc(admins.join(', '))})` : ''} to approve you. This page updates by itself.</p>
      <button class="primary block" data-act="g-check">Check again</button><button class="ghost block" data-act="g-cancel">Cancel request</button></div>`;
  },
  removed() {
    return `<div class="gate"><div class="logo">🚪</div><h1>You're no longer in this home</h1>
      <p class="lead">An admin removed you from "${esc(homeInfo()?.name || 'this home')}".</p>
      <button class="primary block" data-act="g-reset">Join or create another home</button></div>`;
  }
};

const gErr = m => { App.err = m; const e = $('#gErr'); if (e) e.textContent = m; };
function readName() {
  const n = $('#gMe'), v = (n ? n.value : state.me).trim();
  if (!v) { gErr('Enter your name first.'); return ''; }
  state.me = v; save(); return v;
}

Acts['g-tab'] = id => { const n = $('#gMe'); if (n) { state.me = n.value.trim(); save(); } App.gtab = id; App.err = ''; render(); };

Acts['g-create'] = () => {
  if (!Sync.configured()) return gErr('Sharing isn\'t set up: add your Firebase project to web/config.js.');
  const name = readName(); if (!name) return;
  const home = ($('#gHome').value || '').trim();
  if (!home) return gErr('Give your home a name.');
  resetLocalPlan(); Sync.setCode(Sync.genCode());
  Sync.put('h', 'main', { name: home, requireApproval: true, rules: '', createdBy: UID, created: Date.now() });
  Sync.put('u', UID, { uid: UID, name, role: 'admin', status: 'active', joined: Date.now() });
  App.err = ''; go('home');
  toast('Home created. Invite roommates from the Group tab.');
};

Acts['g-join'] = async () => {
  if (!Sync.configured()) return gErr('Sharing isn\'t set up: add your Firebase project to web/config.js.');
  const name = readName(); if (!name) return;
  const code = Sync.clean($('#gCode').value);
  if (!code) return gErr('Enter the home code.');
  gErr('Looking for that home…');
  resetLocalPlan(); Sync.setCode(code);
  const fail = msg => { Sync.setCode(''); gErr(msg); };
  const doc = await Sync.fetchDoc();
  if (doc.error) return fail('Couldn\'t reach the server. Check your connection.');
  if (doc.status === 404 || !doc.fields.h_main?.stringValue) return fail('No home found with that code.');
  const info = JSON.parse(doc.fields.h_main.stringValue);
  const old = doc.fields['u_' + UID]?.stringValue ? JSON.parse(doc.fields['u_' + UID].stringValue) : null;
  if (old?.status === 'removed') return fail('An admin removed you from this home.');
  const active = old?.status === 'active';
  const status = active || !info.requireApproval ? 'active' : 'pending';
  Sync.put('u', UID, { uid: UID, name, role: active ? old.role : 'member', status, joined: Date.now() });
  App.invite = ''; App.err = '';
  await Sync.pull(); go('home');
  toast(status === 'pending' ? 'Request sent. Waiting for an admin.' : `Welcome to ${info.name}`);
};

Acts['g-check'] = async () => { await Sync.pull(); render(); toast(gate() ? 'Still waiting…' : 'You\'re in!'); };
Acts['g-reset'] = () => { Sync.setCode(''); resetLocalPlan(); App.err = ''; go('home'); };
Acts['g-cancel'] = () => { if (confirm('Cancel your request to join?')) leaveHome(); };

function leaveHome() {
  const m = myMember();
  if (m) {
    if (!canLeave(activeMembers(), UID)) { toast('Make another member an admin before you leave.'); return false; }
    Sync.put('u', UID, { ...m, status: 'left' });
  }
  Sync.setCode(''); resetLocalPlan(); go('home');
  return true;
}

// ---------- dashboard ----------
Screens.home = () => {
  const h = homeInfo(), today = dstr(new Date());
  const pend = isAdmin() ? pendingMembers().length : 0;
  const notices = sorted('n', (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.ts - a.ts);
  const myChores = Object.values(state.col.t).filter(c => !c.done && c.assignee === UID).length;
  const mine = (balances(Object.values(state.col.e))[UID] || 0) / 100;
  const guests = Object.values(state.col.g).filter(g => g.date === today && (g.status === 'expected' || g.status === 'arrived')).length;
  const issues = Object.values(state.col.i).filter(i => i.status !== 'resolved').length;
  const meals = SLOTS.map(s => [s, state.meals[`${today}|${s}`]]).filter(([, m]) => m);
  const toBuy = ticked().length;
  const tiles = [
    ['notices', 'bell', 'Notices', notices.length ? String(notices.length) : ''],
    ['chores', 'check', 'Chores', myChores ? `${myChores} yours` : ''],
    ['expenses', 'wallet', 'Expenses', mine ? (mine > 0 ? `+${money(mine)}` : `−${money(-mine)}`) : ''],
    ['guests', 'door', 'Guests', guests ? `${guests} today` : ''],
    ['issues', 'alert', 'Issues', issues ? `${issues} open` : ''],
    ['members', 'users', 'Group', String(activeMembers().length)],
  ];
  const n0 = notices[0];
  return `<div class="stack">
    <div class="greet"><h2>Hi, ${esc((state.me || '').split(' ')[0])} 👋</h2><p class="muted">${esc(h?.name || '')}</p></div>
    ${(() => {
      const dp = dayProgress(), mine = medalDates(UID), earned = !!state.col.k[medalId(UID, today)], streak = medalStreak(mine, today);
      return `<div class="card goal${earned ? ' earned' : ''}" data-act="open" data-id="chores"><div class="goal-medal">${medalSvg(46, earned)}</div>
        <div class="grow"><h3>${earned ? 'Gold medal earned today!' : dp.total ? "Today's goal" : 'No chores today'}</h3>
        <p class="muted">${earned ? 'Every chore done. Beautiful.' : dp.total ? `${dp.doneToday} of ${dp.total} done · finish them all for a gold medal` : 'Enjoy your day, or add a chore.'}</p>
        ${dp.total ? `<div class="bar"><i style="width:${Math.round(dp.doneToday / dp.total * 100)}%"></i></div>` : ''}
        ${mine.length ? `<small class="muted">🥇 ${mine.length} gold day${mine.length > 1 ? 's' : ''}${streak > 1 ? ` · 🔥 ${streak}-day streak` : ''}</small>` : ''}</div></div>`;
    })()}
    ${pend ? `<button class="banner" data-act="open" data-id="members">${icon('users', 20)}<span>${pend} join request${pend > 1 ? 's' : ''} waiting</span><b>Review</b></button>` : ''}
    <div class="grid">${tiles.map(t => `<button class="tile" data-act="open" data-id="${t[0]}">${icon(t[1], 26)}<strong>${t[2]}</strong><small>${esc(t[3]) || '&nbsp;'}</small></button>`).join('')}</div>
    <div class="card"><div class="between"><h3>Today's meals</h3><button class="link" data-act="open" data-id="plan">Plan</button></div>
      ${meals.length ? meals.map(([s, m]) => `<div class="row"><span class="tag">${s}</span><span class="grow">${esc(m.recipe?.title || m.query)}</span></div>`).join('') : '<p class="muted">Nothing planned for today.</p>'}</div>
    <div class="card"><div class="between"><h3>Groceries</h3><button class="link" data-act="open" data-id="shop">Open list</button></div>
      <p class="muted">${toBuy ? `${toBuy} item${toBuy > 1 ? 's' : ''} ticked to buy.` : 'No items ticked.'}</p></div>
    ${n0 ? `<div class="card"><div class="between"><h3>${n0.pinned ? '📌 ' : ''}${esc(n0.title)}</h3><button class="link" data-act="open" data-id="notices">All notices</button></div>
      ${n0.body ? `<p>${esc(n0.body.length > 140 ? n0.body.slice(0, 140) + '…' : n0.body)}</p>` : ''}<small class="muted">${esc(nameOf(n0.by))} · ${when(n0.ts)}</small></div>` : ''}
  </div>`;
};
Acts.open = id => go(id);
Acts.back = () => go('home');

// ---------- group: members, roles, invites, rules ----------
function memberRow(m, admin) {
  const self = m.uid === UID;
  return `<div class="row">${avatar(m.uid)}<div class="grow"><strong>${esc(m.name)}${self ? ' (you)' : ''}</strong>
      <small class="muted">${m.role === 'admin' ? 'Admin' : 'Member'}${medalDates(m.uid).length ? ` · 🥇 ${medalDates(m.uid).length}` : ''}</small></div>
    ${admin && !self ? `<button class="ghost sm" data-act="m-role" data-id="${m.uid}">${m.role === 'admin' ? 'Remove admin' : 'Make admin'}</button>
      <button class="ghost sm danger-text" data-act="m-remove" data-id="${m.uid}">Remove</button>` : ''}</div>`;
}

Screens.members = () => {
  const h = homeInfo(), admin = isAdmin(), list = activeMembers(), pend = pendingMembers();
  const approval = h?.requireApproval !== false;
  return `<div class="stack">
    <div class="card between"><div><small class="muted">Your home</small><h2>${esc(h?.name || 'Home')}</h2>
      <p class="muted">${list.length} member${list.length === 1 ? '' : 's'}${h?.created ? ' · since ' + when(h.created) : ''}</p></div>
      ${admin ? '<button class="ghost sm" data-act="h-rename">Edit</button>' : ''}</div>
    <div class="card"><h3>Invite roommates</h3>
      <p class="muted">Share this code. ${approval ? 'New people wait for an admin to approve them.' : 'Anyone with the code joins right away.'}</p>
      <div class="code">${esc(Sync.code)}</div>
      <div class="row2"><button class="ghost" data-act="h-copy">${icon('copy', 18)} Copy code</button><button class="primary" data-act="h-share">${icon('share', 18)} Share invite</button></div></div>
    ${admin && pend.length ? `<div class="card"><h3>Join requests <span class="count">${pend.length}</span></h3>
      ${pend.map(m => `<div class="row">${avatar(m.uid)}<div class="grow"><strong>${esc(m.name)}</strong><small class="muted">wants to join</small></div>
        <button class="ghost sm" data-act="m-reject" data-id="${m.uid}">Decline</button><button class="primary sm" data-act="m-approve" data-id="${m.uid}">Approve</button></div>`).join('')}</div>` : ''}
    <div class="card"><h3>Members</h3>${list.map(m => memberRow(m, admin)).join('')}</div>
    <div class="card"><div class="between"><h3>House rules</h3>${admin ? '<button class="ghost sm" data-act="h-rules">Edit</button>' : ''}</div>
      ${h?.rules ? `<p>${nl2br(h.rules)}</p>` : `<p class="muted">${admin ? 'Add rules everyone agrees on: quiet hours, guests, cleaning.' : 'No house rules set yet.'}</p>`}</div>
    ${admin ? `<div class="card"><label class="chk"><input type="checkbox" data-act="h-approval" ${approval ? 'checked' : ''}>
      <span><strong>Approve new members</strong><br><small class="muted">When on, people who join with the code wait for an admin.</small></span></label></div>` : ''}
    ${(() => {
      const c = Rem.cfg();
      return `<div class="card"><div class="between"><h3>Chore reminders</h3><button class="ghost sm" data-act="r-set">Settings</button></div>
        <p class="muted">${c.on ? `On · morning nudge at ${esc(c.digest)}${c.before ? ' · 1 hour before due' : ''}` : 'Off'}</p>
        ${c.on && Rem.blocked() ? '<p class="err">Notifications are blocked for MyHome. Allow them in your phone\'s app settings.</p>' : ''}
        <button class="ghost sm" data-act="r-test">Send a test notification</button></div>`;
    })()}
    <div class="card"><h3>Your profile</h3><div class="row">${avatar(UID, true)}<div class="grow"><strong>${esc(state.me)}</strong><small class="muted">${admin ? 'Admin' : 'Member'}</small></div>
      <button class="ghost sm" data-act="m-name">Change name</button></div></div>
    <button class="danger block" data-act="h-leave">Leave home</button>
  </div>`;
};

Acts['r-set'] = () => {
  const c = Rem.cfg();
  sheet('Chore reminders', [
    { name: 'on', type: 'check', label: 'Remind me about my chores', value: c.on },
    { name: 'digest', type: 'time', label: 'Morning nudge time', value: c.digest },
    { name: 'before', type: 'check', label: 'Also remind me 1 hour before a chore is due', value: c.before },
  ], v => {
    Rem.set({ on: v.on, digest: v.digest || '09:00', before: v.before });
    if (v.on && window.Android?.askNotifications) window.Android.askNotifications();
  });
};
Acts['r-test'] = () => Rem.test();
Acts['h-copy'] = () => { copyText(Sync.code); toast('Code copied'); };
Acts['h-share'] = () => shareInvite();
Acts['h-rename'] = () => sheet('Home name', [{ name: 'name', label: 'Name', value: homeInfo()?.name }],
  v => { if (!v.name) return 'Enter a name.'; Sync.put('h', 'main', { ...homeInfo(), name: v.name }); });
Acts['h-rules'] = () => sheet('House rules', [{ name: 'rules', type: 'textarea', label: 'Rules', value: homeInfo()?.rules, placeholder: 'Quiet hours after 11 pm\nGuests: tell the group first\nClean up after cooking' }],
  v => { Sync.put('h', 'main', { ...homeInfo(), rules: v.rules }); });
Acts['h-approval'] = (id, el) => { Sync.put('h', 'main', { ...homeInfo(), requireApproval: el.checked }); toast(el.checked ? 'New members need approval' : 'Anyone with the code can join'); };
Acts['h-leave'] = () => {
  if (confirm(`Leave "${homeInfo()?.name || 'this home'}"? Your plan on this phone is cleared.`)) leaveHome();
};

Acts['m-approve'] = id => { const m = state.col.u[id]; if (!m) return; Sync.put('u', id, { ...m, status: 'active' }); refresh(); toast(`${m.name} joined`); };
Acts['m-reject'] = id => { const m = state.col.u[id]; if (!m) return; Sync.put('u', id, { ...m, status: 'removed' }); refresh(); };
Acts['m-role'] = id => {
  const m = state.col.u[id]; if (!m) return;
  const to = m.role === 'admin' ? 'member' : 'admin';
  if (to === 'member' && adminCount() < 2) return toast('There must be at least one admin.');
  Sync.put('u', id, { ...m, role: to }); refresh(); toast(`${m.name} is now ${to === 'admin' ? 'an admin' : 'a member'}`);
};
Acts['m-remove'] = id => {
  const m = state.col.u[id]; if (!m) return;
  if (m.role === 'admin' && adminCount() < 2) return toast('You can\'t remove the only admin.');
  if (!confirm(`Remove ${m.name} from the home?`)) return;
  Sync.put('u', id, { ...m, status: 'removed' }); refresh();
};
Acts['m-name'] = () => sheet('Change your name', [{ name: 'name', label: 'Name', value: state.me }], v => {
  if (!v.name) return 'Enter a name.';
  state.me = v.name; save();
  const m = myMember(); if (m) Sync.put('u', UID, { ...m, name: v.name });
});
