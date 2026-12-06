// Reads the text of a shop receipt or invoice into items, fees and the bill total, and sorts the items by category.
// The text comes from the phone's on-device text recognition (rows of cells separated by tabs) or from pasted text.
// Pure functions with no page access, so they are unit-tested in Node. They are built for the usual layouts of
// quick-commerce bills (an app "bill details" screen, or a tax invoice table). They are never trusted blindly:
// the review screen shows what was read and lets the person fix it before anything is saved.

const RECEIPT_CATS = ['Staples', 'Dairy & eggs', 'Veg & fruit', 'Meat & fish', 'Spices', 'Snacks & drinks', 'Cleaning & other'];

// First match wins, so the more specific groups come first ("chilli powder" is a spice, "ice cream" a snack).
const CAT_WORDS = [
  ['Staples', /\b(pickles?|achaa?r|chutney|ketchup|sauce|jam|honey|spread)\b/],
  ['Spices', /\b(masala|powder|turmeric|haldi|jeera|cumin|mustard|pepper|cardamom|elaichi|cinnamon|cloves?|hing|asafoetida|saffron|kasuri|ajwain|fenugreek|bay leaf|spice|mirch)\b/],
  ['Meat & fish', /\b(chicken|mutton|fish|prawns?|lamb|salmon|tuna|sausages?|bacon|pork|keema|rohu|pomfret|crab|seafood|fillet)\b/],
  ['Snacks & drinks', /\b(chips|biscuits?|cookies?|chocolates?|namkeen|juice|cola|coke|pepsi|sprite|tea|coffee|soda|water|ice ?cream|snacks?|kurkure|lays|wafers?|popcorn|cake|candy|bhujia|mixture|energy drink|soft drink)\b/],
  ['Cleaning & other', /\b(soap|shampoo|detergent|dishwash|vim|harpic|cleaner|tissue|toilet|hand ?wash|sanitizer|toothpaste|toothbrush|garbage|foil|wipes?|phenyl|mop|napkins?|diapers?|razor|deodorant|bulb|battery|surf|ariel|comfort|colgate|dettol|lizol)\b/],
  ['Dairy & eggs', /\b(milk|curd|dahi|paneer|butter|cheese|ghee|eggs?|yogh?urt|cream|lassi|buttermilk|chaas|khoya|mawa)\b/],
  ['Staples', /\b(rice|atta|flour|maida|besan|dal|daal|lentils?|oil|sugar|salt|poha|rava|suji|sooji|oats|bread|pasta|noodles?|maggi|cereal|jaggery|chana|rajma|moong|toor|urad|vermicelli|ragi|jowar|bajra|quinoa|cornflakes|muesli|pav|bun|wheat|basmati)\b/],
  ['Veg & fruit', /\b(onions?|tomato(es)?|potato(es)?|apples?|bananas?|mango(es)?|spinach|palak|carrots?|cucumbers?|lemons?|ginger|garlic|chill(i|y|ies)|coriander|capsicum|cauliflower|cabbage|beans|peas|brinjal|okra|bhindi|grapes|oranges?|papaya|watermelon|pomegranate|mint|curry leaves|mushrooms?|broccoli|pumpkin|radish|beetroot|fruits?|vegetables?|lettuce|coconut)\b/],
];

/** Which pantry category an item belongs to. Anything unrecognised goes to "Cleaning & other". */
function categorizeItem(name) {
  const n = String(name).toLowerCase();
  for (const [cat, re] of CAT_WORDS) if (re.test(n)) return cat;
  return 'Cleaning & other';
}

