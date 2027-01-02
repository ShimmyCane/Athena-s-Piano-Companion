// The version log, built into the page (the last of three fallbacks: live database, then this device's copy).
// Keep it in step with "version log.md". Newest first.
window.BUNDLED_VERSIONS = [
  { version: '0.2.6', build: '2027-01-02-1', tint: '#e3f2ff', what: 'The new look shared with the piano pages (css/theme.css), and a Home button' },
  { version: '0.2.5', build: '2026-12-17-1', tint: '#ffe4c8', what: 'Settings panels fold away; the main buttons in one row at the bottom' },
  { version: '0.2.4', build: '2026-12-16-1', tint: '#ffe4c8', what: 'Hold longer: a song speed slider (100% to 250% slower) stretches the whole song, so each note is held for longer' },
  { version: '0.2.3', build: '2026-12-15-12', tint: '#ffdcb8', what: 'Settings link to Athena\'s play along (its own page, in the play along folder)' },
  { version: '0.2.2', build: '2026-12-15-11', tint: '#ffe4c4', what: 'Lead-in is one 4/4 bar (4 beats, 2.4 s); solfège names (do, re, mi) on the bars and in the range; "Match my last try": her last try for the song is drawn as a grey line, and her voice shows green where it matches' },
  { version: '0.2.1', build: '2026-12-15-10', tint: '#ffeccd', what: 'Songs in settings as note cards (Twinkle, Mary, Row your boat, plus the two first songs); drag a bar up or down when not playing; keep the last song\'s pitch; find your voice range and fit songs to it; lead-in of 3.5 beats so the time bar moves before she sings; notes and version log in the family database' },
  { version: '0.2.0', build: '2026-12-15-8', tint: '#fff3e0', what: 'New main version: a full-page canvas, each song drawn as bars (length = time, height = pitch); Listen with a moving time bar; Record counts 3, 2, 1 and her voice is drawn over the bars; Play both; settings hold the songs. First version archived at archive/v0.1.14/' },
  { version: '0.1.14', build: '2026-12-15-6', tint: '#fdb772', what: 'Recording keeps going until 5 s of quiet, then is cropped; Mic check (free sing)' },
  { version: '0.1.13', build: '2026-12-15-5', tint: '#fdbd80', what: 'Recording no longer stops on a soft held note; playback to the end of her singing; silence meter' },
  { version: '0.1.12', build: '2026-12-15-4', tint: '#fdc790', what: 'The match is visible as colour: green on the note, amber close, coral off' },
  { version: '0.1.11', build: '2026-12-15-3', tint: '#fdd1a0', what: 'A sweep line moves across the picture with her pitch behind it' },
  { version: '0.1.10', build: '2026-12-15-2', tint: '#fddcb4', what: 'Fix my voice on the main screen after each try; drag a note up or down' },
  { version: '0.1.9', build: '2026-12-15-1', tint: '#fde3c2', what: 'Pitch change keeps the note length' },
  { version: '0.1.8', build: '2026-12-14-9', tint: '#fde9cf', what: 'Fix my voice: drag notes, play her try corrected' },
  { version: '0.1.7', build: '2026-12-14-8', tint: '#fdeed8', what: 'Script links brought to the app version; first build with the tint and this log' },
  { version: '0.1.0', build: '2026-12-14-1', tint: '#fff8ec', what: 'First build: one circle, silent count-in, guide tone, pitch in cents, kind sentence' }
];
