// Pure helpers: no DOM, no state, so they can be unit-tested in Node.

function initials(name) {
  const p = String(name || '?').trim().split(/\s+/);
  return ((p[0]?.[0] || '?') + (p.length > 1 ? p[p.length - 1][0] : '')).toUpperCase();
}

function hashStr(s) { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); }

function money(n) {
  const v = Math.round(n * 100) / 100;
  return '₹' + (Number.isInteger(v) ? v : v.toFixed(2));
}

/** Splits `total` paise across ids; the leftover paise go to the first ids so the sum is exact. */
function splitPaise(total, ids) {
  const base = Math.floor(total / ids.length), rem = total - base * ids.length, out = {};
  ids.forEach((id, i) => { out[id] = base + (i < rem ? 1 : 0); });
  return out;
}

/**
 * Net balance per person in paise: positive = is owed money, negative = owes money.
 * Entries: {paidBy, amount, split:[ids]} or {kind:'settle', from, to, amount} (from paid to).
 */
function balances(entries) {
  const net = {};
  const add = (id, v) => { net[id] = (net[id] || 0) + v; };
  for (const e of entries) {
    const p = Math.round(Number(e.amount) * 100);
    if (!p) continue;
    if (e.kind === 'settle') { add(e.from, p); add(e.to, -p); continue; }
    const ids = e.split && e.split.length ? e.split : [e.paidBy];
    const share = splitPaise(p, ids);
    add(e.paidBy, p);
    for (const id of ids) add(id, -share[id]);
  }
  return net;
}

/** Fewest payments that settle everyone: [{from, to, amount}] (amount in rupees). */
function simplifyDebts(net) {
  const debtors = [], creditors = [];
  for (const [id, v] of Object.entries(net)) {
    if (v < 0) debtors.push([id, -v]); else if (v > 0) creditors.push([id, v]);
  }
  debtors.sort((a, b) => b[1] - a[1]); creditors.sort((a, b) => b[1] - a[1]);
  const out = []; let i = 0, j = 0;
  while (i < debtors.length && j < creditors.length) {
    const m = Math.min(debtors[i][1], creditors[j][1]);
    out.push({ from: debtors[i][0], to: creditors[j][0], amount: m / 100 });
    debtors[i][1] -= m; creditors[j][1] -= m;
    if (!debtors[i][1]) i++;
    if (!creditors[j][1]) j++;
  }
  return out;
}

/** Next person in a rota after `current`; first person if `current` isn't in the list. */
function nextAssignee(ids, current) {
  if (!ids.length) return '';
  return ids[(ids.indexOf(current) + 1) % ids.length];
}

/** Can this person leave without orphaning the home? (the last admin must hand over first) */
function canLeave(members, uid) {
  const me = members.find(m => m.uid === uid);
  if (!me || me.role !== 'admin') return true;
  const others = members.filter(m => m.uid !== uid);
  return others.length === 0 || others.some(m => m.role === 'admin');
}

// ---- recipe search ----
const STOP_WORDS = new Set(['and', 'with', 'the', 'of', 'in', 'a', 'an', 'on', 'for', 'to', 'recipe', 'n']);
const wordsOf = s => String(s).toLowerCase().split(/[^a-z]+/).filter(Boolean).map(t => t.replace(/s$/, ''));

/**
 * Ranked search over bundled recipes. Filler words ("and", "with") are ignored; plurals are ignored;
 * words over 3 letters also match as a prefix ("grill" finds "grilled"). Recipes containing every word come first;
 * if none do, recipes containing any word are returned. Title hits outrank tag hits, shorter titles come first,
 * and ties keep the order of the list (so put the plainest dishes first).
 */
function searchRecipes(recipes, query, limit = 8) {
  const words = wordsOf(query).filter(w => !STOP_WORDS.has(w));
  if (!words.length) return [];
  const has = (set, w) => set.some(x => x === w || (w.length > 3 && x.startsWith(w)));
  const scored = recipes.map((r, idx) => {
    const title = wordsOf(r.title), tags = wordsOf(r.tags || '');
    let hit = 0, inTitle = 0;
    for (const w of words) { if (has(title, w)) { hit++; inTitle++; } else if (has(tags, w)) hit++; }
    return { r, idx, hit, inTitle, len: title.length };
  }).filter(x => x.hit > 0);
  const full = scored.filter(x => x.hit === words.length);
  return (full.length ? full : scored)
    .sort((a, b) => b.hit - a.hit || b.inTitle - a.inTitle || a.len - b.len || a.idx - b.idx)
    .slice(0, limit).map(x => x.r);
}

