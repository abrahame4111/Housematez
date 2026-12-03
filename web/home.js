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
  // Android opens myhome:// links; on iPhone and in browsers a normal https link carries the code.
  const web = location.protocol.startsWith('http') ? `${location.origin}${location.pathname}?join=${Sync.code}` : '';
  const text = `Join "${homeInfo()?.name || 'my home'}" on MyHome 🏠\nHome code: ${Sync.code}\nOpen MyHome → Join with code, or tap: ${web || `myhome://join?code=${Sync.code}`}`;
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
    const tab = App.gtab === 'join' ? 'join' : App.gtab === 'login' ? 'login' : 'create';
    const seg = `<div class="seg"><button data-act="g-tab" data-id="create" class="${tab === 'create' ? 'on' : ''}">Create</button><button data-act="g-tab" data-id="join" class="${tab === 'join' ? 'on' : ''}">Join</button><button data-act="g-tab" data-id="login" class="${tab === 'login' ? 'on' : ''}">Sign in</button></div>`;
    const optional = `<details class="optional"${App.acct ? ' open' : ''}><summary>Add an email so you can sign back in later (optional)</summary>
        <label>Email<input id="gEmail" type="email" autocomplete="email" autocapitalize="none" placeholder="you@example.com"></label>
        <label>Password<input id="gPw" type="password" autocomplete="new-password" placeholder="At least ${Auth.MIN_PW} characters"></label></details>`;
    const head = `<div class="gate"><div class="logo"><img src="icon.png" alt="MyHome"></div><h1>MyHome</h1>
      <p class="lead">Plan meals, share groceries and run your flat together.</p>`;
    if (tab === 'login') return `${head}${seg}
      <p class="hint">Already in a home? Sign back in on this phone with the email and password you set up.</p>
      <label>Home code<input id="gCode" autocapitalize="none" autocomplete="off" placeholder="8-character code" value="${esc(App.invite)}"></label>
      <label>Email<input id="gEmail" type="email" autocomplete="email" autocapitalize="none" placeholder="you@example.com" value="${esc(state.email || '')}"></label>
      <label>Password<input id="gPw" type="password" autocomplete="current-password"></label>
      <button class="primary block" data-act="g-login">Sign in</button>
      <p class="hint">No sign-in set up yet? Ask an admin for the home code and use Join. You can add an email afterwards in Group.</p>
      <p class="err" id="gErr">${esc(App.err)}</p></div>`;
    return `${head}
      <label>Your name<input id="gMe" maxlength="24" placeholder="e.g. Abraham" value="${esc(state.me)}"></label>${seg}
      ${tab === 'join'
        ? `<label>Home code<input id="gCode" autocapitalize="none" autocomplete="off" placeholder="8-character code" value="${esc(App.invite)}"></label>${optional}
           <button class="primary block" data-act="g-join">Request to join</button><p class="hint">An admin of that home will approve your request.</p>`
        : `<label>Home name<input id="gHome" maxlength="30" placeholder="e.g. Flat 4B"></label>${optional}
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
  const email = Auth.clean($('#gEmail')?.value), pw = $('#gPw')?.value || '';
  const bad = Auth.check(email, pw, true); if (bad) { App.acct = true; return gErr(bad); }
  resetLocalPlan(); Sync.setCode(Sync.genCode());
  Sync.put('h', 'main', { name: home, requireApproval: true, rules: '', createdBy: UID, created: Date.now() });
  Sync.put('u', UID, { uid: UID, name, role: 'admin', status: 'active', joined: Date.now(), ...Auth.fields(email, pw, UID, Sync.code) });
  if (email && pw) { state.email = email; save(); }
  App.err = ''; App.acct = false; go('home');
  toast('Home created. Invite roommates from the Group tab.');
};

