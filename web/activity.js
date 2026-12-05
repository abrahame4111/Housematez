// Activity alerts: a snappy ping when a roommate adds a meal, chore, notice, expense, guest, issue or pantry item.
// - App open: a toast (this file). App closed: a background check in the Android app (ActivityAlerts.java)
//   uses the same templates and rules, sent over by Act.sync() below.
// Rule: only NEW records by other people; never your own; the first sync only sets the baseline.

const ACT_TYPES = { m: 'Meals', t: 'Chores', n: 'Notices', e: 'Expenses', g: 'Guests', i: 'Issues', p: 'Pantry', s: 'Home help', k: 'Gold medals', u: 'Members' };
const ACT_SCREEN = { m: 'plan', t: 'chores', n: 'notices', e: 'expenses', g: 'guests', i: 'issues', p: 'pantry', s: 'help', k: 'home', u: 'members' };

// Placeholders: {who} {title} {slot} {when} {amount} {home}. Keep these short and punchy.
const ACT_TEMPLATES = {
  m: { title: '🍽️ {who} added {slot}', body: '{title} · {when}. Save me a plate! 😋' },
  t: { title: '🧹 {who} added a chore', body: '{title}. Who\'s up? 🙋' },
  t_mine: { title: '🧹 {who} gave you a chore', body: '{title}. You\'ve got this! 💪' },
  n: { title: '📌 {who} posted a notice', body: '{title}' },
  e: { title: '💸 {who} added {amount}', body: '{title}. Check your share.' },
  e_settle: { title: '✅ {who} settled up', body: '{amount} paid. Nice!' },
  g: { title: '🚪 {who} has a guest coming', body: '{title} · {when}' },
  i: { title: '🔧 {who} raised an issue', body: '{title}. Anyone free to fix?' },
  p: { title: '🥫 {who} stocked the pantry', body: '{title} is in!' },
  s: { title: '🧽 {who} booked {title}', body: '{when}. Someone needs to be home! 🚪' },
  s_mine: { title: '🚪 You\'re on door duty', body: '{who} booked {title} · {when}' },
  k: { title: '🥇 {who} won today\'s gold', body: 'Every chore done. Your turn? 😎' },
  u_pending: { title: '🙋 {who} wants to join', body: 'Tap to review the request.' },
  u_in: { title: '🎉 You\'re in!', body: 'Welcome to {home}.' },
};

const canonOf = typeof memberCanon === 'function' ? memberCanon : require('./logic.js').memberCanon;
const fmt12 = typeof time12 === 'function' ? time12 : require('./logic.js').time12;   // page: from logic.js; Node tests: required
const fillTpl = (t, v) => t.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
/** Same as Java's String.hashCode, so the app and the background check agree on "has this changed". */
const javaHash = s => { let h = 0; for (let i = 0; i < s.length; i++) h = (Math.imul(31, h) + s.charCodeAt(i)) | 0; return String(h); };
const whenWord = (ymd, today) => {
  const diff = Math.round((new Date(ymd + 'T00:00') - new Date(today + 'T00:00')) / 864e5);
  return diff === 0 ? 'today' : diff === 1 ? 'tomorrow' : diff === -1 ? 'yesterday' : new Date(ymd + 'T00:00').toLocaleDateString('en-GB', { weekday: 'short' });
};
const actMoney = n => '₹' + (Number.isInteger(+n) ? +n : (+n).toFixed(2));

/**
 * Turns one changed Firestore field into a notification, or null to stay quiet.
 * ctx: { me (uid), myName, myStatus, admin, users: {uid: name}, home, types: {m:true,...}, today }
 */
function describeEvent(field, value, isNew, ctx) {
  const i = field.indexOf('_'), type = field.slice(0, i);
  if (!ACT_TYPES[type] || ctx.types[type] === false || !value) return null;
  let o; try { o = JSON.parse(value); } catch { return null; }
  const name = id => ctx.users[id] || 'Someone', pick = (key, v) => ({ type, screen: ACT_SCREEN[type], title: fillTpl(ACT_TEMPLATES[key].title, v), body: fillTpl(ACT_TEMPLATES[key].body, v) });

  if (type === 'u') {                                              // joins and approvals
    if (field === 'u_' + ctx.me) return ctx.myStatus === 'pending' && o.status === 'active' ? pick('u_in', { home: ctx.home || 'the home' }) : null;
    return ctx.admin && o.status === 'pending' && o.uid !== ctx.me ? pick('u_pending', { who: o.name }) : null;
  }
  if (!isNew) return null;                                         // edits don't ping
  if (type === 'm') {                                              // meals store the adder's name, not an id
    if (!o.by || o.by.toLowerCase() === (ctx.myName || '').toLowerCase()) return null;
    const [day, slot] = (o.k || '|').split('|');
    return pick('m', { who: o.by, slot, title: o.query || '', when: day ? whenWord(day, ctx.today) : '' });
  }
  const by = type === 'k' ? o.uid : o.by;
  if (!by || by === ctx.me) return null;
  const v = { who: name(by), title: o.title || o.name || '', amount: o.amount !== undefined ? actMoney(o.amount) : '' };
  if (type === 'e') { if (o.kind === 'settle') { v.who = name(o.from); return pick('e_settle', v); } return pick('e', v); }
  if (type === 'g') v.when = o.date ? whenWord(o.date, ctx.today) : '';
  if (type === 's') {
    v.when = o.asap ? 'ASAP' : (o.date ? whenWord(o.date, ctx.today) : '') + (o.time ? ' ' + fmt12(o.time) : '');
    return pick(o.door === ctx.me ? 's_mine' : 's', v);
  }
  if (type === 't') return pick(o.assignee === ctx.me ? 't_mine' : 't', v);
  return pick(type, v);
}

