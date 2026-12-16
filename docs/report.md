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

`of` takes files, sounds of the library, what was made here, and a folder for
the sound files that lie in it. `"add": true` adds to a profile. `"forget": true`
takes out what `of` names, and without `of` it deletes the profile and ends what
is still being measured for it. A call with nothing in it lists them all, with
what the recordings reached and how much room there is past that. `make_music`
and `measure_audio` take the name as `profile`. The report then says where the
piece lies, in its first line and in one of its own:

```
Harbour at six: 1 problem, and outside "quiet piano records" in air, sub and highs. 11.8 s, 4 bars, 84 BPM, D minor

beside those 3 recordings: outside in air +6.9, sub +4.4 and highs +3.6 dB from the nearest; at -12 LUFS its last limiter holds 12 dB and makes it 5.8 dB denser: leave 3.8 dB of that to the limiter, and 2 dB to tape or drive; duller sounds, a filter that closes, or an EQ that lowers "presence" and "air" take back its highs
balance, in dB beside their middle: sub +5.0, bass -0.2, low mids +0.1, mids -0.3, upper mids +6.4, highs +13.4, air +14.1
```

Each distance is told from the lowest or the highest of the recordings, and
never from the edge of [the room](#how-far-they-span) past them. What lies in
that room is near enough, and is told as that, with how far it is. What cannot
be compared is named after it: what the piece has and none of the recordings
has, and what nobody knows of it, as the loudness of a sound of a quarter of a
second. For a piece the line ends with what brings it nearer: [how it gets as
dense](#as-loud-and-as-dense), and what changes its loudness, its sides or its
highs. A file is what it is, and is told nothing of that. The line under it has
each of the seven bands beside the middle one of the recordings.

A report is to get no more than 250 characters longer than it is beside an even
mix. Where there is no room for all of it, what is near enough goes first where
something else lies outside, and then the words get fewer. What lies least far
outside is counted then and not named. Of what else is worth a look one thing is
told in full, and then no more than the codes. The last of what to do goes at the
very end.

Three things that are said beside an even mix are said beside the recordings
alone: `lopsided` is a band over what they span, `dark` is highs under it, and
`narrow` is sides under it. In the text they are part of the line above, and are
not told again among what is worth a look. Some other advice would lead away from
the recordings, so it is changed or left out. A piece that has to stay as loud is
not told to come down because its peaks are held hard, but what leaves its last
limiter less to do. One that did not come to the loudness it was asked for, and
would be louder or denser than they are with it, is told to ask for what it came
to, and not to soften what strikes. One that is wider than all of them is not
told that nothing stands in a room.

Nothing is rendered or measured again for this, so what was made last week can
be read beside recordings that are named today. One of the recordings itself is
read beside the others, which the line says. It is known by what it measures.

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
recordings. On both sides of that there is some room, in which it is near
enough, and what is further lies outside. A few recordings are not all that
there are of their kind, so the room is there, and it narrows with each more:
with `n` of them it is the one below times `2 / (n + 1)`. That is all of it
beside one, half of it beside three and a third beside five.

| Figure                                                | Room beside one |
| ----------------------------------------------------- | --------------: |
| Loudness                                              |            3 dB |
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

### What a piece goes by

A piece goes by the profile that `make_music` was last given for it. That is
kept in the folder `beside` next to the profiles. The piece is read beside those
recordings from then on, and so is each version after it, whether it is changed
from that piece, written anew under its title, or put right from a draft.
`profile` names another one, and `"none"` goes back to an even mix.
`describe_sounds` says which one a piece goes by. Where it cannot be kept, as on
a full disk, the answer says so.

`measure_audio` reads a piece beside what it goes by, all of it or a stretch.
With `profile` it reads it beside that once and keeps nothing, and the answer
says what the piece goes by and how to change it. A file and a sound effect go
by nothing, and can be read beside recordings in the same way.

A profile is meant by its name whatever its capitals, accents and signs are.
With a name that no profile has nothing is made, and the piece is kept as a
draft, so that only the name has to be sent again. Where a profile was deleted
since, a piece that goes by it is read beside an even mix, and its report says
so, until there is one of that name again.

### As loud, and as dense

The less the peaks of a sound lie over its loudness, the denser it is. A piece
that is asked to be loud gets there through a last limiter, which holds its
peaks down and makes it denser by that, and more than 6 dB of it is told as
`limited`. `too_peaky` says that those 6 dB would not make the piece as dense as
the recordings are. It takes how far the peaks of the piece lie over its
loudness before the limiter, and how far they may: as far as they do in the
finished piece where that is near enough to the recordings, and else as far as
in the least dense of them. In the lines above the piece came out as dense as
they are, and there are 5.8 dB between the two. The limiter can take 3.8 of
them, and 2 are left for the piece itself. A piece that is denser than each of
the recordings is told nothing of this.

The limiter takes less than it holds, because loudness goes along with the
peaks. Held down by 6 dB, eleven pieces came out 2.4 to 5.0 dB denser. How much
it is for a piece is worked out from what the limiter did to that very piece.
Where it held the peaks down by 6 to 12 dB, that was within 1 dB of what was
measured. Where it held them by less, it was up to 2.4 dB too much, so a little
that is missing can go unsaid there.

Tape and drive bring the peaks nearer to the loudness. The compressor does so
too, and mostly by less. On the mix of ten pieces of the tests it was 1.0 to
3.5 dB, and 0 to 4.2 dB with its preset "Limit", where tape with "Hot glue" did
it by 2.8 to 7.9 dB. On what strikes in them it was 1.3 dB at most, and with
"Glue" no more than 0.4 dB in either place. Here is how far the peaks lie over
the loudness in three of the ten, before the limiter:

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
