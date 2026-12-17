# The report, and how far it can be believed

`make_music`, `make_sound` and `measure_audio` answer with a report: what is
wrong with a piece and what answers that, how loud it and each of its parts
are, and what its notes show. Whoever made the piece cannot hear it, and works
from this. The report is measured and nobody listened, so this page says what
it rests on: when in a piece it speaks of, what it compares with, how a person
is asked, what their answers are kept for, and how often it stays silent.

## When it is heard

A problem or a remark that is heard somewhere has `at` in the report: its
times, the worst first and three at the most. No two of them begin in one bar, or
within two seconds where a sound has no bars.

```json
{
  "code": "hidden_part",
  "said": "\"pad\" is covered in 2 bars of B: 4% of its loudness is left …",
  "at": [{ "seconds": 20, "lasts": 4, "section": "B", "bar": 11 }]
}
```

`seconds` is where that begins in the file and `lasts` how long it goes on, both
to a tenth of a second. `bar` is counted from 1 over the whole piece, as the
table of sections counts, and what is struck on a beat has its `beat` too. A
sound that is no piece has seconds alone. Where a remark names some parts and not
all of them are meant at one of its times, that time has those that are, as
`parts`. The words of a report say the worst time of each problem that they tell
in full, `at 0:20 (bar 11)`, or `worst at` where there are more, and no time of a
remark.

A time is found by what found the problem, from the figures it had already. In a
piece that is done bar by bar. Bars that follow on each other are told as one
stretch, from where the first of them begins, and it counts for as much as the
worst of them. For `crowded_low_end` and `lopsided` bars shorter than two seconds
are taken together until they last that long.

| What is said                       | When that is                                                                           |
| ---------------------------------- | -------------------------------------------------------------------------------------- |
| `silent_part`                      | The bars in which the part plays and is not heard. Worst where it is made strongest    |
| `hidden_part`                      | The bars in which too little of the part is left beside the rest                       |
| `far_part`                         | The bars in which its moves, or stepping back for another part, take too much of it    |
| `crowded_low_end`                  | The bars in which both parts are strong down there                                     |
| `empty_section`                    | The longest silence of the section, each time it is played                             |
| `loudness_missed`, `limited`       | The peaks that are held down hard, each on its beat                                    |
| `clipped`, `over_full_scale`       | The tenth of a second in which it is flat, or goes over full scale                     |
| `cut_ending`                       | The last two seconds. In words it is the second at which the sound ends                |
| `wrong_notes`, `rubbing_notes`     | Each of those notes, wherever it is played. The longest first                          |
| `low_thirds`                       | The bars that have them                                                                |
| `lopsided`                         | The bars in which the band that is furthest over an even mix is over it                |
| `same_again`                       | Each time the section is played from the third on. The last time first                 |
| `one_bar`                          | From the twelfth bar on in which the part plays its one bar. The longest stretch first |
| `silence_before`, `silence_inside` | That silence                                                                           |

`silent`, `dark`, `dry`, `clean`, `narrow`, `one_loudness` and `all_play` are
true of all of a piece, so they have no time.

`hidden_part` is said where too little of a part is left over a whole section,
and also where that is so for two bars in a row that last two seconds together.
So a part behind a filter that opens slowly is told of for the bars in which the
filter is closed, and one whose level swells, or was put down for some bars, for
the bars in which it is lost. Two things are passed over:

- **A part that comes in or dies away.** Its level goes one way over 15 dB or more,
  and at the highest level of that way it would be heard. What it jumps is no part
  of the way, and where it goes back by 15 dB or more between two bars the way is
  over. Where it stays down for two bars beside those it is told of for these,
  unless it is less than a tenth as loud there as where it is loudest: then it waits
  to come in, or is gone.
- **A part that was taken out.** Its level lies 60 dB under its highest.

The change that a report names for a part that is covered is for those bars, and
leaves the others as they were written, with one exception. A move turns a part up
by 12 dB at the most: where all of a section is meant and that is not enough, the
rest is put on the part itself, and is heard in its other sections as well. The
level is held in those bars to one that uncovers the part, and for as much longer as
it takes to come to that by itself. Where the part comes in or dies away among them
it goes on doing that, and only its highest level there is brought up. Where that
leaves too little of it, or it stays about as far down beside those bars and has to be
heard in these as well, it has one level all along.

What the change leaves of the part was worked out from what was measured: half as
much again as has to be left, or for some bars of a section a fifth more where no
level leaves that, and never less than a tenth more in two bars in a row. In bars in
which the part comes in or dies away it is its highest level there that leaves so
much, and over all of a section it is the part as it comes and goes. Where no level
does that the report says so, and what to do instead.

What came near to being a problem is in `close`, with its times: a part that is
covered for one bar alone, or while it comes in or dies away, and a figure within a
tenth of its limit. The words of a report have nothing of it. Of the 494 bars in
which a part sounds in the ten pieces with nothing wrong, three lie under the limit
of `hidden_part`, all of one part, and never two in a row.

