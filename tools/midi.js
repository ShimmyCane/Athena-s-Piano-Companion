#!/usr/bin/env node
// Look at, check, edit and hear a MIDI take. No packages needed. Never commit a take or the audio made from it.
//   node tools/midi.js show  in.mid                    every note with its number, bar and beat
//   node tools/midi.js check in.mid                    only the notes worth a second look (same rules as the studio)
//   node tools/midi.js edit  in.mid out.mid OP...      edits, applied in the order given; note numbers are those `show` prints
//        from=G | from=G4     drop everything before the first such note and start the take there
//        drop=3,7-9           remove notes           bar-=12         remove a bar and close the gap
//        set=35:F#5           change a pitch         len=35:0.6      change a length (seconds)
//        move=35:-0.3         move a note (seconds)  legato=0.6      close gaps up to that many seconds
//        octave=-1            shift every note
//   node tools/midi.js wav   in.mid out.wav [bars=3-6] [marks]     sound it out; `marks` ticks before each suspect note
'use strict';
var fs = require('fs'), path = require('path');
var lib = path.join(__dirname, '..', 'sing', 'play along', 'js');
var Smf = require(path.join(lib, 'smf.js')), Writer = require(path.join(lib, 'smfwrite.js'));
var Check = require(path.join(__dirname, '..', 'js', 'notecheck.js'));

