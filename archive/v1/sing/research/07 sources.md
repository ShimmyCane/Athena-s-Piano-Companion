# 07 Sources (first links, 2026-12-14)

Every link below was **returned by a web search**. I read the search summaries, **not the full texts**, so treat the claims as pointers to check. (Lesson L16: only link what a search returned.)

## Pitch detection

- **YIN**: de Cheveigné and Kawahara, *YIN, a fundamental frequency estimator for speech and music*, JASA 111(4), 2002 (DOI 10.1121/1.1458024). [PDF copy](https://cagnazzo.wp.imt.fr/files/2013/05/2002_JASA_YIN.pdf). Method: normalised difference function, an absolute threshold (usually about 0.1 to 0.15) to avoid octave errors, and parabolic interpolation for precision. Supports `03 pitch and timing feedback.md`; confirm the threshold in the paper.
- **McLeod Pitch Method (MPM)**: McLeod and Wyvill, *A Smarter Way to Find Pitch*, ICMC 2005. Thesis: [Philip McLeod, PhD](https://www.cs.otago.ac.nz/graphics/Geoff/tartini/papers/Philip_McLeod_PhD.pdf). A JavaScript implementation exists: [Pitchy](https://github.com/ianprime0509/pitchy), a candidate to read before writing our own detector (check its licence for `THIRD-PARTY.md` if we copy anything).
- **Comparison**: [Comparing Conventional Pitch Detection Algorithms with a Neural Network Approach](https://arxiv.org/pdf/2206.14357).
- **pYIN** (multiple candidates with probabilities) is the follow-up to YIN, noted in the same search; no direct link yet.

## Browser microphone

- [MDN: MediaTrackConstraints.echoCancellation](https://developer.mozilla.org/docs/Web/API/MediaTrackConstraints/echoCancellation) and [MDN: supported constraints](https://developer.mozilla.org/docs/Web/API/MediaTrackSupportedConstraints). Check `getSupportedConstraints()`, then ask for the three off (lesson H10). A Mozilla note says Chrome turns off all audio processing when echoCancellation is off: [Fiddle of the week: audio constraints](https://blog.mozilla.org/webrtc/fiddle-of-the-week-audio-constraints/). Verify on iPad Safari.

## Children's singing

- Welch, *Singing development* chapter in *The Child as Musician*: [PDF](https://discovery-pp.ucl.ac.uk/1476725/1/WELCH%202016%20McPherson_ChildAsMusician_24.pdf). The strongest recent synthesis in the search.
- Cambridge Companion to Singing, [Children's singing](https://www.cambridge.org/core/books/cambridge-companion-to-singing/childrens-singing/EBCBCB5E4E28EDBADD4E90F77990A1E8).
- Skelton, *Journal of Singing* 63(5), 2007, on the child voice: [PDF](https://www.nats.org/_Library/Kennedy_JOS_Files_2013/JOS-063-5-2007-537.pdf).

## What the sources say, as far as the summaries go

- Approximate ranges by age in older surveys: about c1 to c2 (middle C up an octave) at five to six, a to g2 by nine to ten, a to c3 by eleven to twelve. **Figures are approximate and from older surveys.**
- Published music should be **transposed down** to a child's comfortable range. This backs the "a bit lower" button (convo v0.1 Q3).
- Young children favour a **light head voice**; "discourage belting" comes from practitioner guides, not controlled studies.
- Rutkowski's Singing Voice Development Measure classes children from a speaking-range singer to an extended-range singer: a possible way to describe progress without scores.

## Consequence for the design

An operatic top note (above about C6) is far above the range these surveys give for young children. That is the case for **R1** in `convo v0.2` (which note, in which key) and for transposition being a normal setting, decided with her teacher.

## Still to read

Read the YIN paper and Pitchy's source in full; find a source on pitch shifting (PSOLA or phase vocoder) in the browser; find a teacher-facing source on safe practice length for young singers; check `getUserMedia` behaviour on iPad Safari.
