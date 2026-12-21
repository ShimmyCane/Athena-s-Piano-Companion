// Save file (format 1 and 2): round trip, refusal of unknown versions, validation of notes and tracks.
// Run: node --test "03 Projects/Athena's Sing Along/play along/tests/savefile.test.js"
const test = require('node:test');
const assert = require('node:assert');
const Save = require('../js/savefile.js');

const sampleRun = () => ({
  name: 'Do re mi (sung)',
  bpm: 100,
  created: '2026-12-17T10:00:00.000Z',
  notes: [[60, 0, 0.6], [62, 0.6, 0.6], [64, 1.2, 0.6]],
  track: [
    { t: -1.234, ms: [] },
    { t: 0.004, ms: [60.04] },
    { t: 0.5, ms: [60.0, 64.26] },
    { t: 1.1, ms: [62.0] },
  ],
  states: ['hit', 'close', null],
});

test('version 2 run round trip keeps notes, track (rounded), states, bpm and name', () => {
  const f = JSON.parse(Save.text(Save.run(sampleRun())));
  assert.strictEqual(f.format, 'athena-play-along');
  assert.strictEqual(f.version, 2);
  assert.strictEqual(f.kind, 'run');
  assert.strictEqual(f.unit, 'seconds');
  const r = Save.parse(f);
  assert.strictEqual(r.version, 2);
  assert.strictEqual(r.kind, 'run');
  assert.strictEqual(r.name, 'Do re mi (sung)');
  assert.strictEqual(r.bpm, 100);
  assert.strictEqual(r.created, '2026-12-17T10:00:00.000Z');
  assert.deepStrictEqual(r.notes, [[60, 0, 0.6], [62, 0.6, 0.6], [64, 1.2, 0.6]]);
  assert.deepStrictEqual(r.states, ['hit', 'close', null]);
  assert.deepStrictEqual(r.track, [
    [-1.23, []],
    [0, [60]],
    [0.5, [60, 64.3]],
    [1.1, [62]],
  ]);
});

test('track rounding: times to 0.01 s, midi to 0.1 semitone', () => {
  const f = Save.run({ notes: [[60, 0, 1]], track: [{ t: 0.12345, ms: [60.04, 61.06] }] });
  assert.deepStrictEqual(f.track, [[0.12, [60, 61.1]]]);
});

test('a run without states gets one null per note', () => {
  const f = Save.run({ notes: [[60, 0, 1], [62, 1, 1]], track: [] });
  assert.deepStrictEqual(f.states, [null, null]);
  const r = Save.parse(JSON.parse(JSON.stringify(f)));
  assert.deepStrictEqual(r.states, [null, null]);
  assert.deepStrictEqual(r.track, []);
});

test('version 2 without bpm is accepted (bpm null)', () => {
  const f = Save.run({ notes: [[60, 0, 1]], track: [] });
  delete f.bpm;
  assert.strictEqual(Save.parse(f).bpm, null);
});

test('version 1 tune round trip is unchanged', () => {
  const f = Save.tune({ name: 'Do re mi', kind: 'tune', source: 'tune', bpm: 100, created: '2026-12-16T12:00:00.000Z',
    notes: [[60, 0, 0.6], [62, 0.6, 0.6000001]] });
  assert.deepStrictEqual(f, {
    format: 'athena-play-along', version: 1, name: 'Do re mi', kind: 'tune', unit: 'seconds', source: 'tune',
    created: '2026-12-16T12:00:00.000Z', bpm: 100, notes: [[60, 0, 0.6], [62, 0.6, 0.6]],
  });
  const r = Save.parse(JSON.parse(JSON.stringify(f)));
  assert.deepStrictEqual(r, { version: 1, kind: 'tune', name: 'Do re mi', notes: [[60, 0, 0.6], [62, 0.6, 0.6]] });
});

test('version 1 take keeps kind take', () => {
  const f = Save.tune({ name: 'My free play', kind: 'take', source: 'free-play', bpm: 100, notes: [[60, 0.5, 0.25]] });
  assert.strictEqual(Save.parse(f).kind, 'take');
});

