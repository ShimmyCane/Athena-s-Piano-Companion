// The ⚙️ gear and drawer, the sync pill, and the shared panels (02 Refs/Skills/settings_gear.md).
// Order: description, page settings, pages, family database, show errors, notes, version.
(function () {
  'use strict';
  var h = PC.h, drawer, gear, panelState = PC.store.get('panels', {});
  // Every page, in the order and groups that Home and the ⚙️ panel show. Add a page here and both have it.
  // icon: a drawing in img/icons.svg · tint: the colour behind it on Home
  var GROUPS = [{ id: 'make', label: 'Play and make' }, { id: 'sing', label: 'Sing' }, { id: 'keep', label: 'Listen and keep' }];
  var PAGES = [
    { id: 'home', href: 'index.html', icon: 'home', label: 'Home' },
    { id: 'record', href: 'record.html', icon: 'record', label: 'Record', sub: 'Play, and it listens' },
    { id: 'play', group: 'make', href: 'play.html#keys', icon: 'play', label: 'Play along', sub: 'Keys to play with', tint: 'var(--peach)' },
    { id: 'studio', group: 'make', href: 'play.html#studio', icon: 'studio', label: 'Studio', sub: 'See and change the notes', tint: 'var(--sun)' },
    { id: 'compose', group: 'make', href: 'compose.html', icon: 'compose', label: 'Compose', sub: 'Mix takes in four layers', tint: 'var(--lilac)' },
    { id: 'sing', group: 'sing', href: 'sing/index.html', icon: 'sing', label: 'Sing along', sub: 'Follow the bars', tint: 'var(--sky)' },
    { id: 'rain', group: 'sing', href: 'sing/play%20along/index.html', icon: 'rain', label: 'Falling notes', sub: 'Sing or play as they land', tint: 'var(--mint)' },
    { id: 'practice', group: 'sing', href: 'sing/practice.html', icon: 'practice', label: 'Practise a song', sub: 'From a MIDI file', tint: 'var(--sun)' },
    { id: 'player', group: 'keep', href: 'player.html', icon: 'listen', label: 'Listen', sub: 'Albums, artists, playlists', tint: 'var(--mint)' },
    { id: 'library', group: 'keep', href: 'library.html', icon: 'library', label: 'Library', sub: 'Names, stars, notes', tint: 'var(--sage)' },
    { id: 'browse', group: 'keep', href: 'browse.html', icon: 'browse', label: 'Browse', sub: 'Best first, and the bin', tint: 'var(--coral)' }
  ];
  function icon(name) {                                 // an <svg> that draws one symbol of img/icons.svg
    var NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), u = document.createElementNS(NS, 'use');
    s.setAttribute('class', 'ic'); s.setAttribute('aria-hidden', 'true');
    u.setAttribute('href', 'img/icons.svg#' + name); s.appendChild(u); return s;
  }

  function panel(id, icon, title, body, open) {
    var isOpen = id in panelState ? panelState[id] : open;
    var sec = h('section', { 'class': 'panel', 'data-panel': id, 'data-collapsed': String(!isOpen) });
    var head = h('button', { 'class': 'panelHead', type: 'button', 'aria-expanded': String(isOpen) },
      [h('span', { text: icon }), h('span', { 'class': 'panelTitle', text: title }), h('span', { 'class': 'panelMark', text: '▾' })]);
    head.addEventListener('click', function () {
      var nowOpen = sec.dataset.collapsed === 'true';
      sec.dataset.collapsed = String(!nowOpen); head.setAttribute('aria-expanded', String(nowOpen));
      panelState[id] = nowOpen; PC.store.set('panels', panelState);
    });
    sec.appendChild(head); sec.appendChild(h('div', { 'class': 'panelBody' }, body));
    return sec;
  }

  // ---- setting controls (rebuilt from PC.settings; never a second copy of the state)
  function seg(key, opts, cls, after) {
    var box = h('div', { 'class': 'seg ' + (cls || '') });
    function paint() {
      box.querySelectorAll('button').forEach(function (b) { b.classList.toggle('on', b.dataset.v === String(PC.settings[key])); });
    }
    opts.forEach(function (o) {
      var b = h('button', { type: 'button', 'data-v': String(o.v) }, [o.label, o.hint ? h('small', { text: o.hint }) : null]);
      b.addEventListener('click', function () {
        var v = typeof PC.settings[key] === 'number' ? Number(o.v) : o.v;
        PC.set(key, v); paint(); if (after) after(v);
      });
      box.appendChild(b);
    });
    paint(); return box;
  }
  function check(key, label, hint) {
    var inp = h('input', { type: 'checkbox' }); inp.checked = !!PC.settings[key];
    inp.addEventListener('change', function () { PC.set(key, inp.checked ? 1 : 0); });
    return h('label', { 'class': 'row check' }, [inp, h('span', {}, [label, hint ? h('small', { text: hint }) : null])]);
  }
  function range(key, label, min, max, step, unit) {
    var out = h('span', { text: PC.settings[key] + (unit || '') });
    var inp = h('input', { type: 'range', min: min, max: max, step: step || 1, value: PC.settings[key] });
    inp.addEventListener('input', function () { PC.set(key, Number(inp.value)); out.textContent = inp.value + (unit || ''); });
    return h('div', { 'class': 'row' }, [h('span', { text: label }), inp, out]);
  }
  function text(key, label, hint) {
    var inp = h('input', { type: 'text', value: key === 'guestName' ? PC.store.get('guestName', '') : PC.settings[key], 'class': 'txt' });
    inp.addEventListener('change', function () {
      if (key === 'guestName') { PC.store.set('guestName', inp.value.trim().slice(0, 20)); PC.emit('setting', 'player'); } else PC.set(key, inp.value.trim()); });
    return h('div', {}, [h('div', { 'class': 'row' }, [h('span', {}, [label, hint ? h('small', { text: hint }) : null])]), inp]);
  }

  // ---- pill: 💾 this device · ☁️ synced · ⚠️ check
  function pill() {
    var p = document.getElementById('pill'); if (!p) return;
    function paint() {
      var s = Store.status();
      p.textContent = s === 'synced' ? '☁️ synced' : s === 'syncing' ? '☁️ …' : s === 'problem' ? '⚠️ check' : '💾 this device';
      p.className = 'pill ' + s;
    }
    p.addEventListener('click', function () { open(true); });
    PC.on('syncstatus', paint); PC.on('family', paint); paint();
  }

  // ---- family database block
  function familyBlock() {
    var status = h('div', { 'class': 'hint' }), out = h('pre', { 'class': 'dbOut', text: '' });
    var email = h('input', { type: 'email', placeholder: 'Email', autocomplete: 'username' });
    var pass = h('input', { type: 'password', placeholder: 'Password', autocomplete: 'current-password' });
    var go = h('button', { 'class': 'btn wide', type: 'submit', text: 'Sign in' });
    var form = h('form', { 'class': 'stackForm' }, [email, pass, go]);
    var outBtn = h('button', { 'class': 'btn wide', type: 'button', text: 'Sign out' });
    var check = h('button', { 'class': 'btn wide', type: 'button', text: 'Check the database' });
    var now = h('button', { 'class': 'btn wide', type: 'button', text: 'Sync now' });
    function paint() {
      var on = Family.signedIn();
      status.textContent = on ? 'Signed in as ' + Family.email() + '. Takes and notes are copied to the family database when you are not playing.'
        : 'Not signed in. Takes and notes stay on this device only.';
      form.hidden = on; outBtn.hidden = !on; now.hidden = !on;
    }
    form.addEventListener('submit', async function (ev) {
      ev.preventDefault(); go.disabled = true;
      try { await Family.signIn(email.value.trim(), pass.value); pass.value = ''; }
      catch (e) { PC.err('Sign-in failed', e); status.textContent = 'Sign-in failed: ' + e.message; }
      finally { go.disabled = false; }
    });
    outBtn.addEventListener('click', function () { Family.signOut(); });
    check.addEventListener('click', async function () { out.textContent = 'Checking…'; out.textContent = await Family.check(); });
    now.addEventListener('click', async function () { out.textContent = 'Syncing…'; await Store.sync(true); out.textContent = Store.status() === 'synced' ? 'Everything is in the family database.' : 'Not finished: ' + Store.status(); });
    PC.on('family', paint); paint();
    return [status, form, outBtn, now, check, out];
  }

  // ---- notes for improvement
  function notesBlock() {
    var box = h('textarea', { rows: 3, placeholder: 'What would make this better?' });
    var save = h('button', { 'class': 'btn small', type: 'button', text: 'Save note' });
    var copy = h('button', { 'class': 'btn small', type: 'button', text: 'Copy notes' });
    var filter = h('select', {}, [h('option', { value: 'open', text: 'Open' }), h('option', { value: 'all', text: 'All' })]);
    var list = h('ul', { id: 'noteList' }), ctx = h('div', { 'class': 'hint' });
    function paint() {
      list.textContent = '';
      Notes.all().filter(function (n) { return filter.value === 'all' || n.status === 'open'; })
        .sort(function (a, b) { return a.at < b.at ? 1 : -1; })
        .forEach(function (n) {
          var b = h('button', { type: 'button', 'class': 'doneBtn', text: n.status === 'done' ? 'Reopen' : 'Done' });
          b.addEventListener('click', function () { Notes.setStatus(n.id, n.status === 'done' ? 'open' : 'done'); });
          list.appendChild(h('li', { 'class': n.status === 'done' ? 'done' : '' },
            [b, (n.status === 'done' ? '✅ ' : '📝 ') + (n.where && n.where.label ? n.where.label + ' · ' : '') + new Date(n.at).toLocaleString() + '\n' + n.text]));
        });
    }
    save.addEventListener('click', function () { if (Notes.add(box.value)) box.value = ''; });
    copy.addEventListener('click', function () {
      var s = JSON.stringify(Notes.all(), null, 2);
      if (navigator.clipboard) navigator.clipboard.writeText(s).catch(function () { window.prompt('Copy the notes:', s); }); else window.prompt('Copy the notes:', s);
    });
    filter.addEventListener('change', paint); PC.on('notes', paint); paint();
    return h('div', { 'class': 'notesBox' }, [ctx, box, h('div', { 'class': 'row' }, [save, copy, filter]), list]);
  }

  // CHANGELOG-START: .github/workflows/changelog.yml adds one line here on every push to main (newest first).
  var CHANGELOG = [
    "2.0.0 · 2027-01-02 · Home: keep the rooms clear of the settings button; Back to names the studio (#18) (4c918ce)",
    "2.0.0 · 2027-01-02 · Bug fixes from a headless run of 2.0.0: play marks, Compose loop and names, playlist order, a version (#17) (3f5fa28)",
    "2.0.0 · 2027-01-02 · New look on every page, Home in three groups, version 1 archived (2.0.0) (#16) (eac3bfe)",
    "0.8.0 · 2026-12-30 · Studio: bass staff, more headroom, several bars at once, delete rests; MIDI tool for takes (0.8.0) (#14) (187fdd7)",
    "0.7.0 · 2026-12-30 · Studio: whole-song sheet, loop, delete bar, note stepping, take name and note checks (0.7.0) (#13) (e6d01f2)",
    "0.6.0 · 2026-12-30 · Play along: the studio is built in, and can play back through the piano (0.6.0) (#12) (722e3fb)",
    "0.5.0 · 2026-12-30 · Studio: choose the view, redo one bar with A/B, and edit notes and rests (play along 0.1.28) (#11) (e0d1431)",
    "0.5.0 · 2026-12-29 · Studio: the note grid and score scroll along while recording and playing (play along 0.1.27) (#10) (b8887e3)",
    "0.5.0 · 2026-12-29 · Play along: score sheet view for the studio (#7) (81622e6)",
    "0.5.0 · 2026-12-29 · Play along: MIDI keyboard found on its own, panel stays open on a phone (#8) (f80a411)",
    "0.5.0 · 2026-12-29 · MIDI keyboard can be used in place of the microphone (0.5.0) (#9) (fa911a7)",
    "0.4.0 · 2026-12-29 · Play along: studio page to record, reshape and download a piano take (#6) (3416f1b)",
    "0.4.0 · 2026-12-29 · Sing along: practice page for a song from a MIDI file (#5) (52f9456)",
    "0.4.0 · 2026-12-21 · Athena's Musical Companion: Sing along merged in, version log updates itself (0.4.0) (#4) (a8e9a73)",
    '0.3.1 · every script and style link carries ?v=0.3.1, so a new build always loads.',
    '0.3.0 · Play along page: an on-screen piano to play with a finger or mouse, a waterfall above the keys, Narrower and Wider, beats and measure lines, an optional microphone view; the controls are in ⚙️.',
    '0.2.1 · the 3, 2, 1 countdown at the end of a take is silent, so the microphone no longer hears it as a note.',
    '0.2.0 · a take keeps 2 s of pause; Ways to start and start notes; stop phrases add "stop" and "I\'m done"; delete with a recycle bin; one session per day; Browse and Home pages; one button for who is playing; Compose quick bar and pinch zoom.',
    '0.1.0 · first build: listening circle, voice and big-button start, count-in choices, pause and stop-note endings, trimmed takes saved on the device and synced; library, listening page, four-layer composer.'
  ];
  // CHANGELOG-END

  function open(on) {
    drawer.classList.toggle('open', on); gear.setAttribute('aria-expanded', String(on));
    document.body.classList.toggle('drawerOpen', on); drawer.setAttribute('aria-hidden', String(!on));
  }

  function init(cfg) {
    gear = h('button', { 'class': 'gear', id: 'gear', type: 'button', 'aria-label': 'Settings', 'aria-expanded': 'false', 'aria-controls': 'drawer' }, [icon('gear')]);
    drawer = h('aside', { 'class': 'drawer', id: 'drawer', 'aria-hidden': 'true' });
    var close = h('button', { 'class': 'btn icon', type: 'button', 'aria-label': 'Close', text: '✖' });
    drawer.appendChild(h('div', { 'class': 'drawerHead' }, [h('span', { 'class': 'drawerTitle', text: 'Settings' }), close]));
    if (cfg.desc) drawer.appendChild(h('p', { 'class': 'hint', text: cfg.desc }));
    (cfg.sections || []).forEach(function (s) { drawer.appendChild(panel(s.id, s.icon, s.title, s.build(), !!s.open)); });
    var here = function (p) { return p.id !== cfg.page; };
    var link = function (p) { return h('a', { 'class': 'btn wide', href: p.href }, [icon(p.icon), p.label]); };
    var links = PAGES.filter(function (p) { return !p.group && here(p); }).map(link);
    GROUPS.forEach(function (g) {
      links.push(h('h3', { 'class': 'pageGroup', text: g.label }));
      PAGES.filter(function (p) { return p.group === g.id && here(p); }).forEach(function (p) { links.push(link(p)); });
    });
    drawer.appendChild(panel('pages', '🧭', 'Pages', links, false));
    drawer.appendChild(panel('family', '☁️', 'Family database', familyBlock(), false));
    var errCheck = check('showErrors', 'Show errors', 'Problems appear at the bottom of the page');
    var errBox = h('div', { id: 'errors', 'class': 'errors', hidden: true }, [h('strong', { text: 'Errors' }), h('ul', { id: 'errList' })]);
    function paintErr() {
      var on = !!PC.settings.showErrors; errBox.hidden = !on;
      var ul = errBox.querySelector('ul'); ul.textContent = '';
      (PC.errors.length ? PC.errors : ['No problems so far.']).forEach(function (l) { ul.appendChild(h('li', { text: l })); });
    }
    PC.on('error', paintErr); PC.on('setting', function (k) { if (k === 'showErrors') paintErr(); });
    drawer.appendChild(panel('errorsPanel', '🪲', 'Errors', [errCheck], false));
    drawer.appendChild(panel('notes', '📝', 'Notes for improvement', notesBlock(), false));
    drawer.appendChild(panel('version', 'ℹ️', 'Version ' + PC.version,
      [h('ul', { 'class': 'changelog' }, CHANGELOG.map(function (c) { return h('li', { text: c }); }))], false));
    document.body.appendChild(gear); document.body.appendChild(drawer); document.body.appendChild(errBox);
    gear.addEventListener('click', function () { open(!drawer.classList.contains('open')); });
    close.addEventListener('click', function () { open(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') open(false); });
    paintErr(); pill();
    Notes.setContext({ page: location.pathname.split('/').pop() || 'index.html' });
    if (cfg.page !== 'home') PC.store.set('lastPage', cfg.page);
  }
  window.Chrome = { init: init, seg: seg, check: check, range: range, text: text, panel: panel, open: open, icon: icon, PAGES: PAGES, GROUPS: GROUPS };
})();
