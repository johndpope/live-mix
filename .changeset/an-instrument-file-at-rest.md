---
'@kieranklaassen/live-mix': patch
---

An SFZ file is read as the instrument it is when a key is struck. `parseSfz` counted key
switches, pedals, wheels, chance and fades as unsupported and read every region all the
same, so four articulations sounded at once, a piano played its recordings for the pedal up
and the pedal down together, and random takes lay on top of each other. The map holds what
plays on the instrument as it stands after loading, with nothing else touched: one
articulation, controllers where the file puts them, random takes in turn, one layer at a
time where layers fade by velocity or key, and each recording at the level and on the side
its controllers give it. What waits for something else is left out, and `warnings` says so
in one sentence for each kind. So is what never plays: a range that is upside down, which
was turned round before, and a place that its sequence does not have.

`parseSfz` takes a function, `loop`, that says where a sound repeats by its own file. A
region that says nothing of a loop, or asks for one without its points, repeats there. The
sound library gives it, so a held sound in an instrument file is held. An `#include` that
stands between the opcodes of a line is read as well.
