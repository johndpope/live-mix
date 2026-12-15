# The report, and how far it can be believed

`make_music`, `make_sound` and `measure_audio` answer with a report: what is
wrong with a piece and what answers that, how loud it and each of its parts
are, and what its notes show. Whoever made the piece cannot hear it, and works
from this. The report is measured and nobody listened, so this page says what
it rests on: when in a piece it speaks of, what it compares with, how a person
is asked, what their answers are kept for, and how often it stays silent.

## When it is heard

## The seconds in doubt

## Beside recordings

The balance of a piece is told beside an even mix, which falls 4.5 dB with each
octave. That is a slope, and no kind of music. Where a person names recordings,
a piece is read beside those. `make_profile` measures them once, and keeps what
they measure under what the person calls that music:

```json
{ "name": "quiet piano records", "of": ["~/Music/one.wav", "~/Music/two.wav"] }
```

`of` takes files, sounds of the library and what was made here. `"add": true`
adds to a profile, `"forget": true` deletes one, and a call with nothing in it
lists them all with what they span. `make_music` and `measure_audio` take the
name as `profile`. The report then says where the piece lies:

```
beside "quiet piano records", 3 recordings: outside in air +3.9, sub +1.4 and highs +0.6 dB; at -12 LUFS its peaks are 5.9 dB too high to be as dense as the densest: 3.8 for the last limiter, 2.1 for tape or drive on parts, groups or the mix
balance, in dB beside their middle: sub +5.0, bass -0.2, low mids +0.1, mids -0.3, upper mids +6.4, highs +13.4, air +14.1
```

