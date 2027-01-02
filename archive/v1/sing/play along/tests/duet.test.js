// Piano duet voicing: a major triad one octave below each melody note. Run: node --test "play along/tests/duet.test.js"
const test = require('node:test');
const assert = require('node:assert');
const Duet = require('../js/duet.js');

test('a note gives root, major third and fifth, an octave lower', () => {
  assert.deepStrictEqual(Duet.voicing(60), [48, 52, 55]);   // C4 under: C3 E3 G3
  assert.deepStrictEqual(Duet.voicing(69), [57, 61, 64]);   // A4 under: A3 C#4 E4
});

test('the third is four semitones and the fifth seven above the root', () => {
  for (let m = 36; m <= 96; m++) {
    const [r, t, f] = Duet.voicing(m);
    assert.strictEqual(t - r, 4);
    assert.strictEqual(f - r, 7);
    assert.strictEqual(r, m - 12);
  }
});

test('each melody note gives three parts with the same start and length', () => {
  const notes = [{ midi: 60, start: 0, dur: 0.6 }, { midi: 64, start: 0.6, dur: 1.2 }];
  const parts = Duet.parts(notes);
  assert.strictEqual(parts.length, 6);
  assert.deepStrictEqual(parts.slice(0, 3).map(p => p.midi), [48, 52, 55]);
  assert.deepStrictEqual(parts.slice(3).map(p => p.midi), [52, 56, 59]);
  parts.slice(0, 3).forEach(p => assert.deepStrictEqual([p.start, p.dur], [0, 0.6]));
  parts.slice(3).forEach(p => assert.deepStrictEqual([p.start, p.dur], [0.6, 1.2]));
});

test('no notes gives no parts, and the input is not changed', () => {
  assert.deepStrictEqual(Duet.parts([]), []);
  assert.deepStrictEqual(Duet.parts(undefined), []);
  const notes = [{ midi: 67, start: 2, dur: 1 }];
  Duet.parts(notes);
  assert.deepStrictEqual(notes, [{ midi: 67, start: 2, dur: 1 }]);
});
