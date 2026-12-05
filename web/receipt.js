// Record a purchase: type it in yourself, or upload a shop receipt (photo, screenshot or PDF) and HouseMatez reads the items,
// sorts them by category and lets you check them before anything is saved. Reading happens on the phone (see
// MainActivity.scanReceipt); the receipt image is never uploaded. Only the checked result is saved, and no address,
// phone number or payment details from the receipt are kept.
const Rec = { stage: 'choose', store: 'blinkit', date: '', items: [], fees: {}, discount: 0, total: null, orderId: '', busy: false, error: '', raw: '' };
const recMoney = n => money(round2(n));
const recSum = () => {
  const items = round2(Rec.items.reduce((s, i) => s + i.price, 0)), fees = round2(Object.values(Rec.fees).reduce((s, v) => s + v, 0));
  return { items, fees, expected: round2(items + fees - Rec.discount) };
};

function recReset() { Object.assign(Rec, { stage: 'choose', store: 'blinkit', date: dstr(new Date()), items: [], fees: {}, discount: 0, total: null, orderId: '', busy: false, error: '' }); }
function recLoad(rows) {
  const p = parseReceipt(rows);
  Object.assign(Rec, { raw: rows.join('\n'), stage: 'review', busy: false, error: '', store: SHOP_INFO[p.store] ? p.store : (p.store ? 'other' : Rec.store), date: p.date || Rec.date,
    items: p.items, fees: p.fees, discount: p.discount, total: p.total, orderId: p.orderId });
  if (p.warnings.length) Rec.error = p.warnings[0];
  refresh();
}

Screens.record = () => {
  if (Rec.stage === 'review') return recReview();
  return `<div class="subhead"><button class="icon-btn" data-act="rec-exit" aria-label="Back">${icon('back')}</button><h2>Record a purchase</h2><span></span></div><div class="stack">
    <button class="card choice" data-act="rec-manual"><span class="emo">✍️</span><span><b>Add it myself</b><small class="muted">Type the bill total and who paid. Quickest for a one-off.</small></span></button>
    <button class="card choice" data-act="rec-upload"${Rec.busy ? ' disabled' : ''}><span class="emo">🧾</span><span><b>${Rec.busy ? 'Reading your receipt…' : 'Upload a Blinkit receipt'}</b><small class="muted">Pick a photo, screenshot or PDF. HouseMatez reads the items, sorts them by category and lets you check them first.</small></span></button>
    <button class="card choice" data-act="rec-paste"><span class="emo">📋</span><span><b>Paste receipt text</b><small class="muted">Copy the bill from the shop's app or an email and paste it here.</small></span></button>
    ${Rec.error ? `<p class="callout">${esc(Rec.error)}</p>` : ''}
    <p class="hint">Your receipt is read on this phone and isn't uploaded. Only the items and prices you confirm are saved, never your address or phone number.</p></div>`;
};

function recReview() {
  const s = recSum(), diff = Rec.total === null ? null : round2(Rec.total - s.expected), ok = diff !== null && Math.abs(diff) <= 1;
  const groups = RECEIPT_CATS.map(c => [c, Rec.items.map((it, i) => ({ it, i })).filter(x => x.it.cat === c)]).filter(([, l]) => l.length);
  return `<div class="subhead"><button class="icon-btn" data-act="rec-back" aria-label="Back">${icon('back')}</button><h2>Check the bill</h2><span>${Rec.items.length} items</span></div><div class="stack">
    <div class="card"><div class="filters">${['blinkit', 'zepto', 'other'].map(k => `<button class="fbtn${Rec.store === k ? ' on' : ''}" data-act="rec-store" data-id="${k}">${shopName(k)}</button>`).join('')}</div>
      <label style="margin-top:10px">Date<input id="recDate" type="date" value="${esc(Rec.date)}"></label></div>
    ${Rec.error ? `<p class="callout">${esc(Rec.error)}</p>` : ''}
    ${groups.map(([c, l]) => `<div class="card"><h3>${esc(c)}</h3>${l.map(({ it, i }) => `<button class="line" data-act="rec-edit" data-id="${i}"><span>${esc(it.name)}<small class="muted"> ${it.size ? esc(it.size + ' ' + it.sizeUnit) + ' ' : ''}× ${it.qty}</small></span><b>${recMoney(it.price)}</b></button>`).join('')}</div>`).join('')}
    <button class="ghost block" data-act="rec-add">${icon('plus', 16)} Add a missing item</button>
    <div class="card"><h3>Totals</h3>
      <div class="line"><span>Items</span><b>${recMoney(s.items)}</b></div>
      ${Object.entries(Rec.fees).map(([k, v]) => `<div class="line"><span>${esc(k)}</span><b>${recMoney(v)}</b></div>`).join('')}
      ${Rec.discount ? `<div class="line"><span>Discount</span><b>−${recMoney(Rec.discount)}</b></div>` : ''}
      <div class="line"><span>Bill total</span><button class="ghost sm" data-act="rec-total">${Rec.total === null ? 'Enter total' : recMoney(Rec.total)}</button></div>
      ${diff === null ? '<p class="callout">Enter the bill total from the receipt so we can check the items add up.</p>'
        : ok ? '<p class="callout good">✅ Items and fees add up to the bill total.</p>'
        : `<p class="callout">⚠️ The items add up to ${recMoney(s.expected)} but the bill says ${recMoney(Rec.total)} (${diff > 0 ? 'missing' : 'extra'} ${recMoney(Math.abs(diff))}). Check the quantities and prices above, or add a missing item. You can still save.</p>`}</div>
    <details class="card"><summary>What the phone read</summary><p class="hint">If a line above is wrong, this is the text it came from. It stays on your phone.</p><pre style="white-space:pre-wrap;font-size:.8rem">${esc(Rec.raw)}</pre></details>
    <button class="primary block" data-act="rec-save"${Rec.items.length || Rec.total ? '' : ' disabled'}>Save purchase</button></div>`;
}

