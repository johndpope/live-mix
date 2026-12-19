---
'@kieranklaassen/live-mix': minor
---

There are cymbals that have no note. Seven sound recipes are new: `ride-cymbal`, `ride-bell`,
`flat-ride`, `crash-cymbal`, `crash-choke`, `splash-cymbal` and `cymbal-swell`. A part plays one as
`"sound": "ride-cymbal"`, in every key, beside a kit or without one. An `o`, an `x` and an `X` are
three strokes, and the soft one is darker and not only quieter. Each is there in four takes, one rings
on under the next, and they lie as deep as hats do. The swell is two mallets that roll from nothing to
full in three seconds. A search for a ride, a crash, a splash or a cymbal brings them before any kit.

They are made by a new kind of layer, `cymbal`: `where` it is struck, its `size`, how hard it is
struck with what, how long it rings, how long two mallets `roll` on it and when a hand stops it with
`choke`. Another `seed` is another cymbal. What is made from such a recipe rings on in a part as the
seven do.

The `ride` of `club-kit` and of its presets rings at D7, A7, E8 and G8 in every key, moved by the
`tune` of the kit. `describe_sounds` says so. Where the strongest of these lie outside the key of a
section and are loud enough to be heard, a report and a check have a remark that is new,
`drum_off_key`, with those notes and with the ride that has none.

A report no longer takes the wash of a cymbal that rings on for a noise that came with a recording.
Nor does a report, a check or `read_notes` take a line that a cymbal rings on for a note, whether it is
one of these seven, a row of a kit, or a recording that is called a cymbal or only rings as one does.
`read_notes` tells each stroke of one that is known for a cymbal as `cymbal`, where the sound alone
would make some of them a snare.

In a part of a piece the words crash and splash lead to these cymbals, and so does a soft crash. A
search for either still brings a car and water first, as a sound effect does that takes a layer by
these words, and so does a part whose role is `texture`. `try_sounds` takes what a part in the role
of its `as` would take.

A part that plays one recording and has rows of steps that are named by drums is told that its steps
are one text. It was told to name each row by a note, which plays the recording higher or lower than
it is.

In code a recording that a finder hands over can say how hard each of its takes was struck, in
`struck`, that it rings on when it is struck again, in `ringsOn`, and that it was made as a cymbal, in
`isCymbal`. `find` of a `SoundFinder` is told that a part of a piece asks, and the role that the piece
gives it, in a second argument.

None of this changes how a recipe or an instrument that was there comes out.
