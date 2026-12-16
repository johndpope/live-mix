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

Several sounds would do for a part, and which one is right is for an ear to say.
`try_sounds` plays up to six of them through one and the same passage, one after
another in one file:

```json
{ "sounds": ["felt-piano", "organ: Harmonium", "lib:abcdefghijkl"], "as": "chords" }
```

Before each come as many ticks as its number. The answer has a line for each
number, with what it is and what was measured of it, and it chooses none. What
the person says of them goes to [`keep_verdict`](#what-a-person-said) with the
numbers: those they like in `liked`, and in `reject` those they [never want to
hear again](#left-out-of-every-search).

A sound is named as a part of a piece names it, with its preset after it. What
`find_sounds` calls a sound by can be sent as it stands. All names are looked up
before anything is rendered, and one that leads nowhere is answered with what is
near it. An effect such as a reverb has no sound of its own, and the answer says
how it is heard on a part.

### One passage for all of them

A passage is a small piece of five bars, nine seconds long, and there is one for
each role. `as` names the role, and without it the role of the first sound
counts. The sound is alone for three bars: soft and low, then plain, then quick
and high. In the last two it has two others under it, whose places in the mix
lie 6 LU or more under its own. All of it goes into one small room.

| Heard as                              | What it plays                                                                                                                                                            | What is under it            |
| ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| `chords`                              | Chords of three and four notes: held, in a slow rhythm, and struck short                                                                                                 | `string-bass`, `drum-kit`   |
| `pad`                                 | Chords that are held for a bar                                                                                                                                           | `string-bass`, `drum-kit`   |
| `drone`                               | A low note that lies on, and others that come over it                                                                                                                    | `string-bass`, `drum-kit`   |
| `lead`, `voice`                       | A tune                                                                                                                                                                   | `felt-piano`, `string-bass` |
| `pluck`, `bell`                       | Broken chords, an octave higher for a bell                                                                                                                               | `organ`, `string-bass`      |
| `bass`                                | A line of a bass                                                                                                                                                         | `felt-piano`, `drum-kit`    |
| `drums`                               | A beat of its low drum, its snare and its hats                                                                                                                           | `felt-piano`, `string-bass` |
| `kick`, `snare`, `hats`, `percussion` | A figure of that one drum                                                                                                                                                | `felt-piano`, `string-bass` |
| `effect`, `texture`                   | A recording from its start, alone for as many bars as it takes, up to five, and once more with the others. A longer one goes on under them. An instrument two long notes | `felt-piano`, `string-bass` |

From one sound to the next nothing changes but the part that plays it. Only a
recording that is heard as an effect or a texture is alone for as long as it
needs, and not for three bars. The others are rendered once, and they are the
same to the sample under each sound until the whole of its passage is turned up
or down.

Not every sound has the notes of its passage. A phrase is moved by whole octaves
to where the sound has all of it, or else each of its notes by itself, and a
note that it has in no octave is left out. A recording whose note nobody knows
is struck alike all the way. A kit that has no snare plays the nearest of its
drums. The answer says so of each sound for which that was done. A sound that
has nothing left to play in one of the two halves is refused, with what it can
be heard as.

A loop with a beat is played as it is: at its own tempo and pitch, with nothing
under it, for as many bars, of 1, 2, 4 and so on, as come nearest to eight
seconds. A bar is as long as its file says, where that makes whole bars of the
loop: one of 9/8 is four and a half quarter notes. Else it has as many beats as
make 1, 2, 4 or 8 bars of it: twelve beats are four bars of three, and not three
of four. With `tempo`, with `key` or with both it is fitted to them as a piece
fits it. Then it is alone for the first half and has others under it for the
second: notes under a beat, and a beat under notes. What rings on in its file
after its last beat is not heard. A loop without a beat, such as rain, goes on
through all five bars.

### As loud as each other

A louder sound is taken for a better one, so all of a trial are equally loud.
None of them is held down by the limiter that a finished piece goes through,
since a snare whose peaks are held is not that snare any more. So all are as
loud as the one can be whose peaks stand highest over its loudness, with that
peak at -1 dB. One trial for each passage came out at:

| Heard as     | The sounds                                                                     | How loud   | How long | Made in |
| ------------ | ------------------------------------------------------------------------------ | ---------- | -------- | ------- |
| `chords`     | `felt-piano`, `tine-piano`, `organ`, `choir`, `harp`, `chamber-strings`        | -17.9 LUFS | 63 s     | 10.0 s  |
| `pad`        | `choir`, `chamber-strings`, `aurora`, `organ`                                  | -17.2 LUFS | 41.3 s   | 7.3 s   |
| `drone`      | `tanpura`, `organ`, `sub-bass`                                                 | -14.7 LUFS | 30.6 s   | 4.7 s   |
| `lead`       | `flute`, `string-machine: Muted violins`, an oboe of a pack, `shellac-trumpet` | -16.0 LUFS | 41.3 s   | 10.6 s  |
| `voice`      | `choir`, `flute`                                                               | -12.6 LUFS | 20.2 s   | 2.9 s   |
| `pluck`      | `harp`, `acoustic-guitar: Nylon dusk`, `felt-piano`                            | -14.9 LUFS | 30.6 s   | 10.2 s  |
| `bell`       | `modal-bells`, `mallets: Celesta`, `fm-glass`                                  | -13.1 LUFS | 30.6 s   | 6.1 s   |
| `bass`       | `string-bass`, `sub-bass`, `acid-bass`                                         | -15.6 LUFS | 30.6 s   | 5.2 s   |
| `drums`      | `drum-kit`, `club-kit`                                                         | -22.7 LUFS | 20.2 s   | 3.8 s   |
| `kick`       | `drum-kit`, `club-kit`, a recording of a kick                                  | -19.4 LUFS | 30.6 s   | 5.9 s   |
| `snare`      | `drum-kit`, `club-kit`, a recording of a snare                                 | -23.2 LUFS | 30.6 s   | 5.4 s   |
| `hats`       | `drum-kit`, `club-kit`, a recording of a hat                                   | -24.5 LUFS | 30.6 s   | 4.7 s   |
| `percussion` | `drum-kit`, `yarn-marimba`                                                     | -15.9 LUFS | 20.2 s   | 3.8 s   |
| `effect`     | `door-close`, `whale-song`, `footstep-gravel`                                  | -22.2 LUFS | 27 s     | 9.1 s   |
| `texture`    | `rain-light`, `radio-static`                                                   | -18.8 LUFS | 20.2 s   | 7.0 s   |

Another program's loudness meter was held to each stretch of these files by
itself. It was within 0.1 dB of what the answer says for every one of them, and
the highest true peak it found was -0.9 dB. The times are those of a machine
with four cores that had other work as well. The six sounds for `chords` took
8.2 seconds in one run and 10 in another.

Under -26 LUFS, ten less than what a piece is finished at, the answer says that
it is soft, and which number is the reason, so that the person turns it up. A
single click beside a choir came out at -31.2 LUFS.

### What is said of each

- What was done so that it could be played: notes that were moved or left out, a
  loop that was fitted, how much of a long one is heard.
- What the report on its own passage found of it, such as that it makes no
  sound, or is hard to hear when the others play.
- How it is spread from low to high for as long as it is alone: the bands that
  lie more than 6 dB over an even mix that is as loud, and highs that lie more
  than 12 dB under one. These are the limits that a report has for a whole
  piece, and a single sound is past one of them more often than not: 29 of the
  46 sounds in the table have little over 4 kHz. So that is no fault of a sound,
  and the figure is for setting one beside another.

One that was [rejected](#left-out-of-every-search) before is played all the
same, since it was named. The answer says so before all else, with its number
and what was said against it.

The file `trial-of-chords@1.json` beside the sound has what was done and found
of each too, and when each number begins and ends, in seconds, under `heard` in
its `document`. The same call again is answered from there, and nothing is
rendered for it.

### Left out of every search

What a person never wants to hear again goes to `keep_verdict` in `reject`: by
its number in a trial, by its id, or by its whole name. A name that is only like
one is not taken, and the near ones are told, because what is rejected is not
seen again. Where a sign alone tells two names apart, as in `Bass C1` and
`Bass C-1`, the one that is written as it was sent is meant. After a number can
stand what was said of that one alone: `"3: sounds like a toy"`. The reason of
all the others is `said`. A number that is written in another way, such as
`"3) like a toy"`, is not taken, and the answer shows how it is.

| What is sent                                                 | What is rejected                                                                                                              |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| A recording, a sound effect, or something that was made here | That one                                                                                                                      |
| An instrument of a person's own library                      | It, and every recording it plays                                                                                              |
| A preset, or the number of an instrument that has presets    | The preset that was named or heard, and what plays it as it is with effects behind it. The instrument keeps its other presets |
| An instrument of the package, by its id or its name          | It, with all of its presets                                                                                                   |
| The path of a folder                                         | All that lies in it and in the folders in it                                                                                  |
| With `"whole": "folder"`                                     | The same of the folder that a sound lies in, or of one that is named without its path                                         |
| With `"whole": "series"`                                     | All in that folder whose names are the same but for their numbers                                                             |
| With `"whole": "instrument"`                                 | The instrument that the preset or the recording belongs to                                                                    |

A name that something made here shares with something of the package means both,
and with a version, as in `owl@1`, only what was made here. One drum of a kit
cannot be rejected by itself, and the answer says what can. An answer writes a
series with a sign for its number, such as `Kick #`, and it is meant by that too,
with the path of its folder before it or with `whole`. Only a sound that is
called just that comes first. Where `whole` can mean nothing of one of the names,
nothing is rejected, and the answer has the two calls to send in place of the
one. Nor is anything rejected where a sound that is in `liked` would go with it.
Then `allow` in the same call keeps that sound.

What comes into a rejected folder or series later is rejected too. `allow`
offers again what it names, and no more. A sound that was rejected with its
folder comes back alone, and the rest of the folder stays out until the folder
is named itself. So one call can reject a folder but for one sound in it:

```json
{ "of": "trial-of-keys@1", "reject": ["1"], "whole": "folder", "allow": ["3"] }
```

That sound is an exception until the folder itself is offered again, until the
sound is rejected by itself, or until the folder is rejected once more by a call
that does not allow it. The answer says what is offered again, and what still
keeps some of it out where more than one rejection is of it.

From then on a search leaves it out, and says how many were left out, why in the
person's own words, and what to send to have them again:

```
12 were left out, because they were rejected: the folder "Old Piano" ("tinny, like a toy"). keep_verdict {"allow":["/home/me/Pianos/Old Piano"]} offers them again.
```

The same holds wherever a sound is asked for in words: in a part of a piece, in
a layer of a sound effect and in a trial. What was rejected is passed over, the
next nearest is played, and the answer says what it would have been:

```
"piano" would be lib:abcdefghijkl "Piano", which was rejected with the folder "Old Piano" ("tinny, like a toy"): keep_verdict {"allow":["lib:abcdefghijkl"]} offers it again. The next nearest was taken: lib:mnopqrstuvwx ("Upright Piano")
```

The word for a kind of sound and no more, such as `piano`, is taken for words
where the sound of the library that is called just that was rejected. Of several
sounds that have the name that is sent, one that was not rejected is played, and
that is the one that `reject` means by it. Where nothing else is near, nothing
is made, and the answer says what was passed over. Where a name has a letter
wrong, no sound and no effect that was rejected is told as near to it, but by
`keep_verdict` itself.

What only lies beside something that was rejected, in its folder, in its series
or among the presets of its instrument, is still offered, after what is as good
and lies elsewhere.

What is named by its id or its whole name is played, whatever was said of it: as
the sound of a part, in a trial, as a layer of a sound effect, as the recipe that
one begins from, and as an effect behind any of these. The answer says so before
all else, with the place where each stands:

```
They asked never to hear this again, and it is played all the same:
- parts.keys.sound: felt-piano with the preset "Bare" was rejected ("it clacks")
Take another in its place. Only if they say that it may come back does keep_verdict {"allow":["felt-piano: Bare"]} offer it again.
```

A few presets are written just as the id of a sound that begins from them, and a
piece that asks for `aurora: Wide strings` plays `aurora-wide-strings`. Where
that preset was rejected, the answer says that what plays begins from it.

`sound_folders` and `describe_sounds` go on telling all there is. They say of a
folder and of a sound that it was rejected and why, and of a folder how many of
its sounds were. With nothing rejected every search answers as it did before.

### Where a rejection is kept

Each is a file of its own in the folder `rejections` beside the library's index:
in `~/.live-mix`, or in the folder that `LIVE_MIX_HOME` names. It has what is
rejected, what the person said, what they heard it in, when, and what of it is
offered all the same. The same thing rejected again is the same file with the
later reason. live-mix sends none of it anywhere. A host without a disk keeps
them in memory, for as long as it runs. One that keeps no records leaves nothing
out, and says so. Calls that are sent at once are kept one after another, so none
of them undoes another. Two programs that keep at the same moment are not held
apart: of two exceptions to one folder, one can be lost.

A recording goes by what is in it and not by where it lies, whether a library
has it or not. So a file that was rejected in a trial stays rejected under
another path, and once its folder is added to the library. Another recording that
is put in its place was not rejected.

A folder goes by the one that was named to the library and the way from there. So
of two packs that each have a folder `Kicks` one can be rejected and the other
not. A sound that lies in both is still offered from the other. Where the folder
that was named is moved on the disk and named to the library again, what was
rejected in it stays so. A folder in it that gets another name or another place
is another folder, and what is in it is offered again.

An instrument that the names of recordings make goes by those recordings. It
stays rejected when one more comes into its folder, for as long as one
instrument plays more than half of those it had.

### What it does not know

Nobody has listened to a trial. Whether nine seconds are enough to choose by,
whether the phrases suit each kind of sound, and whether 6 LU leave it enough
room is not known. Equally loud is what a meter says over all of a passage. A
drum that is struck four times and a pad that is held can be as loud as each
other there and not seem so to an ear.

No tool lists all that was rejected. The files do, and where a name in `allow`
is that of nothing that was rejected, the answer tells the nearest that are.

Whether two sounds are one to an ear is not known either. 155 of the 1,908
sounds of the bank that are built on an instrument of the package play one of
its presets with no setting changed, and go with that preset. 462 more change
nothing but how loud it is. They count as other sounds and are still offered.

The tests make their recordings themselves, in memory, and use sounds that come
with the package. The tools were also used through `live-mix mcp`, from an empty
folder, with a library of 29 recordings that were made for it.

A search of a library of 50,000 made-up entries took 0.12 to 0.50 seconds of a
processor's time with nothing rejected, and 0.19 to 0.66 with 75 rejections. A
piece with one part that asks for its sound in words took 0.4 to 0.6, and 0.9 to
1.2 with them.

## What a person said

## How often it stays silent

<!-- survey:start -->
<!-- survey:end -->

## What ran, and what nobody has heard
