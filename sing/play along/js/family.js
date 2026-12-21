// Family database (Family project, Supabase): family sign-in, notes (sg_notes) and the version log (sg_version_log).
// Publishable key only (safe in browser code). The password is never stored; the session lives on this device.
// The page works without any of it: notes wait on the device, and the version log falls back to the copy built into the page.
(function () {
  'use strict';
  var DB = { url: 'https://twvqvutrcobedvuhnzxq.supabase.co', key: 'sb_publishable_eqUo8HEdEB1hMQM4CpSVqA_9i6b0qCo' };
  var F = window.Family = { session: null };
  try { F.session = JSON.parse(localStorage.getItem('playalong_session') || 'null'); } catch (e) { F.session = null; }
  function save(s) { F.session = s; try { localStorage.setItem('playalong_session', JSON.stringify(s)); } catch (e) { /* this page only */ } }
  function timeout(ms) { var c = new AbortController(), t = setTimeout(function () { c.abort(); }, ms); return { signal: c.signal, done: function () { clearTimeout(t); } }; }
  F.signedIn = function () { return !!(F.session && F.session.access_token); };
  F.who = function () { return F.signedIn() ? F.session.email : ''; };

  F.signIn = async function (email, password) {
    var t = timeout(10000);
    try {
      var res = await fetch(DB.url + '/auth/v1/token?grant_type=password', { method: 'POST', signal: t.signal, headers: { apikey: DB.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ email: email, password: password }) });
      var j = await res.json();
      if (!res.ok) throw new Error(j.error_description || j.msg || 'Sign-in did not work.');
      save({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + j.expires_in * 1000, email: email });
      return true;
    } finally { t.done(); }
  };
  F.signOut = function () { save(null); };
  async function refresh() {
    var res = await fetch(DB.url + '/auth/v1/token?grant_type=refresh_token', { method: 'POST', headers: { apikey: DB.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ refresh_token: F.session.refresh_token }) });
    var j = await res.json();
    if (!res.ok) { save(null); throw new Error('Sign-in expired. Sign in again in Settings.'); }
    save({ access_token: j.access_token, refresh_token: j.refresh_token, expires_at: Date.now() + j.expires_in * 1000, email: F.session.email });
  }
  async function call(method, path, body, prefer, retried) {
    var t = timeout(12000);
    try {
      var h = { apikey: DB.key, Authorization: 'Bearer ' + (F.signedIn() ? F.session.access_token : DB.key) };
      if (body !== undefined) h['Content-Type'] = 'application/json';
      if (prefer) h.Prefer = prefer;
      var res = await fetch(DB.url + path, { method: method, headers: h, body: body === undefined ? undefined : JSON.stringify(body), signal: t.signal });
      if (res.status === 401 && F.signedIn() && !retried) { await refresh(); return call(method, path, body, prefer, true); }
      var text = await res.text(), data = text ? JSON.parse(text) : null;
      if (!res.ok) throw new Error((data && (data.message || data.msg || data.error)) || ('HTTP ' + res.status));
      return data;
    } finally { t.done(); }
  }
  // Notes: upsert by id, so a note sent twice is the same row. n = { id, text, where, v, done, at }.
  F.pushNotes = function (rows) {
    if (!rows.length) return Promise.resolve();
    return call('POST', '/rest/v1/sg_notes?on_conflict=id', rows.map(function (n) {
      return { id: n.id, text: n.text, page: n.where || '', item: '', label: '', version: n.v || '', status: n.done ? 'done' : 'open', noted_at: new Date(n.at).toISOString() };
    }), 'resolution=merge-duplicates,return=minimal');
  };
  // Version log: anyone can read it (no sign-in needed); the family sign-in writes it.
  F.listVersions = function () {
    return call('GET', '/rest/v1/sg_version_log?select=version,build,tint,what_changed&limit=200');
  };
  F.pushVersions = function (rows) {
    if (!F.signedIn() || !rows.length) return Promise.resolve();
    return call('POST', '/rest/v1/sg_version_log?on_conflict=version', rows.map(function (r) {
      return { version: r.version, build: r.build || '', tint: r.tint || '', what_changed: r.what || '' };
    }), 'resolution=merge-duplicates,return=minimal');
  };
})();
