// Athena's take: turns a sung run (its pitch track, one entry per moment: {t, ms: [midi, ...]}) into notes
// that sound over time: {midi, start, end}. Pure functions, no page code; used by the replay sound and the watch picture.
(function (root) {
  'use strict';
  var Take = {};
  var JOIN = 0.1, MIN_LEN = 0.08;                                // a gap under 0.1 s joins two samples; a note under 0.08 s is dropped
  // runs of the same pitch become one note each (every pitch of a chord has its own runs)
  Take.segments = function (track) {
    var byNote = {}, out = [];
    (track || []).forEach(function (q) { (q.ms || []).forEach(function (mi) { (byNote[mi] = byNote[mi] || []).push(q.t); }); });
    Object.keys(byNote).forEach(function (k) {
      var cur = null;
      byNote[k].forEach(function (tt) {
        if (cur && tt - cur.end < JOIN) cur.end = tt;
        else { if (cur) out.push(cur); cur = { midi: +k, start: tt, end: tt }; }
      });
      if (cur) out.push(cur);
    });
    return out.filter(function (s) { return s.end - s.start >= MIN_LEN; }).sort(function (a, b) { return a.start - b.start || a.midi - b.midi; });
  };
  // the pitches sounding at time t
  Take.at = function (segs, t) {
    return (segs || []).filter(function (s) { return s.start <= t && t <= s.end; }).map(function (s) { return s.midi; });
  };
  // the notes that have begun by time t, cut off at t (what has been sung so far)
  Take.upTo = function (segs, t) {
    return (segs || []).filter(function (s) { return s.start <= t; }).map(function (s) { return { midi: s.midi, start: s.start, end: Math.min(s.end, t) }; });
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Take; else root.Take = Take;
})(typeof window !== 'undefined' ? window : globalThis);
