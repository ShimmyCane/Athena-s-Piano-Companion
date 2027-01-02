// Athena's play along: the microphone and the pitch it hears. Own code (not the sing-along's).
// Autocorrelation on one window: the shortest lag that is nearly as strong as the best one, so an octave error is avoided.
(function () {
  'use strict';
  var V = window.PlayVoice = { ctx: null, an: null, buf: null, stream: null, ready: false, gate: 0.003, minClar: 0.8, level: 0 };
  var N = 1024;

  // Inside the first touch (the audio context must start from a gesture).
  V.ensure = function () {
    if (!V.ctx) { var C = window.AudioContext || window.webkitAudioContext; V.ctx = new C(); }
    if (V.ctx.state !== 'running') V.ctx.resume();
    return V.ctx;
  };
  // One microphone request per visit; no automatic retry after a refusal. Echo cancelling, noise suppression and auto gain off: they distort singing.
  V.openMic = async function () {
    if (V.ready) return;
    var c = V.ensure();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('This browser cannot use the microphone here (it needs https).');
    V.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    V.an = c.createAnalyser(); V.an.fftSize = 2048;
    // a longer window for chords: several notes at once, found in the spectrum
    V.chordAn = c.createAnalyser(); V.chordAn.fftSize = 8192; V.chordAn.smoothingTimeConstant = 0;
    var src = c.createMediaStreamSource(V.stream); src.connect(V.an); src.connect(V.chordAn);
    V.buf = new Float32Array(V.an.fftSize);
    V.cbuf = new Float32Array(V.chordAn.fftSize); V.cspec = new Float32Array(V.chordAn.frequencyBinCount);
    V.ready = true;
  };
  V.closeMic = function () {
    if (V.stream) V.stream.getTracks().forEach(function (t) { t.stop(); });
    V.stream = null; V.an = null; V.chordAn = null; V.ready = false;
  };

  // The pitch heard now: { hz, clarity } or null (quiet, or no steady note).
  V.pitch = function () {
    if (!V.an) return null;
    V.an.getFloatTimeDomainData(V.buf);
    var x = V.buf, i, l, s, e0 = 0, rms = 0;
    for (i = 0; i < N; i++) rms += x[i] * x[i];
    rms = Math.sqrt(rms / N);
    V.level = rms;                                   // the level the mic hears now, shown while free play listens
    if (rms < V.gate) return null;
    var sr = V.ctx.sampleRate, minL = Math.max(2, Math.floor(sr / 1000)), maxL = Math.ceil(sr / 130), M = N - maxL;
    for (i = 0; i < M; i++) e0 += x[i] * x[i];
    if (e0 <= 0) return null;
    var r = new Float32Array(maxL + 2), best = 0, el;
    for (l = minL; l <= maxL; l++) {
      s = 0; el = 0;
      for (i = 0; i < M; i++) { s += x[i] * x[i + l]; el += x[i + l] * x[i + l]; }
      r[l] = el > 0 ? s / Math.sqrt(e0 * el) : 0; if (r[l] > best) best = r[l];
    }
    if (best < V.minClar) return null;
    var lag = -1;
    for (l = minL + 1; l < maxL; l++) if (r[l] >= 0.9 * best && r[l] >= r[l - 1] && r[l] >= r[l + 1]) { lag = l; break; }
    if (lag < 0) return null;
    var a = r[lag - 1], b = r[lag], c = r[lag + 1], den = a - 2 * b + c, shift = den !== 0 ? 0.5 * (a - c) / den : 0;
    return { hz: sr / (lag + shift), clarity: b };
  };
  V.hzToMidi = function (f) { return 69 + 12 * Math.log(f / 440) / Math.LN2; };

  // The notes sounding now, as whole MIDI numbers: the spectrum goes to Chord.find (chord.js, tested in node)
  V.chord = function () {
    if (!V.chordAn) return [];
    V.chordAn.getFloatTimeDomainData(V.cbuf);
    var i, rms = 0;
    for (i = 0; i < V.cbuf.length; i++) rms += V.cbuf[i] * V.cbuf[i];
    if (Math.sqrt(rms / V.cbuf.length) < V.gate) return [];
    V.chordAn.getFloatFrequencyData(V.cspec);
    return Chord.find(V.cspec, V.ctx.sampleRate / V.chordAn.fftSize, V.ctx.sampleRate);
  };
})();
