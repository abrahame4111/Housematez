// Guided shopping, the price book and grocery spend. Everything here is store-safe:
// HouseMatez only opens a shop's normal search page (a link the person taps) and remembers the prices THEY enter.
// It never reads or taps another app's screen, scrapes, or uses unofficial APIs.
const SHOP_INFO = {
  blinkit: { name: 'Blinkit', url: q => `https://blinkit.com/s/?q=${encodeURIComponent(q)}` },
  zepto: { name: 'Zepto', url: q => `https://www.zeptonow.com/search?query=${encodeURIComponent(q)}` },
  other: { name: 'Other shop', url: null },
};
const ShopFlow = { items: [], i: 0, got: {}, store: '' };
const priceRecords = () => Object.values(state.col.r);
const sinceLabel = date => { const d = daysUntil(dstr(new Date()), date); return d <= 0 ? 'today' : d === 1 ? 'yesterday' : `${d} days ago`; };
const shopName = k => (SHOP_INFO[k] || SHOP_INFO.other).name;

// ---------- on the Groceries screen: a quick "where to shop" hint from your own price records ----------
function renderCompare() {
  const el = $('#compare'); if (!el) return;
  const names = ticked().map(g => g.item), c = basketCompare(names, priceRecords(), dstr(new Date()));
  el.innerHTML = !names.length ? '' : c.best && c.best !== 'same' && c.saves > 0
    ? `<p class="callout good">💡 <b>${shopName(c.best)}</b> was about <b>${money(c.saves)}</b> cheaper for the ${c.both} item${c.both > 1 ? 's' : ''} you've priced at both shops${c.unknown ? ` (${c.unknown} more have no comparison yet)` : ''}.</p>`
    : `<p class="callout">No price comparison yet. Note the price after you add each item and HouseMatez will tell you which shop is cheaper.</p>`;
}

function startShopping() {
  const items = ticked();
  if (!items.length) return toast('Tick the items you want to buy first.');
  Object.assign(ShopFlow, { items: items.map(g => ({ id: g.id, item: g.item })), i: 0, got: {}, store: '' });
  go('shopflow');
}

// ---------- the guided flow: one item at a time ----------
function flowHeader(right) {
  return `<div class="subhead"><button class="icon-btn" data-act="sf-exit" aria-label="Back to the list">${icon('back')}</button><h2>Shopping</h2><span>${right}</span></div>`;
}

Screens.shopflow = () => {
  const F = ShopFlow, n = F.items.length;
  if (!n) return flowHeader('') + empty('Nothing to shop for', 'Tick items on the Groceries screen, then start shopping.');
  if (F.i >= n) return flowDone();
  const it = F.items[F.i], today = dstr(new Date()), l = latestPrices(priceRecords(), it.item, today), cheap = cheaperShop(l);
  const pre = F.store || (cheap && cheap.shop !== 'same' ? cheap.shop : 'blinkit');
  const seen = ['blinkit', 'zepto', 'other'].filter(k => l[k]).map(k => `<span>${shopName(k)} <b>${money(l[k].price)}</b> <small class="muted">${sinceLabel(l[k].date)}</small></span>`).join('');
  return flowHeader(`${F.i + 1} of ${n}`) + `<div class="stack">
    <div class="bar"><i style="width:${Math.round(F.i / n * 100)}%"></i></div>
    <div class="card flow">
      <h2>${esc(it.item)}</h2>
      ${seen ? `<div class="facts">${seen}</div>` : '<p class="muted">No price recorded yet. Note one below and next time you\'ll see it here.</p>'}
      ${cheap && cheap.shop !== 'same' ? `<p class="callout good">💡 ${shopName(cheap.shop)} was ${money(cheap.saves)} cheaper last time.</p>` : ''}
      <div class="row2"><button class="ghost" data-act="sf-open" data-id="blinkit">Search in Blinkit</button><button class="ghost" data-act="sf-open" data-id="zepto">Search in Zepto</button></div>
      <p class="hint">Opens the shop's own search. Add the item there yourself, then come back and note the price.</p>
    </div>
    <div class="card">
      <h3>Added it?</h3>
      <div class="filters">${['blinkit', 'zepto', 'other'].map(k => `<button class="fbtn${pre === k ? ' on' : ''}" data-act="sf-store" data-id="${k}">${shopName(k)}</button>`).join('')}</div>
      <div class="row2" style="margin-top:10px"><input id="sfPrice" type="number" step="0.01" min="0" inputmode="decimal" placeholder="Price paid (₹)"><input id="sfPack" placeholder="Pack, e.g. 1 kg"></div>
      <p class="hint">Compare like with like: record the price of the same pack size at each shop.</p>
      <button class="primary block" data-act="sf-got">Added it ✓</button>
      <div class="row2" style="margin-top:8px"><button class="ghost" data-act="sf-back"${F.i ? '' : ' disabled'}>Back</button><button class="ghost" data-act="sf-skip">Skip this one</button></div>
      <button class="ghost block" style="margin-top:8px" data-act="rec-open">🧾 Upload receipt instead</button>
    </div></div>`;
};

