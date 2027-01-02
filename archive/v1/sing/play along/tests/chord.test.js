// Chord finder: a known spectrum gives the known notes. Run: node --test "play along/tests/"
const test = require('node:test');
const assert = require('node:assert');
const Chord = require('../js/chord.js');

const SR = 44100, N = 8192, BIN = SR / N, NB = N / 2;
// put a peak (with two overtones) for each note into a dB spectrum; quiet everywhere else
function spectrumFor(midis) {
  const db = new Float32Array(NB).fill(-120);
  for (const m of midis) {
    const f = 440 * Math.pow(2, (m - 69) / 12);
    [[1, -20], [2, -26], [3, -30]].forEach(([k, level]) => {
      const b = Math.round(f * k / BIN);
      if (b < NB) db[b] = Math.max(db[b], level);
    });
  }
  return db;
}
const sorted = a => a.slice().sort((x, y) => x - y);

test('a single note is one note (no octave ghost below it)', () => {
  assert.deepStrictEqual(sorted(Chord.find(spectrumFor([64]), BIN, SR)), [64]);
  assert.deepStrictEqual(sorted(Chord.find(spectrumFor([60]), BIN, SR)), [60]);
});

test('a C-E-G chord is three notes', () => {
  assert.deepStrictEqual(sorted(Chord.find(spectrumFor([60, 64, 67]), BIN, SR)), [60, 64, 67]);
});

test('silence gives no notes', () => {
  assert.deepStrictEqual(Chord.find(new Float32Array(NB).fill(-120), BIN, SR), []);
});
