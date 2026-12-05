// Real accounts: Firebase Authentication (email + password) through its REST API. No password ever reaches our own
// code or the shared home record: Firebase checks it and hands back tokens. Every Firestore request carries the
// person's ID token, and the security rules in firestore.rules decide what that person may read and write.
// The token is refreshed automatically; the refresh token is kept in localStorage (it is the "stay signed in" key).
const Fb = {
  KEY: 'housematez-auth',
  ID_URL: 'https://identitytoolkit.googleapis.com/v1/accounts',
  TOKEN_URL: 'https://securetoken.googleapis.com/v1/token',

  session() { try { return JSON.parse(localStorage.getItem(this.KEY)); } catch { return null; } },
  signedIn() { return !!this.session()?.refreshToken; },
  email() { return this.session()?.email || ''; },
  clean: e => String(e || '').trim().toLowerCase(),
  check: (email, pw, isNew) => checkCredentials(email, pw, isNew),
  friendly: code => authErrorText(code),

  _save(j) {
    const old = this.session() || {};
    const s = {
      uid: j.localId || j.user_id || old.uid, email: j.email || old.email,
      idToken: j.idToken || j.id_token, refreshToken: j.refreshToken || j.refresh_token || old.refreshToken,
      exp: Date.now() + (Number(j.expiresIn || j.expires_in) || 3600) * 1000,
    };
    try { localStorage.setItem(this.KEY, JSON.stringify(s)); } catch { /* private mode: sign-in won't last */ }
    return s;
  },

  async _post(url, body, form) {
    let r;
    try {
      r = await fetch(url, form
        ? { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body }
        : { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    } catch { throw new Error('NETWORK'); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j.error?.message || 'ERROR');
    return j;
  },
  _acct(op, body) { return this._post(`${this.ID_URL}:${op}?key=${Sync.cfg.apiKey}`, body); },

  async signUp(email, pw) { return this._save(await this._acct('signUp', { email, password: pw, returnSecureToken: true })); },
  async signIn(email, pw) { return this._save(await this._acct('signInWithPassword', { email, password: pw, returnSecureToken: true })); },
  reset(email) { return this._acct('sendOobCode', { requestType: 'PASSWORD_RESET', email }); },   // Firebase sends the email

  /** A valid ID token, refreshing it first when it is about to expire. null if the sign-in can't be renewed. */
  async token(force) {
    const s = this.session();
    if (!s) return null;
    if (!force && s.idToken && s.exp - Date.now() > 120000) return s.idToken;
    try {
      const j = await this._post(`${this.TOKEN_URL}?key=${Sync.cfg.apiKey}`, `grant_type=refresh_token&refresh_token=${encodeURIComponent(s.refreshToken)}`, true);
      return this._save(j).idToken;
    } catch (e) {
      if (/INVALID_REFRESH_TOKEN|TOKEN_EXPIRED|USER_NOT_FOUND|USER_DISABLED/.test(e.message)) this.signOut();   // the account is gone or revoked
      return null;
    }
  },

  /** fetch() with the signed-in person's token attached. Retries once with a fresh token after a 401. */
  async fetch(url, opts = {}) {
    let t = await this.token();
    if (!t) throw new Error('NOT_SIGNED_IN');
    const go = tok => fetch(url, { ...opts, headers: { ...(opts.headers || {}), Authorization: 'Bearer ' + tok } });
    let r = await go(t);
    if (r.status === 401 && (t = await this.token(true))) r = await go(t);
    return r;
  },

  async deleteAccount() {                                  // Apple and Google both require this to be possible in the app
    const t = await this.token();
    if (t) await this._acct('delete', { idToken: t });
  },
  signOut() { try { localStorage.removeItem(this.KEY); } catch { /* private mode */ } },
};
