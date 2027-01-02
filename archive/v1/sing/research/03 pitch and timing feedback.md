# 03 Pitch and timing feedback

*(technical background, 101; the algorithms are standard, the numbers are starting points to tune)*

## Measuring pitch from a microphone

- **Fundamental frequency (f0) tracking.** Standard methods: autocorrelation, YIN / pYIN, McLeod pitch method (MPM), or neural trackers such as CREPE. In the browser, YIN or MPM on an `AudioWorklet` is light enough and needs no server. Piano Companion already reads rough pitch from the mic; that code is the starting point.
- **Units.** Compare in **cents** (100 cents = one semitone). Humans hear about 5 to 10 cents as in tune for a sung note; a child singing within about 30 to 50 cents is doing well. *(starting thresholds; tune with her teacher)*
- **Child voices are high.** Make sure the tracker's range covers up to roughly 1.5 kHz and above for top notes. *(check detector range)*
- **Octave errors** are the classic failure: the tracker reports half or double. Guard with the known target note (the ideal line tells us which octave to expect).
- **Vibrato and slides** make a note's pitch move. Use the median over the stable middle of a note, not the instant value.

## Measuring length and timing

- **Onsets and offsets** from the amplitude envelope plus whether a pitch is found. Singing has soft starts, so combine "voiced" (pitch detected) with level.
- Compare each note's **start time** and **length** to the ideal, after allowing a global shift (she may start a beat late; that shouldn't make every note "wrong"). Use **dynamic time warping** or a simple best-offset alignment first.
- Report timing separately from pitch: "right note, a little short" is useful.

## Turning numbers into listening feedback

The brief is **minimal UI, feedback by listening**. Options, simplest first:

| Feedback | How it sounds | Notes |
|---|---|---|
| **Guide tone** | Plays the target note before she sings | Easy; the single most useful aid |
| **Play back with the ideal underneath** | Her take plus a soft synthesized ideal line | She hears the gap directly |
| **Pitch-corrected take** ("auto-tune") | Her own voice, nudged to the ideal pitch | Hearing herself *in tune* is motivating; needs a pitch-shifting step (phase vocoder or PSOLA) |
| **Sung/spoken cue** | A soft chime up or down, or short words: "a little low on the high one" | Chime direction is language-free |
| **Beep on target** | A tone that sounds only when she is on the note (a "theremin" game) | Real-time, playful, near-zero UI |

*Reflection on honesty:* a corrected take can flatter. Always let her hear **her original first, then the corrected one**, and say which is which.

## What the lessons say to test

- T3: feed a synthesized tone of known frequency and assert the detector returns it within a few cents, including at the top of the range.
- H10: record with processing off, then confirm a held tone's level does not "pump".

## Open technical questions

- Real-time (live guide while singing) versus after-the-take only. Real-time needs headphones to avoid the guide tone bleeding into the mic.
- Pitch shifting quality in a plain-JS, no-build setup. A small phase-vocoder or a precomputed approach may be enough for single notes.