// ---------- getting the text ----------
Acts['rec-exit'] = () => go('expenses');
Acts['rec-back'] = () => { Rec.stage = 'choose'; Rec.error = ''; refresh(); };
Acts['rec-manual'] = () => spendSheet({});
Acts['rec-upload'] = () => {
  if (!window.Android?.scanReceipt) { Rec.error = 'Uploading a photo works in the Android app. In a browser, use "Paste receipt text".'; return refresh(); }
  Rec.busy = true; Rec.error = ''; refresh();
  window.Android.scanReceipt();
};
Acts['rec-paste'] = () => sheet('Paste receipt text', [{ name: 'text', type: 'textarea', label: 'Paste the whole bill, item lines and totals', placeholder: 'Amul Butter 100 g x 2   ₹112\nDelivery charge   ₹25\nGrand total   ₹137' }],
  v => { const rows = v.text.split(/\r?\n/).map(x => x.trim()).filter(Boolean); if (rows.length < 2) return 'Paste the receipt text first.'; recLoad(rows); });
/** Called by the Android app when the person has picked a file (text rows joined by newlines, cells by tabs) or it failed. */
window.onReceiptScan = (text, err) => {
  Rec.busy = false;
  if (err || !String(text || '').trim()) { Rec.error = err === 'cancelled' ? '' : (err || 'No text could be read from that file. Try a clearer photo, or paste the text instead.'); return refresh(); }
  recLoad(String(text).split('\n'));
};

// ---------- fixing what was read ----------
Acts['rec-store'] = id => { Rec.store = id; Rec.date = $('#recDate')?.value || Rec.date; refresh(); };
Acts['rec-total'] = () => sheet('Bill total', [{ name: 'total', type: 'number', label: 'Total paid (₹), as printed on the receipt', value: Rec.total ?? '' }], v => { if (!(v.total >= 0)) return 'Enter the total.'; Rec.total = round2(v.total); });
const recFields = it => [
  { name: 'name', label: 'Item', value: it?.name || '' },
  { name: 'qty', type: 'number', label: 'Quantity', value: it?.qty ?? 1 },
  { name: 'pack', label: 'Pack size (e.g. 500 g, 1 L)', value: it?.size ? `${it.size} ${it.sizeUnit}` : '' },
  { name: 'price', type: 'number', label: 'Line total (₹, quantity × price)', value: it?.price ?? '' },
  { name: 'cat', type: 'select', label: 'Category', value: it?.cat || 'Cleaning & other', options: RECEIPT_CATS.map(c => ({ v: c, l: c })) },
];
const recItem = v => ({ name: v.name, qty: v.qty > 0 ? v.qty : 1, price: round2(v.price), unit: round2(v.price / (v.qty > 0 ? v.qty : 1)), cat: v.cat, ...(parsePack(v.pack) || {}) });
const recCheck = v => !v.name ? 'Give the item a name.' : !(v.price > 0) ? 'Enter the price.' : '';
Acts['rec-add'] = () => sheet('Add an item', recFields(null), v => { const e = recCheck(v); if (e) return e; Rec.items.push(recItem(v)); }, 'Add item');
Acts['rec-edit'] = id => {
  const i = +id, it = Rec.items[i]; if (!it) return;
  sheet('Edit item', recFields(it), v => { const e = recCheck(v); if (e) return e; Rec.items[i] = recItem(v); }, 'Save');
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'danger block'; b.style.marginTop = '10px'; b.textContent = 'Remove this item';
  b.onclick = () => { Rec.items.splice(i, 1); closeSheet(); refresh(); };
  $('#sheet form').append(b);
};

