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
beside "quiet piano records", 3 recordings: outside in loudness +0.3 dB; at -10 LUFS its peaks are 6.5 dB too high to be as dense as the densest: 6 for the last limiter, 0.5 for tape or drive on parts, groups or the mix
balance, in dB beside their middle: sub -1.7, bass +0.4, low mids +0.3, mids +0.6, upper mids +2.2, highs +1.9, air +2.7
```

The first line names what lies outside of all that they span, and how far. The
second has each of the seven bands beside the middle one of the recordings.
Nothing is rendered or measured again for this, so what was made last week can
be read beside recordings that are named today.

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
whether those 6 dB would make the piece as dense as the recordings. It takes how
far its peaks lie over its loudness before the limiter, less the same of the
densest recording. Where that is more than 6 dB it is told, with what is left
over for the piece itself.

Tape and drive take that off, and this compressor does not. Here is how far the
peaks of three pieces of the tests lie over their loudness, before the limiter:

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

<!-- survey:start -->
<!-- survey:end -->

## What ran, and what nobody has heard
