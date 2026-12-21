// Athena's play along: its own tunes. Traditional melodies (public domain), written as [midi, start beat, length in beats].
// words: one word for each note (optional; shown in Watch with lyrics on). Tempo: beats per minute.
// Separate from the sing-along's songs on purpose (its own engine).
window.PlayTunes = {
  BPM: 100,
  LIST: [
    { name: 'Do re mi (C major)', notes: [[60, 0, 1], [62, 1, 1], [64, 2, 1], [65, 3, 1], [67, 4, 1], [69, 5, 1], [71, 6, 1], [72, 7, 2]],
      words: ['Do', 're', 'mi', 'fa', 'so', 'la', 'ti', 'do'] },
    { name: 'Twinkle, twinkle', notes: [[60, 0, 1], [60, 1, 1], [67, 2, 1], [67, 3, 1], [69, 4, 1], [69, 5, 1], [67, 6, 2], [65, 8, 1], [65, 9, 1], [64, 10, 1], [64, 11, 1], [62, 12, 1], [62, 13, 1], [60, 14, 2]],
      words: ['twin', 'kle', 'twin', 'kle', 'lit', 'tle', 'star', 'how', 'I', 'won', 'der', 'what', 'you', 'are'] },
    { name: 'Mary had a little lamb', notes: [[64, 0, 1], [62, 1, 1], [60, 2, 1], [62, 3, 1], [64, 4, 1], [64, 5, 1], [64, 6, 2], [62, 8, 1], [62, 9, 1], [62, 10, 2], [64, 12, 1], [67, 13, 1], [67, 14, 2]],
      words: ['Ma', 'ry', 'had', 'a', 'lit', 'tle', 'lamb', 'lit', 'tle', 'lamb', 'fleece', 'was', 'white'] },
    { name: 'Row, row, row your boat', notes: [[60, 0, 1], [60, 1, 1], [60, 2, 1], [62, 3, 1], [64, 4, 2], [64, 6, 1], [62, 7, 1], [64, 8, 1], [65, 9, 1], [67, 10, 2]],
      words: ['row', 'row', 'row', 'your', 'boat', 'gent', 'ly', 'down', 'the', 'stream'] }
  ]
};
