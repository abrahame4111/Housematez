// Small UI kit: icons, avatars, bottom sheet forms, toast.
const ICONS = {
  home: '<path d="M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z"/>',
  meals: '<path d="M7 3v8M4 3v5a3 3 0 0 0 6 0V3M7 11v10M17 3c-2 2-3 5-3 8h3v10"/>',
  cart: '<circle cx="9" cy="20" r="1.5"/><circle cx="18" cy="20" r="1.5"/><path d="M2 3h3l2.5 12h11L21 7H6"/>',
  users: '<circle cx="9" cy="8" r="3.5"/><path d="M2 21c0-4 3-6 7-6s7 2 7 6"/><circle cx="17.5" cy="9" r="2.5"/><path d="M17 15c3 0 5 1.5 5 5"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4z"/><path d="M10 21a2 2 0 0 0 4 0"/>',
  check: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 12l3 3 5-6"/>',
  wallet: '<rect x="3" y="6" width="18" height="14" rx="3"/><path d="M3 10h18M16 15h2"/>',
  door: '<path d="M5 21V4a1 1 0 0 1 1-1h12a1 1 0 0 1 1 1v17M3 21h18"/><circle cx="15" cy="12" r=".8"/>',
  alert: '<circle cx="12" cy="12" r="9"/><path d="M12 7v6M12 16.5v.5"/>',
  back: '<path d="M15 5l-7 7 7 7"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  share: '<circle cx="6" cy="12" r="2.5"/><circle cx="18" cy="6" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M8.2 10.8l7.6-3.6M8.2 13.2l7.6 3.6"/>',
  copy: '<rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15V6a2 2 0 0 1 2-2h9"/>',
  pin: '<path d="M9 3h6l-1 6 3 3H7l3-3zM12 12v9"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  pantry: '<path d="M8 3h8v3H8zM6 6h12v14a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1z"/><path d="M9 11h6M9 15h6"/>',
  sparkle: '<path d="M12 3l2 5 5 2-5 2-2 5-2-5-5-2 5-2z"/><path d="M19 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z"/>',
  repeat: '<path d="M17 2l4 4-4 4M3 11V9a3 3 0 0 1 3-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 0 1-3 3H3"/>',
};
const icon = (n, size = 22) =>
  `<svg class="ic" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[n] || ''}</svg>`;

const AVATAR_COLORS = ['#2f855a', '#2b6cb0', '#b7791f', '#9b2c2c', '#6b46c1', '#2c7a7b', '#b83280', '#4a5568'];
const avatar = (id, big) =>
  `<span class="av${big ? ' lg' : ''}" style="background:${AVATAR_COLORS[hashStr(id) % AVATAR_COLORS.length]}">${esc(initials(nameOf(id)))}</span>`;

function toast(msg) {
  const t = $('#toast'); t.textContent = msg; t.hidden = false;
  clearTimeout(toast.t); toast.t = setTimeout(() => { t.hidden = true; }, 2600);
}

/**
 * Bottom-sheet form. fields: [{name, label, type: text|textarea|number|date|select|check|checks, value, options:[{v,l}], placeholder}]
 * onSubmit(values) returns an error string to keep the sheet open, or nothing to save and close.
 */
