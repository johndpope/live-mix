# Instrument file formats

Two kinds of files say more than a sound does: those that put sounds together
into an instrument, and loops that say their own beats and key. Below is what is
read of each, what is left out, where that was learned, and what has not been
tried.

| Format                                                   | Read | Write | Module                                 |
| -------------------------------------------------------- | ---- | ----- | -------------------------------------- |
| SFZ (`.sfz`)                                             | yes  | yes   | `src/dsp/zones/sfz.ts`                 |
| Decent Sampler (`.dspreset`)                             | yes  | yes   | `src/dsp/zones/dspreset.ts`            |
| Racks and presets of Live (`.adg`, `.adv`)               | yes  | no    | `src/library/formats/rack.ts`          |
| Instruments of the sampler in Logic, GarageBand (`.exs`) | yes  | no    | `src/library/formats/exs.ts`           |
| Apple's loops (`.caf`, `.aif`)                           | yes  | no    | `src/library/decode/caf.ts`, `aiff.ts` |

The first two are read to and written from the zone map that
[`zone-sampler`](./zone-sampler.md) plays. They are pure functions over text: no
network, no file access, no dependencies. Decoding the audio the zones name is the
host's business.

```ts
import { parseSfz, writeSfz, parseDspreset, writeDspreset } from '@kieranklaassen/live-mix/dsp'

const { map, hints, unsupported, warnings } = parseSfz(text, { include: (path) => files.get(path) })
// map: a ZoneMap; hints: { attackSec?, releaseSec? } for the device's Attack and Release
// and rangeDb?: how many dB louder ff is than pp by what the file says of its level
// unsupported: [{ name: 'cutoff', count: 12 }, ...]   warnings: sentences
const { text: out, warnings: lost } = writeSfz(map)
```

Reading never throws. A file that makes no sense gives no zones and says why
in `warnings`; anything a file asks for that a zone map cannot say is counted
in `unsupported` by the name the file uses, and the rest of the file is still
read. A sample whose path is longer than 4,096 signs is left out, and that is
said. Writing reports what the format could not hold.