Acts['g-join'] = async () => {
  if (!Sync.configured()) return gErr('Sharing isn\'t set up: add your Firebase project to web/config.js.');
  const name = readName(); if (!name) return;
  const code = Sync.clean($('#gCode').value);
  if (!code) return gErr('Enter the home code.');
  const email = Auth.clean($('#gEmail')?.value), pw = $('#gPw')?.value || '';
  const bad = Auth.check(email, pw, true); if (bad) { App.acct = true; return gErr(bad); }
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
  const keep = old?.ek && !(email && pw) ? { ek: old.ek, pw: old.pw } : {};   // don't lose a sign-in that was already set up
  Sync.put('u', UID, { uid: UID, name, role: active ? old.role : 'member', status, joined: Date.now(), ...keep, ...Auth.fields(email, pw, UID, code) });
  if (email && pw) { state.email = email; save(); }
  App.invite = ''; App.err = ''; App.acct = false;
  await Sync.pull(); go('home');
  toast(status === 'pending' ? 'Request sent. Waiting for an admin.' : `Welcome to ${info.name}`);
};

// Sign back in: find the member with this email + password, then this phone becomes that member.
Acts['g-login'] = async () => {
  if (!Sync.configured()) return gErr('Sharing isn\'t set up: add your Firebase project to web/config.js.');
  const code = Sync.clean($('#gCode').value), email = Auth.clean($('#gEmail').value), pw = $('#gPw').value;
  if (!code) return gErr('Enter the home code.');
  if (!Auth.validEmail(email) || !pw) return gErr('Enter the email and password you set up.');
  gErr('Signing in…');
  const doc = await Sync.fetchDoc(code);
  if (doc.error) return gErr('Couldn\'t reach the server. Check your connection.');
  if (doc.status === 404 || !doc.fields.h_main?.stringValue) return gErr('No home found with that code.');
  const m = Auth.find(doc.fields, email, pw, code);
  if (!m) { await new Promise(r => setTimeout(r, 800)); return gErr('That email and password don\'t match anyone in this home.'); }
  if (m.status === 'removed') return gErr('An admin removed you from this home.');
  const info = JSON.parse(doc.fields.h_main.stringValue);
  if (m.status !== 'active') {      // you left earlier (or never got approved): signing in asks to join again
    const rec = { ...m, role: 'member', status: info.requireApproval ? 'pending' : 'active', joined: Date.now() };
    Sync.code = code;               // so patch() knows where to write
    await Sync.patch('u_' + m.uid, JSON.stringify(rec));
  }
  resetLocalPlan(); state.me = m.name; state.email = email; save();
  try { localStorage.setItem('myhome-uid', m.uid); localStorage.setItem('myhome-code', code); } catch { /* private mode */ }
  location.reload();                // UID is read once at start-up: reload so everything runs as this member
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
  const myChores = Object.values(state.col.t).filter(c => !c.done && !choreDoneToday(c) && !choreWaiting(c) && c.assignee === UID).length;
  const mine = (balances(Object.values(state.col.e))[UID] || 0) / 100;
  const guests = Object.values(state.col.g).filter(g => g.date === today && (g.status === 'expected' || g.status === 'arrived')).length;
  const issues = Object.values(state.col.i).filter(i => i.status !== 'resolved').length;
  const meals = SLOTS.map(s => [s, state.meals[`${today}|${s}`]]).filter(([, m]) => m);
  const toBuy = ticked().length;
  const mealsToday = meals.length, lows = lowCount();
  const tiles = [
    ['plan', 'meals', 'Meals', mealsToday ? `${mealsToday} today` : ''],
    ['shop', 'cart', 'Groceries', toBuy ? `${toBuy} to buy` : ''],
    ['pantry', 'pantry', 'Pantry', lows ? `${lows} low` : ''],
    ['notices', 'bell', 'Notices', notices.length ? String(notices.length) : ''],
    ['chores', 'check', 'Chores', myChores ? `${myChores} yours` : ''],
    ['expenses', 'wallet', 'Expenses', mine ? (mine > 0 ? `+${money(mine)}` : `−${money(-mine)}`) : ''],
    ['guests', 'door', 'Guests', guests ? `${guests} today` : ''],
    ['issues', 'alert', 'Issues', issues ? `${issues} open` : ''],
    ['help', 'sparkle', 'Home help', helpActive().length ? `${helpActive().length} upcoming` : ''],   // Group lives in the tab bar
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
    ${myMember() && !myMember().ek ? `<button class="banner" data-act="m-login">${icon('users', 20)}<span>Add an email so you can sign back in on a new phone</span><b>Set up</b></button>` : ''}
    ${nextVisitCard()}
    ${pend ? `<button class="banner" data-act="open" data-id="members">${icon('users', 20)}<span>${pend} join request${pend > 1 ? 's' : ''} waiting</span><b>Review</b></button>` : ''}
    <div class="grid">${tiles.map(t => `<button class="tile" data-act="open" data-id="${t[0]}">${icon(t[1], 26)}<strong>${t[2]}</strong><small>${esc(t[3]) || '&nbsp;'}</small></button>`).join('')}</div>
    <div class="card"><div class="between"><h3>Today's meals</h3><button class="link" data-act="open" data-id="plan">Plan</button></div>
      ${meals.length ? meals.map(([s, m]) => `<div class="row"><span class="tag">${s}</span><span class="grow">${esc(m.recipe?.title || m.query)}</span></div>`).join('') : '<p class="muted">Nothing planned for today.</p>'}</div>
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
    ${(() => {
      const c = Act.cfg(), n = Object.values(c.types).filter(Boolean).length;
      return `<div class="card"><div class="between"><h3>Activity alerts</h3><button class="ghost sm" data-act="a-set">Settings</button></div>
        <p class="muted">${c.on ? `On · ${n} of ${Object.keys(ACT_TYPES).length} kinds. Instant while the app is open, within about 15 minutes when it's closed.` : 'Off'}</p></div>`;
    })()}
    <div class="card"><h3>Your profile</h3><div class="row">${avatar(UID, true)}<div class="grow"><strong>${esc(state.me)}</strong><small class="muted">${admin ? 'Admin' : 'Member'}</small></div>
      <button class="ghost sm" data-act="m-name">Change name</button></div></div>
    <div class="card"><div class="between"><h3>Sign-in</h3><button class="ghost sm" data-act="m-login">${myMember()?.ek ? 'Change' : 'Set up'}</button></div>
      <p class="muted">${myMember()?.ek ? `Email sign-in is on${state.email ? ' (' + esc(state.email) + ')' : ''}. Use Sign in on a new phone with the home code.` : 'Add an email and password so you can get back into this home on a new phone or after reinstalling.'}</p>
      <button class="ghost block" data-act="h-signout">Sign out of this phone</button></div>
    <div class="card"><div class="between"><div><h3>Privacy &amp; data</h3><p class="muted">What MyHome keeps, and deleting your data.</p></div><button class="ghost sm" data-act="pv-open">Open</button></div></div>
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
Acts['m-login'] = () => {
  const m = myMember(); if (!m) return;
  sheet(m.ek ? 'Change sign-in' : 'Set up sign-in', [
    { name: 'email', type: 'email', label: 'Email', value: state.email || '', placeholder: 'you@example.com' },
    { name: 'pw', type: 'password', label: 'Password', placeholder: `At least ${Auth.MIN_PW} characters` },
    { name: 'pw2', type: 'password', label: 'Repeat password' },
  ], v => {
    const email = Auth.clean(v.email), bad = Auth.check(email, v.pw, false);
    if (bad) return bad;
    if (v.pw !== v.pw2) return 'The two passwords are different.';
    Sync.put('u', UID, { ...m, ...Auth.fields(email, v.pw, UID, Sync.code) });
    state.email = email; save(); toast('Sign-in saved');
  }, 'Save');
};
Acts['h-signout'] = () => {
  const m = myMember();
  const warn = m?.ek ? '' : '\n\nYou haven\'t set up an email sign-in, so you can only get back in by asking an admin to re-approve you.';
  if (!confirm(`Sign out of "${homeInfo()?.name || 'this home'}" on this phone? You stay a member.${warn}`)) return;
  Sync.setCode(''); resetLocalPlan(); App.err = ''; go('home');
};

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