/** Consecutive days with a gold medal, counting back from today (or from yesterday if today's isn't earned yet). */
function medalStreak(dates, today) {
  const have = new Set(dates);
  const fmt = x => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
  const d = new Date(today + 'T00:00');
  if (!have.has(fmt(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (have.has(fmt(d))) { n++; d.setDate(d.getDate() - 1); }
  return n;
}

// ---- pantry ----
/** 'out' (none left), 'low' (at or under the item's low mark; default 1) or 'ok'. */
function pantryStatus(item) {
  const q = Number(item.qty) || 0;
  const low = item.low === undefined || item.low === '' || item.low === null ? 1 : Number(item.low);
  return q <= 0 ? 'out' : q <= low ? 'low' : 'ok';
}

/** Whole days from `today` to `date` (YYYY-MM-DD). Negative = already past; null when there is no date. */
function daysUntil(date, today) {
  if (!date) return null;
  return Math.round((new Date(date + 'T00:00') - new Date(today + 'T00:00')) / 864e5);
}

/** The pantry item that covers an ingredient name, if any: the words of one contain all the words of the other ("rice" ~ "basmati rice"). */
function pantryMatch(items, name) {
  const want = wordsOf(name);
  if (!want.length) return null;
  return items.find(it => {
    const have = wordsOf(it.name);
    return have.length && (have.every(w => want.includes(w)) || want.every(w => have.includes(w)));
  }) || null;
}

/** How much one tap on + or - changes a quantity, by unit. */
function pantryStep(unit) { return unit === 'g' || unit === 'ml' ? 100 : unit === 'kg' || unit === 'L' ? 0.5 : 1; }

// ---- home help ----
/** Start time (ms) of a booking, or null for "as soon as possible" / no time set. */
function visitAt(b) {
  if (!b || b.asap || !b.date || !b.time) return null;
  const [y, m, d] = b.date.split('-').map(Number), [h, mi] = b.time.split(':').map(Number);
  return new Date(y, m - 1, d, h, mi).getTime();
}

/** '17:05' -> '5:05 pm' */
function time12(hm) {
  if (!hm) return '';
  const [h, m] = hm.split(':').map(Number);
  return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`;
}

// ---- grocery prices and spend ----
const round2 = n => Math.round(n * 100) / 100;
/** Same item, same key: "Basmati Rice" and "basmati rice" match. */
const priceKey = name => wordsOf(name).join(' ');
const monthOf = ts => { const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`; };

/** Newest recorded price per shop for one item, ignoring prices older than maxAgeDays: {blinkit:{price,date}, zepto:{...}, other:{...}}. */
function latestPrices(records, name, today, maxAgeDays = 90) {
  const key = priceKey(name), out = {};
  for (const r of records) {
    if (priceKey(r.item) !== key || !(Number(r.price) > 0)) continue;
    if (daysUntil(today, r.date) > maxAgeDays) continue;
    if (!out[r.store] || r.date >= out[r.store].date) out[r.store] = { price: Number(r.price), date: r.date };
  }
  return out;
}

/** Cheaper of Blinkit and Zepto for one item, or null unless both prices are known. */
function cheaperShop(latest) {
  const b = latest.blinkit, z = latest.zepto;
  if (!b || !z) return null;
  if (b.price === z.price) return { shop: 'same', saves: 0 };
  return b.price < z.price ? { shop: 'blinkit', saves: round2(z.price - b.price) } : { shop: 'zepto', saves: round2(b.price - z.price) };
}

/** A whole list: totals at each shop over the items priced at BOTH shops, which shop wins and by how much. */
function basketCompare(names, records, today) {
  let blinkit = 0, zepto = 0, both = 0;
  for (const n of names) {
    const l = latestPrices(records, n, today);
    if (l.blinkit && l.zepto) { blinkit += l.blinkit.price; zepto += l.zepto.price; both++; }
  }
  return {
    both, unknown: names.length - both, blinkit: round2(blinkit), zepto: round2(zepto), saves: round2(Math.abs(blinkit - zepto)),
    best: both === 0 ? null : blinkit === zepto ? 'same' : blinkit < zepto ? 'blinkit' : 'zepto',
  };
}

/** One month ('YYYY-MM') of grocery spend from expense records that have cat 'groceries'. */
function grocerySummary(expenses, month) {
  const rows = expenses.filter(e => e.cat === 'groceries' && e.kind !== 'settle' && monthOf(e.ts) === month);
  const byStore = {}, byPayer = {};
  let total = 0;
  for (const e of rows) {
    const a = Number(e.amount) || 0, st = e.store || 'other';
    total += a;
    byStore[st] = round2((byStore[st] || 0) + a);
    byPayer[e.paidBy] = round2((byPayer[e.paidBy] || 0) + a);
  }
  total = round2(total);
  return { total, count: rows.length, avg: rows.length ? round2(total / rows.length) : 0, byStore, byPayer };
}

/** Budget progress: null without a budget; level 'warn' from 80%, 'over' from 100%. */
function budgetStatus(total, budget) {
  if (!(Number(budget) > 0)) return null;
  const pct = Math.round(total / budget * 100);
  return { pct, level: pct >= 100 ? 'over' : pct >= 80 ? 'warn' : 'ok' };
}

// ---- what to buy for the meals of the chosen days ----
/**
 * Ingredients for the given meals ({label, recipe}), minus what the pantry already has in stock.
 * Returns {need: [...], have: [...]}: need = still to buy; have = covered by the pantry (with the pantry item's name).
 * Items already added while shopping (`bought`) are left out of both.
 */
function groceryNeeds(meals, stocked, bought = {}) {
  const map = new Map();
  for (const m of meals) {
    for (const ing of (m.recipe?.ingredients || [])) {
      const id = ing.item.toLowerCase();
      if (!map.has(id)) map.set(id, { id, item: ing.item, qtys: [], from: [] });
      const e = map.get(id);
      if (ing.qty) e.qtys.push(ing.qty);
      e.from.push(m.label);
    }
  }
  const need = [], have = [];
  for (const e of map.values()) {
    if (bought[e.id]) continue;
    const hit = pantryMatch(stocked, e.item);
    if (hit) have.push({ ...e, pantry: hit.name }); else need.push(e);
  }
  const alpha = (a, b) => a.item.localeCompare(b.item);
  return { need: need.sort(alpha), have: have.sort(alpha) };
}

// ---- Firestore typed values and sign-in helpers ----
/** Plain object -> Firestore REST fields. Strings, numbers, booleans and null are typed; anything else is stored as JSON text. */
function toFs(obj) {
  const f = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === undefined) continue;
    f[k] = v === null ? { nullValue: null }
      : typeof v === 'boolean' ? { booleanValue: v }
      : typeof v === 'number' ? (Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v })
      : typeof v === 'string' ? { stringValue: v } : { stringValue: JSON.stringify(v) };
  }
  return f;
}

