# Athena's Sing Along: lessons


- 2026-12-14: Piano Companion's pitch reader stops near 1000 Hz and rounds to a semitone once per onset; reuse its mic, cue and circle code but rewrite pitch for singing. Its count-in tick leaked into the mic: use a silent count-in.
- 2026-12-14: YIN at 1024-sample frames and hop 1024 tracks a take in a fraction of a second in plain JS; a threshold of 0.15 plus clarity >= 0.8 and a level gate relative to her own peak kept soft voices and rejected silence. Fold errors to the nearest octave and report an octave slip in words, so a parent singing along does not look "wrong".
- 2026-12-14: A re-render on textarea `change` swallowed the next tap on an iPhone-size touch test (the button was replaced between touch start and end). Do not rebuild cards on blur.
- 2026-12-14: The mic path can be tested headless with Chromium's fake audio device and a looped wav (`--use-file-for-fake-audio-capture`); place the phrase after the count-in and guide time so the take catches it.
- 2026-12-14: A silent count-in that ends before the guide plays does not read as a countdown to recording. Put the visible 3-2-1 right before the recording starts (after the line), and check the order in a headless run.
- 2026-12-14: Script links kept `v=0.1.0-6` while the app said 0.1.6; a phone could run old code and nobody could tell. Every link now carries the app's version, and the page's tint changes each build.
- 2026-12-14: A take with a steady low hum was scored as "an octave lower" and praised as "held the whole time". Before scoring, a take must have most of its voiced frames near the line; otherwise say it did not match. Open: not built yet.
- 2026-12-14: Gates ask only for serious edits. The Supabase hook asks for DELETE, TRUNCATE, DROP, ALTER, REVOKE and row-level security changes; routine reads and writes run unprompted.


- 2026-12-15: A lead-in before the first note: keep one clock in song time (0 = first note, negative during the lead-in) and convert the take once, at the cut. Trail, scoring and playback then need no extra offsets.
- 2026-12-15: A "no time bar" value of -1 looks like a real time in a lead-in. Use null for "none".
- 2026-12-15: Drag a bar by whole keys against a scale fixed at pointer-down, and flag a drag so the click that follows does not also start playback.
- 2026-12-15: The page must treat a refused database host as offline: the version log shows its last copy and nothing alarms the singer.

## Play along and the MIDI work (2026-12-15 to 12-17)

- **Check a browser feature before designing around it.** Web MIDI is not in Safari on iPhone or iPad. That settled the target (a browser with a wired device) before any more MIDI features were built.
- **Save data in real units.** A free take saved in beats changed speed when the Speed slider moved. Saving in seconds fixed it. Playback settings should not change what a recording means.
- **Draw from the real numbers, then look.** Note bars were drawn with swapped edges, so every note showed as a short pill. The timing data was right; only a screenshot showed the drawing was wrong.
- **Feed a known sound, not the default microphone.** Chromium's fake device plays a beep unless a file is given (`--use-file-for-fake-audio-capture`). Tests against a beep looked like failures of the detector.
- **Test the detector on known sounds.** A generated C-E-G chord and a single E4 showed the harmonic sum finds three notes and one note, and that a quiet piano gives one note at a time.
- **Use a virtual device when there's no hardware.** The on-screen keys and a MIDI file feed the same input as a real keyboard, so the rest of the page is tested the same way.
- **Stuck notes come from missing note-offs.** When the set of devices changes, forget the notes held on the old set.
- **Keep the schematic in sections per app.** Two apps share a folder; without sections, the next change is planned for the wrong one.
- **Check the base before cutting a branch.** A local `origin/main` can be older than the remote. Branching from it dropped merged work twice. Run `git fetch` first.
- **Quote scripts carefully.** Inside double quotes, the shell expands `$( )` and backticks, which broke several edit scripts. Write the edit as a quoted heredoc file.
- **A failed edit script can leave part of its work saved.** Check which files changed before rerunning it, or the same change is applied twice.
- **Do not send cleanup commands that were not asked for.** One stray `DELETE` request on a repository's watch setting was sent twice. It was refused, but it should not have been sent.
