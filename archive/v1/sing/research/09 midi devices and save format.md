# 09. MIDI devices and the save file

Date: 2026-12-16. Owner: Jimmy. Research by Claude, from a short search (sources at the end).

## Decided

- **Target:** a web browser, with a **wired** MIDI device through an **OTG cable**. Web MIDI needs a browser that has it:
  Chrome or Edge on a computer, and Chrome on Android. Safari on iPhone and iPad does not have Web MIDI.
- **iPad route:** only through an app that runs web pages with Web MIDI, such as Web MIDI Browser or MIDIWeb Browser. Not tested.
- **Stuck notes:** when the set of MIDI devices changes, notes held on the old set are cleared. A note-off from a device that has gone never arrives.
- **Foot pedal (sustain, CC64):** a future item. Useful for holding notes, which is the practice goal in note 1 of the Sing along notes.
- **Save file:** version 1 of the format below.

## Ranked considerations (most important first, for this project)

1. **Which browser reads the keyboard.** Decided: a browser with Web MIDI, wired. Safari is out.
2. **Latency and timing.** Judging windows are tight. Wired is lower-latency than Bluetooth. A "keyboard delay" setting, adjusted by a tap test, would stop a late but correct note being marked wrong. Not built yet.
3. **Stuck notes and disconnects.** Done (see Decided).
4. **Choosing the device, and power.** The page uses the first input it finds. A keyboard with an OTG adapter may need its own power, and may expose more than one port. A picker is not built yet.
5. **Foot pedal (sustain).** Future.
6. **Octave shift and key range.** Some keyboards have octave buttons that change the note numbers. The app limits notes to MIDI 36 to 96. A child can leave the range without knowing.
7. **Speaker sound picked up by the microphone.** With the mic on and sound from speakers, the tones can be judged as singing. Headphones remove this. Output routing exists for headphones where the browser can choose the output.
8. **Velocity (how hard a key is pressed).** Ignored for now. Could later set loudness or expression.
9. **Saving a recording as a MIDI file.** Nice to have. The save file below is the project's own format.
10. **Several devices at once, MIDI clock, pitch bend.** Low for this project.

## The save file, version 1

A JSON file, extension `.athena.json`. One file holds one tune (to play along with) or one take (what was played).

```json
{
  "format": "athena-play-along",
  "version": 1,
  "name": "Do re mi (C major)",
  "kind": "tune",
  "unit": "seconds",
  "source": "tune",
  "created": "2026-12-16T12:00:00.000Z",
  "bpm": 100,
  "notes": [[60, 0, 0.6], [62, 0.6, 0.6], [64, 1.2, 0.6]]
}
```

- `format` must be `athena-play-along`. `version` must be `1`. `unit` must be `seconds`.
- `kind`: `tune` or `take`. `source`: `tune`, `free-play` (a take made by the piano), or a later value such as `midi-file`.
- `notes`: each is `[midi, start in seconds, length in seconds]`. MIDI 36 to 96. At most 256 notes. Start 0 or more, length above 0 and up to 30 seconds.
- Times are in seconds, so a file plays back at the speed it was made, whatever the Speed setting is now.
- `bpm` is for reference only. It does not change the notes.
- Gaps between notes are rests. A tune loaded from a save file keeps its exact timing (no note stretching).
- Older note files (a list of `[midi, start beat, length beats]`, up to 64 notes) still load.
- Not in version 1: a sustain pedal, velocity, several tracks, and the sung run's pitch track. Those need a version 2.

The page saves with "💾 Save this tune" in the Songs settings, and loads with "📂 Load a file of notes". A file of another version is refused with a message.

## The save file, version 2: a sung run

Added 2026-12-17 (version 0.1.22). Version 1 above is unchanged.

```json
{
  "format": "athena-play-along",
  "version": 2,
  "name": "Do re mi (sung)",
  "kind": "run",
  "unit": "seconds",
  "source": "sung-run",
  "created": "2026-12-17T10:00:00.000Z",
  "bpm": 100,
  "notes": [[60, 0, 0.6], [62, 0.6, 0.6], [64, 1.2, 0.6]],
  "track": [[-1.23, []], [0, [60]], [0.5, [60, 64.3]], [1.1, [62]]],
  "states": ["hit", "close", null]
}
```

- `format` must be `athena-play-along`. `version` must be `2`. `kind` must be `run`. `unit` must be `seconds`.
- `notes`: the tune's notes as they were judged, `[midi, start seconds, length seconds]`, the same rules as version 1 (MIDI 36 to 96, at most 256 notes, length up to 30 seconds).
- `track`: the pitch Athena sang, in time order. Each reading is `[seconds, [midi notes sounding]]`. Seconds are song time (0 at the first note, a little below 0 during the count-in), from -10 to 7200, rounded to 0.01 s. Midi is 0 to 127, rounded to 0.1 semitone. Up to 12 notes a reading (a chord). Up to 300000 readings. An empty list is a valid track.
- `states`: optional. One per note, `hit`, `close`, `miss`, or `null` (not reached). If absent, every note is `null`.
- `bpm` (20 to 300, or absent) is for reference only. `name` is the tune's name with "(sung)" added, at most 60 characters. `created` is the time the file was made.
- No audio is stored: the track is a pitch record only.
- Saved from Settings with "💾 Save my sung run", after a Sing run in this session. Loaded through "Load a file of notes": the notes become the song, and Replay plays the track and shows the hits. The loaded run is kept in memory, like a sung run, until the page is reloaded or another run starts.
- A version 1 file never has kind `run`. A version 2 file must have kind `run`. Other versions are refused with a message.
- Code: `play along/js/savefile.js` (pure; node tests in `play along/tests/savefile.test.js`).
## MIDI export (version 0.1.24)

- A separate file from the `.athena.json` save. The save keeps the exact timing for this page; the export is a Standard MIDI File (`.mid`, format 1, one track, 480 ticks a quarter note) for a music app, a DAW or a synth.
- Button: 🎼 Export MIDI, in the Songs settings, next to Save this tune. It exports the current tune, or the free-play take.
- Timing: tunes in beats are converted to seconds first (as the save does), then written at the page's Speed as the file tempo. Each note is a note on (velocity 100) and a note off, sorted by time; at the same tick, a note off comes before a note on.
- Not in the export: velocity from the keyboard, the sustain pedal, the words, and the sung run's pitch track.
- Code: `play along/js/smfwrite.js` (pure, with `play along/tests/smfwrite.test.js`, which reads the file back with `smf.js`).

## Sources

- Web MIDI Browser (iOS): https://apps.apple.com/app/web-midi-browser/id953846217
- MIDIWeb Browser (iOS 17.6 or later): https://apps.apple.com/app/midiweb-browser/id6757226617
- midimittr, low-latency MIDI over Bluetooth LE or USB to iOS apps: https://apps.apple.com/app/midimittr/id925495245
- WebKit bug for Web MIDI, still open: https://bugs.webkit.org/show_bug.cgi?id=107250
- Caniuse, Web MIDI support: https://caniuse.com/webmidi

The search did not confirm which USB-C keyboards are class compliant on iPad, and it gave no measured latency figures. Check each keyboard's specification.
