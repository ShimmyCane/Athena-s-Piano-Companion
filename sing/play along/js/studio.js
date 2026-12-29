// Athena's studio: record a take from a MIDI keyboard, reshape it on a piano roll, play it back, and download it as a MIDI
// file. Notes are { midi, start, dur } in seconds (the same as the play along files). Kept on this device only (localStorage).
// Input goes through PlayMidi (midi.js); the recorder wraps its one input path, so every key is seen once.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var KEY = 'athena_studio_take', PXS = 90, ROW = 14, KEEP = 'athena_studio_undo';
  var COL = { note: '#ffd0b5', sel: '#ff9e8a', edge: '#2f2d3d', line: '#e7dfd0', c: '#b9ad98' };
  var st = { notes: [], bpm: 100, grid: 0.25, sel: -1, drag: null, rec: null, ctx: null, master: null, raf: 0, playing: false, t0: 0, endAt: 0, undo: null };
  var cv = $('roll'), g = cv.getContext('2d');

  function say(t) { $('msg').textContent = t || ''; }
  function beat() { return 60 / st.bpm; }
  function gridSec() { return st.grid > 0 ? st.grid * beat() : 0; }
  function snap(t) { var q = gridSec(); return Math.max(0, q ? Math.round(t / q) * q : t); }
  function lengthOf(notes) { var e = 0; notes.forEach(function (n) { e = Math.max(e, n.start + n.dur); }); return e; }

  // ---- keep the take on this device (one undo step)
  function save() { try { localStorage.setItem(KEY, JSON.stringify({ notes: st.notes, bpm: st.bpm, grid: st.grid })); } catch (e) { /* storage full or off */ } }
  function load() {
    try { var o = JSON.parse(localStorage.getItem(KEY) || 'null'); if (o && Array.isArray(o.notes)) { st.notes = o.notes; st.bpm = o.bpm || 100; st.grid = o.grid != null ? o.grid : 0.25; } } catch (e) { /* start empty */ }
    $('bpm').value = st.bpm; $('grid').value = String(st.grid);
  }
  function checkpoint() { st.undo = JSON.stringify(st.notes); $('undo').disabled = false; }
  $('undo').onclick = function () {
    if (st.undo === null) return;
    st.notes = JSON.parse(st.undo); st.undo = null; st.sel = -1; $('undo').disabled = true; $('del').disabled = true;
    save(); draw(); say('Undone.');
  };

  // ---- the keyboard: wrap PlayMidi's one input path so every key goes through the recorder as well
  function hookInput() {
    var PM = window.PlayMidi; if (!PM || PM._studioHooked) return;
    PM._studioHooked = true;
    var orig = PM._feed;
    PM._feed = function (d) {
      var before = PM.held.slice();
      orig.call(PM, d);
      if (!st.rec) return;
      var now = (performance.now() - st.rec.t0) / 1000, after = PM.held;
      after.forEach(function (n) { if (before.indexOf(n) < 0 && st.rec.open[n] === undefined) st.rec.open[n] = now; });
      before.forEach(function (n) { if (after.indexOf(n) < 0 && st.rec.open[n] !== undefined) closeNote(n, now); });
    };
  }
  // a take starts after the notes already there, so a second recording never lands on the first
  function closeNote(n, end) {
    var s = st.rec.open[n]; delete st.rec.open[n];
    if (end - s > 0.02) st.rec.notes.push({ midi: n, start: st.rec.offset + s, dur: end - s });
  }
  function recNow() { return (performance.now() - st.rec.t0) / 1000; }
  // the notes to draw: the take so far, plus what is recorded and still held (so they show as they are played)
  function viewNotes() {
    if (!st.rec) return st.notes;
    var now = recNow(), live = st.rec.notes.slice();
    Object.keys(st.rec.open).forEach(function (k) { live.push({ midi: +k, start: st.rec.offset + st.rec.open[k], dur: Math.max(0.05, now - st.rec.open[k]) }); });
    return st.notes.concat(live);
  }
  function recTick() {
    if (!st.rec) return;
    draw(st.rec.offset + recNow());
    $('count').textContent = 'Recording ' + Math.round(recNow()) + ' s';
    st.rec.raf = requestAnimationFrame(recTick);
  }
  $('connect').onclick = function () {
    if (!window.PlayMidi || !PlayMidi.supported) return say('This browser cannot read a MIDI keyboard. Chrome on a computer can.');
    hookInput();
    PlayMidi.connect().then(function (n) {
      $('dev').textContent = n ? 'Keyboard connected: ' + PlayMidi.inputs.map(function (i) { return i.name; }).join(', ') : 'No keyboard found. Plug it in, then press Connect again.';
    }).catch(function (e) { say(e.message || 'The keyboard could not be connected.'); });
  };

  $('rec').onclick = function () {
    if (st.rec) return stopRec();
    stopPlay(); hookInput();
    checkpoint();
    st.rec = { t0: performance.now(), open: {}, notes: [], offset: lengthOf(st.notes) };
    $('rec').textContent = '⏹ Stop recording'; say('Recording. The notes show as you play. Stop when you are done.');
    recTick();
  };
  function stopRec() {
    var r = st.rec, now = recNow();
    Object.keys(r.open).forEach(function (n) { closeNote(+n, now); });
    if (r.raf) cancelAnimationFrame(r.raf);
    st.rec = null;
    $('rec').textContent = '⏺ Record'; $('count').textContent = '';
    if (!r.notes.length) { say('Nothing was played. Undo brings back the old take.'); return; }
    st.notes = st.notes.concat(r.notes);
    st.notes.forEach(function (n) { n.start = Math.round(n.start * 1000) / 1000; });
    save(); draw(); say(r.notes.length + (r.notes.length === 1 ? ' note' : ' notes') + ' recorded. Reshape them here.');
  }

  // ---- playback (the page's own tones)
  function ensure() {
    if (!st.ctx) { var C = window.AudioContext || window.webkitAudioContext; st.ctx = new C(); st.master = st.ctx.createGain(); st.master.gain.value = 0.5; st.master.connect(st.ctx.destination); }
    if (st.ctx.state !== 'running') st.ctx.resume();
    return st.ctx;
  }
  function tone(t, hz, dur) {
    var o = st.ctx.createOscillator(), e = st.ctx.createGain();
    o.type = 'triangle'; o.frequency.value = hz;
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(0.35, t + 0.02);
    e.gain.setValueAtTime(0.35, t + Math.max(0.03, dur - 0.05)); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(e); e.connect(st.master); o.start(t); o.stop(t + dur + 0.05);
  }
  function stopPlay() {
    st.playing = false; if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0;
    if (st.ctx) { try { st.master.disconnect(); } catch (e) { /* gone */ } st.master = st.ctx.createGain(); st.master.gain.value = 0.5; st.master.connect(st.ctx.destination); }
    draw();
  }
  function play() {
    if (st.rec) stopRec();
    if (!st.notes.length) return say('Nothing to play yet. Record, or open a MIDI file.');
    stopPlay(); var c = ensure();
    st.t0 = c.currentTime + 0.1;
    st.notes.forEach(function (n) { tone(st.t0 + n.start, 440 * Math.pow(2, (n.midi - 69) / 12), n.dur); });
    st.endAt = st.t0 + lengthOf(st.notes) + 0.3; st.playing = true;
    tick();
  }
  function tick() {
    if (!st.playing) return;
    var now = st.ctx.currentTime;
    if (now > st.endAt) { stopPlay(); return; }
    draw(now - st.t0);
    st.raf = requestAnimationFrame(tick);
  }
  $('play').onclick = play;
  $('stop').onclick = function () { if (st.rec) stopRec(); stopPlay(); };

  // ---- the piano roll
  function range() {
    var lo = 60, hi = 72;
    viewNotes().forEach(function (n) { lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); });
    return { lo: Math.max(0, lo - 2), hi: Math.min(127, hi + 2) };
  }
  function layout() {
    var r = range(), end = Math.max(8, lengthOf(viewNotes()) + 2, st.rec ? st.rec.offset + recNow() + 2 : 0), W = Math.max(cv.parentNode.clientWidth - 8, end * PXS);
    var H = (r.hi - r.lo + 1) * ROW;
    var dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    cv.style.width = W + 'px'; cv.style.height = H + 'px';
    return { r: r, W: W, H: H, dpr: dpr };
  }
  function xOf(t) { return t * PXS; }
  function rowOf(m, L) { return (L.r.hi - m) * ROW; }
  function draw(now) {
    var L = layout(); g.setTransform(L.dpr, 0, 0, L.dpr, 0, 0); g.clearRect(0, 0, L.W, L.H);
    for (var m = L.r.lo; m <= L.r.hi; m++) {
      var y = rowOf(m, L);
      g.fillStyle = (m % 12 === 0) ? COL.c : (m % 12 === 2 || m % 12 === 4 || m % 12 === 5 || m % 12 === 7 || m % 12 === 9 || m % 12 === 11) ? '#fffdf7' : '#f4eee2';
      g.fillRect(0, y, L.W, ROW);
    }
    var q = gridSec();
    if (q > 0) { g.fillStyle = COL.line; for (var t = 0; xOf(t) < L.W; t += q) g.fillRect(xOf(t), 0, 1, L.H); }
    viewNotes().forEach(function (n, i) {
      var x = xOf(n.start), w = Math.max(4, xOf(n.dur) - 2), y = rowOf(n.midi, L) + 1;
      g.fillStyle = i === st.sel ? COL.sel : COL.note; g.fillRect(x, y, w, ROW - 2);
      g.strokeStyle = COL.edge; g.lineWidth = 1.5; g.strokeRect(x, y, w, ROW - 2);
    });
    if (now !== undefined && now >= 0) { g.fillStyle = COL.edge; g.fillRect(xOf(now), 0, 2, L.H); }
    if (st.rec) { g.fillStyle = 'rgba(255,158,138,.25)'; g.fillRect(0, 0, L.W, L.H); }
  }
  function hit(x, y) {
    var L = layout(), t = x / PXS, m = L.r.hi - Math.floor(y / ROW);
    for (var i = st.notes.length - 1; i >= 0; i--) {
      var n = st.notes[i];
      if (n.midi === m && t >= n.start && t <= n.start + n.dur) return { i: i, edge: (n.start + n.dur) * PXS - x < 10 };
    }
    return { i: -1, midi: m, t: t };
  }
  function pt(e) { var b = cv.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
  cv.addEventListener('pointerdown', function (e) {
    if (st.rec) return;
    var p = pt(e), h = hit(p.x, p.y);
    if (h.i >= 0) {
      st.sel = h.i; var n = st.notes[h.i];
      st.drag = { kind: h.edge ? 'len' : 'move', i: h.i, dt: p.x / PXS - n.start, before: JSON.stringify(st.notes) };
      if (!st.undo) checkpoint();
    } else {
      if (h.midi < 0 || h.midi > 127) return;
      checkpoint();
      var q = gridSec() || 0.25;
      st.notes.push({ midi: h.midi, start: snap(h.t), dur: q });
      st.sel = st.notes.length - 1;
      st.drag = { kind: 'move', i: st.sel, dt: 0 };
    }
    cv.setPointerCapture(e.pointerId); $('del').disabled = false; draw();
  });
  cv.addEventListener('pointermove', function (e) {
    if (!st.drag) return;
    var p = pt(e), n = st.notes[st.drag.i], L = layout();
    if (st.drag.kind === 'move') {
      n.start = snap(p.x / PXS - st.drag.dt);
      n.midi = Math.max(0, Math.min(127, L.r.hi - Math.floor(p.y / ROW)));
    } else {
      var end = snap(p.x / PXS); n.dur = Math.max(gridSec() || 0.05, end - n.start);
    }
    draw();
  });
  function endDrag() {
    if (!st.drag) return;
    st.drag = null; save(); draw();
  }
  cv.addEventListener('pointerup', endDrag);
  cv.addEventListener('pointercancel', endDrag);

  // ---- editing buttons
  function delSel() {
    if (st.sel < 0 || st.rec) return;
    checkpoint(); st.notes.splice(st.sel, 1); st.sel = -1; $('del').disabled = true; save(); draw(); say('Note deleted.');
  }
  $('del').onclick = delSel;
  document.addEventListener('keydown', function (e) {
    if ((e.key === 'Delete' || e.key === 'Backspace') && !/INPUT|SELECT|TEXTAREA/.test(document.activeElement.tagName)) { e.preventDefault(); delSel(); }
  });
  // Bake: every note onto the grid, short bits dropped, in time order. The baked take is what plays back and downloads.
  $('bake').onclick = function () {
    if (st.rec) return say('Stop recording first.');
    if (!st.notes.length) return say('Nothing to bake yet.');
    checkpoint();
    var q = gridSec() || 0.05;
    st.notes.forEach(function (n) { var end = snap(n.start + n.dur); n.start = snap(n.start); n.dur = Math.max(q, end - n.start); });
    st.notes = st.notes.filter(function (n) { return n.dur > 0.01; }).sort(function (a, b) { return a.start - b.start; });
    st.sel = -1; $('del').disabled = true; save(); draw();
    say('Baked: ' + st.notes.length + ' notes on the grid. Play back hears this take. Undo goes back.');
  };
  function octave(d) {
    if (!st.notes.length) return;
    checkpoint();
    st.notes.forEach(function (n) { n.midi = Math.max(0, Math.min(127, n.midi + d)); });
    save(); draw();
  }
  $('oUp').onclick = function () { octave(12); };
  $('oDown').onclick = function () { octave(-12); };
  $('clear').onclick = function () {
    if (!st.notes.length) return;
    checkpoint(); st.notes = []; st.sel = -1; $('del').disabled = true; save(); draw(); say('The take is cleared. Undo brings it back.');
  };
  $('bpm').onchange = function (e) { st.bpm = Math.max(30, Math.min(300, +e.target.value || 100)); e.target.value = st.bpm; save(); draw(); };
  $('grid').onchange = function (e) { st.grid = +e.target.value; save(); draw(); };

  // ---- MIDI file in and out
  function toSmf() { return st.notes.map(function (n) { return [n.midi, n.start, n.dur]; }); }
  $('save').onclick = function () {
    if (!st.notes.length) return say('Nothing to save yet.');
    var bytes = window.SmfWrite.write(toSmf(), st.bpm);
    var a = document.createElement('a'), d = new Date();
    a.href = URL.createObjectURL(new Blob([bytes], { type: 'audio/midi' }));
    a.download = 'athena-take-' + d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0') + '.mid';
    document.body.appendChild(a); a.click(); a.remove();
    say('Downloaded.');
  };
  $('load').onclick = function () { $('file').click(); };
  $('file').onchange = function (e) {
    var f = e.target.files && e.target.files[0]; if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var ev = window.Smf.parse(r.result), open = {}, notes = [], last = 0;
        ev.forEach(function (x) {
          last = Math.max(last, x.t);
          if (x.on) { if (open[x.note] !== undefined) notes.push({ midi: x.note, start: open[x.note], dur: x.t - open[x.note] }); open[x.note] = x.t; }
          else if (open[x.note] !== undefined) { notes.push({ midi: x.note, start: open[x.note], dur: x.t - open[x.note] }); delete open[x.note]; }
        });
        Object.keys(open).forEach(function (k) { notes.push({ midi: +k, start: open[k], dur: last + 0.5 - open[k] }); });
        notes = notes.filter(function (n) { return n.dur > 0.01; });
        if (!notes.length) throw new Error('No notes were found in it.');
        checkpoint(); st.notes = notes; st.sel = -1; $('del').disabled = true; save(); draw();
        say(notes.length + ' notes opened from ' + f.name + '. Reshape them here.');
      } catch (err) { say('This file could not be read. ' + (err.message || err)); }
      e.target.value = '';
    };
    r.readAsArrayBuffer(f);
  };

  window.addEventListener('resize', function () { draw(); });
  window.addEventListener('pagehide', function () { if (st.rec) stopRec(); });
  load(); draw();
  if (!st.notes.length) say('Connect the keyboard and press Record, or open a MIDI file.');
})();