function sheet(title, fields, onSubmit, submitLabel = 'Save') {
  const el = $('#sheet');
  const html = fields.map(f => {
    const id = 'f_' + f.name, val = f.value ?? '', ph = esc(f.placeholder || '');
    if (f.type === 'textarea') return `<label>${esc(f.label)}<textarea id="${id}" rows="4" placeholder="${ph}">${esc(val)}</textarea></label>`;
    if (f.type === 'select') return `<label>${esc(f.label)}<select id="${id}">${f.options.map(o => `<option value="${esc(o.v)}" ${o.v === val ? 'selected' : ''}>${esc(o.l)}</option>`).join('')}</select></label>`;
    if (f.type === 'check') return `<label class="chk"><input type="checkbox" id="${id}" ${val ? 'checked' : ''}> <span>${esc(f.label)}</span></label>`;
    if (f.type === 'checks') return `<fieldset><legend>${esc(f.label)}</legend>${f.options.map(o => `<label class="chk"><input type="checkbox" name="${id}" value="${esc(o.v)}" ${(val || []).includes(o.v) ? 'checked' : ''}> <span>${esc(o.l)}</span></label>`).join('')}</fieldset>`;
    const num = f.type === 'number' ? 'step="0.01" min="0" inputmode="decimal"' : '';
    return `<label>${esc(f.label)}<input id="${id}" type="${f.type || 'text'}" ${num} placeholder="${ph}" value="${esc(val)}"></label>`;
  }).join('');
  el.innerHTML = `<div class="sheet-card"><div class="sheet-head"><h3>${esc(title)}</h3><button type="button" class="icon-btn" data-close aria-label="Close">✕</button></div>
    <form>${html}<p class="err" id="sheetErr"></p><button class="primary block">${esc(submitLabel)}</button></form></div>`;
  el.hidden = false;
  const close = () => { el.hidden = true; el.innerHTML = ''; };
  el.onclick = e => { if (e.target === el || e.target.closest('[data-close]')) close(); };
  el.querySelector('form').onsubmit = e => {
    e.preventDefault();
    const v = {};
    for (const f of fields) {
      const id = 'f_' + f.name;
      if (f.type === 'check') v[f.name] = el.querySelector('#' + id).checked;
      else if (f.type === 'checks') v[f.name] = [...el.querySelectorAll(`[name="${id}"]:checked`)].map(x => x.value);
      else { const x = el.querySelector('#' + id).value.trim(); v[f.name] = f.type === 'number' ? parseFloat(x) : x; }
    }
    const err = onSubmit(v);
    if (err && typeof err.then === 'function') {                 // async: keep the sheet open until it settles
      const btn = el.querySelector('form .primary'); btn.disabled = true;
      err.then(msg => { btn.disabled = false; if (msg) $('#sheetErr').textContent = msg; else { close(); refresh(); } });
      return;
    }
    if (err) { $('#sheetErr').textContent = err; return; }
    close(); refresh();
  };
  el.querySelector('input:not([type=checkbox]), textarea')?.focus();
}
const sheetOpen = () => !$('#sheet').hidden;
function closeSheet() { const el = $('#sheet'); el.hidden = true; el.innerHTML = ''; }

// Gold medal artwork (grey outline version when not yet earned).
const medalSvg = (size = 64, earned = true) => {
  const g = earned ? ['#ffe27a', '#f5a500', '#b8740a'] : ['#e7e9e6', '#c9cecb', '#a2aaa5'], id = earned ? 'mgold' : 'mgrey';
  return `<svg class="medal${earned ? '' : ' off'}" width="${size}" height="${Math.round(size * 1.2)}" viewBox="0 0 64 77" aria-hidden="true">
    <defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${g[0]}"/><stop offset=".55" stop-color="${g[1]}"/><stop offset="1" stop-color="${g[2]}"/></linearGradient></defs>
    <path d="M18 2h12l6 22-12 4z" fill="${earned ? '#1f8a5b' : '#b8bfba'}"/><path d="M46 2H34l-6 22 12 4z" fill="${earned ? '#17714a' : '#a6ada8'}"/>
    <circle cx="32" cy="46" r="26" fill="url(#${id})"/><circle cx="32" cy="46" r="20" fill="none" stroke="rgba(255,255,255,.55)" stroke-width="2.5"/>
    <path d="M32 31l4.4 9 9.9 1.4-7.2 7 1.7 9.8L32 53.4l-8.8 4.8 1.7-9.8-7.2-7 9.9-1.4z" fill="${earned ? '#fff6d6' : '#f6f7f5'}"/></svg>`;
};
