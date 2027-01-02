# Athena's Sing Along: schematic

This folder holds two apps that share a save format and a database. Read the section for the app you are working on.

- **Sing along** (`index.html`, `js/`, `css/`): one circle; Athena sings with a set song. Versions 0.1.x to 0.2.x.
- **Play along** (`play along/`): piano and voice. Falling notes onto a hit line, with its own engine and files. Versions 0.1.x. Only the settings-button look is shared.

The save file (format versions 1 and 2) is shared. It is defined in `research/09 midi devices and save format.md`.

## Sing along

Tagline: *Sing along with Athena*

Track: A. Family play (confirmed, convo v0.2 answers)

Purpose: a listening-first vocal practice companion: the singer records one take, the app maps it against an ideal pitch line and replays the feedback as sound (guide tone, corrected take, spoken or sung cues) with almost no screen, and the same engine becomes a framework for future voice-practice tools.

Status: MVP 0.1.0 (2026-12-14; `index.html`; headless-tested only, not tried on an iPad or with Athena)

### Lessons to apply

(from `04 AI/lessons_index`, chosen at start; each becomes a requirement or a smoke-test check in the first build)

- **F1** Keep frequent actions in fixed spots: one big record/play control that never moves.
- **F3** Explain in plain words, with the real numbers: feedback says "a little flat on the high note, by about a quarter of a step", never raw cents alone.
- **F6** Fewer, distinct options: one practice at a time, few settings.
- **F9** Short labels, emoji plus tag.
- **H1** GitHub Pages for anything needing a microphone (artifact previews cannot use it).
- **H3** Offline is not an error: takes live "on this device" and that is said calmly.
- **H8** Prefix storage keys `athsing_`.
- **H9** Web Audio built at page start; resume the engine inside the first touch (guide tones, cues, corrected playback).
- **H10** Switch off echo cancelling, noise suppression and auto gain on the mic; they distort singing pitch and loudness.
- **H11** One microphone request per visit; never retry after a refusal; a button to try again; iOS needs a touch first.
- **L17** Family details are a device setting, never content: nothing about the child in the repo.
- **P1 / P2** Gear lower right with Show errors last; errors opt-in at the bottom.
- **P8** Check every page at phone width in a headless run.
- **P15** Targets at least 48 px; touch-action: manipulation.
- **T3** Zero JS errors after each change; assert the numbers (pitch detector must return the known frequency of a synthesized tone).
- **T12** Test touch with real touch events.
- **W2** Verify on the real thing: a real voice on a real iPad has not been tested until it has.
- **W3** Ask "what should never happen in this tool?" (see convo Q8).

### Decisions (convo v0.2 answers, 2026-12-14)

Separate project from Piano Companion and, for now, from My Curiosities (notes may pass between them later). Takes on the device now; family database later. Silent count-in, guide tone, then listen. One hard-coded objective in the first build. Transposable with "a bit lower". First and best take kept. Teacher summary in the first build. Opt-in "show me" graph. Loudness never scored. Beginner target: she is at the first steps toward high notes, so the objective is a small climb (E4 G4 A4 C5), not an operatic note.

### Main pages

One page, `index.html`, one large circle:
1. Tap (wakes sound and microphone once).
2. Silent count-in: three dots fill. The microphone learns the room's quiet.
3. The guide plays the line.
4. "Your turn": she sings. It ends when she stops for a moment, when she taps the circle, or after a time limit.
5. The answer: a kind sentence (spoken if on, and on screen), then her own take, then her take with the line softly under it.
6. Tap again.

⚙️ (lower right, collapsible panels): Practice (a bit lower / higher), Hear again (target, last, first, best), Show me (pitch graph), This week (copyable summary), Options (spoken answer, volume), Notes for improvement, This device (Show errors, erase).

### How it listens (js/)

- `pitch.js`: YIN pitch detector, 130 to 2200 Hz (the Piano Companion reader stopped near 1000 Hz). Tested to within 10 cents from 196 Hz to 1900 Hz.
- `analysis.js`: pitch track, alignment (one shift from her first note), per-note pitch error in cents (median of the middle of each note, octave-folded), how long she held it, and the sentences. All pure, node-tested.
- `audio.js`: microphone with echo cancelling, noise suppression and auto gain off; guide tone and playback made in the page.
- `store.js`: settings, tries log, notes in localStorage (`athsing_`); first and best take audio in IndexedDB.
- `app.js`: the circle and ⚙️.