The first line names what lies outside of all that they span, and how far. Where
the piece cannot be [as loud and as dense](#as-loud-and-as-dense) as it should,
it ends with what is missing. The second has each of the seven bands beside the
middle one of the recordings. Nothing is rendered or measured again for this, so
what was made last week can be read beside recordings that are named today.

Three things that are said beside an even mix are then said beside the
recordings alone: `lopsided` is a band over what they span, `dark` is highs
under it, and `narrow` is sides under it. In the text they are part of the first
line, and are not told again among what is worth a look.

### What is kept of a recording

Twelve numbers: its loudness, its range, how strong its sides are beside the
middle, how far its peak lies over its loudness, its seven bands beside an even
mix that is as loud, and how long it is. Its name, its place and its title are
told in the answer to `make_profile` and kept nowhere, and neither is any of its
sound.

A profile is a file in the folder `profiles` beside the library's index: in
`~/.live-mix`, or in the folder that `LIVE_MIX_HOME` names. The folder that what
is made goes to has nothing of it, since others may read that one. The report
that lies there with a piece is always the one beside an even mix. live-mix
sends none of this anywhere.

### How far they span

A figure lies inside where it is between the lowest and the highest of the
recordings, or within the room on both sides of them. A few recordings are not
all that there are of their kind, so the room is there, and it narrows with each
more: with `n` of them it is the one below times `2 / (n + 1)`. That is all of
it beside one, half of it beside three and a third beside five.

| Figure                                                | Room beside one |
| ----------------------------------------------------- | --------------: |
| Loudness                                              |            3 LU |
| How far the peak lies over it (`peaks over loudness`) |            3 dB |
| Range                                                 |            4 LU |
| Sides beside the middle                               |            6 dB |
| Each of the seven bands beside an even mix            |            6 dB |

They were tried on sixty pieces that the engine made for it: ten kinds, and of
each kind six with other sounds, levels, tempos and loudness.

| Outside in    | Beside the five others of its kind | Beside the six of another kind |
| ------------- | ---------------------------------: | -----------------------------: |
| Nothing       |                           26 of 60 |                      10 of 540 |
| One figure    |                                 19 |                             20 |
| Two           |                                  8 |                             38 |
| Three or more |                                  7 |                            472 |

So one piece in four lies outside of its own kind in two figures or more, most
often in its air and its highs. What lies outside is a place to look at, and no
mistake. With 12 dB of room for a band 52 of the 60 would lie outside in one
figure at most, and only 413 of the 540 in three or more.

### What a piece is read beside

What a piece was last read beside is kept as well, in the folder `beside` next
to the profiles. Its next version is read beside the same, whether it is changed
from that piece, written anew under its title, or put right from a draft.
`profile` names another one, and `"none"` goes back to an even mix.
`measure_audio` without it tells the report as it is kept, and changes nothing
of this. With it, it does: a piece that was made beside an even mix can be
measured beside recordings later, and its next version is read beside them.

A name that no profile has is refused before anything is made. Where a profile
was deleted since, the report says so once, and is told beside an even mix. A
stretch of a piece, a file and a sound effect can be measured beside recordings
too, and nothing is kept of that.

### As loud, and as dense

The less the peaks of a sound lie over its loudness, the denser it is. A piece
that is asked to be loud gets there through a last limiter, which holds its
peaks down, and more than 6 dB of that is told as `limited`. `too_peaky` says
that those 6 dB would not make the piece as dense as the densest recording. It
takes how far the peaks of the piece lie over its loudness before the limiter,
and the same of that recording. In the lines above there are 5.9 dB between the
two. The limiter can take 3.8 of them, and 2.1 are left for the piece itself.

The limiter takes less than it holds, because loudness goes along with the
peaks. Held down by 6 dB, eleven pieces came out 2.4 to 5.0 dB denser. How much
it is for a piece is worked out from what the limiter did to that very piece.
Where it held the peaks down by 6 to 12 dB, that was within 1 dB of what was
measured. Where it held them by less, it was up to 2.4 dB too much, so a little
that is missing can go unsaid there.

Tape and drive bring the peaks nearer to the loudness, and this compressor does
not. Here is how far they lie over it in three pieces of the tests, before the
limiter:

| Added to it                                  |  `four` | `harbour` | `bedroom` |
| -------------------------------------------- | ------: | --------: | --------: |
| Nothing                                      | 19.8 dB |   19.2 dB |   19.7 dB |
| `tape`, "Hot glue", on what strikes          |    16.3 |      18.2 |      18.4 |
| `analog-drive`, "Warm glue", on what strikes |    18.0 |      16.7 |      18.3 |
| `compressor`, "Glue", on what strikes        |    20.0 |      19.1 |      19.7 |
| `tape`, "Hot glue", on the mix               |    12.1 |      13.6 |      11.8 |
| `compressor`, "Glue", on the mix             |    19.6 |      18.9 |      19.4 |

Only a piece that was made here has this figure. A file went through a limiter
of its own, and nobody knows what was before it. A piece that an earlier version
made has none either. Nothing is said of these.

### What it does not know

The rooms rest on pieces that this engine made, and on no recording. A profile
of recordings that have little in common spans nearly everything, and nothing
warns of that. A recording is known again by its figures alone, so a copy that
was changed counts as another one. Where two programs add to one profile at the
same moment, what one of them added is lost.

Ten recordings of five minutes took a minute, and up to 1.9 GB of memory, on a
computer with four cores that had other work as well. A call waits 40 seconds
and then says how far it is, and the next one waits for the rest. The tests make
their recordings themselves, in memory and on a disk, and the tools were also
used on the command line and through `live-mix mcp`. Nobody has listened to any
of it.

## Sounds side by side

## What a person said

## How often it stays silent

A report that says nothing leaves two things open: that nothing is wrong, or
that something is and it did not see it. To tell the two apart, faults are
planted where there are none. There are fifteen of them
(`src/headless/faults/`), each at four strengths from slight to gross, and ten
pieces in which the report finds no problem
(`src/headless/__tests__/report-pieces.ts`). One at a time is planted, the
piece is rendered, and what the report says of it is set beside what it said
of the piece before.

A miss is a fault of which the report says nothing new, and any fault that
nothing looks for, whatever else is said. Where the report says something else
that is new it is no miss, but whoever reads it is not told what is wrong.

<!-- survey:start -->

Of 544 faults that were planted the report missed 263, which is 48 in 100.

| What the report says of a fault                                  | Faults | Missed |
| ---------------------------------------------------------------- | -----: | -----: |
| What it is                                                       |    237 |      0 |
| Something else that is new                                       |     44 |      0 |
| Nothing new, and it said the same of the piece without the fault |     36 |     36 |
| Nothing new                                                      |    151 |    151 |
| No code looks for it                                             |     76 |     76 |
| All                                                              |    544 |    263 |

In how many pieces the report says what the fault is, at each strength. A fault that fits nowhere in a piece was not planted in it.

| Fault           | What is done                                                              | Looked for by                | Weakest      | Second        | Third        | Strongest    |   Missed |
| --------------- | ------------------------------------------------------------------------- | ---------------------------- | ------------ | ------------- | ------------ | ------------ | -------: |
| `turned_down`   | a part turned down (dB)                                                   | `hidden_part`, `silent_part` | 6: 0 of 9    | 12: 1 of 9    | 18: 2 of 9   | 24: 3 of 9   | 22 of 36 |
| `turned_up`     | a part turned up over the others (dB)                                     | `hidden_part`                | 3: 0 of 9    | 6: 0 of 9     | 9: 1 of 9    | 12: 1 of 9   | 26 of 36 |
| `wrong_note`    | a written note a half step off its chord and its key (beats)              | `wrong_notes`                | 0.25: 9 of 9 | 0.5: 9 of 9   | 1: 9 of 9    | 2: 9 of 9    |  0 of 36 |
| `second_bass`   | a second part that plays as low as the bass (dB beside the bass)          | `crowded_low_end`            | -12: 0 of 9  | -6: 3 of 9    | 0: 9 of 9    | 6: 9 of 9    | 12 of 36 |
| `late`          | a part that comes late (ms)                                               | nothing                      | 15: 0 of 9   | 30: 0 of 9    | 45: 0 of 9   | 60: 0 of 9   | 36 of 36 |
| `low_thirds`    | two low notes a third apart where one stood (beats)                       | `low_thirds`                 | 1: 7 of 9    | 2: 7 of 9     | 4: 6 of 8    | 8: 5 of 7    |  8 of 33 |
| `rest`          | everything silent for a moment in the middle of a section (beats)         | nothing                      | 1: 0 of 10   | 2: 0 of 10    | 4: 0 of 10   | 8: 0 of 10   | 40 of 40 |
| `silenced`      | a part turned down until nothing of it is left (dB)                       | `hidden_part`, `silent_part` | 28: 4 of 9   | 32: 7 of 9    | 36: 8 of 9   | 40: 9 of 9   |  4 of 36 |
| `one_bar`       | a part that plays one of its bars over and over (bars in a row)           | `one_bar`                    | 4: 2 of 9    | 8: 4 of 9     | 12: 6 of 6   | 16: 5 of 5   |  6 of 29 |
| `emptied`       | a section that falls silent before it is over (% of its bars)             | `empty_section`              | 25: 0 of 10  | 50: 0 of 10   | 75: 10 of 10 | 100: 4 of 4  | 18 of 34 |
| `too_loud`      | the mix asked louder than it was (LUFS)                                   | `limited`, `loudness_missed` | -12: 5 of 10 | -10: 10 of 10 | -8: 10 of 10 | -6: 10 of 10 |  5 of 40 |
| `filtered`      | a filter over the whole that takes away its highs (octaves under 8000 Hz) | `dark`                       | 1: 4 of 10   | 2: 4 of 10    | 3: 4 of 10   | 4: 4 of 10   | 23 of 40 |
| `tilt`          | one band of the whole lifted over the others (dB)                         | `lopsided`                   | 3: 0 of 10   | 6: 0 of 10    | 9: 1 of 10   | 12: 2 of 10  | 28 of 40 |
| `to_the_middle` | everything moved to the middle (% of the sides taken away)                | `narrow`                     | 50: 5 of 10  | 75: 7 of 10   | 90: 7 of 10  | 100: 7 of 10 | 14 of 40 |
| `no_rooms`      | its rooms turned down, and at last taken away (dB)                        | `dry`                        | 6: 0 of 8    | 12: 0 of 8    | 24: 0 of 8   | 60: 8 of 8   | 21 of 32 |

Where each code begins to speak: the weakest strength at which it is said of any piece, and the one from which on it is said of half of them and of all of them.

| Code              | Fault           | Counted in                | Speaks first at | In half of the pieces from | In all of them from |
| ----------------- | --------------- | ------------------------- | --------------: | -------------------------: | ------------------: |
| `hidden_part`     | `turned_down`   | dB                        |              12 |                      never |               never |
| `silent_part`     | `turned_down`   | dB                        |              24 |                      never |               never |
| `hidden_part`     | `turned_up`     | dB                        |               9 |                      never |               never |
| `wrong_notes`     | `wrong_note`    | beats                     |            0.25 |                       0.25 |                0.25 |
| `crowded_low_end` | `second_bass`   | dB beside the bass        |              -6 |                          0 |                   0 |
| `low_thirds`      | `low_thirds`    | beats                     |               1 |                          1 |               never |
| `hidden_part`     | `silenced`      | dB                        |              28 |                      never |               never |
| `silent_part`     | `silenced`      | dB                        |              28 |                         32 |                  40 |
| `one_bar`         | `one_bar`       | bars in a row             |               4 |                         12 |                  12 |
| `empty_section`   | `emptied`       | % of its bars             |              75 |                         75 |                  75 |
| `limited`         | `too_loud`      | LUFS                      |             -12 |                        -12 |                 -10 |
| `loudness_missed` | `too_loud`      | LUFS                      |             -12 |                        -10 |                  -8 |
| `dark`            | `filtered`      | octaves under 8000 Hz     |               1 |                      never |               never |
| `lopsided`        | `tilt`          | dB                        |               9 |                      never |               never |
| `narrow`          | `to_the_middle` | % of the sides taken away |              50 |                         50 |               never |
| `dry`             | `no_rooms`      | dB                        |              60 |                         60 |                  60 |

Each fault in each piece, from its weakest strength to its strongest. `x`: the report says what the fault is. `o`: it says something else that is new. `=`: it says nothing new, and said what the fault is of the piece without it. `.`: it says nothing new. `-`: the fault fits nowhere.

| Fault           | harbour | glasshouse | station | waltz   | bedroom | arcade  | alone   | chapel  | four    | loop    |
| --------------- | ------- | ---------- | ------- | ------- | ------- | ------- | ------- | ------- | ------- | ------- |
| `turned_down`   | . . . . | . . . .    | . x x x | . . . . | . . . x | . o x x | - - - - | . o o o | o o o o | . . . . |
| `turned_up`     | o o o o | . . . .    | . . x x | . o o o | . . . . | . . . o | - - - - | . . . . | . . . . | . . . . |
| `wrong_note`    | x x x x | x x x x    | x x x x | x x x x | x x x x | x x x x | x x x x | x x x x | - - - - | x x x x |
| `second_bass`   | o x x x | . . x x    | o x x x | . x x x | . . x x | . . x x | - - - - | . . x x | . . x x | o . x x |
| `late`          | . . . . | . . . .    | . . . . | . . . . | . . . . | . . . . | - - - - | . . . . | . . . . | . . . . |
| `low_thirds`    | x x x x | . . . .    | x x - - | x x x x | x x x x | - - - - | x x x - | x x x x | x x x x | . . . . |
| `rest`          | o o o o | . . . .    | . . . . | . . . . | . . . . | . . . . | . . . . | . . . . | . . . . | . . . . |
| `silenced`      | x x x x | . x x x    | x x x x | . x x x | x x x x | x x x x | - - - - | o o o x | o x x x | . . x x |
| `one_bar`       | o o x x | . x x -    | o o x x | x x x x | = x x x | x x x x | . . - - | o o - - | - - - - | . . - - |
| `emptied`       | o o x x | . . x x    | . . x x | . . x - | . . x x | . . x - | . . x - | . . x - | . . x - | . . x - |
| `too_loud`      | x x x x | . x x x    | x x x x | . x x x | x x x x | x x x x | . x x x | . x x x | x x x x | . x x x |
| `filtered`      | = = = = | = = = =    | x x x x | = = = o | x x x x | x x x x | = = = = | = = = = | x x x x | = = = = |
| `tilt`          | o o o o | . . x x    | . o o x | . . . . | . . o o | . . . o | . . . . | . . . . | . . . . | . . . . |
| `to_the_middle` | = = = = | . x x x    | x x x x | x x x x | = = = = | x x x x | x x x x | x x x x | = = = = | . x x x |
| `no_rooms`      | o o o x | . . . x    | . . . x | . . . x | . . . x | - - - - | . . . x | . . . x | - - - - | . . . x |

What is new where the report says something else. One fault can bring more than one of them.

| What else is new | Faults |
| ---------------- | -----: |
| `one_loudness`   |     20 |
| `lopsided`       |      9 |
| `limited`        |      7 |
| `narrow`         |      6 |
| `hidden_part`    |      4 |
| `rubbing_notes`  |      4 |
| `dark`           |      1 |

<!-- survey:end -->

`SURVEY=write npx vitest run src/headless/__tests__/report-survey.test.ts`
plants every fault in every piece and writes the lines and tables above. Without
the variable the same test plants the weakest and the strongest of each fault in
one of the pieces, and fails where this page says anything else of them.

### What it does not see

- **When something plays.** Nothing looks for a part that comes late, or for a
  moment in which everything is silent. `silence_inside` is said of a sound, and
  never of a piece.
- **Where a part lies among the others.** The report asks whether a part can be
  heard, and not whether it is as loud as it should be. One that nothing covers
  can be turned down until it lies 35 dB under the whole before it is spoken of,
  and one that is turned up is told of only where it covers another.
- **What is held.** `wrong_notes`, `rubbing_notes` and `low_thirds` read the
  notes that are struck. What a part holds with `hold` is not looked at, so a
  third over a held bass is missed.
- **How much there is of a room.** `dry` and `clean` read what the sounds go
  through, and not how much of it is heard. A room that is turned down 24 dB is
  still a room.
- **How a piece ends.** Its file ends with its last sound. A last section that
  falls silent early, or is silent all through, is told of only in a piece that
  goes round.
- **A loop beside other bars.** `one_bar` is said of a part that plays one bar,
  twelve times at least, and nothing else in all of the piece.
- **More of what was so before.** Some of the pieces are dark, narrow or dry as
  they are. A fault that makes one more so brings nothing new.

A miss is not a failing each time. At its weakest a fault may be too slight for
an ear, and nobody has listened to any of them.

### What holds it to its claims

For every problem, every remark and every figure of a report,
`src/headless/__tests__/report-claims.ts` has a piece or a sound in which it
holds, and a change that takes away what it measures. A test then requires that
the claim is gone, or that the figure has moved as far as it has to. A code or a
figure without such a row does not compile.

That shows that a claim can go, and not that a test would notice if its detector
broke ([why that is another question](solutions/best-practices/mutation-check-a-measuring-harness.md)).
So the detectors were changed on a copy, one line at a time, in 112 places that
were chosen before looking at which test would notice: a limit moved, a condition
turned round or left out, another band, another section, a sum without its last
row. The tests that were there noticed 81 of them. Of the other 31 most were
limits of the remarks and the problems, and how the change is worked out that a
problem names. With the table of claims and `report-answers.test.ts` all 112 are
noticed.

All of this ran on Linux with Node 22, with sounds that come with the package or
are made by the tests. The whole survey takes about twenty minutes on four cores
that others use as well. What a person hears of these faults is another question,
and nothing here answers it.

## What ran, and what nobody has heard