test('version 1 keeps the old messages for bad notes', () => {
  const base = Save.tune({ name: 'x', notes: [[60, 0, 1]] });
  assert.throws(() => Save.parse({ ...base, notes: [] }), /between 1 and 256 notes/);
  assert.throws(() => Save.parse({ ...base, notes: [[30, 0, 1]] }), /Note 1 should be \[midi 36 to 96/);
  assert.throws(() => Save.parse({ ...base, notes: [[60, -1, 1]] }), /Note 1/);
  assert.throws(() => Save.parse({ ...base, notes: [[60, 0, 31]] }), /Note 1/);
  assert.throws(() => Save.parse({ ...base, notes: [[60.5, 0, 1]] }), /Note 1/);
});

test('a version 1 file marked as a run is refused', () => {
  const f = { ...Save.tune({ name: 'x', notes: [[60, 0, 1]] }), kind: 'run' };
  assert.throws(() => Save.parse(f), /version 2/);
});

test('unknown versions are refused with a message', () => {
  for (const v of [0, 3, 2.5, '2', undefined]) {
    const f = { format: 'athena-play-along', version: v, unit: 'seconds', kind: 'run', notes: [[60, 0, 1]], track: [] };
    assert.throws(() => Save.parse(f), /this page reads versions 1 and 2/);
  }
});

test('wrong format and missing unit are refused', () => {
  assert.throws(() => Save.parse({ format: 'other', version: 1 }), /not an Athena play along save file/);
  assert.throws(() => Save.parse(null), /not an Athena play along save file/);
  const f = Save.run({ notes: [[60, 0, 1]], track: [] });
  assert.throws(() => Save.parse({ ...f, unit: 'beats' }), /does not use seconds/);
});

test('version 2 must be kind run', () => {
  const f = Save.run({ notes: [[60, 0, 1]], track: [] });
  assert.throws(() => Save.parse({ ...f, kind: 'tune' }), /kind "run"/);
});

test('bad notes in a run are refused', () => {
  const f = Save.run({ notes: [[60, 0, 1]], track: [] });
  assert.throws(() => Save.parse({ ...f, notes: [[60, 0]] }), /Note 1/);
  assert.throws(() => Save.parse({ ...f, notes: [[100, 0, 1]] }), /Note 1/);
  assert.throws(() => Save.parse({ ...f, notes: [[60, 0, 1], [60, 1, 0]] }), /Note 2/);
  assert.throws(() => Save.parse({ ...f, notes: 'abc' }), /between 1 and 256/);
});

test('bad tracks are refused with a message', () => {
  const f = Save.run({ notes: [[60, 0, 1]], track: [] });
  assert.throws(() => Save.parse({ ...f, track: undefined }), /pitch track/);
  assert.throws(() => Save.parse({ ...f, track: [[0]] }), /Track reading 1 should be/);
  assert.throws(() => Save.parse({ ...f, track: [['0', [60]]] }), /Track reading 1 should be/);
  assert.throws(() => Save.parse({ ...f, track: [[0, 60]] }), /Track reading 1 should be/);
  assert.throws(() => Save.parse({ ...f, track: [[0, [60, 61, 62, 63, 64, 65, 66, 67, 68, 69, 70, 71, 72]]] }), /Track reading 1 should be/);
  assert.throws(() => Save.parse({ ...f, track: [[0, [200]]] }), /not a MIDI number/);
  assert.throws(() => Save.parse({ ...f, track: [[0, ['60']]] }), /not a MIDI number/);
  assert.throws(() => Save.parse({ ...f, track: [[1, []], [0.5, []]] }), /out of time order/);
  assert.throws(() => Save.parse({ ...f, track: [[8000, []]] }), /Track reading 1/);
});

test('bad states and bpm are refused', () => {
  const f = Save.run({ notes: [[60, 0, 1], [62, 1, 1]], track: [] });
  assert.throws(() => Save.parse({ ...f, states: ['hit'] }), /one per note/);
  assert.throws(() => Save.parse({ ...f, states: ['hit', 'great'] }), /Hit state 2/);
  assert.throws(() => Save.parse({ ...f, bpm: 0 }), /bpm/);
  assert.throws(() => Save.parse({ ...f, bpm: '100' }), /bpm/);
});

test('an empty track is valid', () => {
  const r = Save.parse(Save.run({ notes: [[60, 0, 1]], track: [] }));
  assert.deepStrictEqual(r.track, []);
});
