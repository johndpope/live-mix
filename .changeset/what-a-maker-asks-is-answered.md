---
'@kieranklaassen/live-mix': patch
---

What somebody who makes a piece with the tools could not ask, or was answered wrongly.

- **`check` beside the name of something that was made checks it anew.** `make_music {"from": "rain@9", "check": true}` gave back the report that was kept with version 9. It now reads the document again, with what the program knows today, and begins with `rain@9 was checked anew`. So do `make_sound`, `rehearse_game_audio` and `make_instrument`. Where a kept report is answered and another version of the program wrote it, the answer says which, and what makes it anew, in `measure_audio` too.
- **A command that names no tool lists the tools.** `live-mix tool help`, `live-mix tool` and `live-mix help {}` print the help, `help` can stand behind the name of a tool, and a word that is near no tool is answered with all of them, a line each. An option that is typed wrongly is answered with the one that was meant.
- **The report says how far peaks were held down also when they were not**: `peaks held down: none`.
- **What was filled in or mended is told once.** What is the same of several parts or bars is one line with where it is. What the music is without or has otherwise comes first, then how something was read, and what only comes again until its section is full is one line at the end. In a longer piece that took all twelve lines, and the answer left out, for one, that a section is not in the form. In code such an `Issue` has `repeats`, and 60 of them are counted beside the 60 others.
- **A sound that was made here is no recording.** What the report, a refusal and the answers on a game called a recording is called a sound effect, a piece or a rehearsal where it is one: `not made out: the notes in "switch", which is a sound effect`. In code such a `PartSound` has `made`.
- **`find_sounds` and `describe_sounds` say from which note to which a sound effect plays**, as `plays G4 to G8`. Only the refusal of a note beyond it told that. The same is told of a sound of the library and of one that was made here. A cymbal that was made here is played with strokes, however long it rings.
- **The report says what the kick of a kit rings on where a move changes that**: `kick rings on: F1 in A and C, G1 in B`, under the part. In code it is `kick` of a `PartReport`.
- **What answers `hidden_part` makes no room at the cost of a part that leads or keeps the figure.** The hidden one comes up, by 6 dB over its place at most, and where that is not enough the report says to move it an octave away or to let it rest. What covers it goes back only where it stands more than 6 dB over its own place. Where the hidden one is a tune itself, the figure gives way to it as before.
- **The report says how far ticks peak over the rest**: `-33.0, peaks 5.6 dB over the rest in B`, for a hat or a shaker that is soft by its loudness and stands out at every stroke. In code it is `peaks` of a `PartReport`.
