// Loads the app's scripts in the same order as index.html inside a pretend page (no browser, no phone, no network),
// then renders every screen. It catches the mistakes a syntax check can't: a script using something a LATER script
// defines, a button wired to a missing element, a screen that throws while drawing.
//   node tools/load_check.js
const fs = require('fs'), vm = require('vm'), path = require('path');
const web = path.join(__dirname, '..', 'web');
const html = fs.readFileSync(path.join(web, 'index.html'), 'utf8');
const order = [...html.matchAll(/<script src="([^"]+)"><\/script>/g)].map(m => m[1]);
const pageIds = new Set([...html.matchAll(/\bid="([^"]+)"/g)].map(m => m[1]));

// ---- a pretend page: every element accepts anything and remembers what was assigned to it ----
const elements = new Map();
function makeEl(name) {
  const store = {};
  return new Proxy(function () {}, {
    get(_, k) {
      if (k in store) return store[k];
      if (k === 'then' || k === Symbol.toPrimitive) return undefined;
      if (k === 'classList') return { add() {}, remove() {}, toggle() {}, contains: () => false };
      if (k === 'dataset') return {};
      if (k === 'style') return new Proxy({}, { set: () => true, get: () => '' });
      if (k === 'value' || k === 'textContent' || k === 'innerHTML') return '';
      if (k === 'hidden') return false;
      if (k === 'querySelectorAll' || k === 'children') return () => [];
      if (k === 'closest') return () => null;
      if (k === 'querySelector') return s => makeEl(name + ' ' + s);
      return () => makeEl(name + '.' + String(k));
    },
    set(_, k, v) { store[k] = v; return true; },
    apply() { return makeEl(name + '()'); },
  });
}
const cached = sel => { if (!elements.has(sel)) elements.set(sel, makeEl(sel)); return elements.get(sel); };
const ls = new Map();
const document = {
  querySelector: cached, getElementById: id => cached('#' + id), querySelectorAll: () => [], createElement: t => makeEl(t),
  addEventListener() {}, body: makeEl('body'), hidden: false, activeElement: null,
};
const ctx = vm.createContext({
  document, console, setTimeout, clearTimeout, setInterval: () => 0, URLSearchParams, encodeURIComponent, unescape,
  localStorage: { getItem: k => (ls.has(k) ? ls.get(k) : null), setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k), clear: () => ls.clear() },
  crypto: { getRandomValues: a => { for (let i = 0; i < a.length; i++) a[i] = Math.floor(Math.random() * 256); return a; } },
  navigator: {}, history: { replaceState() {} }, location: { search: '', protocol: 'file:', origin: '', pathname: '/', reload() {} },
  matchMedia: () => ({ matches: false }), fetch: async () => ({ ok: false, status: 0, json: async () => ({}) }),
  confirm: () => true, alert() {}, innerWidth: 400, innerHeight: 800, scrollTo() {},
});
ctx.window = ctx;
ctx.addEventListener = () => {};

