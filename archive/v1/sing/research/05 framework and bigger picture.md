# 05 Framework and bigger picture

## Reusable pieces for "voice practice tools"

Each future tool (breath timer, volume steadiness, rhythm clap-back, interval ear training, warm-up leader) should reuse the same parts:

| Piece | Job | Seen already in |
|---|---|---|
| **Mic capture** | one permission, processing off, level meter off-screen | Piano Companion (record, worklet) |
| **Analysis** | pitch (f0), onset/offset, loudness | Piano Companion (rough pitch, onsets) |
| **Objective** | what she is trying to do, with tolerances | new here |
| **Reference player** | plays guide tone, ideal line, backing | Web Audio synthesis (lesson H9) |
| **Feedback voice** | turns numbers into chimes, words, corrected audio | new here |
| **Take store** | keeps takes on the device, best and first | Piano Companion (IndexedDB) |
| **Progress** | tiny, kind history; no scores against others | My Curiosities (capstones, memories) |

A tool is then: *objective + analysis recipe + feedback style*. That is the framework to design in the first build, even if only one tool exists.

> **Update 2026-12-14:** Jimmy answered R7 "keep it fully separate". Notes may pass between a later tutor and this project, but the data shape no longer has to match My Curiosities. The section below is kept as the review record.

## What the two repos actually show (read 2026-12-14)

### Athena's Piano Companion (graduated repo, code read)

**Reuse as is, or nearly:**
- **Mic setup:** `getUserMedia` with echo cancelling, noise suppression and auto gain off; an `AudioWorklet` that posts 2048-sample blocks, with a `ScriptProcessor` fallback for older Safari; the mic routed through a muted gain so nothing leaks to the speaker.
- **`Listen.feed(samples)`:** all analysis runs on the audio clock and accepts made-up samples, so tests can feed a synthesized tone. This is exactly lesson T3 and should be copied as a design rule.
- **Noise floor learning**, adaptive threshold, onset detection from level jumps.
- **Cues made in the page** (`cues.js`): Web Audio tones, a four-beat count-in with a short high beat 4 so the speaker does not leak into the first note.
- **`trim.js`, `mixer.js`:** pure functions, node-testable.
- **One big circle with named states** (idle, waiting, count-in, recording, saving, error), a state-to-icon-and-word table, and a hint line. That is the minimal UI already.
- **Take store:** IndexedDB first, then sync to the family database.

**Must change for singing (important):**
1. **Pitch range stops at about 1000 Hz.** `Listen.pitch` searches lags from `sr/1000`, so it cannot hear C6 (1047 Hz) or higher. A high operatic note such as F6 is about 1397 Hz. The singing detector needs a ceiling of about 1.5 to 2 kHz.
2. **Pitch is one rounded MIDI note, read once, 70 ms after each onset.** Singing needs a **continuous** track in **cents** (every 10 to 20 ms), with a stable-middle median per note.
3. **Autocorrelation with a 0.6 threshold** is rough. Use YIN or MPM (lesson candidate), guarded by the target note against octave errors.
4. **Onsets from level jumps** suit a struck piano note, not a soft sung start. Use voiced/unvoiced (pitch found and level) instead.
5. **Count-in tick heard by the microphone** is a bug found in Piano Companion (todo, round 3: the tick cancelled the pause). Here the guide tone and cues will also leak: use a **silent visual count-in**, or headphones, or play cues and start listening after they end.
6. **Voice start/stop by speech recognition** was never verified on iPad Safari and shares the mic. Not for a first build: the big circle is the always-working path.
7. **Cache:** old scripts were served from the browser cache (version on every script link, lesson A10).

### My Curiosities (nursery, schematic, database draft and convo read)

- **Profile** (first name, role, what makes the person stop, current rooms), **rooms**, **topics**, **capstones** (a tangible memory), and **rules** the tutor reads first (try before the answer, wrong shows kindly).
- **Async pattern from Test Bank and Adventure:** nothing is generated while a child is looking. Responses are saved; a scheduled Claude Code run reads them, updates the profile and writes the next prompts. No AI key in the browser (lesson H4).
- **Fits Sing Along as:** a **singing room**; each **objective** is a topic with her own interest and a "lens"; a recital or a finished song is a **capstone**; the **tutor run** reads only **numbers** (per-take accuracy summary, length, date), never audio, and proposes the next small objective, plus a short note for her lesson. Audio stays on the device.
- Keep Sing Along standalone for the first build, but store objectives and take summaries in a shape that maps onto `mc_` tables later.

## "Listening-first" UI idea

One large circle. Tap: she hears the starting note. She sings. The app answers with sound (guide, then her take with the ideal under it, then, if she asks, the corrected take). Everything else (choose objective, speed, key, show a graph) sits in ⚙️. A graph can exist as an opt-in "show me" for the teacher or parent.
