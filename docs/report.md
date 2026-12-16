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

| What is sent                                     | Where the report said it | Where it did not                       |
| ------------------------------------------------ | ------------------------ | -------------------------------------- |
| A code in `wrong`, or a place of a reel in `yes` | heard: it was right      | it missed that                         |
| A code in `fine`, or a place of a reel in `no`   | not heard                | no answer, though it takes back a miss |
| Other words in `wrong`                           | nobody can tell          | a complaint                            |

What they liked is kept and is no answer to the report, and neither is what they
said nothing of.

A code is read as a report writes it, `hidden_part`, or as words, "hidden part".
As words it has to stand alone or have a sign behind it: "dry" is a code, and
"dry vocals" is not. An entry has one code. One with several is turned down, and
of one that goes on with something else, "dry, and the claps come late" or
"dry: it hurts and the claps come late", the code alone is counted and the answer
says so. Where a part or a section is called like a code, "clean: too loud" is
about that part. The codes of the remarks stand over them in a report, so that an
answer can name them. Words without a code are answered with all the codes that a
report on such a thing can have. Sent again with one of those in front, they
stand under that code alone.

The names behind a code say whom and where it is of. This is an answer for each of
the two parts, in that section and in no other:
`hidden_part: bass and claps in the bridge`. Where more is said of the second one,
"the bass and the claps come late", that can be something else. So the bass alone
is counted, and the answer says so. Where the report says it of the second one and
not of the first, as in "the claps are fine but the bass is gone", nothing is kept
and the answer asks for the one they mean. "The claps, not the bass" is one for the
claps. "The bass in verse 1 and 2" is one for each of those two. A section that is
called "A" or "2" is meant by "A has no bass" and by "the bass in 2", and not by
"A lot of it" or by "2 dB". A code alone is one for every part and every section
that the report said it of. Where a report says that a part is covered
`with "flute" along`, it says it of the flute too. A person can hear something in
the verse and not in the chorus: both are kept, and the report was right, since one
place is enough. If it spoke of the chorus alone, it missed the verse.

A sound can have several variations, and its report is on the first, with what
is wrong with the others. What is said of `footstep@1-3` is held against a report
on the third, which is measured for that, and leaves what was said of the
second.

### What takes a word back

What they say later takes the place of what they said before on the same thing,
and of no more than that. So a bass that is fine in the chorus is still gone in
the verse. In `fine`, the very words of an entry take it off, with its code or
without. That is all of its words: "the chorus" is none on
`hidden_part: the bass in the chorus`. A code alone takes off everything that was
said under it before, what the report had missed as well. The answer says what
was taken back. Where an entry in `fine` takes nothing back and is no answer to
the report either, it says what still stands. A complaint that nothing looks for
is also taken back by its very words in `liked`. What is said again after that
counts again.

### Where it is kept

What is said in one call is a file of its own, in the folder `verdicts` beside
the library's index: in `~/.live-mix`, or in the folder that `LIVE_MIX_HOME`
names. Nothing that is said later changes it. It is not kept beside what was made,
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

### What is told of it afterwards

A report on something that was spoken of ends with that, whichever tool tells it:
when they heard it, their words, what was wrong, what they liked and what was
fine. That has 320 characters at most, so what is long is cut there. Of a list
that has no room it names the first few and counts the others, and what was wrong
goes before the rest. It does not say then that nobody has heard it, and asks
nobody to listen. Where they answered no more than a reel of it, it says that they
heard places of it. A new version is heard by nobody yet, whatever was said of the
one before.

With `of` and nothing else the tool tells everything that was said of that one,
the newest first: each time by itself, with its date and their words whole, and
then what there still is to send.

### What comes of it

Called with nothing in it, the tool tells what has come of all that was said so
far. Here it is after twelve verdicts, which are made up:

```
They spoke of 6 works.
What the reports said was right 4 of 10 times. Each code counts once for each version:
- narrow: heard 1 time, not heard 4 times, no answer 1 time. It is told after the other remarks now
- hidden_part: heard 1 time, not heard 1 time
- dark: heard 1 time, not heard 1 time
- dry: heard 1 time, no answer 2 times
They heard what the report did not say: crowded_low_end in 1 version.
What nothing looks for, in their words, the newest first:
- arcade@1: "sharp at the top"
- bedroom@1: "hit_pitch: the kick"
- waltz@1: "the ending comes from nowhere"
- station@1: "timing: the clap drags"
- harbour-at-six@1: "timing: late claps"
One is taken off by its very words in "fine", with the name in front of it in "of". That name in "of" and nothing else tells them whole. One on what was thrown away stays.
Of what a report does not look at they spoke of timing in 2 versions and hit_pitch in 1: a look at timing would have caught most.
What they liked, the newest first:
- mill@1: "the wheel"
No answer yet to one_bar in 1 version and all_play in 1, which no place shows by itself. Ask it of the whole piece, with that in "of": a yes goes to "wrong", and a no to "fine".
```

One version counts once for each code, however often they speak of it. Four
versions of one piece count four times, and the first line says then that they
are versions of one work. Where a report said something of two parts and they
heard it of one, it was right.

What they liked is a sound of a trial with what it was heard as, or anything else
in their words. There are a dozen of them at most, and fewer where there is much
else to tell, since all of it is to stay about a page. For the same reason eight
codes at most have a line of their own, those with the most answers, and any other
line names nine at most and counts the rest.

The score moves one thing in a report. A remark that has an answer in four
versions or more, and was heard in a quarter of them at most, is told after the
other remarks and with its count: `(heard 1 time in 5)`. Both figures are choices
that nothing was measured for. A problem keeps its place whatever they hear, and
no limit of a report moves: the answers of one person are too few for that.

### Answers by number

The places of a reel are answered in `yes` and `no`, and in `unsure` where they
cannot tell. Each answer is on what the report says there, of the part that the
question names. At a place that the report only came near to, a yes says that it
missed something. Where two reels ask about the same moment, the later answer
counts. `unsure` counts for nothing and against nothing, and takes back what was
answered to that place before. A place without an answer is named, so that nobody
takes it for a no.

A place of a blind reel can be spoilt, so an answer to it is no word on the
piece. These are counted by themselves: how often they said yes to what was
spoilt, to what the report speaks of, and to what was clean. What each place was
is told once every one of them has an answer in one of the three lists, in as
many calls as that takes, because each one that is known gives the others away.
Until then an answer says which places are open and nothing else, no count has
any of it, and a place can be answered anew. Then it is told when each place is
in the piece, what was done to it and how strong, and whether they heard it. What
is said after that is kept and not counted. Other words that come with the
answers are held against the places at the end as well. Nothing is asked about
them, since a question would tell what the report says. They count for the piece
in one case: where they name a code that the report has at one of the places, and
that place was answered in the same way.

A reel names the piece that it was cut from. A yes and a no are on what the
report said then. So they count also where the piece goes by other recordings by
now and its report does not say that any more, and where it was thrown away. The
names of its parts went with it then: words on two of them are told apart by the
words alone, and of a number and words under the same code the later one counts.
Another piece can have its name by now. Where a reel asks about something that is
wrong, and the report on that one says nothing of what the reel asks about, they
are kept and do not count. By a reel that asks about remarks alone the two cannot
be told apart.

In a trial, `liked` and `wrong` take the numbers of its sounds. What they chose
is kept by the sound and its preset, with what it was heard as. A sound they did
not like is still offered, and `reject` is for what they never want again.

### What was not looked at

A report that says nothing of a thing reads as if that were in order. `unseen`
in the report names what nothing looked at, as far as this piece has it:

| Code             | What was not looked at                                                             |
| ---------------- | ---------------------------------------------------------------------------------- |
| `recorded_notes` | The notes in a loop, in a slice of a recording, or in one whose note nobody knows  |
| `timing`         | Whether what is struck comes in time, and the hits of a loop                       |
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
reels and a trial that were written by hand. No person has answered yet, and
nobody has listened to anything.

Reading and counting a thousand verdicts took 0.1 to 0.3 seconds from a disk and
about 0.1 seconds from memory, on a computer with four cores that had other work
as well. Where all of them are on one version it depends on what is in them, since
each thing that was said there is held against all the others. From a disk that
took up to 0.2 seconds with one or two things in each, 0.4 with three codes in
each and 1.3 with two complaints beside those. The longest was 3.6 seconds, with
ten things in each. Every answer that has a report in it does that once.

## How often it stays silent

<!-- survey:start -->
<!-- survey:end -->

## What ran, and what nobody has heard
