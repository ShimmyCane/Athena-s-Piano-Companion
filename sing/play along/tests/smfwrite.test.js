// Standard MIDI File writer: header bytes, the tempo event, and a round trip through the reader (smf.js). Run with the other node tests: node --test "play along/tests/smf.test.js" "play along/tests/smfwrite.test.js" "play along/tests/chord.test.js"
const test = require('node:test');
const assert = require('node:assert');
const SmfWrite = require('../js/smfwrite.js');
const Smf = require('../js/smf.js');

const ascii = (u8, o, n) => String.fromCharCode(...u8.slice(o, o + n));
const u32 = (u8, o) => ((u8[o] << 24) | (u8[o + 1] << 16) | (u8[o + 2] << 8) | u8[o + 3]) >>> 0;
const u16 = (u8, o) => (u8[o] << 8) | u8[o + 1];

test('header: MThd, length 6, format 1, one track, 480 ticks a quarter note', () => {
  const b = SmfWrite.write([[60, 0, 0.5]], 100);
  assert.ok(b instanceof Uint8Array);
  assert.strictEqual(ascii(b, 0, 4), 'MThd');
  assert.strictEqual(u32(b, 4), 6);
  assert.strictEqual(u16(b, 8), 1, 'format 1');
  assert.strictEqual(u16(b, 10), 1, 'one track');
  assert.strictEqual(u16(b, 12), 480, 'ticks per quarter note');
  assert.strictEqual(ascii(b, 14, 4), 'MTrk');
});

test('tempo event: 100 beats a minute is 600000 microseconds a quarter note', () => {
  const b = SmfWrite.write([], 100);
  // MTrk at 14, length at 18, track data from 22: delta 0, FF 51 03, then three bytes
  assert.deepStrictEqual([...b.slice(22, 29)], [0x00, 0xff, 0x51, 0x03, 0x09, 0x27, 0xc0]);
});

test('an empty tune ends with end of track', () => {
  const b = SmfWrite.write([], 100);
  assert.deepStrictEqual([...b.slice(b.length - 3)], [0xff, 0x2f, 0x00]);
});

test('round trip at 100 beats a minute: note numbers and times in seconds', () => {
  const notes = [[60, 0, 0.5], [64, 0.5, 0.5], [67, 0.6, 1.0]];
  const ev = Smf.parse(SmfWrite.write(notes, 100).buffer);
  const ons = ev.filter(e => e.on).map(e => [e.note, +e.t.toFixed(6)]);
  assert.deepStrictEqual(ons, [[60, 0], [64, 0.5], [67, 0.6]]);
  const offs = ev.filter(e => !e.on).map(e => [e.note, +e.t.toFixed(6)]).sort((a, b) => a[1] - b[1]);
  assert.deepStrictEqual(offs, [[60, 0.5], [64, 1.0], [67, 1.6]]);
});

test('round trip at another tempo (120 beats a minute), with a long note and a long time', () => {
  const notes = [[48, 2.25, 0.75], [72, 200, 2]];
  const ev = Smf.parse(SmfWrite.write(notes, 120).buffer);
  const ons = ev.filter(e => e.on).map(e => [e.note, +e.t.toFixed(4)]);
  assert.deepStrictEqual(ons, [[48, 2.25], [72, 200]]);
  const offs = ev.filter(e => !e.on).map(e => [e.note, +e.t.toFixed(4)]).sort((a, b) => a[1] - b[1]);
  assert.deepStrictEqual(offs, [[48, 3], [72, 202]]);
});

test('same pitch back to back: the note off comes before the next note on at the same tick', () => {
  const ev = Smf.parse(SmfWrite.write([[60, 0, 0.5], [60, 0.5, 0.5]], 100).buffer);
  const atHalf = ev.filter(e => Math.abs(e.t - 0.5) < 1e-6).map(e => e.on);
  assert.deepStrictEqual(atHalf, [false, true]);
});

test('velocity: note on 100; a chord is sorted by time', () => {
  const b = SmfWrite.write([[60, 0, 1], [64, 0, 1]], 100);
  const ev = Smf.parse(b.buffer);
  assert.ok(ev.filter(e => e.on).every(e => e.vel === 100));
  assert.strictEqual(ev.filter(e => e.on && e.t === 0).length, 2);
});