### Database plan

Notes: `sg_notes` is live in the Family project (2026-12-14), with a family sign-in in ⚙️ → Notes for improvement; notes stay on the device too. Takes and tries: planned, not applied: `database.json` (prefix `sg_`, Family project), for takes' summaries (numbers, not audio) and, later, the audio in a private bucket, so Jimmy can listen. Applied after the MVP is tried, with the family sign-in. Row-level security in the same step as each table.

### Round 3 (version 0.2.1, 2026-12-15)

- Lead-in of 4 beats (one 4/4 bar) before the first note (the time bar moves first); Listen, Record and Play both.
- Settings: five song cards with note pictures; drag a bar up or down when idle (per song, reset in Settings); keep the last song's pitch; find the singer's range (low hold, high hold) and fit the songs to it.
- Family database: notes (`sg_notes`) and version log (`sg_version_log`, read by anyone, written by the family sign-in). Built-in copy as the fallback.
- Files: `js/songs.js` (songs, lead-in, shift, range), `js/family.js` (sign-in, notes, version log), `js/versions.js` (built-in log), `supabase/002_sg_version_log.sql`.

### Feedback plan

"Notes for improvement" in ⚙️ (device first; copy all). Jimmy tries it with her on the iPad and leaves notes (R9).

### Controls plan

Not a game. One big circle; targets at least 48 px; touch-action: manipulation.

### Palette & defaults

Track A: pastel, bold 3.5 px borders and offset shadows (the Family Habits look, with fallback fonts; no font files yet), ⚙️ lower right.

### Not built yet (next rounds)

Objective editor (tap notes, set lengths; Q2); "hear it corrected" (pitch shifting); live tone while singing (headphones); family database sync; her own loudness-steadiness hint; real-iPad test of pitch reading on a child's voice and of the spoken answer.

### Open questions

See `convo/convo v0.3.md` (to be written after Jimmy tries it).

## Play along

Folder: `play along/` (`index.html`, `js/tunes.js`, `js/voice.js`, `js/midi.js`, `js/sustain.js`, `js/rain.js`, `css/play.css`, `version log.md`).

Purpose: a piano and voice practice game for the child. Notes fall onto a hit line; she plays or sings each note as it arrives; the app judges it (hit, close or miss), lights the key, and keeps a recording to play back or sing against.

Track: A. Family play (same family as Sing along).

### Input

- **Microphone:** finds one note, or several in a chord (harmonic sum on an 8192-sample spectrum). Sensitivity 1 to 10 in settings.
- **Wired MIDI keyboard** through an OTG cable, in a web browser with Web MIDI (Chrome or Edge on a computer; Chrome on Android). Every held key counts. The Chords switch, when off, counts one note at a time.
- **Test device** with no keyboard: eight on-screen keys, and a Standard MIDI File played as a keyboard would play it.
- Safari on iPhone and iPad has no Web MIDI. An app such as Web MIDI Browser may work there. Not tested.
- **Stuck notes:** notes held on a device are cleared when the set of devices changes.
- **Sustain pedal (CC64):** value 64 or more is down. While it is down, a released note stays held until the pedal goes up (js/sustain.js). The held notes, the judging and the free-play recording follow the pedal. The MIDI settings line says "pedal down". Test device: a Pedal toggle.
- **Velocity:** the note-on velocity (1 to 127) is kept with each held note. It makes the page's own tones louder or softer; judging ignores it; a free-play heard note may carry it.

### Output