function flowDone() {
  const F = ShopFlow, got = Object.values(F.got), priced = got.filter(g => g.price > 0), skipped = F.items.length - got.length;
  const total = round2(priced.reduce((s, g) => s + g.price, 0)), byShop = {};
  got.forEach(g => { byShop[g.store] = (byShop[g.store] || 0) + 1; });
  const main = Object.keys(byShop).sort((a, b) => byShop[b] - byShop[a])[0] || 'blinkit';
  return flowHeader('Done') + `<div class="stack"><div class="card hero pos"><div class="emo">🎉</div><h2>Shopping done!</h2>
      <p class="muted">${got.length} item${got.length === 1 ? '' : 's'} added${skipped ? `, ${skipped} skipped` : ''}${priced.length ? ` · ${money(total)} across ${priced.length} priced item${priced.length === 1 ? '' : 's'}` : ''}.</p></div>
    <div class="card"><h3>Log what you spent</h3><p class="muted">Add the bill to Expenses and the flat's grocery budget. Include delivery and fees from the shop's receipt.</p>
      <button class="primary block" data-act="sf-spend" data-id="${main}" data-amt="${priced.length ? total : ''}">Log grocery spend</button>
      <button class="ghost block" style="margin-top:8px" data-act="rec-open">Upload the receipt instead</button></div>
    <button class="ghost block" data-act="sf-exit">Back to the list</button></div>`;
}

const flowNext = () => { ShopFlow.i++; ShopFlow.store = ''; refresh(); window.scrollTo(0, 0); };
Acts['sf-exit'] = () => go('shop');
Acts['sf-store'] = id => { const p = $('#sfPrice')?.value, k = $('#sfPack')?.value; ShopFlow.store = id; refresh(); if (p) $('#sfPrice').value = p; if (k) $('#sfPack').value = k; };
Acts['sf-open'] = id => {
  const it = ShopFlow.items[ShopFlow.i], shop = SHOP_INFO[id]; if (!it || !shop?.url) return;
  const url = shop.url(it.item);
  if (window.Android?.openUrl) window.Android.openUrl(url); else window.open(url, '_blank', 'noopener');
};
Acts['sf-got'] = () => {
  const F = ShopFlow, it = F.items[F.i]; if (!it) return;
  const store = F.store || 'blinkit', price = parseFloat($('#sfPrice')?.value), pack = ($('#sfPack')?.value || '').trim();
  if (price > 0) { const id = rid(); Sync.put('r', id, { id, item: it.item, store, price: round2(price), pack, date: dstr(new Date()), by: UID }); }
  F.got[it.id] = { store, price: price > 0 ? round2(price) : 0 };
  state.bought[it.id] = Date.now(); Sync.pushBought(it.id);   // it leaves the list for 36 hours; the Pantry shows it as on the way
  state.checked[it.id] = false; Sync.pushChecked(it.id);
  save(); flowNext();
};
Acts['sf-skip'] = () => flowNext();
Acts['sf-back'] = () => { ShopFlow.i = Math.max(0, ShopFlow.i - 1); ShopFlow.store = ''; refresh(); };
Acts['sf-spend'] = (id, el) => spendSheet({ store: id, amount: parseFloat(el.dataset.amt) || '' });

