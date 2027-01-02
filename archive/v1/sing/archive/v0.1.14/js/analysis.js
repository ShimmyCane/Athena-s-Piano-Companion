// Analysis: a take (samples) -> a pitch track -> a score against an objective -> a kind sentence. Pure and node-testable.
(function (root) {
  'use strict';
  var P = (typeof require !== 'undefined' && typeof module !== 'undefined') ? require('./pitch.js') : root.Pitch;
  var A = {};
  var HOP = 1024;

  // objective: { name, notes: [{ midi, start, dur, cents? }] } (seconds from the first note). `cents` (optional) bends one note
  // by a fraction of a key, for a line made from a fixed try. `transpose` shifts it by whole piano keys.
  A.transposed = function (obj, k) { return { name: obj.name, notes: obj.notes.map(function (n) { return { midi: n.midi + k, start: n.start, dur: n.dur, cents: n.cents || 0 }; }) }; };
  A.length = function (obj) { var e = 0; obj.notes.forEach(function (n) { e = Math.max(e, n.start + n.dur); }); return e; };

  // frames: [{ t, f (Hz or null), rms }]
  A.track = function (x, sr) {
    var need = P.needed(sr), frames = [], off, i, peak = 0, W = 1024;
    for (off = 0; off + need <= x.length; off += HOP) {
      var s = 0; for (i = 0; i < W; i++) s += x[off + i] * x[off + i];
      var rms = Math.sqrt(s / W); if (rms > peak) peak = rms;
      frames.push({ t: (off + W / 2) / sr, off: off, rms: rms, f: null, clarity: 0 });
    }
    var thr = Math.max(0.004, peak * 0.12);                       // relative to her own loudness, so a soft voice still counts
    frames.forEach(function (fr) {
      if (fr.rms < thr) return;
      var r = P.yin(x, fr.off, sr);
      if (r && r.clarity >= 0.8) { fr.f = r.f; fr.clarity = r.clarity; }
    });
    return frames;
  };

  function fold(c) { var e = ((c + 600) % 1200 + 1200) % 1200 - 600; return { e: e, oct: Math.round((c - e) / 1200) }; }
  function median(a) { var b = a.slice().sort(function (p, q) { return p - q; }); var n = b.length; return n % 2 ? b[(n - 1) / 2] : (b[n / 2 - 1] + b[n / 2]) / 2; }

  A.score = function (frames, obj) {
    var hop = frames.length > 1 ? frames[1].t - frames[0].t : 0.023, i, onset = null;
    for (i = 0; i + 2 < frames.length; i++) if (frames[i].f && frames[i + 1].f && frames[i + 2].f) { onset = frames[i].t - 0.02; break; }
    if (onset === null) return { heard: false, notes: [], frames: frames };
    var shift = onset - obj.notes[0].start;
    var res = { heard: true, shift: shift, notes: [], frames: frames, hop: hop };
    obj.notes.forEach(function (n) {
      var ws = n.start + shift, we = ws + n.dur, hz = P.midiToHz(n.midi + (n.cents || 0) / 100), mid = [], idx = [];
      frames.forEach(function (fr, k) {
        if (fr.f && fr.t >= ws + 0.3 * n.dur && fr.t <= we - 0.15 * n.dur) { mid.push(fold(1200 * Math.log(fr.f / hz) / Math.LN2).e); idx.push(k); }
      });
      if (mid.length < 2) { res.notes.push({ midi: n.midi, missed: true, want: n.dur }); return; }
      var m = median(mid), oct = fold(1200 * Math.log(frames[idx[0]].f / hz) / Math.LN2).oct;
      // how long she held that pitch: walk out from the middle while the sound stays within 100 cents of her own pitch
      function ok(k) { var fr = frames[k]; return fr && fr.f && Math.abs(fold(1200 * Math.log(fr.f / hz) / Math.LN2).e - m) < 100; }
      var a = idx[0], b = idx[idx.length - 1], gap;
      for (gap = 0; a > 0 && gap < 2;) { if (ok(a - 1)) { a--; gap = 0; } else if (ok(a - 2)) { a -= 2; gap = 0; } else gap = 2; if (frames[a].t < ws - 0.6) break; }
      for (gap = 0; b < frames.length - 1 && gap < 2;) { if (ok(b + 1)) { b++; gap = 0; } else if (ok(b + 2)) { b += 2; gap = 0; } else gap = 2; if (frames[b].t > we + 1.2) break; }
      res.notes.push({ midi: n.midi, err: m, oct: oct, held: Math.min(frames[b].t - frames[a].t + hop, n.dur * 1.5), want: n.dur, from: frames[a].t, to: frames[b].t });
    });
    var got = res.notes.filter(function (n) { return !n.missed; }), tot = 0;
    res.notes.forEach(function (n) { tot += n.missed ? 150 : Math.abs(n.err); });
    res.meanAbs = got.length ? got.reduce(function (s, n) { return s + Math.abs(n.err); }, 0) / got.length : null;
    res.badness = tot / res.notes.length;                          // lower is better; used only to pick the best take, never shown as a score
    var top = 0; res.notes.forEach(function (n, k) { if (n.midi >= res.notes[top].midi) top = k; });
    res.top = top;
    return res;
  };

  A.keysWords = function (cents) {                                 // plain words with the real number (lesson F3)
    var k = Math.round(Math.abs(cents) / 25) / 4;
    if (k < 0.25) return 'right on';
    var words = { 0.25: 'a quarter of a piano key', 0.5: 'half a piano key', 0.75: 'three quarters of a piano key', 1: 'one piano key' };
    var w = words[k] || ('about ' + (Math.round(k * 2) / 2) + ' piano keys');
    return (cents < 0 ? 'a little low, by ' : 'a little high, by ') + w;
  };

  // One or two kind sentences. Never a score, never a failing mark, never "louder".
  A.sentence = function (r) {
    if (!r.heard) return 'I did not hear you that time. Come a little closer and try again.';
    var t = r.notes[r.top];
    if (t.missed) return 'Nice try! I could not quite hear the high note. Try again, a little stronger breath, same easy sound.';
    var out = [], oct = t.oct !== 0 ? ' That was an octave ' + (t.oct < 0 ? 'lower' : 'higher') + ' than the line.' : '';
    var ph = A.keysWords(t.err);
    out.push(ph === 'right on' ? 'Lovely! The high note was right on.' : 'Close! The high note was ' + ph + '.');
    var held = t.held, want = t.want;
    if (held >= want * 0.9) out.push('You held it the whole time.');
    else out.push('You held it for ' + (Math.round(held * 10) / 10) + ' of ' + (Math.round(want * 10) / 10) + ' seconds.');
    var tip = '';
    if (Math.abs(t.err) >= 25) tip = t.err < 0 ? ' Try thinking up and keeping the air steady.' : ' Try it a little lighter and easier.';
    else if (held < want * 0.9) tip = ' Take a calm breath first and keep the sound going.';
    return out.join(' ') + tip + oct;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = A; else root.Analysis = A;
})(typeof window !== 'undefined' ? window : globalThis);
