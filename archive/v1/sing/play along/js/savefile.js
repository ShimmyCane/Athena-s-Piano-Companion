// Athena's play along: the save file, format "athena-play-along". Pure (no page, no audio): node can test it.
// Version 1: a tune or a take, notes in seconds [midi, start, length]. Read and written as before.
// Version 2: a sung run (kind "run"): the notes in seconds, her sung pitch track [seconds, [midi notes sounding]],
// the hit state of each note, the bpm, a name and the time it was made. No audio is stored.
// See research/09 midi devices and save format.md.
(function (root) {
  'use strict';
  var Save = {};
  var FORMAT = Save.FORMAT = 'athena-play-along';
  var VERSIONS = Save.VERSIONS = [1, 2];
  var MAX_NOTES = 256, MAX_TRACK = 300000, MAX_HEARD = 12, MIN_T = -10, MAX_T = 7200;
  var STATES = ['hit', 'close', 'miss'];

  function fail(msg) { throw new Error(msg); }
  function isNum(v) { return typeof v === 'number' && isFinite(v); }
  function round3(v) { return +Number(v).toFixed(3); }
  function round2(v) { return Math.round(v * 100) / 100; }
  function round1(v) { return Math.round(v * 10) / 10; }
  function nameOf(obj, fallback, max) { return String(obj.name || fallback).slice(0, max); }

  // notes: [midi 36 to 96, start seconds, length seconds], 1 to 256 of them
  function checkNotes(obj) {
    if (!Array.isArray(obj.notes) || obj.notes.length < 1 || obj.notes.length > MAX_NOTES) fail('The file needs between 1 and 256 notes.');
    return obj.notes.map(function (n, i) {
      if (!Array.isArray(n) || n.length < 3 || !Number.isInteger(n[0]) || n[0] < 36 || n[0] > 96 || !(n[1] >= 0) || !(n[2] > 0 && n[2] <= 30)) {
        fail('Note ' + (i + 1) + ' should be [midi 36 to 96, start seconds, length seconds].');
      }
      return [n[0], +n[1], +n[2]];
    });
  }

  // track: [seconds, [midi notes]] in time order; seconds from -10 to 7200, up to 12 notes a reading, midi 0 to 127
  function checkTrack(track) {
    if (!Array.isArray(track)) fail('A run needs its pitch track: a list of [seconds, [notes]].');
    if (track.length > MAX_TRACK) fail('The pitch track is too long (more than ' + MAX_TRACK + ' readings).');
    var last = -Infinity;
    return track.map(function (q, i) {
      var label = 'Track reading ' + (i + 1);
      if (!Array.isArray(q) || q.length !== 2 || !isNum(q[0]) || q[0] < MIN_T || q[0] > MAX_T || !Array.isArray(q[1]) || q[1].length > MAX_HEARD) {
        fail(label + ' should be [seconds, [up to 12 notes]].');
      }
      if (q[0] < last) fail(label + ' is out of time order.');
      last = q[0];
      var ms = q[1].map(function (m) {
        if (!isNum(m) || m < 0 || m > 127) fail(label + ' has a note that is not a MIDI number (0 to 127).');
        return round1(m);
      });
      return [round2(q[0]), ms];
    });
  }

  // states: one per note, "hit", "close", "miss" or null (not reached); the list is optional
  function checkStates(states, n) {
    if (states === undefined || states === null) return null;
    if (!Array.isArray(states) || states.length !== n) fail('The hit states should be one per note.');
    states.forEach(function (s, i) {
      if (s !== null && STATES.indexOf(s) < 0) fail('Hit state ' + (i + 1) + ' should be hit, close, miss or null.');
    });
    return states.slice();
  }

  function checkBpm(bpm) {
    if (!isNum(bpm) || bpm < 20 || bpm > 300) fail('The bpm should be a number from 20 to 300.');
    return bpm;
  }

  // ---- writing
  // a tune or a take (version 1). o.notes are in seconds.
  Save.tune = function (o) {
    return { format: FORMAT, version: 1, name: nameOf(o, 'My tune', 60), kind: o.kind === 'take' ? 'take' : 'tune', unit: 'seconds',
      source: o.source || 'tune', created: o.created || new Date().toISOString(), bpm: o.bpm,
      notes: o.notes.map(function (n) { return [n[0], round3(n[1]), round3(n[2])]; }) };
  };
  // a sung run (version 2). o.notes in seconds; o.track as {t, ms} (the page's own shape) or [t, ms] pairs; o.states optional
  Save.run = function (o) {
    var track = (o.track || []).map(function (q) {
      var t = Array.isArray(q) ? q[0] : q.t, ms = Array.isArray(q) ? q[1] : q.ms;
      return [round2(t), (ms || []).map(round1)];
    });
    return { format: FORMAT, version: 2, name: nameOf(o, 'My sung run', 60), kind: 'run', unit: 'seconds', source: 'sung-run',
      created: o.created || new Date().toISOString(), bpm: o.bpm,
      notes: o.notes.map(function (n) { return [n[0], round3(n[1]), round3(n[2])]; }),
      track: track, states: o.states ? o.states.slice() : o.notes.map(function () { return null; }) };
  };
  Save.text = function (f) { return JSON.stringify(f); };

  // ---- reading: returns the parts the page needs, or throws an Error with a message for the user
  Save.parse = function (obj) {
    if (!obj || typeof obj !== 'object' || obj.format !== FORMAT) fail('This is not an Athena play along save file.');
    if (VERSIONS.indexOf(obj.version) < 0) fail('This save file is version ' + obj.version + '; this page reads versions 1 and 2.');
    if (obj.unit !== 'seconds') fail('This save file does not use seconds.');
    if (obj.version === 2) return parseV2(obj);
    if (obj.kind === 'run') fail('A sung run needs version 2 of the save file.');
    return { version: 1, kind: obj.kind, name: nameOf(obj, 'My file', 40), notes: checkNotes(obj) };
  };
  function parseV2(obj) {
    if (obj.kind !== 'run') fail('A version 2 save file must be a sung run (kind "run").');
    var notes = checkNotes(obj);
    return {
      version: 2, kind: 'run', name: nameOf(obj, 'My sung run', 40), notes: notes,
      track: checkTrack(obj.track), states: checkStates(obj.states, notes.length),
      bpm: obj.bpm === undefined || obj.bpm === null ? null : checkBpm(obj.bpm),
      created: typeof obj.created === 'string' ? obj.created : null
    };
  }

  if (typeof module !== 'undefined' && module.exports) module.exports = Save; else root.PlaySave = Save;
})(typeof window !== 'undefined' ? window : globalThis);
