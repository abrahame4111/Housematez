// Pantry: what the flat has in stock, shared by everyone.
// - Groceries only lists the ingredients the chosen days' meals need, minus anything in stock here (shop.js).
// - Items out or running low are mentioned as a reminder on the Groceries screen.
// - When Blinkit has the item in the cart it shows "on the way" here; tap Restocked once it arrives.
const PANTRY_CATS = ['Staples', 'Dairy & eggs', 'Veg & fruit', 'Meat & fish', 'Spices', 'Snacks & drinks', 'Cleaning & other'];
const PANTRY_UNITS = ['pcs', 'kg', 'g', 'L', 'ml', 'packs'];
// [name, category, unit, usual amount]: offered by "Add common staples".
const STAPLES = [
  ['Rice', 'Staples', 'kg', 5], ['Atta (wheat flour)', 'Staples', 'kg', 5], ['Toor dal', 'Staples', 'kg', 2], ['Cooking oil', 'Staples', 'L', 2],
  ['Sugar', 'Staples', 'kg', 2], ['Salt', 'Staples', 'kg', 1], ['Bread', 'Staples', 'packs', 2], ['Tea', 'Snacks & drinks', 'packs', 1],
  ['Milk', 'Dairy & eggs', 'L', 2], ['Eggs', 'Dairy & eggs', 'pcs', 12], ['Butter', 'Dairy & eggs', 'packs', 1],
  ['Onion', 'Veg & fruit', 'kg', 2], ['Tomato', 'Veg & fruit', 'kg', 1], ['Potato', 'Veg & fruit', 'kg', 2],
  ['Turmeric powder', 'Spices', 'packs', 1], ['Chilli powder', 'Spices', 'packs', 1],
];

const pantryItems = () => Object.values(state.col.p);
const pantryFilter = { q: '', cat: '' };
const fmtQty = n => String(Math.round(Number(n) * 100) / 100);
// Names added to the Blinkit cart that cover this item ("basmati rice" covers "Rice").
const cartIds = i => Object.keys(state.bought).filter(id => state.bought[id] && pantryMatch([i], id));
const inCart = i => cartIds(i).length > 0;
const lowCount = () => pantryItems().filter(i => pantryStatus(i) !== 'ok').length;

function expiryLabel(d) {
  return d < 0 ? `Expired ${-d} day${d === -1 ? '' : 's'} ago` : d === 0 ? 'Expires today' : d === 1 ? 'Expires tomorrow' : `Expires in ${d} days`;
}

function pantryRow(i, today) {
  const s = pantryStatus(i), d = daysUntil(i.expiry, today), cart = inCart(i) && s !== 'ok';
  const chip = cart ? '<span class="chip">on the way</span>' : s === 'out' ? '<span class="chip open">out</span>' : s === 'low' ? '<span class="chip progress">low</span>' : '';
  const control = cart
    ? `<button class="primary sm" data-act="p-restock" data-id="${i.id}">Restocked</button>`
    : `<div class="stepper"><button data-act="p-dec" data-id="${i.id}" aria-label="Less of ${esc(i.name)}">−</button>
        <span><b>${fmtQty(i.qty)}</b> ${esc(i.unit)}</span><button data-act="p-inc" data-id="${i.id}" aria-label="More of ${esc(i.name)}">+</button></div>`;
  return `<div class="row prow">
    <div class="grow" data-act="p-edit" data-id="${i.id}"><strong>${esc(i.name)}</strong> ${chip}
      <small class="muted">${esc(i.cat)}${d !== null ? ` · <span class="${d <= 3 ? 'late' : ''}">${esc(expiryLabel(d))}</span>` : ''}</small></div>
    ${control}</div>`;
}

function pantryList() {
  const today = dstr(new Date()), f = pantryFilter, q = f.q.trim().toLowerCase();
  const rank = i => { const s = pantryStatus(i), d = daysUntil(i.expiry, today); return s === 'out' ? 0 : s === 'low' ? 1 : d !== null && d <= 3 ? 2 : 3; };
  const list = pantryItems().filter(i => (!f.cat || i.cat === f.cat) && (!q || i.name.toLowerCase().includes(q)))
    .sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
  return list.length ? `<div class="card">${list.map(i => pantryRow(i, today)).join('')}</div>` : empty('Nothing matches', 'Try another search or category.');
}

Screens.pantry = () => {
  const all = pantryItems(), today = dstr(new Date());
  const exp = all.filter(i => { const d = daysUntil(i.expiry, today); return d !== null && d <= 3; }).length, low = lowCount();
  const cats = PANTRY_CATS.filter(c => all.some(i => i.cat === c));
  return `<div class="stack">
    <div class="between"><h2>Pantry</h2><button class="primary sm" data-act="p-new">${icon('plus', 16)} Add item</button></div>
    ${all.length ? `<div class="stats"><span class="stat${low ? ' warn' : ''}"><b>${low}</b> running low</span><span class="stat${exp ? ' bad' : ''}"><b>${exp}</b> expiring soon</span><span class="stat"><b>${all.length}</b> items</span></div>
      <input id="pSearch" type="search" placeholder="Search the pantry" value="${esc(pantryFilter.q)}">
      ${cats.length > 1 ? `<div class="filters"><button class="fbtn${pantryFilter.cat ? '' : ' on'}" data-act="p-cat" data-id="">All</button>${cats.map(c => `<button class="fbtn${pantryFilter.cat === c ? ' on' : ''}" data-act="p-cat" data-id="${esc(c)}">${esc(c)}</button>`).join('')}</div>` : ''}
      <div id="pList">${pantryList()}</div>
      <p class="hint center">Recipes skip what you have in stock. Items running low show up as a reminder on the Groceries screen.</p>`
      : `<div class="empty"><strong>Your pantry is empty</strong><p>Track what you have at home. Anything running low lands on the grocery list, and recipes tell you what's already in stock.</p>
          <button class="primary" data-act="p-staples">Add common staples</button><br><br><button class="ghost" data-act="p-new">Add an item</button></div>`}
  </div>`;
};

