# Instrument file formats

Readers and writers for multi-sample instrument files, to and from the zone
map [`zone-sampler`](./zone-sampler.md) plays. They are pure functions over
text: no network, no file access, no dependencies. Decoding the audio the
zones name is the host's business.

```ts
import { parseSfz, writeSfz, parseDspreset, writeDspreset } from '@kieranklaassen/live-mix/dsp'

const { map, hints, unsupported, warnings } = parseSfz(text, { include: (path) => files.get(path) })
// map: a ZoneMap; hints: { attackSec?, releaseSec? } for the device's Attack and Release
// unsupported: [{ name: 'cutoff', count: 12 }, ...]   warnings: sentences
const { text: out, warnings: lost } = writeSfz(map)
```

Reading never throws. A file that makes no sense gives no zones and says why
in `warnings`; anything a file asks for that a zone map cannot say is counted
in `unsupported` by the name the file uses, and the rest of the file is still
read. Writing reports what the format could not hold.

| Format                       | Read | Write | Module                      |
| ---------------------------- | ---- | ----- | --------------------------- |
| SFZ (`.sfz`)                 | yes  | yes   | `src/dsp/zones/sfz.ts`      |
| Decent Sampler (`.dspreset`) | yes  | yes   | `src/dsp/zones/dspreset.ts` |
| EXS24 (`.exs`)               | no   | no    | left out, see below         |

## SFZ

Read: `sample`, `default_path`, `key`, `lokey`, `hikey`, `pitch_keycenter`,
`lovel`, `hivel`, `tune`, `transpose`, `pitch_keytrack`, `volume`,
`amplitude`, `pan`, `offset`, `end`, `loop_mode`, `loop_start`, `loop_end`,
`loop_crossfade`, `seq_length`, `seq_position`, `note_offset`,
`octave_offset`; `ampeg_attack` and `ampeg_release` as hints when the whole
file agrees on them. `<control>`, `<global>`, `<master>`, `<group>` and
`<region>` inherit in that order, the nearest winning. `#define` is expanded;
`#include`, on a line of its own or between two opcodes, is read through the
`include` function the caller gives and reported when there is none. Note
names (`c4`, `f#3`) are read with C4 as 60. Comments, and sample paths with
spaces, are handled.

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
`groupTuning`; `attack` and `release` as hints. The XML reader is a small one
of its own (`src/dsp/zones/xml.ts`): elements, attributes, comments, CDATA,
the five named entities and numeric ones; a document it cannot follow gives
no zones and a warning.

Reported and not played: `<ui>`, `<effects>`, `<midi>`, `<modulators>`,
`<tags>`, per-sample envelopes beyond attack and release, release and legato
triggers, sequence modes other than round robin (played in turn all the same), and
any attribute not listed above.

Written: one `<group>` holding a `<sample>` a zone.

Written from the format's published description, and not yet checked against
a preset another tool made. Three readings are assumptions until one is:
`end` and `loopEnd` are taken as inclusive; `volume` on `<groups>`, `<group>`
and `<sample>` is multiplied together rather than the nearest winning; and
note names are read with C4 as 60.

## EXS24

Left out. It is an undocumented binary format; what is known of its layout
comes from reverse engineering, and a reader written from memory of that,
with no file to test against, would be wrong in ways nobody could see. It
wants real files and a reference to check against first.

## Tests

`src/dsp/zones/__tests__/`: round trips through each writer and reader,
inheritance at every level, and odd input (empty files, a byte-order mark,
unterminated elements, ranges the wrong way round, keys out of range, unknown
opcodes). No instrument file made by another tool is in the repository, so
every test file was written here.