// ---------- grocery spend: an expense with category "groceries", plus a monthly budget ----------
function spendSheet(pref = {}) {
  const ms = activeMembers(), opts = ms.map(m => ({ v: m.uid, l: m.name + (m.uid === UID ? ' (you)' : '') }));
  sheet('Log grocery spend', [
    { name: 'store', type: 'select', label: 'Where from', value: pref.store || 'blinkit', options: Object.entries(SHOP_INFO).map(([v, s]) => ({ v, l: s.name })) },
    { name: 'amount', type: 'number', label: 'Bill total (₹, with delivery and fees)', value: pref.amount || '' },
    { name: 'paidBy', type: 'select', label: 'Paid by', value: UID, options: opts },
    { name: 'split', type: 'checks', label: 'Split equally between', value: ms.map(m => m.uid), options: opts },
    { name: 'note', label: 'Note (optional)', placeholder: 'e.g. Weekly shop' },
  ], v => {
    if (!(v.amount > 0)) return 'Enter the bill total.';
    if (!v.split.length) return 'Pick who shares it.';
    const id = rid();
    Sync.put('e', id, { id, kind: 'expense', cat: 'groceries', store: v.store, title: `Groceries · ${shopName(v.store)}${v.note ? ' · ' + v.note : ''}`,
      amount: round2(v.amount), paidBy: v.paidBy, split: v.split, by: UID, ts: Date.now() });
    const bs = budgetStatus(grocerySummary(Object.values(state.col.e), monthOf(Date.now())).total, homeInfo()?.budget);
    if (bs && bs.level !== 'ok') toast(bs.level === 'over' ? `Heads up: groceries are over budget (${bs.pct}%).` : `${bs.pct}% of this month's grocery budget is used.`);
    else toast('Added to Expenses.');
  }, 'Add to Expenses');
}
Acts['gs-log'] = () => spendSheet({});
Acts['gs-budget'] = () => {
  if (!isAdmin()) return toast('Only an admin can set the grocery budget.');
  sheet('Monthly grocery budget', [{ name: 'budget', type: 'number', label: 'Budget for the flat (₹ per month, 0 to turn off)', value: homeInfo()?.budget || '' }],
    v => { Sync.put('h', 'main', { ...homeInfo(), budget: v.budget > 0 ? round2(v.budget) : 0 }); });
};

/** The Groceries card at the top of the Expenses screen. */
function groceryCard() {
  const now = new Date(), month = monthOf(now.getTime()), prev = monthOf(new Date(now.getFullYear(), now.getMonth() - 1, 15).getTime());
  const all = Object.values(state.col.e), g = grocerySummary(all, month), last = grocerySummary(all, prev).total;
  const budget = homeInfo()?.budget, bs = budgetStatus(g.total, budget);
  const stores = Object.entries(g.byStore).sort((a, b) => b[1] - a[1]);
  const payers = Object.entries(g.byPayer).sort((a, b) => b[1] - a[1]);
  return `<div class="card"><div class="between"><h3>🛒 Groceries · ${now.toLocaleDateString(undefined, { month: 'long' })}</h3>
      <button class="ghost sm" data-act="gs-budget">${budget ? 'Budget' : 'Set budget'}</button></div>
    <h2>${money(g.total)}</h2>
    <p class="muted">${g.count} order${g.count === 1 ? '' : 's'}${g.count ? ` · average ${money(g.avg)}` : ''}${last ? ` · last month ${money(last)}` : ''}</p>
    ${bs ? `<div class="bar ${bs.level}"><i style="width:${Math.min(100, bs.pct)}%"></i></div><small class="muted">${bs.pct}% of the ${money(budget)} budget${bs.level === 'over' ? ' · over budget' : ''}</small>` : ''}
    ${stores.length ? `<div class="facts" style="margin-top:8px">${stores.map(([k, a]) => `<span>${shopName(k)} <b>${money(a)}</b></span>`).join('')}</div>` : ''}
    ${payers.length > 1 ? `<small class="muted">Paid by ${payers.map(([u, a]) => `${esc(nameOf(u))} ${money(a)}`).join(' · ')}</small>` : ''}
    <button class="primary sm" style="margin-top:10px" data-act="rec-open">${icon('plus', 16)} Record a purchase</button></div>`;
}
