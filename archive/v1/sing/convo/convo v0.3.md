# Athena's Sing Along: convo v0.3

Date: 2026-12-14

Follows `convo v0.2.md` (left as it was). Round 3: the request for the second mode, recorded as you described it, then a review of what exists, then what this round builds.

## Your request (as recorded)

1. Athena sings a song. The app records her and analyses the take.
2. You see the analysis as a picture.
3. You can correct it like auto-tune: pinch and shift parts of the line up or down, and zoom in to stretch or shorten sounds.
4. Once the target is made, the app plays it to her, and she sings it again, improving her tuning over time.
5. For now: adjust one note at a time.
6. The first mode: the app plays a sound, she listens, then she records herself singing it back (this is already how the app works).
7. Keep the best take.
8. The name for this way of working is "singing along with Athena" (earlier called "Mom's idea" in these notes; that was a spelling error).
9. The countdown before recording is required (built in 0.1.5 and 0.1.7; confirm on the iPhone).

## Review: what exists, and what did not match your request

- **Built:** a "Fix a note" panel inside ⚙️, with 25-cent buttons per note, "Hear the fixed try", "Use this as my line", and "Use my best try as the line".
- **Did not match:** it is a small panel, not a mode. There is no picture you can drag, no pinch or zoom, no stretch, and you cannot see the line move while you change it. Shifts are in steps, not a drag.
- **Known limit:** a changed note also changes length a little (resampling).

## What this round builds

- **A separate "Fix my voice" mode**, opened from the main screen after a try. It is a screen of its own, not a panel.
- **The picture:** her pitch as a red line, the target as dashed boxes. Time runs left to right, pitch up the page.
- **One note at a time:** tap a note to select it. Drag it up or down to change its pitch (in cents, shown as you move). Drag its right edge to lengthen or shorten it.
- **Zoom:** buttons to zoom the time axis in and out, and two-finger pinch on the picture.
- **Play the target** (the edited line) to her, and **play her try corrected** (pitch only, so far).
- **Save as my line** (the edited target becomes the target for her next try), and **back to the set line**.

## Open questions (answer in the next round)

1. **Length without changing pitch:** the stretching needs a length-keeping method. SoundTouch (LGPL, see `research/08 pitch and time shifting.html`) or our own method. Which do you choose? Until then, lengthened or shortened notes change pitch too when her try is played back.
2. **Pinch:** is zoom by buttons enough for now, or do you want pinch on the iPad too? (This round builds both.)
3. **Her best take:** should the best take also appear in this mode as a picture to compare against (yes or no)?

## Privacy

Public convo: first name only; no age, school, teacher or place.

## What was built in this round (0.1.8)

- "🎚️ Fix my voice" appears after a try and opens its own screen (the ⚙️ panel is still there).
- The picture: her red line and the dashed target boxes. Tap a note to select it; drag up or down to change its pitch (snaps to 5 cents); drag its right edge to change its length (0.05 s steps, at least 0.2 s).
- Zoom: buttons and two-finger pinch.
- Play the target; play her try corrected (pitch only); save as my line; back to the set line.
- Tested headless at phone width: select, drag up (the saved line moved from 72 to 75.45), length drag, save, survives a reload, no errors.

Still open, from the questions above: length-keeping audio (question 1), pinch on the iPad (question 2, built here but untested on a device), her best take in this mode (question 3).

## Open question 1, answered by building (2026-12-15)

Built our own length-keeping method (no third-party code, so no licence step): resample for the pitch, then WSOLA to restore the length. Test: +100 cents and -50 cents read back within about 1 cent, and the length is kept to the sample. Timing on an 8-second take: about 0.2 s for a 5.5-second segment. Not yet tested on her voice on the iPad. SoundTouch stays an option if this sounds rough.

## Round 3 follow-up (2026-12-15): finger on the main frame

You asked for the editing to be done with a finger on the main frame, not through the settings button. Done in 0.1.10: "Fix my voice" sits on the main screen after each try. Drag a note up or down with a finger; drag its right edge to change its length. The ⚙️ "Fix a note" panel is removed. Tested with real touch events (Chrome's touch input): a finger drag moved a note from 72 to 75.65 and saving kept it.

## Round 3 follow-up (2026-12-15): see the singing as it happens

You asked for the Rhythm Sticks idea: while she sings, you see her extent, and playback moves across the picture. Built in 0.1.11, borrowed from Rhythm Sticks' Hum trail: a sweep line moves across the picture as she sings, with her pitch drawn as a trail up to where she is now. During playback the sweep moves across the Fix my voice picture at the sound's speed. Headless test with a fake microphone: 70 live readings, 36 with a pitch; playback runs with no errors. Not yet seen on the iPad.

## Round 3 follow-up (2026-12-15): the match as a picture

Clarified: the goal is visual. She should see her trail land in the same boxes as the target, as she sings. Built in 0.1.12: her trail is green when she is on the note, amber when close (within 150 cents), coral when off, and ink between notes. The picture after a try uses the same colours. Checked headless with a fake microphone; the colours follow the rule. Not yet seen with her voice.

## Round 3 follow-up (2026-12-15): recording cut off early

Found two causes. (1) The take stopped after 3 s below a fixed quiet level, so a soft sustained note counted as silence. Now quiet is measured against her loudest moment so far. (2) Playback ended at the target's length plus 1.5 s, cutting anything sung later. Now playback runs to the last voiced moment. Also added a silence meter under the circle, with her level, the quiet line and a countdown, so you can see when it counts as quiet. Headless checks pass; not yet tried with her voice.

## Round 3 follow-up (2026-12-15): record longer, crop back; a free mic check

Built in 0.1.14. Recording keeps going until 5 seconds of quiet (it was 3), and the take is then cropped back to half a second after her last sound. A new "🎙️ Mic check (free sing)" button on the main screen records without a target: her level and pitch are drawn as she sings, then the recording plays back, with the loudest level and how often a pitch was found. Headless checks pass (the mic check records and plays back; the touch drag and the sweep still work). Not yet tried with her voice.
