// Chore reminders: positive, motivating notifications scheduled on the phone (Android app).
// Tone rules: celebrate small wins, make the task feel tiny, mention the payoff, never shame or nag.
const _hash = typeof hashStr === 'function' ? hashStr : require('./logic.js').hashStr;

const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const atLocal = (ds, hm) => { const [y, m, d] = ds.split('-').map(Number), [h, mi] = hm.split(':').map(Number); return new Date(y, m - 1, d, h, mi).getTime(); };
const addDaysStr = (ds, n) => { const [y, m, d] = ds.split('-').map(Number); return ymd(new Date(y, m - 1, d + n)); };
const pick = (arr, seed) => arr[_hash(seed) % arr.length];   // same seed, same message: stable when rescheduled
const listJoin = a => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

const REM_MSG = {
  digest(name, titles, wins, others, seed) {
    const n = titles.length, shown = listJoin(titles.slice(0, 3)) + (n > 3 ? ` and ${n - 3} more` : '');
    const title = pick([`Good morning, ${name} ☀️`, `Rise and shine, ${name}!`, `Small wins await, ${name} ✨`, `Make today count, ${name} 💪`], seed + 't');
    let body = n === 1
      ? pick([`One quick win today: ${titles[0]}. A few minutes now buys you a calm, guilt-free evening. You've got this!`,
              `Today's mission: ${titles[0]}. Small effort, big payoff, and your roommates will love you for it 💚`,
              `Just one thing on your list: ${titles[0]}. Knock it out early and enjoy the rest of your day!`], seed + 'b')
      : pick([`${n} quick wins today: ${shown}. Start with the easiest one, because momentum is magic ✨`,
              `Your flat is counting on a hero today: ${shown}. Take them one at a time and feel the win 🏆`,
              `${n} small tasks, one great feeling when they're done: ${shown}. Ready, set, go! 🚀`], seed + 'b');
    body += n === 1 ? ' Finish it for a gold medal 🥇' : ` Finish all ${n} for a gold medal 🥇`;
    if (wins > 0) body += ` You've already finished ${wins} this week. Keep the streak alive 🔥`;
    if (others > 0) body += ` ${others} chore${others > 1 ? 's were' : ' was'} already done by your roommates today. Join in! ✅`;
    return { title, body };
  },
  soon: (name, chore, seed) => ({
    title: `${chore} in 1 hour ⏰`,
    body: pick([`Do it a little early and the whole evening is yours 🙌`, `Future you says thank you. Ten minutes and it's done! 💪`, `Heads up, ${name}! A quick sprint now and it's finished before it's due ✨`], seed),
  }),
  now: (name, chore, seed) => ({
    title: pick([`${chore}: it's go time 🎯`, `Your moment has arrived: ${chore} 🚀`, `${chore} is calling your name 📣`], seed + 't'),
    body: pick([`Ten focused minutes and it's off your plate. Your roommates will love you for it 💚`,
                `Do it now and enjoy that satisfying "done" feeling. You've got this, ${name}! 🙌`,
                `A tiny task with a big payoff: a happier home. Tap to mark it done when you finish ✅`], seed + 'b'),
  }),
  overdue1: (name, chore, seed) => ({
    title: pick([`${chore} is waiting for its hero 🦸`, `Still time to be a star: ${chore} ⭐`], seed + 't'),
    body: pick([`It's not too late! Do it now and the flat runs smoother for everyone. Tap to mark it done ✅`,
                `One small step and you're back on top, ${name}. Your roommates will notice 💚`], seed + 'b'),
  }),
  visit: (name, service, seed) => ({
    title: `🧽 ${service} arrives in 30 min`,
    body: pick([`You're on door duty 🚪 A quick tidy-up before they get here?`, `Heads up, ${name}! Clear the counters and unlock the door 🔑`, `Your helper is almost here. Your home's about to sparkle ✨`], seed),
  }),
  overdue2: (name, chore) => ({
    title: `Let's finish ${chore} together 🤝`,
    body: `It's been a few days. Do it now, or ask a roommate to swap with you. A fresh start feels great! 🌱`,
  }),
};

/**
 * Builds the notifications to schedule for this person: [{at (ms), title, body}], earliest first.
 * - Morning digest for each of the next 7 days that has chores for me (no due date, or due by that day).
 * - For chores with a due date: 1 hour before (optional), at the due time (default 6 pm), 1 and 3 days after.
 */
function buildReminders({ chores, uid, name, now, digest = '09:00', before = true, weekWins = 0, othersDone = 0, visits = [], max = 40 }) {
  const mine = chores.filter(c => !c.done && c.assignee === uid);
  const out = [], first = name || 'there';
  const add = (at, m) => { if (at > now + 1000) out.push({ at, ...m }); };
  const today = new Date(now);

  for (let d = 0; d < 7; d++) {
    const ds = addDaysStr(ymd(today), d), at = atLocal(ds, digest);
    const due = mine.filter(c => !c.due || c.due <= ds);
    if (!due.length) continue;
    add(at, REM_MSG.digest(first, due.map(c => c.title), d === 0 ? weekWins : 0, d === 0 ? othersDone : 0, 'd' + ds + uid));
  }
  for (const c of mine) {
    if (!c.due) continue;
    const dueAt = atLocal(c.due, c.time || '18:00');
    if (before) add(dueAt - 3600000, REM_MSG.soon(first, c.title, c.id + 's' + c.due));
    add(dueAt, REM_MSG.now(first, c.title, c.id + 'n' + c.due));
    // two hours after the morning digest so the two notifications don't arrive together
    add(atLocal(addDaysStr(c.due, 1), digest) + 2 * 3600000, REM_MSG.overdue1(first, c.title, c.id + 'o' + c.due));
    add(atLocal(addDaysStr(c.due, 3), digest) + 2 * 3600000, REM_MSG.overdue2(first, c.title));
  }
  for (const v of visits) add(v.at - 30 * 60000, REM_MSG.visit(first, v.service, v.id));   // door duty: 30 min before the helper arrives
  return out.sort((a, b) => a.at - b.at).slice(0, max);
}

// ---- glue between the page and the Android app ----
const Rem = {
  KEY: 'housematez-rem',
  last: '',
  cfg() {
    const d = { on: true, digest: '09:00', before: true };
    try { return { ...d, ...JSON.parse(localStorage.getItem(this.KEY) || '{}') }; } catch { return d; }
  },
  set(c) { try { localStorage.setItem(this.KEY, JSON.stringify(c)); } catch { /* private mode */ } this.last = ''; this.sync(); },
  firstName: () => (typeof state !== 'undefined' ? state.me : '').split(' ')[0] || 'there',
  stats() {
    const week = Date.now() - 7 * 864e5, t0 = new Date(); t0.setHours(0, 0, 0, 0);
    let weekWins = 0, othersDone = 0;
    for (const c of Object.values(state.col.t)) {
      const by = c.lastDoneBy || c.doneBy, at = c.lastDoneAt || c.doneAt;
      if (!by || !at) continue;
      if (by === UID && at >= week) weekWins++;
      if (by !== UID && at >= t0.getTime()) othersDone++;
    }
    return { weekWins, othersDone };
  },
  /** Send the current schedule to Android (only when it changed). Called after every render. */
  sync() {
    const A = window.Android; if (!A?.setReminders) return;
    const c = this.cfg(), active = c.on && !gate() && myMember();
    const list = active ? buildReminders({ chores: Object.values(state.col.t), uid: UID, name: this.firstName(), now: Date.now(), digest: c.digest, before: c.before, visits: this.visits(), ...this.stats() }) : [];
    const json = JSON.stringify(list);
    if (json === this.last) return;
    this.last = json;
    if (list.length && A.askNotifications && !localStorage.getItem('housematez-rem-asked')) { // ask once, when there is something to remind about
      try { localStorage.setItem('housematez-rem-asked', '1'); } catch { /* private mode */ }
      A.askNotifications();
    }
    A.setReminders(json);
  },
  test() {
    const A = window.Android;
    if (!A?.testNotification) return toast('Notifications work in the Android app.');
    A.askNotifications();
    const m = REM_MSG.now(this.firstName(), 'Take out the trash', rid());
    A.testNotification(m.title, m.body);
    toast('Test sent. If nothing appears, allow notifications and tap again.');
  },
  /** Home-help visits where I'm on door duty, with a known start time. */
  visits() {
    return Object.values(state.col.s).filter(b => (b.status === 'booked' || b.status === 'requested') && b.door === UID && visitAt(b))
      .map(b => ({ id: b.id, at: visitAt(b), service: b.title || 'Home help' }));
  },
  blocked() { const A = window.Android; return !!(A?.notificationsAllowed && !A.notificationsAllowed()); },
};

if (typeof module !== 'undefined') module.exports = { buildReminders, REM_MSG, addDaysStr, atLocal, ymd };
