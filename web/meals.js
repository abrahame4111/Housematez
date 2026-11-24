// Meal planner: Mon–Sun week, three meals a day, recipe lookup.
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const SLOTS = ['Breakfast', 'Lunch', 'Dinner'];

let weekStart = mondayOf(new Date());
let selected = (new Date().getDay() + 6) % 7; // 0 = Mon

function mondayOf(d) {
  const x = new Date(d); x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}
function dateOf(i) { const d = new Date(weekStart); d.setDate(d.getDate() + i); return d; }
const key = (i, slot) => `${dstr(dateOf(i))}|${slot}`;

// ---------- recipes: bundled list first, then TheMealDB (free, no key) ----------
function mealToRecipe(meal) {
  const ingredients = [];
  for (let n = 1; n <= 20; n++) {
    const item = (meal['strIngredient' + n] || '').trim();
    if (item) ingredients.push({ item, qty: (meal['strMeasure' + n] || '').trim() });
  }
  return { title: meal.strMeal, thumb: meal.strMealThumb, link: meal.strSource || meal.strYoutube, ingredients };
}

// Returns up to ~10 matches: ranked bundled recipes first (see searchRecipes in logic.js), then TheMealDB.
async function fetchRecipes(name) {
  const local = searchRecipes(window.LOCAL_RECIPES || [], name, 6)
    .map(({ title, thumb, link, ingredients }) => ({ title, thumb, link, ingredients }));
  const ask = async q => {
    try {
      const r = await fetch('https://www.themealdb.com/api/json/v1/1/search.php?s=' + encodeURIComponent(q));
      return (await r.json()).meals || [];
    } catch { return []; } // offline: bundled recipes still work
  };
  let meals = await ask(name);
  if (!meals.length) { // "rice and fish" finds nothing as a phrase: try the main words on their own
    const words = wordsOf(name).filter(w => !STOP_WORDS.has(w) && w.length > 2).slice(0, 2);
    if (words.length > 1) meals = (await Promise.all(words.map(ask))).flat();
  }
  const remote = meals.slice(0, 4).map(mealToRecipe);
  const seen = new Set();
  return [...local, ...remote].filter(r => { const t = r.title.toLowerCase(); if (seen.has(t)) return false; seen.add(t); return true; });
}

// ---------- rendering ----------
function renderDays() {
  $('#weekLabel').textContent = `${dateOf(0).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })} – ${dateOf(6).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}`;
  $('#days').innerHTML = '';
  DAYS.forEach((d, i) => {
    const planned = SLOTS.filter(s => state.meals[key(i, s)]).length;
    const b = document.createElement('button');
    b.className = 'day' + (i === selected ? ' active' : '');
    b.innerHTML = `${d}<small>${dateOf(i).getDate()}</small><span class="dot">${'●'.repeat(planned) || '&nbsp;'}</span>`;
    b.onclick = () => { selected = i; renderDays(); renderMeals(); };
    $('#days').append(b);
  });
}

