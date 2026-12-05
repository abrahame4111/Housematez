// Shared home via Firestore REST (no SDK), always signed in (auth.js) and checked by firestore.rules.
//   households/{code}                 the records: one field per item (m_ meals, c_ ticked, b_ bought, n_ t_ e_ g_ i_ k_ p_ s_ r_ <id>)
//   households/{code}/members/{uid}   who is in the home and their role/status (typed fields the rules can check)
//   households/{code}/meta/home       the home's name, rules, approval setting and budget (admins only can change it)
//   users/{uid}                       which home this account belongs to, so a new phone finds it again
// Deleting a record writes '' (empty) so other phones know to drop it.
const Sync = {
  cfg: window.MYHOME_FIREBASE || {},
  code: (() => { try { return localStorage.getItem('myhome-code') || ''; } catch { return ''; } })(),
  status: '',
  tick: 0,
  enabled() { return !!(this.cfg.projectId && this.cfg.apiKey && this.code && Fb.signedIn()); },
  configured() { return !!(this.cfg.projectId && this.cfg.apiKey); },
  root() { return `https://firestore.googleapis.com/v1/projects/${this.cfg.projectId}/databases/(default)/documents`; },
  base(code = this.code) { return `${this.root()}/households/${encodeURIComponent(code)}`; },
  clean: c => String(c || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, ''),
  genCode() { return rid(8); },   // 8 random characters: hard to guess
  setCode(c) {
    this.code = this.clean(c);
    if (typeof Act !== 'undefined') Act.reset();   // the 'what I've seen' record belongs to the previous home
    try { localStorage.setItem('myhome-code', this.code); } catch { /* private mode */ }
  },

  mealField: k => 'm_' + k.replace(/-/g, '').replace('|', '_'),
  slug: s => s.toLowerCase().replace(/[^a-z0-9]/g, '_'),

  /** One signed-in request: {ok, status, json}; error:true when the network failed. */
  async call(method, url, body) {
    try {
      const r = await Fb.fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
      return { ok: r.ok, status: r.status, json: await r.json().catch(() => null) };
    } catch { return { ok: false, status: 0, error: true }; }
  },
  note(r) { this.setStatus(r.ok ? 'synced' : r.error ? 'offline' : 'sync error ' + r.status); return r; },

  // ---- records (one field each in the home document) ----
  async patch(field, value) {
    if (!this.enabled()) return;
    return this.note(await this.call('PATCH', `${this.base()}?updateMask.fieldPaths=${field}`, { fields: { [field]: { stringValue: value } } }));
  },

  // ---- typed documents: members, home info, profile ----
  writeDoc(url, obj) {
    const mask = Object.keys(obj).filter(k => obj[k] !== undefined).map(k => `updateMask.fieldPaths=${encodeURIComponent(k)}`).join('&');
    return this.call('PATCH', `${url}?${mask}`, { fields: toFs(obj) });
  },
  writeMember(uid, m) { return this.writeDoc(`${this.base()}/members/${uid}`, { uid: m.uid, name: m.name, role: m.role, status: m.status, joined: m.joined }); },
  writeMeta(i) {
    return this.writeDoc(`${this.base()}/meta/home`, { name: i.name, requireApproval: i.requireApproval !== false, rules: i.rules || '', createdBy: i.createdBy, created: i.created, budget: i.budget || 0 });
  },
  async getTyped(url) { const r = await this.call('GET', url); return { ...r, data: r.ok ? fromFs(r.json?.fields) : null }; },
  getMember(uid) { return this.getTyped(`${this.base()}/members/${uid}`); },
  getMeta(code) { return this.getTyped(`${this.base(code)}/meta/home`); },
  async listMembers() {
    const r = await this.call('GET', `${this.base()}/members?pageSize=100`);
    return { ...r, list: r.ok ? (r.json?.documents || []).map(d => fromFs(d.fields)) : [] };
  },

  /** Save a record in a collection locally and remotely; pass null to delete. Members and home info go to their protected documents. */
  put(p, id, obj) {
    if (obj) state.col[p][id] = obj; else delete state.col[p][id];
    save();
    if (p === 'u') return obj ? this.writeMember(id, obj).then(r => this.note(r)) : undefined;
    if (p === 'h') return obj ? this.writeMeta(obj).then(r => this.note(r)) : undefined;
    return this.patch(`${p}_${id}`, obj ? JSON.stringify(obj) : '');
  },
  push(k) {                       // meal key like "2026-11-24|Lunch"
    const m = state.meals[k];
    this.patch(this.mealField(k), m ? JSON.stringify({ k, ...m, loading: undefined, alternatives: undefined }) : '');
  },
  pushChecked(id) { this.patch('c_' + this.slug(id), JSON.stringify({ id, v: !!state.checked[id] })); },
  pushBought(id) { this.patch('b_' + this.slug(id), JSON.stringify({ id, v: !!state.bought[id] })); },

  // ---- profile: remembers which home this account is in, so signing in on a new phone brings it back ----
  profileUrl() { return `${this.root()}/users/${UID}`; },
  saveProfile(clear) {
    return this.writeDoc(this.profileUrl(), { homeCode: clear ? '' : this.code, name: state.me || '', updated: Date.now() });
  },
  deleteProfile() { return this.call('DELETE', this.profileUrl()); },
  async restoreHome() {
    const p = await this.getTyped(this.profileUrl());
    if (!p.ok || !p.data?.homeCode) return false;
    this.setCode(p.data.homeCode);
    if (p.data.name && !state.me) { state.me = p.data.name; save(); }
    return true;
  },

  async pull() {
    if (!this.enabled()) return this.setStatus('');
    const snap = () => JSON.stringify([state.meals, state.checked, state.bought, state.col]);
    const before = snap(), prevStatus = myMember()?.status;

    // 1. My own membership. Everyone signed in may read their own member record, nobody else's until they're active.
    const mine = await this.getMember(UID);
    if (mine.error) return this.setStatus('offline');
    if (mine.ok) state.col.u[UID] = mine.data;
    else if (mine.status === 404 || mine.status === 403) delete state.col.u[UID];
    else return this.setStatus('sync error ' + mine.status);
    if (mine.data?.status !== 'active') {                     // pending, removed, left, or not a member: nothing else is readable
      const meta = await this.getMeta();
      if (meta.ok) state.col.h.main = meta.data;
      this.setStatus('synced');
      return this.finish(before, snap);
    }
    if (prevStatus === 'pending') toast(`You're in! Welcome to ${state.col.h.main?.name || 'the home'} 🎉`);

    // 2. Records every time; the member list and home info less often (they rarely change).
    const slow = this.tick++ % 8 === 0 || !state.col.h.main;
    const [doc, mem, meta] = await Promise.all([this.call('GET', this.base()), slow ? this.listMembers() : null, slow ? this.getMeta() : null]);
    if (doc.error) return this.setStatus('offline');
    if (!doc.ok && doc.status !== 404) return this.setStatus('sync error ' + doc.status);
    const fields = doc.ok ? (doc.json?.fields || {}) : {};
    const members = mem?.ok ? Object.fromEntries(mem.list.map(m => [m.uid, m])) : null;
    // Activity alerts compare the records and the member list with what was seen last time (before merging).
    try {
      const asFields = Object.fromEntries(Object.values(members || state.col.u).map(m => ['u_' + m.uid, { stringValue: JSON.stringify(m) }]));
      Act.process({ ...fields, ...asFields });
    } catch (e) { console.error('activity', e); }
    if (members) state.col.u = members;
    if (meta?.ok) state.col.h.main = meta.data;
    for (const [name, v] of Object.entries(fields)) {
      const s = v.stringValue, i = name.indexOf('_'), pfx = name.slice(0, i), rest = name.slice(i + 1);
      try {
        if (pfx === 'm') {
          if (!s) { for (const k of Object.keys(state.meals)) if (this.mealField(k) === name) delete state.meals[k]; }
          else { const { k, ...m } = JSON.parse(s); state.meals[k] = m; }
        } else if (pfx === 'c' && s) { const { id, v: on } = JSON.parse(s); state.checked[id] = on; }
        else if (pfx === 'b' && s) { const { id, v: on } = JSON.parse(s); state.bought[id] = on; }
        else if (pfx !== 'u' && pfx !== 'h' && COLS.includes(pfx)) { if (!s) delete state.col[pfx][rest]; else state.col[pfx][rest] = JSON.parse(s); }
      } catch { /* ignore a malformed field */ }
    }
    this.setStatus('synced');
    this.finish(before, snap);
  },
  finish(before, snap) {
    if (snap() === before) return;
    save();
    // Only hold back while someone is typing: a tapped button keeps focus, and must not block roommates' updates.
    const a = document.activeElement;
    const typing = a && a.closest?.('#meals, #view-dyn') && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !/^(checkbox|radio|button|submit)$/.test(a.type || ''));
    if (!typing) refresh();
  },
  setStatus(s) { this.status = s; const el = document.getElementById('syncStatus'); if (el) { el.textContent = s; el.hidden = !s; } },
  // Polling (Firestore REST has no push): every 3s while the app is on screen, nothing while it is hidden,
  // and an immediate pull when it comes back. One pull at a time so slow networks don't pile up requests.
  async safePull() {
    if (this.busy || document.hidden) return;
    this.busy = true;
    try { await this.pull(); } finally { this.busy = false; }
  },
  start() {
    this.safePull();
    setInterval(() => this.safePull(), 3000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.safePull(); });
    window.addEventListener('focus', () => this.safePull());
  }
};
