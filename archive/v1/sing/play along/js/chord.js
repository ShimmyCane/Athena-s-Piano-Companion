// Athena's play along: the notes sounding in one spectrum, several at once. Pure: node can test it.
// Harmonic sum: a note is its fundamental plus overtones. Take the strongest note, remove its overtones, and repeat.
// A candidate needs its own fundamental to be there, which stops a note's octave below from being counted.
(function (root) {
  'use strict';
  var Chord = {};
  var W = [1, 0.7, 0.5, 0.35];
  // db: the spectrum in decibels (as an analyser gives it); binHz: the width of one bin; sr: the sample rate
  Chord.find = function (db, binHz, sr) {
    var nb = db.length, R = new Float32Array(nb), maxA = 0, i;
    for (i = 0; i < nb; i++) { R[i] = db[i] > -110 ? Math.pow(10, db[i] / 20) : 0; if (R[i] > maxA) maxA = R[i]; }
    if (maxA <= 0) return [];
    function bin(f) { return Math.round(f / binHz); }
    function amp(f) { var b = bin(f), v = 0, j; for (j = b - 1; j <= b + 1; j++) if (j >= 0 && j < nb && R[j] > v) v = R[j]; return v; }
    function fOf(m) { return 440 * Math.pow(2, (m - 69) / 12); }
    function score(m) {
      var f0 = fOf(m), s = 0, k;
      if (amp(f0) < 0.15 * maxA) return 0;
      for (k = 1; k <= W.length; k++) { if (f0 * k > sr / 2) break; s += W[k - 1] * amp(f0 * k); }
      return s;
    }
    var out = [], first = 0, iter, m, bestM, bestS, k2, b2, j2;
    for (iter = 0; iter < 6; iter++) {
      bestM = null; bestS = 0;
      for (m = 36; m <= 96; m++) { var sc = score(m); if (sc > bestS) { bestS = sc; bestM = m; } }
      if (bestM === null) break;
      if (iter === 0) first = bestS;
      if (bestS < 0.35 * first) break;
      out.push(bestM);
      for (k2 = 1; k2 <= W.length; k2++) { b2 = bin(fOf(bestM) * k2); for (j2 = b2 - 3; j2 <= b2 + 3; j2++) if (j2 >= 0 && j2 < nb) R[j2] = 0; }
    }
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Chord; else root.Chord = Chord;
})(typeof window !== 'undefined' ? window : globalThis);
