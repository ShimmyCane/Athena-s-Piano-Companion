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
  // the middle pitch of the tune, to tell when a note is far from everything else
  function middle(notes) { var m = notes.map(function (n) { return n.midi; }).sort(function (a, b) { return a - b; }); return m[Math.floor(m.length / 2)]; }
  // Phrases that come back: the same notes around a place, but another note in it. The version heard more often is the guess.
  function phrases(notes, o) {
    var shapes = [[-2, -1, 1], [-1, 1, 2]], seen = {}, out = {};
    shapes.forEach(function (sh, s) {
      o.forEach(function (i, k) {
        if (!sh.every(function (d) { return o[k + d] !== undefined; })) return;
        var around = sh.map(function (d) { return notes[o[k + d]].midi; });
        // two keys going back and forth say nothing about which note belongs there
        if (around.filter(function (m, j) { return around.indexOf(m) === j; }).length < 3) return;
        var key = s + ':' + around.join(',');
        (seen[key] = seen[key] || []).push(i);
      });
    });
    Object.keys(seen).forEach(function (key) {
      var list = seen[key], count = {};
      list.forEach(function (i) { count[notes[i].midi] = (count[notes[i].midi] || 0) + 1; });
      list.forEach(function (i) {
        var mine = notes[i].midi;
        Object.keys(count).forEach(function (other) {
          if (Math.abs(other - mine) >= 1 && Math.abs(other - mine) <= 2 && count[other] > count[mine]) out[i] = +other;
        });
      });
    });
    return out;
  }
  // Returns { indexIntoNotes: { why: 'text', fix: { midi: n } or { remove: true } or null } }. A note with ignore: true is left out.
  Check.problems = function (notes) {
    var out = {}, o = Check.order(notes), key = Check.key(notes), mid = middle(notes), times = [], weight = [], again = phrases(notes, o);
    notes.forEach(function (n) { var c = n.midi % 12; times[c] = (times[c] || 0) + 1; weight[c] = (weight[c] || 0) + n.dur; });
    function inKey(m) { return SCALE.indexOf((m - key + 12) % 12) >= 0; }
    function mark(i, why, fix) {
      if (notes[i].ignore) return;
      if (!out[i]) out[i] = { why: why, fix: fix || null };
      else { out[i].why += ', ' + why; if (fix && (!out[i].fix || fix.remove)) out[i].fix = fix; }
    }
    o.forEach(function (i, k) {
      var n = notes[i], a = notes[o[k - 1]], b = notes[o[k + 1]];
      if (n.dur < 0.1) mark(i, 'very short, maybe brushed', { remove: true });
      for (var j = k - 1; j >= 0 && n.start - notes[o[j]].start < 0.15; j--) {
        var m = notes[o[j]];
        if (m.midi === n.midi) mark(i, 'struck twice', { remove: true });
        else if (Math.abs(m.midi - n.midi) === 1 && n.start - m.start < 0.08) mark(n.dur <= m.dur ? i : o[j], 'two neighbouring keys together', { remove: true });
      }
      if (o.length >= 8 && Math.abs(n.midi - mid) > 24) mark(i, 'far from the rest of the tune', { midi: n.midi - 12 * Math.round((n.midi - mid) / 12) });
      else if (a && b && Math.abs(n.midi - a.midi) > 12 && Math.abs(n.midi - b.midi) > 12) mark(i, 'a lone jump of more than an octave', { midi: n.midi - 12 * Math.round((n.midi - (a.midi + b.midi) / 2) / 12) });
      if (again[i] !== undefined) mark(i, 'the same phrase has ' + Check.name(again[i]) + ' elsewhere', { midi: again[i] });
      // a note outside the key that hardly ever comes is more likely a slip than one that keeps coming back
      if (o.length >= 8 && !inKey(n.midi) && times[n.midi % 12] <= 2) {
        var down = weight[(n.midi + 11) % 12] || 0, up = weight[(n.midi + 1) % 12] || 0;
        mark(i, 'a rare note outside ' + NAMES[key] + ' major', { midi: again[i] !== undefined ? again[i] : n.midi + (up >= down ? 1 : -1) });
      }
    });
    return out;
  };
  // what a fix would do, in words
  Check.fixText = function (fix) { return !fix ? '' : fix.remove ? 'remove it' : 'change to ' + Check.name(fix.midi); };
  if (typeof module !== 'undefined' && module.exports) module.exports = Check; else root.NoteCheck = Check;
})(typeof window !== 'undefined' ? window : globalThis);