function renderMeals() {
  $('#dayTitle').textContent = dateOf(selected).toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' });
  const box = $('#meals'); box.innerHTML = '';
  SLOTS.forEach(slot => {
    const m = state.meals[key(selected, slot)];
    const div = document.createElement('div'); div.className = 'meal';
    div.innerHTML = `<h3>${slot}</h3>
      <div class="row"><input placeholder="e.g. Chicken curry" value="${m ? esc(m.query) : ''}">
      <button class="ghost">${m ? 'Update' : 'Add'}</button>${m ? '<button class="ghost rm" aria-label="Remove">✕</button>' : ''}</div>
      <div class="sugg"></div>
      ${m ? `<div class="by">added by ${esc(m.by || '?')}</div>` : ''}
      <div class="recipe">${m ? recipeHtml(m) : ''}</div>`;
    div.querySelectorAll('.alt').forEach(btn => btn.onclick = () => {
      const k = key(selected, slot), mm = state.meals[k], i = +btn.dataset.i;
      [mm.recipe, mm.alternatives[i]] = [mm.alternatives[i], mm.recipe]; // swap chosen and current
      save(); Sync.push(k); refresh();
    });
    div.querySelector('.saveing')?.addEventListener('click', () => {
      const k = key(selected, slot), mm = state.meals[k];
      const items = div.querySelector('.ing').value.split(/[,\n]/).map(s => s.trim()).filter(Boolean);
      mm.recipe = items.length ? { title: mm.query, thumb: '', link: '', ingredients: items.map(item => ({ item, qty: '' })), custom: true } : null;
      mm.alternatives = [];
      save(); Sync.push(k); refresh();
      toast(items.length ? 'Ingredients saved' : 'Add at least one ingredient');
    });
    const input = div.querySelector('input');
    const go = () => setMeal(slot, input.value.trim());
    div.querySelector('button').onclick = go;
    // Must not return false for other keys: that cancels Backspace on Android.
    input.onkeydown = e => { if (e.key === 'Enter') go(); };

    // Suggestions while typing: bundled recipes show instantly, online ones follow after a short pause.
    const sugg = div.querySelector('.sugg');
    let timer, seq = 0;
    const showSugg = list => {
      sugg.innerHTML = list.map(r => `<button type="button" class="sg">${esc(r.title)}</button>`).join('');
      sugg.querySelectorAll('.sg').forEach((b, i) => { b.onclick = () => pickRecipe(slot, list[i]); });
    };
    input.addEventListener('input', () => {
      const q = input.value.trim(), mine = ++seq;
      clearTimeout(timer);
      if (q.length < 2) { sugg.innerHTML = ''; return; }
      showSugg(searchRecipes(window.LOCAL_RECIPES || [], q, 6));
      if (q.length >= 3) timer = setTimeout(async () => {
        const list = await fetchRecipes(q);
        if (mine === seq) showSugg(list.slice(0, 8)); // ignore answers for text that has since changed
      }, 400);
    });
    div.querySelector('.rm')?.addEventListener('click', () => { const k = key(selected, slot); delete state.meals[k]; save(); Sync.push(k); refresh(); });
    box.append(div);
  });
}

function recipeHtml(m) {
  if (m.loading) return 'Looking up recipe…';
  if (!m.recipe || m.recipe.custom) { // nothing matched (or the user's own list): let them type the ingredients
    const list = (m.recipe?.ingredients || []).map(i => i.item).join(', ');
    return `<p class="hint">${m.recipe ? 'Your ingredients' : `No recipe found for “${esc(m.query)}”. Add the ingredients yourself:`}</p>
      <textarea class="ing" rows="3" placeholder="e.g. rice, fish, lemon, turmeric">${esc(list)}</textarea>
      <button class="ghost sm saveing">Save ingredients</button>`;
  }
  const r = m.recipe;
  const alts = (m.alternatives || []).length
    ? `<div class="alts">Other matches: ${m.alternatives.map((a, i) => `<button class="alt" data-i="${i}">${esc(a.title)}</button>`).join('')}</div>` : '';
  return `${alts}${r.thumb ? `<img src="${esc(r.thumb)}" alt="">` : ''}<strong>${esc(r.title)}</strong>
    ${r.link ? ` · <a href="${esc(r.link)}" target="_blank" rel="noopener">recipe</a>` : ''}
    <ul>${r.ingredients.map(i => `<li>${esc(i.qty)} ${esc(i.item)}</li>`).join('')}</ul>`;
}

// Tapping a suggestion fills the meal straight away, no second search needed.
function pickRecipe(slot, recipe) {
  const k = key(selected, slot);
  state.meals[k] = { query: recipe.title, by: state.me, recipe, alternatives: [] };
  save(); Sync.push(k); refresh();
}

async function setMeal(slot, query) {
  const k = key(selected, slot);
  if (!query) { delete state.meals[k]; save(); Sync.push(k); return refresh(); }
  state.meals[k] = { query, by: state.me, loading: true };
  renderMeals();
  try {
    const list = await fetchRecipes(query);
    state.meals[k].recipe = list[0] || null;
    state.meals[k].alternatives = list.slice(1); // kept on this device only, used for "Other matches"
  } catch { state.meals[k].recipe = null; }
  delete state.meals[k].loading;
  save(); Sync.push(k); refresh();
}

$('#prevWeek').onclick = () => { weekStart.setDate(weekStart.getDate() - 7); renderDays(); renderMeals(); };
$('#nextWeek').onclick = () => { weekStart.setDate(weekStart.getDate() + 7); renderDays(); renderMeals(); };
