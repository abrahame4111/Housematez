// Sign back in to an existing home with an email and password, on a new phone or after a reinstall.
//
// How it works (no server): a member record can carry two extra fields,
//   ek  = hash of (email + home code)   so the plain email is never stored in the shared document
//   pw  = salted, repeated hash of the password
// Signing in finds the member whose ek and pw match, then this phone takes over that member's id.
// There is no email verification and no "forgot password" mail (that needs a server). The hashes are readable by
// anyone who has the home code, so a short password can be guessed offline: ask for 8+ characters.

// SHA-256 in plain JS, so it works the same in every browser and in the Android WebView (crypto.subtle needs HTTPS).
function sha256(str) {
  const K = [0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5, 0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da, 0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85, 0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3, 0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2];
  const bytes = [...unescape(encodeURIComponent(str))].map(c => c.charCodeAt(0));
  const bitLen = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 7; i >= 0; i--) bytes.push(i >= 4 ? 0 : (bitLen >>> (i * 8)) & 0xff);
  const H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
  const w = new Array(64), rotr = (x, n) => (x >>> n) | (x << (32 - n));
  for (let o = 0; o < bytes.length; o += 64) {
    for (let i = 0; i < 16; i++) w[i] = (bytes[o + i * 4] << 24) | (bytes[o + i * 4 + 1] << 16) | (bytes[o + i * 4 + 2] << 8) | bytes[o + i * 4 + 3];
    for (let i = 16; i < 64; i++) {
      const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3), s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
    }
    let [a, b, c, d, e, f, g, h] = H;
    for (let i = 0; i < 64; i++) {
      const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
      const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
      h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
    }
    [a, b, c, d, e, f, g, h].forEach((v, i) => { H[i] = (H[i] + v) | 0; });
  }
  return H.map(v => (v >>> 0).toString(16).padStart(8, '0')).join('');
}

const Auth = {
  ROUNDS: 4000,
  MIN_PW: 8,
  clean: e => String(e || '').trim().toLowerCase(),
  validEmail: e => /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e),
  stretch(text, salt) { let h = sha256(salt + '|' + text); for (let i = 0; i < this.ROUNDS; i++) h = sha256(h + salt); return h; },
  emailKey(email, code) { return this.stretch(this.clean(email), 'e:' + code); },
  pwHash(pw, uid) { return this.stretch(pw, 'p:' + uid); },

  /** Error text for an email/password pair, or '' when fine. Both blank is fine when optional. */
  check(email, pw, optional) {
    if (optional && !email && !pw) return '';
    if (!this.validEmail(this.clean(email))) return 'Enter a valid email address.';
    if (!pw || pw.length < this.MIN_PW) return `Choose a password of at least ${this.MIN_PW} characters.`;
    return '';
  },
  /** The fields to store on a member record, or {} when no sign-in was set up. */
  fields(email, pw, uid, code) {
    return email && pw ? { ek: this.emailKey(email, code), pw: this.pwHash(pw, uid) } : {};
  },
  /** Finds the member in a Firestore document whose email and password match, or null. */
  find(fields, email, pw, code) {
    const ek = this.emailKey(email, code);
    for (const [name, v] of Object.entries(fields || {})) {
      if (!name.startsWith('u_') || !v.stringValue) continue;
      let m; try { m = JSON.parse(v.stringValue); } catch { continue; }
      if (m.ek === ek && m.pw && m.pw === this.pwHash(pw, m.uid)) return m;
    }
    return null;
  }
};
if (typeof module !== 'undefined') module.exports = { sha256, Auth };
