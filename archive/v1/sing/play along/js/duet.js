// Athena's play along: the piano duet. For each melody note, a major triad one octave lower (root, third, fifth),
// with the same start and length as the note. Pure: node can test it.
(function (root) {
  'use strict';
  var Duet = {};
  // the three pitches of the accompaniment under a melody note: root (an octave below), major third, perfect fifth
  Duet.voicing = function (midi) {
    var r = Math.round(midi) - 12;
    return [r, r + 4, r + 7];
  };
  // notes: [{ midi, start, dur }] (any unit, as the engine keeps them). Returns new objects, three per note; the input is not changed.
  Duet.parts = function (notes) {
    var out = [];
    (notes || []).forEach(function (n) {
      Duet.voicing(n.midi).forEach(function (m) { out.push({ midi: m, start: n.start, dur: n.dur }); });
    });
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Duet; else root.PlayDuet = Duet;
})(typeof window !== 'undefined' ? window : globalThis);
