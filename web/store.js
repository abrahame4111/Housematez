// Shared state, identity and permission helpers.
const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const nl2br = s => esc(s).replace(/\n/g, '<br>');
const dstr = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function rid(n = 8) {
  const a = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(n));
  return [...r].map(x => a[x % a.length]).join('');
}

// Collections synced to the home document: h = home info, u = members, n = notices,
// t = chores, e = expenses, g = guests, i = issues, k = gold medals, p = pantry items, s = home-help bookings, r = grocery price records.
const COLS = ['h', 'u', 'n', 't', 'e', 'g', 'i', 'k', 'p', 's', 'r'];
const blank = () => ({ me: '', meals: {}, checked: {}, bought: {}, col: Object.fromEntries(COLS.map(c => [c, {}])) });

function load() {
  try {
    const s = JSON.parse(localStorage.getItem('housematez'));
    if (s) { const b = blank(); return { ...b, ...s, col: { ...b.col, ...(s.col || {}) } }; }
  } catch { /* fall through */ }
  return blank();
}
let state = load();
function save() { try { localStorage.setItem('housematez', JSON.stringify(state)); } catch { /* private mode */ } }
// Items you've added while shopping carry the time you added them. They stay off the list for 36 hours, then come back
// if a meal still needs them. (Older marks were just true/false and count as expired.)
const BOUGHT_HOURS = 36;
const isBought = id => Date.now() - (Number(state.bought[id]) || 0) < BOUGHT_HOURS * 36e5;
const boughtNow = () => Object.fromEntries(Object.keys(state.bought).filter(isBought).map(id => [id, true]));

function resetLocalPlan() {
  state.meals = {}; state.checked = {}; state.bought = {};
  COLS.forEach(c => { state.col[c] = {}; });
  save();
}

// Who am I? The signed-in Firebase account's id (see auth.js). Read once at start-up, so signing in or out reloads the page.
// Before sign-in (or with no Firebase project) a random per-install id stands in so the screens can still render.
const UID = (() => {
  try {
    const a = JSON.parse(localStorage.getItem('housematez-auth') || 'null');
    if (a?.uid) return a.uid;
    let u = localStorage.getItem('housematez-uid');
    if (!u) { u = rid(10); localStorage.setItem('housematez-uid', u); }
    return u;
  } catch { return rid(10); }
})();

// ---- membership and permissions (enforced in the app; Firestore itself is open in test mode) ----
const homeInfo = () => state.col.h.main || null;
const myMember = () => state.col.u[UID] || null;
const byStatus = st => Object.values(state.col.u).filter(m => m.status === st && m.uid && m.name).sort((a, b) => a.name.localeCompare(b.name));
const activeMembers = () => byStatus('active');
const pendingMembers = () => byStatus('pending');
const isAdmin = () => { const m = myMember(); return !!m && m.status === 'active' && m.role === 'admin'; };
const adminCount = () => activeMembers().filter(m => m.role === 'admin').length;
const nameOf = id => state.col.u[id]?.name || 'Someone';
const canManage = item => isAdmin() || item.by === UID;   // admins can edit anything; others only their own
const sorted = (col, fn) => Object.values(state.col[col]).sort(fn);
