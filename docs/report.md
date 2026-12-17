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

Of 1117 faults that were planted the report missed 569, which is 51 in 100.

| What the report says of a fault                                  | Faults | Missed |
| ---------------------------------------------------------------- | -----: | -----: |
| What it is                                                       |    398 |      0 |
| Something else that is new                                       |    150 |      0 |
| Nothing new, and it said the same of the piece without the fault |     36 |     36 |
| Nothing new                                                      |    457 |    457 |
| No code looks for it                                             |     76 |     76 |
| All                                                              |   1117 |    569 |

At how many of the places where it was planted the report says what the fault is, at each strength. `turned_down`, `turned_up`, `silenced`, `emptied`, `tilt` are planted at each place that they fit: each part, each section or each band. The others are planted once in a piece: at its first place in the first piece, at its second in the second and so on, or at the next one that they fit. Another part, note, chord or moment of a piece may be told of from another strength on.

| Fault              | What is done                                                              | Looked for by                    | Weakest      | Second        | Third        | Strongest    |     Missed |
| ------------------ | ------------------------------------------------------------------------- | -------------------------------- | ------------ | ------------- | ------------ | ------------ | ---------: |
| `turned_down`      | a part turned down (dB)                                                   | `hidden_part`, `silent_part`     | 6: 1 of 40   | 12: 7 of 40   | 18: 14 of 40 | 24: 20 of 40 |  85 of 160 |
| `turned_up`        | a part turned up over the others (dB)                                     | `hidden_part`, `crowded_low_end` | 3: 0 of 40   | 6: 0 of 40    | 9: 1 of 40   | 12: 2 of 39  | 108 of 159 |
| `wrong_note`       | a written note a half step off its chord and its key (beats)              | `wrong_notes`                    | 0.25: 9 of 9 | 0.5: 9 of 9   | 1: 9 of 9    | 2: 9 of 9    |    0 of 36 |
| `second_bass`      | a second part that plays as low as the bass (dB beside the bass)          | `crowded_low_end`                | -12: 0 of 9  | -6: 3 of 9    | 0: 9 of 9    | 6: 9 of 9    |   12 of 36 |
| `late`             | a part that comes late (ms)                                               | nothing                          | 15: 0 of 9   | 30: 0 of 9    | 45: 0 of 9   | 60: 0 of 9   |   36 of 36 |
| `low_thirds`       | two low notes a third apart where one stood (beats)                       | `low_thirds`                     | 1: 7 of 9    | 2: 7 of 9     | 4: 6 of 8    | 8: 5 of 7    |    8 of 33 |
| `rest`             | everything silent for a moment in the middle of a section (beats)         | nothing                          | 1: 0 of 10   | 2: 0 of 10    | 4: 0 of 10   | 8: 0 of 10   |   40 of 40 |
| `silenced`         | a part turned far down (dB)                                               | `hidden_part`, `silent_part`     | 28: 25 of 40 | 32: 36 of 40  | 36: 39 of 40 | 40: 36 of 36 |  12 of 156 |
| `one_bar`          | a part that plays one of its bars over and over (bars in a row)           | `one_bar`                        | 4: 0 of 7    | 8: 0 of 5     | 12: 1 of 2   | 16: 5 of 5   |    5 of 19 |
| `emptied`          | a section that falls silent before it is over (% of its bars)             | `empty_section`                  | 25: 0 of 14  | 50: 0 of 14   | 75: 13 of 14 | 100: 7 of 8  |   26 of 50 |
| `too_loud`         | the mix asked louder than it was (LUFS)                                   | `limited`, `loudness_missed`     | -12: 5 of 10 | -10: 10 of 10 | -8: 10 of 10 | -6: 10 of 10 |    5 of 40 |
| `filtered`         | a filter over the whole that takes away its highs (octaves under 8000 Hz) | `dark`                           | 1: 4 of 10   | 2: 4 of 10    | 3: 4 of 10   | 4: 4 of 10   |   23 of 40 |
| `tilt`, bass       | one band of the whole lifted over the others (dB)                         | `lopsided`                       | 3: 0 of 10   | 6: 0 of 10    | 9: 0 of 10   | 12: 0 of 10  |   29 of 40 |
| `tilt`, low mids   | one band of the whole lifted over the others (dB)                         | `lopsided`                       | 3: 0 of 10   | 6: 2 of 10    | 9: 4 of 10   | 12: 7 of 10  |   24 of 40 |
| `tilt`, mids       | one band of the whole lifted over the others (dB)                         | `lopsided`                       | 3: 0 of 10   | 6: 0 of 10    | 9: 4 of 10   | 12: 6 of 10  |   22 of 40 |
| `tilt`, upper mids | one band of the whole lifted over the others (dB)                         | `lopsided`                       | 3: 0 of 10   | 6: 0 of 10    | 9: 0 of 10   | 12: 1 of 10  |   30 of 40 |
| `tilt`, highs      | one band of the whole lifted over the others (dB)                         | `lopsided`                       | 3: 0 of 10   | 6: 0 of 10    | 9: 0 of 10   | 12: 0 of 10  |   34 of 40 |
| `tilt`, sub        | one band of the whole lifted over the others (dB)                         | `lopsided`                       | 3: 0 of 10   | 6: 0 of 10    | 9: 0 of 10   | 12: 0 of 10  |   35 of 40 |
| `to_the_middle`    | everything moved to the middle (% of the sides taken away)                | `narrow`                         | 50: 5 of 10  | 75: 7 of 10   | 90: 7 of 10  | 100: 7 of 10 |   14 of 40 |
| `no_rooms`         | its rooms turned down, and at last taken away (dB)                        | `dry`                            | 6: 0 of 8    | 12: 0 of 8    | 24: 0 of 8   | 60: 8 of 8   |   21 of 32 |

