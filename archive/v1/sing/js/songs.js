// Songs: the set songs as notes, the singer's range, and the shift that fits a song to a voice. Pure and node-testable.
// Notes are { midi, start, dur } in seconds. Beat-based songs are written in beats and turned into seconds at TEMPO.
// Melodies are traditional and in the public domain.
(function (root) {
  'use strict';
  var Songs = {};
  Songs.TEMPO = 100;                                  // beats per minute
  Songs.BEAT = 60 / Songs.TEMPO;                      // seconds per beat (0.6 s)
  Songs.LEAD_BEATS = 4;                               // the lead-in: one 4/4 bar (one and two and three and four and)
  Songs.LEAD = Songs.LEAD_BEATS * Songs.BEAT;         // seconds (2.4 s at 100 beats a minute)

  function S(midi, start, dur) { return { midi: midi, start: start, dur: dur }; }                  // seconds
  function B(midi, beat, beats) { return { midi: midi, start: beat * Songs.BEAT, dur: beats * Songs.BEAT }; }  // beats

  Songs.LIST = [
    { name: 'Reach up', notes: [S(64, 0, 1.0), S(67, 1.2, 1.0), S(69, 2.4, 1.0), S(72, 3.6, 1.8)] },
    { name: 'Five steps (placeholder)', notes: [S(60, 0, 0.8), S(62, 1.0, 0.8), S(64, 2.0, 0.8), S(65, 3.0, 0.8), S(67, 4.0, 1.2)] },
    { name: 'Twinkle, twinkle', notes: [
      B(60, 0, 1), B(60, 1, 1), B(67, 2, 1), B(67, 3, 1), B(69, 4, 1), B(69, 5, 1), B(67, 6, 2),
      B(65, 8, 1), B(65, 9, 1), B(64, 10, 1), B(64, 11, 1), B(62, 12, 1), B(62, 13, 1), B(60, 14, 2)] },
    { name: 'Mary had a little lamb', notes: [
      B(64, 0, 1), B(62, 1, 1), B(60, 2, 1), B(62, 3, 1), B(64, 4, 1), B(64, 5, 1), B(64, 6, 2),
      B(62, 8, 1), B(62, 9, 1), B(62, 10, 2), B(64, 12, 1), B(67, 13, 1), B(67, 14, 2)] },
    { name: 'Row, row, row your boat', notes: [
      B(60, 0, 1), B(60, 1, 1), B(60, 2, 1), B(62, 3, 1), B(64, 4, 2), B(64, 6, 1), B(62, 7, 1),
      B(64, 8, 1), B(65, 9, 1), B(67, 10, 2)] }
  ];

  Songs.length = function (notes) { var e = 0; notes.forEach(function (n) { e = Math.max(e, n.start + n.dur); }); return e; };
  Songs.span = function (notes) {
    var lo = 1e9, hi = -1e9; notes.forEach(function (n) { lo = Math.min(lo, n.midi); hi = Math.max(hi, n.midi); });
    return { lo: lo, hi: hi };
  };
  // the middle of a song's pitch, in keys (may be x.5)
  Songs.center = function (notes) { var s = Songs.span(notes); return (s.lo + s.hi) / 2; };

  // The whole-key shift for a song. A known range wins (fit the song inside the singer's comfortable range, centred if it
  // can be kept inside). Otherwise, if keep is on, the song matches the pitch of the song before it (keepCenter).
  Songs.shiftFor = function (notes, o) {
    o = o || {};
    if (o.range && o.fit) {
      var sp = Songs.span(notes), sh = Math.round((o.range.lo + o.range.hi) / 2 - Songs.center(notes));
      if (sp.hi - sp.lo <= o.range.hi - o.range.lo) sh = Math.max(o.range.lo - sp.lo, Math.min(o.range.hi - sp.hi, sh));
      return sh;
    }
    if (o.keep && o.keepCenter != null) return Math.round(o.keepCenter - Songs.center(notes));
    return 0;
  };

  // Apply the singer's own edits (whole keys per note) and the shift to a song's base notes.
  Songs.apply = function (notes, offsets, shift) {
    return notes.map(function (n, i) { return { midi: n.midi + (offsets && offsets[i] || 0) + shift, start: n.start, dur: n.dur }; });
  };

  Songs.percentile = function (arr, p) {
    var a = arr.slice().sort(function (x, y) { return x - y; });
    if (!a.length) return null;
    return a[Math.min(a.length - 1, Math.max(0, Math.round(p * (a.length - 1))))];
  };

  // From two lists of sung MIDI notes (a low hold and a high hold): the comfortable range, or { error } if it is not clear.
  Songs.rangeFrom = function (low, high) {
    if (low.length < 12 || high.length < 12) return { error: 'I could not hear a steady note. Sing closer to the phone and try again.' };
    var lo = Math.round(Songs.percentile(low, 0.2)), hi = Math.round(Songs.percentile(high, 0.8));
    if (hi - lo < 5) return { error: 'The low and high notes are too close together. Try again and go higher.' };
    return { lo: lo, hi: hi };
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = Songs; else root.Songs = Songs;
})(typeof window !== 'undefined' ? window : globalThis);
