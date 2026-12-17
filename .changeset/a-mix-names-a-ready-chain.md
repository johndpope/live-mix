---
'@kieranklaassen/live-mix': minor
---

A mix can name a ready chain, and a piece that says nothing of its loudness comes out at -14 LUFS and
no longer at -16. `"mix": {"preset": "Breaks with strings"}` stands for the loudness, the peak and the
effects of the whole: a tone, a compressor, a tape, the width and a clip for the highest peaks. There
are five, each for a kind of music: "Quiet acoustic", which has no clip, "Slow and wide", "Breaks with
strings", "House and garage" and "Bright and short". `MIX_PRESETS` of `./headless` lists them,
`describe_sounds` tells all that one stands for, and `docs/pieces.md` says what each is for. A
loudness, a peak, fades and moves can stand beside the name. A control of a chain is turned for the
whole piece by a move of one value, as in `"moves": {"ambient-eq.air": 3}`. A chain is kept written
out, so a piece that has one stays as it is if its numbers ever change. The answers name it all the
same: a report and a `check` have a line `mix:` with the chain, or the effects, that is on and with
what was turned in it.

A mix can also say how loud it comes to its effects, with `into`, from -40 to -6 LUFS. It is made
without them first and measured, so all of it counts: what its spaces give back, what its groups make
of it, and the moves of all its levels. A piece with long rooms, or one whose parts all come in and go
out, meets a compressor as loud as any other then. A ready chain says -20. A mix that says nothing of
it is met as before: its parts come there at -20 LUFS as their levels are written, and spaces and
moves make that more or less.

A change that names another chain puts it in the place of the one before, with the loudness, the peak,
`into` and the settings that were made in it, and the answer names all that went. A change to other
effects, or one that takes the whole mix away, also takes out the moves of what is gone, and says so,
where it was refused before. The low peak of "House and garage" and of "Bright and short" was chosen
for their clip, so a change that takes the clip out says that the peak stays.

A piece that was made before and names no loudness is 2 dB louder when it is made again, and more of
its peaks can be held down. The line that begins with `since` tells both. `"loudness": -16` in its
`mix` gives it the loudness it had. The music of a game that plays such a piece is 2 dB louder from the
next bake on, and `"level": -2` in the bank takes that back. `try_sounds` calls a trial soft under
-24 LUFS, ten under what such a piece comes out at, and no longer under -26.

The report asks for a ready chain where nothing on a piece gives it character, and where more than 6 dB
of its peaks are held down with no clip in front of the limiter.