// ---------- saving ----------
/** Adds what was bought to the pantry: onto the matching item (converting kg/g and L/ml), or as a new item. Returns true if it changed anything. */
function stockPantry(i, now) {
  const total = i.size ? round2(i.size * i.qty) : 0, p = pantryMatch(pantryItems(), i.name);
  if (p) {
    let add = total ? convertAmount(total, i.sizeUnit, p.unit) : null;
    if (add === null && (p.unit === 'pcs' || p.unit === 'packs') && (!i.size || i.sizeUnit === p.unit || i.sizeUnit === 'pcs' || i.sizeUnit === 'packs')) add = i.sizeUnit === 'pcs' && i.size ? total : i.qty;
    if (add === null) add = i.qty;                      // sizes that can't be compared: count packs
    Sync.put('p', p.id, { ...p, qty: round2((Number(p.qty) || 0) + add), ts: now });
    return true;
  }
  const unit = i.size ? i.sizeUnit : 'pcs', qty = total || i.qty, id = rid();
  Sync.put('p', id, { id, name: i.name, cat: i.cat, qty, unit, low: unit === 'g' || unit === 'ml' ? 200 : unit === 'kg' || unit === 'L' ? 0.5 : 1, usual: qty, by: UID, ts: now });
  return true;
}

Acts['rec-save'] = () => {
  Rec.date = $('#recDate')?.value || Rec.date;
  const s = recSum(), amount = Rec.total ?? s.expected;
  if (!(amount > 0)) return toast('Add at least one item or enter the bill total.');
  const ms = activeMembers(), opts = ms.map(m => ({ v: m.uid, l: m.name + (m.uid === UID ? ' (you)' : '') }));
  const matches = Rec.items.filter(it => pantryMatch(pantryItems(), it.name)).length;
  sheet('Save purchase', [
    { name: 'paidBy', type: 'select', label: 'Paid by', value: UID, options: opts },
    { name: 'split', type: 'checks', label: 'Split equally between', value: ms.map(m => m.uid), options: opts },
    { name: 'prices', type: 'check', label: `Remember these prices (${Rec.items.length}) for comparing shops`, value: true },
    { name: 'pantry', type: 'check', label: `Add what I bought to the pantry (${matches} already there, ${Rec.items.length - matches} new)`, value: true },
    { name: 'list', type: 'check', label: 'Tick off matching items on the grocery list', value: true },
  ], v => {
    if (!v.split.length) return 'Pick who shares it.';
    const now = Date.now(), date = Rec.date || dstr(new Date());
    const id = rid();
    Sync.put('e', id, { id, kind: 'expense', cat: 'groceries', store: Rec.store, title: `Groceries · ${shopName(Rec.store)} · receipt`, amount: round2(amount), paidBy: v.paidBy, split: v.split, by: UID, ts: now,
      day: date, items: Rec.items.map(i => ({ n: i.name, q: i.qty, p: i.price, c: i.cat })), fees: round2(s.fees), discount: round2(Rec.discount) });
    if (v.prices) Rec.items.forEach(i => { const rid2 = rid(); Sync.put('r', rid2, { id: rid2, item: i.name, store: Rec.store, price: i.unit, pack: '', date, by: UID }); });
    let added = 0, ticked_ = 0;
    if (v.pantry) Rec.items.forEach(i => { if (stockPantry(i, now)) added++; });
    if (v.list) ticked().forEach(g => {
      if (!Rec.items.some(i => pantryMatch([{ name: g.item }], i.name))) return;
      state.bought[g.id] = now; Sync.pushBought(g.id); state.checked[g.id] = false; Sync.pushChecked(g.id); ticked_++;
    });
    save();
    const bs = budgetStatus(grocerySummary(Object.values(state.col.e), monthOf(now)).total, homeInfo()?.budget);
    toast(`Saved ${recMoney(amount)}${added ? ` · ${added} item${added > 1 ? 's' : ''} added to the pantry` : ''}${bs && bs.level === 'over' ? ' · over the grocery budget' : ''}`);
    recReset(); go('expenses');
    return '';
  }, 'Save');
};

Acts['rec-open'] = () => { recReset(); go('record'); };
