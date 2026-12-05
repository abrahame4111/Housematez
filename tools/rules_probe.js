// Checks the published security rules against the real Firebase project, as real signed-in users.
//   node tools/rules_probe.js
// It creates three throwaway accounts (...@example.invalid, which can't receive mail) and one throwaway home, tries
// things that MUST work and things that MUST be refused, prints a pass/fail table, then deletes the accounts.
// The few documents it writes under households/probe... can't be deleted by clients (the rules forbid it on purpose):
// remove them in the Firebase console afterwards. Needs Node 18+ and web/config.js with your project settings.
const fs = require('fs');
const path = require('path');

const cfgText = fs.readFileSync(path.join(__dirname, '..', 'web', 'config.js'), 'utf8');
const projectId = /projectId:\s*'([^']+)'/.exec(cfgText)?.[1];
const apiKey = /apiKey:\s*'([^']+)'/.exec(cfgText)?.[1];
if (!projectId || !apiKey) { console.error('web/config.js needs projectId and apiKey.'); process.exit(1); }

const ID = 'https://identitytoolkit.googleapis.com/v1/accounts';
const FS = `https://firestore.googleapis.com/v1/projects/${projectId}/databases/(default)/documents`;
const rnd = () => Math.random().toString(36).slice(2, 8);
const HOME = 'probe' + rnd() + rnd();
const fsVal = v => typeof v === 'boolean' ? { booleanValue: v } : typeof v === 'number' ? { integerValue: String(v) } : { stringValue: v };
const typed = o => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, fsVal(v)]));