A report that was kept before there were times has neither `at` nor `close`, and
is read as it always was.

## The seconds in doubt

`make_reel` cuts the seconds that a report is in doubt about out of the finished
file, as one short file for a person to hear:

```json
{ "of": "harbour-at-six@2" }
```

`of` takes what `measure_audio` takes: something that was made, a sound of the
library, a file by its place. What was made here is known by the place of its file
as well as by its name. What comes out is about 25 seconds long, or as long as
`seconds` says, from 8 to 60, and shorter where there is less to ask about.

As many ticks come before each place as its number. They have no pitch, so that
none of them is a wrong note, and lie 12 dB under the loudest moment of what is
heard. A place is what the finished file has there, to the sample, but for the
20 ms in which it is let in and out. Of a file with more than two channels it has
the first two. What a 32-bit float file has over full scale is cut off, and the
answer says in which places.

A place lasts three to five seconds, and is about one thing: a yes to two at once
says nothing of either. What it asks about begins 0.3 to 1.6 seconds into it,
because what is wrong somewhere is heard against what came before that. What comes at
the very start of a sound has less before it. What comes in its last seconds has
more, up to three seconds, and in a blind file up to five: there a place begins
sooner, so that it still lasts three seconds, or as long as the others of a blind
file. Where a bar line lies so long before it the place begins just before that line,
and else just before the beat that leaves the nearest to a second. Where a sound has
no beats the place begins a second before. A section that comes again is asked about
from its own first bar on, and a sudden end in about the last three seconds of the
sound. The answer has the time and the bar of what was found, and the document has
the seconds that were cut out for it as well, as `cut`.

The worst time of each problem comes first, then that of each remark, then what
only came near, and then their second times. The places are as long as leaves room
for the most of these things, so a longer file never asks about fewer.

The answer names what is not asked about, with its part or its section where it has
one: what is heard in the place of another, what is too near to another for a place
of its own, and what there was no room for. It has the call that asks about those,
but for one that is of the same part in the same section as what was asked about.
`{"of": "harbour-at-six@2", "only": ["hidden_part pad"]}` asks about some of a
report alone: `only` takes codes, and a code with a part after it, with a section,
or with both.

Nothing is made of a sound that is over in ten seconds, or of one with nothing to
ask about: the answer says to let the person hear it whole. What they say is kept of
what was made here, and of no file and no sound of the library. A report from before
there were times is measured again for it, and the one that is kept stays as it
was. A piece is made once more for that. Where it does not come out as it was, or
cannot be made any more, the file is measured as it lies there: that says nothing of
the parts, and the answer tells why.

### What is asked

The answer has a question for each number, which a person answers with yes, no or
cannot tell. "Yes" agrees with the report in each of them, and none has a word that
only a report uses. Where something only came near, the answer and the document
(`near`) say so: a yes there means that the report missed it.

| What is said                                  | What is asked                                                                                                                                                                                                                       |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `silent_part`                                 | Do you find the pad too soft to hear here?                                                                                                                                                                                          |
| `hidden_part`                                 | Do you find the pad hard to hear here?                                                                                                                                                                                              |
| `far_part`                                    | Do you find the pad too far away here?                                                                                                                                                                                              |
| `crowded_low_end`                             | Is it muddy down low here, where the pad and the bass play?                                                                                                                                                                         |
| `empty_section`, `silence_inside`             | From here on it is silent for 6 seconds. Is that too long?                                                                                                                                                                          |
| `loudness_missed`                             | Do the loudest moments stick out too far here?                                                                                                                                                                                      |
| `limited`                                     | Do the hits sound pressed flat here?                                                                                                                                                                                                |
| `clipped`, `over_full_scale`                  | Does it crackle or sound torn here?                                                                                                                                                                                                 |
| `cut_ending`                                  | It ends here. Does it stop too suddenly?                                                                                                                                                                                            |
| `wrong_notes`                                 | Does a note of the lead sound wrong here?                                                                                                                                                                                           |
| `rubbing_notes`                               | Does a note of the lead clash with the others here?                                                                                                                                                                                 |
| `low_thirds`                                  | Do the low notes of the pad sound muddy here?                                                                                                                                                                                       |
| `lopsided`, by the band that is furthest over | Does it rumble too much here? Is there too much bass here? Does it sound boomy here? Does it sound boxed in here, as if through a telephone? Is it hard on the ear here? Does it sound too sharp here? Is there too much hiss here? |
| `same_again`                                  | By the time the piece gets here, have you heard what plays here too often?                                                                                                                                                          |
| `one_bar`                                     | By the time the piece gets here, do you miss a change in the hats?                                                                                                                                                                  |
| `silence_before`                              | It begins with 2 seconds of silence. Is that too long?                                                                                                                                                                              |

