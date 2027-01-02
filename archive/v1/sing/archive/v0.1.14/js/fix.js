// Fix: move one held note of a take up or down by cents, keeping its length. Pure: no page needed, node can load it.
// Method (our own, no third-party code): resample to change the pitch, then stretch back to the original length
// with WSOLA (overlap-add of windows, each placed where it best matches the previous one). Pitch and length are separate.
// Known limits: fine for held sung notes; breathy or fast passages can sound smeared; the first version is untested on a real voice.
(function (root) {
  'use strict';
  var Fix = {};
  var W = 1024, HOP = 512, SEARCH = 256;

  function hann(n) { var w = new Float32Array(n), i; for (i = 0; i < n; i++) w[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (n - 1)); return w; }
  var WIN = hann(W);

  // Pitch by resampling only (length changes by 1/ratio). ratio = 2^(cents/1200).
  Fix.resample = function (x, ratio) {
    var n = Math.max(1, Math.floor((x.length - 1) / ratio) + 1), out = new Float32Array(n), i;
    for (i = 0; i < n; i++) {
      var p = i * ratio, k = Math.floor(p), f = p - k;
      var x0 = x[Math.min(k, x.length - 1)], x1 = x[Math.min(k + 1, x.length - 1)];
      out[i] = x0 + (x1 - x0) * f;
    }
    return out;
  };

  // WSOLA time stretch: output length = x.length * stretch, pitch unchanged.
  Fix.stretch = function (x, stretch) {
    var M = Math.max(1, Math.round(x.length * stretch)), out = new Float32Array(M + W), norm = new Float32Array(M + W);
    var Ss = HOP, Sa = HOP / stretch, prev = -1, k, outPos, ideal, best, bestC, c, i, d, dot, e1, e2, lim;
    for (k = 0; ; k++) {
      outPos = k * Ss;
      if (outPos + W > M + W) break;
      ideal = Math.round(k * Sa);
      if (ideal + W > x.length) break;
      if (prev < 0) best = ideal;
      else {
        // search around the natural continuation of the previous window; on a tie, the nearest offset wins
        // (a steady tone matches at every period, and picking the first one changes the pitch)
        // the natural continuation of the copied window is one output hop after it; candidates sit around the planned position
        var nat = Math.round(prev + HOP); best = ideal; bestC = -2;
        for (d = -SEARCH; d <= SEARCH; d++) {
          c = ideal + d;
          if (c < 0 || c + W > x.length || nat + W / 2 > x.length) continue;
          dot = 0; e1 = 0; e2 = 0;
          for (i = 0; i < W / 2; i++) { var a = x[c + i], b = x[nat + i]; dot += a * b; e1 += a * a; e2 += b * b; }
          var score = dot / Math.sqrt(e1 * e2 + 1e-12) - 1e-4 * Math.abs(d);
          if (score > bestC) { bestC = score; best = c; }
        }
        if (best + W > x.length) break;
      }
      for (i = 0; i < W; i++) { var v = x[best + i] * WIN[i]; out[outPos + i] += v; norm[outPos + i] += WIN[i]; }
      prev = best;
    }
    var res = new Float32Array(M);
    for (i = 0; i < M; i++) res[i] = norm[i] > 1e-6 ? out[i] / norm[i] : 0;
    lim = res.length;
    return res;
  };

  // Keep the length: pitch up or down by `cents`, the same number of samples out as in.
  Fix.keepLength = function (x, cents) {
    if (!cents || x.length < W * 2) return x.slice();
    var ratio = Math.pow(2, cents / 1200), y = Fix.resample(x, ratio);      // pitch changed, length changed
    return Fix.stretch(y, x.length / y.length);                          // length restored, pitch kept
  };

  // Returns a new Float32Array: the take with [from, to) (seconds) moved by `cents`. Everything else is unchanged.
  Fix.shift = function (data, sr, from, to, cents) {
    var a = Math.max(0, Math.floor(from * sr)), b = Math.min(data.length, Math.floor(to * sr));
    if (!cents || b - a < 2) return data.slice();
    var seg = Fix.keepLength(data.subarray(a, b), cents);
    var out = new Float32Array(data.length);
    out.set(data.subarray(0, a), 0); out.set(seg, a); out.set(data.subarray(b), a + seg.length);
    return out;
  };
  // adjustments: [{ from, to, cents }] applied in order.
  Fix.apply = function (data, sr, adjustments) {
    var out = data;
    adjustments.forEach(function (adj) { if (adj.cents) out = Fix.shift(out, sr, adj.from, adj.to, adj.cents); });
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Fix; else root.Fix = Fix;
})(typeof window !== 'undefined' ? window : globalThis);
