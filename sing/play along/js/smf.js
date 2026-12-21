// Athena's play along: reads a Standard MIDI File (format 0 or 1) into timed note on and note off events. Pure: node can test it.
(function (root) {
  'use strict';
  var Smf = {};
    // Standard MIDI File: ticks to seconds with the tempo changes; note on and note off only.
  function parse(buf) {
      var d = new DataView(buf), p = 0, i;
      function str(o) { return String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3)); }
      if (d.byteLength < 14 || str(0) !== 'MThd') throw new Error('This is not a MIDI file.');
      var hdrLen = d.getUint32(4), ntrks = d.getUint16(10), div = d.getUint16(12);
      if (div & 0x8000) throw new Error('This MIDI file uses SMPTE timing, which is not supported.');
      p = 8 + hdrLen;
      var ev = [];
      function varlen(q) { var v = 0, b; do { b = d.getUint8(q++); v = (v << 7) | (b & 0x7f); } while (b & 0x80); return [v, q]; }
      for (i = 0; i < ntrks && p + 8 <= d.byteLength; i++) {
        if (str(p) !== 'MTrk') break;
        var end = Math.min(d.byteLength, p + 8 + d.getUint32(p + 4)), q = p + 8, tick = 0, status = 0, r;
        while (q < end) {
          r = varlen(q); tick += r[0]; q = r[1];
          var s = d.getUint8(q);
          if (s & 0x80) { status = s; q++; }
          if (status === 0xff) {
            var mt = d.getUint8(q++); r = varlen(q); q = r[1];
            if (mt === 0x51) ev.push({ tick: tick, tempo: (d.getUint8(q) << 16) | (d.getUint8(q + 1) << 8) | d.getUint8(q + 2) });
            q += r[0]; status = 0;
          } else if (status === 0xf0 || status === 0xf7) { r = varlen(q); q = r[1] + r[0]; status = 0; }
          else {
            var kind = status & 0xf0, n1 = d.getUint8(q++), n2 = (kind === 0xc0 || kind === 0xd0) ? 0 : d.getUint8(q++);
            if (kind === 0x90 || kind === 0x80) ev.push({ tick: tick, on: kind === 0x90 && n2 > 0, note: n1, vel: n2 });
          }
        }
        p = end;
      }
      ev.sort(function (a, b) { return a.tick - b.tick; });
      var sec = 0, last = 0, us = 500000, out = [];
      ev.forEach(function (e) {
        sec += (e.tick - last) * us / (div * 1e6); last = e.tick;
        if (e.tempo) us = e.tempo; else out.push({ t: sec, on: e.on, note: e.note, vel: e.vel });
      });
      return out;
  }
  Smf.parse = parse;
  if (typeof module !== 'undefined' && module.exports) module.exports = Smf; else root.Smf = Smf;
})(typeof window !== 'undefined' ? window : globalThis);
