# Athena's Sing Along: version log

Every build changes three things, so a phone shows it loaded: the version number (app and every script and style link carry the same `v=`), a new background tint on the page, and a line here.

| Version | Build | Tint (page background) | What changed |
|---|---|---|---|
| 0.2.6 | 2027-01-02-1 | sky `#e3f2ff` | The new look shared with the piano pages (`../css/theme.css`); a Home button. The look before it is in `../archive/v1/sing/` |
| 0.2.5 | 2026-12-17-1 | peach `#ffe4c8` | Settings panels fold away (closed on a small screen); the main buttons in one row at the bottom; shorter opening message |
| 0.2.4 | 2026-12-16-1 | peach `#ffe4c8` | Hold longer: a song speed slider in Songs (100% to 250% slower) stretches the whole song, so each note is held for longer (from a note asking for a slider to practise holding notes) |
| 0.2.3 | 2026-12-15-12 | peach-sand `#ffdcb8` | Settings: a link to Athena's play along (its own page, in the play along folder) |
| 0.2.2 | 2026-12-15-11 | peach-cream `#ffe4c4` | Lead-in is one 4/4 bar (4 beats, 2.4 s); solfège names (do, re, mi) on the bars and in the range; "Match my last try" draws her last try for the song as a grey line, green where her voice matches |
| 0.2.1 | 2026-12-15-10 | cream-peach `#ffeccd` | Settings: five songs as note cards (two first songs, Twinkle, Mary had a little lamb, Row, row, row your boat); drag a bar up or down when not playing or recording, kept per song, "Back to the set song" in Settings; "Keep the last song's pitch"; "Find my range" (a low hold, then a high hold) and the songs fit to it; lead-in of 3.5 beats (2.1 s) so the time bar moves before she sings, in Listen, Record and Play both; notes for improvement and the version log in the family database (`sg_notes`, new `sg_version_log`), with the built-in log as the fallback |
| 0.1.0 | 2026-12-14-1 | cream `#fff8ec` | First build: one circle, silent count-in, guide tone, pitch in cents, kind sentence, take replayed with the line under it |
| 0.1.1 | 2026-12-14-2 | cream `#fff8ec` | Notes sync to the family database (`sg_notes`), with a family sign-in |
| 0.1.2 | 2026-12-14-3 | cream `#fff8ec` | Record at least 5 s, stop after 3 s quiet; 2 s pause before analysis; her voice against the line on the main screen |
| 0.1.3 | 2026-12-14-4 | cream `#fff8ec` | ⚙️ Fix a note: 25-cent nudges per note, hear the fixed try |
| 0.1.4 | 2026-12-14-5 | cream `#fff8ec` | Sing, fix, then match: use the fixed try as the line; back to the set line |
| 0.1.5 | 2026-12-14-6 | cream `#fff8ec` | Visible 3-2-1 countdown right before recording |
| 0.1.6 | 2026-12-14-7 | cream `#fff8ec` | Pitch and time research page; keep the best try as the line; mode renamed "singing along with Athena" |
| 0.1.7 | 2026-12-14-8 | warm sand `#fdeed8` | Script links brought to the app's version (they had stayed at 0.1.0-6, so phones could keep old code); first build with the tint and this log |
| 0.1.8 | 2026-12-14-9 | warmer sand `#fde9cf` | "Fix my voice": its own screen after a try; drag a note up or down (cents), drag its right edge to change its length, zoom buttons and two-finger pinch, play the target, play her try corrected (pitch only), save as my line, back to the set line |
| 0.1.9 | 2026-12-15-1 | sand `#fde3c2` | Pitch change now keeps the note's length (our own WSOLA stretch after a resample; no third-party code). Length no longer shifts when a note is moved; "Play her try, corrected" and the nudges use it |
| 0.1.10 | 2026-12-15-2 | deeper sand `#fddcb4` | "Fix my voice" now sits on the main screen after each try (no settings panel, no overlay); a finger drag moves a note up or down, its right edge changes the length; the editor scrolls into view; the ⚙️ "Fix a note" panel is removed |
| 0.1.11 | 2026-12-15-3 | deeper peach-sand `#fdd1a0` | As she sings, a sweep line moves across the picture with her pitch drawn behind it (the Hum trail from Rhythm Sticks); during playback the sweep moves across the picture at the sound's speed |
| 0.1.12 | 2026-12-15-4 | deeper sand `#fdc790` | The match is visible as colour: her trail is green on the note, amber close, coral off; the same colours on the picture after each try |
| 0.1.13 | 2026-12-15-5 | deeper peach-sand `#fdbd80` | Recording no longer stops on a soft held note (quiet is measured against her loudest moment, not a fixed level); playback plays to the end of her singing, not the line's length; a silence meter under the circle shows her level, the quiet line and the countdown to stopping |
| 0.1.14 | 2026-12-15-6 | deeper peach-sand `#fdb772` | Recording keeps going until 5 s of quiet (was 3), then is cropped back to half a second after her last sound; new "🎙️ Mic check (free sing)": no target, shows her level and pitch as she sings, then plays back what the microphone heard, with the loudest level and how often a pitch was found |
| 0.2.0 | 2026-12-15-8 | cream `#fff3e0` (new design) | New main version: a full-page canvas. Each song is drawn as bars (length = time, height = pitch). Listen plays the song with a moving time bar. Record counts 3, 2, 1, then the time bar moves left to right and her voice is drawn over the bars, green on the bar, amber close, coral off. Play both lays the song and her recording together. Settings (⚙️) hold the songs and the rest. The first version is archived at `archive/v0.1.14/` and still runs. |
| 0.2.5 (moved) | 2026-12-21 | unchanged | Moved into Athena's Musical Companion (ShimmyCane/Athena-s-Piano-Companion, folder `sing/`); no code change here. Piano Companion itself is 0.4.0 |