Where each code begins to speak: the weakest strength at which it is said at any of those places, and the one from which on it is said at half of them and at all of them.

| Code              | Fault              | Counted in                | Speaks first at | At half of them from | At all of them from |
| ----------------- | ------------------ | ------------------------- | --------------: | -------------------: | ------------------: |
| `hidden_part`     | `turned_down`      | dB                        |               6 |                never |               never |
| `silent_part`     | `turned_down`      | dB                        |              24 |                never |               never |
| `hidden_part`     | `turned_up`        | dB                        |               9 |                never |               never |
| `crowded_low_end` | `turned_up`        | dB                        |           never |                never |               never |
| `wrong_notes`     | `wrong_note`       | beats                     |            0.25 |                 0.25 |                0.25 |
| `crowded_low_end` | `second_bass`      | dB beside the bass        |              -6 |                    0 |                   0 |
| `low_thirds`      | `low_thirds`       | beats                     |               1 |                    1 |               never |
| `hidden_part`     | `silenced`         | dB                        |              28 |                never |               never |
| `silent_part`     | `silenced`         | dB                        |              28 |                   32 |                  40 |
| `one_bar`         | `one_bar`          | bars in a row             |              12 |                   12 |                  16 |
| `empty_section`   | `emptied`          | % of its bars             |              75 |                   75 |               never |
| `limited`         | `too_loud`         | LUFS                      |             -12 |                  -12 |                 -10 |
| `loudness_missed` | `too_loud`         | LUFS                      |             -12 |                  -10 |                  -8 |
| `dark`            | `filtered`         | octaves under 8000 Hz     |               1 |                never |               never |
| `lopsided`        | `tilt`, bass       | dB                        |           never |                never |               never |
| `lopsided`        | `tilt`, low mids   | dB                        |               6 |                   12 |               never |
| `lopsided`        | `tilt`, mids       | dB                        |               9 |                   12 |               never |
| `lopsided`        | `tilt`, upper mids | dB                        |              12 |                never |               never |
| `lopsided`        | `tilt`, highs      | dB                        |           never |                never |               never |
| `lopsided`        | `tilt`, sub        | dB                        |           never |                never |               never |
| `narrow`          | `to_the_middle`    | % of the sides taken away |              50 |                   50 |               never |
| `dry`             | `no_rooms`         | dB                        |              60 |                   60 |                  60 |

Each fault in each piece, from its weakest strength to its strongest. Where each part or each section has its turn it has four signs of its own, in the order in which the piece names them. `x`: the report says what the fault is. `o`: it says something else that is new. `=`: it says nothing new, and said what the fault is of the piece without it. `.`: it says nothing new. `-`: the fault fits nowhere.