// search filters the list in place so the keyboard stays open
$('#view-dyn').addEventListener('input', e => {
  if (e.target.id !== 'pSearch') return;
  pantryFilter.q = e.target.value;
  $('#pList').innerHTML = pantryList();
});

Acts['p-cat'] = id => { pantryFilter.cat = id || ''; refresh(); };

const pantryFields = i => [
  { name: 'name', label: 'Item', value: i?.name || '', placeholder: 'e.g. Basmati rice' },
  { name: 'cat', type: 'select', label: 'Category', value: i?.cat || 'Staples', options: PANTRY_CATS.map(c => ({ v: c, l: c })) },
  { name: 'qty', type: 'number', label: 'How much is there now?', value: i ? i.qty : 1 },
  { name: 'unit', type: 'select', label: 'Unit', value: i?.unit || 'pcs', options: PANTRY_UNITS.map(u => ({ v: u, l: u })) },
  { name: 'low', type: 'number', label: 'Warn me when it falls to', value: i ? (i.low ?? 1) : 1 },
  { name: 'usual', type: 'number', label: 'Usual amount to buy', value: i ? (i.usual ?? i.qty) : '' },
  { name: 'expiry', type: 'date', label: 'Expiry date (optional)', value: i?.expiry || '' },
];
const pantryDuplicate = (name, exceptId) => pantryItems().some(x => x.id !== exceptId && x.name.toLowerCase() === name.toLowerCase());

Acts['p-new'] = () => sheet('Add to pantry', pantryFields(null), v => {
  if (!v.name) return 'Give the item a name.';
  if (pantryDuplicate(v.name)) return `${v.name} is already in your pantry.`;
  if (!(v.qty >= 0)) return 'Enter how much there is (0 if none).';
  const id = rid();
  Sync.put('p', id, { id, name: v.name, cat: v.cat, qty: v.qty, unit: v.unit, low: v.low >= 0 ? v.low : 1, usual: v.usual > 0 ? v.usual : Math.max(v.qty, 1), expiry: v.expiry, by: UID, ts: Date.now() });
}, 'Add item');

Acts['p-edit'] = id => {
  const i = state.col.p[id]; if (!i) return;
  sheet('Edit item', pantryFields(i), v => {
    if (!v.name) return 'Give the item a name.';
    if (pantryDuplicate(v.name, id)) return `${v.name} is already in your pantry.`;
    if (!(v.qty >= 0)) return 'Enter how much there is (0 if none).';
    Sync.put('p', id, { ...i, name: v.name, cat: v.cat, qty: v.qty, unit: v.unit, low: v.low >= 0 ? v.low : 1, usual: v.usual > 0 ? v.usual : i.usual, expiry: v.expiry, ts: Date.now() });
  }, 'Save');
  // Delete sits under the form for the person who added it, or an admin.
  if (canManage(i)) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'danger block'; b.style.marginTop = '10px'; b.textContent = 'Delete item';
    b.onclick = async () => { if (await ask({ title: `Delete ${i.name}?`, text: "It's removed from the pantry for everyone.", ok: 'Delete', danger: true })) { Sync.put('p', id, null); closeSheet(); refresh(); } };
    $('#sheet form').append(b);
  }
};

function bumpPantry(id, dir) {
  const i = state.col.p[id]; if (!i) return;
  const before = pantryStatus(i), qty = Math.max(0, Math.round((Number(i.qty) + dir * pantryStep(i.unit)) * 100) / 100);
  const next = { ...i, qty, ts: Date.now() };
  Sync.put('p', id, next);
  const after = pantryStatus(next);
  if (dir < 0 && after !== before && after !== 'ok') toast(after === 'out' ? `Out of ${i.name}.` : `${i.name} is running low.`);
  refresh();
}
Acts['p-inc'] = id => bumpPantry(id, 1);
Acts['p-dec'] = id => bumpPantry(id, -1);

Acts['p-restock'] = id => {                      // the Blinkit order arrived: fill the shelf and clear the "in cart" mark
  const i = state.col.p[id]; if (!i) return;
  Sync.put('p', id, { ...i, qty: Math.max(Number(i.usual) || 1, Number(i.qty) || 0), ts: Date.now() });
  cartIds(i).forEach(key => {
    state.bought[key] = false; Sync.pushBought(key);
    state.checked[key] = false; Sync.pushChecked(key);
  });
  save(); refresh(); toast(`${i.name} restocked 🙌`);
};

Acts['p-staples'] = () => {
  const opts = STAPLES.map(([n, , u, q]) => ({ v: n, l: `${n} (${q} ${u})` }));
  sheet('What do you have at home?', [{ name: 'have', type: 'checks', label: 'Tick what\'s in stock now. You can change amounts later.', value: [], options: opts }], v => {
    if (!v.have.length) return 'Tick at least one item, or close this and add items yourself.';
    for (const [n, cat, unit, usual] of STAPLES) {
      if (!v.have.includes(n) || pantryDuplicate(n)) continue;
      const id = rid(); Sync.put('p', id, { id, name: n, cat, qty: usual, unit, low: Math.max(1, Math.round(usual * 0.2)), usual, expiry: '', by: UID, ts: Date.now() });
    }
  }, 'Add to pantry');
};
