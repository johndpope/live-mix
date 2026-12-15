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

What a person says of something that was made is kept beside what the report
said of that very version. `keep_verdict` takes all of it in one call:

```json
{
  "of": "harbour-at-six@1",
  "said": "nice, but the claps come late, and where did the bass go",
  "liked": ["the groove"],
  "wrong": ["timing: late claps", "hidden_part: bass"],
  "fine": ["narrow"]
}
```

`said` has their own words, whole and in their language, and the lists have
what can be counted of them. `of` is the version they heard. A name without its
number will do where there is only one version. Where there are more, or the one
that is named is not there, the answer names those that are, and nothing is
kept: words beside another version than the one they were said of are worse than
none. The same goes for the rest of a call. It is read whole, and where a part
of it is wrong nothing of it is kept and all that is wrong is told at once.

What each thing in the lists comes to depends on what the report said:

| What is sent                                     | Where the report said it | Where it did not |
| ------------------------------------------------ | ------------------------ | ---------------- |
| A code in `wrong`, or a place of a reel in `yes` | heard: it was right      | it missed that   |
| A code in `fine`, or a place of a reel in `no`   | not heard                | no answer        |
| Other words in `wrong`                           | nobody can tell          | a complaint      |

What they liked is kept and is no answer to the report, and neither is what they
said nothing of.

A code is read as a report writes it, `hidden_part`, or as words, "hidden part".
As words it has to stand alone or have a sign behind it: "dry" is a code, and
"dry vocals" is not. With the name of a part behind it, it is an answer for that
part, and with that of a section for what the report says there. Alone it is one
for every part that the report said it of. The codes of the remarks stand over
them in a report, so that an answer can name them. Words without a code are
answered with all the codes there are. Sent again with one of those in front,
they stand under that code alone.

### Where it is kept

What is said in one call is a file of its own, in the folder `verdicts` beside
the library's index: in `~/.live-mix`, or in the folder that `LIVE_MIX_HOME`
names. Nothing that comes later changes it. It is not kept beside what was made,
since that folder can be one that others read, and live-mix sends none of it
anywhere. What turns a call down leaves out what a person said, and so does an
error. It tells back only what is to be put right, such as a name that nothing
has, or a code that is written wrong.

The file has their words, what was counted of them, and a copy of what the
report said: each problem and remark with its times, what was measured and what
was wanted, the figures of the whole, the profile it was read beside and the
version of live-mix that made it. So it still counts when the piece was thrown
away, and a limit can be looked at again with the figures that were held against
it. What a report said is what was told of the piece, which can be something else
beside recordings than beside an even mix. A host without a disk keeps them in
memory, for as long as it runs. One that keeps no records says that nothing was
kept.

### What comes of it

Called with nothing in it, the tool tells what has come of all that was said so
far. Here it is after twelve verdicts, which are made up:

```
They spoke of 6 works.
How often they heard what a report said, once for each work:
- narrow: heard 1 time, not heard 4 times, no answer 1 time. It is told after the other remarks now
- hidden_part: heard 1 time, not heard 1 time
- dark: heard 1 time, not heard 1 time
- dry: heard 1 time, no answer 2 times
They heard what the report did not say: crowded_low_end in 1 work.
What nothing looks for, in their words, the newest first:
- arcade@1: "sharp at the top"
- bedroom@1: "hit_pitch: the kick"
- waltz@1: "the ending comes from nowhere"
- station@1: "timing: the clap drags"
- harbour-at-six@1: "timing: late claps"
Of what a report does not look at they spoke of timing in 2 works and hit_pitch in 1 work: a look at timing would have caught most.
No answer yet to one_bar in 1 work and all_play in 1 work. Ask about that when they listen next: make_reel cuts out the seconds of what is heard in one place.
```

One work counts once for each code, however often they speak of it, and the
later word counts. Where a report said something of two parts and they heard it
of one, it was right.

The score moves one thing in a report. A remark that has an answer in four works
or more, and was heard in a quarter of them at most, is told after the other
remarks and with its count: `(heard 1 time in 5)`. Both figures are choices that
nothing was measured for. A problem keeps its place whatever they hear, and no
limit of a report moves: the answers of one person are too few for that.

### Answers by number

The places of a reel are answered in `yes` and `no`. Each answer is on what the
report says there, of the part that the question names. Where two reels ask
about the same moment, the later answer counts.

A place of a blind reel can be spoilt, so an answer to it is no word on the
piece. These are counted by themselves: how often they said yes to what was
spoilt, to what the report speaks of, and to what was clean. The first call with
numbers in it is answered with what each place was, when that is in the piece,
what was done to it and how strong, and whether they heard it. All places are
told at once, because each one that is known gives the others away. So a place
that was left out cannot count any more, and what is said later is kept and not
counted. Other words that come with the answers count for the piece in one case:
where they name a code that the report says at one of the places, and that place
was answered in the same way.

In a trial, `liked` and `wrong` take the numbers of its sounds. What they chose
is kept by the sound and its preset, with what it was heard as. A sound they did
not like is still offered, and `reject` is for what they never want again.

### What was not looked at

A report that says nothing of a thing reads as if that were in order. `unseen`
in the report names what nothing looked at, as far as this piece has it:

| Code             | What was not looked at                                                             |
| ---------------- | ---------------------------------------------------------------------------------- |
| `recorded_notes` | The notes in a loop, in a slice of a recording, or in one whose note nobody knows  |
| `timing`         | Whether what is struck comes in time                                               |
| `one_speaker`    | What is left of it where both sides come out of one speaker                        |
| `rooms`          | Whether the rooms its recordings were made in go with each other and with the rest |
| `hit_pitch`      | Whether its drums and its hits are in tune with the rest                           |
| `material`       | Whether its recordings are good ones, with no noise, clicks or wrong cuts in them  |

The text of a report has a line for the first of these alone, with the names of
the parts, since a person can be asked whether those notes fit. It leaves out a
part that is not heard, which is a problem of its own. One or another of the
rest is true of nearly every piece, and a line that is always there is not read
any more. A complaint can be given under each of the six, as `timing` is above,
and the score tells which of them would have caught most.

### What it does not know

One person listens, and nobody is asked who spoke. Nobody is asked what they
listened on either: a question at every answer is one too many. A bass that the
speaker of a phone does not play counts against a report that was right. Their
words are kept whole, so where they say what they heard it on, it can be read
there.

The tests keep made-up words on made-up reports and on small pieces that they
make themselves, in memory and on a disk. The tool was also used through
`live-mix mcp`, from an empty folder, on pieces that were made there and on
reels and a trial that were written by hand. Reading and counting a thousand
verdicts took 0.1 to 0.2 seconds from a disk and 0.03 seconds from memory, on a
computer with four cores that had other work as well. Every answer that has a
report in it does that once. No person has answered yet, and nobody has listened
to anything.

## How often it stays silent

<!-- survey:start -->
<!-- survey:end -->

## What ran, and what nobody has heard
