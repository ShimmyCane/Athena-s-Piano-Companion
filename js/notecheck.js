// Notes worth a second look: simple rules, not a judgement of the music. Pure: the studio (studio.js) and tools/midi.js share it.
// Input: notes as { midi, start, dur } in seconds. Output: { indexIntoNotes: 'why' }.
(function (root) {
  'use strict';
  var NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'], SCALE = [0, 2, 4, 5, 7, 9, 11];
  var Check = { NAMES: NAMES };
  Check.name = function (m) { return NAMES[m % 12] + (Math.floor(m / 12) - 1); };
  // the order notes are played in, lowest first in a chord
  Check.order = function (notes) {
    return notes.map(function (n, i) { return i; }).sort(function (a, b) { return notes[a].start - notes[b].start || notes[a].midi - notes[b].midi; });
  };
  // the major key whose notes are played the longest (a minor piece shares its relative major's notes)
  Check.key = function (notes) {
    var w = [], best = 0, top = -1;
    for (var i = 0; i < 12; i++) w[i] = 0;
    notes.forEach(function (n) { w[n.midi % 12] += n.dur; });
    for (var k = 0; k < 12; k++) {
      var sum = SCALE.reduce(function (a, d) { return a + w[(k + d) % 12]; }, 0) + w[k] * 0.01;
      if (sum > top) { top = sum; best = k; }
    }
    return best;
  };
  Check.problems = function (notes) {
    var out = {}, o = Check.order(notes), key = Check.key(notes);
    function mark(i, why) { out[i] = out[i] ? out[i] + ', ' + why : why; }
    o.forEach(function (i, k) {
      var n = notes[i];
      if (o.length >= 8 && SCALE.indexOf((n.midi - key + 12) % 12) < 0) mark(i, 'outside ' + NAMES[key] + ' major');
      if (n.dur < 0.1) mark(i, 'very short, maybe brushed');
      for (var j = k - 1; j >= 0 && n.start - notes[o[j]].start < 0.15; j--) {
        var m = notes[o[j]];
        if (m.midi === n.midi) mark(i, 'struck twice');
        else if (Math.abs(m.midi - n.midi) === 1 && n.start - m.start < 0.08) mark(n.dur <= m.dur ? i : o[j], 'two neighbouring keys together');
      }
      var a = notes[o[k - 1]], b = notes[o[k + 1]];
      if (a && b && Math.abs(n.midi - a.midi) > 12 && Math.abs(n.midi - b.midi) > 12) mark(i, 'a lone jump of more than an octave');
    });
    return out;
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = Check; else root.NoteCheck = Check;
})(typeof window !== 'undefined' ? window : globalThis);
