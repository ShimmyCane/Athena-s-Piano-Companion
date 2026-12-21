// Sing along: the song shifts, the range and the note maths. Run: node --test "03 Projects/Athena's Sing Along/tests/"
const test = require('node:test');
const assert = require('node:assert');
const Songs = require('../js/songs.js');

test('the range fits a song inside the singer\'s comfortable range, centred when it can be', () => {
  const reach = Songs.LIST[0].notes;          // 64 to 72
  assert.strictEqual(Songs.shiftFor(reach, { range: { lo: 57, hi: 74 }, fit: true }), -2);
});

test('a song that cannot fit is centred, and clamped when it fits', () => {
  const twinkle = Songs.LIST[2].notes;        // 60 to 69, wider than 50 to 58
  assert.strictEqual(Songs.shiftFor(twinkle, { range: { lo: 50, hi: 58 }, fit: true }), -10);
});

test('keep the last pitch matches the centre of the previous song', () => {
  const mary = Songs.LIST[3].notes;
  assert.strictEqual(Songs.shiftFor(mary, { keep: true, keepCenter: Songs.center(Songs.LIST[2].notes) }), 1);
});

test('the range needs enough steady notes and a real spread', () => {
  assert.ok(Songs.rangeFrom(Array(20).fill(55), Array(20).fill(72)).lo === 55);
  assert.ok(Songs.rangeFrom([60], [70]).error);
  assert.ok(Songs.rangeFrom(Array(20).fill(60), Array(20).fill(62)).error);
});

test('applying edits and a shift moves each note by whole keys', () => {
  const out = Songs.apply([{ midi: 60, start: 0, dur: 1 }], [2], -1);
  assert.strictEqual(out[0].midi, 61);
});
