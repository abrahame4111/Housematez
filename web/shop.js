// Grocery list for the planned week, and the Blinkit hand-off (Android app only).

// Combines every planned meal in the shown week; the same ingredient from several meals shows once.
// Items already added to the Blinkit cart ("bought") are hidden.
function groceries() {
  const map = new Map();
  DAYS.forEach((d, i) => SLOTS.forEach(slot => {
    const m = state.meals[key(i, slot)];
    m?.recipe?.ingredients.forEach(ing => {
      const id = ing.item.toLowerCase();
      if (!map.has(id)) map.set(id, { id, item: ing.item, qtys: [], from: [] });
      const e = map.get(id);
      if (ing.qty) e.qtys.push(ing.qty);
      e.from.push(`${d} ${slot}`);
    });
  }));
  // Pantry items that are out or running low belong on the list too (merged with a matching recipe ingredient).
  pantryItems().forEach(p => {
    const s = pantryStatus(p); if (s === 'ok') return;
    const label = `Pantry: ${s}`, hit = [...map.values()].find(e => pantryMatch([p], e.item));
    if (hit) { hit.from.push(label); return; }
    map.set(p.name.toLowerCase(), { id: p.name.toLowerCase(), item: p.name, qtys: [], from: [label] });
  });
  const stocked = pantryItems().filter(p => pantryStatus(p) === 'ok');
  const list = [...map.values()].filter(g => !state.bought[g.id]);
  list.forEach(g => { g.cover = pantryMatch(stocked, g.item); });   // already in stock: shown with a badge, not ticked by default
  return list.sort((a, b) => (!!a.cover - !!b.cover) || a.item.localeCompare(b.item));
}

const ticked = () => groceries().filter(g => state.checked[g.id]);
function updateBadge() {
  const n = ticked().length, b = $('#badgeShop');   // the Groceries badge is gone from the tab bar; kept safe if it returns
  if (b) { b.textContent = n; b.hidden = !n; }
}

function renderShop() {
  const list = groceries();
  const box = $('#shopList');
  box.innerHTML = list.length ? '' : empty('Nothing to buy', 'Plan some meals, or tap "Show bought again".');
  list.forEach(g => {
    const row = document.createElement('label'); row.className = 'item';
    row.innerHTML = `<input type="checkbox" ${state.checked[g.id] ? 'checked' : ''}>
      <span class="grow">${esc(g.item)} ${g.cover ? '<span class="chip">in pantry</span>' : ''} <small class="muted">${esc(g.qtys.join(' + '))}</small></span>
      <span class="src">${esc(g.from.join(', '))}</span>
      ${window.Android ? '' : '<button type="button" class="ghost sm bought-btn">Bought</button>'}`;
    row.querySelector('input').onchange = e => { state.checked[g.id] = e.target.checked; save(); Sync.pushChecked(g.id); updateBadge(); };
    // Outside the Android app nothing detects what was added to the cart, so the user marks items bought by hand.
    const bb = row.querySelector('.bought-btn');
    if (bb) bb.onclick = e => { e.preventDefault(); markBought([g]); };
    box.append(row);
  });
  updateBadge();
}

// ---------- delivery hand-off ----------
// Blinkit has no public "add to cart" API, so outside the Android app we open its search page per item.
const blinkitUrl = q => `https://blinkit.com/s/?q=${encodeURIComponent(q)}`;
function order() {
  const items = ticked();
  if (!items.length) return alert('Tick at least one item first.');
  // Inside the Android app: hand the list to the accessibility service, which adds items itself.
  if (window.Android?.order) return window.Android.order('blinkit', JSON.stringify(items.map(g => g.item)));
  $('#orderLinks').innerHTML = items.map(g => `<a href="${blinkitUrl(g.item)}" target="_blank" rel="noopener">${esc(g.item)}</a>`).join('');
  // Browsers usually allow only the first popup; the links above cover the rest.
  items.forEach(g => window.open(blinkitUrl(g.item), '_blank', 'noopener'));
}

// Hides items from the shared list (same effect as the Android app's cart result).
function markBought(items) {
  items.forEach(g => {
    state.bought[g.id] = true; Sync.pushBought(g.id);
    state.checked[g.id] = false; Sync.pushChecked(g.id);
  });
  save(); renderShop();
  toast(items.length === 1 ? `${items[0].item} marked bought` : `${items.length} items marked bought`);
}
$('#markBought').onclick = () => {
  const items = ticked();
  if (!items.length) return toast('Tick the items you bought first');
  markBought(items);
};
$('#copyTicked').onclick = () => {
  const items = ticked();
  if (!items.length) return toast('Tick at least one item first');
  copyText(items.map(g => g.item).join('\n')); toast('Ticked items copied');
};
if (window.Android) { $('#markBought').hidden = true; $('#copyTicked').hidden = true; }

$('#selectAll').onclick = () => { groceries().filter(g => !g.cover).forEach(g => { state.checked[g.id] = true; Sync.pushChecked(g.id); }); save(); renderShop(); };
$('#clearAll').onclick = () => { const ids = Object.keys(state.checked); state.checked = {}; save(); ids.forEach(id => Sync.pushChecked(id)); renderShop(); };
$('#copyList').onclick = () => { copyText(ticked().map(g => `- ${g.item}`).join('\n')); toast('List copied'); };
$('#resetBought').onclick = () => {
  Object.keys(state.bought).filter(id => state.bought[id]).forEach(id => { state.bought[id] = false; Sync.pushBought(id); });
  save(); renderShop();
};
$('#openBlinkit').onclick = order;
$('#payNow').onclick = () => {
  if (window.Android?.pay) return window.Android.pay('blinkit');
  alert('Pay now only works in the Android app. Open the cart in Blinkit yourself.');
};
