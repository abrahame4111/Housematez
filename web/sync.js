// Shared home via Firestore REST (no SDK). One document per home: households/{code}.
// Every record is its own field, so two roommates editing different things never overwrite each other:
//   m_YYYYMMDD_Slot meal, c_<slug> ticked, b_<slug> bought, and h_/u_/n_/t_/e_/g_/i_<id> for the COLS in store.js.
// Deleting writes '' (empty) so other phones know to drop it.
const Sync = {
  cfg: window.MYHOME_FIREBASE || {},
  code: (() => { try { return localStorage.getItem('myhome-code') || ''; } catch { return ''; } })(),
  status: '',
  enabled() { return !!(this.cfg.projectId && this.cfg.apiKey && this.code); },
  configured() { return !!(this.cfg.projectId && this.cfg.apiKey); },
  base(code = this.code) {
    return `https://firestore.googleapis.com/v1/projects/${this.cfg.projectId}/databases/(default)/documents/households/${encodeURIComponent(code)}`;
  },
  clean: c => String(c || '').trim().toLowerCase().replace(/[^a-z0-9-]/g, ''),
  genCode() { return rid(8); },   // 8 random characters: hard to guess
  setCode(c) {
    this.code = this.clean(c);
    if (typeof Act !== 'undefined') Act.reset();   // the 'what I've seen' record belongs to the previous home
    try { localStorage.setItem('myhome-code', this.code); } catch { /* private mode */ }
  },

  mealField: k => 'm_' + k.replace(/-/g, '').replace('|', '_'),
  slug: s => s.toLowerCase().replace(/[^a-z0-9]/g, '_'),

  async patch(field, value) {
    if (!this.enabled()) return;
    try {
      const r = await fetch(`${this.base()}?key=${this.cfg.apiKey}&updateMask.fieldPaths=${field}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ fields: { [field]: { stringValue: value } } })
      });
      this.setStatus(r.ok ? 'synced' : 'sync error ' + r.status);
    } catch { this.setStatus('offline'); }
  },
  /** Save a record in a collection locally and remotely; pass null to delete. */
  put(p, id, obj) {
    if (obj) state.col[p][id] = obj; else delete state.col[p][id];
    save();
    this.patch(`${p}_${id}`, obj ? JSON.stringify(obj) : '');
  },
  push(k) {                       // meal key like "2026-11-24|Lunch"
    const m = state.meals[k];
    this.patch(this.mealField(k), m ? JSON.stringify({ k, ...m, loading: undefined, alternatives: undefined }) : '');
  },
  pushChecked(id) { this.patch('c_' + this.slug(id), JSON.stringify({ id, v: !!state.checked[id] })); },
  pushBought(id) { this.patch('b_' + this.slug(id), JSON.stringify({ id, v: !!state.bought[id] })); },

  /** {status, fields} for the home document; status 404 = no such home; error = network problem. */
  async fetchDoc(code = this.code) {
    try {
      const r = await fetch(`${this.base(code)}?key=${this.cfg.apiKey}`);
      if (r.status === 404) return { status: 404 };
      if (!r.ok) return { status: r.status, error: true };
      return { status: 200, fields: (await r.json()).fields || {} };
    } catch { return { error: true }; }
  },

  async pull() {
    if (!this.enabled()) return this.setStatus('');
    const doc = await this.fetchDoc();
    if (doc.error) return this.setStatus('offline');
    if (doc.status === 404) return this.setStatus('synced');
    try { Act.process(doc.fields); } catch (e) { console.error('activity', e); }   // roommates' new items -> toast (before merging)
    const snap = () => JSON.stringify([state.meals, state.checked, state.bought, state.col]);
    const before = snap();
    for (const [name, v] of Object.entries(doc.fields)) {
      const s = v.stringValue, i = name.indexOf('_'), pfx = name.slice(0, i), rest = name.slice(i + 1);
      try {
        if (pfx === 'm') {
          if (!s) { for (const k of Object.keys(state.meals)) if (this.mealField(k) === name) delete state.meals[k]; }
          else { const { k, ...m } = JSON.parse(s); state.meals[k] = m; }
        } else if (pfx === 'c' && s) { const { id, v: on } = JSON.parse(s); state.checked[id] = on; }
        else if (pfx === 'b' && s) { const { id, v: on } = JSON.parse(s); state.bought[id] = on; }
        else if (COLS.includes(pfx)) { if (!s) delete state.col[pfx][rest]; else state.col[pfx][rest] = JSON.parse(s); }
      } catch { /* ignore a malformed field */ }
    }
    this.setStatus('synced');
    if (snap() !== before) {
      save();
      // Only hold back while someone is typing: a tapped button keeps focus, and must not block roommates' updates.
      const a = document.activeElement;
      const typing = a && a.closest?.('#meals, #view-dyn') && (a.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName) && !/^(checkbox|radio|button|submit)$/.test(a.type || ''));
      if (!typing) refresh();
    }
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