| Fault              | harbour             | glasshouse          | station                  | waltz               | bedroom                  | arcade                   | alone | chapel              | four                     | loop                |
| ------------------ | ------------------- | ------------------- | ------------------------ | ------------------- | ------------------------ | ------------------------ | ----- | ------------------- | ------------------------ | ------------------- |
| `turned_down`      | .... ...x oooo ..o. | .... .... ..xx .xxx | oooo .... .xxx ..xx xxxx | ...x .xxx ..xx .... | oooo oooo oooo .... ...x | .oxx .xxx ...x .xxx ..xx | ----  | .... .xxx .... .ooo | ..xx .... ...x oooo oooo | .... .... ...x ..xx |
| `turned_up`        | oooo oooo .... oooo | .... .... ..oo .... | .ooo ..oo ..xx ..ox .... | ...o .... .... .ooo | ...o ..oo .ooo oooo .... | ...o .... ...o .... ..oo | ----  | .... .... .... .... | ..oo oooo oooo .... .... | .... .... .... ...- |
| `wrong_note`       | xxxx                | xxxx                | xxxx                     | xxxx                | xxxx                     | xxxx                     | xxxx  | xxxx                | ----                     | xxxx                |
| `second_bass`      | oxxx                | ..xx                | oxxx                     | .xxx                | ..xx                     | ..xx                     | ----  | ..xx                | ..xx                     | o.xx                |
| `late`             | ....                | ....                | ....                     | ....                | ....                     | ....                     | ----  | ....                | ....                     | ....                |
| `low_thirds`       | xxxx                | ....                | xx--                     | xxxx                | xxxx                     | ----                     | xxx-  | xxxx                | xxxx                     | ....                |
| `rest`             | oooo                | ....                | ....                     | ....                | ....                     | ....                     | ....  | ....                | ....                     | ....                |
| `silenced`         | .xxx xxx- oxxx xxxx | .xxx .xx- xxxx xxxx | xxxx .xxx xxxx xxxx xxxx | xxxx xxxx xxxx .xxx | xxxx ooxx xxxx ..xx xxxx | xxxx xxxx xxxx xxxx xxxx | ----  | xxxx xxxx .xx- ooox | xxxx .xxx xxxx oxxx oxxx | .xx- ..xx xxxx xxxx |
| `one_bar`          | oo-x                | o-x-                | ooox                     | .--x                | =--x                     | o--x                     | -.--  | -o--                | ----                     | ..--                |
| `emptied`          | ooxx o.xx           | ..xx ..xx           | ..xx ...o                | ..x-                | ..xx ..xx                | ..x-                     | ..x-  | ..x-                | ..x-                     | ..x-                |
| `too_loud`         | xxxx                | .xxx                | xxxx                     | .xxx                | xxxx                     | xxxx                     | .xxx  | .xxx                | xxxx                     | .xxx                |
| `filtered`         | ====                | ====                | xxxx                     | ===o                | xxxx                     | xxxx                     | ====  | ====                | xxxx                     | ====                |
| `tilt`, bass       | oooo                | ....                | ..oo                     | ..oo                | ..oo                     | ...o                     | ....  | ....                | ....                     | ....                |
| `tilt`, low mids   | oxxx                | ..xx                | ..ox                     | ..xx                | ...o                     | ....                     | .xxx  | ....                | ...x                     | ...x                |
| `tilt`, mids       | oooo                | ..xx                | ..ox                     | ..xx                | .ooo                     | ..xx                     | ....  | ...x                | ....                     | ..xx                |
| `tilt`, upper mids | oooo                | ...x                | ....                     | ....                | .ooo                     | ....                     | ....  | ....                | ..oo                     | ....                |
| `tilt`, highs      | o...                | ....                | ....                     | ....                | ..oo                     | ....                     | ....  | ....                | .ooo                     | ....                |
| `tilt`, sub        | ....                | ....                | ..oo                     | ...o                | ...o                     | ...o                     | ....  | ....                | ....                     | ....                |
| `to_the_middle`    | ====                | .xxx                | xxxx                     | xxxx                | ====                     | xxxx                     | xxxx  | xxxx                | ====                     | .xxx                |
| `no_rooms`         | ooox                | ...x                | ...x                     | ...x                | ...x                     | ----                     | ...x  | ...x                | ----                     | ...x                |

What is new where the report says something else. One fault can bring more than one of them.

| What else is new  | Faults |
| ----------------- | -----: |
| `limited`         |     56 |
| `one_loudness`    |     44 |
| `dark`            |     25 |
| `narrow`          |     19 |
| `lopsided`        |     12 |
| `rubbing_notes`   |      7 |
| `loudness_missed` |      4 |
| `hidden_part`     |      3 |
| `silent_part`     |      1 |

<!-- survey:end -->

