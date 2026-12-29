// Athena's play along: the falling rain, the hit line, the judging, the tones, the song strip and free play. Its own engine.
// Time: song time t is 0 at the first note. Notes fall for FALL seconds before they reach the hit line.
// A four-beat count comes first; the rain starts at the end of it. Listen plays the tones; Sing judges the voice;
// Free play follows what the mic hears (the piano) and keeps it as a tune to listen to or sing against.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var Take = window.Take;                                        // js/take.js: a sung run as notes over time
  var FALL, COUNT_BEATS = 4, HOLD = 0.15, FREE_MAX = 90;         // FALL: 4 beats, so the rain slows and speeds with the tempo; FREE_MAX: a free play stops after this
  var P = window.PlayAlong = { version: '0.1.26', build: '2026-12-17-10', tint: '#fafcff', errors: [] };
  var KEY = 'playalong_settings';
  var S = { song: 0, vol: 70, guide: false, showErr: false, bpm: 100, sens: 5, midi: false, chords: true, freeMax: 300, delay: 0, midiDevice: '', style: 'rain', lyrics: false, duet: false, watchSound: true };
  try { S = Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}')); } catch (e) { /* defaults */ }
  S.bpm = Math.max(50, Math.min(140, +S.bpm || 100));
  S.sens = Math.max(1, Math.min(10, +S.sens || 5));
  S.chords = S.chords !== false;
  S.freeMax = [300, 900].indexOf(+S.freeMax) >= 0 ? +S.freeMax : 300;      // the limit of a free play: 5 minutes, or 15
  // the input: the MIDI keyboard when it is chosen and connected, otherwise the microphone
  function midiOn() { return !!S.midi && (PlayMidi.status === 'connected' || PlayMidi.status === 'virtual'); }
  // the notes sounding now: every held key, or the chord the microphone hears
  // single notes: only one note at a time (the latest key from a keyboard, the strongest sound from the mic)
  function inputNotes() {
    var a = midiOn() ? PlayMidi.notes() : PlayVoice.chord();
    if (S.chords || !a.length) return a;
    return [midiOn() ? a[a.length - 1] : a[0]];
  }
  // mic sensitivity: 1 hears only loud sounds, 10 hears quiet ones too
  function setSens(v) {
    S.sens = v;
    PlayVoice.gate = 0.02 * Math.pow(0.05, (v - 1) / 9);     // loudness below which the mic hears nothing
    PlayVoice.minClar = 0.9 - 0.015 * (v - 1);                 // how steady a pitch must be to count
  }
  setSens(S.sens);
  function saveS() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* this page only */ } }

  // ---- errors, always logged, shown only when asked (lesson P2)
  P.err = function (where, e) { P.errors.push(new Date().toTimeString().slice(0, 8) + ' ' + where + ': ' + (e && e.message || e)); drawErrs(); };
  function drawErrs() { $('errs').textContent = S.showErr ? (P.errors.join('\n') || 'No errors.') : ''; }
  window.addEventListener('error', function (ev) { P.err('page', ev.error || ev.message); });
  window.addEventListener('unhandledrejection', function (ev) { P.err('promise', ev.reason); });

  var BEAT, CUSTOM_KEY = 'playalong_custom';
  function setBeat(b) { BEAT = b; FALL = 4 * BEAT; }
  setBeat(60 / S.bpm);
  var freeTune = null;                                           // my free play: kept in memory only, like her voice track
  // the tunes: the built-in list, then the file the singer loaded (if any), then my free play (if any)
  // ---- the save file: js/savefile.js (pure, tested in node). Version 1: a tune or a take, notes in seconds.
  // Version 2: a sung run (kind "run"): the notes, her pitch track and the hit states. See research/09 midi devices and save format.md.
  function toSaveFile(tune) {
    var u = tune.secs ? 1 : BEAT, take = tune === freeTune;
    return PlaySave.tune({ name: tune.name, kind: take ? 'take' : 'tune', source: take ? 'free-play' : 'tune', bpm: S.bpm,
      notes: tune.notes.map(function (n) { return [n[0], n[1] * u, n[2] * u]; }) });
  }
  function fromSaveFile(obj) { return PlaySave.parse(obj); }
  // a sung run: the notes it was judged against, her pitch track and the hit states, as version 2 (no audio)
  function saveRun() {
    if (!lastRun || !lastRun.runNotes) { say('Sing a tune first, then save your run.'); return; }
    var tn = allTunes()[lastRun.tune] || allTunes()[0];
    var f = PlaySave.run({ name: tn.name + ' (sung)', bpm: lastRun.bpm, notes: lastRun.runNotes, track: lastRun.track, states: lastRun.states });
    var blob = new Blob([PlaySave.text(f)], { type: 'application/json' }), url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = (f.name.replace(/[^\w\- ]+/g, '').trim() || 'run') + '.athena.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    say('Saved your sung run, ' + f.track.length + ' readings. Load it with "Load a file of notes", then Replay.');
  }
  // a loaded sung run: its notes become the song (kept as "My file"), and its track and states are the last run, so Replay plays it
  function restoreRun(sf) {
    localStorage.setItem(CUSTOM_KEY, JSON.stringify({ name: sf.name, notes: sf.notes, secs: true }));
    stop(true);
    S.song = PlayTunes.LIST.length; saveS();                       // the custom tune comes right after the built-in list
    lastRun = { track: sf.track.map(function (q) { return { t: q[0], ms: q[1] }; }), states: sf.states || sf.notes.map(function () { return null; }),
      hits: sf.states ? sf.states.filter(function (s) { return s === 'hit'; }).length : 0, of: sf.notes.length, tune: S.song, heard: [],
      runNotes: sf.notes, bpm: sf.bpm || S.bpm };
    loadSong(); draw(); drawSettings();
    $('replay').disabled = false;
    say('Loaded your sung run (' + sf.track.length + ' readings). Press Replay to watch it.');
  }
  function saveTune() {
    var tune = allTunes()[S.song] || allTunes()[0], f = toSaveFile(tune);
    var blob = new Blob([JSON.stringify(f, null, 1)], { type: 'application/json' }), url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = (f.name.replace(/[^\w\- ]+/g, '').trim() || 'tune') + '.athena.json';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    say('Saved "' + f.name + '". Load it again with "Load a file of notes".');
  }
  // Export MIDI: the current tune or take as a Standard MIDI File (format 1). Seconds first, as the save file does; the file's tempo is the Speed.
  function exportMidi() {
    var tune = allTunes()[S.song] || allTunes()[0], u = tune.secs ? 1 : BEAT;
    var name = String(tune.name || 'My tune').slice(0, 60);
    var notes = tune.notes.map(function (n) { return [n[0], n[1] * u, n[2] * u]; });
    var blob = new Blob([window.SmfWrite.write(notes, S.bpm)], { type: 'audio/midi' }), url = URL.createObjectURL(blob);
    var a = document.createElement('a'); a.href = url; a.download = (name.replace(/[^\w\- ]+/g, '').trim() || 'tune') + '.mid';
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    say('Exported "' + name + '" as a MIDI file at ' + S.bpm + ' beats a minute.');
  }
  function customTune() { try { var c0 = JSON.parse(localStorage.getItem(CUSTOM_KEY) || 'null'); return c0 && c0.notes ? c0 : null; } catch (e) { return null; } }
  function allTunes() { var list = PlayTunes.LIST.slice(), c0 = customTune(); if (c0) list.push(c0); if (freeTune) list.push(freeTune); return list; }
  var notes = [], end = 0, lo = 60, hi = 72;
  // the pitch view: vSpan semitones from vLo; the singer pans it left and right to see other pitches
  var vLo = 36, vSpan = 24;
  function clampV(v) { return Math.max(24, Math.min(108 - vSpan, v)); }
  function fitView() { vSpan = Math.max(24, Math.round(hi - lo)); vLo = clampV(lo); }
  function loadSong() {
    var all = allTunes(), t0 = all[S.song] || all[0], u = t0.secs ? 1 : BEAT;
    wordsNow = t0.words || null;
    notes = t0.notes.map(function (n) { return { midi: n[0], start: n[1] * u, dur: n[2] * u, end: (n[1] + n[2]) * u, good: 0, near: 0, state: null }; });
    // a tune is one line: a note lasts until the next starts, and at least half a second (longer when the tempo is slower).
    // A gap longer than that is a rest. My free play keeps the gaps it was played with.
    if (t0 !== freeTune && !t0.secs) {
      var minLen = 0.5 * 100 / S.bpm;
      notes.forEach(function (n, i) {
        var nxt = notes[i + 1] ? notes[i + 1].start : null, e;
        if (nxt !== null && nxt - n.end < minLen) e = Math.max(n.end, nxt);
        else e = Math.max(n.end, n.start + minLen);
        if (nxt !== null) e = Math.min(e, Math.max(n.end, nxt));
        n.end = e; n.dur = e - n.start;
      });
    }
    end = 0; lo = 1e9; hi = -1e9;
    notes.forEach(function (n) { end = Math.max(end, n.end); lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); });
    lo -= 3; hi += 3;
    fitView();
  }

  // ---- the picture
  var cv = $('rain'), c = cv.getContext('2d'), W = 0, H = 0, dpr = 1;
  var HIT_RATIO = 0.62, TOPPAD = 96;                              // TOPPAD: the strip covers the top; notes come in below it
  function resize() { dpr = window.devicePixelRatio || 1; W = window.innerWidth; H = window.innerHeight; cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); c.setTransform(dpr, 0, 0, dpr, 0, 0); draw(); }
  function hitY() { return H * HIT_RATIO; }
  function pps() { return (hitY() - TOPPAD) / FALL; }            // pixels per second: a note enters at TOPPAD, FALL seconds before the line
  function laneW() { return (W - 60) / vSpan; }                    // average width per semitone (used for panning)
  var WHITE_IDX = [0, -1, 1, -1, 2, 3, -1, 4, -1, 5, -1, 6], LOWER_W = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
  function xc(m) { m = Math.round(m); var pc = ((m % 12) + 12) % 12, base = Math.floor(m / 12) * 7; return WHITE_IDX[pc] >= 0 ? base + WHITE_IDX[pc] + 0.5 : base + LOWER_W[pc] + 1; }
  function isBlack(m) { return WHITE_IDX[((Math.round(m) % 12) + 12) % 12] < 0; }
  function viewU0() { var f = Math.floor(vLo); return xc(f) - 0.5 + (vLo - f); }
  function uW() { return (W - 60) / (xc(Math.ceil(vLo + vSpan)) + 0.5 - viewU0()); }   // width of one white key
  function xOf(m) { return 30 + (xc(m) - viewU0()) * uW(); }
  function wOf(m) { return (isBlack(m) ? 0.6 : 1) * uW() * 0.94; }
  // the keyboard under the hit line: the same spacing as a piano; the keys you play light up
  var KEY_Y = 52, KEY_H = 50, KEY_HB = 30;
  function drawKeyboard(hy, lit) {
    var y = hy + KEY_Y, u = uW(), m0 = Math.floor(vLo) - 1, m1 = Math.ceil(vLo + vSpan) + 1, m;
    c.lineWidth = 2.5; c.strokeStyle = '#2f2d3d';
    for (m = m0; m <= m1; m++) { if (isBlack(m)) continue; var x = xOf(m) - u / 2; c.fillStyle = lit[m] || '#fffdf7'; c.fillRect(x, y, u, KEY_H); c.strokeRect(x, y, u, KEY_H); }
    for (m = m0; m <= m1; m++) { if (!isBlack(m)) continue; var bw = u * 0.6, bx = xOf(m) - bw / 2; c.fillStyle = lit[m] || '#2f2d3d'; c.fillRect(bx, y, bw, KEY_HB); c.strokeRect(bx, y, bw, KEY_HB); }
  }

  var SOLFA = ['Do', 'Di', 'Re', 'Ri', 'Mi', 'Fa', 'Fi', 'Sol', 'Si', 'La', 'Li', 'Ti'];
  function solfa(m) { return SOLFA[((Math.round(m) % 12) + 12) % 12]; }
  var BAND = ['#ffd0b5', '#c6ecd9', '#bfe3f5', '#dcc9f0', '#ffe08a'];
  var COLOUR = { hit: '#3aa86a', close: '#e8a33d', miss: '#ff7f6b' };
  var texts = [];                                                // floating words at the hit line
  // keyboard delay: the input is judged this many milliseconds later than it arrives (a device adds lag)
  var inBuf = [];
  function judgedInput(tt) { for (var i = inBuf.length - 1; i >= 0; i--) if (inBuf[i].t <= tt) return inBuf[i].ps; return []; }
  var phase = 'idle', t = -FALL, T0 = 0, mode = 'listen', heardMidi = null, countLeft = 0;
  // her pitch track for the last run (kept in memory only, never saved as audio), and the best hit count per tune
  var track = [], lastRun = null, BEST_KEY = 'playalong_best';
  var heard = [], openSegs = [], lastHeardLen = -1, lastFreeSay = -10;                  // heard: the notes the mic registers, whether or not she is singing
  function bestFor(k) { try { return (JSON.parse(localStorage.getItem(BEST_KEY) || '{}'))[k] || null; } catch (e) { return null; } }
  function saveBest(k, hits, total) {
    var b = {}; try { b = JSON.parse(localStorage.getItem(BEST_KEY) || '{}'); } catch (e) { b = {}; }
    if (!b[k] || hits > b[k].hits) b[k] = { hits: hits, of: total };
    try { localStorage.setItem(BEST_KEY, JSON.stringify(b)); } catch (e) { /* this page only */ }
  }

  // the note on the line: its name (G3), green when on time; sparks on each hit; the recording taken out
  var NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
  function noteName(m) { m = Math.round(m); return NOTE_NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); }
  var glow = [], sparks = [], sparkLoop = false, takeOut = null;
  function sparkTick() {
    sparks.forEach(function (sp) { sp.x += sp.vx / 60; sp.y += sp.vy / 60; sp.vy += 240 / 60; sp.life -= 1 / 60; });
    sparks = sparks.filter(function (sp) { return sp.life > 0; });
    draw();
    if (sparks.length) requestAnimationFrame(sparkTick); else sparkLoop = false;
  }
  function burst(midi, colour) {
    var x = xOf(midi), y = hitY();
    for (var i = 0; i < 16; i++) {
      var a = Math.PI * 2 * i / 16 + Math.random() * 0.3, v = 120 + Math.random() * 140;
      sparks.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.7, colour: colour });
    }
    if (!sparkLoop) { sparkLoop = true; requestAnimationFrame(sparkTick); }
  }
  function outLoop() { draw(); if (takeOut) requestAnimationFrame(outLoop); }

  // ---- watch: Athena's singing, in a chosen style. Nothing is judged; the song plays as a guide.
  var wordsNow = null;
  function liveNow() { return heard.concat(liveOpen()); }
  // the sung notes so far: the mic's (watch, sing) or her last run (watch my take)
  var takeSegs = [];
  function sungNow() { return mode === 'take' ? Take.upTo(takeSegs, t) : liveNow(); }
  function drawWatch(style) {
    var hy2 = hitY(), loop = Math.max(1, end), i;
    if (style === 'orbit') {
      var cx = W / 2, cy = H * 0.4, R = Math.min(W, H) * 0.26;
      function at(tt, m) { var a = -Math.PI / 2 + 2 * Math.PI * (((tt % loop) + loop) % loop) / loop, rr = R * (0.7 + 0.6 * (m - lo) / Math.max(1, hi - lo)); return [cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]; }
      c.strokeStyle = 'rgba(47,45,61,0.18)'; c.lineWidth = 10; c.beginPath(); c.arc(cx, cy, R, 0, 6.3); c.stroke();
      notes.forEach(function (n, k) { var p = at(n.start, n.midi); c.beginPath(); c.arc(p[0], p[1], 15, 0, 6.3); c.fillStyle = BAND[k % BAND.length]; c.strokeStyle = '#2f2d3d'; c.lineWidth = 3; c.fill(); c.stroke(); });
      sungNow().forEach(function (h) { var p = at(h.start, h.midi); c.beginPath(); c.arc(p[0], p[1], 6, 0, 6.3); c.fillStyle = 'rgba(47,45,61,0.75)'; c.fill(); });
      var q = at(t, heardMidi != null ? heardMidi : (lo + hi) / 2);   // the dot travels round with the time; its height is her pitch now
      c.beginPath(); c.arc(q[0], q[1], 13, 0, 6.3); c.fillStyle = '#ff7f6b'; c.strokeStyle = '#2f2d3d'; c.lineWidth = 3; c.fill(); c.stroke();
    } else if (style === 'ribbon') {
      var x0 = W * 0.28, pxs = W * 0.4;
      function X2(tt) { return x0 + (tt - t) * pxs; }
      function Y2(m) { return TOPPAD + 40 + (1 - (m - lo) / Math.max(1, hi - lo)) * (hy2 - TOPPAD - 80); }
      function seg(a, b, m, w, col) { c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.beginPath(); c.moveTo(X2(a), Y2(m)); c.lineTo(X2(b), Y2(m)); c.stroke(); }
      notes.forEach(function (n, k) { if (X2(n.end) < 0 || X2(n.start) > W) return; seg(n.start, n.end, n.midi, 26, '#2f2d3d'); seg(n.start, n.end, n.midi, 20, BAND[k % BAND.length]); });
      sungNow().forEach(function (h) { if (X2(h.end) < 0 || X2(h.start) > W) return; seg(h.start, h.end, h.midi, 9, 'rgba(47,45,61,0.8)'); });
      c.strokeStyle = '#2f2d3d'; c.lineWidth = 4; c.beginPath(); c.moveTo(x0, TOPPAD + 20); c.lineTo(x0, hy2 + 10); c.stroke();
    } else if (style === 'bloom') {
      var by = H * 0.45, bx = function (m) { return 30 + (m - lo) / Math.max(1, hi - lo) * (W - 60); };
      notes.forEach(function (n, k) {
        var age = t - n.start, x = bx(n.midi);
        c.beginPath(); c.arc(x, by, 14, 0, 6.3); c.strokeStyle = 'rgba(47,45,61,0.25)'; c.lineWidth = 3; c.stroke();
        if (age >= 0 && age <= 1.5) { c.globalAlpha = 1 - age / 1.5; c.beginPath(); c.arc(x, by, 14 + age * 110, 0, 6.3); c.fillStyle = BAND[k % BAND.length]; c.fill(); c.globalAlpha = 1; }
      });
      sungNow().forEach(function (h) { var age = t - h.start; if (age < 0 || age > 1.5) return; c.globalAlpha = 1 - age / 1.5; c.beginPath(); c.arc(bx(h.midi), by + 90, 12 + age * 80, 0, 6.3); c.fillStyle = 'rgba(47,45,61,0.8)'; c.fill(); c.globalAlpha = 1; });
    }
    // the words, when lyrics are on: the one being sung is larger
    if (S.lyrics && wordsNow && (mode === 'watch' || mode === 'take')) {
      var cur = -1; for (i = 0; i < notes.length; i++) if (notes[i].start <= t) cur = i;
      var from = Math.max(0, cur - 2), to = Math.min(wordsNow.length - 1, cur + 3), xs = W / 2, step = Math.min(120, (W - 40) / 5);
      c.textAlign = 'center';
      for (i = from; i <= to; i++) {
        var isNow = i === cur, px = xs + (i - cur) * step;
        c.font = (isNow ? '800 30px' : '600 20px') + ' "Quicksand", system-ui, sans-serif';
        c.fillStyle = isNow ? '#2f2d3d' : 'rgba(47,45,61,0.45)';
        c.fillText(wordsNow[i], px, TOPPAD + 24);
      }
      c.textAlign = 'left';
    }
  }
  function draw() {
    if (!W) return;
    c.clearRect(0, 0, W, H);
    var g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, P.tint); g.addColorStop(1, '#fffdf7');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
    if ((mode === 'watch' || mode === 'take') && S.style !== 'rain') { drawWatch(S.style); return; }
    // lanes, one per semitone in view
    c.strokeStyle = 'rgba(47,45,61,0.10)'; c.lineWidth = 1;
    for (var m = Math.floor(vLo); m <= vLo + vSpan; m++) { c.beginPath(); c.moveTo(xOf(m), 0); c.lineTo(xOf(m), H); c.stroke(); }
    var pp = pps(), hy = hitY();
    // the tune's notes, falling (not in free play, which shows only the piano)
    if (mode !== 'free') notes.forEach(function (n, k) {
      var top = hy - (n.end - t) * pp, bot = hy - (n.start - t) * pp;     // the end is the higher edge, the start the lower
      if (bot < TOPPAD || top > H) return;
      var fl = Math.max(0.05, Math.min(1, (bot - TOPPAD) / 60)), cx0 = xOf(n.midi);   // flips in as it enters from the top
      c.save(); c.translate(cx0, 0); c.scale(fl, 1); c.translate(-cx0, 0);
      c.fillStyle = n.state ? COLOUR[n.state] : BAND[k % BAND.length];
      c.strokeStyle = '#2f2d3d'; c.lineWidth = 3.5;
      c.beginPath(); c.roundRect ? c.roundRect(xOf(n.midi) - wOf(n.midi) / 2, top, wOf(n.midi), Math.max(10, bot - top), 14) : c.rect(xOf(n.midi) - wOf(n.midi) / 2, top, wOf(n.midi), bot - top); c.fill(); c.stroke();
      c.fillStyle = '#2f2d3d'; c.font = '700 15px "Quicksand", system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(solfa(n.midi), xOf(n.midi), Math.max(top, 0) + 20); c.textAlign = 'left';
      c.restore();
    });
    // free play is a reverse waterfall: each note starts at the hit line and rises, growing while it sounds
    if (mode === 'free') heard.concat(liveOpen()).forEach(function (h) {
      var top = hy - (t - h.start) * pp, bot = Math.min(hy, hy - (t - h.end) * pp);
      if (bot < TOPPAD || top > hy) return;
      c.fillStyle = 'rgba(255,127,107,0.75)'; c.strokeStyle = '#2f2d3d'; c.lineWidth = 2.5;
      c.beginPath(); c.roundRect ? c.roundRect(xOf(h.midi) - wOf(h.midi) / 2, Math.max(top, TOPPAD), wOf(h.midi), Math.max(8, bot - Math.max(top, TOPPAD)), 10) : c.rect(xOf(h.midi) - wOf(h.midi) / 2, top, wOf(h.midi), bot - top); c.fill(); c.stroke();
    });
    // the cascade follows the mic in a sing run: what it hears falls as dark bars, growing while the sound lasts
    if (mode === 'sing' || mode === 'take') sungNow().forEach(function (h) {
      var top = hy - (h.end - t) * pp, bot = hy - (h.start - t) * pp;
      if (bot < TOPPAD || top > H) return;
      c.fillStyle = 'rgba(47,45,61,0.55)'; c.strokeStyle = '#2f2d3d'; c.lineWidth = 2.5;
      c.beginPath(); c.roundRect ? c.roundRect(xOf(h.midi) - wOf(h.midi) / 2, top, wOf(h.midi), Math.max(8, bot - top), 10) : c.rect(xOf(h.midi) - wOf(h.midi) / 2, top, wOf(h.midi), bot - top); c.fill(); c.stroke();
    });
    if (takeOut) {
      var age = (performance.now() - takeOut.start) / 700;
      if (age >= 1) takeOut = null;
      else {
        var kk = 1 - age; c.globalAlpha = kk;
        takeOut.list.forEach(function (h) {
          var top2 = hy - (takeOut.t - h.start) * pp, bot2 = Math.min(hy, hy - (takeOut.t - h.end) * pp);
          top2 = hy + (top2 - hy) * kk; bot2 = hy + (bot2 - hy) * kk;
          if (bot2 < TOPPAD || top2 > hy) return;
          c.fillStyle = 'rgba(255,127,107,0.75)'; c.strokeStyle = '#2f2d3d'; c.lineWidth = 2.5;
          c.beginPath(); c.roundRect ? c.roundRect(xOf(h.midi) - wOf(h.midi) / 2, top2, wOf(h.midi), Math.max(4, bot2 - top2), 10) : c.rect(xOf(h.midi) - wOf(h.midi) / 2, top2, wOf(h.midi), bot2 - top2); c.fill(); c.stroke();
        });
        c.globalAlpha = 1;
      }
    }
    // the hit line
    c.strokeStyle = '#2f2d3d'; c.lineWidth = 5; c.beginPath(); c.moveTo(20, hy); c.lineTo(W - 20, hy); c.stroke();
    // the voice now, as a dot on the line
    var lit = {};
    notes.forEach(function (n) { if (mode !== 'free' && t >= n.start && t <= n.end) lit[Math.round(n.midi)] = '#ffe08a'; });
    glow.forEach(function (g) { lit[g.midi] = g.colour; });
    drawKeyboard(hy, lit);
    if (mode === 'sing' && phase === 'play') glow.forEach(function (g) {
      var gx = xOf(g.midi), black = isBlack(g.midi);
      c.fillStyle = black ? '#fffdf7' : '#2f2d3d'; c.font = '800 22px "Quicksand", system-ui, sans-serif'; c.textAlign = 'center';
      c.fillText(NOTE_NAMES[((g.midi % 12) + 12) % 12], gx, hy + KEY_Y + (black ? KEY_HB - 8 : KEY_H - 14)); c.textAlign = 'left';
    });
    sparks.forEach(function (sp) { c.globalAlpha = Math.max(0, sp.life / 0.7); c.beginPath(); c.arc(sp.x, sp.y, 5, 0, 6.3); c.fillStyle = sp.colour; c.fill(); });
    c.globalAlpha = 1;
    // replay: her pitch as she sang it, drawn up to now (every note of a chord)
    if (mode === 'replay' && phase === 'play' && lastRun) {
      c.fillStyle = '#2f2d3d';
      lastRun.track.forEach(function (q) {
        if (q.t > t || !q.ms) return;
        var y = hy - (q.t - t) * pp;
        q.ms.forEach(function (mi) { c.beginPath(); c.arc(xOf(mi), y, 5, 0, 6.3); c.fill(); });
      });
    }
    // floating words
    texts = texts.filter(function (w) { return w.age < 1; });
    texts.forEach(function (w) { w.age += 1 / 60; c.globalAlpha = Math.max(0, 1 - w.age); c.fillStyle = COLOUR[w.kind]; c.font = '800 22px "Quicksand", system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(w.txt, xOf(w.midi), hy - 26 - w.age * 40); c.textAlign = 'left'; c.globalAlpha = 1; });
    // the count before the rain
    if (phase === 'count' && countLeft > 0) { c.beginPath(); c.arc(W / 2, H * 0.4, 70, 0, 6.3); c.fillStyle = '#ffe08a'; c.fill(); c.strokeStyle = '#2f2d3d'; c.lineWidth = 3.5; c.stroke(); c.fillStyle = '#2f2d3d'; c.font = '700 72px "Quicksand", system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(String(countLeft), W / 2, H * 0.4 + 4); c.textAlign = 'left'; c.textBaseline = 'alphabetic'; }
  }

  function takeReady() { return !!lastRun && lastRun.tune === S.song; }
  function say(s) { var m = $('msg'); m.textContent = s || ''; m.hidden = !s; }
  function setBtns() {
    var running = phase !== 'idle';
    $('listen').classList.toggle('on', running && mode === 'listen');
    $('sing').classList.toggle('on', running && mode === 'sing');
    $('watch').classList.toggle('on', running && mode === 'watch');
    $('takeBtn').classList.toggle('on', running && mode === 'take');
    $('takeBtn').disabled = !takeReady();
    $('freeBtn').textContent = running && mode === 'free' ? '⏹ Stop free play' : '🎹 Free';
    $('freeBtn').classList.toggle('on', running && mode === 'free');
  }

  // ---- the tones (made in the page)
  var out = null, tones = [];
  function outNode() { var c2 = PlayVoice.ensure(); if (!out) { out = c2.createGain(); out.connect(c2.destination); } out.gain.value = S.vol / 100; return out; }
  function tone(at, midi, dur, level) {
    var c2 = PlayVoice.ensure(), o = c2.createOscillator(), g = c2.createGain(), f = 440 * Math.pow(2, (midi - 69) / 12), lv = level || 0.3;
    o.type = 'triangle'; o.frequency.value = f;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(lv, at + 0.03);
    g.gain.setValueAtTime(lv, at + Math.max(0.04, dur - 0.1)); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(outNode()); o.start(at); o.stop(at + dur + 0.05); tones.push(o);
  }
  function stopTones() { tones.forEach(function (o) { try { o.stop(); } catch (e) { /* already stopped */ } }); tones = []; }

  // ---- the game loop: song time from the audio clock, so the tones and the rain agree
  var raf = 0, lastNow = 0;
  function frame() {
    raf = requestAnimationFrame(frame);
    var c2 = PlayVoice.ensure(), now = c2.currentTime, dt = Math.max(0, Math.min(0.1, now - lastNow));
    lastNow = now;
    if (phase === 'count') {
      var untilRain = T0 - FALL - now;                             // seconds until the rain starts
      countLeft = Math.max(1, Math.ceil(untilRain / BEAT));
      if (untilRain <= 0) { phase = 'play'; say(mode === 'sing' ? 'Sing as they reach the line.' : mode === 'watch' ? 'Watch Athena sing.' : mode === 'take' ? 'Watching her take. Nothing is judged.' : mode === 'free' ? 'Play. Stop keeps it.' : mode === 'replay' ? 'Replaying your run.' : 'Listen and watch.'); }
    }
    // whenever the mic is on (sing or free play), every steady pitch it hears is registered, even before the rain
    var ps = [], pIn = [];
    if (mode === 'sing' || mode === 'free' || mode === 'watch') {
      ps = inputNotes();
      heardMidi = ps.length ? ps[0] : null;
      inBuf.push({ t: now - T0, ps: ps }); if (inBuf.length > 300) inBuf.shift();
      var tDel = now - T0 - S.delay / 1000; pIn = judgedInput(tDel);
      heardStep(tDel, pIn);
      if (mode === 'free' && phase === 'play' && t - lastFreeSay >= 1) {
        lastFreeSay = t;
        say(heard.length ? 'Recording: ' + heard.length + (heard.length === 1 ? ' note' : ' notes') + '. Stop keeps it.' : t > 4 ? 'Play closer, or turn up the volume.' : 'Play the piano.');
      }
    }
    if (phase === 'play') {
      t = now - T0;
      if (mode === 'sing') judge(dt, pIn);
      if (mode === 'take') { var sn = Take.at(takeSegs, t); heardMidi = sn.length ? sn[0] : null; }
      var tm = $('timer'); tm.hidden = !(mode === 'sing' || mode === 'free'); if (!tm.hidden) tm.textContent = Math.max(0, t).toFixed(1) + ' s';
      if (mode === 'free') { if (t > S.freeMax) { stop(false); return; } }
      else if (t > end + HOLD + 0.5) return finish();
    } else if (phase === 'count') {
      t = -FALL - 1;                                               // no rain yet
    }
    draw();
  }
  // each steady pitch becomes one heard note once it lasts at least 80 ms; it ends after 120 ms of silence. Several can sound at once.
  // a heard note may carry the velocity it was played with (a keyboard only); judging does not use it
  function heardStep(tt, arr) {
    arr.forEach(function (m) { var o = openSegs.find(function (x) { return x.midi === m; }); if (o) { o.last = tt; o.vel = velOf(m) || o.vel; } else openSegs.push({ midi: m, start: tt, last: tt, vel: velOf(m) }); });
    openSegs = openSegs.filter(function (o) { if (arr.indexOf(o.midi) >= 0) return true; if (tt - o.last > 0.12) { closeOne(o); return false; } return true; });
  }
  function velOf(m) { return midiOn() ? PlayMidi.velocity(m) : 0; }
  function closeOne(o) { if (o.last - o.start >= 0.08) heard.push({ start: o.start, end: o.last, midi: o.midi, vel: o.vel || undefined }); }
  function closeSeg() { openSegs.forEach(closeOne); openSegs = []; }
  function liveOpen() { return openSegs.filter(function (o) { return o.last - o.start >= 0.08; }).map(function (o) { return { start: o.start, end: o.last, midi: o.midi, vel: o.vel || undefined }; }); }
  // is a sounding note the target's pitch (within tol cents, any octave)?
  function inTune(m, target, tol) { var d = (m - target) * 100; d = ((d + 600) % 1200 + 1200) % 1200 - 600; return Math.abs(d) < tol; }
  // judge the playing against each note on the line: a note is hit when one of the notes sounding is its pitch
  function judge(dt, ps) {
    heardMidi = ps.length ? ps[0] : null;
    track.push({ t: t, ms: ps.slice() });
    var due = notes.filter(function (n) { return t >= n.start - 0.05 && t <= n.end + 0.05; });
    glow = ps.map(function (m) {
      var ok = due.some(function (n) { return inTune(m, n.midi, 50); }), near = due.some(function (n) { return inTune(m, n.midi, 150); });
      return { midi: m, colour: ok ? '#3aa86a' : near ? '#e8a33d' : '#2f2d3d' };
    });
    notes.forEach(function (n) {
      if (n.state) return;
      if (t >= n.start && t <= n.end) {
        if (ps.some(function (m) { return inTune(m, n.midi, 50); })) n.good += dt;
        else if (ps.some(function (m) { return inTune(m, n.midi, 150); })) n.near += dt;
      }
      if (t > n.end + HOLD && n.state === null) {
        var k = n.good >= 0.5 * n.dur ? 'hit' : n.near >= 0.5 * n.dur ? 'close' : 'miss';
        n.state = k;
        if (k !== 'miss') burst(n.midi, COLOUR[k]);
        texts.push({ txt: k === 'hit' ? 'Hit!' : k === 'close' ? 'Close' : 'Miss', kind: k, midi: n.midi, age: 0 });
      }
    });
  }
  function finish() {
    var wasMode = mode;
    stop(false);
    if (wasMode === 'replay') { say('That was your run. Press Sing to try again.'); return; }
    if (wasMode === 'take') { say('That was her take. Press Watch my take to see it again.'); return; }
    if (wasMode === 'watch') { say('That was the song. Press Watch to see it again.'); return; }
    if (wasMode !== 'sing') { say(''); return; }
    closeSeg();
    var hits = notes.filter(function (n) { return n.state === 'hit'; }).length, close = notes.filter(function (n) { return n.state === 'close'; }).length;
    lastRun = { track: track.slice(), states: notes.map(function (n) { return n.state; }), hits: hits, of: notes.length, tune: S.song, heard: heard.slice(),
      runNotes: notes.map(function (n) { return [n.midi, n.start, n.dur]; }), bpm: S.bpm };
    saveBest(S.song, hits, notes.length);
    var best = bestFor(S.song);
    say('You hit ' + hits + ' of ' + notes.length + ' notes' + (close ? ', and ' + close + ' were close' : '') + '. The mic heard ' + heard.length + (heard.length === 1 ? ' note' : ' notes') + '. Best for this tune: ' + best.hits + ' of ' + best.of + '. Replay shows your run.');
    $('replay').disabled = false;
    setBtns();
    $('saveRun').disabled = false;
  }
  // free play stops: what the mic heard from the piano becomes "My free play", a tune to listen to or sing against
  function saveFree() {
    closeSeg();
    // a note already sounding when the rain starts begins at 0
    var list = heard.map(function (h) { return { midi: h.midi, s: Math.max(0, h.start), e: h.end }; }).filter(function (h) { return h.e - h.s >= 0.08; }).map(function (h) {
      return [h.midi, +h.s.toFixed(3), +(h.e - h.s).toFixed(3)];
    });
    if (!list.length) { say('Nothing was heard from the piano. Try again closer to it.'); return; }
    takeOut = { t: t, list: heard.slice(), start: performance.now() };
    heard = []; mode = 'listen'; t = -FALL; requestAnimationFrame(outLoop);
    freeTune = { name: 'My free play', notes: list, secs: true };
    S.song = allTunes().length - 1; saveS(); lastRun = null; $('replay').disabled = true;
    loadSong(); draw(); drawSettings();
    say('Kept ' + list.length + (list.length === 1 ? ' note' : ' notes') + ' as "My free play". Listen replays them; Sing lets you sing against them.');
  }

  // Start a run: 'listen' plays the tones and the rain; 'sing' judges the voice; 'free' records the piano;
  // 'replay' plays the last sung run back: the rain, the notes with their hits, her pitch as a soft tone.
  function start(m) {
    if ((m === 'replay' || m === 'take') && !takeReady()) { say(m === 'take' ? 'Sing this tune first, then watch your take.' : 'Sing this tune first, then replay it.'); return; }
    stop(true);
    PlayVoice.ensure();
    loadSong(); mode = m; heardMidi = null; texts = []; track = []; heard = []; openSegs = []; lastHeardLen = -1; lastFreeSay = -10;
    takeSegs = m === 'take' ? Take.segments(lastRun.track) : [];
    notes.forEach(function (n, k) { n.good = 0; n.near = 0; n.state = m === 'replay' || m === 'take' ? lastRun.states[k] : null; });
    var go = function () {
      var now = PlayVoice.ensure().currentTime;
      T0 = now + COUNT_BEATS * BEAT + FALL;                        // song time 0 is the first note; the rain starts at the end of the count
      phase = 'count'; lastNow = now; countLeft = COUNT_BEATS; setBtns(); say(m === 'free' ? 'Get ready to play' : m === 'replay' ? 'Replaying your run' : m === 'take' ? 'Get ready to watch her take' : 'Get ready');
      if (m !== 'free' && (m === 'listen' || m === 'replay' || m === 'watch' || m === 'take' || S.guide)) notes.forEach(function (n) { tone(T0 + n.start, n.midi, n.dur); });
      // piano duet (optional): a triad an octave below each note, in Listen, Sing and Watch (not free play or replay)
      if (S.duet && (m === 'listen' || m === 'sing' || m === 'watch')) PlayDuet.parts(notes).forEach(function (p) { tone(T0 + p.start, p.midi, p.dur, 0.12); });
      if (m === 'replay' || (m === 'take' && S.watchSound)) playTrack(T0);
      cancelAnimationFrame(raf); raf = requestAnimationFrame(frame);
    };
    if ((m === 'sing' || m === 'free' || m === 'watch') && !midiOn()) {
      PlayVoice.openMic().then(go, function (e) { P.err('Microphone', e); say('The microphone is blocked or busy. Allow it, then try again.'); phase = 'idle'; setBtns(); });
    } else go();
  }
  function stop(quiet) {
    var wasFree = phase !== 'idle' && mode === 'free';
    phase = 'idle'; cancelAnimationFrame(raf); stopTones(); heardMidi = null; glow = []; setBtns(); $('timer').hidden = true;
    if (wasFree) saveFree();
    if (!quiet) draw();
  }

  // her pitch as soft sine notes: runs of the same pitch, played at the same times as the rain
  function playTrack(at) {
    Take.segments(lastRun.track).forEach(function (sg) { sineTone(at + sg.start, sg.midi, sg.end - sg.start); });
  }
  function sineTone(at, midi, dur) {
    var c2 = PlayVoice.ensure(), o = c2.createOscillator(), g = c2.createGain();
    o.type = 'sine'; o.frequency.value = 440 * Math.pow(2, (midi - 69) / 12);
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(0.15, at + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, at + dur);
    o.connect(g); g.connect(outNode()); o.start(at); o.stop(at + dur + 0.05); tones.push(o);
  }

  // ---- the picture can be panned: drag sideways, or scroll sideways, to see other pitches
  // Drag or scroll: sideways pans the pitches; up and down, while idle, moves through the song before you play it
  var panX = null, panY = null;
  function idleTo(v) { t = Math.max(-FALL, Math.min(end + 1, v)); draw(); }
  cv.addEventListener('pointerdown', function (ev) { panX = ev.clientX; panY = ev.clientY; });
  cv.addEventListener('pointermove', function (ev) {
    if (panX == null) return;
    var dx = ev.clientX - panX, dy = ev.clientY - panY;
    panX = ev.clientX; panY = ev.clientY;
    if (Math.abs(dx) >= 2) vLo = clampV(vLo - dx / laneW());
    if (phase === 'idle' && Math.abs(dy) >= 2) idleTo(t + dy / pps());   // the notes follow the finger
    draw();
  });
  function endPan() { panX = null; panY = null; }
  cv.addEventListener('pointerup', endPan); cv.addEventListener('pointercancel', endPan);
  cv.addEventListener('wheel', function (ev) {
    ev.preventDefault();
    if (ev.deltaX) vLo = clampV(vLo + ev.deltaX / laneW());
    if (phase === 'idle' && ev.deltaY) idleTo(t + ev.deltaY / pps());   // scroll down looks ahead, as a finger drag down does
    draw();
  }, { passive: false });

  $('listen').onclick = function () { start('listen'); };
  $('sing').onclick = function () { start('sing'); };
  $('watch').onclick = function () { start('watch'); };
  $('takeBtn').onclick = function () { start('take'); };
  $('replay').onclick = function () { start('replay'); };
  $('stop').onclick = function () { var was = mode; stop(false); if (was !== 'free') say('Stopped.'); };
  $('freeBtn').onclick = function () {
    if (phase !== 'idle' && mode === 'free') { stop(false); return; }
    start('free'); $('drawer').hidden = true;
  };
  $('gear').onclick = function () { $('drawer').hidden = false; drawSettings(); };
  $('close').onclick = function () { $('drawer').hidden = true; };

  function drawSettings() {
    var box = $('songs'); box.innerHTML = '';
    allTunes().forEach(function (tn, k) {
      var b = document.createElement('button'); b.type = 'button'; b.className = 'songCard' + (k === S.song ? ' on' : ''); b.textContent = tn.name;
      b.onclick = function () { S.song = k; saveS(); stop(false); lastRun = null; $('replay').disabled = true; loadSong(); draw(); drawSettings(); };
      box.appendChild(b);
    });
    $('forget').hidden = !customTune();
    $('saveRun').disabled = !(lastRun && lastRun.runNotes);
    $('chords').checked = !!S.chords; $('freeLen').value = String(S.freeMax);
    $('playPiano').disabled = $('playWithPiano').disabled = !freeTune;
    $('useMidi').checked = !!S.midi;
    $('watchStyle').value = S.style; $('lyrics').checked = !!S.lyrics; $('watchSound').checked = S.watchSound !== false;
    $('delay').value = S.delay; $('delayVal').textContent = 'Keyboard delay ' + S.delay + ' ms';
    var dev = $('midiDevice'); dev.innerHTML = '';
    PlayMidi.inputs.forEach(function (inp) { var o = document.createElement('option'); o.value = inp.id; o.textContent = inp.name || 'MIDI device'; dev.appendChild(o); });
    dev.value = S.midiDevice || (PlayMidi.inputs[0] && PlayMidi.inputs[0].id) || '';
    dev.parentElement.hidden = PlayMidi.inputs.length < 2;
    PlayMidi.chooseInput(PlayMidi.inputs.length > 1 ? dev.value : null);
    $('outMidi').checked = !!S.outMidi; PlayMidi.outOn = !!S.outMidi;
    var sel = $('audioOut'), keep = sel.value;
    PlayMidi.audioOutputs().then(function (list) {
      sel.innerHTML = '<option value="">This device (default)</option>';
      list.forEach(function (d) { var o = document.createElement('option'); o.value = d.deviceId; o.textContent = d.label || 'Audio output'; sel.appendChild(o); });
      sel.value = keep;
    }, function () { /* the list is not available here */ });
    sel.disabled = !PlayMidi.canChooseAudioOutput();
    $('audioOutHint').textContent = PlayMidi.canChooseAudioOutput() ? 'Headphones: choose them here, if the browser lists them.' : 'This browser cannot choose the audio output. Headphones are used if the phone or computer sends sound to them.';
    drawMidiState();
    $('sens').value = S.sens; $('sensVal').textContent = 'Mic sensitivity ' + S.sens + ' of 10';
    $('bpm').value = S.bpm; $('bpmVal').textContent = S.bpm + ' beats a minute';
    $('guide').checked = !!S.guide;
    $('duet').checked = !!S.duet;
    $('vol').value = S.vol;
    $('showErr').textContent = S.showErr ? 'Show errors: on' : 'Show errors: off';
    $('ver').textContent = P.version + ' · build ' + P.build; drawErrs();
  }
  // tempo: slower or faster; the tones, the count and the rain all follow it
  $('bpm').oninput = function () {
    stop(true); S.bpm = +this.value; setBeat(60 / S.bpm); saveS();
    lastRun = null; $('replay').disabled = true;
    loadSong(); draw(); setBtns(); $('bpmVal').textContent = S.bpm + ' beats a minute';
  };
  // free play: the piano recording can be played back, or sung against
  function playPianoTune(m) {
    if (!freeTune) return;
    stop(true); S.song = allTunes().length - 1; saveS(); lastRun = null; $('replay').disabled = true;
    $('drawer').hidden = true; start(m);
  }
  $('playPiano').onclick = function () { playPianoTune('listen'); };
  $('playWithPiano').onclick = function () { playPianoTune('sing'); };
  $('chords').onchange = function () { S.chords = this.checked; saveS(); };
  $('freeLen').onchange = function () { S.freeMax = +this.value; saveS(); };
  // output: MIDI to a synth, or sound from this device; and the audio output (headphones)
  // the MIDI settings line: the device, and "pedal down" while the sustain pedal is held; the test pedal button follows the pedal
  function drawMidiState() {
    $('midiState').textContent = (!PlayMidi.supported ? 'This browser cannot read MIDI. iPhone and iPad Safari cannot.' : PlayMidi.status === 'connected' ? 'MIDI device: ' + (PlayMidi.name || 'connected') : 'No MIDI device found yet. Plug the keyboard in with the adapter, then press Check.') + (PlayMidi.pedalDown ? ' Sustain pedal: pedal down.' : '');
    $('pedalTest').classList.toggle('on', !!PlayMidi.pedalDown);
  }
  PlayMidi.onpedal = drawMidiState;
  $('pedalTest').onclick = function () { PlayMidi.virtualPedal(!PlayMidi.pedalDown); };
  $('outMidi').onchange = function () { S.outMidi = this.checked; PlayMidi.outOn = this.checked; saveS(); };
  $('audioOut').onchange = function () {
    PlayVoice.ensure();
    PlayMidi.chooseAudioOutput(this.value).then(function () { say('Audio output changed.'); }, function (e) { P.err('Audio output', e); say(e.message); });
  };
  // the test device: on-screen keys and MIDI files go through the same input as a keyboard
  document.querySelectorAll('.vkey[data-note]').forEach(function (b) {
    var n = +b.getAttribute('data-note');
    function down(ev) { ev.preventDefault(); PlayVoice.ensure(); b.classList.add('on'); PlayMidi.virtualDown(n); }
    function up() { if (!b.classList.contains('on')) return; b.classList.remove('on'); PlayMidi.virtualUp(n); }
    b.addEventListener('pointerdown', down); b.addEventListener('pointerup', up); b.addEventListener('pointercancel', up); b.addEventListener('pointerleave', up);
  });
  $('midiFile').onchange = function () {
    var f = this.files && this.files[0]; this.value = ''; if (!f) return;
    PlayVoice.ensure();
    f.arrayBuffer().then(function (buf) { var len = PlayMidi.playFile(buf); say('Playing ' + f.name + ' (' + Math.round(len) + ' seconds) as a keyboard would.'); })
      .catch(function (e) { P.err('MIDI file', e); say('That file did not load: ' + e.message); });
  };
  $('stopFile').onclick = function () { PlayMidi.stopFile(); say('File stopped.'); };
  // notes for improvement: kept on the device; sent to the family database (page "play along") when signed in
  var PF_KEY = 'playalong_notes';
  function pfLoad() { try { return JSON.parse(localStorage.getItem(PF_KEY) || '[]'); } catch (e) { return []; } }
  function pfStore(v) { try { localStorage.setItem(PF_KEY, JSON.stringify(v)); } catch (e) { /* this page only */ } }
  var pfNotes = pfLoad();
  function pfDraw() {
    var on = Family.signedIn();
    $('pfForm').hidden = on; $('pfOut').hidden = !on;
    $('pfState').textContent = on ? 'Signed in. Notes go to the family database.' : 'Notes are saved on this device. Sign in to send them to the family database.';
  }
  function pfSync() {
    var pending = pfNotes.filter(function (n) { return !n.synced; });
    if (!Family.signedIn()) { $('pfNoteState').textContent = pending.length ? pending.length + ' note(s) waiting on this device.' : ''; return Promise.resolve(); }
    if (!pending.length) { $('pfNoteState').textContent = 'All notes are in the family database.'; return Promise.resolve(); }
    return Family.pushNotes(pending).then(function () {
      pending.forEach(function (n) { n.synced = true; }); pfStore(pfNotes);
      $('pfNoteState').textContent = 'Sent to the family database.';
    }).catch(function (e) { P.err('Notes', e); $('pfNoteState').textContent = 'Saved on this device; not sent yet: ' + e.message; });
  }
  $('pfSave').onclick = function () {
    var t = $('pfText').value.trim();
    if (!t) { $('pfNoteState').textContent = 'Write what should change first.'; return; }
    var at = Date.now();
    pfNotes.push({ id: 'pa-' + at, text: t, where: 'play along', v: P.version, done: false, at: at, synced: false });
    pfStore(pfNotes); $('pfText').value = ''; pfSync();
  };
  $('pfIn').onclick = function () {
    var em = $('pfEmail').value.trim(), pw = $('pfPass').value;
    if (!em || !pw) { $('pfState').textContent = 'Type the family email and password.'; return; }
    $('pfState').textContent = 'Signing in…';
    Family.signIn(em, pw).then(function () { $('pfPass').value = ''; pfDraw(); pfSync(); })
      .catch(function (e) { P.err('Sign-in', e); $('pfState').textContent = 'Sign-in did not work: ' + e.message; });
  };
  $('pfOut').onclick = function () { Family.signOut(); pfDraw(); };
  pfDraw(); pfSync();
  var tapRun = null;
  function tapFinish() {
    var offs = tapRun.taps.map(function (tt, i) { return tt - tapRun.beats[i]; }).sort(function (a, b) { return a - b; });
    var med = offs.length ? offs[offs.length >> 1] : 0;
    tapRun = null;
    S.delay = Math.max(-100, Math.min(400, Math.round(med * 1000 / 10) * 10)); saveS(); drawSettings();
    say('Keyboard delay set to ' + S.delay + ' ms.');
  }
  function tapHit() {
    if (!tapRun) return;
    tapRun.taps.push(PlayVoice.ensure().currentTime);
    if (tapRun.taps.length >= tapRun.beats.length) tapFinish();
  }
  $('tapTest').onclick = function () {
    if (tapRun) return;
    var c2 = PlayVoice.ensure(), t0 = c2.currentTime + 0.5, beats = [];
    for (var k = 0; k < 8; k++) { beats.push(t0 + k * 0.6); tone(t0 + k * 0.6, 84, 0.1); }
    tapRun = { beats: beats, taps: [] };
    say('Tap on each beat, or press a key on the beat. Eight beats.');
  };
  $('tapHit').onpointerdown = function (ev) { ev.preventDefault(); tapHit(); };
  PlayMidi.onNoteOn = function () { tapHit(); };
  $('watchStyle').onchange = function () { S.style = this.value; saveS(); draw(); };
  $('lyrics').onchange = function () { S.lyrics = this.checked; saveS(); draw(); };
  $('watchSound').onchange = function () { S.watchSound = this.checked; saveS(); };
  $('delay').oninput = function () { S.delay = +this.value; saveS(); $('delayVal').textContent = 'Keyboard delay ' + S.delay + ' ms'; };
  $('midiDevice').onchange = function () { S.midiDevice = this.value; PlayMidi.chooseInput(this.value); saveS(); };
  $('midiCheck').onclick = function () {
    $('midiState').textContent = 'Looking for a MIDI device…';
    PlayMidi.connect().then(function (n) { drawSettings(); say(n ? 'MIDI device found. Turn on "Use MIDI input" to play with it.' : 'No MIDI device found. Check the adapter and the cable.'); }, function (e) { P.err('MIDI', e); $('midiState').textContent = e.message; });
  };
  $('useMidi').onchange = function () { S.midi = this.checked; saveS(); drawSettings(); };
  // A keyboard this browser was already allowed to use is found on its own, with no press. The first allow still needs the Check button.
  if (PlayMidi.supported && navigator.permissions && navigator.permissions.query) {
    navigator.permissions.query({ name: 'midi', sysex: false }).then(function (p) {
      if (p.state === 'granted') PlayMidi.connect().then(drawSettings, function () { /* no keyboard: the Check button says so */ });
    }, function () { /* this browser does not ask about MIDI permission: use the Check button */ });
  }
  PlayMidi.onchange = drawSettings;
  $('sens').oninput = function () { setSens(+this.value); saveS(); $('sensVal').textContent = 'Mic sensitivity ' + S.sens + ' of 10'; };
  $('guide').onchange = function () { S.guide = this.checked; saveS(); };
  $('duet').onchange = function () { S.duet = this.checked; saveS(); };
  // a file of notes: [[midi 36-96, start in beats, length in beats], ...] or { "notes": [...] }, up to 64 notes. Stays on this device.
  $('pick').onchange = function () {
    var file = this.files && this.files[0]; this.value = ''; if (!file) return;
    file.text().then(function (txt) {
      var obj = JSON.parse(txt), name, stored;
      if (obj && obj.format === PlaySave.FORMAT) {
        var sf = fromSaveFile(obj);
        if (sf.kind === 'run') { restoreRun(sf); return; }
        name = sf.name; stored = { name: name, notes: sf.notes, secs: true };
      } else {
        var arr = obj && obj.notes ? obj.notes : obj;
        if (!Array.isArray(arr) || arr.length < 1 || arr.length > 64) throw new Error('The file needs between 1 and 64 notes.');
        var parsed = arr.map(function (n, i) {
          if (!Array.isArray(n) || n.length < 3 || !Number.isInteger(n[0]) || n[0] < 36 || n[0] > 96 || !(n[1] >= 0) || !(n[2] > 0 && n[2] <= 16)) {
            throw new Error('Note ' + (i + 1) + ' should be [midi 36 to 96, start beat, length in beats].');
          }
          return [n[0], n[1], n[2]];
        });
        name = 'My file: ' + file.name.replace(/\.json$/i, '').slice(0, 30);
        stored = { name: name, notes: parsed };
      }
      localStorage.setItem(CUSTOM_KEY, JSON.stringify(stored));
      S.song = allTunes().length - 1; saveS(); stop(true); lastRun = null; $('replay').disabled = true;
      loadSong(); draw(); drawSettings();
      say('Loaded ' + stored.notes.length + ' notes. Press Sing, and the rain falls from your file.');
    }).catch(function (e) { P.err('File', e); say('That file did not load: ' + e.message); });
  };
  $('saveTune').onclick = saveTune;
  $('saveRun').onclick = saveRun;
  $('exportMidi').onclick = exportMidi;
  $('forget').onclick = function () {
    localStorage.removeItem(CUSTOM_KEY); S.song = 0; saveS(); stop(true); lastRun = null; $('replay').disabled = true;
    loadSong(); draw(); drawSettings(); say('Your file is forgotten.');
  };
  $('vol').oninput = function () { S.vol = +this.value; saveS(); if (out) out.gain.value = S.vol / 100; };
  $('showErr').onclick = function () { S.showErr = !S.showErr; saveS(); drawSettings(); };

  // every settings panel has a header that folds its body (▸ closed, ▾ open); closed by default on a small screen
  document.querySelectorAll('.panel').forEach(function (pn) {
    var head = pn.querySelector('.panelHead'); if (!head) return;
    var chev = document.createElement('span'); chev.className = 'chev'; chev.textContent = '▸'; head.appendChild(chev);
    pn.classList.toggle('closed', (window.innerWidth < 700 && !pn.hasAttribute('data-open')) || pn.hasAttribute('data-closed'));
    chev.textContent = pn.classList.contains('closed') ? '▸' : '▾';
    head.addEventListener('click', function () { pn.classList.toggle('closed'); chev.textContent = pn.classList.contains('closed') ? '▸' : '▾'; });
  });
  window.addEventListener('resize', resize);
  window.addEventListener('pagehide', function () { stop(true); PlayVoice.closeMic(); });
  loadSong(); resize(); drawErrs(); setBtns(); say('Listen first, then press Sing and sing the notes as they reach the line.');
  P.state = function () { return { phase: phase, mode: mode, notes: notes.map(function (n) { return n.state; }), t: t, vLo: vLo, vSpan: vSpan, heard: heard.length, free: !!freeTune, starts: notes.map(function (n) { return +n.start.toFixed(2); }), ends: notes.map(function (n) { return +n.end.toFixed(2); }) }; };
})();
