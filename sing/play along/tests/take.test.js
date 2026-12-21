// Athena's take helper. Run: node --test tests/chord.test.js tests/smf.test.js tests/take.test.js (from the play along folder)
const test = require('node:test');
const assert = require('node:assert');
const Take = require('../js/take.js');

// a track sampled every 1/60 s, with the pitches sung at each sample
function track(spec) {
  const out = [];
  for (const [from, to, ms] of spec) for (let t = from; t <= to + 1e-9; t += 1 / 60) out.push({ t: +t.toFixed(4), ms });
  return out;
}

test('a steady pitch is one note from its first to its last sample', () => {
  const segs = Take.segments(track([[1, 2, [60]]]));
  assert.strictEqual(segs.length, 1);
  assert.strictEqual(segs[0].midi, 60);
  assert.ok(Math.abs(segs[0].start - 1) < 1e-6);
  assert.ok(Math.abs(segs[0].end - 2) < 0.02);
});

test('a short gap inside a note is joined; a long gap makes two notes', () => {
  const joined = Take.segments(track([[1, 2, [64]], [2.05, 3, [64]]]));
  assert.strictEqual(joined.length, 1);
  const split = Take.segments(track([[1, 2, [64]], [2.5, 3, [64]]]));
  assert.strictEqual(split.length, 2);
});

test('a chord gives a note for each pitch, starting together', () => {
  const segs = Take.segments(track([[1, 2, [60, 64, 67]]]));
  assert.deepStrictEqual(segs.map(s => s.midi).sort((a, b) => a - b), [60, 64, 67]);
});

test('a run shorter than 0.08 s is dropped; an empty or missing track gives no notes', () => {
  assert.deepStrictEqual(Take.segments(track([[1, 1.02, [60]]])), []);
  assert.deepStrictEqual(Take.segments([]), []);
  assert.deepStrictEqual(Take.segments(undefined), []);
  assert.deepStrictEqual(Take.segments([{ t: 1 }, { t: 1.5, ms: [] }]), []);
});

test('segments are in start order', () => {
  const segs = Take.segments(track([[3, 4, [70]], [1, 2, [60]]]));
  assert.deepStrictEqual(segs.map(s => s.midi), [60, 70]);
});

test('at: the pitches sounding at a time', () => {
  const segs = Take.segments(track([[1, 2, [60]], [1.5, 2.5, [67]]]));
  assert.deepStrictEqual(Take.at(segs, 0.5), []);
  assert.deepStrictEqual(Take.at(segs, 1.2), [60]);
  assert.deepStrictEqual(Take.at(segs, 1.8).sort((a, b) => a - b), [60, 67]);
  assert.deepStrictEqual(Take.at(segs, 2.4), [67]);
});

test('upTo: only what has begun by a time, cut off at that time', () => {
  const segs = Take.segments(track([[1, 2, [60]], [3, 4, [62]]]));
  const now = Take.upTo(segs, 1.5);
  assert.strictEqual(now.length, 1);
  assert.strictEqual(now[0].midi, 60);
  assert.strictEqual(now[0].end, 1.5);
  assert.deepStrictEqual(Take.upTo(segs, 0.5), []);
  assert.strictEqual(Take.upTo(segs, 10).length, 2);
  assert.strictEqual(Take.upTo(segs, 10)[1].end, segs[1].end);
});