What is true of all of a sound is heard as much in one place as in the next. The
answer names it, and has a question about the whole of the sound. A yes to that goes
to `wrong` and a no to `fine`, with the name of that sound and not of the file that
was cut out of it. Where there is nothing else to ask about no file is made, and the
answer has those questions alone. Of a sound or a file of which no answer is kept it
has none.

| What is said   | What is asked about the whole                                            |
| -------------- | ------------------------------------------------------------------------ |
| `silent`       | Is there nothing to hear in it, from beginning to end?                   |
| `dark`         | Does all of it sound dark to you, as if from behind a curtain?           |
| `dry`          | Does all of it sound dry to you, as if there were no room around it?     |
| `clean`        | Does all of it sound too clean to you, with nothing rough or warm in it? |
| `narrow`       | Does all of it sound narrow to you, as if it came from one spot?         |
| `one_loudness` | Does it stay equally loud to you, from beginning to end?                 |
| `all_play`     | Do you miss a stretch of it in which something stays out for a while?    |

### One place that was spoilt on purpose

Somebody who is asked whether a part is hard to hear listens for that, and may
find it whether it is there or not. So every fourth file is a blind one without
being asked for. `blind` asks for one, or says that it is to be none.
One place in it was spoilt on purpose, one is where nothing was found, and the
report speaks of the others. All are asked the same: "Does anything sound wrong
to you here?" The person has to be told that before they listen, and the answer
says so. They can answer one place at a time. Of two that are asked for at the same
moment each can be the fourth.

What each place is, nobody is told before every place has an answer. The tool
answers a model, and one that knew would lead the person. So the answer and the document
of a blind file have numbers and that one question, and no time, section, bar or
code: beside the report a time would say as much as a name. All places are as
long as each other, and their order is drawn. Neither `measure_audio` nor
`make_reel` takes such a file, by its name or by its place, because a report of
it would say at which second something is wrong, and `describe_sounds` tells what
it asks and nothing of what was measured.

What each was is kept with the records, where `keep_verdict` finds it by the
name and the document of the file. Another file can have that name, in another
folder or once the first was thrown away, so the document has a `digest` of its
own, which says nothing of what was spoilt. What was spoilt is written down before
there is a file, and where that cannot be done no blind one is made. A file that is
not blind is handed over all the same, and the answer says that it is not counted.
All this guards against a slip and not against intent, because the record lies on
the disk for whoever goes looking.

- **How a place is spoilt.** One of the faults that are done to a place
  ([below](#how-often-it-stays-silent)) is planted in the document and the piece
  is rendered again. The two renders are brought to one level and one is taken
  from the other, and the place is one of those where most is left of that, as
  the ear weighs it. Another fault is tried where what is left lies 25 dB under
  what is heard there, or where nothing but the spoilt part is heard. That a part
  comes late is heard where one of its notes begins beside one of another part, so
  the place has both.
- **Where it may lie.** Outside every bar of which anything is said, and not only
  outside the three times a report keeps, and outside what came near. So does the
  place in which nothing was found. Both keep clear of the places that a file that
  is not blind would ask about, so that those are in it too. Where there is room for
  one of the two alone, or something is said of nearly every bar, there is no place
  in which nothing was found. The answer says so and why, and where nothing is free
  the one that is spoilt lies anywhere.
- **What is left to chance.** The fault, its strength, the places and their order
  are drawn anew each time. What was done in the last blind file of the piece is not
  done in the same place again, unless nothing else can be.
- **Where there is none.** Of a sound or a file, which has no document to plant
  anything in, where no records are kept, where two places have no room, where
  nothing that is planted would be heard, and where the piece does not come out as
  it was, because a recording that it plays is another one now. The answer says
  which it is where one was asked for, and makes one that is not blind where it was
  only its turn.

### What was tried

Everything on this page above was measured and tried in tests and with the
program as a client starts it (`live-mix mcp`), on a machine with four cores.
Nobody listened. A piece of three minutes with four parts was made in 15 to 36
seconds there, the longer the more the machine had to do beside it. A file of its
seconds in doubt took half a second to three and a half, and a blind one 14 to 28,
because the piece is rendered twice for it. Of each of the ten pieces with
nothing wrong three blind files were made, and each had its spoilt place and its
clean one. In 40 pieces that were drawn by chance, in which a part that is sent to
no space is covered while its level moves, the change that the report names answered
it at once. In 160 more, in most of which a part comes in or dies away, one was covered
67 times, and each time the change answered it.

Not known is whether three to five seconds are enough to judge a place by, whether
the ticks are counted without trouble, whether a question means to a person what
the report means, and whether a person hears what was spoilt at each strength.

## Beside recordings

## Sounds side by side

## What a person said

## How often it stays silent

<!-- survey:start -->
<!-- survey:end -->

## What ran, and what nobody has heard
