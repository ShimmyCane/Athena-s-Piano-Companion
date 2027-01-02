// Practise a song from a MIDI file on this device. The tune is the top line of the file (at each moment, the highest note
// sounding), so a piano part with the tune on top works best. Listen plays it; Sing it counts in, records the microphone,
// and shows her pitch against each note. The file and the recording stay in the page: nothing is saved or uploaded.
// Uses Pitch (js/pitch.js) and Smf (play along/js/smf.js). Own code.
(function () {
  'use strict';
  var $ = function (id) { return document.getElementById(id); };
  var BEAT = 0.6;                     // seconds per beat at 100 beats a minute (as in the sing along songs)
  var MID = 62;                       // a new file is moved so its middle sits near D4
  var HOP = 1024;
  var COL = { ok: '#3fae74', near: '#f0b429', off: '#ff6f59', none: '#b9b5c4', bar: '#ffd0b5' };
  var WORKLET = 'class P extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(2048);this.n=0}' +
    'process(i){var x=i[0]&&i[0][0];if(!x)return true;for(var k=0;k<x.length;k++){this.b[this.n++]=x[k];' +
    'if(this.n===2048){this.port.postMessage(this.b.slice(0));this.n=0}}return true}}registerProcessor("pc-tap",P)';

  var st = { song: null, shift: 0, speed: 1, ctx: null, master: null, node: null, stream: null,
    mode: '', chunks: [], capturing: false, playing: false, start: 0, t0: 0, endAt: 0, raf: 0, frames: null, res: null };
  var cv = $('roll'), g = cv.getContext('2d');

  function say(text) { var m = $('msg'); m.textContent = text; m.hidden = !text; }
  function fold(c) { return ((c + 600) % 1200 + 1200) % 1200 - 600; }   // a singer an octave off still counts
  function median(a) { if (!a.length) return 0; var b = a.slice().sort(function (p, q) { return p - q; }), n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; }
  function clampShift(k) { return Math.max(-24, Math.min(24, k)); }

  // ---- the file -> the tune (skyline: the top note sounding at each moment; short bits dropped)
  function melodyFrom(events) {
    var open = {}, ivs = [], last = 0;
    events.forEach(function (e) {
      last = Math.max(last, e.t);
      if (e.on) { if (open[e.note] !== undefined) ivs.push({ midi: e.note, start: open[e.note], end: e.t }); open[e.note] = e.t; }
      else if (open[e.note] !== undefined) { ivs.push({ midi: e.note, start: open[e.note], end: e.t }); delete open[e.note]; }
    });
    Object.keys(open).forEach(function (k) { ivs.push({ midi: +k, start: open[k], end: last + 0.5 }); });
    ivs = ivs.filter(function (v) { return v.end > v.start; });
    var cuts = [];
    ivs.forEach(function (v) { cuts.push(v.start, v.end); });
    cuts.sort(function (a, b) { return a - b; });
    var segs = [];
    for (var i = 0; i + 1 < cuts.length; i++) {
      var a = cuts[i], b = cuts[i + 1], top = null;
      if (b - a < 1e-6) continue;
      ivs.forEach(function (v) { if (v.start <= a + 1e-6 && v.end >= b - 1e-6 && (top === null || v.midi > top)) top = v.midi; });
      if (top === null) continue;
      var s = segs[segs.length - 1];
      if (s && s.midi === top && Math.abs(s.start + s.dur - a) < 1e-6) s.dur += b - a;
      else segs.push({ midi: top, start: a, dur: b - a });
    }
    return segs.filter(function (s) { return s.dur >= 0.06; });
  }

  function setSong(name, notes) {
    var lo = 1e9, hi = -1e9, len = 0;
    notes.forEach(function (n) { lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); len = Math.max(len, n.start + n.dur); });
    st.song = { name: name, notes: notes, lo: lo, hi: hi, len: len };
    st.shift = clampShift(Math.round(MID - (lo + hi) / 2));
    st.frames = null; st.res = null;
    $('songName').textContent = name;
    $('song').hidden = false;
    showInfo(); draw(null);
  }
  function showInfo() {
    var s = st.song; if (!s) return;
    $('songInfo').textContent = s.notes.length + ' notes · about ' + Math.round(s.len / st.speed) + ' seconds at this speed · sung from ' +
      Pitch.name(s.lo + st.shift) + ' to ' + Pitch.name(s.hi + st.shift);
    $('shiftVal').textContent = (st.shift > 0 ? '+' : '') + st.shift + ' keys';
  }
  function loadFile(file) {
    var r = new FileReader();
    r.onload = function () {
      try {
        var notes = melodyFrom(Smf.parse(r.result));
        if (!notes.length) throw new Error('No notes were found in it.');
        stopAll(); setSong(file.name.replace(/\.(mid|midi)$/i, ''), notes); say('');
      } catch (e) { say('This file could not be read. ' + (e.message || e)); }
    };
    r.onerror = function () { say('This file could not be opened.'); };
    r.readAsArrayBuffer(file);
  }

  // ---- sound made in the page (no audio files)
  function ensureCtx() {
    if (!st.ctx) {
      var C = window.AudioContext || window.webkitAudioContext;
      st.ctx = new C(); st.master = st.ctx.createGain(); st.master.gain.value = 0.5; st.master.connect(st.ctx.destination);
    }
    if (st.ctx.state !== 'running') st.ctx.resume();
    return st.ctx;
  }
  function hush() {                                   // silences what is scheduled: a fresh output gain (as in the sing along app)
    if (!st.ctx) return;
    try { st.master.disconnect(); } catch (e) { /* already gone */ }
    st.master = st.ctx.createGain(); st.master.gain.value = 0.5; st.master.connect(st.ctx.destination);
  }
  function tone(t, hz, dur, peak) {
    var o = st.ctx.createOscillator(), e = st.ctx.createGain(), p = peak || 0.35;
    o.type = 'triangle'; o.frequency.value = hz;
    e.gain.setValueAtTime(0.0001, t); e.gain.exponentialRampToValueAtTime(p, t + 0.02);
    e.gain.setValueAtTime(p, t + Math.max(0.03, dur - 0.05)); e.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(e); e.connect(st.master); o.start(t); o.stop(t + dur + 0.05);
  }

  // ---- the microphone (processing off: singing, not speech; one request per visit, as in the sing along app)
  function onAudio(a) { if (st.capturing) st.chunks.push(a); }
  async function openMic() {
    if (st.node) return;
    var c = ensureCtx();
    st.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    var src = c.createMediaStreamSource(st.stream), mute = c.createGain(); mute.gain.value = 0; mute.connect(c.destination);
    if (c.audioWorklet && window.AudioWorkletNode) {
      await c.audioWorklet.addModule(URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' })));
      st.node = new AudioWorkletNode(c, 'pc-tap'); st.node.port.onmessage = function (ev) { onAudio(ev.data); };
    } else {
      st.node = c.createScriptProcessor(2048, 1, 1);
      st.node.onaudioprocess = function (ev) { onAudio(new Float32Array(ev.inputBuffer.getChannelData(0))); };
    }
    src.connect(st.node); st.node.connect(mute);
  }
  window.addEventListener('pagehide', function () { if (st.stream) st.stream.getTracks().forEach(function (t) { t.stop(); }); });

  // ---- her voice -> pitch frames (YIN from js/pitch.js; the same method as the sing along app)
  function join(list) {
    var n = 0, i, out, at = 0; list.forEach(function (a) { n += a.length; });
    out = new Float32Array(n); for (i = 0; i < list.length; i++) { out.set(list[i], at); at += list[i].length; }
    return out;
  }
  function track(x, sr) {
    var need = Pitch.needed(sr), frames = [], off, i, peak = 0, W = 1024;
    for (off = 0; off + need <= x.length; off += HOP) {
      var s = 0; for (i = 0; i < W; i++) s += x[off + i] * x[off + i];
      var rms = Math.sqrt(s / W); if (rms > peak) peak = rms;
      frames.push({ t: (off + W / 2) / sr, off: off, rms: rms, f: null });
    }
    var thr = Math.max(0.004, peak * 0.12);                       // relative to her own loudness
    frames.forEach(function (fr) {
      if (fr.rms < thr) return;
      var r = Pitch.yin(x, fr.off, sr);
      if (r && r.clarity >= 0.8) fr.f = r.f;
    });
    return frames;
  }
  // Each note: the middle 60% of its time, the median cents off the target (folded to the nearest octave).
  function score() {
    var s = st.song, rate = st.speed, base = st.t0 - st.start;    // recording time when the song starts
    st.res = s.notes.map(function (n) {
      var a = base + n.start / rate, b = base + (n.start + n.dur) / rate;
      var lo = a + (b - a) * 0.2, hi = a + (b - a) * 0.8, hz = Pitch.midiToHz(n.midi + st.shift), c = [], total = 0;
      st.frames.forEach(function (fr) { if (fr.t >= lo && fr.t < hi) { total++; if (fr.f) c.push(fold(1200 * Math.log2(fr.f / hz))); } });
      if (c.length < 2 || c.length < 0.4 * total) return { heard: false, err: 0 };
      return { heard: true, err: median(c) };
    });
    summarise();
  }
  function summarise() {
    var heard = st.res.filter(function (r) { return r.heard; });
    if (!heard.length) { $('result').textContent = 'No clear tune was heard. Try again a little closer to the microphone.'; return; }
    var good = heard.filter(function (r) { return Math.abs(r.err) <= 50; }).length, m = median(heard.map(function (r) { return r.err; }));
    var way = m > 25 ? 'Mostly a little high: sing a touch lower.' : m < -25 ? 'Mostly a little low: sing a touch higher.' : 'The pitch is about right overall.';
    $('result').textContent = 'Heard ' + heard.length + ' of ' + st.res.length + ' notes; ' + good + ' within a quarter tone (50 cents). ' + way;
  }

  // ---- drawing: bars are the tune (length = time, height = pitch); her pitch as dots after she sings
  function draw(tau) {
    var W = cv.clientWidth, H = cv.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
    var s = st.song; if (!s) return;
    var padX = 38, padY = 14, L = s.len, lo = s.lo + st.shift - 3, hi = s.hi + st.shift + 3, span = Math.max(12, hi - lo);
    function X(t) { return padX + (t / L) * (W - padX - 10); }
    function Y(m) { return H - padY - ((m - lo) / span) * (H - 2 * padY); }
    g.font = '12px system-ui, sans-serif'; g.fillStyle = '#8a8698';
    for (var m = Math.ceil(lo / 12) * 12; m <= hi; m += 12) { g.fillRect(padX, Y(m), W - padX - 10, 1); g.fillText(Pitch.name(m), 4, Y(m) - 2); }
    var bh = Math.max(6, (H - 2 * padY) / span * 0.8);
    g.strokeStyle = '#25305e'; g.lineWidth = 2;
    s.notes.forEach(function (n, i) {
      var col = COL.bar, r = st.res && st.res[i];
      if (r) col = !r.heard ? COL.none : Math.abs(r.err) <= 50 ? COL.ok : Math.abs(r.err) <= 100 ? COL.near : COL.off;
      var x0 = X(n.start), x1 = X(n.start + n.dur), y = Y(n.midi + st.shift) - bh / 2;
      g.fillStyle = col; g.fillRect(x0, y, Math.max(3, x1 - x0 - 2), bh); g.strokeRect(x0, y, Math.max(3, x1 - x0 - 2), bh);
    });
    if (st.frames && st.res) {
      var base = st.t0 - st.start, mid = (s.lo + s.hi) / 2 + st.shift;
      g.fillStyle = '#25305e';
      st.frames.forEach(function (fr) {
        if (!fr.f) return;
        var tf = (fr.t - base) * st.speed; if (tf < 0 || tf > L) return;
        var mm = Pitch.hzToMidi(fr.f); mm -= 12 * Math.round((mm - mid) / 12);     // her pitch, in the octave of the tune
        g.beginPath(); g.arc(X(tf), Y(mm), 2.5, 0, 6.283); g.fill();
      });
    }
    if (tau !== null && tau >= 0 && tau <= L + 0.5) { g.fillStyle = '#25305e'; g.fillRect(X(tau), padY, 3, H - 2 * padY); }
  }

  // ---- playback and singing
  function stopAll() {
    st.playing = false; st.capturing = false;
    if (st.raf) cancelAnimationFrame(st.raf); st.raf = 0;
    $('count').textContent = '';
    hush();
  }
  function frame() {
    if (!st.playing) return;
    var now = st.ctx.currentTime;
    if (st.mode === 'sing' && now < st.t0 && now >= st.start) {
      $('count').textContent = String(Math.min(4, Math.floor((now - st.start) / (BEAT / st.speed)) + 1));
    } else $('count').textContent = '';
    draw(now >= st.t0 ? (now - st.t0) * st.speed : null);
    if (now > st.endAt) { finish(); return; }
    st.raf = requestAnimationFrame(frame);
  }
  function play(sing) {
    if (!st.song) return;
    stopAll();
    var c = ensureCtx();
    st.mode = sing ? 'sing' : 'listen';
    st.start = c.currentTime + 0.15;
    st.t0 = st.start + (sing ? 4 * BEAT / st.speed : 0);            // the count-in: four beats
    if (sing) { st.chunks = []; st.capturing = true; for (var k = 0; k < 4; k++) tone(st.start + k * BEAT / st.speed, k === 0 ? 1320 : 880, 0.06, 0.25); }
    st.song.notes.forEach(function (n) { tone(st.t0 + n.start / st.speed, Pitch.midiToHz(n.midi + st.shift), n.dur / st.speed); });
    st.endAt = st.t0 + st.song.len / st.speed + 0.4;
    st.playing = true; st.frames = null; st.res = null;
    frame();
  }
  function finish() {
    var mode = st.mode, chunks = st.chunks;
    stopAll();
    st.chunks = [];
    if (mode !== 'sing') return;
    st.frames = track(join(chunks), st.ctx.sampleRate);
    score(); draw(null);
  }
  async function sing() {
    if (!st.song) return;
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) return say('This browser cannot use the microphone here (it needs https).');
    try { await openMic(); } catch (e) { return say('The microphone is not on. ' + (e.message || e)); }
    say(''); play(true);
  }

  // ---- controls
  function nudge(d) {
    st.shift = clampShift(st.shift + d);
    if (st.playing) return showInfo();
    showInfo();
    if (st.frames) score();                 // her try is kept: the same voice, the new key
    draw(null);
  }

  $('file').onchange = function (e) { var f = e.target.files && e.target.files[0]; if (f) loadFile(f); e.target.value = ''; };
  document.addEventListener('dragover', function (e) { e.preventDefault(); });
  document.addEventListener('drop', function (e) { e.preventDefault(); var f = e.dataTransfer.files[0]; if (f) loadFile(f); });
  $('play').onclick = function () { if (st.playing) stopAll(); else play(false); };
  $('sing').onclick = function () { if (st.playing) stopAll(); else sing(); };
  $('down').onclick = function () { nudge(-1); };
  $('up').onclick = function () { nudge(1); };
  $('speed').onchange = function (e) {
    stopAll(); st.speed = +e.target.value; st.frames = null; st.res = null;
    showInfo(); draw(null); $('result').textContent = '';
  };
  window.addEventListener('resize', function () { if (!st.playing) draw(null); });
  say('Choose a MIDI file to start.');
})();