The others are read by [the sound library](#in-the-sound-library), which takes SFZ
and Decent Sampler files as well.

## SFZ

Read: `sample`, `default_path`, `key`, `lokey`, `hikey`, `pitch_keycenter`,
`lovel`, `hivel`, `tune`, `transpose`, `pitch_keytrack`, `volume`,
`amplitude`, `pan`, `offset`, `end`, `loop_mode`, `loop_start`, `loop_end`,
`loop_crossfade`, `seq_length`, `seq_position`, `note_offset`,
`octave_offset`; `group`, `off_by`, `off_mode` and `off_time`
([what ends what](#what-ends-what)); `ampeg_attack` and `ampeg_release` as hints when
the whole file agrees on them. `<control>`, `<global>`, `<master>`, `<group>` and
`<region>` inherit in that order, the nearest winning. `#define` is expanded, up to
5,000,000 signs more than the file has;
`#include`, on a line of its own or between two opcodes, is read through the
`include` function the caller gives and reported when there is none. Note
names (`c4`, `f#3`) are read with C4 as 60. Comments, and sample paths with
spaces, are handled.

How far the level goes with the velocity (`amp_veltrack`, and `amp_velcurve_N` where a
file draws that itself) is in no zone map, and so it is counted in `unsupported`. What it
comes to is `rangeDb`: from a velocity of 33, which is pp, to one of 112, which is ff. All
of it is a square of the velocity, 21.2 dB, and a file that says nothing has all of it. A
curve goes in straight lines through the points that are drawn. Where the regions differ,
each of the two velocities counts as most of those have it that play there.

### What plays when a key is struck

A file also says when a region plays: after a key switch, with the pedal down,
by chance, as far as a wheel is turned up. A zone map knows keys, velocities
and takes in turn. So the map holds what plays when a key is struck on the
instrument as it stands after loading, with nothing else touched, and every
region that waits for something else is left out
(`src/dsp/zones/sfz-when.ts`):

- **Key switches** (`sw_last`, `sw_lolast`, `sw_hilast`). One articulation is
  read: the one `sw_default` puts the instrument on, or without it the first
  that has anything to play. What is on no switch is read with it. A
  `sw_default` that no articulation is on leaves all of them out.
- **Other keys.** Regions that play with a key held (`sw_down`) or struck before
  (`sw_previous`) are left out. Those that play while one is up (`sw_up`) are
  read.
- **Controllers** (`loccN`, `hiccN`, `lohdccN`, `hihdccN`). Each stands where
  `set_ccN` or `set_hdccN` puts it, and else where the MIDI standard has it:
  volume (7) at 100, pan (10) at 64, expression (11) at 127, and every other one
  at 0, the pedal (64) among them. A region that a controller starts
  (`on_loccN`, `start_loccN`) is left out.
- **The bend, the pressures, the channel and the program** (`lobend`,
  `lochanaft`, `lopolyaft`, `lochan`, `loprog` and their upper ends). At rest the
  bend and both pressures are 0, the channel is 1 and the program 0.
- **Triggers.** `attack` and `first` are read, `legato`, `release` and
  `release_key` left out.
- **Chance** (`lorand`, `hirand`, or controller 135). Random takes become takes
  in turn, in the order of their ranges. Takes of one range are layers of one
  turn, such as two microphones. A layer with another number of takes has turns of
  its own. Where a file has a sequence too, each of its places has a turn with
  each take. No turn is empty: a take that is alone plays at every strike, however
  small its chance.
- **To and fro** (controller 137). Regions that a file plays at every other note
  change places at every strike, and go through each place of a sequence and each
  random take that they have.
- **The velocity and the key as controllers** (131 and 133) narrow the region's
  velocities and keys.
- **Fades.** By a controller (`xfin_loccN` and the like): the region is as loud as
  the fade leaves it where the controller stands, and left out where it is
  silent. By velocity or by key (`xfin_lovel`, `xfout_hikey` and the like): its
  range ends in the middle of the fade, so of two layers that fade into each
  other exactly one plays on every velocity and key.
- **A level or a side that a controller moves** (`volume_onccN`, `gain_ccN`,
  `amplitude_onccN`, `pan_onccN`, through the curve of their `_curveccN`) is
  added to the region's own. A region that is silent then is left out.
- **What never plays** is left out as well: a range that is upside down or wholly
  off the keyboard, a chance that no number falls on, and a place that its
  sequence does not have.

`warnings` has one sentence for each kind of thing that was left out, with
counts, and with the names of articulations where the file has them:

```text
Of 4 articulations on key switches the first, "sustain", is read. Left out: "staccato", "pizzicato", "tremolo".
12 regions that play only with a pedal or a wheel moved were left out.
```

Where nothing is left, the sentence says what kept everything out. There is no
way to ask for another articulation or for the sounds of a release.

### What ends what

A closed hat ends the open one. A file says it with groups: a region is in one (`group`, also
written `polyphony_group`), and names one whose strokes end it (`off_by`, or `offby`). 0 and
-1 are none. The nearest of region, group, master and global wins, as with every opcode. A zone
has it as `choke`: the `group` that its strokes count for, the groups that end it (`by`), and
in how many seconds it goes (`fadeSec`).

- **How fast it goes** is up to `off_mode`. `fast`, or no word of it, is as fast as goes without
  a click. `normal` is the `ampeg_release` of the region. `time` is its `off_time`, in seconds,
  and so is an `off_time` with no mode beside it.
- **Regions that nobody hears**, such as `sample=*silence` and `end=-1`, can have a group: a
  pedal that closes a hat ends more than its own sound does. What is heard on their keys gets their
  group as well. One on a key where nothing is heard is counted in `unsupported`.
- **Written** are `group`, `off_by`, and `off_mode=time` with the `off_time` of a zone that has
  a time. A region names one group alone. Of a zone that several end, the first is written, and
  a warning says so.

No device acts on it. [A piece](./pieces.md#the-drums-of-a-kit) does for the drums of a kit,
and 18 ms is what it takes for `fast`. The notes of an instrument with pitches last for as long
as the piece says, whatever its file has.

### Loops in a sound's own file

A region that says nothing of a loop plays its sound the way the sound's own
file says, and many held sounds have their loop points there and nowhere else.
The reader is handed text and no sounds, so a caller who knows them gives
`loop`:

```ts
// The first frame of the loop and one past its last, or undefined for a sound without one.
parseSfz(text, { loop: (sample) => loops.get(sample) })
```

It is asked by the name the sound has in the map. A region that says nothing of a
loop, or asks for one and gives no points, repeats there. Without the function the
first does not repeat, and the second repeats whole, with a warning. The sound
library gives it from what it knows of each sound.

### What is not played

Reported in `unsupported`: filters, per-region envelopes beyond attack and
release, LFOs, `one_shot`, a level that follows the velocity, the key or chance,
a pitch that a controller moves, generated sounds (`sample=*sine`), effects, and
any opcode not listed above. An opcode that decided whether a region plays is not
among them.

A file has every opcode again for each region beneath it. Past ten million of
those the rest of its regions is not read, and a warning says how many were.

### What has been checked

The reader was held against the 821 files of seven free libraries that other
people made, none of them in the repository, and against 5,000 made by chance,
each with three to five of the conditions above at once. On every key and
velocity the recordings that sound, how many of them at one strike, and the
level, side, tuning and root of each were compared with a second reading of the
format's rules, which was written for that check and shares no code with this
one. The two agree on all but one of the files, which was made by chance: two
layers of takes in it change at the same place, their ranges do not tell which
take goes on with which layer, and the two change over for the rest.

One random number and one count of the notes rule every layer of a file, and in a
map layers with different numbers of takes each count their own turns. So a strike
can put takes of two layers together that the file never plays at once. That is so
in 237 of the files made by chance and in none of the libraries.

None of those files fades by velocity or by key. For that 1,000 keyboards of
stacked layers were made by chance, with one or two instruments in each. On every
key and velocity each instrument plays one layer.

The format's pages name curves 4 to 6 and give no formulas, so they are taken for
a square, a square root and the square root of what is left.

### Writing

Written: one `<region>` a zone, with the folder every sound shares as
`default_path` under `<control>`. `end` and `loop_end` are inclusive in the
file and one past the last frame in a zone map; the reader and the writer
convert. A crossfade is seconds in the file: a zone that holds it in frames needs
`sampleRate` in the write options, or the crossfade is left out with a
warning.

## Decent Sampler

Read, on `<sample>` and inherited from its `<group>` and from `<groups>`:
`path`, `rootNote`, `loNote`, `hiNote`, `loVel`, `hiVel`, `start`, `end`,
`tuning` (semitones), `volume` (linear, or `"3dB"`), `pan` (-100 to 100),
`loopEnabled`, `loopStart`, `loopEnd`, `loopCrossfade`, `seqMode`,
`seqPosition`, `seqLength`, `pitchKeyTrack`, `trigger`; `globalTuning` and
`groupTuning`; `attack` and `release` as hints; `ampVelTrack` as `rangeDb`. The
XML reader is a small one of its own (`src/dsp/zones/xml.ts`): elements,
attributes, comments, CDATA, the five named entities and numeric ones; a
document it cannot follow gives no zones and a warning.

Reported and not played: `<ui>`, `<effects>`, `<midi>`, `<modulators>`,
`<tags>`, per-sample envelopes beyond attack and release, release and legato
triggers, sequence modes other than round robin (played in turn all the same), and
any attribute not listed above.

Written: one `<group>` holding a `<sample>` a zone.

Written from the format's published description, and not yet checked against
a preset another tool made. Four readings are assumptions until one is:
`end` and `loopEnd` are taken as inclusive; `volume` on `<groups>`, `<group>`
and `<sample>` is multiplied together rather than the nearest winning;
note names are read with C4 as 60; and `ampVelTrack` goes with the velocity in a
straight line, not with its square.

## In the sound library

`readInstrumentFile` makes an instrument of the sounds that any of these files
names:

```ts
import { INSTRUMENT_FILES, readInstrumentFile } from '@kieranklaassen/live-mix/library'

// INSTRUMENT_FILES says what each kind is handed over as: a text, a text that was
// packed with gzip and is unpacked by now, or bytes.
const made = await readInstrumentFile(content, 'adg', host, 'Rainy kit', 'Drums/Rain')
```

The last two are what the file is called and the path of its folder, which can be left
out. They say [what the instrument is](#what-it-is).

It opens nothing. For each sound it asks `host.sound(named, stretch?)`, with all
that the file says of where the sound lay: its name, its path from the instrument,
from the top of a library or a pack and from the top of the disk, its size and its
length. Whoever opens files looks for it and decides what may be opened. In Node
that is the library of `@kieranklaassen/live-mix/node`. It reads the text of an `.sfz`
or a `.dspreset` in UTF-8, in UTF-16, or in one byte for each letter, as older
programs wrote it.

- **Each sound is asked for once, and all of them at the same time.**
- **A file can hold every note of an instrument**, one after another. Where the
  zones play two or more stretches of one file, each stretch is asked for as a sound
  of its own. So is a single stretch of a file that is longer than a zone can count,
  which is 16.8 million frames. It has an id, a loudness and a pitch of its own, and
  its frames count from where it begins. Nothing outside of a stretch is ever heard: a
  loop that does not lie in its stretch is left out, and so is a zone that begins
  behind the end of its file. Both are said.
- **An end that comes seconds before the loop is not the end.** In some `.exs` pianos
  every zone says it is over after 4 s, and has its loop at 18 s, right before the next
  recording in the file begins. What lies between is the same note as it dies away. So
  where the loop lies behind the end of a zone and no other zone begins before it, the
  zone plays on to where the loop ends.
- **How notes come and go** (`envelope`) and **how far the pitch follows the keys**
  (`pitchTrack`) are kept as the file has them.
- **How loud the zones are beside each other** is kept too. A zone is turned up by 24 dB
  at most, so where one is over that, all of them are turned down by as much.
- **How much louder hard is than soft** (`rangeDb`) is kept where the file says it. A piece
  does not play the instrument by it: each recording is brought to one level, and ff is
  16 dB over pp then, until the `range` of a part asks for more or for less.
  `describe_sounds` tells what the recordings and the file come to together, so that a
  part can ask for that.
- **More than the sampler plays is said.** For a note it looks at no more than 16 zones
  and plays at most 4 of them at once. An instrument that has more layers, or more takes
  and layers together, on one key keeps them all, and its notes say how many are heard.
- **What was not found is said**, and for sounds that belong to a pack of Live, which
  pack that is:

  ```text
  12 of its 14 sounds were not found. They belong to the pack "Tin Roof", which is in none of the folders you named that are there now.
  ```

- **A file in order that plays no recordings**, such as the preset of a synthesizer,
  a rack with a plug-in in it or an empty one, is answered as
  `{ without: 'a preset of a synthesizer' }`, and one that makes no instrument for
  another reason as `{ refused }` with a sentence.

- **A file that was made to be large is refused**: an `.exs` that comes to more than
  20,000 zones, and a rack with more than 100,000 samples, chains and devices in it or
  with elements more than 500 deep.

What a file asks for that is not played stands in the instrument's `notes`. So does what
its drums end, as in `As its file says, "closed hat" stops "open hat".`

### A sound by its id, and files that are made here

In an `.sfz` a `sample` can be the id of a sound of the library in place of a path:

```text
<region> sample=lib:4zoony6wai7d faded 882 offset=43956 end=131998 pitch_keycenter=c3 // Evening take at 1 s
```

The host is asked for the sound with that `id`, so it can lie in any folder that was added. A
`default_path` does not count for it, and one file can have paths and ids. What stands behind `//` is
what it is called. A person reads that, and it is told where the library has no such sound.

Behind the id can stand what is done to the samples each time they are read, in this order:
`turned 300` turns the right side over above 300 Hz, or all of it with a 0, and `faded 882`
fades the last 882 frames. The recording stays as it is. Other programs know no such ids.

[`make_instrument`](./sound-library.md#made-with-one-call) writes its files so. Under
`<control>` they have `hint_as_written=1`: levels, tuning and keys are meant as they stand, and
nobody works them out anew, neither when the file is read nor when a piece plays it.
`label_key36=kick` names the drum on a key there. With no such label it is an instrument with
notes. `tune` and `amplitude` are what a recording was put right by, and `transpose`, `volume`
and `pan` what was asked for. A drum is never put in tune, so there `transpose` and `tune` are
both what was asked for: the whole half steps, and the cents that are left of them.
`hint_rung=1` stands on a region in whose recording the notes before still sound. What was told
when it was made is in the lines of comment above, `// Weak: …` and others, and is told from
there again. An `.sfz` that a person writes can have the same hint.

A held note that goes round has `loop_mode=loop_continuous` on its region, with `loop_start`, with
`loop_end`, which is the last frame of the stretch, and with `loop_crossfade` in seconds: for so long
the end runs over into what comes before the start. `loop_mode=no_loop` on a region says that its
note was asked to end with its recording, and under `<global>` that all of them were.

### The note that is written is the note that is heard

A recording can be put on the keys by ear. It then stays at the root that its device has
when nobody gives another, which is 60, or an octave off, since makers count octaves in
two ways. A hand hears what it plays. Whoever writes a part for the instrument writes the
notes that are to be heard. So all of it is moved to where it sounds
(`src/library/formats/heard-notes.ts`), and its `notes` say so:

```text
Its recordings sound an octave under the notes that its file has them at, so all of it was moved down an octave: the note that is written is the note that is heard.
```

- **When.** At least half of the zones that follow the keys were heard at one distance
  from their roots, and fewer than those anywhere else. The distance is a whole number of
  semitones, give or take 0.6, and the tuning that the file gives is counted in. A pitch
  counts that was surely heard, and so does a note that a person or a model said.
- **By any distance**, not by octaves alone. Who put a single recording of a G at the root
  60 struck 60 for it, and what sounded was the G. So its key is now that of the G.
- **Not by low notes that are heard an octave up.** A low note can have hardly anything of
  its lowest partial. However many do, it is the higher half of the recordings that tells
  the octave.
- **Not by what is laid over it.** A recording that lies on the keys of another one, which
  is at its root, can sound anywhere: an octave or a fifth was laid there on purpose.
- **Not down an octave by a drum with a skin.** A skin does not ring in harmonics. That of a
  kettledrum rings nearly as a note an octave lower does, and that is what is heard. So what
  is called a tom, a drum or percussion, by its own name or else by those of most of its
  sounds, stays there. A kick is moved as anything else is, since hardly more is heard of it
  than one partial, which is its note.
- **Not by a tune.** Recordings at several roots bear each other out. At one root alone
  only a single note counts: one with fewer than four hits, or no longer than 15 seconds.
- **Not drums** that have no pitch, and not what keeps its pitch on every key.
- **At the ends of the keyboard** a range that went on to the end still does, and any
  other is cut there. A zone that has no key left is left out, which is said. A root that
  would lie past an end is held there, and its recording is tuned by what is missing.
- **Its id stays** that of what its file says, so that what a person said of it and the
  pieces that play it still find it.

### What it is

An instrument is of a family, as a sound is, or it is a `kit`
(`src/library/formats/family.ts`). A word for that is looked for in its own name, then in
what its sounds are called, then in its folders, the nearest first. Last comes what was
heard. Files that are named by note give their instrument its name, so there they come
first. The first word is taken that can be true of what lies on the keys:

- **Several drums are a kit**, whatever the first word of its name is. Where one kind of
  drum has more than three quarters of the keys, it is that drum.
- **What has its notes over more than 27 keys** is no drum and no effect. "Triangle" is
  then the shape of a wave.
- **What has its notes** is also no drum for sounding like one. And "boom" says only how a
  bass sounds, where another word says that it is one.

The last two do not hold against what a person or a model said of most of its sounds.
Several drums are a kit all the same.

### Files that are named by note

Files of one folder whose names differ in nothing but the note, the velocity and the take
make an instrument that has no file of its own (`src/library/sets.ts`). Names count
octaves in two ways, so a set can be an octave off. In this order it is told by:

1. the root notes that its files carry, and what a person or a model said one of them is,
   where more than half of those agree. The root 60 alone says nothing, since many a
   program writes it where nobody gave one;
2. the pitches that were heard, where at least three agree and they are half or more of
   all that was heard. For one octave two are enough in a set of three or four. Low notes,
   and drums with a skin, count here as they do above.

The root of a file is known here only where no pitch was surely heard, or another one. Of
every other sound the library keeps the note in the octave that was heard.

A recording that was heard at another letter than that of its name is left out, and that
is said. One that was heard whole octaves off stays: a low note can have hardly any of its
lowest partial, and is heard an octave up. Where most were heard at other letters, what
looked like notes are labels, and there is no instrument.

### A few waves that go round

Some sets have one wave for each note, or a few, in some hundredths of a second or less,
which go round for as long as the note is held. That is too short for a pitch to be heard
well, or at all. But how often the waves go by follows from how long the loop is. So a
recording whose loop begins in its first tenth of a second, and holds no more than 13
waves of its root, is tuned by the length of the loop and not by what was heard
(`src/library/playable.ts`). One that has no loop in its file plays once, and is over
before anybody hears a note.

### Recordings that stop while they sound

A note of a piano rings for half a minute, and not every maker recorded all of that. In
some instruments the soft notes are whole and the loud ones are over after a few seconds,
far from silence. In others a recording has a hole in it. Both are mended when a piece
plays them (`src/library/ringing/`), and the files stay as they are:

- **A hole** is a run of zeros in all channels, of 2 to 60 ms, with sound before and
  behind it that is about as loud. It is jumped. Where the two sides do not meet from one
  frame to the next, they are crossed over 10 ms, at the place where they are most alike.
  A recording in which there is more than one is meant to be like that, and is left alone.
- **A stop** is an end at which the note still sounds, and up to which it was dying as it
  always did. An end that somebody faded or damped is none. What rings is a row of notes,
  up to 48 of them, and they are read from the last moments of the recording: the pitch of
  each, how loud it is on each side, where it is in its turn and how fast it dies. Each goes
  on from there at its own pitch and in step with itself, and the recording is crossed over
  into them in its last 0.4 s.
- **Where a string has a longer recording**, each of them gets softer and beats as the same
  note of that one does, for as long as that stands over the hiss there. It is one of the
  same key, or of the nearest key that has one, three semitones away at the most. Of those
  that are about as long as the longest it is the one that was struck most nearly as hard.
  Nothing of it is heard, so its hiss, its picture and what was in the room do not come in.
- **Where it has none**, or none is like it, and for all that comes after the longer one is
  over, each dies by itself, beginning as fast as it was dying, and ever slower, as a string
  does (a piano, a guitar, what is plucked, a bell). None dies much more slowly than all of
  them together have since they were struck. That goes on until it has gone, and for 30 s at
  the most.
- **A bar and a reed** (a mallet, an electric piano) go on by themselves in any case, and at
  one speed. A pickup makes all the notes of a reed out of one swing, and how they go depends
  on how wide that is: in a recording that was struck harder the lowest can grow for seconds.
- **What is left alone:** kits, what is bowed or blown, what goes round, and what is not
  made of notes, as a rhythm is not: they are less than four fifths of its power, and of
  what is heard of that. So is what is silent again and again, as a gate leaves it. Several
  recordings that sound together are not held against others, and go on each by itself.

It is done for the notes that hear it, once for each recording, and no longer than they
last. A note that is over before its recording stops plays the very samples of its file.
The hiss of a recording is no note, and ends where the recording does.

Measured on a free grand piano whose recordings are whole, with its loud layer cut to three
seconds and a hole of zeros put into the soft one: beside the uncut recordings, and from
the pitch of each key up, the level at each half second until the tenth is 0.1 to 0.5 dB
off at the median of up to twelve keys. Of all those half seconds 92 in 100 are within
2 dB, and the furthest is 3.6 dB off. No step within 5 ms is more than 0.5 dB over what the
uncut note has there, and the pitch is within 0.3 cents up to C6 and within 1 cent over it.
On the two highest keys hardly more than the rumble of the room is left at the stop. It
ends with the recording, which takes the whole level there up to 1.5 dB further from the
uncut one than a plain stop did. Where only the next key that was recorded has a longer
one, three semitones up or down, it is further off: over 23 keys of that piano, cut after
1, 2 and 3.5 s, 3.9 dB on average, and each of the notes that a key is made of 6 dB. By
themselves the same ones are 5.1 and 10 dB off. Where no longer recording is there, the
level is 1 to 2 dB off at the median in the first two and a half seconds after the stop and
3 to 7 dB after that. The furthest are C6 and F#6 with 22 dB: they were about to die more
slowly, and nothing in their last moments says so. A free electric piano, cut 111 times
after 0.7 to 2 s, goes on 1.9 dB off on average, and gets louder again nowhere. Beside its
longer recordings it was 2.5 dB off, and got louder again by 2 to 12 dB in 18 of those.
Nobody has listened to any of it.

### Read again by a later version

A library keeps what it made of each file. `INSTRUMENT_VERSION` goes up when one would come
to something else now, if only to a better reason why it makes no instrument. The next time
that a folder is looked through, the instruments that an older version made are read again,
and so is every file that it could not read, but for one that is too long or too large for
a sound and is so still. The time after that they are known. An instrument whose file is
read with the same zones keeps its id, and so what a person said of it. Nothing is read
again before its folder is looked through.

An instrument of files that are named by note is kept nowhere. It is put together from its
sounds whenever a library is opened, and its id is that of its zones. Where a later version
puts it at other notes it is another one: what a person said of it is not said of that, and
a piece that plays the one before is told that there is no such entry.

### Where its sounds are looked for

A sound that is named by its id is that one, wherever it lies by now. Of any other a file
says where it lay when the instrument was saved, and by now it can lie somewhere else. The
library of `@kieranklaassen/live-mix/node` looks for it in this order, and only inside the
folders that a person named:

1. at its whole path, where that leads into one of those folders;
2. beside the instrument, at the path from there;
3. at its path in its pack or library: from the folders above the instrument, the
   nearest first, then from the top of every other folder that was named, then from any
   folder that is called like the pack;
4. anywhere by its name, where its size is the same, or its length and its rate.

Where files that fit equally well hold different sounds, none of them is taken: a wrong
note is worse than one that is missing. An instrument that lacks sounds is read again
once they can be had, such as when the folder of its pack has been named.

## Racks and presets of Live

Both are XML packed with gzip. An `.adg` holds a rack with its chains, and an
`.adv` one device. Read are drum racks, instrument racks, and the two samplers
(`MultiSampler`, `OriginalSimpler`), alone or anywhere in a rack. The XML is walked
through and no tree is built of it, a document type is refused, and only the five
named entities and numeric ones are read. A made-up rack of 25,600 samples with the
paths of older files, which is 57 MB of text, was read in a second and a half with
105 MB of memory beside that text.

### What plays

- **Pads.** The key of a pad is 128 less its `ReceivingNote`. Its device hears
  `SendingNote`, so the pad sounds as far from how it was recorded as that note lies
  from the root.
- **Racks inside of racks** are walked into. The ranges of keys and velocities are cut
  by those of the chains around them, levels are multiplied, and layers sound together.
- **What is off.** Where chains or parts are soloed, only those sound. A chain whose
  `Speaker` is off does not, nor does a device (`On`) or a part (`IsActive`) that is
  off.
- **Chains with other devices.** A chain in which a synthesizer or a plug-in makes the
  sound is left out and said by what that is. A plug-in of another maker has no `Device`:
  a preset of its own, `AuPreset`, stands in the chain. Devices beside a sampler are
  effects, and are said as such. A file has names of its own for many of them, so what
  they are is said in plain words, such as a delay for `CrossDelay`. The table for that is
  in `src/library/formats/rack-played.ts`. What is not in it is called by the words of its
  name.
- **Pads that end each other.** Pads of a drum rack with one number in `ChokeGroup` end what the
  others still play, and nothing of their own. 0 is none. The chains and layers of one pad are
  one drum.
- **The selector.** What it lets through where it stands is read, and what it keeps out
  is said. But many racks keep the takes of one sound apart with it, which nothing in
  the file says. Where the parts or the chains differ in nothing that is played, lie on
  ranges of the selector that do not touch, and have samples whose names differ only in
  the number of a take (`RR1`, `take 2`, `_3`), they are played in turn, and that is
  said.
- **Pitch.** `RootKey`, `Detune`, `TransposeKey` in semitones and `TransposeFine` in
  cents. At a `TuneScale` of 100 the pitch follows the keys, at 0 it stays, and
  between the two it follows by that much. Over 100 it is played as at 100.
- **Level.** The `Volume` of a part and of a chain is a gain. That of a device is in dB
  and counts from -12, which is what it has until somebody moves it. How far it follows the
  velocity (`VolumeVelScale`, from 0 to 1) is kept as `rangeDb`. It is taken to go in a
  straight line, since no file says how it does.
- **Where a sample begins, ends and goes round.** `SampleEnd` and the end of
  `SustainLoop` name the last frame, where a zone map names the one behind it. `Mode` 1
  goes round forwards. `Mode` 2 goes there and back: it is played forwards, with a fade
  of 20 ms where the file has none.
- **The attack and the release** of the volume, in milliseconds. An instrument has one
  of each, so where samples differ the middle one is taken. Where the longest is over
  50 ms and more than twice the shortest, that is said.

### Where the samples lie

`RelativePathType` says what the path is counted from: 1 the preset, 5 a pack, 6 the
person's own library, 7 what comes with the program, 0 nothing. A path of type 6 is
tried from the folder of the preset as well, since some were written that way. In older
files the path is a list of folders, where one without a name is the folder above.
`SearchHint` and `Path` have the whole path on the computer where the rack was saved.
`LivePackName` is what the pack is called. Where it is empty, the pack goes by the
folder of the whole path that the shorter one is counted from. `FileSize`,
`DefaultDuration` and `DefaultSampleRate` tell two files of one name apart.

### What is left out

Said in one sentence, what is heard the most first: samples played backwards or
stretched to the tempo, a start, a length or a loop that is set on the device
(`LoopModulators`), a pitch that moves by more than a semitone for each key, effects,
filters, an envelope that falls while a key is held, the envelope of the pitch, the
oscillator beside the samples, distortion, notes doubled to both sides (`SpreadAmount`),
notes that glide into each other (`PortamentoMode`), loops of any other `Mode`, fades
from one sample to the next, places to the left and the right, LFOs, and what the key or
the velocity moves.

Not read, and not said:

- macros, and the chains that others send to, since how a file has these was not seen.
  What a macro moves is read as it stands in the file;
- what a controller moves (`MidiCtrl`), since nothing is moved at rest;
- what is played once a key is let go (`ReleaseLoop`), and a shift of the keys
  (`KeyZoneShift`) and a tuning of the loop alone (its `Detune`), which were 0 where
  they were seen;
- how many notes sound at once (`NumVoices`), since what its numbers stand for was not
  seen, and an envelope that goes round (its `LoopMode`).

Not known:

- What a `PlaybackMode` other than 0 is. A sample can be played once or in slices, and
  which number is which was not seen. Such a sample is played as the others are, and
  that is said.
- How the drum sampler (`DrumCell`) names its samples. A rack with nothing else in it is
  refused with a sentence that says so.
- What the values of `Panorama` stand for. All that were seen were 0.
- How the values of `LoopModulators` are counted, and whether the `Crossfade` of a loop is
  a number of frames. It is read as such.
- How a path looks in a rack that was saved under Windows.
- What other plug-ins than an `AuPreset` are called. One whose name begins with `Vst` or
  has `Plugin` in it is taken for one. Whether one is on is read from its `IsOn`, of which
  no value was seen.
- Whether these devices are called so, which are in the table of plain words and were in no
  file that was seen: `ChannelEq`, `FilterEQ3`, `Delay`, `Echo`, `Chorus`, `Chorus2`,
  `Resonator`, `MxDeviceAudioEffect` and `MxDeviceInstrument`.

## Instruments of the sampler in Logic and GarageBand

An `.exs` file is a run of parts that ends exactly where the file does. How they are
built is not documented, so here is what is read, counted in bytes from where a part
begins. All numbers have the low byte first.

| In a head | What it is                                                                                        |
| --------- | ------------------------------------------------------------------------------------------------- |
| 0         | The kind in bits 24 to 27: 1 a zone, 2 a group, 3 a sample. The low three bytes are 01 01 00      |
| 4         | The size of what follows these 84 bytes. With bit 31 of the number before it set, its low 15 bits |
| 16        | `TBOS`, or `JBOS` in files that have that bit set                                                 |
| 20        | The name, in 64 bytes                                                                             |

| In a zone  | What it is                                                                        |
| ---------- | --------------------------------------------------------------------------------- |
| 84         | Bit 0: it rings to its end. Bit 1: its pitch stays on every key. Bit 2: backwards |
| 85, 86     | The root, and the fine tune in cents                                              |
| 87, 88     | A place to the left or the right, and the level in dB                             |
| 90, 91     | The lowest key and the highest                                                    |
| 93, 94     | The lowest velocity and the highest                                               |
| 96, 100    | The first frame, and the one behind the last                                      |
| 104 to 112 | The start of its loop, the end, and the length of the fade                        |
| 117        | Bit 0: it goes round                                                              |
| 164        | The coarse tune in semitones                                                      |
| 172, 176   | Which group it is in, and which sample it plays, counted from 0                   |

| In a group | What it is                                                                |
| ---------- | ------------------------------------------------------------------------- |
| 84         | The level in dB                                                           |
| 86         | How many of its notes sound at once, as it seems: 1 on a guitar's strings |
| 88         | Groups with one number here stop each other. 0 is none                    |
| 89, 90     | The lowest velocity and the highest                                       |
| 157        | 1 for what plays when a key is let go                                     |
| 169        | The number of the controller that chooses the group. 0 is none            |
| 170, 171   | Where that controller has to stand for it                                 |
| 172, 173   | The lowest key and the highest                                            |
| 174        | The number of a guitar's string, or of one of several tempos              |
| 175        | The number of an articulation. 0 is none                                  |

| In a sample | What it is                                 |
| ----------- | ------------------------------------------ |
| 88, 92, 96  | Its frames, its rate and its bits          |
| 164, 420    | Its folder and its file, in 256 bytes each |

### What plays

- **Level and tune** are those of the zone and the group together. Keys and velocities
  are those of the zone, cut by those of the group.
- **Velocities that nothing on a key is for** go to the layer nearest to them: some old
  instruments leave out the hardest. Keys that nothing is for have no zone, and
  [the sampler](./zone-sampler.md#what-plays) plays there what lies nearest.
- **One way of playing for each key.** With nothing moved, a group sounds that its
  controller chooses at 0, and on a key where there is none the one it chooses lowest.
  Of groups with articulations those with the lowest number sound. What was left out
  is said by the names of the groups.
- **One string for each note.** A guitar has most of its notes on several strings, each
  of them a group with a number of its own, and some sounds were recorded for several
  tempos in the same way. On each key the group with the lowest number sounds.
- **Groups that lie apart.** What plays on the most keys is what an instrument is played
  by. On keys where that has nothing, a group can come in that is chosen another way: a
  string that goes on from there, or chords and taps that were laid there to be at hand. No
  number that was found tells the one from the other. So where the rest was heard at its
  notes, such a group is left out, and said by its name, when more of its recordings are
  heard to be other notes than their own. What is heard an octave over its own counts for
  neither: a low note can be heard there, and a chord as well. It is also left out when any
  of it is heard to be several notes at once, unless one recording is heard to be its own
  note: low notes can be taken for chords too. A group in which nothing is heard stays, as
  the strings do that a hand holds down.
- **Groups that end each other.** Groups with one number at byte 88 end what the others still
  play. They do not end what they play themselves, since the hats of a real kit have three notes
  at once there, nor what others play on a key of theirs, which are layers of one drum. The file
  has no time for it.
- **What plays when a key is let go** is left out and said by name.
- **Ringing.** Where every zone rings to its end, so does the instrument, for as long as
  the sampler lets a note ring, which is twelve seconds. Where only some do, they end
  with the key, and that is said. They also do where one of them goes round, which has
  no end, or is in a group that sounds one note at a time, where the next note would end
  the one before it.
- **Where samples lie.** The file has the whole path of each. Where a folder on it is
  called as the instrument is, the path from there is tried beside the instrument's own
  file.

Files whose mark is `SOBT` or `SOBJ` have the high byte first. None was there to learn
from. One is read when every number in it makes sense that way, and refused
otherwise.

### What is left out

Said: zones played backwards (they are played forwards), groups that sound one note at a
time, places to the left and the right, and loops that lie outside of what their zone
plays. A loop with nothing between its start and its end is none.

Not known:

- What is in the parts of kind 4 and 7 to 9, in most of the bytes of a zone and a
  group, and in what looks like envelopes. None of it is read. A number for how far the
  level follows the velocity is likely to be among them.
- Takes in turn. Nothing in the files that were seen does that.
- How the sampler chooses a string, or one of the tempos. The numbers fit the names of
  the groups, and what sets them was not found.
- Where the sampler itself ends the notes of some pianos. Their zones have a loop that is
  switched on and lies seconds behind their end. Here they play on to where it ends, where
  no other zone begins before that, and nobody has held that against the sampler. Some of
  these recordings have a run of zeros that begins where the zone ends, with the note going
  on behind it, which no number in the file names. That is
  [mended](#recordings-that-stop-while-they-sound).
- Whether the fade of a loop is counted in frames. It is read as such.

## Loops of Apple

A loop in a CAF file has the head `caff` and chunks with sizes of eight bytes, as
[Apple's page on the format](https://developer.apple.com/library/archive/documentation/MusicAudio/Reference/CAFSpec/CAF_spec/CAF_spec.html)
says. Samples that lie open (`lpcm`) are read: whole numbers of 8 to 32 bits and
floats of 32 and 64, with either byte first. A stretch of them can be read from the
head of the file and the bytes of that stretch, however long the file is.

Packed samples are not unpacked here. `packedSound` of `src/library/decode` says what
such a file holds: how many frames are its own, and how many a decoder gives before
and behind them (the chunk `pakt`). What another program gives back is cut by that.
Where it gives any other number of frames, it is taken as it is and the places in it
are left out.

Two chunks of the kind `uuid` make it a loop. Apple's page does not describe them.
Both lie behind the samples, so they are only read with all of the file.

- `29819273-b5bf-4aef-b78d-62d1ef90bb2c`: a count, then pairs of texts with a zero byte
  behind each. Read are `category` and `subcategory` (the kinds of the sound), `genre`
  and `descriptors` (tags, with the kinds), `beat count`, `time signature`, and
  `key signature` with `key type`. A key is read only with `major` or `minor` beside it.
  The tempo is not there. It follows from the beats and the length.
- `0352811b-9d5d-42e1-882d-6af61a6b330c`: 20 bytes, a count at 16 of those, then 12 bytes
  for each hit: 1 in two bytes, two empty bytes, and the frame in eight, counted from
  the first frame of the sound itself. They are kept as `markers`. Nothing in the
  library listens to those yet: where a sound is hit is heard in it.

In an AIFF file the same stands in three chunks: `basc` has the beats, the key and the
meter, `cate` what the loop is filed under, in fifty bytes a text, and `trns` its hits.

Left out: the chunk `midi`, in which some loops have their notes, `info`, `mark`,
`inst` and `regn`, and what a loop says of the instrument it was made with. A loop that
is notes for an instrument of the program is heard as it was recorded.

## Where this was learned, and what has not been tried

SFZ and Decent Sampler have published descriptions. For the rest, what is said above
was found by looking at real files that Live 8 to 12 and Logic and GarageBand had
written, and at Apple's loops: more than a hundred racks and presets, some sixty
instruments, and some 1,800 CAF files. `trns` and `cate` stood in a single AIFF file. What
holds in every file is read, and where a name in one says what a number means, the two
were held against each other. For CAF there is Apple's page as well. No other program's
source was read.

That was done on another computer, and none of those files was at hand where the
readers were written. The tests are made of bytes and lines put down by hand from what was
found, with the numbers that must come out worked out by hand.

Then the readers ran over what one person has of these three programs on a Mac. 63 `.exs`
files, 8 `.adg` and 8 `.adv` each made an instrument, and files named by note made 50 more.
Nothing crashed, no instrument lacked a sound, and but for what follows nearly every
recording with a pitch to hear was within a tenth of a semitone of its root. 97 files made
none: 27 name sounds that were in no folder that had been named, and 70 have no recordings
in them. This was wrong, and was mended then:

- Two basses sounded an octave under their roots, and some presets and racks with one
  recording or four were at the root that their device had.
- Some zones of two guitars were heard an octave or more from their roots. Nothing was
  read wrongly there: they are chords and taps, in groups that lie apart.
- Low notes were left out of a set since they were heard an octave up, and two sets were
  moved by octaves where the root notes in their files said otherwise.
- A drum kit and a rack of drums were called after one of their drums, and some basses,
  voices and synthesizers after a word in their names that can mean a drum or an effect.
- Racks of plug-ins were said to be empty, and effects had names that only their program
  uses.

The mended readers have not run over those files. What was at hand of them are the zones
and the groups of three guitars, byte for byte, and the pitch that had been heard in each
zone. Read again, what stays and had a pitch lies within 0.2 of a semitone of its root.
Three chords of one guitar stay too, since none had a pitch. Whether several notes had been
heard in them was not told. The rest was tried with made files.

Which groups of an `.exs` file end each other was read off 66 real files, on that other
computer too. The one rack that was at hand here has a `ChokeGroup` of 0 on every pad, so what
any other number means goes by its name. No file of either kind in which a sound really ends
another was at hand, and both were tried on files that were made for it. Of 821 real `.sfz`
files 11 have drums or notes that end each other.

Nobody has listened to what comes out beside the program that wrote the file.

## Tests

`src/dsp/zones/__tests__/`: round trips through each writer and reader,
inheritance at every level, and odd input (empty files, a byte-order mark,
unterminated elements, ranges the wrong way round, keys out of range, unknown
opcodes). `velocity-range.test.ts` has what a file says of how loud a hard note is. No
instrument file made by another tool is in the repository, so every test file was written
here. `sfz-choke.test.ts` has what ends what.

`src/library/__tests__/`: `rack*.test.ts`, `exs.test.ts`, `decode-caf.test.ts` and
`decode-aiff.test.ts` each have a file that is written out byte by byte or line by
line, beside those that a writer makes. `formats-damage.test.ts` cuts and changes
files some hundreds of times, from a seed, and has paths in them that lead out of
every folder. `one-file.test.ts` reads an instrument whose notes lie in one file, and
`loops.test.ts` finds a loop by its words. `heard-notes.test.ts` has instruments that sound
off their roots, `heard-right.test.ts` those that are right and have to stay, and
`heard-apart.test.ts` the groups that lie apart. `rack-choke.test.ts` and
`exs-choke.test.ts` have pads and groups that end each other, and `instrument-choke.test.ts`
what is said of it. `instrument-by-id.test.ts` names sounds by their ids.
`instrument-family.test.ts` says what they are. `sets.test.ts` has files named by note, and
`sets-octaves.test.ts` how their names count octaves.

`src/node/__tests__/`: `library-disk-heard.test.ts` makes recordings of known notes, has
them read and heard from a disk, plays the instruments in a piece, and measures that each
note is the one that was written. `library-scan-older.test.ts` looks through folders that
an older version has read.

`src/library/ringing/__tests__/` makes strings that die away, some of which stop, are
damped or have a hole in them, and measures what they are mended to beside the string as it
was. `piece-shelf-ring.test.ts` in `src/headless/__tests__/` has a piece play such an
instrument.
