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
adds to a profile, `"forget": true` deletes one and ends what is still being
measured for it, and a call with nothing in it lists them all with what they
span. `make_music` and `measure_audio` take the name as `profile`. The report
then says where the piece lies:

```
beside "quiet piano records", 3 recordings: outside in air +3.9, sub +1.4 and highs +0.6 dB; at -12 LUFS its last limiter holds 12 dB and makes it 5.8 dB denser, as dense as they are: leave 3.8 dB of that to the limiter, and 2 dB to tape or drive on parts, groups or the mix
balance, in dB beside their middle: sub +5.0, bass -0.2, low mids +0.1, mids -0.3, upper mids +6.4, highs +13.4, air +14.1
```

The first line names what lies outside of all that they span, and how far. What
cannot be compared is named after that: what the piece has and none of the
recordings has, and what nobody knows of it, as the loudness of a sound of a
quarter of a second. For a piece the line ends with what brings it among them:
[how it gets as dense](#as-loud-and-as-dense), and what gives it loudness, sides
or highs. A file is what it is, and is told nothing of that. Where the report
would get more than 250 characters longer than it is beside an even mix, the
line says less: the last of what to do goes first, and then what lies least far
outside is counted and not named.

The second line has each of the seven bands beside the middle one of the
recordings. Nothing is rendered or measured again for this, so what was made
last week can be read beside recordings that are named today.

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
Where this cannot be kept, as on a full disk, the answer says so.

A name that no profile has is refused before anything is made. Where a profile
was deleted since, the report says so once, and is told beside an even mix. A
stretch of a piece, a file and a sound effect can be measured beside recordings
too, and nothing is kept of that.

### As loud, and as dense

The less the peaks of a sound lie over its loudness, the denser it is. A piece
that is asked to be loud gets there through a last limiter, which holds its
peaks down and makes it denser by that, and more than 6 dB of it is told as
`limited`. `too_peaky` says that those 6 dB would not make the piece as dense as
the recordings are. It takes how far the peaks of the piece lie over its
loudness before the limiter, and how far they may: as far as they do in the
finished piece where that lies inside of what the recordings span, and else as
far as the edge of it. In the lines above the piece came out as dense as they
are, and there are 5.8 dB between the two. The limiter can take 3.8 of them, and
2 are left for the piece itself. A piece that is denser than each of the
recordings is told nothing of this.

The limiter takes less than it holds, because loudness goes along with the
peaks. Held down by 6 dB, eleven pieces came out 2.4 to 5.0 dB denser. How much
it is for a piece is worked out from what the limiter did to that very piece.
Where it held the peaks down by 6 to 12 dB, that was within 1 dB of what was
measured. Where it held them by less, it was up to 2.4 dB too much, so a little
that is missing can go unsaid there.

Tape and drive bring the peaks nearer to the loudness. The compressor does so
too, and mostly by less: by 3 to 4 dB on the mix, where tape does it by 6 to 8,
by 1.3 dB at most on what strikes, and hardly at all with its preset "Glue".
Here is how far they lie over it in three pieces of the tests, before the
limiter:

| Added to it                                  |  `four` | `harbour` | `bedroom` |
| -------------------------------------------- | ------: | --------: | --------: |
| Nothing                                      | 19.8 dB |   19.2 dB |   19.7 dB |
| `tape`, "Hot glue", on what strikes          |    16.3 |      18.2 |      18.4 |
| `analog-drive`, "Warm glue", on what strikes |    18.0 |      16.7 |      18.3 |
| `compressor`, on what strikes                |    19.7 |      17.9 |      19.3 |
| `compressor`, "Limit", on what strikes       |    19.3 |      18.2 |      19.2 |
| `compressor`, "Glue", on what strikes        |    20.0 |      19.1 |      19.7 |
| `tape`, "Hot glue", on the mix               |    12.1 |      13.6 |      11.8 |
| `compressor`, on the mix                     |    16.7 |      16.0 |      16.2 |
| `compressor`, "Limit", on the mix            |    15.8 |      15.2 |      15.5 |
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