- Sound from this device (the page's own tones), through the chosen audio output where the browser allows choosing one (headphones).
- MIDI out to a synth, where Web MIDI output exists.

### Judging and the picture

- A note is hit when a sounding note is its pitch, in any octave. Close: within a semitone and a half. Miss: otherwise. Half the note's length must be hit.
- Time: notes fall over four beats, so the rain slows and speeds with the tempo (Speed slider, 50 to 140 beats a minute).
- Pitch view: pans sideways to see other pitches. Notes sit over piano keys, black keys narrower.
- A keyboard under the hit line shows the keys sounding; the letter of each note sounding appears on its key (green when on time).
- Free play: records what the input hears (notes, chords, start and length), for 1.5, 5 or 10 minutes. The take becomes "My free play", which can be played back or sung against.

### Save file (format version 1)

- JSON, `.athena.json`. Notes in seconds: `[midi, start, length]`. Kinds: `tune` or `take`.
- Saved from settings (💾 Save this tune); loaded through "Load a file of notes". Older note files still load.
- Full definition: `research/09 midi devices and save format.md`.

### Status

- Version 0.1.26 (2026-12-17). Headless-tested only, with generated sounds, simulated MIDI and a virtual device. Not tried with a real keyboard, an OTG cable, or a child.

### Watch (version 0.1.20)

- A third mode, next to Listen and Sing. Watch plays the song as a guide, listens to Athena with the mic, and draws her singing. Nothing is judged.
- Three styles, chosen in settings (Watch in): Orbit (a dot travels round a ring, its height is her pitch), Ribbon (notes flow past, her voice is the dark line), Bloom (each note blooms as it is sung). Falling notes is the default.
- Show the words: a line of words follows the tune; the word being sung is larger. Built-in tunes have words (public domain).

### Watch my take (version 0.1.26)

- After a sing run, "Watch my take" plays her run back in the chosen Watch style, with the tune as a guide. No microphone; nothing is judged.
- Her run is drawn from its pitch track in memory (no file), through the same Watch styles as the live mic. The note list comes from js/take.js (tested in tests/take.test.js); replay uses the same list.
- Her voice (one sine per note) plays with it when "Hear her voice when I watch my take" is on (default on).
### Save a sung run (version 0.1.25, save format version 2)

- After a Sing run, Settings has "💾 Save my sung run": a file of kind `run` (format version 2) with the notes, her pitch track (seconds and midi, no audio), the hit state of each note, the bpm and a name.
- Load it through "Load a file of notes": it becomes the song, and Replay plays her track back with the rain and the hits. Version 1 files load as before; unknown versions are refused with a message.
- The format code is in `js/savefile.js` (pure, node tests in `tests/savefile.test.js`). Definition: `research/09 midi devices and save format.md`, version 2.

### Piano duet (version 0.1.21)

- Settings: Piano duet (off by default). When on, the piano plays a simple accompaniment under the tune: for each melody note, a major triad one octave lower (root, third, fifth), with the same start and length.
- Applies in Listen, Sing and Watch. Free play and sung-run replays are not changed.
- Voicing is a pure function in `js/duet.js` (node tests in `tests/duet.test.js`). The chords are quieter than the melody so they sit under it.
- Sing: the settings hint asks for headphones, so the accompaniment is not picked up by the microphone.

### Done from the review (research note 10, version 0.1.17 to 0.1.19)

- Main buttons in one row at the bottom; settings panels fold away (both pages).
- Free play limit: 5 minutes (default) or 15.
- Notes for improvement sent to the family database (page "play along").
- Keyboard delay: a slider and a tap test (eight beats); the input is judged and recorded with the delay.
- Device picker when two or more MIDI devices are connected.
- Replay sounds and shows every note of a chord.
- Node tests: `play along/tests/` and `tests/` (run with `node --test` on the two files).

### Export MIDI (version 0.1.24)

- 🎼 Export MIDI in Songs settings downloads the current tune or free-play take as a `.mid` file (Standard MIDI File, format 1). Beats are converted to seconds first; the file tempo is the Speed.
- Separate from the `.athena.json` save. Details: `research/09 midi devices and save format.md`.

### Not built yet (next)

- The watch words in a saved run (the run file stores the pitch track and states only).
- Export to a Standard MIDI File: done in 0.1.24 (see Export MIDI above).
- Watch with a recording of Athena, played back with the picture (needs the recording to be kept on the device).
- One app or two: the two pages stay separate until they are comfortable to merge (decision, Jimmy, 2026-12-17).
