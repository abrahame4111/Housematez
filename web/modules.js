// Community services for the flat: notices, chores, expenses, guests, issues.
// Anyone can add; the author or an admin can edit/delete (checked in the app via canManage()).

const memberOptions = withAnyone => [
  ...(withAnyone ? [{ v: '', l: 'Anyone' }] : []),
  ...activeMembers().map(m => ({ v: m.uid, l: m.name + (m.uid === UID ? ' (you)' : '') })),
];
const byLine = x => `<div class="meta">${avatar(x.by)}<small class="muted">${esc(nameOf(x.by))} · ${when(x.ts)}</small><span class="grow"></span>`;

// ---------- notice board ----------
Screens.notices = () => {
  const list = sorted('n', (a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.ts - a.ts);
  return sub('Notice board', `<button class="primary sm" data-act="n-new">${icon('plus', 16)} Post</button>`) +
    `<div class="stack">${list.length ? list.map(n => `<div class="card${n.pinned ? ' pinned' : ''}">
      <h3>${n.pinned ? icon('pin', 16) + ' ' : ''}${esc(n.title)}</h3>
      ${n.body ? `<p>${nl2br(n.body)}</p>` : ''}
      ${byLine(n)}${isAdmin() ? `<button class="icon-btn" data-act="n-pin" data-id="${n.id}" aria-label="${n.pinned ? 'Unpin' : 'Pin'}">${icon('pin', 18)}</button>` : ''}
      ${canManage(n) ? `<button class="icon-btn" data-act="n-del" data-id="${n.id}" aria-label="Delete">${icon('trash', 18)}</button>` : ''}</div></div>`).join('')
      : empty('No notices yet', 'Post house updates, reminders or rules for everyone.')}</div>`;
};
Acts['n-new'] = () => sheet('Post a notice', [
  { name: 'title', label: 'Title', placeholder: 'e.g. Water supply off 2–4 pm' },
  { name: 'body', type: 'textarea', label: 'Details (optional)' },
  ...(isAdmin() ? [{ name: 'pinned', type: 'check', label: 'Pin to the top' }] : []),
], v => {
  if (!v.title) return 'Add a title.';
  const id = rid(); Sync.put('n', id, { id, title: v.title, body: v.body, by: UID, ts: Date.now(), pinned: !!v.pinned });
}, 'Post');
Acts['n-pin'] = id => { const n = state.col.n[id]; if (n) { Sync.put('n', id, { ...n, pinned: !n.pinned }); refresh(); } };
Acts['n-del'] = async id => { if (await ask({ title: 'Delete this notice?', text: "This can't be undone.", ok: 'Delete', danger: true })) { Sync.put('n', id, null); refresh(); } };

// ---------- chores roster ----------
// Chores are a shared roster: the author, an admin, or whoever the chore is assigned to may delete it
// (older chores with no author can be removed by anyone, so nothing gets stuck).
// A repeating or rotating chore never becomes "done": it comes back. So its state is worked out from lastDoneAt/due:
//  - choreDoneToday: finished today -> shown green until midnight
//  - choreWaiting: finished, and not due again yet -> hidden until its next repeat date
const choreDoneToday = c => !c.done && !!c.lastDoneAt && dstr(new Date(c.lastDoneAt)) === dstr(new Date());
const choreWaiting = c => !c.done && !!c.lastDoneAt && (+c.every || 0) > 0 && !choreDoneToday(c) && !!c.due && c.due > dstr(new Date());
const canDeleteChore = c => canManage(c) || !c.by || c.assignee === UID;
// A chore can have a due date/time (drives phone reminders), repeat daily or weekly, and rotate between roommates.
const dueLabel = c => {
  if (!c.due) return '';
  const today = dstr(new Date()), day = when(new Date(c.due + 'T00:00').getTime());
  const t = c.time ? ' ' + new Date(`${c.due}T${c.time}`).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : '';
  return c.due < today ? `Overdue since ${day}` : c.due === today ? `Due today${t}` : `Due ${day}${t}`;
};
const repeatLabel = c => (+c.every === 1 ? 'daily' : +c.every === 7 ? 'weekly' : '');
const CHEERS = ['Nice one! 🎉', 'Done and dusted ✨', 'Your flat thanks you 💚', 'Another win 🔥', 'Look at you go! 🙌'];

Screens.chores = () => {
  const all = Object.values(state.col.t), today = dstr(new Date());
  const open = all.filter(c => !c.done && !choreDoneToday(c) && !choreWaiting(c)).sort((a, b) => (a.assignee === UID ? 0 : 1) - (b.assignee === UID ? 0 : 1) || (a.due || '9').localeCompare(b.due || '9') || a.created - b.created);
  const done = all.filter(c => c.done).sort((a, b) => b.doneAt - a.doneAt).slice(0, 8);
  const doneNow = all.filter(choreDoneToday).sort((a, b) => b.lastDoneAt - a.lastDoneAt);   // repeating chores finished today
  const row = c => `<div class="swipe" data-id="${c.id}"><div class="swipe-bg" aria-hidden="true"><span class="pop">✓</span><span class="lbl">Complete</span></div>
    <div class="swipe-fg row"><button class="check" data-act="t-complete" data-id="${c.id}" aria-label="Mark done"></button>
    <div class="grow"><strong>${esc(c.title)}</strong><small class="muted">${c.assignee ? esc(nameOf(c.assignee)) + '’s turn' : 'Anyone’s turn'}</small></div>
    ${c.assignee ? avatar(c.assignee) : ''}${canDeleteChore(c) ? `<button class="icon-btn" data-act="t-del" data-id="${c.id}" aria-label="Delete">${icon('trash', 18)}</button>` : ''}</div></div>`;
  return sub('Chores', `<button class="primary sm" data-act="t-new">${icon('plus', 16)} Add</button>`) + `<div class="stack">
    ${open.length ? `<div class="card swipes">${open.map(row).join('')}</div><p class="hint center">Swipe a chore right to complete it →</p>` : empty('No chores yet', 'Add chores like "Take out trash". Give them a due time and your phone will cheer you on.')}
    ${doneNow.length ? `<div class="card"><h3>Done today</h3>${doneNow.map(c => `<div class="row done"><span class="check on" aria-hidden="true">✓</span>
      <div class="grow"><s>${esc(c.title)}</s><small class="muted">${esc(nameOf(c.lastDoneBy))} · ${when(c.lastDoneAt)}${repeatLabel(c) ? ' · back ' + (+c.every === 1 ? 'tomorrow' : esc(dueLabel(c).replace(/^Due /, ''))) : ''}</small></div><span class="chip ok">✓ Completed</span>${canDeleteChore(c) ? `<button class="icon-btn" data-act="t-del" data-id="${c.id}" aria-label="Delete">${icon('trash', 18)}</button>` : ''}</div>`).join('')}</div>` : ''}
    ${done.length ? `<div class="card"><h3>Done recently</h3>${done.map(c => `<div class="row done"><button class="check on" data-act="t-undo" data-id="${c.id}" aria-label="Undo">✓</button>
      <div class="grow"><s>${esc(c.title)}</s><small class="muted">${esc(nameOf(c.doneBy))} · ${when(c.doneAt)}</small></div><span class="chip ok">✓ Completed</span>${canDeleteChore(c) ? `<button class="icon-btn" data-act="t-del" data-id="${c.id}" aria-label="Delete">${icon('trash', 18)}</button>` : ''}</div>`).join('')}</div>` : ''}</div>`;
};
Acts['t-new'] = () => sheet('Add a chore', [
  { name: 'title', label: 'Chore', placeholder: 'e.g. Take out the trash' },
  { name: 'assignee', type: 'select', label: 'Whose turn', value: UID, options: memberOptions(true) },
  { name: 'due', type: 'date', label: 'Due date (optional, enables reminders)' },
  { name: 'time', type: 'time', label: 'Due time (default 6 pm)' },
  { name: 'every', type: 'select', label: 'Repeats', value: '0', options: [{ v: '0', l: 'Doesn\'t repeat' }, { v: '1', l: 'Every day' }, { v: '7', l: 'Every week' }] },
  { name: 'rotate', type: 'check', label: 'Rotate to the next roommate each time it\'s done' },
], v => {
  if (!v.title) return 'Name the chore.';
  const every = +v.every || 0, due = v.due || (every ? dstr(new Date()) : '');   // a repeating chore needs a start date
  const id = rid();
  Sync.put('t', id, { id, title: v.title, assignee: v.assignee, rotate: !!v.rotate, every, due, time: due ? v.time : '', done: false, by: UID, created: Date.now() });
}, 'Add chore');
Acts['t-done'] = id => {
  const c = state.col.t[id]; if (!c) return;
  const every = +c.every || 0, today = dstr(new Date());
  const cheer = CHEERS[Math.floor(Math.random() * CHEERS.length)];
  if (every || c.rotate) {                       // it comes back: move the due date and/or pass it on
    const next = { ...c, lastDoneBy: UID, lastDoneAt: Date.now() };
    if (every) next.due = addDaysStr(c.due && c.due > today ? c.due : today, every);
    if (c.rotate) next.assignee = nextAssignee(activeMembers().map(m => m.uid), c.assignee);
    Sync.put('t', id, next);
    toast(c.rotate ? `${cheer} ${nameOf(next.assignee)} is up next.` : cheer);
  } else { Sync.put('t', id, { ...c, done: true, doneBy: UID, doneAt: Date.now() }); toast(cheer); }
  const medal = checkMedal();                    // that may have been the last chore of the day
  refresh();
  if (medal) setTimeout(showMedal, 500);
};
Acts['t-undo'] = id => { const c = state.col.t[id]; if (c) { Sync.put('t', id, { ...c, done: false }); revokeMedalIfNeeded(); refresh(); } };
Acts['t-del'] = async id => { if (await ask({ title: 'Delete this chore?', text: "It disappears for everyone.", ok: 'Delete', danger: true })) { Sync.put('t', id, null); refresh(); } };

// ---------- shared expenses ----------
Screens.expenses = () => {
  const list = Object.values(state.col.e).sort((a, b) => b.ts - a.ts);
  const net = balances(list), mine = (net[UID] || 0) / 100, debts = simplifyDebts(net);
  const summary = mine === 0 ? 'You\'re all settled up' : mine > 0 ? `You are owed ${money(mine)}` : `You owe ${money(-mine)}`;
  return sub('Expenses', `<button class="primary sm" data-act="e-new">${icon('plus', 16)} Add</button>`) + `<div class="stack">
    <div class="card hero ${mine < 0 ? 'neg' : mine > 0 ? 'pos' : ''}"><small class="muted">Your balance</small><h2>${summary}</h2></div>
    ${groceryCard()}
    ${debts.length ? `<div class="card"><h3>Who owes whom</h3>${debts.map(d => `<div class="row">${avatar(d.from)}<div class="grow"><strong>${esc(nameOf(d.from))}</strong> owes <strong>${esc(nameOf(d.to))}</strong></div>
      <b>${money(d.amount)}</b>${d.from === UID ? `<button class="primary sm" data-act="e-settle" data-id="${d.to}" data-amt="${d.amount}">Settle</button>` : ''}</div>`).join('')}</div>` : ''}
    ${list.length ? `<div class="card"><h3>History</h3>${list.map(e => e.kind === 'settle'
      ? `<div class="row"><div class="grow"><strong>${esc(nameOf(e.from))} paid ${esc(nameOf(e.to))}</strong><small class="muted">Settled up · ${when(e.ts)}</small></div><b>${money(e.amount)}</b></div>`
      : `<div class="row"><div class="grow"><strong>${esc(e.title)}</strong><small class="muted">${esc(nameOf(e.paidBy))} paid · split ${e.split.length} way${e.split.length === 1 ? '' : 's'} · ${when(e.ts)}</small></div><b>${money(e.amount)}</b>
        ${canManage(e) ? `<button class="icon-btn" data-act="e-del" data-id="${e.id}" aria-label="Delete">${icon('trash', 18)}</button>` : ''}</div>`).join('')}</div>`
      : empty('No expenses yet', 'Add shared costs like groceries, Wi-Fi or rent. HouseMatez works out who owes whom.')}</div>`;
};
Acts['e-new'] = () => {
  const opts = memberOptions(false);
  sheet('Add expense', [
    { name: 'title', label: 'What was it for?', placeholder: 'e.g. Groceries, Wi-Fi' },
    { name: 'amount', type: 'number', label: 'Amount (₹)' },
    { name: 'paidBy', type: 'select', label: 'Paid by', value: UID, options: opts },
    { name: 'split', type: 'checks', label: 'Split equally between', value: opts.map(o => o.v), options: opts },
  ], v => {
    if (!v.title) return 'Add a description.';
    if (!(v.amount > 0)) return 'Enter an amount.';
    if (!v.split.length) return 'Pick who shares it.';
    const id = rid();
    Sync.put('e', id, { id, kind: 'expense', title: v.title, amount: Math.round(v.amount * 100) / 100, paidBy: v.paidBy, split: v.split, by: UID, ts: Date.now() });
  }, 'Add expense');
};
Acts['e-settle'] = async (to, el) => {
  const amount = parseFloat(el.dataset.amt);
  if (!(await ask({ emoji: '💸', title: 'Record a payment?', text: `${money(amount)} from you to ${nameOf(to)}. Only do this once you have actually paid.`, ok: 'Yes, I paid', cancel: 'Not yet' }))) return;
  const id = rid(); Sync.put('e', id, { id, kind: 'settle', title: 'Settled up', from: UID, to, amount, by: UID, ts: Date.now() });
  refresh(); toast('Recorded');
};
Acts['e-del'] = async id => { if (await ask({ title: 'Delete this expense?', text: "Everyone's balances will update.", ok: 'Delete', danger: true })) { Sync.put('e', id, null); refresh(); } };

// ---------- guests (pre-approval log) ----------
const GUEST_NEXT = { expected: [['arrived', 'Arrived'], ['cancelled', 'Cancel']], arrived: [['left', 'Left']] };
Screens.guests = () => {
  const today = dstr(new Date()), all = Object.values(state.col.g);
  const live = all.filter(g => g.date >= today && g.status !== 'cancelled' && g.status !== 'left').sort((a, b) => a.date.localeCompare(b.date));
  const past = all.filter(g => !live.includes(g)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 10);
  const row = g => `<div class="row"><div class="grow"><strong>${esc(g.name)}</strong><small class="muted">${g.date === today ? 'Today' : when(new Date(g.date + 'T00:00').getTime())} · host ${esc(nameOf(g.by))}${g.note ? ' · ' + esc(g.note) : ''}</small></div>
    <span class="chip ${g.status}">${g.status}</span>
    ${canManage(g) ? (GUEST_NEXT[g.status] || []).map(([s, l]) => `<button class="ghost sm" data-act="gu-set" data-id="${g.id}" data-s="${s}">${l}</button>`).join('') : ''}</div>`;
  return sub('Guests', `<button class="primary sm" data-act="gu-new">${icon('plus', 16)} Add</button>`) + `<div class="stack">
    ${live.length ? `<div class="card"><h3>Expected</h3>${live.map(row).join('')}</div>` : empty('No guests expected', 'Tell your roommates before someone visits or stays over.')}
    ${past.length ? `<div class="card"><h3>Earlier</h3>${past.map(row).join('')}</div>` : ''}</div>`;
};
Acts['gu-new'] = () => sheet('Add a guest', [
  { name: 'name', label: 'Guest name', placeholder: 'e.g. Riya (cousin)' },
  { name: 'date', type: 'date', label: 'Date', value: dstr(new Date()) },
  { name: 'note', label: 'Note (optional)', placeholder: 'Staying overnight, arriving 8 pm' },
], v => {
  if (!v.name) return 'Enter the guest\'s name.';
  if (!v.date) return 'Pick a date.';
  const id = rid(); Sync.put('g', id, { id, name: v.name, date: v.date, note: v.note, status: 'expected', by: UID, ts: Date.now() });
}, 'Add guest');
Acts['gu-set'] = (id, el) => { const g = state.col.g[id]; if (g) { Sync.put('g', id, { ...g, status: el.dataset.s }); refresh(); } };

// ---------- issues (maintenance and complaints) ----------
const ISSUE_NEXT = { open: [['progress', 'In progress'], ['resolved', 'Resolve']], progress: [['resolved', 'Resolve']], resolved: [['open', 'Reopen']] };
Screens.issues = () => {
  const order = { open: 0, progress: 1, resolved: 2 };
  const list = sorted('i', (a, b) => order[a.status] - order[b.status] || b.ts - a.ts);
  return sub('Issues', `<button class="primary sm" data-act="i-new">${icon('plus', 16)} Raise</button>`) + `<div class="stack">
    ${list.length ? list.map(i => `<div class="card"><div class="between"><h3>${esc(i.title)}</h3><span class="chip ${i.status}">${i.status === 'progress' ? 'in progress' : i.status}</span></div>
      ${i.desc ? `<p>${nl2br(i.desc)}</p>` : ''}${byLine(i)}</div>
      ${canManage(i) ? `<div class="actions">${ISSUE_NEXT[i.status].map(([s, l]) => `<button class="ghost sm" data-act="i-set" data-id="${i.id}" data-s="${s}">${l}</button>`).join('')}</div>` : ''}</div>`).join('')
      : empty('No issues', 'Raise a leaking tap, a broken light or a noise complaint so it gets fixed.')}</div>`;
};
Acts['i-new'] = () => sheet('Raise an issue', [
  { name: 'title', label: 'What\'s wrong?', placeholder: 'e.g. Kitchen tap is leaking' },
  { name: 'desc', type: 'textarea', label: 'Details (optional)' },
], v => {
  if (!v.title) return 'Describe the issue.';
  const id = rid(); Sync.put('i', id, { id, title: v.title, desc: v.desc, status: 'open', by: UID, ts: Date.now() });
}, 'Raise issue');
Acts['i-set'] = (id, el) => { const i = state.col.i[id]; if (i) { Sync.put('i', id, { ...i, status: el.dataset.s }); refresh(); } };

// ---------- swipe to complete a chore, with a small celebration ----------
// Drag a chore right: a green "Complete" panel is uncovered behind it while its text fades to grey.
// Past ~55% of the width it's ready; letting go completes it with confetti. Tapping the circle does the same.
const CHEER_WORDS = ['Nailed it!', 'Yay!', 'Done!', 'Nice one!', 'You rock!', 'Boom!'];
const reduceMotion = () => window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

function celebrate(rect, palette, count = 24) {
  try { navigator.vibrate?.([18, 40, 18]); } catch { /* no haptics here */ }
  if (reduceMotion()) return;
  const colors = palette || ['#58cc02', '#ffc800', '#1cb0f6', '#ff86d0', '#ff9600', '#ce82ff'];
  const cx = rect.left + 40, cy = rect.top + rect.height / 2;
  for (let i = 0; i < count; i++) {                    // confetti burst
    const p = document.createElement('i');
    p.className = 'confetti';
    p.style.cssText = `left:${cx}px;top:${cy}px;background:${colors[i % colors.length]};width:${6 + Math.random() * 6}px;height:${6 + Math.random() * 8}px;border-radius:${Math.random() > .5 ? '50%' : '2px'}`;
    document.body.append(p);
    const a = -Math.PI / 2 + (Math.random() - .5) * Math.PI * 1.15, d = 70 + Math.random() * 120, dx = Math.cos(a) * d, dy = Math.sin(a) * d;
    p.animate([
      { transform: 'translate(0,0) scale(.4) rotate(0deg)', opacity: 1 },
      { transform: `translate(${dx}px,${dy}px) scale(1) rotate(${Math.random() * 300}deg)`, opacity: 1, offset: .45 },
      { transform: `translate(${dx * 1.2}px,${dy + 150}px) scale(.8) rotate(${Math.random() * 720}deg)`, opacity: 0 },
    ], { duration: 900 + Math.random() * 350, easing: 'cubic-bezier(.2,.7,.4,1)' }).onfinish = () => p.remove();
  }
  ['⭐', '✨', '🎉'].forEach((e, i) => {                 // sparkles floating up
    const s = document.createElement('span');
    s.className = 'floaty'; s.textContent = e;
    s.style.cssText = `left:${cx + (i - 1) * 34}px;top:${cy}px`;
    document.body.append(s);
    s.animate([{ transform: 'translateY(0) scale(.4)', opacity: 0 }, { transform: 'translateY(-34px) scale(1.2)', opacity: 1, offset: .3 }, { transform: 'translateY(-90px) scale(1)', opacity: 0 }],
      { duration: 1100, delay: i * 90, easing: 'ease-out', fill: 'both' }).onfinish = () => s.remove();
  });
}

function completeChore(id, sw) {
  if (sw?.classList.contains('done-anim')) return;     // already celebrating
  if (sw) {
    sw.classList.add('done-anim');
    sw.querySelector('.lbl').textContent = CHEER_WORDS[Math.floor(Math.random() * CHEER_WORDS.length)];
    celebrate(sw.getBoundingClientRect());
  }
  setTimeout(() => Acts['t-done'](id), sw && !reduceMotion() ? 600 : 0);   // let the animation play, then update the roster
}
Acts['t-complete'] = (id, el) => completeChore(id, el.closest('.swipe'));

(function initSwipe() {
  const root = $('#view-dyn'); let s = null;
  root.addEventListener('pointerdown', e => {
    const fg = e.target.closest('.swipe-fg');
    if (!fg || e.target.closest('button') || fg.parentElement.classList.contains('done-anim')) return;
    s = { sw: fg.parentElement, fg, x0: e.clientX, y0: e.clientY, id: e.pointerId, drag: false, w: fg.parentElement.offsetWidth };
  });
  root.addEventListener('pointermove', e => {
    if (!s || e.pointerId !== s.id) return;
    const dx = e.clientX - s.x0, dy = e.clientY - s.y0;
    if (!s.drag) {
      if (Math.abs(dy) > 10 && Math.abs(dy) > Math.abs(dx)) { s = null; return; }   // it's a scroll, not a swipe
      if (dx < 8 || Math.abs(dx) < Math.abs(dy)) return;
      s.drag = true; s.fg.classList.add('dragging');
      try { s.fg.setPointerCapture(e.pointerId); } catch { /* fine without capture */ }
    }
    const x = Math.max(0, Math.min(dx, s.w)), p = Math.min(1, x / (s.w * .55));
    s.fg.style.transform = `translateX(${x}px)`;
    s.sw.style.setProperty('--p', p.toFixed(3));
    const ready = p >= 1;
    if (ready && !s.sw.classList.contains('ready')) { try { navigator.vibrate?.(12); } catch { /* no haptics */ } }
    s.sw.classList.toggle('ready', ready);
  });
  const end = e => {
    if (!s || e.pointerId !== s.id) return;
    const { sw, fg } = s; s = null;
    fg.classList.remove('dragging');
    if (e.type === 'pointerup' && sw.classList.contains('ready')) { fg.style.transform = ''; completeChore(sw.dataset.id, sw); }
    else { fg.style.transform = ''; sw.style.setProperty('--p', 0); sw.classList.remove('ready'); }   // snap back
  };
  root.addEventListener('pointerup', end);
  root.addEventListener('pointercancel', end);
})();

// ---------- daily goal and gold medals ----------
// Your tasks today = chores assigned to you that are open and due today or earlier (or have no due date),
// plus the ones you've already finished today. Finish every one (at least one) and you earn a gold medal.
const medalId = (uid, day) => `${uid}_${day.replace(/-/g, '')}`;
const medalDates = uid => Object.values(state.col.k).filter(k => k.uid === uid).map(k => k.date);
function dayProgress() {
  const today = dstr(new Date()), t0 = new Date(); t0.setHours(0, 0, 0, 0);
  const chores = Object.values(state.col.t);
  const left = chores.filter(c => !c.done && !choreDoneToday(c) && !choreWaiting(c) && c.assignee === UID && (!c.due || c.due <= today)).length;
  const doneToday = chores.filter(c => { const by = c.lastDoneBy || c.doneBy, at = c.lastDoneAt || c.doneAt; return by === UID && at >= t0.getTime(); }).length;
  return { left, doneToday, total: left + doneToday };
}
function checkMedal() {                                 // returns true when today's medal was just earned
  const today = dstr(new Date()), id = medalId(UID, today), p = dayProgress();
  if (state.col.k[id] || p.left > 0 || p.doneToday < 1) return false;
  Sync.put('k', id, { id, uid: UID, date: today, ts: Date.now() });
  return true;
}
function revokeMedalIfNeeded() {                        // un-doing a chore takes today's medal back
  const id = medalId(UID, dstr(new Date()));
  if (state.col.k[id] && dayProgress().left > 0) Sync.put('k', id, null);
}
function showMedal() {
  const el = $('#medal'), streak = medalStreak(medalDates(UID), dstr(new Date()));
  el.innerHTML = `<div class="medal-card"><div class="medal-hero"><span class="rays"></span>${medalSvg(120)}</div>
    <h2>Gold medal! 🥇</h2><p>You finished every chore today. ${streak > 1 ? `That's ${streak} gold days in a row 🔥` : 'Your flat is lucky to have you.'}</p>
    <button class="primary block">Awesome</button></div>`;
  el.hidden = false;
  celebrate({ left: innerWidth / 2 - 40, top: innerHeight * .36, height: 0 }, ['#ffd84d', '#f5a500', '#fff6d6', '#58cc02', '#1f8a5b'], 44);
  try { navigator.vibrate?.([30, 60, 30, 60, 90]); } catch { /* no haptics */ }
  el.onclick = closeMedal;
}
function closeMedal() { const el = $('#medal'); el.hidden = true; el.innerHTML = ''; }
