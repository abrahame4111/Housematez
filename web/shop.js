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
  return [...map.values()].filter(g => !state.bought[g.id]).sort((a, b) => a.item.localeCompare(b.item));
}

const ticked = () => groceries().filter(g => state.checked[g.id]);
function updateBadge() {
  const n = ticked().length, b = $('#badgeShop');
  b.textContent = n; b.hidden = !n;
}

function renderShop() {
  const list = groceries();
  const box = $('#shopList');
  box.innerHTML = list.length ? '' : empty('Nothing to buy', 'Plan some meals, or tap "Show bought again".');
  list.forEach(g => {
    const row = document.createElement('label'); row.className = 'item';
    row.innerHTML = `<input type="checkbox" ${state.checked[g.id] ? 'checked' : ''}>
      <span class="grow">${esc(g.item)} <small class="muted">${esc(g.qtys.join(' + '))}</small></span>
      <span class="src">${esc(g.from.join(', '))}</span>`;
    row.querySelector('input').onchange = e => { state.checked[g.id] = e.target.checked; save(); Sync.pushChecked(g.id); updateBadge(); };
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

$('#selectAll').onclick = () => { groceries().forEach(g => { state.checked[g.id] = true; Sync.pushChecked(g.id); }); save(); renderShop(); };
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
