// The home group: onboarding (create / join), approval gate, dashboard, members and roles.
const Screens = {}, Acts = {};
const App = { gtab: 'create', atab: 'up', email: '', invite: '', err: '' };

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
  // Android opens housematez:// links; on iPhone and in browsers a normal https link carries the code.
  const web = location.protocol.startsWith('http') ? `${location.origin}${location.pathname}?join=${Sync.code}` : '';
  const text = `Join "${homeInfo()?.name || 'my home'}" on HouseMatez 🏠\nHome code: ${Sync.code}\nOpen HouseMatez → Join with code, or tap: ${web || `housematez://join?code=${Sync.code}`}`;
  if (window.Android?.share) return window.Android.share(text);
  if (navigator.share) return navigator.share({ text }).catch(() => {});
  copyText(text); toast('Invite copied');
}

// ---------- gate: which screen must come before the app ----------
function gate() {
  if (Sync.configured() && !Fb.signedIn()) return 'signin';
  if (!Sync.code) return 'onboard';
  const m = myMember();
  if (!m) return 'loading';
  if (m.status === 'pending') return 'pending';
  if (m.status === 'removed') return 'removed';
  return m.status === 'active' ? null : 'onboard';
}

const gateLogo = '<div class="logo"><img src="icon.png" alt="HouseMatez"></div>';

