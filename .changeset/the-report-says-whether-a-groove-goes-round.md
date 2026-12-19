---
'@kieranklaassen/live-mix': minor
---

The report counts whether a groove goes round. It lays what a part strikes on the steps of its bars
and sets the bars side by side, whatever notes are in them. Where a rhythm of a bar or a few comes
back, the line of the part ends with it: `2-bar figure`, or `2-bar figure 4 of 5` where one of five
stretches is another. The data of the part has it as `figure`, with its length, its row of steps and
how often it is there. A new remark, `no_figure`, is made where the drums go round and the chords
over them never settle on a rhythm. That is a matter of taste, so it is not said of a piano that
plays alone, over drums that change from bar to bar, of a recording in whole phrases, of a tune, or
of chords that are held. `make_reel` has a question about it for whoever listens, and
`docs/report.md` says what is counted, what the limits were set by and what it is known to miss.
`"check": true` says all of it before anything is made. Where a part goes round with the drums,
`struck_at_once` and `one_touch` no longer say to have a hand play it, and beside other parts they
name the ones that a hand can play. `one_touch` also says that X, x and o in a `rhythm` tell how
hard a stroke is, as `@` does behind a note.

The skill `make-music` has a page on writing one, `grooves`: a rhythm of two bars each for the
chords and the bass, how it stays the same every time round, what changes in its place, and a piece
of 20 bars with sounds that come with the package. A second page, `layers`, says what fills such a
groove: a part that holds, one that moves in sixteenths, one that answers and one that goes on while
the others go round, how far under the keys each of them lies in an example of 18 bars, and how they
make room for the figure. The pages `styles`, `variation`, `composing`, `glue`, `recordings`,
`performing` and `checking` now say that over a drum machine chords and bass keep their rhythm,
where they had asked for another one each time or said nothing of it. None of this changes a sample
of a piece that was made before.