const R_FEES = [
  ['Delivery', /deliver(y|ies)\s*(charge|fee)s?|shipping/i],
  ['Handling', /handling\s*(charge|fee)s?/i],
  ['Platform', /platform\s*fee|convenience\s*fee|service\s*(charge|fee)/i],
  ['Donation', /donation|feeding\s*india/i],
  ['Other fees', /small\s*cart|surge|rain\s*fee|late\s*night|packaging|packing|\btip\b/i],
];
const R_DISCOUNT = /discount|coupon|promo|savings?|cashback|you\s*saved/i;
const R_TAX = /\b(gst|cgst|sgst|igst|cess|vat|tax(es)?)\b/i;
const R_TOTAL = /grand\s*total|bill\s*total|total\s*(amount|payable|bill)|amount\s*(paid|payable)|to\s*pay|net\s*payable|order\s*total|^total\b/i;
const R_ITEMS_TOTAL = /item\s*total|sub\s*-?\s*total|items?\s*subtotal|cart\s*total/i;
const R_SKIP = /^mrp\b|total\s*mrp|order\s*(id|no|number|#)|invoice|\bbill\s*(no|date)|gstin|fssai|\bpan\b|\bcin\b|www\.|\.com\b|thank|delivered|ordered|bill\s*details|order\s*summary|items?\s+in\s+this\s+order|arriving|payment|paid\s*via|\bupi\b|address|phone|mobile|customer|sold\s*by|supplied|place\s*of|\bhsn\b|description|\bqty\b|\brate\b|particulars|s\.?\s*no\b|sl\.?\s*no|\bstate\b|pin\s*code|rider|\bref\b|\btxn\b|transaction|signature|terms|regd|registered|\bltd\b|\bpvt\b|\blimited\b|\bllp\b/i;

const CUR = '(?:₹|rs\\.?|inr|\\?|t)?';                                    // OCR often reads ₹ as ? or T
const MONEY_CELL = new RegExp(`^${CUR}\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)$`, 'i');
const HAS_CUR = /^(?:₹|rs\.?|inr|\?|t)\s*\d/i;
const num = s => parseFloat(String(s).replace(/,/g, ''));
const cleanRow = r => String(r).replace(/ /g, ' ').replace(/[ ]{2,}/g, '  ').trim();

/** A row's cells: tabs split them (our scanner's output), else runs of 2+ spaces, else the whole row. */
function rowCells(row) {
  const r = cleanRow(row);
  const cells = (r.includes('\t') ? r.split(/\t+/) : r.split(/ {2,}/)).map(c => c.trim()).filter(Boolean);
  // a cell that is only several amounts ("₹60 ₹50": struck-out price, then the price paid) becomes one cell each
  const AMT = /[+\-−]?\s*(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d{1,2})?/gi;
  return cells.flatMap(c => /^(?:[+\-−]?\s*(?:₹|rs\.?|inr)\s*\d[\d,]*(?:\.\d{1,2})?\s*){2,}$/i.test(c) ? c.match(AMT).map(x => x.trim()) : [c]);
}

/** A cell as money: a ₹ sign, or a decimal like 33.00, or (when allowed) a bare integer. Otherwise null. */
function asMoney(cell, allowBare) {
  const m = MONEY_CELL.exec(cell.trim());
  if (!m) return null;
  if (HAS_CUR.test(cell.trim()) || /\./.test(m[1]) || allowBare) return num(m[1]);
  return null;
}

/** The amount at the end of a row of text, e.g. "Delivery fee ₹25", "Grand Total 376", "Item total\t₹372". */
function lastAmount(row) {
  const cells = rowCells(row);
  for (let i = cells.length - 1; i >= 0; i--) { const v = asMoney(cells[i], i === cells.length - 1); if (v !== null) return v; }
  const m = /(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d{1,2})?)\s*$/i.exec(cleanRow(row)) || /\s(\d[\d,]*\.\d{1,2})\s*$/.exec(cleanRow(row)) || /\s(\d[\d,]*)\s*$/.exec(cleanRow(row));
  return m ? num(m[1]) : null;
}

