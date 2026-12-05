// Home help: book a housemaid-style service (like Snabbit) and keep the flat in the loop.
// Snabbit has no public booking API, so HouseMatez doesn't place the booking. It (1) shares the request with the flat,
// (2) opens the Snabbit app with the details copied, then (3) tracks the booking: who's home to let them in (door duty),
// the price, and an automatic cost split that lands in Expenses. Reminders and activity alerts come for free.
const SNABBIT = { pkg: 'com.snabbit.customer', url: 'https://snabbit.com/house-help' };

// [id, name, emoji, usual minutes]
const HELP_SERVICES = [
  { id: 'dishes', name: 'Dishwashing', icon: '🍽️', mins: 30 },
  { id: 'sweep', name: 'Sweeping & mopping', icon: '🧹', mins: 45 },
  { id: 'bath', name: 'Bathroom cleaning', icon: '🚿', mins: 45 },
  { id: 'kitchen', name: 'Kitchen cleaning', icon: '🍳', mins: 60 },
  { id: 'laundry', name: 'Laundry & folding', icon: '👕', mins: 60 },
  { id: 'dust', name: 'Dusting & tidying', icon: '🪣', mins: 30 },
  { id: 'cook', name: 'Cooking help', icon: '🥘', mins: 60 },
  { id: 'full', name: 'Full home clean', icon: '🏠', mins: 180 },
  { id: 'other', name: 'Something else', icon: '✨', mins: 60 },
];
const helpSvc = id => HELP_SERVICES.find(s => s.id === id) || HELP_SERVICES[HELP_SERVICES.length - 1];
const helpBookings = () => Object.values(state.col.s);
const helpActive = () => helpBookings().filter(b => b.status === 'requested' || b.status === 'booked')
  .sort((a, b) => (b.asap ? 1 : 0) - (a.asap ? 1 : 0) || (a.date || '').localeCompare(b.date || '') || (a.time || '').localeCompare(b.time || ''));
const capFirst = s => s.charAt(0).toUpperCase() + s.slice(1);
const mins = m => m < 60 || m % 60 ? `${m} min` : `${m / 60} hr`;

function whenLabel(b) {
  if (b.asap && b.status === 'requested') return 'As soon as possible';
  const day = b.date ? capFirst(whenWord(b.date, dstr(new Date()))) : '';
  return day + (b.time ? ` · ${time12(b.time)}` : '');
}

function helpSummary(b) {                        // copied to the clipboard before opening Snabbit
  const lines = [`${b.title} (${mins(b.mins)})`, `When: ${whenLabel(b)}`];
  if (b.notes) lines.push(`Notes: ${b.notes}`);
  return lines.join('\n');
}

const CHIP = { requested: 'progress', booked: '', done: 'left', cancelled: 'cancelled' };

function bookingCard(b) {
  const door = b.door ? `🚪 ${esc(nameOf(b.door))} lets them in` : '🔑 Key left for them';
  const mine = canManage(b) || b.door === UID;
  const btn = (act, label, cls = 'ghost') => `<button class="${cls} sm" data-act="${act}" data-id="${b.id}">${label}</button>`;
  const actions = b.status === 'requested'
    ? btn('hs-open', 'Open Snabbit', 'primary') + btn('hs-booked', 'I\'ve booked it') + (mine ? btn('hs-cancel', 'Cancel') : '')
    : b.status === 'booked'
      ? (mine ? btn('hs-done', 'Mark done', 'primary') + btn('hs-cancel', 'Cancel') : '')
      : btn('hs-again', 'Book again') + (b.status === 'done' && !b.rating && mine ? btn('hs-rate', 'Rate') : '');
  const info = [
    `<span>${helpSvc(b.service).icon} ${mins(b.mins)}</span>`, `<span>${door}</span>`,
    b.provider ? `<span>👩 ${esc(b.provider)}${b.rating ? ` · ${'⭐'.repeat(b.rating)}` : ''}</span>` : '',
    b.price ? `<span>${money(b.price)} · split ${b.split.length} way${b.split.length === 1 ? '' : 's'}</span>` : '',
  ].filter(Boolean).join('');
  return `<div class="card booking"><div class="between"><h3>${esc(b.title)}</h3><span class="chip ${CHIP[b.status]}">${b.status}</span></div>
    <p class="muted">${esc(whenLabel(b))} · requested by ${esc(nameOf(b.by))}</p>
    <div class="facts">${info}</div>
    ${b.notes ? `<p class="note">${nl2br(b.notes)}</p>` : ''}${b.ratingNote ? `<p class="note">“${esc(b.ratingNote)}”</p>` : ''}
    ${actions ? `<div class="actions">${actions}</div>` : ''}</div>`;
}