/** Compares the document's fields with what we saw last time. First run (prev === null) only sets the baseline. */
function diffActivity(prev, fields, ctx) {
  const now = {}, events = [];
  for (const [name, v] of Object.entries(fields)) {
    const s = v.stringValue || '';
    let h; try { h = javaHash(name.startsWith('u_') ? canonOf(JSON.parse(s)) : s); } catch { h = javaHash(s); }   // members: only status, role and name count as a change
    now[name] = h;
    if (!prev || !s || prev[name] === h) continue;
    const ev = describeEvent(name, s, !(name in prev), ctx);
    if (ev) events.push(ev);
  }
  return { now, events };
}

const Act = {
  KEY: 'housematez-act', SEEN: 'housematez-seen', last: '', lastSeen: '',
  cfg() {
    const d = { on: true, types: Object.fromEntries(Object.keys(ACT_TYPES).map(k => [k, true])) };
    try { const s = JSON.parse(localStorage.getItem(this.KEY) || '{}'); return { ...d, ...s, types: { ...d.types, ...(s.types || {}) } }; } catch { return d; }
  },
  set(c) { try { localStorage.setItem(this.KEY, JSON.stringify(c)); } catch { /* private mode */ } this.last = ''; this.sync(); },
  loadSeen() { try { return JSON.parse(localStorage.getItem(this.SEEN)); } catch { return null; } },

  /** Tell the Android app what to watch (home, who I am, which alerts, the wording). Only when it changed. */
  sync() {
    const A = window.Android; if (!A?.setActivity) return;
    const c = this.cfg(), m = myMember();
    const json = JSON.stringify({
      on: !!(c.on && Sync.enabled() && m && m.status !== 'removed' && Fb.session()?.refreshToken), types: c.types, templates: ACT_TEMPLATES,
      projectId: Sync.cfg.projectId, apiKey: Sync.cfg.apiKey, refreshToken: Fb.session()?.refreshToken || '', code: Sync.code, uid: UID, name: state.me,
      admin: isAdmin(), pending: m?.status === 'pending', home: homeInfo()?.name || '',
    });
    if (json === this.last) return;
    this.last = json; A.setActivity(json);
  },

  /** Called by Sync.pull with the fresh document fields, BEFORE they're merged into state. */
  process(fields) {
    const c = this.cfg(), prev = this.loadSeen(), users = {};
    for (const [n, v] of Object.entries(fields)) if (n.startsWith('u_') && v.stringValue) { try { const u = JSON.parse(v.stringValue); if (u.name) users[u.uid || n.slice(2)] = u.name; } catch { /* skip */ } }
    const m = myMember();
    const { now, events } = diffActivity(prev, fields, { me: UID, myName: state.me, myStatus: m?.status, admin: isAdmin(), users, home: homeInfo()?.name, types: c.types, today: dstr(new Date()) });
    const json = JSON.stringify(now);
    try { localStorage.setItem(this.SEEN, json); } catch { /* private mode */ }
    if (window.Android?.syncSeen && json !== this.lastSeen) { this.lastSeen = json; window.Android.syncSeen(json); }   // keeps the background check from repeating what you've seen
    if (prev && c.on && events.length && !document.hidden && !gate()) {
      toast(events.length === 1 ? `${events[0].title}: ${events[0].body}` : `${events.length} new updates from your flat 👀`);
    }
  },
  reset() { try { localStorage.removeItem(this.SEEN); } catch { /* private mode */ } this.lastSeen = ''; },
};

if (typeof Acts !== 'undefined') {
  Acts['a-set'] = () => {
    const c = Act.cfg();
    sheet('Activity alerts', [
      { name: 'on', type: 'check', label: 'Ping me when roommates add things', value: c.on },
      { name: 'types', type: 'checks', label: 'Tell me about', value: Object.keys(ACT_TYPES).filter(k => c.types[k] !== false), options: Object.entries(ACT_TYPES).map(([v, l]) => ({ v, l })) },
    ], v => {
      Act.set({ on: v.on, types: Object.fromEntries(Object.keys(ACT_TYPES).map(k => [k, v.types.includes(k)])) });
      if (v.on && window.Android?.askNotifications) window.Android.askNotifications();
    });
  };
}

if (typeof module !== 'undefined') module.exports = { describeEvent, diffActivity, javaHash, whenWord, fillTpl, ACT_TEMPLATES };
