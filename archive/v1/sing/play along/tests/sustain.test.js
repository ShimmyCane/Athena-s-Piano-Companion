// Sustain pedal (CC64) and held notes with velocity. Run: node --test "play along/tests/"
const test = require('node:test');
const assert = require('node:assert');
const Sustain = require('../js/sustain.js');

const on = (n, v = 100) => [0x90, n, v];
const off = n => [0x80, n, 0];
const pedal = v => [0xB0, 64, v];

test('pedal down keeps a released note; pedal up releases it', () => {
  const k = new Sustain.Keys();
  k.feed(on(60));
  assert.deepStrictEqual(k.feed(pedal(127)), [60]);
  assert.deepStrictEqual(k.feed(off(60)), [60], 'note-off under the pedal does not release');
  assert.strictEqual(k.sustained(60), true);
  assert.deepStrictEqual(k.feed(pedal(0)), [], 'pedal up releases it');
});

test('a note still held when the pedal goes up stays held', () => {
  const k = new Sustain.Keys();
  k.feed(pedal(127));
  k.feed(on(64));
  k.feed(on(67));
  k.feed(off(64));
  assert.deepStrictEqual(k.notes(), [64, 67], 'released 64 sustained, 67 still down');
  assert.deepStrictEqual(k.feed(pedal(10)), [67], 'pedal up: only the key still down remains');
});

test('without the pedal a note-off releases at once, and value 63 is up', () => {
  const k = new Sustain.Keys();
  k.feed(on(60));
  assert.deepStrictEqual(k.feed(off(60)), []);
  k.feed(pedal(64));
  assert.strictEqual(k.pedalDown, true, '64 is down');
  k.feed(pedal(63));
  assert.strictEqual(k.pedalDown, false, '63 is up');
});

test('a re-struck note is held again, keeps its place, takes the new velocity', () => {
  const k = new Sustain.Keys();
  k.feed(on(60, 50));
  k.feed(on(64, 90));
  k.feed(pedal(127));
  k.feed(off(60));                       // sustained
  assert.deepStrictEqual(k.feed(on(60, 120)), [60, 64], 'struck again: still in its place');
  assert.strictEqual(k.velocity(60), 120);
  assert.strictEqual(k.sustained(60), false, 'key is down again');
  k.feed(off(60));                       // released under the pedal once more
  assert.deepStrictEqual(k.notes(), [60, 64]);
  assert.deepStrictEqual(k.feed(pedal(0)), [64], '64 is still down, so it stays; 60 is released');
});

test('note-on with velocity 0 is a note-off; velocity is kept for held notes', () => {
  const k = new Sustain.Keys();
  k.feed(on(72, 100));
  assert.strictEqual(k.velocity(72), 100);
  assert.deepStrictEqual(k.feed([0x90, 72, 0]), []);
  assert.strictEqual(k.velocity(72), 0, 'not held: velocity 0');
});

test('reset clears keys and the pedal', () => {
  const k = new Sustain.Keys();
  k.feed(pedal(127));
  k.feed(on(60));
  k.reset();
  assert.deepStrictEqual(k.notes(), []);
  assert.strictEqual(k.pedalDown, false);
});
