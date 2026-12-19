---
'@kieranklaassen/live-mix': minor
---

An instrument that is made of a person's own recordings holds a bowed, blown or sung note for as long
as a piece wants. `make_instrument` looks in each new recording of such a note for a stretch that it
can go round in: after the note has spoken and before it is let go, one to ten seconds long, where
both ends are in step and alike in level, colour and pitch. A stretch that stands out from what
the note does by itself is not taken, and that note ends with its recording as before. The place
stands in the instrument's own file.

`"loop": false` in the call has none of its notes go round, and on a key it does so for that key
alone. `"loop": true` in a change looks at the notes of an instrument that was made before, which
stays as it is until then, and at those of one whose name does not say how it is played. What is
struck or plucked rings on as it did.

The answer says how long each key lasts: which go round, and after how many seconds the others are
over, the shortest first. A piece that holds a note of a bow, a breath or a voice for longer than its
recording lasts is told so when it is made or checked, with the note, its second and how much too soon
it is over. So is one whose own instrument has recordings that are as loud all along, whatever it is
called.
