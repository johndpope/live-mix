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
| `silenced`      | a part turned far down (dB)                                               | `hidden_part`, `silent_part` | 28: 4 of 9   | 32: 7 of 9    | 36: 8 of 9   | 40: 9 of 9   |  4 of 36 |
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
are made by the tests. On four cores that others use as well the whole survey
takes about twenty minutes. The part of it in the suite takes half a minute by
itself, and three times that among all other tests. What a person hears of these
faults is another question, and nothing here answers it.

## What ran, and what nobody has heard
