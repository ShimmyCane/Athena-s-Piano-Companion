// Sing along with Athena, the canvas version (0.2.1).
// A full-page canvas. Each song is drawn as bars: length = time, height = pitch.
// Listen and Record both start with a lead-in (3.5 beats): the time bar moves before the first note, so she can see it coming.
// Record counts 3, 2, 1, then the lead-in, then her voice is drawn over the bars. Play both lays the song and her recording together.
// Settings (⚙️) hold the songs (drag a bar up or down when idle), the singer's range, notes and the version log.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var Sing = window.Sing = { version: '0.2.5', build: '2026-12-17-1', errors: [], settings: { vol: 70, showErr: false, song: 0, stretch: 1, keepPitch: false, keepCenter: null, range: null, fit: true, edits: {}, matchLast: false } };
  var SAVED = Store.get('canvas', null); if (SAVED) Sing.settings = Object.assign(Sing.settings, SAVED);
  function saveS() { Store.set('canvas', Sing.settings); }
  var LEAD = Songs.LEAD;

  // ---- the chosen song: base notes + the singer's edits + the shift (range, or match the last song)
  var cur = null;
  function rebuild() {
    var k = Math.min(Songs.LIST.length - 1, Math.max(0, Sing.settings.song | 0));
    Sing.settings.song = k;
    var b = Songs.LIST[k].notes;
    var sh = Songs.shiftFor(b, { range: Sing.settings.range, fit: Sing.settings.fit, keep: Sing.settings.keepPitch, keepCenter: Sing.settings.keepCenter });
    // Hold longer: the whole song is stretched in time, so each note is held for longer (1 = the song as written)
    var st = Sing.settings.stretch || 1;
    cur = { k: k, shift: sh, notes: Songs.apply(b, Sing.settings.edits[k] || [], sh).map(function (n) { return { midi: n.midi, start: n.start * st, dur: n.dur * st }; }) };
  }
  function songLen() { return Songs.length(cur.notes); }
  function offsetOf(i) { return (Sing.settings.edits[cur.k] || [])[i] || 0; }

  // ---- errors, always logged, shown only when asked
  Sing.err = function (where, e) { Sing.errors.push(new Date().toTimeString().slice(0, 8) + ' ' + where + ': ' + (e && e.message || e)); drawErrs(); };
  function drawErrs() { $('errs').textContent = Sing.settings.showErr ? (Sing.errors.join('\n') || 'No errors.') : ''; }
  window.addEventListener('error', function (ev) { Sing.err('page', ev.error || ev.message); });
  window.addEventListener('unhandledrejection', function (ev) { Sing.err('promise', ev.reason); });

  // ---- the canvas and its layout
  var cv = $('stage'), c = cv.getContext('2d'), W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = window.devicePixelRatio || 1; W = window.innerWidth; H = window.innerHeight;
    cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    draw();
  }
  var LEFT = 150, RIGHT = 24, TOP = 70, BOTTOM = 110;
  var BAND = ['#ffd0b5', '#c6ecd9', '#bfe3f5', '#dcc9f0', '#ffe08a'];   // Rhythm Sticks' pastels, one per bar
  function plot() { return { x0: LEFT, x1: W - RIGHT, y0: TOP, y1: H - BOTTOM }; }
  function span() { return LEAD + songLen() + 1.2; }                   // seconds across the picture, lead-in included
  function X(t) { var p = plot(); return p.x0 + ((t + LEAD) / span()) * (p.x1 - p.x0); }
  function pitchRange() {
    var s = Songs.span(cur.notes);
    return { lo: s.lo - 4, hi: s.hi + 4 };
  }
  function Y(m) { var p = plot(), r = pitchRange(); return p.y1 - ((m - r.lo) / (r.hi - r.lo)) * (p.y1 - p.y0); }
  function pxPerKey() { var p = plot(), r = pitchRange(); return (p.y1 - p.y0) / (r.hi - r.lo); }
  var NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  // solfège names for the bars and the range (the octave is shown in brackets on the range)
  var SOLFA = ['Do', 'Di', 'Re', 'Ri', 'Mi', 'Fa', 'Fi', 'Sol', 'Si', 'La', 'Li', 'Ti'];
  function nameOf(m) { m = Math.round(m); return SOLFA[((m % 12) + 12) % 12]; }

  // ---- state: the time bar (song time: 0 is the first note), her trail and her take
  var tBar = null, trail = [], take = null, counting = 0, recording = false, playing = false, tStart = 0;
  var drag = null, justDragged = false, rangeBusy = false, arming = false;

  // The match as colour: green on the bar, amber close, coral off, ink between bars.
  // the grey line of her last try for this song: its pitch at time t, or null
  function ghostPts() { var all = Store.get('ghost', {}), g = all[cur.k]; if (!Sing.settings.matchLast || !g) return []; return g.map(function (p) { return { t: p[0], m: p[1] + cur.shift }; }); }
  function ghostAt(t) {
    var best = null;
    ghostPts().forEach(function (p) { var d = Math.abs(p.t - t); if (d < 0.08 && (best === null || d < best.d)) best = { d: d, m: p.m }; });
    return best ? best.m : null;
  }
  function matchColour(t, m) {
    if (m == null) return null;
    if (Sing.settings.matchLast && ghostPts().length) {
      var gm = ghostAt(t); if (gm == null) return '#2f2d3d';
      var dg = Math.abs(m - gm) * 100; return dg < 50 ? '#3aa86a' : dg < 150 ? '#e8a33d' : '#ff7f6b';
    }
    var best = null;
    cur.notes.forEach(function (n) { if (t >= n.start - 0.05 && t <= n.start + n.dur + 0.05) { var d = Math.abs(m - n.midi) * 100; if (best === null || d < best) best = d; } });
    if (best === null) return '#2f2d3d';
    return best < 50 ? '#3aa86a' : best < 150 ? '#e8a33d' : '#ff7f6b';
  }

  // Hum trail (Rhythm Sticks): her pitch as a glowing line, joined where she kept singing; each part glows in its match colour.
  function drawTrail(tr) {
    var i, a, b;
    for (i = 1; i < tr.length; i++) {
      a = tr[i - 1]; b = tr[i];
      if (a.m == null || b.m == null || b.t - a.t > 0.25) continue;
      c.globalAlpha = 0.7; c.strokeStyle = '#2f2d3d'; c.lineWidth = 12; c.lineCap = 'round';
      c.beginPath(); c.moveTo(X(a.t), Y(a.m)); c.lineTo(X(b.t), Y(b.m)); c.stroke();
      c.globalAlpha = 1; c.strokeStyle = matchColour(b.t, b.m) || '#ff7f6b'; c.lineWidth = 7; c.shadowColor = c.strokeStyle; c.shadowBlur = 14;
      c.beginPath(); c.moveTo(X(a.t), Y(a.m)); c.lineTo(X(b.t), Y(b.m)); c.stroke(); c.shadowBlur = 0;
    }
    c.globalAlpha = 1;
  }
  // Playback: her take is revealed as the sweep passes it, so you watch the voice play back.
  function playbackTrail() {
    var out = [];
    take.frames.forEach(function (f) { if (f.f && f.t <= tBar) out.push({ t: f.t, m: Pitch.hzToMidi(f.f) }); });
    return out;
  }

  function draw() {
    c.clearRect(0, 0, W, H);
    var p = plot(), r = pitchRange();
    // the lead-in: a faint strip before the first note
    c.fillStyle = 'rgba(47,45,61,0.06)'; c.fillRect(p.x0, p.y0, X(0) - p.x0, p.y1 - p.y0);
    c.fillStyle = 'rgba(47,45,61,0.5)'; c.font = '600 14px "Quicksand", system-ui, sans-serif'; c.fillText('get ready', p.x0 + 8, p.y0 + 18);
    // grid lines for each semitone of the song's range
    c.strokeStyle = 'rgba(58,51,64,0.10)'; c.lineWidth = 1;
    for (var m = r.lo; m <= r.hi; m++) { c.beginPath(); c.moveTo(p.x0, Y(m)); c.lineTo(p.x1, Y(m)); c.stroke(); }
    // the bars
    cur.notes.forEach(function (n, k) {
      var x = X(n.start), w = X(n.start + n.dur) - x, y = Y(n.midi + 0.5), h = Y(n.midi - 0.5) - y;
      c.fillStyle = BAND[k % BAND.length]; c.strokeStyle = '#2f2d3d'; c.lineWidth = 3.5;
      c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, 12) : c.rect(x, y, w, h); c.fill(); c.stroke();
      c.fillStyle = '#2f2d3d'; c.font = '700 15px "Quicksand", system-ui, sans-serif'; c.fillText(nameOf(n.midi), x + 8, y - 8);
    });
    // the grey line of her last try for this song (the one to match, when the option is on)
    var gp = ghostPts();
    if (gp.length) { c.strokeStyle = 'rgba(47,45,61,0.32)'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); gp.forEach(function (q, i) { if (i === 0) c.moveTo(X(q.t), Y(q.m)); else c.lineTo(X(q.t), Y(q.m)); }); c.stroke(); }
    // her trail (while recording, and after a take, over the bars)
    drawTrail(playing && take ? playbackTrail() : trail);
    // the time bar
    if (tBar !== null) { c.strokeStyle = '#2f2d3d'; c.globalAlpha = 0.45; c.lineWidth = 3; c.setLineDash([8, 10]); c.beginPath(); c.moveTo(X(tBar), p.y0 - 10); c.lineTo(X(tBar), p.y1 + 10); c.stroke(); c.setLineDash([]); c.globalAlpha = 1; }
    // the count in the middle
    if (counting > 0) { c.beginPath(); c.arc(W / 2, H / 2, 70, 0, 6.3); c.fillStyle = '#ffe08a'; c.fill(); c.strokeStyle = '#2f2d3d'; c.lineWidth = 3.5; c.stroke(); c.fillStyle = '#2f2d3d'; c.font = '700 72px "Quicksand", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(counting), W / 2, H / 2 + 4); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; }
  }

  function say(t) { var m = $('msg'); m.textContent = t || ''; m.hidden = !t; }
  function setBtns() { $('listen').classList.toggle('on', playing); $('record').classList.toggle('on', recording); $('record').textContent = recording ? '⏹ Stop' : '⏺ Record'; }

  // ---- move the time bar: clock() gives the song time (negative during the lead-in)
  var raf = 0;
  function animate(clock, until, onEnd) {
    cancelAnimationFrame(raf);
    function step() {
      var t = clock();
      tBar = Math.max(-LEAD, Math.min(span() - LEAD, t));
      draw();
      if (t <= until) raf = requestAnimationFrame(step);
      else { tBar = null; draw(); if (onEnd) onEnd(); }
    }
    raf = requestAnimationFrame(step);
  }

  // ---- Listen: the bar moves through the lead-in, then the song plays
  function listen() {
    if (recording || counting > 0 || rangeBusy || arming) return;
    stopAll();
    Audio2.ensure(); var t0 = Audio2.now() + 0.15;
    Audio2.playLine(cur, t0 + LEAD, 0.3);
    playing = true; setBtns(); say('Listen first, then Record and sing.');
    animate(function () { return Audio2.now() - t0 - LEAD; }, songLen() + 0.4, function () { playing = false; setBtns(); say(''); });
  }

  // ---- Record: count 3, 2, 1, then the lead-in (the bar moves), then her voice is drawn over the bars
  var countTimer = 0, poller = 0;
  function record() {
    if (recording) { finishRecord(); return; }
    if (rangeBusy || counting > 0 || arming) return;
    stopAll(); trail = []; take = null; arming = true;
    Audio2.ensure();
    Audio2.openMic().then(function () {
      arming = false;
      counting = 3; draw(); say('Get ready');
      countTimer = setInterval(function () {
        counting--; draw();
        if (counting <= 0) { clearInterval(countTimer); counting = 0; beginRecord(); }
      }, 900);
    }, function (e) { arming = false; Sing.err('Microphone', e); say('The microphone is blocked or busy. Allow it, then press Record again.'); });
  }
  function beginRecord() {
    recording = true; setBtns(); say('The bar moves first. Sing when it reaches the bars.');
    Audio2.begin(); tStart = performance.now(); trail = [];
    var clock = function () { return (performance.now() - tStart) / 1000 - LEAD; };
    poller = setInterval(function () {
      var el = clock();
      trail.push({ t: el, m: liveMidi() });
      if (trail.length > 900) trail.shift();
      if (el >= songLen() + 1.2) finishRecord();
    }, 60);
    animate(clock, Infinity, null);
  }
  // the pitch of the last ~90 ms the microphone heard, or null
  function liveMidi() {
    var ch = Audio2.chunks || [], need = 4096, buf = new Float32Array(need), k = need, i, j, cc;
    for (i = ch.length - 1; i >= 0 && k > 0; i--) { cc = ch[i]; for (j = cc.length - 1; j >= 0 && k > 0; j--) buf[--k] = cc[j]; }
    if (k > 0) return null;
    var rms = 0; for (i = 0; i < need; i++) rms += buf[i] * buf[i];
    if (Math.sqrt(rms / need) < 0.004) return null;
    try { var r = Pitch.yin(buf, 0, Audio2.sr, { W: 1024 }); return r && r.clarity > 0.85 ? Pitch.hzToMidi(r.f) : null; } catch (e) { return null; }
  }
  function finishRecord() {
    if (!recording) return;
    recording = false; clearInterval(poller); cancelAnimationFrame(raf); tBar = null;
    var x = Audio2.end(), sr = Audio2.sr, frames = Analysis.track(x, sr);
    frames.forEach(function (f) { f.t -= LEAD; });                   // song time: 0 is the first note
    take = { x: x, sr: sr, frames: frames, dur: x.length / sr };
    var pts = frames.filter(function (f) { return f.f; }).map(function (f) { return [+f.t.toFixed(3), +(Pitch.hzToMidi(f.f) - cur.shift).toFixed(2)]; });
    if (pts.length > 4) { var all = Store.get('ghost', {}); all[cur.k] = pts; Store.set('ghost', all); }
    var score = scoreTake(frames), n = cur.notes.length;
    say('You kept ' + score + ' of ' + n + ' notes on their bars. Play both to hear yourself over the song.');
    setBtns(); draw();
  }
  // a note counts when her pitch, over the middle of the note, is within half a key of it
  function scoreTake(frames) {
    var ok = 0;
    cur.notes.forEach(function (n) {
      var cents = [];
      frames.forEach(function (f) { if (f.f && f.t >= n.start + 0.2 * n.dur && f.t <= n.start + 0.8 * n.dur) cents.push(1200 * Math.log2(f.f / Pitch.midiToHz(n.midi))); });
      if (cents.length < 2) return;
      cents.sort(function (a, b) { return a - b; });
      var med = cents[cents.length >> 1];
      if (Math.abs(med) < 50) ok++;
    });
    return ok;
  }

  // ---- Play both: the song and her recording together, the time bar across both
  function playBoth() {
    if (!take) { say('Record first, then play both.'); return; }
    stopAll(); Audio2.ensure();
    var t0 = Audio2.now() + 0.15;
    Audio2.playLine(cur, t0 + LEAD, 0.3); Audio2.playTake(take.x, take.sr, t0, 0, take.dur);
    playing = true; setBtns(); say('Your voice over the song.');
    animate(function () { return Audio2.now() - t0 - LEAD; }, Math.max(songLen(), take.dur - LEAD) + 0.3, function () { playing = false; setBtns(); say(''); });
  }
  function stopAll() {
    if (recording) { recording = false; clearInterval(poller); }
    clearInterval(countTimer); counting = 0; playing = false; cancelAnimationFrame(raf); tBar = null;
    if (Audio2.ctx) Audio2.hush();
    setBtns();
  }

  // ---- drag a bar up or down (only when not playing or recording); whole keys, saved per song
  function noteAt(px, py) {
    var i, n, x0, x1, y0, y1, slop = 6;
    for (i = 0; i < cur.notes.length; i++) {
      n = cur.notes[i]; x0 = X(n.start); x1 = X(n.start + n.dur); y0 = Y(n.midi + 0.5); y1 = Y(n.midi - 0.5);
      if (px >= x0 - slop && px <= x1 + slop && py >= Math.min(y0, y1) - slop && py <= Math.max(y0, y1) + slop) return i;
    }
    return -1;
  }
  cv.addEventListener('pointerdown', function (ev) {
    justDragged = false;
    if (recording || playing || counting > 0 || arming || rangeBusy || (ev.button !== undefined && ev.button > 0)) return;
    var i = noteAt(ev.clientX, ev.clientY); if (i < 0) return;
    drag = { i: i, y0: ev.clientY, start: offsetOf(i), per: pxPerKey(), k: cur.k };
    try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* the drag still works without capture */ }
  });
  cv.addEventListener('pointermove', function (ev) {
    if (!drag) return;
    var keys = Math.round((drag.y0 - ev.clientY) / drag.per);
    var off = Math.max(-24, Math.min(24, drag.start + keys));
    if (off === offsetOf(drag.i)) return;
    var list = (Sing.settings.edits[drag.k] || []).slice(); list[drag.i] = off;
    Sing.settings.edits[drag.k] = list; rebuild(); justDragged = true; draw();
  });
  function endDrag() {
    if (!drag) return;
    drag = null;
    if (justDragged) { saveS(); say('Bar moved. Back to the set song is in Settings.'); }
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);
  cv.addEventListener('click', function () {
    if (justDragged) { justDragged = false; return; }
    if (take && !recording && !playing) playBoth();
  });

  // ---- buttons and settings
  $('listen').onclick = listen;
  $('record').onclick = record;
  $('gear').onclick = function () { $('drawer').hidden = false; drawSettings(); };
  $('close').onclick = function () { $('drawer').hidden = true; };

  function pickSong(k) {
    if (recording || arming || rangeBusy) return;
    stopAll(); take = null; trail = [];
    Sing.settings.keepCenter = Songs.center(cur.notes);           // the last song's pitch, for "keep the last song's pitch"
    Sing.settings.song = k; rebuild(); saveS(); draw(); drawSettings();
  }
  function thumb(notes) {
    var box = document.createElement('div'), s = Songs.span(notes), len = Math.max(1, Songs.length(notes)), rows = Math.max(1, s.hi - s.lo);
    box.className = 'thumb';
    notes.forEach(function (n) {
      var b = document.createElement('i');
      b.style.left = (n.start / len * 100) + '%'; b.style.width = Math.max(4, n.dur / len * 100) + '%';
      b.style.top = (4 + (s.hi - n.midi) / (rows + 1) * 26) + 'px';
      box.appendChild(b);
    });
    return box;
  }
  function drawSongs() {
    var box = $('songs'); box.innerHTML = '';
    Songs.LIST.forEach(function (s, k) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'songCard' + (k === cur.k ? ' on' : '');
      var nm = document.createElement('span'); nm.className = 'name'; nm.textContent = s.name;
      b.appendChild(nm); b.appendChild(thumb(k === cur.k ? cur.notes : s.notes));
      b.onclick = function () { pickSong(k); };
      box.appendChild(b);
    });
  }
  function rangeLabel(r) { return nameOf(r.lo) + ' (' + Pitch.name(r.lo) + ') to ' + nameOf(r.hi) + ' (' + Pitch.name(r.hi) + ')'; }
  function drawRange() {
    var r = Sing.settings.range, t, k = Math.abs(cur.shift), word = k === 1 ? ' key ' : ' keys ';
    if (!r) t = 'Not found yet. Find it, and the songs can sit in your comfortable range.';
    else if (!Sing.settings.fit) t = 'Your comfortable range is ' + rangeLabel(r) + '. Fitting is off, so the songs keep their own pitch.';
    else if (cur.shift === 0) t = 'Your comfortable range is ' + rangeLabel(r) + '. This song already sits in it.';
    else t = 'Your comfortable range is ' + rangeLabel(r) + '. This song is moved ' + k + word + (cur.shift < 0 ? 'down' : 'up') + ' to fit you.';
    $('rangeText').textContent = t;
    $('fit').checked = !!Sing.settings.fit;
  }
  function drawSettings() {
    drawSongs();
    $('keepPitch').checked = !!Sing.settings.keepPitch;
    $('stretch').value = Math.round((Sing.settings.stretch || 1) * 100); $('stretchVal').textContent = 'Song speed ' + Math.round(100 / (Sing.settings.stretch || 1)) + '% (slower means longer holds)';
    $('matchLast').checked = !!Sing.settings.matchLast;
    drawRange();
    $('vol').value = Sing.settings.vol; $('showErr').textContent = Sing.settings.showErr ? 'Show errors: on' : 'Show errors: off';
    $('ver').textContent = Sing.version + ' · build ' + Sing.build; drawErrs(); drawFam();
  }
  $('stretch').oninput = function () { Sing.settings.stretch = +this.value / 100; rebuild(); saveS(); draw(); drawSettings(); };
  $('keepPitch').onchange = function () {
    Sing.settings.keepPitch = this.checked;
    if (this.checked) Sing.settings.keepCenter = Songs.center(cur.notes);   // this song's pitch is the one to keep
    rebuild(); saveS(); draw(); drawSettings();
  };
  $('matchLast').onchange = function () { Sing.settings.matchLast = this.checked; saveS(); draw(); drawSettings(); };
  $('fit').onchange = function () { Sing.settings.fit = this.checked; rebuild(); saveS(); draw(); drawSettings(); };
  $('resetSong').onclick = function () {
    Sing.settings.edits[cur.k] = []; rebuild(); saveS(); draw(); drawSettings(); say('Back to the set song.');
  };

  // ---- the singer's range: a low hold, then a high hold, read with the microphone
  function sampleFor(ms, label, cb) {
    say(label);
    var out = []; Audio2.begin();
    var iv = setInterval(function () { var m = liveMidi(); if (m != null) out.push(m); }, 60);
    setTimeout(function () { clearInterval(iv); Audio2.end(); cb(out); }, ms);
  }
  function findRange() {
    if (recording || playing || counting > 0 || arming || rangeBusy) return;
    stopAll(); rangeBusy = true; Audio2.ensure();
    Audio2.openMic().then(function () {
      sampleFor(4000, 'Sing a low note you can hold, like a hum. Hold it.', function (lows) {
        sampleFor(4000, 'Now the highest note you can hold comfortably. Hold it.', function (highs) {
          rangeBusy = false;
          var r = Songs.rangeFrom(lows, highs);
          if (r.error) { say(r.error); drawSettings(); return; }
          Sing.settings.range = r; Sing.settings.fit = true; rebuild(); saveS(); draw(); drawSettings();
          say('Your comfortable range is ' + rangeLabel(r) + '. The songs now sit in it.');
        });
      });
    }, function (e) { rangeBusy = false; Sing.err('Microphone', e); say('The microphone is blocked or busy. Allow it, then press Find my range again.'); });
  }
  $('rangeBtn').onclick = findRange;
  $('rangeClear').onclick = function () { Sing.settings.range = null; rebuild(); saveS(); draw(); drawSettings(); say('Range forgotten. The songs keep their own pitch.'); };

  // ---- notes for improvement: kept on the device, sent to the family database when signed in (lesson H3: offline is not an error)
  var notes = Store.get('notes', []);
  function drawFam() {
    var on = Family.signedIn();
    $('famForm').hidden = on; $('famOut').hidden = !on;
    $('famState').textContent = on ? 'Signed in. Notes go to the family database.' : 'Notes are saved on this device. Sign in to the family database to send them.';
  }
  function syncNotes() {
    var pending = notes.filter(function (n) { return !n.synced; });
    if (!Family.signedIn()) { $('noteState').textContent = pending.length ? pending.length + ' note(s) waiting on this device to be sent.' : ''; return Promise.resolve(); }
    if (!pending.length) { $('noteState').textContent = 'All notes are in the family database.'; return Promise.resolve(); }
    return Family.pushNotes(pending).then(function () {
      pending.forEach(function (n) { n.synced = true; }); Store.set('notes', notes);
      $('noteState').textContent = 'Sent to the family database.';
    }).catch(function (e) { Sing.err('Notes', e); $('noteState').textContent = 'Saved on this device; not sent yet: ' + e.message; });
  }
  $('noteSave').onclick = function () {
    var t = $('noteText').value.trim();
    if (!t) { $('noteState').textContent = 'Write what should change first.'; return; }
    var at = Date.now();
    notes.push({ id: 'sg-' + at, text: t, where: 'Settings', v: Sing.version, done: false, at: at, synced: false });
    Store.set('notes', notes); $('noteText').value = '';
    syncNotes();
  };
  $('famIn').onclick = function () {
    var em = $('famEmail').value.trim(), pw = $('famPass').value;
    if (!em || !pw) { $('famState').textContent = 'Type the family email and password.'; return; }
    $('famState').textContent = 'Signing in…';
    Family.signIn(em, pw).then(function () {
      $('famPass').value = ''; drawFam();
      Family.pushVersions(BUNDLED_VERSIONS).catch(function (e) { Sing.err('Version log', e); });
      syncNotes(); loadVersions();
    }).catch(function (e) { Sing.err('Sign-in', e); $('famState').textContent = 'Sign-in did not work: ' + e.message; });
  };
  $('famOut').onclick = function () { Family.signOut(); drawFam(); };

  // ---- the version log: live from the family database, else this device's copy, else the copy built into the page
  function byVersionDesc(a, b) {
    var x = String(a.version).split('.').map(Number), y = String(b.version).split('.').map(Number), i;
    for (i = 0; i < 3; i++) { if ((x[i] || 0) !== (y[i] || 0)) return (y[i] || 0) - (x[i] || 0); }
    return 0;
  }
  function renderVersions(rows, source) {
    $('verSource').textContent = source;
    var ul = $('verList'); ul.innerHTML = '';
    rows.slice(0, 60).forEach(function (r) {
      var li = document.createElement('li'), b = document.createElement('b');
      b.textContent = r.version; li.appendChild(b);
      li.appendChild(document.createTextNode(' ' + (r.build || '') + ' · ' + (r.what_changed || r.what || '')));
      ul.appendChild(li);
    });
  }
  function loadVersions() {
    var cached = Store.get('versions', null);
    renderVersions(cached || BUNDLED_VERSIONS, cached ? 'Last copy on this device' : 'Built into this page');
    Family.listVersions().then(function (rows) {
      if (rows && rows.length) { rows.sort(byVersionDesc); Store.set('versions', rows); renderVersions(rows, 'Live from the family database'); }
    }).catch(function () { /* offline is not an error: the copy on screen stays */ });
  }

  $('vol').oninput = function () { Sing.settings.vol = +this.value; saveS(); Audio2.setVolume(Sing.settings.vol); };
  $('showErr').onclick = function () { Sing.settings.showErr = !Sing.settings.showErr; saveS(); drawSettings(); };

  // every settings panel folds away: header with ▸ (closed) or ▾ (open); closed by default on a small screen
  document.querySelectorAll('.panel').forEach(function (pn) {
    var head = pn.querySelector('.panelHead'); if (!head) return;
    var chev = document.createElement('span'); chev.className = 'chev'; chev.textContent = '▸'; head.appendChild(chev);
    pn.classList.toggle('closed', window.innerWidth < 700);
    chev.textContent = pn.classList.contains('closed') ? '▸' : '▾';
    head.addEventListener('click', function () { pn.classList.toggle('closed'); chev.textContent = pn.classList.contains('closed') ? '▸' : '▾'; });
  });
  window.addEventListener('resize', resize);
  window.addEventListener('pagehide', function () { Audio2.closeMic(); });

  rebuild(); resize(); drawErrs(); drawFam(); $('ver').textContent = Sing.version + ' · build ' + Sing.build;
  loadVersions(); syncNotes();
  if (Family.signedIn()) Family.pushVersions(BUNDLED_VERSIONS).catch(function (e) { Sing.err('Version log', e); });
  say('Listen first. Then press Record and sing with the bars.');

  // test hooks (used by the headless checks only)
  Sing.state = function () { return { recording: recording, playing: playing, counting: counting, trail: trail.length, take: !!take, song: cur.k, shift: cur.shift, notes: cur.notes.map(function (n) { return n.midi; }) }; };
  Sing.scoreTake = scoreTake;
  Sing.rebuild = rebuild;
})();