// A signed-in admin of a home with a bit of everything, so the screens have something to draw.
const NOW = Date.now(), TODAY = new Date().toISOString().slice(0, 10);
ls.set('housematez-auth', JSON.stringify({ uid: 'u1', email: 'me@example.com', idToken: 't', refreshToken: 'r', exp: NOW + 3.6e6 }));
ls.set('housematez-code', 'abc12345');
ls.set('housematez', JSON.stringify({
  me: 'Abraham', meals: {}, checked: {}, bought: {},
  col: {
    h: { main: { name: 'Flat 4B', requireApproval: true, rules: '', createdBy: 'u1', created: NOW, budget: 1000 } },
    u: { u1: { uid: 'u1', name: 'Abraham', role: 'admin', status: 'active', joined: NOW }, u2: { uid: 'u2', name: 'Shravan', role: 'member', status: 'pending', joined: NOW } },
    n: { n1: { id: 'n1', title: 'Water off', body: '2-4 pm', by: 'u1', ts: NOW } }, t: { t1: { id: 't1', title: 'Trash', assignee: 'u1', due: TODAY, every: 1, by: 'u1', created: NOW } },
    e: { e1: { id: 'e1', kind: 'expense', cat: 'groceries', store: 'zepto', title: 'Groceries', amount: 500, paidBy: 'u1', split: ['u1'], by: 'u1', ts: NOW } },
    g: { g1: { id: 'g1', name: 'Riya', date: TODAY, status: 'expected', by: 'u1', ts: NOW } }, i: { i1: { id: 'i1', title: 'Tap', status: 'open', by: 'u1', ts: NOW } },
    k: {}, p: { p1: { id: 'p1', name: 'Rice', cat: 'Staples', qty: 1, unit: 'kg', low: 1, usual: 5, by: 'u1', ts: NOW } },
    s: { s1: { id: 's1', service: 'dishes', title: 'Dishwashing', status: 'requested', date: TODAY, mins: 30, door: 'u1', split: ['u1'], by: 'u1', ts: NOW } },
    r: { r1: { id: 'r1', item: 'Milk', store: 'blinkit', price: 30, date: TODAY, by: 'u1' } },
  },
}));

const problems = [];
const note = (what, e) => problems.push(`${what}: ${e && e.stack ? e.stack.split('\n').slice(0, 2).join(' | ') : e}`);

for (const file of order) {
  try { vm.runInContext(fs.readFileSync(path.join(web, file), 'utf8'), ctx, { filename: file }); }
  catch (e) { note(`LOAD ${file}`, e); }
}

// Every [data-id] button and handler the page promises: these elements must have a click handler by now.
for (const id of ['uploadReceipt', 'startShop', 'shareList', 'prevWeek', 'nextWeek']) {
  if (!pageIds.has(id)) continue;
  if (typeof cached('#' + id).onclick !== 'function') problems.push(`BUTTON #${id} has no click handler (its script probably failed to load)`);
}

// Draw every screen. The meal plan gets a dish so its card draws too.
const run = code => { try { return vm.runInContext(code, ctx); } catch (e) { note(`RENDER ${code}`, e); } };
run("state.meals['" + TODAY + "|Dinner|abcde'] = { query: 'Rice', by: 'Abraham', ts: Date.now(), recipe: { title: 'Plain Rice', ingredients: [{ item: 'rice', qty: '1 cup' }] }, alternatives: [] }");
for (const v of ['home', 'plan', 'shop', 'pantry', 'members', 'notices', 'chores', 'expenses', 'guests', 'issues', 'help', 'shopflow', 'privacy', 'record']) {
  if (v === 'shopflow') run('startShopping()');
  run(`go('${v}')`);
}
run("recLoad(['blinkit','Amul Butter 100 g x 2\t₹112','Delivery charge\t₹25','Grand total\t₹137']); go('record'); Acts['rec-edit']('0');");
run("Gate.signin(); Gate.onboard(); Gate.loading(); Gate.pending(); Gate.removed();");

// Elements the scripts look up by id must exist in the page (or be drawn by a screen's own template).
const OPTIONAL = new Set(['badgeShop']);   // looked up on purpose: the code checks it exists first
const jsText = order.map(f => fs.readFileSync(path.join(web, f), 'utf8')).join('\n');
const drawn = new Set([...jsText.matchAll(/\bid="([^"$]+)"/g)].map(m => m[1]));
for (const m of jsText.matchAll(/\$\('#([A-Za-z0-9_-]+)'\)/g)) {
  if (!pageIds.has(m[1]) && !drawn.has(m[1]) && !OPTIONAL.has(m[1])) problems.push(`MISSING ELEMENT: scripts look for #${m[1]} but nothing creates it`);
}

if (problems.length) { console.log('PROBLEMS:'); [...new Set(problems)].forEach(p => console.log(' - ' + p)); process.exit(1); }
console.log(`OK: ${order.length} scripts loaded in page order, 14 screens and 5 gate screens drew without errors, buttons are wired.`);
