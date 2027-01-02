# Athena's Sing Along: plan v0.2, visual editor (2026-12-14)

**Owner's description (Jimmy):** Athena sings. The app records her, analyses the take, and shows it as a picture. Then you correct it like auto-tune: pinch and shift parts up or down, and zoom in to stretch or shorten sounds, until it matches a target. The app plays the target to her, she sings it again, and she improves her own tuning take by take.

## What it has to do

1. **See the take:** her pitch as a line over time, with the target drawn as dashed boxes (done in round 2, main screen).
2. **Zoom:** two-finger pinch zooms the time axis, so a single note can be inspected (not yet).
3. **Shift:** drag a part of the target up or down. Pinch a region to move a whole phrase at once. (Done only as 25-cent buttons per note.)
4. **Stretch:** drag a note's start or end to lengthen or shorten it, without changing its pitch. (Not built.)
5. **Make the target:** the corrected curve becomes the target line for the next try. (Done as "Use this as my line", per note.)
6. **Play it to her:** the target is played (a synthesised line, and optionally her own take corrected). (Done for the note line; the corrected take needs (7).)
7. **Correct the audio:** the take itself must be shifted and stretched cleanly, not just resampled. Resampling changes length with pitch (today), which is audible.
8. **Her loop:** each try is scored against the current target, and the score shows improvement over days. (Done as "this week" text.)

## The hard part: audio quality (step 7)

- Resampling (today) changes length with pitch.
- Pitch shift **without** changing length, and time stretch **without** changing pitch, need one of:
  - **PSOLA** (pitch-synchronous overlap-add): good for voice, pitch-period based. Needs a reliable pitch track (we have YIN).
  - **WSOLA** for time stretch (waveform-similarity overlap-add): simpler, fine for speech-like sounds.
  - **Phase vocoder:** general, more artefacts on voice.
- Options: write it (about 300 lines, to test hard) or use a vetted library (for example SoundTouch, LGPL, which would need a row in `THIRD-PARTY.md` and a licence check).
- Test: shift a known sine up 100 cents and stretch it 1.5x; check the output pitch and length with YIN and the sample count. Then listen on the iPad with her voice.

## Build order

1. **Phase A: picture (zoomable).** Her pitch track and the target, time axis pinch-zoom, per-note readout on tap. No audio change. Low risk.
2. **Phase B: edit the target.** Drag handles on the target: vertical for pitch, horizontal edges for length. Stored as the target curve (notes with cents and length). Uses the existing "my line" store.
3. **Phase C: correct the audio.** PSOLA shift and WSOLA stretch on her take, so the corrected take sounds right. Test before use.
4. **Phase D: the loop.** Play the target and her corrected take, she sings again, and the progress is kept per objective.

## Decisions (answered 2026-12-14)

- **Audio method:** research first (`research/08 pitch and time shifting.html`). Leaning to a length-keeping library (SoundTouch family, LGPL: check the licence before copying code) for the first version; own PSOLA later.
- **Target shape:** one note at a time for now.
- **Her best take as a target:** yes, keep the best take. Built as ⭐ "Use my best try as the line" in ⚙️ → Fix a note.

Name of the mode: **singing along with Athena** (not the earlier name).

## Decisions (open, from the first draft)

- **Phase C method:** write our own, or use a library (for example SoundTouch, with a licence note)?
- **Target curve shape:** per-note only (simple), or a free pitch curve through a phrase (richer, harder to sing)?
- **Her own take as the target:** should her best take be usable as a target, or only the set line and edited copies? (Answered: yes, see above.)

## Not in this plan

Live pitch correction while singing (needs headphones and a faster audio path). Multiple objectives and song import. A database for the curve (planned later).