function fail(m) { console.error(m); process.exit(1); }
function round(x) { return Math.round(x * 1000) / 1000; }
function read(file) {
  var b = fs.readFileSync(file), ab = b.buffer.slice(b.byteOffset, b.byteOffset + b.length);
  var open = {}, notes = [], last = 0;
  Smf.parse(ab).forEach(function (e) {
    last = Math.max(last, e.t);
    if (open[e.note] !== undefined) { notes.push({ midi: e.note, start: open[e.note], dur: e.t - open[e.note] }); delete open[e.note]; }
    if (e.on) open[e.note] = e.t;
  });
  Object.keys(open).forEach(function (k) { notes.push({ midi: +k, start: open[k], dur: last + 0.5 - open[k] }); });
  var i = b.indexOf(Buffer.from([0xff, 0x51, 0x03]));
  return { bpm: i < 0 ? 120 : Math.round(60e6 / b.readUIntBE(i + 3, 3)), notes: sorted(notes.filter(function (n) { return n.dur > 0.01; })) };
}
function sorted(notes) { return Check.order(notes).map(function (i) { return notes[i]; }); }
function barSec(t) { return 240 / t.bpm; }
function barOf(t, n) { return Math.floor((n.start + 15 / t.bpm / 2) / barSec(t)); }   // as the studio counts bars
function line(t, n, i, why) {
  var beat = (n.start - barOf(t, n) * barSec(t)) * t.bpm / 60 + 1;
  return [String(i).padStart(4), 'bar ' + String(barOf(t, n) + 1).padEnd(3), 'beat ' + beat.toFixed(2), Check.name(n.midi).padEnd(4),
    'at ' + n.start.toFixed(2) + ' s', 'for ' + n.dur.toFixed(2) + ' s', why ? '  <- ' + why : ''].join('  ').trimEnd();
}
function midiOf(name) {
  var m = /^([A-G]#?)(-?\d+)?$/.exec(name); if (!m) fail('Not a note name: ' + name);
  return { pc: Check.NAMES.indexOf(m[1]), midi: m[2] === undefined ? null : Check.NAMES.indexOf(m[1]) + 12 * (+m[2] + 1) };
}

// ---- edits
function edit(t, ops) {
  ops.forEach(function (op) {
    var k = op.slice(0, op.indexOf('=')), v = op.slice(op.indexOf('=') + 1), at = v.split(':');
    var note = function () { var n = t.notes[+at[0]]; if (!n) fail('No note ' + at[0]); return n; };
    if (k === 'from') {
      var want = midiOf(v), i = t.notes.findIndex(function (n) { return want.midi === null ? n.midi % 12 === want.pc : n.midi === want.midi; });
      if (i < 0) fail('No ' + v + ' in the take');
      t.notes = t.notes.slice(i);
      var t0 = t.notes[0].start; t.notes.forEach(function (n) { n.start = round(n.start - t0); });
    } else if (k === 'drop') {
      var gone = {};
      v.split(',').forEach(function (r) { var a = r.split('-').map(Number); for (var j = a[0]; j <= (a.length > 1 ? a[1] : a[0]); j++) gone[j] = true; });
      t.notes = t.notes.filter(function (n, j) { return !gone[j]; });
    } else if (k === 'bar-') {
      var bar = +v - 1, len = barSec(t);
      var keep = t.notes.filter(function (n) { return barOf(t, n) !== bar; });
      keep.forEach(function (n) {
        if (barOf(t, n) > bar) n.start = Math.max(0, round(n.start - len));
        else if (n.start + n.dur > bar * len) n.dur = Math.max(0.05, round(bar * len - n.start));
      });
      t.notes = keep;
    } else if (k === 'set') note().midi = midiOf(at[1]).midi;
    else if (k === 'len') note().dur = +at[1];
    else if (k === 'move') note().start = Math.max(0, round(note().start + +at[1]));
    else if (k === 'legato') {
      for (var j = 0; j + 1 < t.notes.length; j++) {
        var a = t.notes[j], gap = t.notes[j + 1].start - a.start - a.dur;
        if (gap > 0.01 && gap <= +v + 0.001) a.dur = round(t.notes[j + 1].start - a.start);
      }
    } else if (k === 'octave') t.notes.forEach(function (n) { n.midi += 12 * +v; });
    else fail('Unknown edit: ' + op);
  });
  // `from`, `drop` and `bar-` renumber the notes for the edits after them
  t.notes = sorted(t.notes);
}

// ---- sound: a plain piano-like tone, 22050 Hz mono
function wav(t, marks, from, to) {
  var R = 22050, notes = t.notes.filter(function (n) { return n.start + n.dur > from && n.start < to; });
  if (!notes.length) fail('No notes there');
  var end = Math.min(to, Math.max.apply(null, notes.map(function (n) { return n.start + n.dur; }))) + 0.6;
  var pcm = new Float32Array(Math.ceil((end - from) * R));
  function tone(start, hz, dur, loud, decay) {
    var i0 = Math.round(start * R), len = Math.round((dur + 0.08) * R);
    for (var i = 0; i < len && i0 + i < pcm.length; i++) {
      if (i0 + i < 0) continue;
      var s = i / R, env = Math.min(1, s / 0.008) * Math.exp(-s * decay) * (s > dur ? Math.max(0, 1 - (s - dur) / 0.08) : 1);
      var w = 2 * Math.PI * hz * s;
      pcm[i0 + i] += loud * env * (Math.sin(w) + 0.4 * Math.sin(2 * w) + 0.15 * Math.sin(3 * w));
    }
  }
  var why = Check.problems(t.notes);
  notes.forEach(function (n) {
    tone(n.start - from, 440 * Math.pow(2, (n.midi - 69) / 12), n.dur, 0.2, 1.8);
    if (marks && why[t.notes.indexOf(n)]) tone(n.start - from - 0.12, 2400, 0.04, 0.12, 40);
  });
  var peak = pcm.reduce(function (a, v) { return Math.max(a, Math.abs(v)); }, 0), gain = peak > 0.95 ? 0.95 / peak : 1;
  var out = Buffer.alloc(44 + pcm.length * 2);
  out.write('RIFF', 0); out.writeUInt32LE(36 + pcm.length * 2, 4); out.write('WAVEfmt ', 8); out.writeUInt32LE(16, 16);
  out.writeUInt16LE(1, 20); out.writeUInt16LE(1, 22); out.writeUInt32LE(R, 24); out.writeUInt32LE(R * 2, 28);
  out.writeUInt16LE(2, 32); out.writeUInt16LE(16, 34); out.write('data', 36); out.writeUInt32LE(pcm.length * 2, 40);
  for (var i = 0; i < pcm.length; i++) out.writeInt16LE(Math.round(pcm[i] * gain * 32767), 44 + i * 2);
  return out;
}

var args = process.argv.slice(2), cmd = args[0], input = args[1];
if (!input || ['show', 'check', 'edit', 'wav'].indexOf(cmd) < 0) fail('Use: node tools/midi.js show|check|edit|wav in.mid ... (see the top of this file)');
var take = read(input);
if (cmd === 'show' || cmd === 'check') {
  var why = Check.problems(take.notes), count = Object.keys(why).length;
  console.log(take.notes.length + ' notes, ' + take.bpm + ' beats a minute, key ' + Check.NAMES[Check.key(take.notes)] + ' major, ' + count + ' to look at');
  take.notes.forEach(function (n, i) { if (cmd === 'show' || why[i]) console.log(line(take, n, i, why[i] && why[i].why + (why[i].fix ? ' (try: ' + Check.fixText(why[i].fix) + ')' : ''))); });
} else {
  var output = args[2]; if (!output) fail('Name the file to write');
  if (path.resolve(output) === path.resolve(input)) fail('Write to a new file, not over the take');
  if (cmd === 'edit') {
    edit(take, args.slice(3));
    fs.writeFileSync(output, Writer.write(take.notes.map(function (n) { return [n.midi, n.start, n.dur]; }), take.bpm));
  } else {
    var bars = /bars=(\d+)(?:-(\d+))?/.exec(args.slice(3).join(' '));
    var from = bars ? (+bars[1] - 1) * barSec(take) : 0, to = bars ? +(bars[2] || bars[1]) * barSec(take) : Infinity;
    fs.writeFileSync(output, wav(take, args.indexOf('marks') > 2, from, to));
  }
  console.log('Wrote ' + output + ' (' + take.notes.length + ' notes)');
}
