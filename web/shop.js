// Grocery list for the planned week, and the hand-off to guided shopping (grocery.js).

// Which days the list covers: indexes into the planner's week. Starts as today (or the planner's selected day).
const shopDays = new Set();
function todayIndex() {
  const t = new Date(); t.setHours(0, 0, 0, 0);
  const i = Math.round((t - weekStart) / 864e5);
  return i >= 0 && i < 7 ? i : -1;
}
function activeShopDays() {
  if (!shopDays.size) shopDays.add(todayIndex() >= 0 ? todayIndex() : selected);
  return [...shopDays].sort((x, y) => x - y);
}

/** What to buy for the meals on the chosen days, minus what's in stock: {need, have}. */
function shopNeeds() {
  const meals = [];
  activeShopDays().forEach(i => SLOTS.forEach(slot => meals.push({ label: `${DAYS[i]} ${slot}`, recipe: state.meals[key(i, slot)]?.recipe })));
  return groceryNeeds(meals, pantryItems().filter(p => pantryStatus(p) === 'ok'), state.bought);
}
const groceries = () => shopNeeds().need;

const ticked = () => groceries().filter(g => state.checked[g.id]);
function updateBadge() {
  const n = ticked().length, b = $('#badgeShop');   // the Groceries badge is gone from the tab bar; kept safe if it returns
  if (b) { b.textContent = n; b.hidden = !n; }
}

function dayWords() {
  const t = todayIndex();
  return activeShopDays().map(i => (i === t ? 'today' : DAYS[i])).join(', ');
}

function renderShopDays() {
  const active = activeShopDays(), box = $('#shopDays');
  box.innerHTML = DAYS.map((d, i) => {
    const n = SLOTS.filter(s => state.meals[key(i, s)]).length;
    return `<button class="day${active.includes(i) ? ' active' : ''}" data-i="${i}" aria-pressed="${active.includes(i)}">${d}<small>${dateOf(i).getDate()}</small><span class="dot">${'●'.repeat(n) || '&nbsp;'}</span></button>`;
  }).join('');
  box.querySelectorAll('button').forEach(b => b.onclick = () => {      // tap to add or remove a day; at least one stays selected
    const i = +b.dataset.i;
    if (shopDays.has(i) && shopDays.size > 1) shopDays.delete(i); else shopDays.add(i);
    renderShop();
  });
}

function renderShop() {
  renderShopDays();
  const { need, have } = shopNeeds(), box = $('#shopList'), words = dayWords();
  const planned = activeShopDays().some(i => SLOTS.some(s => state.meals[key(i, s)]?.recipe));
  $('#shopFor').textContent = `Ingredients for the meals ${words === 'today' ? 'today' : 'on ' + words}, minus what's in your pantry.`;
  box.innerHTML = need.length ? '' : !planned
    ? `<div class="empty"><strong>No meals planned for ${esc(words)}</strong><p>Plan a meal to see what you need to buy.</p><button class="primary" id="goPlan">Plan meals</button></div>`
    : empty('You have it all 🎉', `Everything for ${words} is in your pantry, or already added.`);
  $('#goPlan')?.addEventListener('click', () => go('plan'));
  need.forEach(g => {
    const row = document.createElement('label'); row.className = 'item';
    row.innerHTML = `<input type="checkbox" ${state.checked[g.id] ? 'checked' : ''}>
      <span class="grow">${esc(g.item)} <small class="muted">${esc(g.qtys.join(' + '))}</small></span>
      <span class="src">${esc(g.from.join(', '))}</span>`;
    row.querySelector('input').onchange = e => { state.checked[g.id] = e.target.checked; save(); Sync.pushChecked(g.id); updateBadge(); renderCompare(); };
    box.append(row);
  });
  const stocked = [...new Set(have.map(h => h.pantry))];
  $('#pantryNote').innerHTML = (stocked.length ? `In your pantry, so not listed: ${esc(stocked.join(', '))}.` : '')
    + (lowCount() ? ` ${lowCount()} pantry item${lowCount() > 1 ? 's are' : ' is'} running low. <button class="link" id="goPantry">See the pantry</button>` : '');
  $('#goPantry')?.addEventListener('click', () => go('pantry'));
  updateBadge();
  renderCompare();
}

// ---------- shop smart: guided flow (grocery.js), share, tidy-up buttons ----------
$('#startShop').onclick = startShopping;
$('#shareList').onclick = () => {
  if (!ticked().length) return toast('Tick some items first.');
  const text = 'Grocery list 🛒\n' + ticked().map(g => `- ${g.item}`).join('\n');
  if (window.Android?.share) return window.Android.share(text);
  if (navigator.share) return navigator.share({ text }).catch(() => {});
  copyText(text); toast('List copied');
};
$('#selectAll').onclick = () => { groceries().forEach(g => { state.checked[g.id] = true; Sync.pushChecked(g.id); }); save(); renderShop(); };
$('#clearAll').onclick = () => { const ids = Object.keys(state.checked); state.checked = {}; save(); ids.forEach(id => Sync.pushChecked(id)); renderShop(); };
$('#copyList').onclick = () => { copyText(ticked().map(g => `- ${g.item}`).join('\n')); toast('List copied'); };
$('#resetBought').onclick = () => {
  Object.keys(state.bought).filter(id => state.bought[id]).forEach(id => { state.bought[id] = false; Sync.pushBought(id); });
  save(); renderShop();
};