const Gate = {
  signin() {
    const up = App.atab !== 'in';
    return `<div class="gate">${gateLogo}<h1>HouseMatez</h1>
      <p class="lead">${up ? 'Create your account to start or join a home.' : 'Welcome back. Sign in to get to your home.'}</p>
      <div class="seg"><button data-act="a-tab" data-id="up" class="${up ? 'on' : ''}">Create account</button><button data-act="a-tab" data-id="in" class="${up ? '' : 'on'}">Sign in</button></div>
      <label>Email<input id="aEmail" type="email" autocomplete="email" autocapitalize="none" placeholder="you@example.com" value="${esc(App.email || '')}"></label>
      <label>Password<input id="aPw" type="password" autocomplete="${up ? 'new-password' : 'current-password'}" placeholder="${up ? `At least ${MIN_PW} characters` : ''}"></label>
      <button class="primary block" data-act="a-submit">${up ? 'Create account' : 'Sign in'}</button>
      ${up ? '' : '<button class="link" data-act="a-reset">Forgot your password?</button>'}
      <p class="err" id="gErr">${esc(App.err)}</p>
      <p class="hint">${up ? 'Your email is only used to sign you in and recover your account.' : ''}</p></div>`;
  },
  onboard() {
    const join = App.gtab === 'join';
    return `<div class="gate">${gateLogo}<h1>HouseMatez</h1>
      <p class="lead">Plan meals, share groceries and run your flat together.</p>
      <label>Your name<input id="gMe" maxlength="24" placeholder="e.g. Abraham" value="${esc(state.me)}"></label>
      <div class="seg"><button data-act="g-tab" data-id="create" class="${join ? '' : 'on'}">Create a home</button><button data-act="g-tab" data-id="join" class="${join ? 'on' : ''}">Join with code</button></div>
      ${join
        ? `<label>Home code<input id="gCode" autocapitalize="none" autocomplete="off" placeholder="8-character code" value="${esc(App.invite)}"></label>
           <button class="primary block" data-act="g-join">Request to join</button><p class="hint">An admin of that home will approve your request.</p>`
        : `<label>Home name<input id="gHome" maxlength="30" placeholder="e.g. Flat 4B"></label>
           <button class="primary block" data-act="g-create">Create home</button><p class="hint">You become the admin, then invite your roommates.</p>`}
      <p class="err" id="gErr">${esc(App.err)}</p>
      <p class="hint">Signed in as ${esc(Fb.email())}. <button class="link" data-act="h-signout">Not you? Sign out</button></p></div>`;
  },
  loading() {
    return `<div class="gate">${gateLogo}<h1>Loading your home…</h1><p class="lead">Fetching the latest from your roommates.</p>
      <button class="ghost block" data-act="g-check">Try again</button><button class="ghost block" data-act="g-reset">Start over</button></div>`;
  },
  pending() {
    return `<div class="gate"><div class="logo">⏳</div><h1>Waiting for approval</h1>
      <p class="lead">An admin of ${esc(homeInfo()?.name || 'this home')} needs to approve you. This page updates by itself.</p>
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
const NO_SERVER = "Couldn't reach the server. Check your connection.";
const refused = (r, what) => r.error ? NO_SERVER : r.status === 403 ? `The server refused this (${what}). Check that the security rules are published: see docs/FIREBASE_SETUP.md.` : `Something went wrong (error ${r.status}).`;

// ---- account: email + password through Firebase Authentication ----
Acts['a-tab'] = id => { App.email = $('#aEmail')?.value || App.email; App.atab = id; App.err = ''; render(); };
Acts['a-submit'] = async () => {
  const up = App.atab !== 'in', email = Fb.clean($('#aEmail')?.value), pw = $('#aPw')?.value || '';
  App.email = email;
  const bad = Fb.check(email, pw, up);
  if (bad) return gErr(bad);
  gErr(up ? 'Creating your account…' : 'Signing in…');
  try { await (up ? Fb.signUp(email, pw) : Fb.signIn(email, pw)); } catch (e) { return gErr(Fb.friendly(e.message)); }
  location.reload();     // UID is read once at start-up: reload so everything runs as this account
};
Acts['a-reset'] = async () => {
  const email = Fb.clean($('#aEmail')?.value);
  if (!validEmail(email)) return gErr('Enter your email above first.');
  try { await Fb.reset(email); gErr(''); toast('If that email has an account, a reset link is on its way.'); } catch (e) { gErr(Fb.friendly(e.message)); }
};
Acts['a-pw'] = async () => {
  try { await Fb.reset(Fb.email()); toast(`Password reset link sent to ${Fb.email()}`); } catch (e) { toast(Fb.friendly(e.message)); }
};
Acts['h-signout'] = async () => {
  if (!(await ask({ emoji: '👋', title: 'Sign out of HouseMatez?', text: 'You stay in your home and can sign back in any time.', ok: 'Sign out' }))) return;
  try { window.Android?.setReminders?.('[]'); window.Android?.setActivity?.(JSON.stringify({ on: false })); } catch { /* not in the app */ }
  Fb.signOut(); Sync.setCode(''); resetLocalPlan();
  location.reload();
};

// ---- creating and joining a home ----
Acts['g-tab'] = id => { const n = $('#gMe'); if (n) { state.me = n.value.trim(); save(); } App.gtab = id; App.err = ''; render(); };

Acts['g-create'] = async () => {
  const name = readName(); if (!name) return;
  const home = ($('#gHome').value || '').trim();
  if (!home) return gErr('Give your home a name.');
  gErr('Creating your home…');
  resetLocalPlan(); Sync.setCode(Sync.genCode());
  const fail = msg => { Sync.setCode(''); gErr(msg); };
  const info = { name: home, requireApproval: true, rules: '', createdBy: UID, created: Date.now(), budget: 0 };
  const a = await Sync.writeMeta(info);                          // first the home, then me as its admin: the rules check this order
  if (!a.ok) return fail(refused(a, 'creating the home'));
  const me = { uid: UID, name, role: 'admin', status: 'active', joined: Date.now() };
  const b = await Sync.writeMember(UID, me);
  if (!b.ok) return fail(refused(b, 'adding you as admin'));
  state.col.h.main = info; state.col.u[UID] = me; save();
  Sync.saveProfile();
  App.err = ''; go('home');
  toast('Home created. Invite roommates from the Group tab.');
};

Acts['g-join'] = async () => {
  const name = readName(); if (!name) return;
  const code = Sync.clean($('#gCode').value);
  if (!code) return gErr('Enter the home code.');
  gErr('Looking for that home…');
  resetLocalPlan(); Sync.setCode(code);
  const fail = msg => { Sync.setCode(''); gErr(msg); };
  const meta = await Sync.getMeta();
  if (meta.error) return fail(NO_SERVER);
  if (!meta.ok) return fail(meta.status === 404 || meta.status === 403 ? 'No home found with that code.' : `Couldn't check that code (error ${meta.status}).`);
  const mine = await Sync.getMember(UID);
  if (mine.ok && mine.data.status === 'removed') return fail('An admin removed you from this home.');
  let rec = mine.ok ? mine.data : null;
  if (!rec || rec.status === 'left') {                           // already active or pending? just go in
    rec = { uid: UID, name, role: 'member', status: meta.data.requireApproval === false ? 'active' : 'pending', joined: Date.now() };
    const w = await Sync.writeMember(UID, rec);
    if (!w.ok) return fail(refused(w, 'joining'));
  }
  state.col.h.main = meta.data; state.col.u[UID] = rec; save();
  Sync.saveProfile();
  App.invite = ''; App.err = '';
  try { localStorage.removeItem('housematez-invite'); } catch { /* private mode */ }
  await Sync.pull(); go('home');
  toast(rec.status === 'pending' ? 'Request sent. Waiting for an admin.' : `Welcome to ${meta.data.name}`);
};

Acts['g-check'] = async () => { await Sync.pull(); render(); toast(gate() ? 'Still waiting…' : "You're in!"); };
Acts['g-reset'] = () => { Sync.setCode(''); resetLocalPlan(); Sync.saveProfile(true); App.err = ''; go('home'); };
Acts['g-cancel'] = async () => { if (await ask({ title: 'Cancel your request?', text: 'You can ask to join again later with the home code.', ok: 'Cancel request', cancel: 'Keep waiting' })) leaveHome(); };

/** Leave the home: your member record becomes "left" (as a plain member, so you can rejoin) and this phone forgets it. */
async function leaveHome() {
  const m = myMember();
  if (m) {
    if (!canLeave(activeMembers(), UID)) { toast('Make another member an admin before you leave.'); return false; }
    await Sync.writeMember(UID, { ...m, status: 'left', role: 'member' });
  }
  Sync.setCode(''); resetLocalPlan(); Sync.saveProfile(true); go('home');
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
  const meals = SLOTS.map(s => [s, dishesFor(today, s)]).filter(([, d]) => d.length);   // [slot, dishes]
  const toBuy = ticked().length;
  const mealsToday = meals.reduce((n, [, d]) => n + d.length, 0), lows = lowCount();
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
    ${nextVisitCard()}
    ${pend ? `<button class="banner" data-act="open" data-id="members">${icon('users', 20)}<span>${pend} join request${pend > 1 ? 's' : ''} waiting</span><b>Review</b></button>` : ''}
    <div class="grid">${tiles.map(t => `<button class="tile" data-act="open" data-id="${t[0]}">${icon(t[1], 26)}<strong>${t[2]}</strong><small>${esc(t[3]) || '&nbsp;'}</small></button>`).join('')}</div>
    <div class="card"><div class="between"><h3>Today's meals</h3><button class="link" data-act="open" data-id="plan">Plan</button></div>
      ${meals.length ? meals.map(([s, d]) => `<div class="row"><span class="tag">${s}</span><span class="grow">${d.map(({ m }) => esc(m.recipe?.title || m.query)).join(', ')}</span></div>`).join('') : '<p class="muted">Nothing planned for today.</p>'}</div>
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
        ${c.on && Rem.blocked() ? '<p class="err">Notifications are blocked for HouseMatez. Allow them in your phone\'s app settings.</p>' : ''}
        <button class="ghost sm" data-act="r-test">Send a test notification</button></div>`;
    })()}
    ${(() => {
      const c = Act.cfg(), n = Object.values(c.types).filter(Boolean).length;
      return `<div class="card"><div class="between"><h3>Activity alerts</h3><button class="ghost sm" data-act="a-set">Settings</button></div>
        <p class="muted">${c.on ? `On · ${n} of ${Object.keys(ACT_TYPES).length} kinds. Instant while the app is open, within about 15 minutes when it's closed.` : 'Off'}</p></div>`;
    })()}
    <div class="card"><h3>Your profile</h3><div class="row">${avatar(UID, true)}<div class="grow"><strong>${esc(state.me)}</strong><small class="muted">${admin ? 'Admin' : 'Member'}</small></div>
      <button class="ghost sm" data-act="m-name">Change name</button></div></div>
    <div class="card"><h3>Account</h3><p class="muted">Signed in as ${esc(Fb.email())}.</p>
      <div class="row2"><button class="ghost" data-act="a-pw">Change password</button><button class="ghost" data-act="h-signout">Sign out</button></div></div>
    <div class="card"><div class="between"><div><h3>Privacy &amp; data</h3><p class="muted">What HouseMatez keeps, and deleting your data.</p></div><button class="ghost sm" data-act="pv-open">Open</button></div></div>
    <button class="danger block" data-act="h-leave">Leave home</button>
    <p class="hint center">HouseMatez ${esc(window.Android?.appVersion?.() || 'web')}</p>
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
Acts['h-leave'] = async () => {
  if (await ask({ emoji: '🚪', title: `Leave "${homeInfo()?.name || 'this home'}"?`, text: 'Your plan on this phone is cleared. You can ask to join again later with the home code.', ok: 'Leave home', danger: true })) leaveHome();
};

Acts['m-approve'] = id => { const m = state.col.u[id]; if (!m) return; Sync.put('u', id, { ...m, status: 'active' }); refresh(); toast(`${m.name} joined`); };
Acts['m-reject'] = id => { const m = state.col.u[id]; if (!m) return; Sync.put('u', id, { ...m, status: 'removed' }); refresh(); };
Acts['m-role'] = id => {
  const m = state.col.u[id]; if (!m) return;
  const to = m.role === 'admin' ? 'member' : 'admin';
  if (to === 'member' && adminCount() < 2) return toast('There must be at least one admin.');
  Sync.put('u', id, { ...m, role: to }); refresh(); toast(`${m.name} is now ${to === 'admin' ? 'an admin' : 'a member'}`);
};
Acts['m-remove'] = async id => {
  const m = state.col.u[id]; if (!m) return;
  if (m.role === 'admin' && adminCount() < 2) return toast('You can\'t remove the only admin.');
  if (!(await ask({ title: `Remove ${m.name}?`, text: "They lose access to the home straight away and can't rejoin with the code.", ok: 'Remove', danger: true }))) return;
  Sync.put('u', id, { ...m, status: 'removed' }); refresh();
};
Acts['m-name'] = () => sheet('Change your name', [{ name: 'name', label: 'Name', value: state.me }], v => {
  if (!v.name) return 'Enter a name.';
  state.me = v.name; save();
  const m = myMember(); if (m) Sync.put('u', UID, { ...m, name: v.name });
});