const SIZE = /^\d+(?:\.\d+)?\s*(?:ml|l|ltr|g|gm|kg|pcs?|pack|packs|units?)$/i;
/** "500 g", "1 kg", "250 ml", "1.5 L", "6 pcs" -> {size, sizeUnit} with units kg, g, L, ml, pcs, packs. */
function parsePack(text) {
  const m = /(\d+(?:\.\d+)?)\s*(kgs?|gms?|g|grams?|ltr|litres?|liters?|l|ml|pcs?|pieces?|units?|packs?)\b/i.exec(String(text));
  if (!m) return null;
  const u = m[2].toLowerCase();
  const unit = /^kg/.test(u) ? 'kg' : /^(g|gm|gram)/.test(u) ? 'g' : /^(l|ltr|lit)/.test(u) ? 'L' : u === 'ml' ? 'ml' : /^pack/.test(u) ? 'packs' : 'pcs';
  return { size: parseFloat(m[1]), sizeUnit: unit };
}
/** An amount in another unit of the same kind (kg/g, L/ml), or null when the units can't be compared. */
function convertAmount(n, from, to) {
  if (from === to) return n;
  const f = { kg: ['w', 1000], g: ['w', 1], L: ['v', 1000], ml: ['v', 1] }, a = f[from], b = f[to];
  return a && b && a[0] === b[0] ? Math.round(n * a[1] / b[1] * 1000) / 1000 : null;
}
const SIZE_QTY = /^\d+(?:\.\d+)?\s*(?:kgs?|gms?|g|grams?|ltr|litres?|liters?|l|ml|pcs?|pieces?|units?|packs?)\s*[x×]\s*\d{1,2}$/i;
const IMG_LABEL = /^[A-Z][A-Z0-9&'.\- ]{1,13}$/;                       // text printed on a product photo
const looksLikeName = s => (s.match(/[A-Za-z]/g) || []).length >= 3 && /[A-Za-z]{2,}/.test(s);

/** One item row -> {name, qty, price (line total), unit} or null. */
function parseItemRow(row) {
  const cells = rowCells(row);
  if (!cells.length || SIZE_QTY.test(cells[0])) return null;          // a pack line ("10 pcs x 1") is never an item name
  let text = cleanRow(row);
  let qty = 0, price = null, name = '';

  if (cells.length > 1) {
    // table row: name cell, then small numbers and amounts. The last amount is the line total.
    let nameIdx = cells.findIndex(c => looksLikeName(c) && !MONEY_CELL.test(c) && !/^\d+$/.test(c));
    if (nameIdx < 0) return null;
    name = cells[nameIdx];
    const rest = cells.slice(nameIdx + 1);
    const amounts = rest.map(c => asMoney(c, false));
    for (let i = rest.length - 1; i >= 0; i--) if (amounts[i] !== null || (i === rest.length - 1 && MONEY_CELL.test(rest[i]))) { price = amounts[i] ?? asMoney(rest[i], true); break; }
    // quantity: a "2 x" or "x2" cell, else a small whole number before the first decimal amount (skipping 4+ digit HSN codes)
    for (const c of rest) {
      const x = /^(\d{1,2})\s*[x×]/i.exec(c) || /^[x×]\s*(\d{1,2})$/i.exec(c) || /\d\s*(?:kg|g|gm|ml|l|ltr|pcs?|packs?)\s*[x×]\s*(\d{1,2})$/i.exec(c);
      if (x) { qty = +x[1]; break; }
    }
    if (!qty) for (const c of rest) { if (/^\d{1,2}$/.test(c)) { qty = +c; break; } if (/\.\d/.test(c) || HAS_CUR.test(c)) break; }
    // a leading serial number cell ("1") belongs to neither the name nor the quantity: it came before the name, so it was skipped
  } else {
    // one line of text: "Amul Butter 100 g x 2 ₹112"
    const amt = /(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d{1,2})?)\s*$/i.exec(text) || /\s(\d[\d,]*\.\d{1,2})\s*$/.exec(text) || /(?<=[A-Za-z)])\s(\d[\d,]*)\s*$/.exec(text);
    if (!amt) return null;
    price = num(amt[1]);
    let body = text.slice(0, amt.index).trim();
    const q = /\bx\s*(\d{1,2})\b|\b(\d{1,2})\s*x\b/i.exec(body);
    if (q) { qty = +(q[1] || q[2]); body = body.replace(q[0], ' '); }
    name = body.replace(/(?:₹|rs\.?|inr)\s*\d[\d,.]*/gi, ' ').replace(/\s{2,}/g, ' ').trim();
  }
  const lead = /^(\d{1,2})\s*[x×]\s+(.*)$/i.exec(name);           // "2 x Onion 1 kg"
  if (lead) { qty = qty || +lead[1]; name = lead[2]; }
  name = name.replace(/^\d+\s*[.)]\s+/, '').replace(/\s*[x×]\s*\d+\s*$/i, '').trim();
  if (!looksLikeName(name) || price === null || !(price > 0) || SIZE.test(name)) return null;
  qty = qty || 1;
  const pk = parsePack(cells.length > 1 ? cells.join(' ') : text) || parsePack(name);
  return { name, qty, price: Math.round(price * 100) / 100, unit: Math.round(price / qty * 100) / 100, ...(pk || {}) };
}

