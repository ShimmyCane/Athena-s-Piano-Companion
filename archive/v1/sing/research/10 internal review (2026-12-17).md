# 10. Internal review of the two pages (2026-12-17)

Reviewed against the schematic's intent: a child practises voice and piano, with a clear picture, few options and short words, and her recordings kept on the device. Family notes and the version log go to the family database.

## How it works now

- **Sing along** (`index.html`): one circle; Listen, then Record with a count-in; the take is drawn over the bars; Play both. Settings: songs (drag bars, keep pitch, Hold longer), voice range, notes and version log (family database), sound and look.
- **Play along** (`play along/`): falling notes onto a hit line over a piano keyboard. Input is a microphone (one note, or a chord) or a wired MIDI keyboard. Modes: Listen, Sing, Free play, Replay, a file loader and a save file (format version 1). Settings: Tempo, Piano and notes, MIDI keyboard, test device, mic sensitivity, sound.

## Where it matches the intent

- Few words on the main screen, one fixed set of main controls.
- Recordings stay on the device; the family database holds the sing-along notes and version log.
- Errors are shown only when asked (Show errors), and the page carries on without the database.
- Stuck notes, pitch view, save format and the test device are in place.

## Where it falls short of the intent

1. **Play along has no notes-for-improvement panel.** The sing-along sends notes to the family database; the play-along page has no way to do that. The intent is for both.
2. **Timing is not fair for a child on a keyboard.** A late but right note can be marked wrong. There is no delay setting.
3. **Settings are long and not collapsible.** Play along has about ten panels that stay open. The house rule for panels is a header with ▸/▾, so they fold away. This works against "few options".
4. **The buttons cover the lanes.** On a phone the main buttons sit over the left of the falling notes. The rule is to keep the main action in a fixed bottom row and keep the picture clear.
5. **Some words are long for a child.** For example "Recording: 3 notes so far. Stop keeps it." and "Mic level". Short labels are the rule (F3, F9).
6. **Replay of a sung run shows one line.** A chord is not replayed as a chord.
7. **Only one device, no picker.** When two MIDI devices are connected, the first one is used.
8. **Sustain pedal missing.** A held note can't be held after the key is released, which matters for the holding practice.
9. **No automated tests in the repo.** The pure logic (song shifts, the MIDI file parser, the chord detector) is testable in node, but the tests were ad hoc.
10. **Small dead code.** `inputPitch` in `play along/js/rain.js` is no longer called.
11. **The sing-along has no save of a take.** Only the play along has the save format.

## Free to-do items, ranked by how well they fit the intent

Small and clear, can be done without a decision:

1. Collapsible settings panels, closed by default on a small screen (house rule; reduces options). Both pages.
2. Remove the unused `inputPitch` and recheck the settings handlers.
3. Shorter words on the main screen (for example "Recording: 3" and "Stop keeps it").
4. Move Listen, Sing, Replay, Free play and Stop into one bottom row, away from the lanes (maximise-canvas).
5. Move the pure logic to a `tests/` folder with node tests (songs, the MIDI file parser, the chord harmonic sum).

Larger, but needed for the intent:

6. Notes for improvement in play along, sent to the family database (the same table as the sing-along, with a page tag).
7. Keyboard delay setting, adjusted by a tap test.
8. Device picker when more than one MIDI device is connected.
9. Replay of a sung run that shows chords.
10. Sustain pedal (CC64), agreed for later.

## Questions for Jimmy

1. Should the two pages become one app, with one picture and a mode switch (sing with the circle, or play with the keyboard)? Or stay separate?
2. Should the piano play Athena's part while she sings, so the two work as a duet, or should the piano stay for practice only?
