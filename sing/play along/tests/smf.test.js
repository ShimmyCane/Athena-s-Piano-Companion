// Standard MIDI File reader: a C-E-G chord with a tempo of 120 beats a minute. Run: node --test "play along/tests/"
const test = require('node:test');
const assert = require('node:assert');
const Smf = require('../js/smf.js');

function smfChord() {
  const b = [];
  const be = (n, len) => { for (let i = len - 1; i >= 0; i--) b.push((n >> (8 * i)) & 255); };
  const vlq = n => { const out = [n & 127]; n >>= 7; while (n) { out.unshift((n & 127) | 128); n >>= 7; } return out; };
  for (const c of 'MThd') b.push(c.charCodeAt(0));
  be(6, 4); be(0, 2); be(1, 2); be(480, 2);
  const trk = [];
  trk.push(...vlq(0), 0xff, 0x51, 3, 0x07, 0xa1, 0x20);          // tempo: 500000 microseconds a beat (120 beats a minute)
  [60, 64, 67].forEach(n => trk.push(...vlq(0), 0x90, n, 100));
  trk.push(...vlq(480), 0x80, 60, 0);                             // half a second later, the chord ends
  trk.push(...vlq(0), 0x80, 64, 0); trk.push(...vlq(0), 0x80, 67, 0);
  trk.push(...vlq(0), 0xff, 0x2f, 0);
  for (const c of 'MTrk') b.push(c.charCodeAt(0));
  be(trk.length, 4); b.push(...trk);
  return new Uint8Array(b).buffer;
}

test('reads note on and note off at the right times (120 beats a minute)', () => {
  const ev = Smf.parse(smfChord());
  const ons = ev.filter(e => e.on).map(e => e.note).sort((a, b) => a - b);
  assert.deepStrictEqual(ons, [60, 64, 67]);
  const offs = ev.filter(e => !e.on);
  assert.strictEqual(offs.length, 3);
  assert.ok(Math.abs(offs[0].t - 0.5) < 1e-9, 'the first note off is half a second in');
  assert.ok(ev.filter(e => e.on).every(e => e.t === 0));
});

test('rejects a file that is not MIDI', () => {
  assert.throws(() => Smf.parse(new TextEncoder().encode('hello world, not midi').buffer), /not a MIDI file/);
});