Screens.help = () => {
  const active = helpActive(), past = helpBookings().filter(b => b.status === 'done' || b.status === 'cancelled').sort((a, b) => (b.ts || 0) - (a.ts || 0)).slice(0, 10);
  return sub('Home help', `<button class="primary sm" data-act="hs-new" data-id="">${icon('plus', 16)} Book</button>`) + `<div class="stack">
    <div class="card hero"><h3>Need a hand at home? ✨</h3>
      <p class="muted">Pick a service and tell the flat. Then finish the booking in Snabbit. HouseMatez tracks who's home to let them in and splits the cost.</p></div>
    <div class="grid svc">${HELP_SERVICES.map(s => `<button class="tile" data-act="hs-new" data-id="${s.id}"><span class="emo">${s.icon}</span><strong>${esc(s.name)}</strong><small>${mins(s.mins)}</small></button>`).join('')}</div>
    ${active.length ? `<h3 class="sec">Upcoming</h3>${active.map(bookingCard).join('')}` : ''}
    ${past.length ? `<h3 class="sec">History</h3>${past.map(bookingCard).join('')}` : ''}
    <p class="hint center">HouseMatez doesn't place the booking: Snabbit has no public booking API, so you finish and pay in the Snabbit app.</p></div>`;
};

/** Home-screen card for the next visit, or '' when nothing is coming up. */
function nextVisitCard() {
  const b = helpActive()[0]; if (!b) return '';
  return `<button class="banner visit" data-act="open" data-id="help"><span class="emo">${helpSvc(b.service).icon}</span>
    <span><strong>${esc(b.title)}</strong> · ${esc(whenLabel(b))}<br><small class="muted">${b.door ? `🚪 ${esc(nameOf(b.door))} lets them in` : '🔑 Key left'}${b.status === 'requested' ? ' · not booked yet' : ''}</small></span><b>View</b></button>`;
}

// ---- booking form ----
function bookingSheet(p = {}) {
  const today = dstr(new Date()), ms = activeMembers(), first = helpSvc(p.service || 'dishes');
  sheet('Book home help', [
    { name: 'service', type: 'select', label: 'Service', value: first.id, options: HELP_SERVICES.map(s => ({ v: s.id, l: `${s.icon} ${s.name}` })) },
    { name: 'asap', type: 'check', label: 'As soon as possible (about 10 minutes)', value: !!p.asap },
    { name: 'date', type: 'date', label: 'Date', value: p.date && p.date >= today ? p.date : today },
    { name: 'time', type: 'time', label: 'Preferred time (optional)', value: p.time || '' },
    { name: 'mins', type: 'select', label: 'How long', value: String(p.mins || first.mins), options: [30, 45, 60, 90, 120, 180].map(m => ({ v: String(m), l: mins(m) })) },
    { name: 'door', type: 'select', label: 'Who\'s home to let them in?', value: p.door ?? UID, options: [{ v: '', l: 'Nobody (key is left)' }, ...ms.map(m => ({ v: m.uid, l: m.name + (m.uid === UID ? ' (you)' : '') }))] },
    { name: 'split', type: 'checks', label: 'Split the cost between', value: p.split || ms.map(m => m.uid), options: ms.map(m => ({ v: m.uid, l: m.name })) },
    { name: 'notes', type: 'textarea', label: 'Notes for the helper (optional)', value: p.notes || '', placeholder: 'e.g. Please focus on the kitchen' },
  ], v => {
    if (!v.asap && !v.date) return 'Pick a date.';
    if (!v.asap && v.date < today) return 'That date has already passed.';
    if (!v.split.length) return 'Pick who shares the cost.';
    const id = rid();
    Sync.put('s', id, { id, service: v.service, title: helpSvc(v.service).name, asap: v.asap, date: v.asap ? today : v.date, time: v.asap ? '' : v.time,
      mins: +v.mins, door: v.door, split: v.split, notes: v.notes, status: 'requested', by: UID, ts: Date.now() });
    toast('Shared with the flat. Open Snabbit to book it.');
  }, 'Share with the flat');
}
Acts['hs-new'] = id => bookingSheet(id ? { service: id } : {});
Acts['hs-again'] = id => { const b = state.col.s[id]; if (b) bookingSheet({ service: b.service, mins: b.mins, door: b.door, split: b.split, notes: b.notes, time: b.time }); };

