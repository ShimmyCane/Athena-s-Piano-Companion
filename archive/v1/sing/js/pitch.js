// Pitch: YIN fundamental-frequency estimate for one frame of a singing voice. Pure: no page needed, node can load it.
// de Cheveigne and Kawahara, JASA 111(4), 2002. Written here from the published method (see research/07 sources.md).
(function (root) {
  'use strict';
  var Pitch = {};
  Pitch.hzToMidi = function (f) { return 69 + 12 * Math.log(f / 440) / Math.LN2; };
  Pitch.midiToHz = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };
  var NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
  Pitch.name = function (m) { m = Math.round(m); return NAMES[((m % 12) + 12) % 12] + (Math.floor(m / 12) - 1); };

  // x: Float32Array, off: first sample of the frame, sr: sample rate.
  // Returns { f: Hz, clarity: 0..1 } or null (no clear pitch, or the frame runs off the end).
  Pitch.needed = function (sr, o) { o = o || {}; return (o.W || 1024) + Math.min(Math.floor(sr / (o.fmin || 130)), 1100) + 2; };
  Pitch.yin = function (x, off, sr, o) {
    o = o || {};
    var W = o.W || 1024, fmin = o.fmin || 130, fmax = o.fmax || 2200, thr = o.thr || 0.15;   // 130 Hz to 2200 Hz: well above the piano-companion limit of 1000 Hz
    var tauMax = Math.min(Math.floor(sr / fmin), 1100), tauMin = Math.max(2, Math.floor(sr / fmax));
    if (off + W + tauMax + 1 > x.length) return null;
    var d = new Float32Array(tauMax + 2), tau, j, s, diff;
    for (tau = 1; tau <= tauMax; tau++) { s = 0; for (j = 0; j < W; j++) { diff = x[off + j] - x[off + j + tau]; s += diff * diff; } d[tau] = s; }
    var cm = new Float32Array(tauMax + 2), run = 0; cm[0] = 1;
    for (tau = 1; tau <= tauMax; tau++) { run += d[tau]; cm[tau] = run > 0 ? d[tau] * tau / run : 1; }
    var t = -1;
    for (tau = tauMin; tau < tauMax; tau++) {
      if (cm[tau] < thr) { while (tau + 1 < tauMax && cm[tau + 1] < cm[tau]) tau++; t = tau; break; }
    }
    if (t < 0) { var m = tauMin; for (tau = tauMin; tau <= tauMax; tau++) if (cm[tau] < cm[m]) m = tau; if (cm[m] > 0.3) return null; t = m; }
    var better = t;
    if (t > 1 && t < tauMax) { var a = cm[t - 1], b = cm[t], c = cm[t + 1], den = a - 2 * b + c; if (den !== 0) better = t + 0.5 * (a - c) / den; }
    return { f: sr / better, clarity: Math.max(0, 1 - cm[t]) };
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Pitch; else root.Pitch = Pitch;
})(typeof window !== 'undefined' ? window : globalThis);
