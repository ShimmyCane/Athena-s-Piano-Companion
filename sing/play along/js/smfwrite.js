// Athena's play along: writes a Standard MIDI File (format 1, one track, 480 ticks a quarter note) from timed notes. Pure: node can test it.
// Input: notes as [midi, start in seconds, length in seconds], and the tempo in beats a minute (the page's Speed).
// The file's tempo is set by a meta event, so the times read back in seconds (see smf.js).
(function (root) {
  'use strict';
  var Out = {};
  var PPQ = 480, VEL = 100;

  function be(n, bytes) { var out = []; for (var i = bytes - 1; i >= 0; i--) out.push(Math.floor(n / Math.pow(256, i)) & 255); return out; }
  function ascii(s) { var out = []; for (var i = 0; i < s.length; i++) out.push(s.charCodeAt(i)); return out; }
  // variable-length quantity: seven bits a byte, high bit set on all but the last byte
  function vlq(n) {
    var out = [n & 127];
    n = Math.floor(n / 128);
    while (n > 0) { out.unshift((n & 127) | 128); n = Math.floor(n / 128); }
    return out;
  }

  function write(notes, bpm) {
    bpm = +bpm > 0 ? +bpm : 100;
    var us = Math.round(60000000 / bpm);                 // microseconds a quarter note, as the tempo event stores it
    var ticksPerSec = PPQ * 1000000 / us;
    var evs = [], seq = 0;
    (notes || []).forEach(function (n) {
      var midi = Math.max(0, Math.min(127, Math.round(n[0])));
      var on = Math.max(0, Math.round(n[1] * ticksPerSec));
      var off = Math.round((n[1] + n[2]) * ticksPerSec);
      if (off <= on) off = on + 1;                       // a note always has some length
      evs.push({ tick: on, rank: 1, seq: seq++, note: midi, on: true });
      evs.push({ tick: off, rank: 0, seq: seq++, note: midi, on: false });   // at the same tick, note offs come before note ons
    });
    evs.sort(function (a, b) { return a.tick - b.tick || a.rank - b.rank || a.seq - b.seq; });

    var trk = [], last = 0, i;
    trk.push(0, 0xff, 0x51, 0x03);                       // tempo meta event at tick 0
    trk.push.apply(trk, be(us, 3));
    evs.forEach(function (e) {
      trk.push.apply(trk, vlq(e.tick - last)); last = e.tick;
      if (e.on) trk.push(0x90, e.note, VEL); else trk.push(0x80, e.note, 0);
    });
    trk.push(0, 0xff, 0x2f, 0);                          // end of track

    var bytes = ascii('MThd').concat(be(6, 4), be(1, 2), be(1, 2), be(PPQ, 2));
    bytes = bytes.concat(ascii('MTrk'), be(trk.length, 4));
    for (i = 0; i < trk.length; i++) bytes.push(trk[i]);
    return new Uint8Array(bytes);
  }

  Out.write = write;
  if (typeof module !== 'undefined' && module.exports) module.exports = Out; else root.SmfWrite = Out;
})(typeof window !== 'undefined' ? window : globalThis);