// ---- hand-off to Snabbit ----
Acts['hs-open'] = id => {
  const b = state.col.s[id]; if (!b) return;
  copyText(helpSummary(b));
  toast('Details copied. Paste them in Snabbit.');
  if (window.Android?.openApp) window.Android.openApp(SNABBIT.pkg, SNABBIT.url);
  else window.open(SNABBIT.url, '_blank', 'noopener');
};

// ---- after booking in Snabbit: confirm details, record price (this also creates the shared expense) ----
Acts['hs-booked'] = id => {
  const b = state.col.s[id]; if (!b) return;
  sheet('Booked in Snabbit', [
    { name: 'provider', label: 'Helper\'s name (optional)', placeholder: 'e.g. Reena' },
    { name: 'price', type: 'number', label: 'Price (₹, optional: adds a shared expense)' },
    { name: 'date', type: 'date', label: 'Confirmed date', value: b.date },
    { name: 'time', type: 'time', label: 'Confirmed time', value: b.time || '' },
  ], v => {
    if (!v.date) return 'Pick the date.';
    const next = { ...b, status: 'booked', asap: false, date: v.date, time: v.time, provider: v.provider, bookedBy: UID };
    if (v.price > 0) {                                               // you paid: the flat owes you your housemates' shares
      const eid = rid(), split = b.split.length ? b.split : [UID];
      Sync.put('e', eid, { id: eid, kind: 'expense', title: `Home help: ${b.title}`, amount: Math.round(v.price * 100) / 100, paidBy: UID, split, by: UID, ts: Date.now() });
      next.price = Math.round(v.price * 100) / 100; next.expenseId = eid;
    }
    Sync.put('s', id, next);
    toast(v.price > 0 ? `Booked. ${money(next.price)} split in Expenses.` : 'Booked. Door duty is set.');
  }, 'Confirm booking');
};

Acts['hs-done'] = id => {
  const b = state.col.s[id]; if (!b) return;
  Sync.put('s', id, { ...b, status: 'done', doneAt: Date.now() });
  refresh(); rateSheet(id);                                          // a quick rating makes the next booking easier
};
Acts['hs-rate'] = id => rateSheet(id);
function rateSheet(id) {
  const b = state.col.s[id]; if (!b) return;
  sheet('How did it go?', [
    { name: 'rating', type: 'select', label: 'Rating', value: '5', options: [['5', '⭐⭐⭐⭐⭐ Excellent'], ['4', '⭐⭐⭐⭐ Good'], ['3', '⭐⭐⭐ Okay'], ['2', '⭐⭐ Poor'], ['1', '⭐ Bad']].map(([v, l]) => ({ v, l })) },
    { name: 'provider', label: 'Helper\'s name', value: b.provider || '' },
    { name: 'note', type: 'textarea', label: 'Note for next time (optional)', placeholder: 'e.g. Great with the kitchen, arrives on time' },
  ], v => { Sync.put('s', id, { ...state.col.s[id], rating: +v.rating, provider: v.provider, ratingNote: v.note }); }, 'Save rating');
}

Acts['hs-cancel'] = async id => {
  const b = state.col.s[id]; if (!b) return;
  if (!(await ask({ emoji: '🧽', title: `Cancel ${b.title}?`, text: b.expenseId ? 'Its shared expense will be removed too.' : 'Remember to cancel it in Snabbit as well.', ok: 'Cancel booking', cancel: 'Keep it', danger: true }))) return;
  if (b.expenseId) Sync.put('e', b.expenseId, null);
  Sync.put('s', id, { ...b, status: 'cancelled', expenseId: '' });
  refresh();
};