/** Firestore REST fields -> plain object. */
function fromFs(fields) {
  const o = {};
  for (const [k, v] of Object.entries(fields || {})) {
    o[k] = 'stringValue' in v ? v.stringValue : 'integerValue' in v ? Number(v.integerValue) : 'doubleValue' in v ? v.doubleValue
      : 'booleanValue' in v ? v.booleanValue : 'nullValue' in v ? null : undefined;
  }
  return o;
}

const MIN_PW = 8;
const validEmail = e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
/** A message if the sign-in details aren't acceptable, else ''. A new account needs a longer password. */
function checkCredentials(email, pw, isNew) {
  if (!validEmail(email)) return 'Enter a valid email address.';
  if (!pw) return 'Enter your password.';
  if (isNew && pw.length < MIN_PW) return `Use at least ${MIN_PW} characters for the password.`;
  return '';
}

const AUTH_ERRORS = {
  EMAIL_EXISTS: 'That email already has an account. Try signing in instead.',
  EMAIL_NOT_FOUND: "No account with that email. Check it, or create an account.",
  INVALID_PASSWORD: "That email and password don't match.",
  INVALID_LOGIN_CREDENTIALS: "That email and password don't match.",
  INVALID_EMAIL: 'That email address doesn’t look right.',
  MISSING_PASSWORD: 'Enter your password.',
  WEAK_PASSWORD: `Choose a stronger password (at least ${MIN_PW} characters).`,
  USER_DISABLED: 'This account has been disabled. Contact support.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Too many tries. Wait a few minutes and try again.',
  OPERATION_NOT_ALLOWED: 'Email sign-in isn’t switched on in the Firebase project yet. See docs/FIREBASE_SETUP.md.',
  CREDENTIAL_TOO_OLD_LOGIN_AGAIN: 'For safety, sign out, sign in again and retry.',
  TOKEN_EXPIRED: 'Your sign-in expired. Please sign in again.',
  INVALID_REFRESH_TOKEN: 'Your sign-in expired. Please sign in again.',
  USER_NOT_FOUND: 'Your sign-in expired. Please sign in again.',
  NETWORK: 'Couldn’t reach the server. Check your connection.',
};
/** Friendly text for a Firebase Auth error code like "WEAK_PASSWORD : Password should be at least 6 characters". */
function authErrorText(code) {
  return AUTH_ERRORS[String(code || '').split(/[ :]/)[0]] || 'Something went wrong. Please try again.';
}

/** What changed about a member, for alerts: status, role and name (not the join date or other noise). */
const memberCanon = m => `${m.status}|${m.role}|${m.name}`;

// ---- meals: any number of dishes per day and slot ----
/**
 * Keys of every dish planned under `base` ("YYYY-MM-DD|Slot"), oldest first. A key is "base" (plans made when a slot held
 * one dish) or "base|id". Another slot or day never matches, even when its name starts the same.
 */
function dishKeys(meals, base) {
  return Object.keys(meals)
    .filter(k => k === base || k.startsWith(base + '|'))
    .sort((a, b) => (meals[a].ts || 0) - (meals[b].ts || 0) || a.localeCompare(b));
}

/** The record name a dish is stored under: no "-" or "|" so it is a valid field name, and unique per dish key. */
const mealFieldName = k => 'm_' + k.replace(/-/g, '').replace(/\|/g, '_');

if (typeof module !== 'undefined') module.exports = { dishKeys, mealFieldName, toFs, fromFs, validEmail, checkCredentials, authErrorText, memberCanon, MIN_PW, groceryNeeds, round2, priceKey, monthOf, latestPrices, cheaperShop, basketCompare, grocerySummary, budgetStatus, visitAt, time12, pantryStatus, daysUntil, pantryMatch, pantryStep, medalStreak, searchRecipes, wordsOf, initials, money, splitPaise, balances, simplifyDebts, nextAssignee, canLeave, hashStr };
