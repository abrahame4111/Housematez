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

if (typeof module !== 'undefined') module.exports = { pantryStatus, daysUntil, pantryMatch, pantryStep, medalStreak, searchRecipes, wordsOf, initials, money, splitPaise, balances, simplifyDebts, nextAssignee, canLeave, hashStr };