function detectStore(text) {
  const t = text.toLowerCase();
  return /blinkit|blink\s*commerce|grofers/.test(t) ? 'blinkit' : /zepto|kiranakart/.test(t) ? 'zepto' : /instamart|swiggy/.test(t) ? 'instamart' : /bigbasket/.test(t) ? 'bigbasket' : '';
}

const MONTHS = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12 };
function detectDate(text) {
  let m = /\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*[,.]?\s+(\d{4})\b/i.exec(text);
  if (m) return `${m[3]}-${String(MONTHS[m[2].toLowerCase()]).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  m = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(text);
  return m && +m[2] <= 12 ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : '';
}

/**
 * rows: array of text rows (cells joined by tabs). Returns {store, date, orderId, items, fees, discount, itemsTotal, total, warnings}.
 * items: [{name, qty, price (line total), unit (price each), cat}] sorted by category then name.
 */
function parseReceipt(rows) {
  // Text recognition often reads the ₹ sign as 7, T, Z, E, F, or drops it ("₹60 ₹50" -> "760 750"). Read it both ways
  // and keep the reading whose items, fees and total add up; failing that, trust the "7" reading only if other signs were misread.
  const plain = parseWith(rows, false);
  if (reconcile(plain).matches) return plain;
  const fixed = parseWith(rows, true);
  if (reconcile(fixed).matches) return fixed;
  // Neither adds up exactly (a fee or two may be misread): keep the reading that has items and is closest to the bill total.
  const gap = x => { const r = reconcile(x); return x.items.length ? (r.diff === null ? 1e9 : Math.abs(r.diff)) : 1e12; };
  const glyphs = rows.some(r => cleanRow(r).split(/\t+| {2,}/).some(c => GLYPH_CELL.test(c.trim())));
  return gap(fixed) < gap(plain) || (glyphs && fixed.items.length) ? fixed : plain;
}

const GLYPH_CELL = /^[+\-−]?\s*[TZEFfIl?€]\s*\d[\d,]*(?:\.\d{1,2})?$/;

/** One cell as a clean amount. Signs, misread ₹ glyphs and pairs ("760 750") become "₹60"-style cells; anything else is left alone. */
function fixCell(c, strip7) {
  const t = c.trim();
  const one = x => {
    const m = /^([+\-−]?)\s*([₹TZEFfIl?€]?)\s*(\d[\d,]*(?:\.\d{1,2})?)$/.exec(x);
    if (!m) return null;
    let [, sign, glyph, num] = m;
    if (!glyph && !sign && !(strip7 && /^7\d{2,3}(\.\d{1,2})?$/.test(num))) return null;      // a plain number stays a plain number
    if (!glyph && strip7 && (/^7\d{2,3}(\.\d{1,2})?$/.test(num) || (sign && /^7\d$/.test(num)))) num = num.slice(1);           // the ₹ was read as a 7
    return `${sign === '−' ? '-' : sign}₹${num}`;
  };
  const parts = t.split(/\s+/);
  if (parts.length === 2 && /^[TZEFfIl?€]\d[\d,]*(?:\.\d{1,2})?$/.test(parts[1]) && parts[0].length <= 6 && !/[A-Za-z]{3}/.test(parts[0])) return '₹' + parts[1].slice(1);
  if (parts.length === 2) {
    const [a, b] = parts.map(one);
    if (a && b && /^(?:₹|7|[TZEFfIl?€])?\d/.test(parts[0]) && /^[+\-−]?(?:₹|7|[TZEFfIl?€])?\d/.test(parts[1]) && parts.every(x => /\d{2,}/.test(x))) return `${a} ${b}`;
  }
  return one(t) || c;
}
function parseWith(rows, strip7) {
  const splitTail = r => {
    if (r.includes('\t') || / {2,}/.test(r) || !/handling|deliver|donation|total|discount|fee|charge|\bmrp\b|saving/i.test(r)) return r;
    const m = /^(.*?[A-Za-z)])\s+([+\-−]?\s*[₹TZEFfIl?€W]?\s*\d[\d,]*(?:\.\d{1,2})?)$/.exec(r);
    return m ? m[1] + '\t' + m[2].replace(/\s+/g, '') : r;
  };
  const all = rows.map(cleanRow).filter(Boolean).map(splitTail).map(r => (r.includes('\t') ? r.split(/\t+/) : r.split(/ {2,}/)).map(c => fixCell(c, strip7)).join('\t'));
  const whole = all.join('\n');
  const out = { store: detectStore(whole), date: detectDate(whole), orderId: (/order\s*(?:id|no\.?|number|#)\s*[:\-]?\s*([A-Za-z0-9-]{5,})/i.exec(whole) || [])[1] || '', items: [], fees: {}, discount: 0, itemsTotal: null, total: null, warnings: [] };
  let pending = '';                                                    // a name whose price is on the next row
  const unpriced = [];                                                 // pack lines whose price the text recognition missed
  scan(all);
  if (out.total === null && !Object.keys(out.fees).length) {
    // The labels and the amounts came out as two separate columns: pair them up in order.
    const from = all.findIndex(r => /bill\s*details|order\s*summary/i.test(r)), end = all.findIndex(r => /order\s*details/i.test(r));
    const sect = all.slice(from < 0 ? 0 : from + 1, end < 0 ? all.length : end);
    const labels = sect.filter(r => /[A-Za-z]{3}/.test(r) && lastAmount(r) === null), amts = sect.filter(r => !/[A-Za-z]{3}/.test(r) && lastAmount(r) !== null);
    if (labels.length && labels.length === amts.length) { out.fees = {}; out.discount = 0; out.itemsTotal = null; scan(labels.map((l, i) => `${l}\t${amts[i]}`)); }
  }
  function scan(all) {
  for (let row of all) {
    // Words printed on the product photo ("EGGOZ", "HING") land beside or between the real lines: drop them.
    { const cs = rowCells(row);
      const packAt = cs.findIndex(c => SIZE_QTY.test(c));
      if (packAt > 0 && cs.slice(0, packAt).every(c => IMG_LABEL.test(c))) row = cs.slice(packAt).join('\t');
      else if (cs.length > 1 && IMG_LABEL.test(cs[0]) && !cs.some(c => asMoney(c, false) !== null)) row = cs.slice(1).join('\t');
      else if (pending && cs.length === 1 && IMG_LABEL.test(row.trim()) && !/\s/.test(row.trim())) continue; }
    const label = rowCells(row).filter(c => /[A-Za-z]/.test(c)).join(' ') || row;
    if (R_ITEMS_TOTAL.test(label)) { out.itemsTotal = lastAmount(row); pending = ''; continue; }
    if (R_TOTAL.test(label) && !R_ITEMS_TOTAL.test(label)) { const v = lastAmount(row); if (v !== null) out.total = v; pending = ''; continue; }
    const fee = R_FEES.find(([, re]) => re.test(label));
    if (fee) { const v = lastAmount(row); if (v !== null) out.fees[fee[0]] = Math.round(((out.fees[fee[0]] || 0) + v) * 100) / 100; pending = ''; continue; }
    if (R_DISCOUNT.test(label)) { const v = lastAmount(row); if (v !== null && out.itemsTotal !== null) out.discount += Math.abs(v); pending = ''; continue; }   // before "Item total" it is already in the item prices
    if (R_TAX.test(label) || R_SKIP.test(label) || (detectDate(row) && !/₹|rs\.?\s*\d/i.test(row))) { pending = ''; continue; }

    if (pending && SIZE_QTY.test(rowCells(row)[0] || '') && !rowCells(row).some(c => asMoney(c, false) !== null) && !/[A-Za-z]{3}/.test(rowCells(row).slice(1).join(' '))) {
      const first = rowCells(row)[0], q = /[x×]\s*(\d{1,2})$/i.exec(first);
      unpriced.push({ name: pending.replace(/\t.*$/, ''), qty: q ? +q[1] : 1, ...(parsePack(first) || {}) });
      pending = ''; continue;
    }
    if (pending && SIZE_QTY.test(rowCells(row)[0] || '') && rowCells(row).some(c => asMoney(c, false) !== null)) {
      const j = parseItemRow(`${pending.replace(/\t.*$/, '')}\t${row}`);
      if (j) { out.items.push(j); pending = ''; continue; }
    }
    const item = parseItemRow(row);
    if (item) { out.items.push(item); pending = ''; continue; }
    // numbers only (or a bare amount) on this row: they belong to the name on the row above
    const cells = rowCells(row);
    if (pending && !/[A-Za-z]{3}/.test(row) && !rowCells(row).some(c => asMoney(c, false) !== null)) { pending += '	' + row; continue; }   // a size line such as "500 g x 1"
    if (pending && !/[A-Za-z]{3}/.test(row)) {
      const joined = parseItemRow(`${pending}\t${cells.join('\t')}`);
      if (joined) { out.items.push(joined); pending = ''; continue; }
    }
    if (SIZE_QTY.test(cells[0] || '')) continue;                                   // a pack line with no name above it: leave the pending name alone
    // a name can wrap onto a second line ("Eggoz Nutrition White Protein Rich" / "Eggs (10 pieces)")
    pending = looksLikeName(row) && !/\d[\d,]*\.\d\d\s*$/.test(row) ? (pending && !pending.includes('\t') && pending.length < 70 ? `${pending} ${row}` : row) : '';
  }
  }
  if (unpriced.length) {
    const known = out.items.reduce((t, i) => t + i.price, 0);
    const gap = out.itemsTotal === null ? null : Math.round((out.itemsTotal - known) * 100) / 100;
    unpriced.forEach(u => {
      const price = unpriced.length === 1 && gap > 0 ? gap : 0;
      out.items.push({ ...u, price, unit: Math.round(price / u.qty * 100) / 100 });
    });
    out.warnings.push(unpriced.length === 1 && gap > 0
      ? `The price of ${unpriced[0].name} was not readable, so it is worked out from the item total (₹${gap}). Check it.` : `Could not read the price of ${unpriced.map(u => u.name).join(', ')}. Please enter it.`);
  }
  out.items = out.items.map(i => ({ ...i, cat: categorizeItem(i.name) }))
    .sort((a, b) => RECEIPT_CATS.indexOf(a.cat) - RECEIPT_CATS.indexOf(b.cat) || a.name.localeCompare(b.name));
  if (!out.items.length) out.warnings.push('No items were found. The photo may be blurry or cropped; try a clearer one, or add items yourself.');
  return out;
}

/** Do the items, fees and discount add up to the bill total? Within ₹1 counts as a match (rounding). */
function reconcile(parsed) {
  const items = Math.round(parsed.items.reduce((s, i) => s + i.price, 0) * 100) / 100;
  const fees = Math.round(Object.values(parsed.fees).reduce((s, v) => s + v, 0) * 100) / 100;
  const expected = Math.round((items + fees - parsed.discount) * 100) / 100;
  const total = parsed.total;
  return { items, fees, expected, total, diff: total === null ? null : Math.round((total - expected) * 100) / 100, matches: total !== null && Math.abs(total - expected) <= 1 };
}

if (typeof module !== 'undefined') module.exports = { parsePack, convertAmount, RECEIPT_CATS, categorizeItem, parseItemRow, parseReceipt, reconcile, detectStore, detectDate, lastAmount, rowCells };