`SURVEY=write npx vitest run src/headless/__tests__/report-survey.test.ts`
plants every fault in every piece, keeps what came of each in
`report-survey.txt` beside that test, and writes the lines and tables above from
it. Without the variable the same test fails where a figure of them is not what
follows from what is kept. It also plants the weakest and the strongest of each
fault at one place of one piece, and fails where a report says anything else of
them than what is kept.

### What it does not see

- **When something plays.** Nothing looks for a part that comes late, or for a
  moment in which everything is silent. `silence_inside` is said of a sound, and
  never of a piece.
- **Where a part lies among the others.** The report asks whether a part can be
  heard, and not whether it is as loud as it should be. One that nothing covers
  can be turned down until it lies 35 dB under the whole before it is spoken of.
  One that is turned up is told of only where it covers another, or where it
  comes to be as strong as the bass in the low end.
- **Which band is lifted.** `lopsided` is said of a band that lies 6 dB over an
  even mix, and not of one that lies higher than it did. Most bands of a piece
  lie so far under that mix that they can be lifted a long way first. Lifted by
  12 dB, neither the bass nor the highs nor the sub is told of in any of the ten
  pieces.
- **Sides that cancel each other.** Where one side is the other upside down,
  nothing is left of both on one speaker. No problem and no remark says so. The
  report has it in its figures alone, as sides far over the middle.
- **What is held.** `wrong_notes`, `rubbing_notes` and `low_thirds` read the
  notes that are struck. What a part holds with `hold` is not looked at, so a
  third over a held bass is missed.
- **How much there is of a room.** `dry` and `clean` read what the sounds go
  through, and not how much of it is heard. A room that is turned down 24 dB is
  still a room.
- **Just what a room or an effect makes of one part.** How much a room gives back
  of a part, and when, is read off the two by themselves, and taken to be so for
  low and high tones alike. In a room that swallows the highs that is not so: the
  drums of `harbour`, 32 dB down, are called hidden with 5% of their loudness
  left, and have 9%. What the effects of a group make of each band is read off
  the group by itself, where it is loudest, and taken to be so wherever it plays.
  An effect over the whole is taken to do to each part what it does to all that
  sounds in the same band at that moment. All of that is near the truth and no
  more. In 114 pieces each part was also mixed by itself, to know what of it is
  in the file. Of 485 parts 12 were called by another word than the true one,
  such as "clear" for "behind", and one was called hidden that is not. How loud a
  part is said to be behind an effect over the whole was 0.2 dB off on average,
  and 1.6 dB at the most.
- **How a piece ends.** Its file ends with its last sound, so nothing is said of
  a last section that falls silent early, or is silent all through. A piece that
  goes round and one with a `fadeOut` last to the end of their last bar, and
  there it is told of.
- **A loop beside other bars.** `one_bar` is said of a part that plays one bar,
  twelve times at least, and nothing else in all of the piece.
- **More of what was so before.** Some of the pieces are dark, narrow or dry as
  they are. A fault that makes one more so brings nothing new.

A miss is not a failing each time. At its weakest a fault may be too slight for
an ear, and nobody has listened to any of them.

### What holds it to its claims

For every problem and every remark, and for every figure that a report has of the
whole, of a section, a part, a stretch, a note or a problem,
`src/headless/__tests__/report-claims.ts` has a piece or a sound in which it
holds, and a change that takes away what it measures. A test then requires that
the claim is gone, or that the figure has moved as far as it has to. A code or a
figure without such a row does not compile. What is only given back, such as a
name, a tempo or the level of a part, is measured of nothing and has no row.
`at`, `close`, `profile` and `unseen` have none either.

That shows that a claim can go, and not that a test would notice if its detector
broke ([why that is another question](solutions/best-practices/mutation-check-a-measuring-harness.md)).
So the detectors were changed on a copy, one line at a time, in 112 places that
were chosen before looking at which test would notice: a limit moved, a condition
turned round or left out, another band, another section, a sum without its last
row. The tests that were there noticed 81 of them. Of the other 31 most were
limits of the remarks and the problems, and how the change is worked out that a
problem names. With the table of claims and `report-answers.test.ts` all 112 were
noticed. Then somebody else chose 38 more, of which 25 were noticed. Eleven of the
other 13 have tests now. One of the two that are left changes nothing that is
said. Under the other a group is named, and not the part in it, where both are
turned down by as much.

All of this ran on Linux with Node 22, with sounds that come with the package or
are made by the tests. On four cores that others used as well the whole survey
took an hour, and the part of it in the suite a little over a minute. What a
person hears of these faults is another question, and nothing here answers it.

## What ran, and what nobody has heard
