# Athena's Sing Along: convo v0.2

Date: 2026-12-14

Round 2. Follows `convo v0.1.md` (left as it was). You said you would answer after I reviewed the other repos. I read the Piano Companion code and the My Curiosities schematic, database draft and convos. What I found is in `research/05 framework and bigger picture.md`. Answer inline, or "Other". Each has a **Suggested** answer.

## What the repos changed

1. **Piano Companion gives us the base**: mic setup, the audio-clock `feed()` that lets tests use synthetic sound, noise floor, synthesized cues, the one big circle with named states, trim and mixer as pure code, takes in IndexedDB.
2. **Its pitch reading cannot do this job.** It stops at about 1000 Hz, so a high opera note (F6 is about 1400 Hz) would be invisible. It also reads one rounded note per onset instead of a continuous line in cents. Singing needs a new detector (YIN or similar). This is the main new engineering.
3. **A bug to avoid:** in Piano Companion the count-in tick leaked into the mic. Here the guide tone and cues will too, so I propose a silent visual count-in, with sound before listening starts.
4. **My Curiosities** has profiles, rooms, capstones and a tutor that runs in the background on saved answers, with no AI key in the page. Singing fits as a room, her objectives as topics, and a recital as a capstone.

## Revised questions

(Q0 track, Q1 song and Q2 objective entry, Q3 transposing, Q5 screen, Q6 storage, Q8 never-list, Q9 teacher from v0.1 are still open unless you answer them again here. These replace or add to the rest.)

**R1. Name the song, and which note?** The target decides the detector range. If it is above about C6, the detector needs a wider range (I will do that anyway).
- **Suggested:** tell me the title; until then I use one placeholder: a held note and a short phrase before it.
- Answer:

**R2. Keep it a separate repo-to-be, or part of Piano Companion?** Piano Companion is graduated, so the code would be copied, not shared.
- **Suggested:** separate. Copy the mic, cue and circle ideas; rewrite the pitch part.
- Other:

**R3. Silent count-in?** A visual 3-2-1 (the circle fills), then the guide tone, then a short pause, then it listens. This avoids the speaker leaking into the take. Headphones make it optional.
- **Suggested:** yes, silent count-in, guide tone first, then listen.
- Other:

**R4. The feedback loop in the first build.** Pick the order she would hear:
- a) guide tone → she sings → her take with the ideal line softly under it → one kind sentence **Suggested**
- b) add "hear it corrected" as a button (needs pitch shifting; later round)
- c) live tone while she sings (needs headphones; later round)
- Other:

**R5. What do we say about loudness?** Only relative to her own last take ("steadier", "kept the same sound on the high note"), never a score, never "louder is better".
- **Suggested:** yes. No loudness number in her view.
- Other:

**R6. Should the first build keep a "best take" and a "first take" for a then-and-now?**
- **Suggested:** yes, two slots only, on the device.
- Other:

**R7. My Curiosities link.** For now: standalone. Later: a singing room, objectives as topics, a recital as a capstone, and the background tutor reads only the numbers (accuracy, length, date), never the audio.
- **Suggested:** yes, keep the data shape compatible and decide at the database step.
- Other:

**R8. Teacher.** Would a short, printable or shareable "this week" summary (objective, tries, best accuracy, one thing to try) be useful to bring to a lesson? No audio, no names.
- **Suggested:** later; park it in `research/06 tangents.md`.
- Other:

**R9. Who tests it, and on what?** Her iPad is the real test (lesson W2). Headless tests only prove the detector on synthetic tones.
- **Suggested:** build, then you try it with her on the iPad, and notes go in ⚙️.
- Other:

## Notes from Jimmy (2026-12-14, before answering)

- She is not at a full opera range. She is at the beginning steps, moving toward high notes. So the target is a small step up from comfortable, not an operatic top note; the detector range and transposing still matter, but the first objective is modest (see R1).
- An answer page for v0.1 and v0.2 together: `convo/answers v0.1-v0.2.html`. It copies the answers as text to paste into the chat; Claude then writes them into a new `## Answers` section here.

## Answers (2026-12-14, from the answer page)

Pasted by Jimmy from `convo/answers v0.1-v0.2.html`.

- **Q0 Track:** A. Family play.
- **R1 Song and note:** use a placeholder note for now.
- **R2 Separate from Piano Companion:** separate project.
- **Q2 How objectives are entered:** tap notes on a small keyboard and set each length. (The first build has one hard-coded objective, per Q11; the editor comes next.)
- **Q3 Transposing:** transposable, with a "a bit lower" button.
- **R3 Silent count-in:** yes: silent count-in, guide tone, then listen.
- **R4 What she hears back:** the first build does the guide tone, her take with the ideal line softly under it, and one kind sentence. "Hear it corrected" and the live tone while she sings are later (live needs headphones).
- **R5 Loudness:** relative to her own last take only; no number, no score.
- **Q5 Screen:** opt-in "show me" in ⚙️.
- **Q6 Where takes live:** also synced to the family database so Jimmy can listen. **Not built yet:** the first build keeps takes on the device; the database is planned in `database.json` (not applied). Needs the family sign-in step.
- **Q7 Headphones:** after-the-take feedback works without them; live modes ask for them.
- **R6 Best take and first take:** yes.
- **Q8 Never:** agree with the suggestion (never reward loudness alone, never show a failing score, cap a session, never upload a recording unless a parent says so). Built as: no loudness number; sentences never say "wrong" or "fail"; a rest after 10 tries in 30 minutes; nothing leaves the device.
- **R7 Link to My Curiosities:** **No, keep it fully separate.** Jimmy: "I will have the tutor review a more mature version of this project later and adapt to it. I'm sure there will be notes passed between the tutor and this repo to further adjust, but right now I want to get the prototype or MVP up." This **reverses** the suggested answer and the framework note in `research/05`; the data shape no longer needs to stay compatible with My Curiosities. Notes passing later.
- **R8 Teacher:** yes, in the first build. Built as ⚙️ "This week": a copyable text summary (objective, tries, best high note, one thing to try), no audio and no names.
- **Q11 First build:** one hard-coded objective.
- **R9 Testing:** Jimmy tries it with her on the iPad and leaves notes in ⚙️.

## Family database for notes (2026-12-14)

Jimmy asked for notes to be saved to the family database. Built: `sg_notes` in the Family project, with the family sign-in in ⚙️ → Notes for improvement. Notes still stay on the device, and the page works without a sign-in.