async function signUp(label) {
  const r = await fetch(`${ID}:signUp?key=${apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `housematez-probe-${label}-${rnd()}@example.invalid`, password: 'probe-' + rnd() + rnd(), returnSecureToken: true }) });
  const j = await r.json();
  if (!r.ok) throw new Error(`signUp failed: ${j.error?.message} (is Email/Password sign-in enabled?)`);
  return { uid: j.localId, token: j.idToken };
}
async function call(user, method, p, body, mask) {
  const q = mask ? '?' + mask.map(k => `updateMask.fieldPaths=${k}`).join('&') : '';
  const r = await fetch(`${FS}/${p}${q}`, { method, headers: { 'Content-Type': 'application/json', ...(user ? { Authorization: 'Bearer ' + user.token } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return r.status;
}
const put = (u, p, obj) => call(u, 'PATCH', p, { fields: typed(obj) }, Object.keys(obj));
const member = (uid, role, status, name = 'Probe') => ({ uid, name, role, status, joined: Date.now() });
const meta = (createdBy, extra = {}) => ({ name: 'Probe home', requireApproval: true, rules: '', createdBy, created: Date.now(), budget: 0, ...extra });

const rows = [];
const expect = (label, got, want) => {
  const ok = want === 'ok' ? got >= 200 && got < 300 : got === 403 || got === 401 || got === 400 && want === 'deny400';
  rows.push([ok ? 'PASS' : 'FAIL', label, `${got}`, want === 'ok' ? 'allowed' : 'refused']);
};

(async () => {
  const [A, B, C] = await Promise.all([signUp('admin'), signUp('joiner'), signUp('outsider')]);
  const H = `households/${HOME}`;
  try {
    // --- the creator builds a home ---
    expect('creator makes the home info', await put(A, `${H}/meta/home`, meta(A.uid)), 'ok');
    expect('creator adds themselves as admin', await put(A, `${H}/members/${A.uid}`, member(A.uid, 'admin', 'active', 'Ann')), 'ok');
    expect('admin writes a record', await put(A, H, { n_1: JSON.stringify({ title: 'hello' }) }), 'ok');
    expect('admin reads the records', await call(A, 'GET', H), 'ok');
    expect('admin lists the members', await call(A, 'GET', `${H}/members`), 'ok');

    // --- strangers ---
    expect('NOT signed in: read records', await call(null, 'GET', H), 'deny');
    expect('NOT signed in: write a record', await put(null, H, { n_2: 'x' }), 'deny');
    expect('stranger (signed in) reads records', await call(C, 'GET', H), 'deny');
    expect('stranger writes a record', await put(C, H, { n_2: 'x' }), 'deny');
    expect('stranger lists members', await call(C, 'GET', `${H}/members`), 'deny');
    expect('stranger reads the home info (needed to join with a code)', await call(C, 'GET', `${H}/meta/home`), 'ok');
    expect('stranger makes themselves admin', await put(C, `${H}/members/${C.uid}`, member(C.uid, 'admin', 'active')), 'deny');
    expect('stranger joins as already active', await put(C, `${H}/members/${C.uid}`, member(C.uid, 'member', 'active')), 'deny');
    expect('stranger adds someone else as a member', await put(C, `${H}/members/${B.uid}`, member(B.uid, 'member', 'pending')), 'deny');
    expect('stranger overwrites the home info', await put(C, `${H}/meta/home`, meta(C.uid)), 'deny');
    expect("stranger reads someone else's profile", await call(C, 'GET', `users/${A.uid}`), 'deny');

    // --- joining ---
    expect('joiner asks to join (pending)', await put(B, `${H}/members/${B.uid}`, member(B.uid, 'member', 'pending', 'Ben')), 'ok');
    expect('pending joiner reads their own member record', await call(B, 'GET', `${H}/members/${B.uid}`), 'ok');
    expect('pending joiner reads records', await call(B, 'GET', H), 'deny');
    expect('pending joiner writes a record', await put(B, H, { n_2: 'x' }), 'deny');
    expect('pending joiner lists members', await call(B, 'GET', `${H}/members`), 'deny');
    expect('pending joiner approves themselves', await put(B, `${H}/members/${B.uid}`, member(B.uid, 'member', 'active', 'Ben')), 'deny');
    expect('pending joiner makes themselves admin', await put(B, `${H}/members/${B.uid}`, member(B.uid, 'admin', 'pending', 'Ben')), 'deny');

    // --- approved member ---
    expect('admin approves the joiner', await put(A, `${H}/members/${B.uid}`, member(B.uid, 'member', 'active', 'Ben')), 'ok');
    expect('member reads records', await call(B, 'GET', H), 'ok');
    expect('member writes a record', await put(B, H, { n_2: JSON.stringify({ title: 'from Ben' }) }), 'ok');
    expect('member lists members', await call(B, 'GET', `${H}/members`), 'ok');
    expect('member renames themselves', await put(B, `${H}/members/${B.uid}`, member(B.uid, 'member', 'active', 'Benny')), 'ok');
    expect('member promotes themselves', await put(B, `${H}/members/${B.uid}`, member(B.uid, 'admin', 'active', 'Benny')), 'deny');
    expect('member demotes the admin', await put(B, `${H}/members/${A.uid}`, member(A.uid, 'member', 'active', 'Ann')), 'deny');
    expect('member removes the admin', await put(B, `${H}/members/${A.uid}`, member(A.uid, 'admin', 'removed', 'Ann')), 'deny');
    expect('member edits the home info', await put(B, `${H}/meta/home`, meta(A.uid, { name: 'Hijacked' })), 'deny');
    expect('member deletes the records document', await call(B, 'DELETE', H), 'deny');
    expect('admin edits the home info', await put(A, `${H}/meta/home`, meta(A.uid, { name: 'Renamed', budget: 500 })), 'ok');
    expect('admin cannot change the creator', await put(A, `${H}/meta/home`, meta(B.uid)), 'deny');

    // --- leaving, rejoining, removal ---
    expect('member leaves', await put(B, `${H}/members/${B.uid}`, member(B.uid, 'member', 'left', 'Benny')), 'ok');
    expect('someone who left reads records', await call(B, 'GET', H), 'deny');
    expect('someone who left asks to rejoin (pending)', await put(B, `${H}/members/${B.uid}`, member(B.uid, 'member', 'pending', 'Benny')), 'ok');
    expect('admin approves them again', await put(A, `${H}/members/${B.uid}`, member(B.uid, 'member', 'active', 'Benny')), 'ok');
    expect('admin removes the member', await put(A, `${H}/members/${B.uid}`, member(B.uid, 'member', 'removed', 'Benny')), 'ok');
    expect('removed person reads records', await call(B, 'GET', H), 'deny');
    expect('removed person tries to rejoin', await put(B, `${H}/members/${B.uid}`, member(B.uid, 'member', 'pending', 'Benny')), 'deny');
    expect('removed person marks themselves "left" to sneak back', await put(B, `${H}/members/${B.uid}`, member(B.uid, 'member', 'left', 'Benny')), 'deny');

    // --- profile ---
    expect('own profile: write', await put(A, `users/${A.uid}`, { homeCode: HOME, name: 'Ann', updated: Date.now() }), 'ok');
    expect('own profile: read', await call(A, 'GET', `users/${A.uid}`), 'ok');
  } finally {
    for (const u of [A, B, C]) await fetch(`${ID}:delete?key=${apiKey}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken: u.token }) }).catch(() => {});
  }
  const w = Math.max(...rows.map(r => r[1].length));
  for (const [s, label, got, want] of rows) console.log(`${s}  ${label.padEnd(w)}  got ${got} (${want})`);
  const failed = rows.filter(r => r[0] === 'FAIL');
  console.log(`\n${rows.length - failed.length} of ${rows.length} passed. Test accounts deleted. Leftover test documents: households/${HOME} (delete in the console).`);
  process.exit(failed.length ? 1 : 0);
})().catch(e => { console.error(e.message); process.exit(1); });
