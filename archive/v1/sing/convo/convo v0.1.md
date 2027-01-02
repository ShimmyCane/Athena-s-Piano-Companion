# Athena's Sing Along: convo v0.1

Date: 2026-12-14

Round 1: clarifying questions. Answer inline under each question, or say "Other". Each has a **Suggested** answer. Nothing personal needed; first names and general descriptions only (this file is public).

## What I understood

- A vocal tutor that supports her one-to-one lessons; she can enter objectives she wants to practise.
- First goal: hit a **high note** from an opera piece **accurately**, and also **projected** with good **volume**.
- Method: she records **one take**, the app maps it to an **ideal pitch line**, and tweaks/feedback cover both **length** and **pitch accuracy**, so she can try again and again (an auto-tune-like idea).
- A **framework** for future tools to modulate and practise her voice.
- Minimal UI: **feedback through listening**.
- Look at Athena's Piano Companion and My Curiosities for the bigger picture.
- Name: Athena's Sing Along. Tagline: *Sing along with Athena*.
- No personal information in the repo. I used "a young child in one-to-one lessons" in the research and left out age, teacher and place.

Research is in `research/` (start at `README.md`), level 101, no web links yet.

## Track

**Q0. Track.** Family play, iPad-first, few words, ⚙️ for the rest.
- **Suggested:** A.
- Other:

## Questions

**Q1. Which song and which note?** Tell me the title when you remember it (and the note or bar, if you know). I can also use a placeholder note until then.
- **Suggested:** Start with one placeholder target (a held note a few steps above a comfortable one) and swap in the real phrase later.
- Other:

**Q2. How do objectives get entered?**
- a) Tap notes on a small on-screen keyboard and set each length. **Suggested**
- b) The teacher or a parent sings or plays it once and the app saves that as the ideal line.
- c) Import a MIDI or a short audio file.
- Other:

**Q3. Is the ideal line fixed, or may the app transpose it down for her?**
- **Suggested:** Transposable, with a plain "a bit lower" button. Her comfort first.
- Other:

**Q4. What should the feedback sound like?** (pick any)
- a) Guide tone before she sings **Suggested**
- b) Her take played back with the ideal line softly underneath **Suggested**
- c) Her take pitch-corrected ("auto-tune"), after hearing her original
- d) A soft chime up or down for flat or sharp
- e) A short spoken phrase ("a little low, try again lighter")
- f) A live tone that shows when she is on the note, while she sings
- Other:

**Q5. Is a screen ever welcome?** I would keep one big circle, and put a pitch graph behind ⚙️ for a parent or teacher.
- **Suggested:** Yes, only as an opt-in "show me" in ⚙️.
- Other:

**Q6. Where do takes live?**
- a) On the device only (private, simple). **Suggested**
- b) Also synced to the family database, as with Piano Companion, so you and the teacher can listen.
- Other:

**Q7. Headphones?** Live guide tones leak into the mic without them. 
- **Suggested:** After-the-take feedback works without headphones; live modes ask for them.
- Other:

**Q8. What should this tool never do?** (e.g. push her to sing loud, show scores, set long sessions, share recordings)
- **Suggested:** Never reward loudness alone, never show a failing score, cap a session at a short time, never upload a recording without a parent saying so.
- Other:

**Q9. Teacher.** Would her teacher look at takes or set objectives? If so, via a share you control. I won't record any teacher details in the repo.
- **Suggested:** Not yet. Revisit after the first build.
- Other:

**Q10. Bigger picture.** Should this stay standalone, or later plug into My Curiosities (singing as a room, a recital as a capstone)?
- **Suggested:** Standalone now; keep a shareable data shape so it can plug in later.
- Other:

**Q11. First build (MVP).** The smallest thing that does the core action once:
- one circle: hear the target note, sing, hear it back with the ideal line under it, and one line of kind words ("close, a little low on the high note").
- **Suggested:** That, with one hard-coded objective.
- Other:
