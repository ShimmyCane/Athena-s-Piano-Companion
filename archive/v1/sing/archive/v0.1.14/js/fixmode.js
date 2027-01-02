// Fix my voice: a screen of its own. Her last try as a red line, the target as dashed boxes. Tap a note, drag it up or down
// (pitch, in cents) or drag its right edge (length). Zoom with buttons or a two-finger pinch. Pure page code; talks to app.js through Sing.fix.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('fixCanvas'), c = cv.getContext('2d');
  var notes = [], sel = -1, drag = null, zoom = 1, pinch = null, pointers = {};
  var PAD = 12, T0 = -0.3, STEP = 5;                             // step: cents per snap

  function bounds() {
    var last = Sing.fix.lastTry(), end = 0, lo = 1e9, hi = -1e9;
    notes.forEach(function (n) {
      end = Math.max(end, n.start + n.dur);
      var m = n.midi + (n.cents || 0) / 100; lo = Math.min(lo, m); hi = Math.max(hi, m);
    });
    if (last && last.res && last.res.heard) end = Math.max(end, last.res.shift + (last.data.length / last.sr) - (last.res.shift));
    return { end: Math.max(end, 1), lo: Math.floor(lo) - 4, hi: Math.ceil(hi) + 4 };
  }
  function geom() {
    var b = bounds(), span = (b.end - T0) / zoom;
    return { b: b, pps: (cv.width - 2 * PAD) / span, w: cv.width, h: cv.height };
  }
  function X(g, t) { return PAD + (t - T0) * g.pps; }
  function Y(g, m) { return g.h - PAD - ((m - g.b.lo) / (g.b.hi - g.b.lo)) * (g.h - 2 * PAD); }
  function mid(n) { return n.midi + (n.cents || 0) / 100; }

  function draw() {
    var g = geom(); c.clearRect(0, 0, g.w, g.h);
    c.strokeStyle = 'rgba(58,51,64,0.12)'; c.lineWidth = 1;
    for (var m = g.b.lo; m <= g.b.hi; m++) { c.beginPath(); c.moveTo(PAD, Y(g, m)); c.lineTo(g.w - PAD, Y(g, m)); c.stroke(); }
    notes.forEach(function (n, k) {
      var x0 = X(g, n.start), x1 = X(g, n.start + n.dur), y = Y(g, mid(n));
      c.fillStyle = k === sel ? 'rgba(255,233,168,0.9)' : 'rgba(207,238,221,0.6)';
      c.setLineDash([8, 5]); c.lineWidth = k === sel ? 3.5 : 2.5; c.strokeStyle = '#3a3340';
      c.fillRect(x0, y - 9, x1 - x0, 18); c.strokeRect(x0, y - 9, x1 - x0, 18); c.setLineDash([]);
      c.fillStyle = '#3a3340'; c.font = '13px sans-serif'; c.fillText(Pitch.name(mid(n)) + ' ' + Math.round(n.cents || 0) + '¢', x0 + 4, y - 12);
      if (k === sel) { c.fillStyle = '#3a3340'; c.fillRect(x1 - 4, y - 9, 6, 18); }   // the length handle
    });
    var last = Sing.fix.lastTry();
    if (last && last.res && last.res.heard) {                     // her try: red dots, aligned to the first note
      c.fillStyle = '#c0392b';
      last.res.frames.forEach(function (f) { if (!f.f) return; var m = Pitch.hzToMidi(f.f); if (m < g.b.lo || m > g.b.hi) return; c.beginPath(); c.arc(X(g, f.t - last.res.shift), Y(g, m), 3.5, 0, 6.3); c.fill(); });
    }
    readout();
  }
  function readout() {
    var r = $('fixReadout');
    if (sel < 0 || !notes[sel]) { r.textContent = 'Tap a note to select it. Drag it up or down to change its pitch; drag its right edge to change its length.'; return; }
    var n = notes[sel];
    r.textContent = 'Note ' + (sel + 1) + ': ' + Pitch.name(mid(n)) + ', ' + (Math.round((n.cents || 0) * 10) / 10) + ' cents from the set note, length ' + (Math.round(n.dur * 100) / 100) + ' s';
  }
  function hit(g, px, py) {
    var best = -1, bestD = 1e9;
    notes.forEach(function (n, k) {
      var x0 = X(g, n.start), x1 = X(g, n.start + n.dur), y = Y(g, mid(n));
      if (px >= x0 - 8 && px <= x1 + 8 && Math.abs(py - y) <= 20) { var d = Math.abs(py - y) + Math.abs(px - x1) * 0.2; if (d < bestD) { bestD = d; best = k; } }
    });
    return best;
  }
  function local(e) { var r = cv.getBoundingClientRect(); return { x: (e.clientX - r.left) * cv.width / r.width, y: (e.clientY - r.top) * cv.height / r.height }; }

  cv.addEventListener('pointerdown', function (e) {
    cv.setPointerCapture(e.pointerId); pointers[e.pointerId] = local(e);
    if (Object.keys(pointers).length === 2) { var p = Object.values(pointers); pinch = { d: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), z: zoom }; drag = null; return; }
    var g = geom(), p = local(e), k = hit(g, p.x, p.y);
    if (k < 0) { sel = -1; draw(); return; }
    sel = k; var n = notes[k], x1 = X(g, n.start + n.dur);
    drag = { k: k, mode: Math.abs(p.x - x1) < 14 ? 'len' : 'pitch', x: p.x, y: p.y, cents: n.cents || 0, dur: n.dur };
    draw();
  });
  cv.addEventListener('pointermove', function (e) {
    if (pointers[e.pointerId]) pointers[e.pointerId] = local(e);
    if (pinch && Object.keys(pointers).length === 2) {
      var p = Object.values(pointers), d = Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y);
      zoom = Math.max(1, Math.min(8, pinch.z * d / pinch.d)); draw(); return;
    }
    if (!drag) return;
    var g = geom(), q = local(e), n = notes[drag.k];
    if (drag.mode === 'pitch') {
      var pxPerCent = (g.h - 2 * PAD) / ((g.b.hi - g.b.lo) * 100);
      n.cents = Math.round((drag.cents + (drag.y - q.y) / pxPerCent) / STEP) * STEP;
    } else {
      n.dur = Math.max(0.2, Math.round((drag.dur + (q.x - drag.x) / g.pps) * 20) / 20);
    }
    draw();
  });
  function endPointer(e) { delete pointers[e.pointerId]; if (Object.keys(pointers).length < 2) pinch = null; drag = null; }
  cv.addEventListener('pointerup', endPointer); cv.addEventListener('pointercancel', endPointer);

  $('fixZoomIn').onclick = function () { zoom = Math.min(8, zoom * 1.5); draw(); };
  $('fixZoomOut').onclick = function () { zoom = Math.max(1, zoom / 1.5); draw(); };
  $('fixPlay').onclick = function () { Sing.fix.playLine(copy()); };
  $('fixPlayHer').onclick = function () { Sing.fix.playTake(copy()); };
  $('fixSave').onclick = function () { Sing.fix.save(copy()); $('fixMsg2').textContent = 'Saved. Sing the line again to match it.'; };
  $('fixBack').onclick = function () { Sing.fix.clear(); load(); $('fixMsg2').textContent = 'Back to the set line.'; };
  function copy() { return notes.map(function (n) { return { midi: n.midi, start: n.start, dur: n.dur, cents: Math.round(n.cents || 0) }; }); }

  function load() {
    var t = Sing.fix.target();
    notes = t.notes.map(function (n) { return { midi: n.midi, start: n.start, dur: n.dur, cents: n.cents || 0 }; });
    sel = -1; zoom = 1; draw();
  }
  Sing.fix.redraw = function (reload) { if (reload) load(); else draw(); };
  // The playback sweep: a line that moves across the picture at the same speed as the sound (Hum trail's sweep, from Rhythm Sticks).
  var ph = null, phTimer = null;
  Sing.fix.playhead = function (t0, axisStart, dur) {
    ph = { t0: t0, a0: axisStart, dur: dur };
    clearInterval(phTimer);
    phTimer = setInterval(function () {
      var t = Sing.fix.now() - ph.t0;
      if (t > ph.dur + 0.3) { clearInterval(phTimer); ph = null; draw(); return; }
      drawWithSweep(ph.a0 + Math.max(0, t));
    }, 40);
  };
  function drawWithSweep(a) {
    draw();
    var g = geom(), x = X(g, a);
    c.strokeStyle = '#3a3340'; c.globalAlpha = 0.6; c.lineWidth = 3; c.setLineDash([6, 8]);
    c.beginPath(); c.moveTo(x, 0); c.lineTo(x, g.h); c.stroke(); c.setLineDash([]); c.globalAlpha = 1;
  }
})();
