# Patches and the factory bank

A device preset is one device's parameters. A **patch** is the whole sound: an
instrument with the effects after it, or an effect chain on its own. The
**factory bank** is the set of patches and sounds the library ships, made only
of the stock WASM devices, with a renderer that plays any of them without an
audio context. ambient-live's browser lists the bank, previews an entry before
loading it and paints with the sounds.

Everything on this page was tuned by measurement. Nobody has listened to it:
the bank was written where there are no ears, so levels, tails, width and
spectrum were held to numbers (below) and the choices of sound come from
knowing how these sounds are usually made. Treat names and descriptions as
claims to check by ear.

## A patch

```ts
import { validatePatch, type Patch } from '@kieranklaassen/live-mix'

const patch: Patch = {
  id: 'slow-tape-strings', // stable: saved work refers to it
  name: 'Slow tape strings',
  category: 'string',
  description: 'Strings that take three seconds to arrive, worn by tape.',
  instrument: { deviceId: 'string-machine', preset: 'Slow strings', params: { width: 0.6 } },
  effects: [
    { deviceId: 'tape', preset: 'Quarter inch' },
    { deviceId: 'expanse', preset: 'Open space', params: { mix: 0.4 } },
  ],
}
validatePatch(patch, engine.devices) // [] when every device, preset and value is known
```

Each device entry is `{ deviceId, preset?, params?, bypass? }`: a score device
without its instance id, so a host that keeps its chains in a score can store
a patch as it stands. `preset` names one of that device's own presets, `params`
go over it, and anything not named keeps the spec default
(`patchDeviceParams(descriptor, device)` gives the resulting map). A patch with
no `instrument` is an effect chain.

| Function                                           | What it does                                                                                              |
| -------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `validatePatch(patch, registry)`                   | Lists unknown devices, presets and parameters, values out of range, an effect in the instrument slot      |
| `createPatchDevice(registry, ctx, device)`         | Instantiates one entry with its preset, params and bypass                                                 |
| `createPatchEffects(registry, ctx, patch)`         | Instantiates the effects in order; all or nothing, so a patch that fails to load leaves nothing behind    |
| `replaceInserts(host, devices, { pinned })`        | Swaps a strip's or a bus's inserts after the pinned ones; returns what came off for the caller to dispose |
| `capturePatch({ id, name, instrument?, effects })` | Snapshots live devices as a patch                                                                         |
| `isPatch(value)`                                   | Structural check for a patch read back from storage                                                       |

Loading one onto an instrument track is three lines the host owns, because
only the host knows what to do with the instrument that leaves:

```ts
const effects = await createPatchEffects(engine.devices, ctx, patch)
const old = track.setDevice(await createPatchDevice(engine.devices, ctx, patch.instrument))
for (const device of replaceInserts(track.strip, effects)) device.dispose()
```

A host that keeps its chains in a score document loads a chain as an edit of
the document instead, so it is saved, logged and undone with everything else.
`patchEffectOps(score, owner, patch, { pinned })` gives the `device.remove` and
`device.add` operations for a track, group, return or `MASTER_OWNER`, with
instance ids nothing in the score has yet; applied as one `batch` the load is
one undo step, and the renderer makes the devices. `scoreDeviceFromPatch(id,
device)` is the single-device form.

```ts
const ops = patchEffectOps(document.score, 'pad', chain, { pinned: 1 })
arbiter.apply({ type: 'batch', ops, label: `Load ${chain.name}` })
```

An instrument preset goes onto an instrument track the same way:
`patchInstrumentOps(score, track, patch, { pinned })` gives a `device.replace`
for the track's own device (the preset's instrument with its settings) and
then the effect operations. The track keeps its strip, level and sends; a
track already playing that instrument keeps the instance and takes the
settings, and the renderer swaps any other instrument in on the same track
with the old one ringing out.

```ts
const ops = patchInstrumentOps(document.score, 'synth', preset)
arbiter.apply({ type: 'batch', ops, label: `Load ${preset.name}` })
```

A patch may name a note maker in front of its instrument (`Patch.maker`),
which writes the notes the instrument plays: see [makers.md](./makers.md).

## Rendering without an audio context

`renderPatch` (`./dsp`) instantiates the device modules directly and calls the
C ABI block by block: a phrase into the instrument, its output through each
effect in turn. Notes land on their exact sample, so the same patch gives the
same audio in Node, in a browser and in CI, which an `OfflineAudioContext`
does not (instrument notes carry no timestamp there).

```ts
import { renderPatch } from '@kieranklaassen/live-mix/dsp'

const audio = await renderPatch(patch, {
  durationSec: 8,
  sampleRate: 48000,
  phrase: { notes: [{ atSec: 0, durSec: 4, note: 62 }] }, // MIDI notes; gain defaults to 0.8
  normalizePeakDb: -6,
}) // { channels: [left, right], sampleRate }
```

| Option                    | Use                                                                                            |
| ------------------------- | ---------------------------------------------------------------------------------------------- |
| `phrase`                  | What an instrument patch plays                                                                 |
| `input`                   | What an effect chain processes, at `sampleRate`; silence follows it so the tail is heard       |
| `sample`                  | The sound a sample instrument (`grain-synth`, `sampler`) plays                                 |
| `skipSec`                 | Rendered and thrown away first, so a loop starts with the attack over and the reverb full      |
| `loopCrossfadeSec`        | Renders this much more and folds it over the start (equal power): the result loops seamlessly  |
| `loopFold`                | `'linear'` folds at equal amplitude: for a phrase played round again, where the two are alike  |
| `wholeFramePasses`        | `true` lays every pass of such a phrase on whole frames of the loop, a stroke the same in each |
| `fadeInSec`, `fadeOutSec` | Linear fades at the ends                                                                       |
| `normalizePeakDb`         | Scales the result to this peak, taken before the fades at the ends                             |
| `peakAfterFades`          | `true` takes that peak as the fades leave it, so what is handed back peaks where it is asked   |
| `gainDb`                  | A fixed gain for a result that is not brought to a peak; `normalizePeakDb` wins over it        |
| `sliceMs`, `signal`       | Hands the thread back every 12 ms by default so a page stays responsive; aborts on the signal  |
| `describe`, `compile`     | Where device ids are looked up and how a module is compiled (Node reads the files from disk)   |

`normalizePeakDb` takes the peak before the fades, as it always has: a result
whose largest sample lies inside a fade comes out under the level asked for,
and a recipe a host kept (a sound a person made, cut short with a fade) renders
sample for sample as it did. `peakAfterFades` asks for the other rule: the
level asked for is the level of what is handed back (`fadedPeakOf`).
`renderFactorySound` asks for it for the sounds that need it and are new with
it: a sound that keeps time and ends, which is often loudest in its last
moments (a rise that stops on a bar line would come out under its level,
because its largest sample is one the fade then takes down), and a sound made
from one part of a kit, which is brought to that part's peak. Every other
sound, every preview and every generated sound takes its peak before the
fades. Measured against the engine before the house pack, sample for sample:
193 renders a host makes for itself (a source through a reverb or an echo and
notes held on four instruments, cut at 1 and 3 s with fades of 0, 0.05, 0.5
and 2 s, a fade in, a loop, 60 generated sounds, 41 preset previews and 12
chain previews) are identical; with the peak taken after the fades for
everything, 28 of them came out 0.03 to 12.7 dB louder.
`gainDb` is for a result that keeps the level its devices put out, that much
up or down and nothing else, which is how one part of a kit keeps its place
under the kick (see [The bank](#the-bank)).

A phrase played round again (`loopFold: 'linear'`, with whole passes skipped
before the one that is kept) has every stroke rounded to its own frame, as it
always has. At a tempo where a loop, or a stroke's place in it, is not a
whole number of frames (a bar at 126 is 91,428.57 of them at 48 kHz) the pass
folded over the start then lies one frame off the pass that is kept, and the
fold mixes two copies of the first stroke a sample apart. On the Club Kit's
shaker at 126 that took 1.1 dB off the first stroke and 3.2 dB off it between
12 and 20 kHz (4.3 dB there on its eighth hats, 3.7 on its ride, and much the
same at 140).

`wholeFramePasses` asks for the other placing (`Round`): a note is rounded to
a frame inside its pass, and every pass starts a whole loop of frames after
the one before, so the same stroke is the same number of frames into every
pass (one written half a frame in goes up in every pass; its seconds would
put it a hair under the half in one pass and a hair over in the next). The
first stroke of each of those three then measures as it does at 120, to
0.1 dB in every band read, at 124, 125, 126, 128 and 140. The loops of the
house pack ask for it (`barsFramed`, `inTimeFramed`, `FactorySound.wholeFramePasses`);
no loop that shipped before does, and a host's own render does not unless it
says so, because the other placing is not the old one with a fault taken
out: it moves strokes by a frame, and for some instruments what comes out is
far from what did. Measured for the
95 loops of the bank that kept time before the house pack, placed the new
way at every whole tempo from 40 to 240 at 48 kHz: 13,930 renders differ from
the old ones, mostly by under 0.1 dB, but by up to 2.1 dB in the first 30 ms,
1.5 dB over a whole loop and 12.5 dB in 30 ms of one kalimba line. Between
the whole tempos and at 44.1 kHz it goes further: a whole loop 1.8 dB off,
and 30 ms of that kalimba line 21 to 22 dB off at 125.16 and 167.78, and at
137 at 44.1 kHz. Speed variants of loops that keep no time differ at
44.1 kHz too. So an older loop is placed by the arithmetic it always was:
7,076 renders of older loops and of what a host renders for itself, at whole
and fractional tempos and at six sample rates from 11,025 to 96,000 Hz, are
equal to the old engine's sample for sample.

Only WASM devices render this way (`canRenderPatch`): the node devices
(`delay`, `compressor`, `eq3`, `parametric-eq`, `filter`, `utility`,
`convolver-reverb`) and the worklet `ducker` need an audio context. That is
why the bank uses none of them. A patch of an instrument and two effects
renders eight seconds in roughly half a second to a second and a half.
`HeadlessContext` of `./headless` is an audio context for Node: with it a
score or a piece that has node devices in it renders there as well
([headless.md](./headless.md)).

`wasmDeviceDescriptor` returns a `WasmDeviceDescriptor`, which keeps its
`definition` (where its module is); `isWasmDescriptor` tells one from the
other kinds. A host with a WASM device of its own passes a `describe` that
knows it, as ambient-live does for its sine core.

## The bank

```ts
import {
  FACTORY_PRESETS, // FactoryPreset[]: an instrument and 1 to 4 effects
  FACTORY_CHAINS, // FactoryChain[]: 1 to 5 effects
  FACTORY_SOUNDS, // FactorySound[]: recipes, rendered when asked for
  FACTORY_PRESET_CATEGORIES,
  FACTORY_CHAIN_CATEGORIES,
  renderPresetPreview,
  renderChainPreview,
  renderFactorySound,
} from '@kieranklaassen/live-mix/dsp'
```

|             | Count | Groups                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| ----------- | ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Presets** | 1,908 | Twenty for each of the fifty-five stock instruments that came before the beat and breath devices, thirty for each of those six and 24 each for Hand Horn, Tierce Bells and Wheel and Dog, twenty for each of the twenty-five instruments of November (Walking Voices to Singing Sand), 24 more basses on the ones that were there before the bass instruments, and 32 with a note maker in front: pads, keys, basses, bells, strings, plucked, wind, voices, organs, drones, textures, drums                                                                                                                                                                                                             |
| **Chains**  | 385   | Space (44), echo (43), tape (43), motion (81), texture (78), pitch (66), master (30); every WASM effect is in at least one                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| **Sounds**  | 325   | Looping drones (19), pads (27) and textures (16), one-shots (22) and phrases (16, seven of which come round), nine made from other sounds; 68 of bass: single notes (23), held tones that loop (9) and lines that come round (36); 76 loops of drums (32), glitches (20) and pitched pulses (24); and 81 for house: on the Club Kit, grooves (12) and layers (24) that come round, fills (6) and single hits (15), then risers, sweeps and booms (12) and chord riffs and bass lines that come round (12). 174 keep time: those 76, 35 of the bass lines, and of the house sounds the grooves, layers, fills and riffs and nine of the risers and sweeps. Fifteen of those end: the fills and those nine |

The bank is data: importing it loads no module and touches no audio. A host
lists it before audio starts and renders only what someone asks to hear.

Beside the bank are the packs, a hundred presets each, and the sets, five
hundred presets of one instrument each, which are fetched apart from it: see
[Packs](#packs) and [Sets](#sets-of-one-instrument-instruments).

- `renderPresetPreview(preset)` plays the preset's phrase (its category's:
  a held chord for a pad, a broken chord for keys and plucked strings, six
  low notes for a bass with one of them reaching into the next, four strikes
  for a bell, one moving line for wind, a low fifth for a drone; `preview`
  overrides it) for eight seconds with the tail.
- `renderChainPreview(chain, { input })` runs the first six seconds of `input`
  through the chain and lets it ring for two more. Without an input a dry
  electric piano phrase plays (`CHAIN_PREVIEW_PATCH`, `CHAIN_PREVIEW_PHRASE`).
- `renderFactorySound(sound)` renders the recipe: a patch (a preset id or an
  inline patch), a phrase, a length, and for a loop the crossfade that closes
  it. A sound with a `source` (a granular cloud of the piano phrase) renders
  that sound first and plays it through a sample instrument.

All three come out at `FACTORY_PEAK_DB` (−6 dBFS peak), so nothing in a
browser list is louder than the entry above it. Every phrase stays on the
white keys, so previews and sounds sit together and inside a C major scale
lock; see below for other keys. A sound has a catalogue `number` that never changes (ambient-live's
sample id for it is a billion plus the number) and a `kind` that
`analyzeSound` must agree with, so the list can show the right icon before
the sound has been rendered.

One part of a kit is not brought to that peak. A sound that says `kitLevel`
(a layer, a fill, a single hit: a kick alone, a row of hats, a roll of
snares, one clap) is rendered with one fixed gain, the one that puts its
kit's hardest kick at the bank's peak (`KIT_LEVEL_DB`, 1 dB for the Club
Kit, the one kit that has such sounds), so each drum lies under the kick as
far as the kit has it. With every layer at −6 dBFS a row of hats peaked as
high as a kick: a deep kick, a snare, swung hats and congas laid over each
other summed to +0.41 dBFS, with the hats some ten dB over their place, and
a fill's hardest stroke stood 5 to 10 dB over the clap of the groove it was
laid on. At the kit's level the same four layers sum to −4.9 dBFS at 96, 120
and 126, four of the six fills meet the clap of a groove of their own
character within about 2 dB, and a single hit stands within about half a dB
of the same drum at the same stroke and length in a layer. These sounds peak
from −6.1 dBFS (the firm kick on every beat) through −11.9 (the clap) down
to −20.3 (one stroke of the shaker). So a hat alone is quieter than the
entry above it in a list, and `sound.kitLevel` says so before anything is
rendered. The Club Kit's layers, fills and single hits ask for it,
forty-five sounds; its grooves, each a whole kit, are brought to the peak
like everything else.

A sound made from one part of a kit (`source`) that says `kitLevel` has no
kit of its own to take a level from: it is brought to the peak of the part
it is made from, in whatever key that is. The two reverse crashes are the
crash hit played backwards on the sampler, its own samples in reverse order
(the two bars at half speed, an octave down), so their last moment is the
crash's first: at the crash's own peak (−14.2 dBFS at home) the last 50 ms
of each are within 1.5 dB of the first 50 ms of the crash hit laid where
they end, in all twelve keys at 96, 120 and 140. At the bank's peak they
would end 8 dB and more over it.

## The bank in another key

Every sound is written on the white keys: C major, A minor, D dorian and the
other modes of the same seven notes. So one transposition moves the whole
bank into any key, and every sound stays inside it.

```ts
import {
  factoryTranspose,
  renderFactorySound,
  transposeFactorySound,
} from '@kieranklaassen/live-mix/dsp'

const by = factoryTranspose({ root: 4, mode: 'minor' }) // E minor: -5, the shortest way (5 down to 6 up)
transposeFactorySound(sound, by).name // "Low drone A" for "Low drone D"
const audio = await renderFactorySound(sound, { transpose: by })
```

`transposeFactorySound` moves the notes, the devices that are set to a pitch
(the sympathetic strings' scale, a Thesis' centre) and the note names in the
name and description, which the bank writes in braces (`'Low drone {D}'`).
The id and the catalogue number stay, so it is the same sound to whatever
refers to it. A sound made from another one renders that one in the new key
and keeps its own notes. The three sounds of steady tones are retuned, by
under two cents, to a whole number of cycles per loop at render time
(`tuning: 'whole-cycles'`), in whatever key that is.

`keyChord(key, degree)` is one of the seven chords of a key, `chordTakes`,
`chordTones` and `chordName` say which colours (seventh, ninth, sus2, …) it
takes without leaving the key, which notes those are and what the chord is
then called.

## Sounds that keep time

A sound with a beat to it (a drum loop, a pulse, a bass line, a fill, a rise)
has a `bpm`: the tempo it is written at, 120 in everything the bank ships. It
is whole bars in four (one to eight of them: 2 to 16 s at 120) kept from a bar
line, a loop but for the few that end (below), every stroke on a grid counted
from it (a drum loop starts on the downbeat; a bass line that answers on the
offbeats starts with a rest; one upright bass line is in free time between
its bar lines), and it is played at any other tempo by moving the notes:
nothing is stretched.

```ts
import { renderFactorySound, soundAtTempo } from '@kieranklaassen/live-mix/dsp'

const audio = await renderFactorySound(sound, { bpm: 96, transpose: by })
soundAtTempo(sound, 96).durationSec // 5 for a loop of 4 s at 120: as many beats long
```

`soundAtTempo` gives the recipe as it is played at a tempo: every note as
many beats in and as many beats long, the sound as many beats long, and
`bpm` the tempo it is now at. A drum rings as long as it did, so only what
lies between the hits changes. An echo's `time` and an LFO's rate in the
patch follow (`TIMED_PARAMS` in `tempo.ts`: the five delays, the analog
delay's wobble, `tremolo`, `auto-filter` and the string machine's ensemble
speed), so a dotted-eighth echo is one at every tempo; a value the control
cannot reach is halved or doubled until it can, which is still on the beat
(a rate that runs forwards or backwards is halved towards rest). A sound can
name a control of its own instrument that is a length of time or a rate in
that sound alone (`timedParams`; every name must be a control the instrument
has): the two reverse
crashes say so of the sampler's `end`, which there is how much of the crash
one held key reads backwards, so the key reaches the crash's first sample on
the bar line at every tempo from 60 up (slower, a bar is longer than the
crash and the stretch is read twice). It is not a rule of the sampler: in
any other patch its End is a place in the recording and stays where it is. A loop's crossfade is never made longer than it is
written. The tempo asked for is kept inside `FACTORY_TEMPO_RANGE` (20 to
480). A sound with no `bpm` is the same sound at every tempo and comes back
as the same object, so a host can ask every sound for the piece's tempo and
key its store by `bpm` only where the sound has one.

A host that follows a tempo (ambient-live: its own, or an Ableton Link
session's) renders such a sound again when the tempo has settled and swaps
it under what plays it; what it painted with the sound is as many beats
long as before.

Most of what keeps time comes round. A fill or a rise keeps time and ends: a
`bpm` and no `loopCrossfadeSec`. It is whole bars played once from a bar
line, with no round played before it and no fold, and it stops on the bar
line it ends at, where a loop would carry the ring of its last strokes
round into its first. At another tempo it is as many beats long and
still ends on its bar line, so a fill laid in the last bar before a change
is over when the change comes, and a rise is at its top there. What a device
of its patch does in time follows too: an auto filter that opens once in
four bars at 120 opens once in four bars at 96, and the sampler of a reverse
crash reads as many beats of its crash at every tempo.
Until these, every sound with a `bpm` was a loop; a host that took `bpm` to
mean one should ask `loopCrossfadeSec`.

`sounds/rhythm.ts` is what these are written with: `row(key, 'X...x...', {
per, hold, swing, lateSec })` lays one voice out in steps (`X` loud, `x`,
`o`, `-` soft, `.` a rest; sixteen steps to the bar unless `per` says
otherwise, so a row `per: 12` is triplets and `per: 5` goes against the
four), and `bars(count, rows, { passes, crossfadeSec })` makes the rows a
loop of that many bars and sets `bpm`. A row shorter than the loop repeats
to fill it and has to fill it exactly. `inTime(seconds, strokes)` is the same
for a line written as strokes (`[atSec, durSec, note, gain]`), which a bass
line is: a note held over a bar line or reaching into the next one, where a
bass that slides, slides, has no place in a row of steps. `barsOnce(count,
rows, fadeOutSec?)` and `inTimeOnce(seconds, strokes, fadeOutSec?)` are the
two for a sound that keeps time and ends: the rows or the strokes played
once, as long as their bars. A fill is rows; a rise is one key or a chord
held from its first bar line to its last.

The bank's sounds that keep time are held to this by `time.test.ts`: whole
bars at 120, the same strokes in every round, kept from a bar line; the same
strokes on the same beats at 60, 90, 150 and 200; and rendered at 96 as many
beats long to the frame, at its level (the bank's, or its kit's), and still
round on itself. One that ends is held to its own form of it: whole bars at
120 with nothing skipped before them and no fold, every stroke inside them,
the same strokes as many beats in and as many beats long at those tempos,
and rendered at 96 as many beats long to the frame, at its level, starting
and stopping at rest. A sound added with a `bpm` is held to it by being
there. `renderFactorySound` takes the latency such a sound's devices report
out of its start (`alignLatency` in `renderPatch`: a tape is 415 frames
late), so two loops laid side by side land together.

A variant (`varySound`) of a sound that keeps time keeps time: touch moves a
stroke by at most `VARIATION_LIMITS.beatTimingSec` (10 ms) instead of the
`timingSec` a free phrase is given. A sound on a kit has no chord and no
note it stands on: pattern may rest any of its strokes but the first of a
pass, its lowest drum too (in a pitched phrase the lowest note always
sounds), and two neighbouring drums may change places. Speed plays a round
at double or half time and leaves a sound that keeps time and ends at its
own speed: at any other a fill would leave its beats.

### Kits

Three instruments have things for keys instead of pitches: `drum-kit`,
`glitch-kit` and `club-kit` (`KIT_INSTRUMENTS`, `isKitInstrument`). Each of
the twelve keys of an octave is one drum (every C the kick, every D the
snare) or one fault (a click, a pop, a cut of noise), the octave it is played
in tunes it, and a hit is a one-shot that note-off does not end
(`cpp/kit/keymap.h`). `KIT`, `CLUB` and `FAULT` in `rhythm.ts` name the keys.

The Club Kit has its kick, snare, rim, hats, shaker and clap on the keys
where the Drum Kit has them, and a crash, a ride, a cowbell and two congas
where the Drum Kit has its sub, brush, tick and toms (C#, D#, A#, A and B),
so a row written for one kit's kick and hats plays on the other, and a row
of toms does not. Everything of it with a pitch is on a white key with
`tune` at 0, the kick on G (F in its deep character), the congas on G and D,
the cowbell on D and A, and its `tune` follows the key as the other kits'
does (`PITCHED_PARAMS` in `key.ts`).

A sound played on a kit is marked `kit` by `sound()`, and
`transposeFactorySound` leaves its notes where they are (the kick stays the
kick in every key) and moves the kit's `tune` instead, so the drums are
tuned to the key of the piece. A variant of one never moves a chord or
detunes, and a host that snaps played notes to a scale has to leave a kit's
alone: seven of its twelve drums would be out of reach.

Presets of the kits are in the category `drum`, whose preview (`drum` in
`phrases.ts`) plays every one of the twelve keys over three bars at 120.

## New sounds from a seed

```ts
import { generateSound, renderGeneratedSound } from '@kieranklaassen/live-mix/dsp'

const sound = generateSound({
  seed: 20261002,
  kind: 'pad',
  key: { root: 2, mode: 'dorian' },
  degree: 3,
})
sound.name // "Shimmer pad Gsus2"
const audio = await renderGeneratedSound(sound)
```

`generateSound` makes a recipe and renders nothing. The seed decides which
instrument plays, how it is set and, for a phrase, the line; the key and the
chord (`degree`, 0 to 6; drawn from the seed when left out, the key's own
chord most often and never the diminished one) decide the notes. So the same
seed in another key is the same sound moved there, and a host that stores
`{ seed, kind, degree }` can make the sound again in whatever key the piece
is in. `kind` is one of `GENERATED_KINDS`: `drone`, `pad`, `texture`,
`oneshot`, `melodic`.

Every voice starts from a recipe of the bank and keeps what made it loop:
notes held through the fold, slow motion at whole cycles per loop, pure
fifths under a drone, and the whole-cycle tuning with a quarter turn for the
steady ones. `generate.test.ts` holds them to the bank's rules (every note in the key in
all six modes, the same devices in every key, one sound of every voice
rendered and classified).

What the bench says, so nobody has to find out again: of 250 generated
sounds across all keys and chords, 246 came out as the kind asked for; the
four that did not are drones whose level moves enough for `analyzeSound` to
call them pads (its line between the two is how flat the level is). Two
drone voices that crossed that line most of the time were taken out. The
bank itself, moved through all twelve keys, keeps its kind in 394 of 408
renders: the others are mostly the low drones a few semitones up, where
they move more.

## A variant of a sound

A sound is a recipe, so it can be played once more, differently:

```ts
import { describeVariant, renderFactorySound, varySound } from '@kieranklaassen/live-mix/dsp'

const vary = { seed: 4711, chords: 0.3, speed: 0, pattern: 0.2, touch: 0.25 }
const audio = await renderFactorySound(sound, { vary, transpose })
const variant = varySound(sound, vary) // the recipe, nothing rendered
describeVariant(sound, vary) // { chordSteps: -2, octaves: 0, rate: 1, rests: 1, swaps: 0, laterSec: 0 }
```

`varySound` gives the recipe of a variant and renders nothing. A seed is one
variant, always the same one. There are four kinds of difference
(`VARIATION_KINDS`), each with an amount of its own from 0 to 1; `amount` is
for every kind that is not given one. At 0 in every kind, or without a
variation, the sound itself comes back, the same object, so nothing about its
render changes; so does a sound a kind has nothing to work on (the speed of a
held chord, or of a fill, which keeps time and ends). A host that keeps the
seed and the amounts beside the sound's id has kept the variant. A new kind
is a new name in `VARIATION_KINDS` and a stretch of `vary.ts`; what the
others give for a seed does not move.

What each kind changes, in proportion to its amount (`VARIATION_LIMITS` is
what an amount of 1 allows):

| kind    |         | at 1    |                                                                                                                                             |
| ------- | ------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| chords  | chord   | 0.75    | the chance that the whole sound is played on another chord of the key: every note the same number of steps along the white keys             |
|         | voicing | 0.4     | the chance that a chord of three notes or more rings with one upper note an octave away                                                     |
|         | octave  | 0.2     | the chance, for each single note of a phrase, that it is played an octave away: never the first, never the lowest                           |
| speed   | rate    | 1 oct   | a phrase that ends is played from half to twice as fast, from its first note on; slower, it stops where the sound's last note was           |
|         | double  | 0.5     | the chance that a phrase played round is played at double time (twice in its length) or at half time (its first half over the whole length) |
| pattern | rests   | 0.4     | the share of a phrase's moments that rest, spread through it as evenly as they go: never the first, never the lowest note                   |
|         | places  | 0.35    | the chance that two neighbouring single notes of a phrase change places: never the first note, never the lowest                             |
|         | thin    | 0.4     | the chance that a chord of three notes or more sounds without one of its upper notes                                                        |
| touch   | timing  | 0.12 s  | a note is early or late, never by more than a third of the way to its neighbour; notes struck together move together                        |
|         | gain    | 3 dB    | a note is played harder or softer against the others; the hardest note of the variant is as hard as the sound's hardest                     |
|         | tuning  | 7 cents | not for a sound tuned to whole cycles                                                                                                       |
|         | start   | 4 s     | a held chord is taken up that much later, at another moment of whatever moves in its instrument                                             |

The methods are old ones. The chord is a weighted choice: a third down or up
first (two notes of a triad in common), a fourth or a fifth next (one), a step
last (none), and the further ones only come in above a third and two thirds
of the amount; no sound's lowest note is ever put on B, the one white key with
no fifth above it. The rests are a Euclidean rhythm: the moments that sound are spread
over the phrase as evenly as their number allows, turned so the first one
sounds. Everything else is a chance per note or per sound.

A host can also say the chord and leave only the rest to the seed:
`chord` in the variation is steps along the white keys from where the sound
is written, −3 to 3, and it stands in for the draw at any amount of
`chords`, 0 included, so `{ seed, chord: 2 }` is the sound a third up and
nothing else about it changed. `chordMoves(sound)` lists the steps a sound
can take, nearest first (never onto B, never out of range; where the near
way leaves the range the same chord an octave the other way is taken, and
`describeVariant` says how far the notes went), and `soundDegree(sound)` is
the white key it is written on, 0 for C to 6 for B: with `keyChord` and
`chordName` a host names the chord in whatever key it plays the sound in. A
chord a sound cannot take leaves it where it is written. Without `chord`
every variant is what it was before there was one.

The chord a sound is written on is the one its name says, the first note the
name has in braces ("Thumb dub line {A}m" is on A), and its lowest note where
the name has none. The two are the same for most sounds and differ for a bass
line that dips under its root, or a round whose lowest voice is not its root:
26 sounds of the bank and 156 of the packs. For those, `chordMoves` leaves
out the chord that the name makes B, and offers the one that only brings the
lowest note to B (C under "Thumb dub line", with the B below it), which they
can now be put on. The one exception is a sound that never plays the note it
is named by, because its instrument sounds it ("Tanpura pluck {D}" plays a G
and its first string gives the D): it is named by its title and is still
never put where its key is B. Nothing that could be played is taken away:
the step that is no longer offered still moves the notes as it did, so a
piece saved with it plays what it played. The chord a variant draws by
itself is unchanged too, and still goes by the lowest note, so a draw can
land one of those sounds on the chord its name makes B.

```ts
chordMoves(sound) // [1, -2, 2, -3, 3] for a sound written on C
varySound(sound, { seed: 1, chord: 3 }) // on the fourth, otherwise as written
varySound(sound, { seed: 7, chords: 0.4, touch: 0.5, chord: -2 }) // variant 7, on the sixth
```

What no kind changes: the instrument and its settings, the effects, the
length, the loop and its fold, the key, and the attack a sound starts on. In a
sound that ends, the notes it ends on are never later and no key is down
longer, so it still dies away inside its length. A sound made of another one
(`source`) has no chord of its own to move: its notes say how far the other
sound's audio is shifted.

Every factory sound is written on the white keys, and a chord is moved along
them. So a variant is made of the sound as written and transposed afterwards:
`renderFactorySound` does both in that order, and a host that keeps its own
copy of a varied recipe transposes that. Everything is drawn from the seed and
a note's own place in the phrase, never from a running count, and a phrase
that is played round (`cycled`) is varied as one pass and laid out again for
every pass, so the loop still meets itself, and a variant in another key is
the same variant moved there.

`vary.test.ts` holds each kind to its own business, holds a variant of every
sound of the bank and of every pack sound there is to what a sound must keep
without rendering, and renders ten by their touch and by every kind at once.
`FACTORY_REPORT=variants` is the bench: per variant what it does, how far it
is from its sound (`printDistance`, the same measure as `ALIKE`), the
loudness against the sound's, the kind the analysis gives, and whether it
comes round or ends as the sound does, with `KIND`, `LEVEL` (over 2 LU from
the sound), `SAME` (under 0.02 dB apart: nothing to hear), `OFFKEY`, `SEAM`,
`STEP-IN`, `CUT` and `LATE`.

```bash
FACTORY_REPORT=variants pnpm vitest run src/dsp/factory/__tests__/report.test.ts # two seeds of every bank sound, every kind at 1
FACTORY_REPORT=variants FACTORY_KIND=chords FACTORY_EVERY=4 pnpm vitest run src/dsp/factory/__tests__/report.test.ts # one kind alone
FACTORY_REPORT=variants FACTORY_AMOUNT=0.25 FACTORY_SEEDS=4 FACTORY_EVERY=5 pnpm vitest run src/dsp/factory/__tests__/report.test.ts
FACTORY_REPORT=variants FACTORY_PACK=<id> pnpm vitest run src/dsp/factory/__tests__/report.test.ts # a pack's sounds
```

What the bench says, so nobody has to find out again. Each kind alone at an
amount of 1, two variants of every fourth sound of the bank (25 sounds, 50
variants a kind); a variant's distance from its sound is the level between
the two renders, band by band.

| Kind    | Variants that differ | Distance, where they differ   | Loudness against the sound's       | What was flagged                                                                           |
| ------- | -------------------- | ----------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------ |
| Chords  | 34 of 50 (23 sounds) | 0.1 to 5.0 dB, half under 1.7 | within 1 LU for 28, 2.1 LU at most | two held chords moved to E and to D read 37 and 34 % on the black keys, from 14 and 13 %   |
| Speed   | 10 of 50 (5 sounds)  | 1.1 to 7.7 dB, half under 4.4 | over 2 LU for 3, 3.2 LU at most    | one slowed phrase ends at -58 dB, where the sound ends at -107                             |
| Pattern | 10 of 50 (5 sounds)  | 1.4 to 6.5 dB, half under 2.5 | over 2 LU for 3, 3.1 LU at most    | one phrase with four of its notes resting is called a one-shot by `analyzeSound`           |
| Touch   | 50 of 50 (25 sounds) | 0.1 to 2.2 dB, half under 1.0 | within 1 LU for 45, 2.0 LU at most | two pads are called another kind by `analyzeSound`, their level now moving across its line |

Every loop still comes round in every one of them, and none starts on a
step. Chords reaches every kind of sound but one played from a `source`;
speed and pattern are for phrases, so a bank of drones and pads is varied
mostly by its chords and its touch. The notes of a variant on another chord
are all of the key: the black-key share that rises is the overtones of a
chord on E, A or D, whose thirds and fifths lie closer to black keys than
those of a chord on C, F or G. A render is brought to the bank's peak
whatever is played, so a variant's loudness is not its sound's: a phrase at
double time, or with notes resting between the ones that are left, comes out
2 to 3 LU louder at an amount of 1. A host that minds can bring a variant to
its sound's loudness after rendering; the library does not. The draws that
ask only the seed (which chord, how fast, whether a held chord loses a note)
are the same for every sound at one seed, so a host should give each sound
seeds of its own, as it would anyway.

What varies least is a sound that is one note struck once: its tuning moves
by a few cents and, with chords up, it may sound an octave away or on
another step, and nothing else does, because the whole of a sound played
softer is not level-safe (a single high felt piano note played 3 dB softer
came out 4.6 LU quieter at the same peak). The share of a sound on the black
keys moves by a point or two under the touch, but for the gong wash, grains
of a source with no clear pitch: 10 to 41 % from one variant to the next, on
the same held note, as its grains fall.

One drum struck once does not vary at all. A sound on a kit has no chord and
is not detuned, its one stroke is its first moment, which stays where it is,
and the gain of a lone note comes back to itself, because the hardest note
of a variant is as hard as the sound's hardest. So a kit sound of one stroke
(each single hit of the Club Kit) is its own variant at every seed and
amount: `vary.test.ts` passes it by where it asks that another seed give
another phrase, and the bench says `SAME` on every variant of one.

A sound that keeps time and is read from another one (`source` and `bpm`) is
not detuned either: on a sampler a key off pitch is the other sound read
faster or slower, and a crash played backwards into a bar line would stop
short of its stick or reach it early (seven cents flat left the reverse
crash ending on a sample of 0.01 to 0.14 of full scale, the stick not
reached). The two reverse crashes are one held key each, so they too are
their own variants.

## A way of playing a sound

A variant is a sound played once more, differently, and then the same on
every pass. A way of playing gives a few takes of a sound that differ from
one another, to be played in turn:

```ts
import {
  describeTake,
  hasWays,
  playSound,
  renderFactorySound,
  takeOrder,
  wayTakes,
  waysFor,
} from '@kieranklaassen/live-mix/dsp'

waysFor(sound) // ['rising', 'there-and-back', …]: the ways with something to play on it
hasWays(sound) // true: whether it names any, asked no further than the first
const way = { way: 'rising', seed: 4711 }
const takes = wayTakes(sound, way) // { takes: 4, round: [0, 1, 2, 3], cut: false }
const audio = await renderFactorySound(sound, { plays: { ...way, take: 1 }, transpose })
const take = playSound(sound, { ...way, take: 1 }) // the recipe, nothing rendered
describeTake(sound, { ...way, take: 1 }) // { sounding: 9, resting: 0, moved: 7, shifted: 0, added: 0 }
lentNotes(drone) // [52, 55, 60]: what a way is lent on a drone that holds one C
takeOrder('dealt', takes, { length: 16, seed: 4711 }) // [3, 1, 0, 2, 0, 3, 2, 1, 2, 0, 1, 3, 0, 1, 3, 2]
```

A way is a named rule that writes the notes of a take from the sound's own
notes, its key, a seed and one amount, `far`. There are twenty (`WAYS`) in
six families (`WAY_FAMILIES`): each row has an id, a name of 24 characters at
most, words for an info view, what the way needs of a sound, and what `far`
changes with where it stands when a host names none. The table is
[ways-generated.md](./ways-generated.md), written from the code. A host that
keeps the way's id, the seed and `far` beside the sound's id has kept every
take. A new way is a row with its rule in a family's file under
`src/dsp/factory/ways/`; what the others give does not move.

A held sound of one note or two. A way deals a chord, and a drone has none
to deal. So a held sound with fewer than two notes above the one it stands on
is read with notes lent to it from its key: the third, the fifth and the
octave above the standing note, where the sound does not hold them already,
until three notes are above it. `lentNotes(sound, key)` lists them, low to
high, for a host to say. A lent note is as hard as the sound's hardest note,
or as the same note an octave under it, and a way holds, strikes and rests
it as it does the sound's own. It sounds only in a take: the sound without a
way is as written. No note is lent over the top of the range, so a held note
within a third of it still has nothing to play. A held chord with two notes
above the one it stands on is dealt as it is written, and nothing is lent to
a phrase or to keys that are not pitches.

How takes are counted. A rule is asked for one turn at a time and gives one
pass of notes; it does not say how many takes it has. The engine asks for
sixteen turns. Turns with the same notes are one take, and the round is the
shortest run of turns that all sixteen repeat: the order the way itself
plays its takes in, where a take may come more than once (`[0, 0, 0, 1]` is
three turns at home and one away). A way has two takes to eight. A ninth
different take cuts the round at eight, and `cut` says so: the last take of
a cut round does not lead back into its first. A round longer than eight
turns does not show twice in sixteen, so it is asked for once more, and
where the turns after it do not play it again, `cut` says that too: the
round is not the whole of what the way plays. A way that gives fewer than
two different takes on a sound has nothing to play there. `wayTakes` then
gives `takes: 0` and a `refusal` in a few words ("Needs a phrase.", "Needs a
held chord.", "Its keys are not notes.", "Its loop is all crossfade.",
"Every take of it comes out the same."), `waysFor` leaves the way out, and
`playSound` gives back the sound itself, the same object, as it does without
a way, for a way the table does not have, and for a take that is the sound
as written. So nothing that renders without `plays` renders differently.
What a way has to play on a
sound changes with `far`: `waysFor(sound)` asks each way at the `far` it
stands at, `waysFor(sound, { far })` at another, and a host that moves `far`
asks `wayTakes` again, since a render with a way that has nothing to play is
the sound as written and says nothing.

What a take keeps:

- The instrument and its settings, the effects, the length, the loop and its
  fold. Every take of a sound is as long as the sound and loops where it
  loops, so takes can stand in one clip's turns.
- The key. Most ways deal the pitches the sound already has. One note slips
  and Two readers move a note along the key, past half of `far` the ways of
  the first family play the chord's notes an octave up as well, and a held
  sound of one note or two is lent notes of the key (above), all inside the
  range `vary.ts` keeps. A factory sound is played as it is written, on
  the white keys, and transposed afterwards: `renderFactorySound` reads no
  `key` from the playing. A sound in another key names it (`key` in the
  playing); `renderGeneratedSound` names the sound's own, and `playSound`,
  `wayTakes`, `waysFor` and `describeTake` are told it by the host.
- The note the sound stands on, its lowest. Every moment that holds it is
  left exactly as written, and a way deals the other moments. No take has a
  note under it.
- The level. The hardest note of a take is as hard as the sound's hardest.
- The attack. The first note stays where it is and none comes ahead of it.
- A held chord: a note the sound does not strike is struck inside the loop,
  from a crossfade's length in, so no attack lies under the fold, and a note
  that enters stays down past everything that is rendered, as the written
  chord does. A lent note that a way holds is down from the start, as the
  written notes are.
- A phrase played round: a take is one pass, laid out again for every pass,
  so the loop still meets itself.
- A phrase that ends: no note is struck later than the last written note and
  no key is down longer. Echoes is the one exception: its repeats come after
  the hit, inside the sound's length, the last struck before three quarters
  of it.

A sound whose keys are not pitches (a kit, or a sound made of another
sound's audio) keeps every note on a key it is written on, so it is played
only by the ways that change when notes sound: the Counting family, Gather,
and Echoes on one hit.

`plays` and `vary` go together (`playAndVarySound`): the way writes the
notes, the variant gives its chord and its touch, the key and the tempo come
last. Where a way has takes on a sound, two things about the variant are
decided for all the takes at once, and not take by take:

- The chord. It is the one the variant puts the sound as written on
  (`describeVariant(sound, vary).chordSteps`), and every take stands on it.
  Where a take has a note the sound does not (the octave above, past half of
  `far`) and that note would leave the range there, all the takes stand on
  the same chord an octave the other way, or stay where they are written
  when neither fits. Asked of each take's own notes, one take would go up
  and the next down.
- The speed and the pattern are not read. Both are worked out from the notes
  they are given: they would slow one take and not the next, and rest the
  notes the way put there, until two takes are the same notes.

The take that is the sound as written is one of the takes: it stands on
their chord, at their speed. Where the way has nothing to play, `plays`
changes nothing and the variant is the whole variant. A host that wants a
variant whole, its speed and rests included, and that variant played a way,
asks the way of the varied sound: `playSound(varySound(sound, vary), plays)`,
with `waysFor` and `wayTakes` asked of the varied sound as well: a variant
has notes of its own, and what a way has to play on them is for the variant
to say.

The orders. `takeOrder(order, takes, { length, seed, holds })` lists take
numbers for a stretch of passes, for a host to name in a clip's turns.
`TAKE_ORDERS` has four: in turn is the way's own round over and over; dealt
plays every take once before any comes twice, in an order drawn anew for
each deal, never the same take twice running; mostly stays keeps a take for a
few passes, moves to the one beside it and finds its way back; grows plays
the first take, then the first two, then the first three, until all have
played. `holds` keeps each place for that many passes. An order gives the
nearest length its rule allows, and holds its rule where the end of the list
meets its start, since a clip plays the list round. That length is never
less than one go through the rule and so may be more than asked: in turn
plays the way's round whole at least once, each place held for `holds`
passes (a round of sixteen held for eight is 128 passes, whatever was
asked). A host with a limit of its own checks the list it gets. A list too
short to go out and come back (under six places) is, in mostly stays, the
first take and the one beside it, half each and two places each at the
least; grows plays its first two rows at the least. So no order names the
first take alone, however short the length and however long the hold: a clip
plays the list round, and such a list would never leave it. A `length` under
one pass, or a `length` or `holds` that is no number, gives no list. A
`length` past 4,096 passes is read as 4,096 and a `holds` past 64 as 64.

What decides a take is the sound, the way, the seed and `far`, and nothing
else: no stroke, clip or host id, so two strokes of one sound share their
takes. Most ways count and draw nothing. Of the twenty only One note slips
reads the seed (which notes slip, in which order, up or down); for the
others every seed gives the same takes, and what a seed changes is the order
they are dealt in.

Nobody has listened to any of it. Every claim here is a property of the
notes or a measurement of a render: which ways are worth keeping is for an
ear to say.

`ways.test.ts` and a test for each family hold each way to its own business
on phrases written for it. `ways-bank.test.ts` holds every way to what a
take keeps on every sound of the bank and of every pack it has takes on,
without rendering, and `ways-render.test.ts` renders a few.
`FACTORY_REPORT=ways` is the bench: for each sound and each way that has
takes on it the takes and the round, and per take what it does (notes
sounding, resting, moved, shifted, added), how far it is from its sound
(`printDistance`), its loudness against the sound's and the kind the
analysis gives, with `KIND` (another kind than its sound is found to be),
`SEAM` (does not come round where the sound does), `LEVEL` (over 2 LU from
the sound) and `SAME` (under 0.02 dB from an earlier take of the same way:
nothing to hear). It ends with a row per way of what was flagged and a row
per way of the sounds of each kind it has takes on.

```bash
FACTORY_REPORT=ways FACTORY=thumb-dub pnpm vitest run src/dsp/factory/__tests__/report.test.ts # one sound, every way
FACTORY_REPORT=ways FACTORY_EVERY=4 pnpm vitest run src/dsp/factory/__tests__/report.test.ts # every fourth sound of the bank
FACTORY_REPORT=ways FACTORY_WAY=echoes FACTORY_FAR=1 pnpm vitest run src/dsp/factory/__tests__/report.test.ts # one way, as far as it goes
FACTORY_REPORT=ways FACTORY_PACK=<id> FACTORY_WAV=tmp/wav pnpm vitest run src/dsp/factory/__tests__/report.test.ts # a pack's sounds, the takes kept
```

What the bench says, so nobody has to find out again. Every way at the
`far` it stands at, seed 1, on every fourth sound of the bank (82 sounds):
1,778 takes rendered. A take's distance from its sound is the level between
the two renders, band by band.

| Way                  | Sounds | Takes | `KIND` | `SEAM` | `LEVEL` | `SAME` | Sounds with a flag |
| -------------------- | ------ | ----- | ------ | ------ | ------- | ------ | ------------------ |
| `rising`             | 22     | 86    | 4      | 0      | 7       | 0      | 6 of 22            |
| `there-and-back`     | 22     | 93    | 6      | 0      | 9       | 0      | 7 of 22            |
| `outside-in`         | 22     | 86    | 3      | 0      | 10      | 0      | 7 of 22            |
| `carry-on`           | 12     | 72    | 1      | 0      | 5       | 0      | 5 of 12            |
| `counted-rests`      | 40     | 146   | 21     | 0      | 6       | 0      | 16 of 40           |
| `leave-one-out`      | 38     | 250   | 18     | 0      | 5       | 0      | 11 of 38           |
| `turning-rests`      | 41     | 228   | 25     | 0      | 4       | 0      | 13 of 41           |
| `sliding-window`     | 28     | 110   | 15     | 0      | 5       | 0      | 13 of 28           |
| `gather`             | 41     | 154   | 32     | 0      | 11      | 0      | 23 of 41           |
| `one-note-slips`     | 15     | 67    | 0      | 0      | 0       | 0      | 0 of 15            |
| `climb`              | 15     | 50    | 1      | 0      | 4       | 0      | 4 of 15            |
| `lean`               | 11     | 44    | 0      | 0      | 1       | 0      | 1 of 11            |
| `neighbours-swap`    | 11     | 60    | 2      | 0      | 2       | 1      | 3 of 11            |
| `home-and-away`      | 15     | 30    | 0      | 0      | 0       | 0      | 0 of 15            |
| `staggered-entries`  | 7      | 23    | 2      | 0      | 1       | 0      | 2 of 7             |
| `voices-come-and-go` | 7      | 23    | 1      | 0      | 0       | 0      | 1 of 7             |
| `unequal-rounds`     | 7      | 38    | 2      | 0      | 6       | 0      | 3 of 7             |
| `echoes`             | 15     | 90    | 51     | 0      | 23      | 0      | 12 of 15           |
| `two-readers`        | 14     | 54    | 0      | 0      | 0       | 4      | 1 of 14            |
| `in-the-gaps`        | 13     | 74    | 1      | 0      | 0       | 0      | 1 of 13            |

Every take of a loop comes round where its sound does: no `SEAM` in 1,778
takes. Five takes cannot be told from an earlier take of their way: their
notes differ and their renders do not, to within 0.02 dB. One is Neighbours
swap's on "Eighths sequence"; four are Two readers' on "Vibes quintuplets",
where the second voice adds two soft notes to a pass of eighteen and stays
out of the moments that hold the note the sound stands on. `KIND` is about
the analysis and not about the notes. A beat with moments resting is called
a phrase or a one-shot (the Counting family, and Gather, whose first step is
a quarter of the beat), and a hit with repeats after it is called a phrase
(Echoes, 51 of its 90 takes). Two ways are flagged on most of the sounds
they have takes on: Echoes (12 of 15) and Gather (23 of 41).

A render is brought to the bank's peak whatever is played, so a take's
loudness is not its sound's. `LEVEL` is Echoes' in 23 of its 90 takes, from
4.2 LU under the sound to 2.9 over; Gather's first step is up to 6 LU under
its beat; and about a tenth of the takes of the first family are over 2 LU
off, 3.7 at most. The ways that move pitches on a phrase's own moments or
add a few notes to it are the near ones: One note slips, Lean, Home and
away, Two readers and In the gaps stay within 2.2 LU, and half of their
takes are under 0.8 dB from the sound. Sliding window is the furthest (half
of its takes about 7 dB from the sound or more), Gather next (half over
5.5 dB), then Echoes (half over 4 dB). As with a variant, a host that minds can bring a take to its
sound's loudness after rendering; the library does not.

Where a turn of a way is the phrase as written (the first of Counted rests,
One note slips, Climb, Lean and the two trades, the last of Gather), that
take is the sound itself and renders as it. A round is cut at eight takes on
56 of the 1,604 pairs of a sound of the bank and a way that has takes on it:
Carry on 27, Turning rests 15 (a phrase whose number of moments is a prime
above eight), There and back 7, Unequal rounds 3 (five notes or more above
the lowest), Rising 2 and Outside in 2. At the `far` each way stands at no
round of the bank is cut for not coming round; with `far` at nothing Turning
rests on "Eighths sequence" is.

How far the ways reach, counted over the whole bank without rendering: the
sounds of each kind a way has takes on.

| Way                  | Drones (25) | Pads (32) | Textures (22) | One-shots (65) | Phrases (27) | Beats (154) | All (325) |
| -------------------- | ----------- | --------- | ------------- | -------------- | ------------ | ----------- | --------- |
| `rising`             | 4           | 22        | 4             | 1              | 21           | 34          | 86        |
| `there-and-back`     | 4           | 22        | 4             | 1              | 21           | 34          | 86        |
| `outside-in`         | 4           | 22        | 4             | 1              | 21           | 34          | 86        |
| `carry-on`           | 0           | 1         | 0             | 1              | 17           | 34          | 53        |
| `counted-rests`      | 0           | 2         | 0             | 2              | 25           | 134         | 163       |
| `leave-one-out`      | 0           | 2         | 0             | 2              | 22           | 130         | 156       |
| `turning-rests`      | 0           | 2         | 0             | 2              | 25           | 132         | 161       |
| `sliding-window`     | 0           | 0         | 0             | 0              | 13           | 103         | 116       |
| `gather`             | 0           | 2         | 0             | 2              | 25           | 135         | 164       |
| `one-note-slips`     | 0           | 2         | 0             | 1              | 21           | 34          | 58        |
| `climb`              | 0           | 2         | 0             | 1              | 21           | 34          | 58        |
| `lean`               | 0           | 0         | 0             | 0              | 18           | 33          | 51        |
| `neighbours-swap`    | 0           | 1         | 0             | 0              | 17           | 34          | 52        |
| `home-and-away`      | 0           | 2         | 0             | 1              | 21           | 34          | 58        |
| `staggered-entries`  | 4           | 20        | 4             | 0              | 0            | 0           | 28        |
| `voices-come-and-go` | 4           | 20        | 4             | 0              | 0            | 0           | 28        |
| `unequal-rounds`     | 4           | 20        | 4             | 0              | 0            | 0           | 28        |
| `echoes`             | 0           | 3         | 4             | 62             | 1            | 0           | 70        |
| `two-readers`        | 0           | 1         | 0             | 1              | 20           | 30          | 52        |
| `in-the-gaps`        | 0           | 1         | 0             | 0              | 19           | 30          | 50        |
| no way at all        | 21          | 7         | 14            | 1              | 1            | 19          | 63        |

Most drones of the bank have no way to play them: 21 of 25. A drone is
mostly one held note (13 of them) or two (8), and a way that deals a chord
needs two notes above the one the sound stands on: the Held family says so,
and the first family finds every take of two held notes the same. Past half
of `far` the first family has the octave above to deal as well, and then
plays those eight drones and the two textures of two held notes. Held
sounds of one or two notes, and held sounds made of another sound's audio,
are also most of the 14 textures and 7 pads without a way. Of the 19 beats
without one, 16 are a pulse on one note or one chord,
where every moment holds the note the sound stands on and no way deals
those, and 3 are one stroke of a kit played round. Echoes plays 62 of the
65 one-shots and little else does: a one-shot is one hit. Ways for one or
two held notes, and for a pulse, are not in this catalogue.

## What the bank is held to

`src/dsp/factory/__tests__/factory.test.ts` renders every entry with the
committed modules and fails the build when one leaves these limits:

| Entry  | Rule                                                                                                                                                                                                                                          |
| ------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| All    | Kebab-case id unique across presets and chains, name of at most 24 characters and unique, a one-sentence description of at most 140 characters, every device, preset and value valid                                                          |
| Bank   | Twenty presets per instrument, twenty chains per group, two presets per category, every WASM effect used somewhere, no two presets and no two chains set exactly alike                                                                        |
| Preset | Raw preview peak at or below −8 dBFS, loudest 400 ms between −30 and −22 dBFS, side no louder than mid, no DC offset; no two presets of one instrument within 1 dB of each other in sound                                                     |
| Chain  | On the dry phrase: peak at or below −5 dBFS, within 4 LU of the dry input, no DC offset, and it changes the sound                                                                                                                             |
| Sound  | 2 to 32 s, peak at −6 dBFS or at its kit's level, not near-silent, `analyzeSound` gives its `kind` or cannot be asked, a name of at most 24 characters in every key, a loop comes round on itself, a sound that ends starts and stops at rest |

One part of a kit (`kitLevel`) is held to its kit's level in place of the
peak (`atItsLevel` in `sound-measure.ts`): never more than a dB over
−6 dBFS, where the kit's hardest kick is, and no more than 20 dB under it,
which is room for a ghost of a shaker. It may be as quiet as −50 LUFS, where
every other sound is held over −40 (`quietestLufs`). `time.test.ts` and
`vary.test.ts` ask the same level of it at another tempo and of its
variants. `kit-level.test.ts` holds what the level is for: every sound that
says `kitLevel` is played on a kit that has one (`KIT_LEVEL_DB`) or is made
from a sound that is, a reverse crash peaks where its crash does, the firm
kick on every beat peaks within half a dB of the bank's peak with the clap
4 to 8 dB under it and the sixteenth hats 9 to 13, the hats peak the same at
96, and a kick, a clap, sixteenth hats and offbeat open hats laid over each
other peak between −7.5 and −3 dBFS.

The analysis cannot be asked about every beat. It holds the hits it hears to
a straight grid and wants four of them before it says `beat`, so it reads no
tempo from swung sixteenths (it still reads one at a swing of 0.06 of a
step, 7.5 ms at 120, and none from 0.08; the bank's swung rows are at 0.2),
from a roll in thirty-seconds, or from one crash in four bars, and it calls
such a sound a texture, a phrase or a one-shot. So a sound on a kit that
keeps time, with a stroke written more than 2 ms off a straight sixteenth
or with fewer than four hits in a round, is a beat by the bank's word
(`beatTheAnalysisLoses`): where the analysis gives another kind for one, the
test asks only that the bank says `beat`. Eight sounds lean on it, all on
the Club Kit: two grooves with swung hats (403, 408), the swung hats, the
swung shaker, the swung tops and the one crash in four bars (423, 425, 433,
436), and the two fills that end in thirty-seconds (438, 441). They are
named by id (`BEATS_THE_ANALYSIS_LOSES`), since the rule is also true of
thirteen sounds the analysis reads as they are (the soft kit's triplets and
fives, a clap laid 15 ms late): those stay held to what it finds, and a
sound joins the eight when it is measured, not when it is written.
`sound.kind` is right for them; a host that runs `analyzeSound` on the
render gets the other answer and no tempo.

How a sound starts, ends and wraps is held to the measure a host enters and
leaves a clip by (`src/core/clips/seam.ts`): a loop `comesRound` (its last
samples lead into its first with no step larger than the steps inside it),
and a sound that ends neither `entersOnStep` nor `leavesOnStep`. A host that
lays a factory loop end to end therefore has nothing to mend at the wrap.

A sound that shipped stays what it was. `shipped-sounds.test.ts` holds every
number to the id, length and whether it loops that it first shipped with
(`shipped-sounds.json`), because a host stores a sound by its number and
strokes are painted to its length: a number is never reused or given to
another sound, and a sound that is to be longer, shorter or looped is a new
sound with a new number.

The bank as written sits inside them: preset previews have their loudest
400 ms between −30 and −22 dBFS with peaks under −8.5 (Muted echo pattern and
Muted acoustic echo shipped at −33 and stay there), chains come out between
3.7 LU under the dry input and 2.8 LU over it (but for Night shortwave, a
narrow radio band that fades by design and sits 6 LU under it), stereo width
(side over mid) runs from mono to −2 dB with half the presets between −13 and
−5, and a whole patch costs at most 8 % of real time on the bench (a chain
at most 5 %).

Two things the whole bench shows that the rules do not hold. Across
instruments, three pairs of organ presets measure under 1 dB apart on the
organ phrase (Clarinet stop organ and Flugelhorn organ, Hollow glass organ
and Tape flute pipes, Saw rotary organ and Rotor brass organ): the
rule is for presets of one instrument, and these are different instruments
under the hands. And nineteen of the thirty master chains sit within
0.3 dB of another on the dry phrase, because a master chain is meant to do
little to a phrase that peaks at −10 dBFS: they part when they are driven.

### The bench

`report.test.ts` is skipped in a normal run. With `FACTORY_REPORT` set it
prints one line per entry to `tmp/`:

```bash
FACTORY_REPORT=presets FACTORY_DEVICE=choir pnpm vitest run src/dsp/factory/__tests__/report.test.ts
cat tmp/factory-presets-choir.txt
# worn-tape-choir  peak -12.4 dB  lufs -21.7  loudest -24.7 dB  attack 0.15 s  tail -29.8 dB  centroid 818 Hz  width -5.4 dB  6.3% rt
FACTORY_REPORT=chains  pnpm vitest run src/dsp/factory/__tests__/report.test.ts # first line is the dry input
FACTORY_REPORT=sounds  pnpm vitest run src/dsp/factory/__tests__/report.test.ts # with the kind the analysis gives
FACTORY_REPORT=devices pnpm vitest run src/dsp/factory/__tests__/report.test.ts # every device, parameter and preset
FACTORY_REPORT=keys    pnpm vitest run src/dsp/factory/__tests__/report.test.ts # every sound in all twelve keys
FACTORY_REPORT=generated FACTORY_SEEDS=40 pnpm vitest run src/dsp/factory/__tests__/report.test.ts # that many seeds of each kind
FACTORY_REPORT=ways    FACTORY_EVERY=4 pnpm vitest run src/dsp/factory/__tests__/report.test.ts # every fourth sound, every way that plays it
FACTORY_REPORT=chains  FACTORY_CATEGORY=tape pnpm vitest run src/dsp/factory/__tests__/report.test.ts # one group of chains
FACTORY_REPORT=stress  FACTORY_DEVICE=choir  pnpm vitest run src/dsp/factory/__tests__/report.test.ts # presets pushed, see below
FACTORY_REPORT=stress  FACTORY_CATEGORY=tape pnpm vitest run src/dsp/factory/__tests__/report.test.ts # chains pushed
# FACTORY=<part of an id> narrows any of them; FACTORY_WAV=tmp/wav keeps the audio
```

A line of `presets` or `chains` ends, in capitals, with where the entry leaves
what the bank is held to: `PEAK`, `LOUD`, `QUIET`, `DC` and, for a preset,
`WIDE` (side over mid). Before the lines come the faults that need no render:
`INVALID` (a device, preset or value that does not exist, or too many
effects), `LONG` (a name over 24 characters or a description over 140),
`WORDS` (a description that is not a sentence, a name ending in a digit),
`TWICE` (a name or id used before) and `SAME` (settings exactly those of
another entry). After them, under "nearest in sound", every entry is listed
with the one it sounds most like and how far off that is, nearest pairs
first, with `ALIKE` on a pair under 1 dB apart (0.3 dB for chains, which all
carry the same phrase): `printDistance` in `render-support.ts`, the level over
time, the spectrum and the width of two renders compared.
`FACTORY_WITH_PACKS=1` compares a preset with the pack presets of its
instrument as well, so a new preset is not a pack preset under another name.

`stress` asks what the level limits do not. A preset is left to ring for
half a minute (`GROWS` when the end is louder than the middle, `RINGS` when
it is still within 20 dB of its loudest second), played with eight keys at
full velocity (`HOT` over −1 dBFS) and with one key at each end of the
keyboard (`NAN`). A chain is fed the dry phrase for half a minute, the phrase
at −1 dBFS (`HOT` over full scale) and nothing at all (`NOISE` when it puts
out more than −60 dBFS by itself). These are prompts and not rules: a held
drone rings because it is one, and a preset that says it holds its last
chord is meant to.

`FACTORY_NUMBERS=135-140` narrows `sounds` and `keys` to a range of catalogue
numbers. A line of `sounds` adds to the measurements below: the kind the
analysis gives with what it went on (`hits`, `flat`, `tonal`); for a loop
whether it comes `round`, `fold` (the level over the crossfade against the
same stretch rendered straight: a seam that swells or dips) and `swing` (the
loudest second against the quietest); for a sound that ends, `lead` (silence
before it starts) and `end` (the level it stops at). Then, in capitals, what
wants a look: `KIND`, `QUIET` or `LOUD` (outside the band for its kind:
drones −19 to −12 LUFS, pads −22 to −13, textures −25 to −15, one-shots and
phrases −24 to −13, beats −36 to −13: a line on a grid reads as a beat, and
so do a few clicks with silence between them), `DC`, `WIDE` (side within 1.5 dB of mid), `NAME` (over
24 characters in some key), `SLOW` (over 12 % of real time), `SEAM`, `FOLD`
(over 1.5 dB), `STEP-IN`, `CUT`, `LATE`. They are prompts and not rules:
`FOLD` on waves that are between two swells at the wrap is the waves. A beat
the analysis cannot be asked about (`beatTheAnalysisLoses`) is printed with
both words, `kind texture (says beat)`, and no `KIND`; a line of `keys`,
which ends in `(WRONG)` where the kind found in that key is not the sound's,
says the same for one in every key. One part of a kit (`kitLevel`) is
`QUIET` under the −50 LUFS it is held to and not under the band of its kind.

`peak` is the sample peak, `lufs` BS.1770 integrated loudness, `loudest` the
RMS of the loudest 400 ms, `attack` the time to within 6 dB of the loudest
50 ms, `tail` the last half second relative to the loudest part, `centroid`
where the energy sits, `width` side over mid (above 0 dB collapses in mono)
and the last column the render cost.

## Adding to the bank

1. A preset goes in `src/dsp/factory/presets/<instrument>.ts`, a chain in
   `chains/<group>.ts`, a sound in its family's file under `sounds/` with the
   next free `number` (numbers are never reused). New entries go after the
   ones that are there: a preset or chain that shipped keeps its id, its name
   and every value, because a host stores it by id and someone may have saved
   a piece on it.
2. Run the bench for it and bring it inside the limits with the instrument's
   volume or an effect's mix, not by leaving it. Run it with
   `FACTORY_WITH_PACKS=1` and as `stress` too, and listen for what the
   figures cannot say: a single note through a stereo reverb can sit far to
   one side while the preview chord measures centred (see the devices below).
3. A new sound gets its row in `shipped-sounds.json`:
   `UPDATE_SHIPPED_SOUNDS=1 pnpm vitest run src/dsp/factory/__tests__/shipped-sounds.test.ts`.
4. A new preset or chain is measured for the search of `./headless`:
   `node scripts/measure-bank.mjs` ([what ships is measured](./contributing.md#conventions)).
5. `pnpm vitest run src/dsp/factory` must pass.

### Writing a sound

The sounds are in `src/dsp/factory/sounds/`, a file per family, put together
in order in `index.ts`:

| File                   | Numbers    | What                                                                                               |
| ---------------------- | ---------- | -------------------------------------------------------------------------------------------------- |
| `first.ts`             | 101 to 134 | The first thirty-four, of every kind                                                               |
| `drones-held.ts`       | 135 to 140 | Held notes on the acoustic and modelled instruments                                                |
| `drones-synth.ts`      | 141 to 146 | Synthesizer drones                                                                                 |
| `pads-synth.ts`        | 147 to 153 | Synthesizer chords that move                                                                       |
| `pads-acoustic.ts`     | 154 to 160 | Strings, brass, voices, reeds and flutes in chords                                                 |
| `textures.ts`          | 161 to 170 | Weather, water, night, rooms and machines: no pitch                                                |
| `oneshots.ts`          | 171 to 184 | One note or one chord, struck or plucked, that rings out                                           |
| `phrases.ts`           | 185 to 194 | Short phrases on one instrument, most of which come round                                          |
| `made.ts`              | 195 to 200 | Sounds made from another sound of the bank, through a sample device                                |
| `bass-notes.ts`        | 201 to 232 | Single bass notes on the five bass instruments, and held bass tones that loop                      |
| `bass-lines-synth.ts`  | 233 to 252 | Bass lines that come round on the sub, FM, acid and ladder basses, written at 120                  |
| `bass-lines-played.ts` | 253 to 268 | Bass lines that come round on the string bass: fingers, a pick, a fretless, an upright             |
| `beats-drums.ts`       | 301 to 332 | Loops on the Drum Kit that keep time: one drum, patterns, patterns through an echo or a tape       |
| `beats-glitch.ts`      | 341 to 360 | Loops on the Glitch Kit that keep time: clicks, cuts, static and pips on a grid                    |
| `beats-pulses.ts`      | 371 to 394 | Pitched loops that keep time, on the stock instruments: a pulse, a figure, a chord through an echo |
| `club-grooves.ts`      | 401 to 412 | Whole grooves on the Club Kit that keep time: a kick on every beat and what goes over it           |
| `club-layers.ts`       | 413 to 436 | One part of a groove alone on the Club Kit, to stack: kicks, claps, hats, congas, tops, a crash    |
| `club-fills.ts`        | 437 to 442 | Fills on the Club Kit, a bar or two that keep time and end on a bar line                           |
| `club-hits.ts`         | 451 to 465 | One drum of the Club Kit struck once: the twelve drums, a deep kick, and two in a hall             |
| `house-lifts.ts`       | 471 to 482 | Risers and sweeps that keep time and end on a bar line, and impacts for the beat after a build     |
| `house-riffs.ts`       | 491 to 502 | Chord riffs on three progressions and bass lines for under them, four bars that come round         |

The last six are the house sounds, 81 made to be laid together at one
tempo: a groove or a stack of layers, a riff and its bass line, a fill in
the last bar before a change, a riser into it and an impact on the beat
after. The layers, fills and hits keep the kit's own level (`kitLevel`, see
[The bank](#the-bank)), so they are balanced against each other as they
come; a groove, a riff or a riser is at the bank's peak like any other
sound.

`recipe.ts` has what a recipe is written with:

- `looped(seconds, skip, crossfade, notes)`: notes held from the start, the
  first `skip` seconds thrown away (the attack), the end folded over the
  start. For anything held.
- `played(seconds, strokes, fadeOut?)`: notes struck at their times, rendered
  once and let ring. For a sound that ends.
- `cycled(seconds, strokes, { passes, crossfadeSec })`: the same strokes
  played round and round, the first `passes` rounds thrown away, the next one
  kept and folded linearly (`loopFold: 'linear'`) into the one after. What is
  kept starts with the tails of the round before in it, so laid end to end it
  plays on as if it had never stopped. For a phrase or a plucked chord that
  is to loop. No stroke may start in the last crossfade of the round, and it
  costs every round it renders: `passes: 1` is three rounds for one kept.
  An instrument whose restruck note adds to what still rings of it (the
  handpan) needs `passes: 2` before a round is like the next. A loop that
  says `wholeFramePasses` (the house pack's: `barsFramed`, `inTimeFramed`)
  has its rounds laid on whole frames of the loop, a stroke as many frames
  into each, so the fold meets like with like at a tempo where a round is
  not a whole number of frames (see
  [Rendering without an audio context](#rendering-without-an-audio-context)).
- `weather(...)`, `bells(...)`: the atmosphere device and the bell
  instruments as the first thirty-four set them.

A held tone that is to loop is tuned to a whole number of cycles per loop
(`tuning: 'whole-cycles'`) and turned a quarter cycle (`quarterTurn(seconds)`
from `parts.ts`), or the fold swells or dips by up to 3 dB (see the last
entry of [What the bench found](#what-the-bench-found-in-the-devices)).
Movement in a loop (an LFO, a chorus, a tremolo, a pluck that repeats) has
to come round too: a whole number of cycles in the loop's length.

A sound stays on the white keys in everything that sounds, not only in the
notes of its phrase: the partials of a bell, the strings of a tanpura, a
chord mode, a shimmer or a harmonizer add pitches of their own. A major
third over D, E, A or B is a black key, a minor third over C, F or G, a fifth
over B. Every note the name or description mentions is in braces in `words`,
so the sound is named where the key of a piece puts it.

Everything skipped is rendered and thrown away in the listener's browser, as
is every pass of `cycled` but one. A sound is as long as it needs to be to
not be heard repeating: eight seconds for most, sixteen where a slow
movement needs it.

Words are part of the entry: a name says what the sound is in two or three
plain words, a description says in one sentence what it sounds like and how
it is made. No artist names, trademarks or praise.

## Packs

A pack is a hundred presets that share one idea. It stands on a shelf
(`FactoryPack.shelf`), so a host can list the packs in groups: `scenes`,
`harmony`, `melody`, `time` and `hands`. A sixth shelf, `instruments`, holds
the sets: five hundred presets of one instrument each
([Sets](#sets-of-one-instrument-instruments)).

The twenty-five packs of the scenes share a sound: a room, a way of working, a
kind of tape. Each has at least two presets for each of the thirty-four
instruments and gives the rest to the instruments its idea turns on, so
whatever instrument is loaded, every one of them has something for it. They
have sounds and effect chains too.

The other 100 packs are about one thing in music: a chord and how it moves, a
way of making a melody, a rhythm, or what hands do on an instrument. Each has
its presets on the few instruments that thing is for, at least three and at
most 65 on one, and phrases of its own (`FactoryPreset.preview` may be a
phrase written out), on which its presets are heard. They have no sounds and
no chains (`sounds` and `chains` are 0).

An instrument that comes after the packs shipped is not asked of the scenes
(`AFTER_THE_PACKS` in `packs/__tests__/support.ts`, today `zone-sampler`, the
three kits, the four bass instruments, the thirteen invented ones from
`flock` on, the six beat and breath instruments from `binaural` on, and
`hand-horn`, `tierce-bells` and `wheel-and-dog`, and the twenty-five that have
a set of their own): a
pack is exactly a hundred presets and a shipped preset stays what it is, so
two more could only come in by dropping two that shipped. Its presets are in
the bank.

```ts
import {
  FACTORY_PACKS, // FactoryPack[]: id, name, description, count, sounds, chains
  FACTORY_PACK_SIZE, // 100
  FACTORY_SET_SIZE, // 500, what a pack on the shelf `instruments` holds
  factoryPack,
  loadFactoryPacks, // () => Promise<readonly FactoryPreset[]>
} from '@kieranklaassen/live-mix/dsp'

const presets = await loadFactoryPacks()
const mine = presets.filter((preset) => preset.pack === FACTORY_PACKS[0].id)
```

`FACTORY_PACKS` is a few lines of names and comes with the bank. The presets
do not: all 25,000 of them are modules of their own, one for each shelf
(`src/dsp/factory/packs/shelves/`), behind a dynamic `import()`, which a bundler
keeps out of the script a page starts with. `loadFactoryPacks()` fetches them
once and hands back the same list from then on; a fetch that fails is tried
again by the next call. Each preset it gives carries the `pack` it belongs
to. A pack preset is an ordinary `FactoryPreset`: `renderPresetPreview`,
`patchInKey` and `loadPatch` take it as they take the bank's, and its id
starts with its pack's (`<pack id>-...`), so the ids of the bank, the chains
and the packs never meet.

#### Packs of a scene (`scenes`)

| Pack                                           | What it is                                                                                                                                                           |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Empty Concourse** (`concourse`)              | Piano notes, glassy bells and sung vowels on loops of unequal length that never meet the same way twice: music for the hours between flights.                        |
| **Soft Pedal** (`soft-pedal`)                  | A piano played with the soft pedal down and left to hang in a very long, slightly detuned room. Few notes, slow, with the lid nearly closed.                         |
| **Austin Slow Brass** (`slow-brass`)           | Horns and strings that take half a minute to arrive and longer to leave, made by two patient people with guitars: no beat, no hurry, one chord.                      |
| **Shedding Oxide** (`oxide`)                   | Short orchestral loops on tape so old it sheds a little more each time round, until the tune is mostly the gaps.                                                     |
| **Faded Nature Film** (`nature-film`)          | Detuned synthesizers off a wobbling reel, as heard under a 1970s wildlife documentary in a Scottish classroom.                                                       |
| **Cornish Lucid Dreams** (`lucid`)             | Pads and bells remembered from sleep on the far south-west coast of England: soft, dark, a little out of tune and oddly moving.                                      |
| **Static Cathedral** (`static-cathedral`)      | Organ, piano and guitar pushed through broken digital gear until the church fills with warm static. Loud things made distant.                                        |
| **Coast Fog Four-Track** (`four-track`)        | A voice, a guitar and an old electric piano recorded to cassette by the Pacific, with the reverb up until the words are gone.                                        |
| **Museum Window Garden** (`window-garden`)     | A few bright notes on an electric piano, with water and birds outside: Japanese environmental music of the early eighties, written for a room with a view of trees.  |
| **Rosewood Circles** (`rosewood`)              | Marimba patterns that turn slowly round each other, with gongs and bowls between: percussion minimalism from Tokyo, played with soft mallets.                        |
| **Park Bench Zither** (`park-zither`)          | An open-tuned zither struck with hammers and brushed by hand through a phaser and an echo, bright as a laugh, first heard busking in a New York park.                |
| **Sonoran Night Air** (`sonoran`)              | Analogue pads that breathe as slowly as a sleeper, over the Arizona desert after dark. Open sky, long reverb, an hour without an edge.                               |
| **Polar Night Signal** (`polar-signal`)        | Cold loops and far-off radio from above the Arctic Circle: a town in the dark for two months, snow, a foghorn, a signal fading in and out.                           |
| **Pulse under the Forest** (`forest-pulse`)    | Old orchestral strings looped and blurred into fog between the trees near Cologne, with a kick drum's heartbeat somewhere far below.                                 |
| **Far North Bowed Guitar** (`far-north`)       | An electric guitar played with a cello bow, a falsetto, a pump organ and a glockenspiel, rising very slowly over an island of lava and moss.                         |
| **Steel in Slow Orbit** (`orbit-steel`)        | Pedal steel that slides instead of twangs, and guitars with all the attack taken off: country instruments sent up to circle the moon.                                |
| **Old Broadcast Hall** (`broadcast-hall`)      | A felt-damped upright with its mechanism in the microphone, a chorus polysynth and a tape echo, in a wooden radio hall by the river in Berlin.                       |
| **Sunburnt Laptop Guitar** (`laptop-guitar`)   | A guitar fed through a laptop until the chords melt into grain and glitter: beach pop remembered through a broken summer in Vienna.                                  |
| **Island Patch Cables** (`patch-cables`)       | A voltage-controlled synthesizer with no keyboard habits, woodwinds and a voice folded into it: bubbling, bright and green, from an island in the Pacific Northwest. |
| **Ashram Harp and Organ** (`ashram`)           | Harp glissandi, a swirling organ, a drone of strings and tanpura: spiritual jazz that left the clubs for an ashram in California.                                    |
| **Berlin Sequencer, 1974** (`sequencer-1974`)  | A bass sequence running through the night under tape-replay flutes and choirs, phased strings and an organ, in West Berlin in the mid seventies.                     |
| **Neon Rain, 2019** (`neon-rain`)              | Brass swells from a huge polysynth, electric piano through chorus and a digital hall the size of a city: Los Angeles in the rain, as 1982 imagined it.               |
| **Six Squared** (`six-squared`)                | Short sad synth loops layered until they glow, pressed hard into hiss and left in a long dark reverb: night music from England with rave in its memory.              |
| **Indiana Reel Room** (`reel-room`)            | Slow orchestral swells run through tape until they blur, over a drone low enough to feel: steep darkness, hiss and fades that take minutes.                          |
| **Stairwell Choir of One** (`stairwell-choir`) | One voice sung into a looper again and again until it is a choir, in the kind of reverb a stairwell or a church gives you for nothing.                               |

<!-- focused packs -->

#### Packs about a harmony (`harmony`)

| Pack                                                   | What it is                                                                                                                                              |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **The Colour Note** (`colour-note`)                    | A chord that needs one note from outside the key, and the voices that make it glow: pianos, strings, organ and bass.                                    |
| **The Mirror of D** (`mirror-of-d`)                    | The white keys read the same up and down from D. Voices that open and close by equal steps either side of it, with a centre that holds still.           |
| **Bells Held Open** (`bells-held-open`)                | A bell is struck and other players step in on its partials, minor third and all, and hold the chord the metal began.                                    |
| **Reeds That Never Stop** (`reeds-never-stop`)         | Mouth-organ chords that breathe in and out without a gap: reeds, bellows and pipes where one voice always leads the others in.                          |
| **Suspension Chains** (`suspension-chains`)            | A note is tied over, becomes a dissonance, leans and sinks: voices that swell into the clash and soften out of it, in chains.                           |
| **Hexatonic Poles** (`hexatonic-poles`)                | Major and minor chords that share no note and change by half steps in every voice: smooth pads that turn without a seam.                                |
| **Falling Fifths** (`falling-fifths`)                  | Patterns that fall by fifths and by thirds and land a step lower each time: clear voices that keep their lines apart on the way down.                   |
| **One Note, Many Names** (`one-note-many-names`)       | A high note is held while the root moves under it through pure intervals, so it is in turn fifth, third, seventh and eleventh.                          |
| **Falling Inner Line** (`falling-inner-line`)          | One voice inside a held chord walks down by half steps while the rest stay: pianos that let the middle sing, strings and basses that darken it.         |
| **One Note, Twelve Floors** (`one-note-twelve-floors`) | One held note asked to be twelve things: dark for a root, warm for a third, bright for a seventh, as the floor under it moves.                          |
| **Borrowed Light** (`borrowed-light`)                  | Chords borrowed from the parallel minor, and the plain ones round them: every voice comes lit and in shade, so the change of mode is a change of light. |
| **Rootless over Pedal** (`rootless-over-pedal`)        | A pedal that never moves and chords above it that leave their own roots out: deep drones, and keys thin enough to float on them.                        |
| **Harmonic Twins** (`harmonic-twins`)                  | One chord stacked up the harmonic series and its twin hung down the subharmonic one: bright fused voices, and dark ones with the weight on top.         |
| **Keys That Come Round** (`keys-come-round`)           | Scales that come back to themselves after a whole step or a minor third: colours in glass, wood, wind and brass for harmony without a home.             |
| **Axis Twins** (`axis-twins`)                          | Every sound has its reflection: what is warm, slow and left in one is cold, quick and right in the other, as minor mirrors major across an axis.        |
| **The Undecided Third** (`undecided-third`)            | A fifth that stands still and a third that drifts between minor and major without ever settling: one slow voice against a firm frame.                   |
| **Seconds Held as Home** (`seconds-as-home`)           | Two voices a second apart and no wish to resolve: close, plain throat and reed tones where the beating is the rest.                                     |
| **Table Song Thirds** (`table-song-thirds`)            | Three-part singing over a table, thirds between minor and major, fifths wide and true: chest voices and what sounds like them.                          |
| **Three Pedals** (`three-pedals`)                      | Pedal steel with each pedal as a voice: pressed late, slowly or not all the way, with the strings that ring on while one of them moves.                 |
| **Lament Grounds** (`lament-grounds`)                  | A bass that steps down a fourth and begins again, as laments have for four hundred years, with what may be laid over it.                                |
| **Dominant Ladders** (`dominant-ladders`)              | Guide tones that fall by half steps over roots that fall by fifths: swelling voices for the thirds and sevenths, steady ones for the ground.            |
| **Cadence Cards** (`cadence-cards`)                    | How a phrase ends: full, plagal, half, deceptive. Voices for the last two chords, from a door that closes to a nave that will not.                      |
| **Chord Shed** (`chord-shed`)                          | A full chord that lets its notes go one at a time until a single voice is left holding: releases staggered from quick to very long.                     |
| **Twenty-Eight Slashes** (`twenty-eight-slashes`)      | Seven triads over the four basses they do not own: upper voices in close and open spacing, and low voices that stay out of the way.                     |
| **Dispersed Parts** (`dispersed-parts`)                | Open-throated parts spread wide, equally loud, with the tune in the tenor: four-square singing in choirs, horns, organs and reeds.                      |
| **Slackened Strings** (`slackened-strings`)            | Guitars and their cousins let down to open chords: the rooms that five slack tunings make, under a thumb, a nail, a bar or a brush.                     |
| **Walk-Up Amens** (`walk-up-amens`)                    | The bass walks up to the fourth, a diminished chord passes, and the amen settles: organ, piano, choir and bass, from quick to very slow.                |
| **White Key Planing** (`white-key-planing`)            | Chords that slide in parallel along the white keys with no attack to break the slide: winds, strings and voices with a colour that stays put.           |
| **Stacked Fourths** (`stacked-fourths`)                | Chords built in fourths, with no third to make them glad or sorry: hollow, even voices that stay apart when they are stacked.                           |
| **Slow Waltz Sevenths** (`slow-waltz-sevenths`)        | A low note, a chord and a late tune, three in a bar and no hurry: soft sevenths on keys, harp, guitar and flute.                                        |
| **One-Line Choirs** (`one-line-choirs`)                | One played line and its reflections round a centre: six voices from a single finger, as a fan, a canon or a chord that closes again.                    |
| **Over a Played Bass** (`over-a-played-bass`)          | A finger plays the bass and the upper voices follow by the old keyboard rule, moving as little as they can.                                             |
| **One Spine, Many Rooms** (`many-rooms-one-spine`)     | A held key runs eight chords, and each sound plays one role of them or several: sounds on one spine fit each other.                                     |
| **One Voice Moves** (`one-voice-moves`)                | A chord that changes one note and keeps two, again and again, so each chord melts into the next and the key is left behind or kept.                     |
| **Bells in the Key** (`bells-in-the-key`)              | Bells whose third follows the key or is set by hand: tower, hand and clock bells, rubbed rims, and the players who stand under them.                    |
| **Keys Held Silently** (`keys-held-silently`)          | A chord held open without a sound: whatever is played into it comes back as that chord, from dry strokes, knocks, rain and tunes.                       |

#### Packs about a melody (`melody`)

| Pack                                                     | What it is                                                                                                                                       |
| -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| **Unmeasured Preludes** (`unmeasured-preludes`)          | Chords rolled and left to ring under one long slur, with no bar lines: plucked and struck strings held by pedal, hand and room.                  |
| **Ragas on White Keys** (`ragas-on-white-keys`)          | Seven modes over a plucked drone, each with its strong note and its way up and down: voices that slide, shake and swell on that note.            |
| **One Line, Six Players** (`one-line-six-players`)       | A single line passed from player to player every few notes: matched voices that hand it over without a step.                                     |
| **Interlocking Pairs** (`interlocking-pairs`)            | Two players share one fast line, each playing every other note: pairs of leading and following voices on wood, steel, string and bell.           |
| **Paths of a Maqam** (`paths-of-a-maqam`)                | A melody finds its way through a mode with steps between the keys: plucked, blown and bowed voices that slide and lean into them.                |
| **Calls Across a Valley** (`calls-across-valley`)        | A call, and the same call from the far side, later and duller and a hair flat: near and far voices for horns, throats and reeds.                 |
| **Songs in Bowl Tuning** (`songs-in-bowl-tuning`)        | Struck bowls and bars with their partials laid where the scale lies, so five notes that belong to no keyboard ring true.                         |
| **The Bass Nobody Plays** (`bass-nobody-plays`)          | Two high pure tones close enough that the ear supplies a low third: clean voices, drive and distance set for the note that is not played.        |
| **The Missing Tonic** (`missing-tonic`)                  | Evening melodies that circle the home note and will not say it, while the drone holds what they leave out.                                       |
| **Thrush Ladder** (`thrush-ladder`)                      | A long whistled note and a ladder of pure intervals above it, as a woodland thrush sings: glassy voices at sixteen depths of forest.             |
| **Only the Harmonics** (`only-the-harmonics`)            | Strings touched and never stopped: which partial, which string, how light the finger, on bows, harp, guitar and wind.                            |
| **Any Two Fit** (`any-two-fit`)                          | Lines made so any two sound well together: eight players, each in a register of its own, dry enough to stack and soft enough to lie under.       |
| **Mensuration Canons** (`mensuration-canons`)            | One tune at three speeds at once: short, middling and very long voices that belong together when the tune meets itself.                          |
| **Melody of Holes** (`melody-of-holes`)                  | A held cluster from which one note at a time is taken away, so the gaps make the tune: pads that close exactly when a key comes up.              |
| **Twelve Notes, Two Modes** (`twelve-notes-two-modes`)   | A bright mode going up and its dark mirror coming down, all twelve notes between them: pairs of one voice in two lights.                         |
| **One Tune, Three Drones** (`one-tune-three-drones`)     | The same tune over three different drones means three different things: drones, and the voices that take their colour from them.                 |
| **Questions and Answers** (`questions-and-answers`)      | A phrase that leans forward and one that sits back: paired voices on harp, guitar, flute, piano and zither.                                      |
| **One Breath Each** (`one-breath-each`)                  | A phrase lasts as long as a breath: how a blown note opens, colours under a half-covered hole, and ends when the air does.                       |
| **Same Fingers, Twelfth Up** (`same-fingers-twelfth-up`) | One tube, two registers a twelfth apart: the dark low notes and the clear high ones of reeds, pipes and voices, in pairs.                        |
| **Rounds That Agree** (`rounds-that-agree`)              | A tune that fits itself however late it enters: matched voices at three distances on flute, strings, piano, harp and mallets.                    |
| **Long Arch Melodies** (`long-arch-melodies`)            | One phrase that climbs to a single height and takes as long coming down: solo voices that brighten as they rise.                                 |
| **Blue Thirds** (`blue-thirds`)                          | A third reached from below and left a little flat: steel, reed, horn and keys that can lean, slowly or all at once.                              |
| **Lines and Reflections** (`lines-and-reflections`)      | What is played and the same turned upside down: together, in answer, a moment later, or the reflection alone.                                    |
| **Companions by Rule** (`companions-by-rule`)            | A line and a second voice that keeps to a rule: the near notes of one triad, thirds, sixths, bare fifths, or three voices in old parallel style. |
| **Up One Way, Down Another** (`up-one-way-down-another`) | Slow melodies that climb by one road and come down by another, rest on their home note and leave silence between phrases.                        |
| **Covered and Open** (`covered-and-open`)                | A horn with a crook and a hand: some notes open and bright, others stopped and dark by what they need, in calls, chorales and long swells.       |

#### Packs about a rhythm (`time`)

| Pack                                                  | What it is                                                                                                                             |
| ----------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| **The Handstroke Gap** (`handstroke-gap`)             | Bells in rounds and changes, with the breath that is left after every other row: rings of tower, hand, glass and bar.                  |
| **Scales Played as Time** (`scales-played-as-time`)   | The steps of a mode used as a rhythm, long where the step is wide: struck voices, darker when long and brighter when short.            |
| **Every Meter** (`every-meter`)                       | Fives, sevens and nines that keep their accent: quiet kits, bass and keys for loops that do not come out even.                         |
| **Forty-Eight Pulses** (`forty-eight-pulses`)         | Plucked metal with its buzz, its board and its gourd, in parts that fit a cycle of forty-eight: leading, following, high and low.      |
| **Prime Lengths** (`prime-lengths`)                   | Ten players each hold one note for a prime number of seconds, so the chord is never twice the same: held voices at ten distances.      |
| **Seven Orbits** (`seven-orbits`)                     | Seven voices that come round at the ratios of seven orbits, from very high and quick to very low and slow.                             |
| **Comma Down, Comma Home** (`comma-home`)             | Pure chords that let the pitch sink a comma and find the way back: voices without any vibrato, still enough for a comma to be heard.   |
| **Rhythm without Attacks** (`rhythm-without-attacks`) | Nothing is struck: tones a few hertz apart beat against each other, and the beating is the pulse.                                      |
| **The Rhythm of a Chord** (`rhythm-of-a-chord`)       | Each note of a chord pulses at the speed of its own ratio, so three against four is also a fourth: voices that decay with their pulse. |
| **Slower and Fuller** (`slower-and-fuller`)           | One slow skeleton melody and players who fill it in at twice, four and eight times the speed: bronze, bar, pan, glass and string.      |
| **Isorhythm Wheels** (`isorhythm-wheels`)             | A rhythm of one length and a row of notes of another, so each turn puts a new note on the beat: attacks and decays cut to fit.         |
| **Slow Phase Slip** (`slow-phase-slip`)               | Two copies of one pattern drift apart and come back: twin struck voices a hair different in colour and place.                          |
| **Four Against Five** (`four-against-five`)           | A layer in fours and a layer in fives that meet once a bar, set apart by brightness, side and length of ring.                          |
| **Passacaglia in Layers** (`passacaglia-layers`)      | Eight bars of bass that go round while the weight above them grows: five players from a bare ground to a descant.                      |
| **The Crooked Three** (`crooked-three`)               | A dance in three whose second beat comes early: fiddles with their under-strings ringing, stopped and open, near and far.              |
| **Sapphic Hours** (`sapphic-hours`)                   | Old verse metres of longs and shorts set to plucked and struck strings, so the metre is in the tone as well as the time.               |
| **The Thumb Keeps Four** (`thumb-keeps-four`)         | A thumb that never misses a beat and fingers that come between: two hands of one player on guitars, thumb pianos and strings.          |
| **Cradle Rockings** (`cradle-rockings`)               | Two chords rocked to and fro, slower and softer until someone sleeps: piano, mallets, harp, choir and bells.                           |
| **Never Breathe Together** (`never-breathe-together`) | A held chord as a section of players who each run out of air and never at the same moment, so it lasts and is never twice the same.    |
| **The Drone That Barks** (`the-drone-that-barks`)     | A wheel-bowed string whose loose bridge buzzes in time: drones that are their own drum, dance tunes over them, and whispers of cotton. |

#### Packs about what hands do on an instrument (`hands`)

| Pack                                            | What it is                                                                                                                                                |
| ----------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **First Words** (`first-words`)                 | Nineteen instruments the packs had no presets for, each taught its first few words by one rule only it can keep.                                          |
| **Only the Tail** (`only-the-tail`)             | What is left after the key comes up: strings in sympathy, halls, metal and breath, with the strike turned down to nothing.                                |
| **Sixteen Harp Pedals** (`sixteen-harp-pedals`) | Harp in all its pedal settings: low, middle and high on the string, nail and fingertip, damped and left to ring.                                          |
| **Ninths for Octaves** (`ninths-for-octaves`)   | Bars and bells whose octaves are stretched or pinched until a ninth sounds like home: five sizes of octave, five mallets.                                 |
| **Between the Keys** (`between-the-keys`)       | Melodies on the natural harmonics, where the eleventh lies between two keys: mouth, drone, bow, wind and reed.                                            |
| **Buried Jar** (`buried-jar`)                   | Water falling into a jar under the gravel: drops, shells, clay and the bamboo that knocks, wet and dry.                                                   |
| **Thirteen Nodes** (`thirteen-nodes`)           | A silk-strung zither with thirteen marked places to touch it: open tones, harmonics and slides that are mostly breath.                                    |
| **The Ornament Book** (`ornament-book`)         | Grace notes, mordents, slides, shakes, turns and crushed notes: the ways a note can begin, for players who decorate.                                      |
| **Paired Bronze** (`paired-bronze`)             | Bronze tuned in pairs a few hertz apart so every note shimmers at one rate: five rates in five sizes of hall.                                             |
| **Only the Attack** (`only-the-attack`)         | The first forty milliseconds and no more: hammers, keys, tongues, nails and bow hair, dry or in a room that keeps the rest.                               |
| **Whispered Pairs** (`whispered-pairs`)         | Two strings brushed one after the other for each note: how far apart, how fast, how alike, on plucked and struck pairs.                                   |
| **Bands of One** (`bands-of-one`)               | A whole group made of one instrument: floor, pad, line, pulse, sparkle, bass, breath and ending, for each of twelve.                                      |
| **From Nothing** (`from-nothing`)               | Notes with no beginning: attacks taken away by swell, bow, breath, feedback or playing backwards, on fifteen players.                                     |
| **Open String Quartet** (`open-string-quartet`) | Four bowed players: open strings, mutes, bow by the bridge, bow over the fingerboard, harmonics and plucks, near and in a hall.                           |
| **Left Hands** (`left-hands`)                   | Only the accompanying hand: tenths, rocking fifths, broken chords, and how soft the bass and how short the chord are.                                     |
| **Una Corda Family** (`una-corda-family`)       | Keyboards with the soft pedal down: two strings or three, felt in or out, magnets and bolts, lid open or shut.                                            |
| **Ten Ways to Bow It** (`ten-ways-to-bow`)      | Long, short, thrown, trembling, whispered, pressed: ten manners of the bow in a large section and in a small one.                                         |
| **The Buzz Left In** (`buzz-left-in`)           | Sounds that touch something as they ring: a curved bridge, a membrane, loose shells, leather or paper, as close as the string or as far as the next room. |

<!-- end of focused packs -->

#### Sets of one instrument (`instruments`)

A set is five hundred presets of one instrument in ten directions of fifty: a
direction is what the instrument is played for. A host finds a set's
instrument in `FactoryPack.instrument` and its ten directions, in order, in
`FactoryPack.directions`; each of its presets says which one it is in
(`FactoryPreset.direction`). The twenty-five instruments of November have one
each, 12,500 presets:

| Set                                       | What it is                                                                                                                               |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Walking Voices** (`walking-voices-set`) | A crowd of singers that walks from chord to chord: choirs near and far, hummed and whistled, led by one voice or grounded by the basses. |
| **Unsung Voice** (`unsung-voice-set`)     | The voice that appears where the overtones of held keys meet: halos, descants, crowns of bells and breath lines over warm, close chords. |
| **Returning Wave** (`returning-wave-set`) | Bright pulses that dissolve into haze and come back whole: pads, keys, organs and bells, some home in a blink and some in minutes.       |
| **Climbing Gong** (`climbing-gong-set`)   | Gongs whose energy climbs register by register after the stroke: dawns, temples, soft plates, bowed metal and rolling walls.             |
| **Bronze Vowels** (`bronze-vowels-set`)   | Bells that open their mouths as they fade: temple syllables, sung bronze, lullabies of glass, and answers between one bell and the next. |
| **Turned Time** (`turned-time-set`)       | Struck glass, bells, strings and reeds sent back towards their own beginnings: some land softly, some hover, some pass straight through. |
| **Night Drum** (`night-drum-set`)         | Tuned hand drums rolled, brushed, rubbed and hummed into: breathing pads, speaking basses, moans, kettle bells and one bare thread.      |
| **Undervoice** (`undervoice-set`)         | Throats that sing under themselves, from an octave below the key down to single drips: chants, doors, floors, creaks and monks.          |
| **Dry Brush** (`dry-brush-set`)           | Strokes of ink from wet wash to split hairs: pads that stain the page, pen keys, dotted rain, seals on stone and feathered sweeps.       |
| **Closed Eyes** (`closed-eyes-set`)       | Notes that tire while you look at them and leave their opposite behind: afterimages of pads, keys, vowels, bowls and slow blinks.        |
| **Common Air** (`common-air-set`)         | Reeds that share one breath, lean on each other and settle into tune: tides, mouths, lullabies, locked fifths and sleepers.              |
| **Slow Accord** (`slow-accord-set`)       | Strange metal that settles overtone by overtone into the chord you hold: bells, organs, dawns, squeezed basses and swinging choirs.      |
| **Deep Roots** (`deep-roots-set`)         | Notes that grow downward until a bass appears that nobody played: rooted pads, canopies, seeds, peat drones and late foundations.        |
| **Rose Window** (`rose-window-set`)       | Turning roses of harmonics: slow cathedrals, hollow reeds, chime wheels, opening keys, still drones and lace of dust.                    |
| **Clock Room** (`clock-room-set`)         | Clocks on one wall that learn each other's time: long cases, parlours, tube bells, cups, coils and voices that breathe in step.          |
| **Bent Blade** (`bent-blade-set`)         | A steel blade that keeps one singing note where it bends: sopranos, ghosts, moons of mallets, sliding basses and breath on steel.        |
| **Ridge Lines** (`ridge-lines-set`)       | Rows of hills sliding behind each other, drawn in overtones: slow trains, bowed cliffs, dunes, towers, pines and winter bells.           |
| **Chord Clock** (`chord-clock-set`)       | Pulses that quicken into tones and leave a chord's own polyrhythm circling: pads, counters, engines, octave stairs and looms.            |
| **Setting Glass** (`setting-glass-set`)   | Molten chords that clear from the top down as they cool: dawns, quenched keys, salt drones, shattered bells and obsidian.                |
| **Standing Water** (`standing-water-set`) | Shaken water read along a circle: pools, ripples, striped flutes, mercury bells, films of oil and throats of water.                      |
| **Ringing Order** (`ringing-order-set`)   | Overtones that take turns like ringers in a tower: peals, melted rows, plucked canons, half muffled bells and answering sides.           |
| **Spun Wire** (`spun-wire-set`)           | Wheels of tuned wires spun past a plucker, from single plucks to sung tones: ladders, gears, woven voices and the last few turns.        |
| **Flame Organ** (`flame-organ-set`)       | Small flames that make their glass tubes sing: candle flutes, coal basses, beating pairs, furnace choirs and dying embers.               |
| **Wire Lantern** (`wire-lantern-set`)     | Wire strung on the edges of a solid and turned past the ears: open harps, handmade bells, rings, blown corners and muted ones.           |
| **Singing Sand** (`singing-sand-set`)     | Grains that fall into step until a slope sings: dune pads, squeaking keys, glass beaches, aftershocks and far rain.                      |

A set is written as a table and not as a list of objects
(`src/dsp/factory/sets/<instrument>.ts`, read by `sets/set.ts`): its chains
and its phrases once, and a row for each preset with what it changes, which
keeps 12,500 of them a fraction of the text the same objects would be. What a
row says is at the top of `set.ts`. `packs/sets.ts` has what a host is told
before a table is fetched, and a test holds it to the tables.

### What a pack is held to

`src/dsp/factory/packs/__tests__/<pack id>.pack.test.ts` renders every preset
of its pack, and `packs.test.ts` reads across them:

| Entry  | Rule                                                                                                                                              |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pack   | Exactly 100 presets (a set: exactly 500), a kebab-case id, a name of at most 24 characters, a one-sentence description                            |
| Scenes | At least two presets for each instrument (`AFTER_THE_PACKS` left out)                                                                             |
| Others | At least 3 instruments and at most 65 presets on one, at least 4 phrases of its own with at least 50 presets heard on one                         |
| Preset | The bank's rules, and tighter levels: raw preview peak at or below −8 dBFS, loudest 400 ms between −30 and −22 dBFS, no DC offset, 1 to 4 effects |
| Words  | A name of 3 to 24 characters that does not end in a digit, a description of at most 140 characters, an id that starts with its pack's             |
| Across | No id twice among bank, chains and packs; no name twice among bank and packs; no two presets with the same devices set to the same values         |

A pack's own test renders one preset in five for its levels;
`FACTORY_PACKS=all` renders them all, as the bench does. The bench also holds
two presets of one instrument apart: both are played the same notes
(`comparePhrase`), and they are alike when their prints (`soundPrint`,
`printDistance`) are under `FOCUSED_LIMITS.nearestDb`, 1.35 dB, apart. No two
of the 10,000 presets of these packs are, nor is one of them alike
to a preset that was there before. Only the bench measures this; no test does.

The levels are narrower than the bank's so that a list of thousands plays at
one loudness. As with the bank, nothing here has been heard by the tests:
they hold a preset to what can be measured.

### Writing a pack

1. Add its `{ id, name, description }` to `FACTORY_PACKS` in
   `packs/index.ts`, its presets as `packs/<pack id>.ts` (which exports
   `PRESETS`, a `readonly FactoryPreset[]`), an import and a line in
   `packs/all.ts`, and a `<pack id>.pack.test.ts` beside the others.
2. Measure it as you write:

   ```bash
   FACTORY_REPORT=packs FACTORY_PACK=<pack id> pnpm vitest run src/dsp/factory/__tests__/report.test.ts
   cat tmp/factory-packs-<pack id>.txt
   ```

   One line a preset, as for the bank, ending in capitals where it leaves
   the limits (`PEAK`, `LOUD`, `QUIET`, `DC`, `SLOW` over 12 % of real time),
   and at the foot what the pack still lacks: an instrument short of two, a
   name twice, two presets set alike. `FACTORY=<part of an id>` narrows it.

3. `pnpm vitest run src/dsp/factory/packs` must pass.

A pack about one thing has its line in `packs/focused.ts` with its shelf, its
import in `packs/shelves/<shelf>.ts`, and a test of
`describeFocusedPack('<pack id>', PRESETS)`. It is written at a bench that
says what its words, its patches and its levels break, and which of its
presets are alike to which of the pack, of the library and of every other pack
that has been at the bench:

```bash
PACK_BENCH=library PACK_SHARD=1/1 pnpm vitest run src/dsp/factory/packs/__tests__/bench.test.ts # once
PACK_BENCH=<pack id> pnpm vitest run src/dsp/factory/packs/__tests__/bench.test.ts
cat tmp/bench/<pack id>.txt
```

A pack may take after a way of making music; it never says whose. Names,
descriptions and ids hold no artist, record, track, label or maker's name:
they hint by sound, place, weather and hour. Each preset is written by hand
as a designed sound, starting from the instrument and not only from its
effects, and a description says only what its chain and its measurements
bear out.

### Writing a set

A set's table goes in `sets/<instrument>.ts`, its entry in `packs/sets.ts` and
its line in `packs/shelves/instruments.ts`, with a `<instrument>.set.test.ts`
beside the others. What it is held to is `SET_LIMITS` in
`sets/__tests__/support.ts`: ten directions of fifty rows, at least forty
chains and ten phrases of its own, no chain on more than 25 presets and no
effect on more than 150, each of the instrument's own knobs set by 25 presets
or more, every preset inside the levels of a pack's, and no two nearer than
1 dB on the phrase all are compared on. The last is measured by the bench
only, and the test renders one preset in 25 unless `FACTORY_PACKS=all` is set:

```bash
SET_BENCH=<instrument> pnpm vitest run src/dsp/factory/sets/__tests__/bench.test.ts
cat tmp/bench/<instrument>.txt
```

Each of the twenty-five was written by one worker and checked at the bench by
another, all 500 rendered: no level, word or neighbour was outside its limit
at the end. Nobody has heard one.

## Pack sounds

A pack also holds a hundred sounds to paint with: its own presets played. A
pack sound names one of the pack's presets, says what is played on it and for
how long, and may change a setting or the effects where the sound needs it.
It is a `FactorySound` like the bank's, with its patch written out and the
`pack` it belongs to, so `renderFactorySound` and `transposeFactorySound`
take it as they take a sound of the bank.

```ts
import {
  FACTORY_PACKS, // each pack says how many sounds it holds: `sounds`, 100 or 0
  loadFactoryPackSounds, // () => Promise<readonly FactorySound[]>
  renderFactorySound,
} from '@kieranklaassen/live-mix/dsp'

const sounds = await loadFactoryPackSounds()
const mine = sounds.filter((sound) => sound.pack === FACTORY_PACKS[0].id)
const audio = await renderFactorySound(mine[0])
```

Like the packs' presets they are a module of their own
(`src/dsp/factory/sound-packs/all.ts`) behind a dynamic `import()`, fetched
once by `loadFactoryPackSounds()`; `FACTORY_PACKS` says before that which
packs have sounds. The packs are written one after another, so a pack whose
sounds are not there yet says `sounds: 0`.

A pack's sounds count up from a thousand times the pack's place: 1001 to 1100
for the first pack, 2001 to 2100 for the second. The bank's own numbers stay
under a thousand. A host that rendered the bank's hundred when it started
should not do that with these: a pack sound is rendered when someone asks to
hear it, which is why what is rendered for one (its skip, its length and its
fold) is kept under 26 seconds.

### What a pack sound is held to

`src/dsp/factory/sound-packs/__tests__/<pack id>.sounds.test.ts` reads every
recipe of its pack and renders every fifth sound;
`FACTORY_SOUND_PACKS=all pnpm vitest run src/dsp/factory/sound-packs` renders
them all, which is how a pack is checked before it ships.
`sound-packs.test.ts` reads across the packs.

| Entry  | Rule                                                                                                                                                                                              |
| ------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pack   | A hundred sounds or none, numbered in order from the pack's own thousand, at least ten of each kind (drone, pad, texture, one-shot, melodic), at most 1,000 seconds in all                        |
| Recipe | Every note a white key; 2 to 16 seconds long, at most 26 rendered; the first note its name gives is one it plays; a valid patch of WASM devices with at most five effects; an id under its pack's |
| Words  | A name of at most 24 characters in every key with its notes in braces, a one-sentence description of at most 140 characters                                                                       |
| Render | The bank's rules for a sound (its kind by the analysis, a loop that comes round, a sound that ends at rest), and loudness inside its kind's band, no DC offset                                    |
| Across | No id, number or name twice among the bank's sounds and every pack's; no id shared with a preset or chain; no recipe written twice                                                                |
| Kept   | A sound that has shipped keeps its number, id, length and loop (`__tests__/shipped/<pack id>.json`, added to with `UPDATE_SHIPPED_SOUNDS=1`)                                                      |

### Writing a pack's sounds

`sound-packs/<pack id>.ts` hands its recipes to `packSounds` with the pack's
presets:

```ts
import { PRESETS } from '../packs/concourse'
import { type FactorySound } from '../types'
import { cycled, looped, packSounds, played } from './recipe'

export const SOUNDS: readonly FactorySound[] = packSounds('concourse', 1000, PRESETS, [
  {
    n: 1, // its place in the pack: the sound is number 1001
    id: 'boarding-chime-a', // the sound's id is concourse-boarding-chime-a
    name: 'Boarding chime {A}',
    kind: 'oneshot',
    description: 'One struck {A} on the boarding chime, left to ring out in the hall.',
    preset: 'concourse-boarding-chime', // one of the pack's presets
    ...played(8, [[0, 1.2, 69]], 1.5),
  },
])
```

`set` changes settings of the preset's instrument for this sound, `effects`
puts other effects in place of the preset's, `then` adds effects after them
(a `quarterTurn` for a loop of steady tones). `instrument` writes an
instrument out for a sound no preset of the pack plays: weather, for most
packs. `source` names a sound of the bank for a sample instrument to play.
Everything under [Writing a sound](#writing-a-sound) holds: white keys in
everything that sounds, note names in braces, loops that come round.

```bash
FACTORY_REPORT=sounds FACTORY_PACK=<pack id> pnpm vitest run src/dsp/factory/__tests__/report.test.ts
cat tmp/factory-sounds-<pack id>.txt
FACTORY_REPORT=keys FACTORY_KEYS=-5,6 FACTORY_PACK=<pack id> pnpm vitest run src/dsp/factory/__tests__/report.test.ts
```

The bench prints the bank's line for each sound, then what the pack lacks as
a whole (its count, a kind it is short of), what each recipe breaks before it
is rendered, and the sounds that are nearest each other. `black` is the share
of a sound's power that lies on the black keys: a few per cent for a sound in
tune with the bank, about two fifths for rain. `OFFKEY` marks a pitched sound
over a quarter, which is either partials that are meant (a gong, a folded
wave) or a note the key does not have (a shifted fifth over a B, a chord mode
on the wrong degree). `FACTORY_NUMBERS=1001-1020` and `FACTORY=<part of an
id>` narrow it. When the pack is whole, add its id to `WITH_SOUNDS` in
`packs/index.ts` and its rows with `UPDATE_SHIPPED_SOUNDS=1`.

### The layout of the build

A device finds its module beside the script it is in:
`new URL('../wasm/plate-reverb.wasm', import.meta.url)`. The source's path is
right from `dist/dsp/index.js` and from nowhere else, and the build moves code
that two entries share into chunks at the top of `dist/`. So the build's last
step writes each of these paths anew for the script it landed in
(`placeAddresses` in `scripts/build.mjs`). It knows a path by its shape: a
string that begins with `./` or `../` and goes on with `wasm/`, `worklets/` or
`node/`, with `import.meta.url` behind it. Write a new one that way and not
from a variable, which neither the build nor a consumer's bundler can follow.

The packs' modules still import only leaves. Their presets are data alone, and
their sounds are written with the bank's own helpers (`looped`, `hall`,
`transposeWords`), which come from `factory/words.ts`, `note-frequency.ts`,
`factory/parts.ts` and `factory/sounds/recipe.ts`. A helper a pack sound needs
goes in one of those, not in a module that imports the registry or the
renderer, so that what is behind the packs' dynamic `import()` stays apart
from the code every page loads.

`pnpm pack:check` holds the build to it: every path a built script resolves
against itself must land on a file of the tarball, and a device loads its
module from a copy of the tarball installed in an empty folder. The program
`live-mix` makes a short piece from the same copy.

## Pack chains

A pack holds a hundred effect chains as well: two to four effects in a row,
in the pack's idea of sound, for any channel. A pack chain is a
`FactoryChain` like the bank's, with the `pack` it belongs to, so
`renderChainPreview`, `patchEffectOps` and `loadPatch` take it as they take a
chain of the bank.

```ts
import {
  FACTORY_PACKS, // each pack says how many chains it holds: `chains`, 100
  loadFactoryPackChains, // () => Promise<readonly FactoryChain[]>
} from '@kieranklaassen/live-mix/dsp'

const chains = await loadFactoryPackChains()
const mine = chains.filter((chain) => chain.pack === FACTORY_PACKS[0].id)
```

Like the packs' presets and sounds they are a module of their own
(`src/dsp/factory/chain-packs/all.ts`) behind a dynamic `import()`, fetched
once by `loadFactoryPackChains()`. A pack chain's id starts with its pack's, it is listed under one
of the bank's seven groups, and every effect in it is on one of that effect's
own presets, with at most a time or a rate moved a little and an output
trimmed.

### How a pack's chains are made

Nobody writes two and a half thousand chains by hand, and nobody has heard
these. They are drawn, by a bench that is in the repository
(`src/dsp/factory/chain-packs/bench/`) and is no part of the library:

- **The lexicon** (`bench/lexicon/<device id>.ts`) says of every preset of
  every effect what it is in a few true words, what a chain led by it can be
  called, which place in a chain it can take (a room, a hall, an echo, a
  loop, wear, hiss, drive, motion and so on) and how it sounds (dark, long,
  worn, wide, faint, heavy, and `whole` for the few presets fit to stand on a
  finished mix). It was written by hand from each device's own description,
  its preset values and a table of every preset measured alone
  (`bench/probe.test.ts`). `bench/lexicon.test.ts` holds it to the devices:
  a preset added to an effect needs its words before the tests pass. An
  effect added since the chains were drawn has no file until someone writes
  it, and no pack chain uses it: the Tamer is the first
  (`LEXICON_COMPLETE=1` lists what is missing).
- **The recipes** (`bench/recipes.ts`) say what follows what: a loop, then
  wear, into a hall. They are the same for every pack. A tone in a track's
  chain has to be one that is heard, and a master chain is an equaliser, a
  compressor, a widener or a trace of tape before a limiter, each of them
  `whole`: nothing that takes the low end or the top, pumps, folds to mono or
  is heard as an effect, and no reverb.
- **A palette** (`bench/palettes/<pack id>.ts`) is where a pack becomes
  itself: how its hundred are spread over the groups, the traits and effects
  it leans to or never touches, the few recipes only it has, and the words
  its chains are named with.
- **The builder** (`bench/build.test.ts`) draws a recipe, fills each place
  with one preset by the palette's weights (a preset or a recipe the palette
  weighs under a quarter comes in only when nothing else can do the job),
  moves times and rates by up to an eighth, and then measures: the chain on
  three dry sounds (a sparse electric piano, a held chord, struck bells), and
  on the piano at full level for half a minute. In a shared recipe it does
  not put the same job in twice (two long tails, two wobbles, two reversals,
  two far-off rooms, a hiss under a preset that already hisses, the top taken
  off twice), nor a hint where it cannot be heard (beside a preset that takes
  the dry sound away, before a space that covers it, in a job another preset
  of the chain does in full), nor an effect that undoes an earlier one (a
  width folded to the middle again, a brightness taken off again, a dullness
  lifted again, repeats or a pulse under a long tail with no dry sound), and
  it does not name a chain for a preset that is only a hint; a pack's own
  recipes are held to their slots alone. It trims the chain to the level a
  pack plays at with the chain's own output, and keeps it only if it is
  inside the limits below and at least 1 dB by the bench's print from every
  chain kept before it, in the bank and in every pack. A master chain is a
  few tenths from the dry sound by design, and so from every other: it is
  told only from the master chains of its own pack, by 0.3 dB. A chain's name
  is one of its pack's words and what its leading effect is ("Harbour plate",
  "Loop under snow"); a master chain is named for what it gives a mix
  ("Stopover finish", "Tiptoe mixdown"), each with a pack word of its own. A
  name and its plural are one name ("Seasick echo", "Seasick echoes"), so are
  a name and its words turned round ("Treeline pad", "Pad at treeline"), and a
  noun that reads as something else with a capital never stands first
  ("Polish in the park", "Record past the gate"). Its sentence is each effect
  as the lexicon says it, in order.

| The bench refuses | When                                                                                                    |
| ----------------- | ------------------------------------------------------------------------------------------------------- |
| `SILENT`, `NAN`   | Nothing comes out on one of the three sounds, or a sample is not a number                               |
| `PEAK`            | Over −5 dBFS on the piano (which peaks at −10.6 dry), −3 on the chord or the bells                      |
| `LOUD`, `QUIET`   | More than 3.5 LU from the dry piano, 7 from the chord or the bells                                      |
| `DC`              | A mean of 0.01 or more                                                                                  |
| `SAME`            | Within 1 dB of all three dry sounds (0.3 for a master chain)                                            |
| `TWIN`            | Within 1 dB, on the three sounds together, of a chain already kept (a master chain: 0.3, its own pack)  |
| `GROWS`           | Half a minute on, the piano at −1 dBFS, the last five seconds are over 1 dB above seconds 12 to 17      |
| `HOT`             | The same run peaks over +3 dBFS                                                                         |
| `NOISE`           | The same run still puts out over −30 dBFS nineteen seconds after the playing stopped, and holds nothing |

```bash
# Once, and again when an effect's presets change: every preset alone (about 25 minutes; CHAIN_BENCH_SHARD=0/4 splits it)
CHAIN_BENCH=probe pnpm vitest run src/dsp/factory/chain-packs/bench/probe.test.ts
# Once: the bank's own chains as the bench hears them
CHAIN_BENCH=bank pnpm vitest run src/dsp/factory/chain-packs/bench/build.test.ts
# A palette's words, nothing measured (five seconds): tmp/chain-bench/sample-<pack id>.txt
CHAIN_BENCH=build CHAIN_BENCH_PACK=<pack id> CHAIN_BENCH_DRY=1 pnpm vitest run src/dsp/factory/chain-packs/bench/build.test.ts
# The pack, measured (about five minutes): tmp/chain-bench/<pack id>.txt and chain-packs/<pack id>.ts
CHAIN_BENCH=build CHAIN_BENCH_PACK=<pack id> pnpm vitest run src/dsp/factory/chain-packs/bench/build.test.ts
# After packs were drawn side by side, or after the lexicon, a recipe or a palette was mended: see below
CHAIN_BENCH=settle pnpm vitest run src/dsp/factory/chain-packs/bench/build.test.ts
```

Packs drawn at the same time have not seen each other, and a chain is only
as true as the lexicon was on the day it was drawn. `settle` goes through the
packs in their order and takes out of each what an earlier pack already has
(a name, an id, the same effects on the same presets, a sound within the twin
limit), what no longer fits its recipe's slots or the builder's rules as the
lexicon and the recipes are now, what has a name its palette's words and its
leading preset's nouns no longer give, and what a reader struck
(`tmp/chain-bench/struck.json`, `{ "<pack id>": ["<chain name>"] }`: a reader
with the pack's report in front of them is the only check there is on a name
that says something its chain is not). It says every remaining chain's
sentence again in the lexicon's present words. Building each pack once more
afterwards fills what was taken out and writes its module anew.

That is how the packs were made. Every pack was drawn and then read, a reader
to a pack, against the rule on names and for what a measurement cannot see: a
name that reads as a household object ("Rose-petal pan", for a pan from side
to side), a choir where nothing sings, a master chain whose equaliser thins
the bass of a whole mix, two effects that cancel. The first reading struck
about one chain in seven. What it found was mended where it came from, in the
lexicon's nouns, clauses and tags, the recipes and the palettes' words, not
chain by chain; `settle` then held every chain to the mends, about half were
drawn again, and the new ones were read in their turn. The second reading
struck about one new chain in fourteen, most for a name ("Plate on the
stairs", "Finish a flight up") and a few for a pattern no rule yet refused (a
faint room before a hall, the top dulled twice); those were mended the same
way, an eighth of the chains were drawn once more, and those were read a
third time. The third reading struck about one new chain in twenty-five, a
third of them a name that was another's words turned round, which the bench
now refuses. The thirty or so chains drawn after it were read by whoever ran
the bench, not by a reader to a pack.

The bench keeps what it has drawn under `tmp/chain-bench/` and draws only what
a pack still lacks, so a pack that is short after a change is topped up, not
drawn again; `CHAIN_BENCH_FRESH=1` starts it over. A pack that has shipped is
not drawn again at all: see "Kept" below.

### What a pack chain is held to

`src/dsp/factory/chain-packs/__tests__/<pack id>.chains.test.ts` reads every
chain of its pack and renders every tenth on the bank's dry phrase;
`FACTORY_CHAIN_PACKS=all pnpm vitest run src/dsp/factory/chain-packs` renders
them all, which is how a pack is checked before it ships.
`chain-packs.test.ts` reads across the packs.

| Entry  | Rule                                                                                                                                                     |
| ------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Pack   | A hundred chains or none, at least five in each of the seven groups                                                                                      |
| Chain  | Two to four effects, each on a preset, no effect twice; a valid patch of WASM devices; an id under its pack's                                            |
| Words  | A name of 3 to 20 characters that does not end in a digit, a one-sentence description of at most 140 characters                                          |
| Render | The bank's rules for a chain: peak at or below −5 dBFS on the dry phrase, within 4 LU of it, no DC offset, and a sound that is not the dry phrase        |
| Across | No id shared with anything in the bank or the packs; no name twice among all chains; no two chains on the same effects and presets, or set exactly alike |
| Kept   | A chain that has shipped keeps its id, its name and every value (`__tests__/shipped/<pack id>.json`, added to with `UPDATE_SHIPPED_CHAINS=1`)            |

The naming rule of the packs holds here too: a palette's words hint by place,
material, weather and hour, and where a noun of the lexicon would in one pack
name a work of the musician it takes after, that pack's palette lists it under
`avoid`.

## What the bench found in the devices

Writing the bank meant measuring every device and most of their presets.
The first group below was re-measured after it was reported and has since been
fixed in the devices; each entry says what the fault was, what the device does
now and what is left. The second group is as the bench reported it and is not
fixed.

Fixed:

- **`ether-reverb` preset "Frozen" was silent.** Freeze muted the input and
  the dry signal, so loaded with freeze on there was nothing to hold and
  nothing could get in. A freeze with nothing ringing now waits: the first
  sound gets in, and the room is held once its tail has passed its top. On
  the chain phrase "Frozen" comes out at −17.2 LUFS and is still there at
  the end (the last half second 1.6 dB under the loudest part). `expanse`,
  `grain-cloud` and `spectral-blur` are not changed: loaded with freeze on
  they still pass only the dry signal and hold nothing. No factory chain
  loads with a freeze on.
- **`fet-limiter` passed single transients.** A click at −6 dBFS left at
  +6 dBFS with 12 dB of input gain and at +18 dBFS with 24 dB, because the
  0.8 ms attack never sees it. A ceiling now follows the compressor (a wire
  to half scale, a tanh knee from there to full scale): the same clicks
  leave at 0.0 dBFS, and a steady tone is where it was (−7 and −4 dBFS).
- **`saturator` overshot full scale** with `outputDb` 0, on every curve and
  not only Hard. Most of it was the DC blocker tilting the flat top of a
  clipped low note: 3.7 dB over on a 41 Hz tone, 0.1 to 1.2 dB on the chain
  phrase at 12 to 36 dB of drive. The blocker now works under the curve's
  ceiling and that part is gone (41 Hz: 0.0 dB; the phrase: under 0.1 dB up
  to 24 dB of drive, 0.3 dB on Hard at 36). What is left is what
  band-limiting a squared wave adds, on a pure tone 0.1 dB at 12 dB of drive
  and up to 1.5 dB at 36: holding that would put back the aliasing the
  oversampling removes (−86 dBFS became −40 when it was tried), so it stays.
  At `oversample` 1x the output is the curve exactly.
- **`ember`'s pulse oscillator carried DC** when its width was off centre
  (the stock presets "Glass pad" and "Dark drone" by −0.045 and −0.027 at
  the oscillator). The pulse is now centred on zero at every width; both
  presets measure 0.000.
- **`grain-synth`'s built-in sound was out of phase in its middle.** With
  Spread 0 the side signal was 4 to 5 dB above the mid at positions 0.3 to
  0.6, so the stock presets there collapsed in mono until a sample was
  loaded. Its stereo is now made of each partial leaning a little from side
  to side, which sums to the plain partials in mono: the side is 5.6 to
  12.5 dB under the mid at every position.
- **`hall-reverb` lost level as mix rose**: its presets came out 2.4 to 4.5 LU
  below the dry signal, and 7 dB fully wet. The balance is now levelled
  (`docs/faust-devices.md`): the presets are within 0.9 LU of the dry phrase
  and steady sound within 0.2 dB at any mix. The nineteen factory presets
  that end in it had been turned up to make good the loss, so each was
  trimmed by what it gained (2.4 to 4.1 dB, at the instrument's volume or at
  the output of a tape, saturator or limiter standing before the reverb) and
  measures within 0.3 LU of where it was. Seven factory sounds struck at
  time zero are 0.7 to 2.6 LU louder at the same −6 dBFS peak: Mix glides up
  from zero in the first 20 ms after loading, which used to let the strike
  through 3.7 dB above the rest of the note and now lets it through 0.2 dB
  above.

As reported:

- `ether-reverb`: level and left/right balance move with pitch (about 7 dB and
  ±4.5 dB across transpositions of one phrase); its tail is shorter than
  `decay` says (near 11 s at `decay` 30); "Room" goes out of phase on pure
  tones; "Cathedral" runs about 5 dB hotter than `fdn-reverb` at a similar mix.
- `bloom-reverb` rings much shorter than its decay value; `shimmer`'s tail
  shortens as `shimmer` rises.
- `bowed-string` in Bow mode: `position` changes nothing measurable and
  `brightness` very little; only `pressure` moves the spectrum. Its Volume
  swell preset is quiet (−32 dBFS loudest on a chord) and its 0.9 s attack
  measures as 0.2 s.
- `felt-piano` plays its pedal thump on load when a preset sets `sustain` to 1.
- `modal-bells`: "Vibraphone" chokes short notes (release 0.75); "Gong" is
  very dark and quiet on low notes.
- `lattice` comes out about 5 LU quiet on every preset; `spectral-drifter` is
  close to mono and about 7 LU below the dry signal.
- `thesis` has no volume parameter and one key at high resonance sits near
  −39 dBFS, so three presets use `fet-limiter` input gain as make-up; its
  Width changes level and stays mono up to 75.
- `organ` is close to mono; `atmosphere`'s event types (rain, crackle) have a
  25 to 30 dB crest factor and sit far below the other sounds at default
  volume; `tape` hiss keeps running after the notes stop, by design.
- Wet levels differ widely between reverbs fully wet: `plate-reverb` "Long plate"
  +6.5 LU, `spectral-blur` "Slow dissolve" +5 LU (`hall-reverb` "Hall" was
  −7 LU and is levelled now, see above).
- `choir` with `ensemble` above 0, or any vibrato, beats deeply enough for
  `analyzeSound` to count notes (27 onsets on one held note at `ensemble` 1);
  `organ` does the same at `celeste` 0.9. The factory sounds made from them
  keep both at 0.
- `atmosphere` at its default width has as much side as mid; `sympathetic`'s
  Major and Minor tunings follow the root's own scale (root D rings F sharp
  and C sharp); `drone` "Tanpura" has its fifth partial as loud as the root.
- Found while the bank went from 34 sounds to 100, and worked round in the
  recipes (`sounds/`), not fixed:
  - Level: instruments leave at about −35 dBFS RMS, so `ambient-comp` does
    nothing above a threshold of −45 and `fet-limiter` nothing under about
    30 dB of input. Both let a pick through and pull the body of the note
    down after it, so a plucked sound comes out quieter at the bank's peak,
    not louder (`soften` or `ambient-limiter` "Pinned" does what was wanted).
    `ambient-comp` is linked on stereo power, so the level of the mono sum
    still moves after it.
  - `felt-piano`: the level of a single note depends on its pitch, E4 about
    10 dB over D4 at gain 0.6 and 5 to 6 dB at 0.9, so the balance of a phrase
    shifts from key to key.
  - `flute`: its pitch rises with how hard it is blown and is in tune near
    gain 0.75; one flute alone is close to a sine.
  - `tanpura`: the key played is not the string heard first (key G3 sounds D3,
    the first string a fourth under it), and its plucks wander in time by
    design: twelve take 7.9 to 8.1 s, so a loop sets `speed` for the cycle to
    fill it (2.698 for twelve plucks in 8 s).
  - `handpan`: a note struck again adds to what still rings of it, so the
    second round of a phrase is louder than the first.
  - `pedal-steel`: on a picked note the third harmonic is the loudest partial,
    10 dB over the fundamental, which is a black key on B. A held note
    darkens and its fifth beats; only `sustainer` fully wet holds it level.
  - `modal-bells` "Church bell": its partials are 0.5, 1, 1.2, 1.5, 2, 2.5, 3,
    4, 5.33, 6.67 and 8 times the note. The minor third (1.2) is a natural
    only over D, E, A and B, and 2.5 is a major third: `position` 0.667 puts
    that one on its node, which leaves D as the root with every partial on a
    white key.
  - `harp`: `halo` does nothing while a single string rings.
  - `dusk`: its chorus turns at 0.513 Hz whatever is set, which no loop of 8
    or 16 s comes round on; the `chorus` effect at 0.25 Hz does.
  - `fm-glass`: with `detune` above 0 the two sides beat against each other
    to silence in mono.
  - `ladder-bass`, `aurora`, `wavetable`: `sub` adds the octave below every
    note of a chord, which puts close intervals in the bass. Alone under one
    low note it is all there is under 40 Hz, where `analyzeSound` hears no
    pitch: a sub drone needs harmonics above it to stay a drone five
    semitones down.
  - `horns` with `section` above 0 and `chamber-strings` with more than one
    player move enough to read as a pad, not a drone; so do spring and plate
    reverbs after a held `pedal-steel`.
  - `mallets` at `decay` 1.5: the bars stop before a hall's tail does, and the
    tail is counted as hits (one key read as a beat); at 2.2 it is not.
  - `plate-reverb`: the drift in its tail under one long held note is counted as
    hits; `hall-reverb` under the same note is not.
  - `sampler` preset "Tape choir" plays an octave down and six cents sharp
    (`fine` 6).
  - `spring-reverb` and a plate after a held `pedal-steel` chord: the
    brightness of the result jumped from key to key; through `expanse` it
    rises evenly with the key.
- Found while the bank went from 170 presets to 680 and from 76 chains to
  216, and worked round in the presets and chains, not fixed:
  - Stereo reverbs put a single steady note to one side, by how its pitch
    falls on their delay lines. The preview chord measures centred, so the
    bench's width figure does not show it. On pure tones (flute, clarinet,
    sine, glockenspiel, tines): `spring-reverb` 10 to 16 dB ("Two spring
    tank", "Long three spring"; "Narrow warm tank" is balanced), `ether-reverb`
    up to 8 dB and 12 to 16 on a fading tail ("Bright chamber", "Cathedral"),
    `fdn-reverb` "Short ambience" up to 12.6 dB on a fading note and 1 to 4
    when larger, `plate-reverb`, `shimmer` and `expanse` 4 to 6, `vowel-reverb` up
    to 4.7 at full width, `hall-reverb` 1 to 4. `bloom-reverb` with `bloom` 0
    stays within 0.2 dB but rings on A. A preset on a pure-toned instrument
    therefore ends in `hall-reverb`, `bloom-reverb` or a narrow room.
  - Echoes and followers lean too: `tape-echo` and `echo-memory` to the left
    at any `spread` (3.3 dB at 0.5), `octaves` by note with `spread` up,
    `sympathetic` 4 to 15 dB left in its tail at `width` 0.6 and above (0.35
    is balanced, and narrowing it raises its level 3 dB), `pad-follower` 1 to
    2 dB left on a phrase and up to 8 on one note, `re-amp`'s room up to 3 dB
    either way as `room` moves and 7 to 10 on a far microphone, `phaser` on a
    sparse low spectrum at `stereo` above about 15.
  - Instruments that pan by pitch before any effect: `flute`, `organ`,
    `handpan`, `harp` (low strings 3.5 dB left), `zither` (up to 6 dB),
    `tanpura` (each key's first string is on the left), `west-coast` with
    `chance` up, `modal-bells` with `spread` above 0.2, `fm-glass` on its Bell
    and Glass algorithms, `horns` with `section` 1 (10 dB from side to side
    on a pure tone).
  - `fet-limiter` works from −12 dBFS on each channel, lets a pick or strike
    through and pulls the ring down after it with its half-second release, so
    it is no clean make-up gain and pumps a bed under sparse clicks.
    `analog-drive` at low drive holds a pick where `ambient-comp` "Pluck
    tamer" lets it through; `analog-drive`'s own auto gain holds an output
    ceiling (fed −1 dBFS it peaks at −12 to −15).
  - `auto-filter` in Peak mode gains about 2Q at its cutoff with nothing to
    make it good (+21.6 dB at Q 6: a held note the sweep crosses comes out
    11 dB louder), and its envelope follows linear level, so "Touch wah" barely
    moves at the level instruments leave at.
  - Mixes that are crossfades and cost level part-way: `chorus` (2.5 to 4 LU
    at 0.4, and it combs a pure tone by up to 5 dB from key to key),
    `micro-looper` (4.5 LU at 0.4), `ambient-comp`, `phaser` (3 LU at 0.5),
    `vinyl` (2.5 LU).
  - Devices that add level: `ether-reverb` grows with `decay` ("Cathedral"
    +4 LU alone, "Shining tail" 11 LU hot fully wet) and passes full scale at
    a mix of 0.3 to 0.4 fed at −1 dBFS; `spectral-blur` +2.5 LU at a mix of
    0.3 to 0.45 with wet peaks 4 to 6 dB over the dry, and it delays the dry
    signal 47 ms; `freq-shifter` "Barber pole" +3.8 LU and up to 7 dB of
    peak. `spectral-drifter` goes the other way, its wet 9 to 12 dB under
    the dry.
  - Noise that outlasts the notes: `radio` interference fires with no input
    at any amount above 0 and its static runs about 20 s after the input
    stops (and `radio` is mono, with no output level); `vinyl` surface noise
    starts with the first input and never stops; `tape` hiss as before.
  - `stereo-widener` "Mono" is not mono under about 1 kHz (the side of a wide
    pad stays 8 dB under the mid); `rotary` widens only above its 800 Hz
    split; `low-bitrate` gates to digital silence, so a reverb before it
    loses its tail 1.2 s after the release.
  - Instruments: `ember`'s unison copies are detuned in equal steps and
    start an eighth of a cycle apart, so eight voices nearly cancel on a
    first note and surge about once a second, and its LFO to Amp or Pan is
    not smoothed; `dusk`'s chorus I + II is a fixed comb and exactly mono;
    `felt-piano`'s `action`, `pedalNoise` and `sostenuto` do nothing
    measurable and `polyphony` 1 clicks on a stolen voice; `guitar` stops a
    note on key release whatever `sustain` says; `thesis` voices share one
    noise source, so bands that coincide add in phase; `wavetable`'s sub
    starts at a random phase against its oscillators; `ladder-bass` mixes saw
    and square in opposite polarity (near `wave` 0.42 the fundamental
    cancels); `tape-orchestra` holds a note for ever at `length` 9; `drone`
    with `partials` 0 leaves one partial at full level.
  - Presets that shipped and flag on the stress run, left as they shipped:
    eight keys at full velocity pass −1 dBFS on Slow shore, Temple
    shakuhachi, Soprano into tape echo, Bare piano hall, Ice chime crystals, Rain
    taps, Yarn marimba and Storm over the hills; the chains Frozen room,
    Spectral smear, Harmony in thirds and Chord organ pass full scale fed at
    −1 dBFS; Latched pedal tone grows because it loads held.
- Found while every preset of every effect was measured alone for the packs'
  chains (`chain-packs/bench/probe.test.ts`: 826 presets on a sparse piano, a
  held chord and bells), and worked round in the lexicon, which says of a
  preset what it measures as and not what it is called. Not fixed:
  - Presets that are not what their names say: `hall-reverb` "Dark hall"
    measures brighter than "Bright hall", and `fdn-reverb` "Bright air" is
    not bright; `shimmer` "Endless ascent", `spectral-blur` "Endless",
    `low-bitrate` "Frozen stream" and `grain-delay` "Frozen haze" die away;
    `sustainer` "Frozen moment" catches nothing and `micro-looper` "Soft
    bed" has lost its loop in ten seconds; `ether-reverb` "Frozen" and "Soft
    freeze" pass the first sound and mute everything after it; `swell` "Slow
    attack" takes 160 ms; `chorus` "Vibrato" is a warble with the dry sound
    in it; `analog-delay` "Noisy clock" adds no noise; on `vinyl` "Slow
    platter" the spin time does nothing.
  - Presets that barely act at the level instruments leave at:
    `spectral-drifter` (every preset 0.1 to 1.5 dB off the dry sound),
    `vintage-digital` (nine of sixteen under 1 dB), `saturator` (and its
    "Init" comes out 5.8 LU hot), `auto-filter` "Low-pass gate" (no envelope
    amount).
  - Level: eleven of `lattice`'s sixteen presets come out more than 3.5 LU
    quiet; `octaves` has no level control and runs 2 LU hot;
    `stereo-widener` "Ultra wide" is 9 LU hot on a held chord and
    `bloom-reverb` "Wide summer" 6 LU.
  - Stereo: with the Random shape an LFO's Stereo does nothing under 180°,
    so those `flanger` and `phaser` presets stay mono; `rotary`'s brake
    presets are near mono.
  - `echo-memory` "Far back" and "Minute ago" read as growing on the bench's
    half-minute run, which is shorter than their reach: probably a false
    alarm, and they are kept out of the packs' chains all the same.
  - The noise devices (`noise-floor`, `vinyl`, `tape`, `radio`) put out
    nothing until they have been played into and go on after the playing
    stops, so a render of silence says nothing about them: the bench reads a
    chain's noise from the end of a half-minute run in which the playing
    stopped at six seconds.
  - Found when the lexicon was gone through again after the packs' chains had
    been read: `swell` "Backwards" plays nothing backwards (a late swell) and
    "Loud notes only" is a gate; `shaped-reverb`'s Reverse shape is a rising
    level, not a reversal, and its Pulse shape makes three waves in a Time;
    `sustainer` "Wavering choir" has no vowels in it; `tremolo` "Drifting
    comb" and "Slow chorus" are a comb sweep and a chorus; `micro-looper`
    "Sampler grit" is muffled and has no grit; `rotary` sums what it is given
    to mono; `tape`'s and `patina`'s hiss sounds only while something passes;
    `fet-limiter` "Squash", "Tucked under" and "Flattened" measure alike;
    `analog-drive` "Warm glue" tilts by about 4 dB at either end;
    `sympathetic` "Minor wash" is 8.5 LU hot on bells and `patina` "Hot
    valve" 6 LU over the dry sound; `stereo-detune` "Thickener" and "Top
    only", `vowel-reverb` "Lone voice" and `spring-reverb` "Dark amp spring"
    are under 1 dB off it.
  - Two preset names a reader took for names of things that are sold:
    `grain-delay` "Crystals" (octave-climbing grain repeats) and `rotary`
    "Chorale" and "Tremolo" (a maker's labels for the two speeds). The
    lexicon no longer names a chain for them; the presets are as they shipped.
  - Of the bank's own 216 chains the packs' bench would refuse fifteen: eight
    are too near the dry sound (most of them master chains, within 0.3 dB),
    five still put out over −30 dBFS half a minute on (loops and holds that
    are meant to go on), two are over 3.5 LU quiet on the piano, one of
    those five among them, and one passes +3 dBFS fed at −1.
- Found while the bass was added (four instruments, 91 presets, 68 sounds),
  and worked round in the presets and sounds, not fixed:
  - Reverbs under a bass: `hall-reverb` "Far away" at a mix of 0.6 puts a
    lone 110 Hz tone 9 to 13 dB to the right; `re-amp` "Down the hall" leaves
    the side only 3.8 dB under the mid below 150 Hz; `spring-reverb` at a mix
    of 0.3 and a decay of 1.6 s took 18.6 dB out of one bass note and left
    its neighbours alone. A bass preset keeps its reverb narrow, short, or
    above a low cut.
  - Level: `saturator`'s presets, `ambient-comp` and `tamer` do nothing at
    the level a bass instrument leaves at; `analog-drive`'s auto gain gives
    2.5 dB less out for 6 dB less in, so it is no leveller; `ambient-limiter`
    Release does nothing at Ride 0.
  - Time: `tape` is 8.7 ms late and `patina` 5.7, which a bass line that
    keeps time shows against the grid, so neither is on one.
  - `ladder-bass`: its oscillators never restart, so no two rounds of a loop
    are the same wave and a fold over a sounding note dips by however far
    they are out of step (up to 6.9 dB over 20 ms, by key and tempo). Its
    four lines end each round on a rest and fold over 2 ms inside the first
    strike, which holds the first 20 ms of a round within 0.3 dB of the
    round played straight in every key; the bench's `fold` then reads where
    in its cycle the wave is, not a level, and says FOLD of some keys. Its
    filter envelope cannot open slowly, only close; a filter closing fast
    reads 16 cents flat on A1 while it closes.
  - A line that keeps time is exact, round for round, only while its rests
    and fades fit between the beats: the sub, FM and acid lines are measured
    exact from 60 to 160 bpm. One sub line (233) swells too slowly for the
    analysis to hear a hit, reads as a pad and keeps no time. One acid line
    (244) reads as a texture at 130 bpm and above, its dotted figure taken
    for the beat.
  - `string-bass`: the small differences between its plucks are never
    reseeded, so two rounds of a loop differ by a residue of −19 to −24 dB
    (a note moves by up to 1.4 dB); Upright's thump has no pitch and reads as
    11 to 22 % of notes off the key.
  - `analyzeSound` on bass lines: three, three and two eighths on the grid
    read as 82 bpm at a confidence of 0.53, and a sub alone under 40 Hz has
    no pitch it can hear (as above).
  - The bench's "nearest" figure compares presets of different categories on
    different phrases (a bass on the bass phrase, a pad on the chord), so it
    says nothing between a bass and anything else; among basses of different
    instruments the nearest pairs are 1.1 dB apart, which the rule (one
    instrument at a time) allows.
- Found while the house sounds were added (the Club Kit, its twenty presets
  and 81 sounds), and worked round in the sounds or left as it is, not fixed:
  - `analyzeSound` away from 120, where the bank's tests ask for a kind: the
    rim in three, three and two (431) reads as a phrase with no tempo at 126
    and at 140; the piano riff (491), whose stabs make a dotted eighth the
    pulse it finds, is a beat up to 120 and a phrase at 122 to 128 in every
    key; the clap roll fill (440), in which no two claps are a beat apart,
    is a one-shot from 121 to 160; the organ, tine, pluck and late night
    riffs (492, 493, 496, 498) are phrases at 60 or from 160 up; the clap
    and the snare on two and four (416 to 418) are a beat at half the tempo
    at 126 and 140. Each is what its name says at every tempo: what moves is
    the reading.
  - The first stroke of a loop is on its first sample, where the analysis
    counts no onset: it finds fifteen hits for sixteen in the shakers and
    three of the tops (424, 425, 432, 433, 435). The stroke is there and as
    loud as its mark.
  - The Club Kit plays a stroke at a level of 0.25 plus 0.75 times its gain,
    so its softest stroke is 12 dB under its hardest and the marks `o` and
    `-` of a row are 2 and 5 dB under an `x`. The ghost snares of two grooves (404, 410) are
    struck softer than the marks go, at gains of 0.2 and 0.05, and lie 7 and
    10 dB under the clap; a variant's gain stops at 0.02.
  - Every groove peaks at −6 dBFS, and a long deep kick carries more under
    one peak than a short bright one: the twelve grooves are 6.3 LU apart at
    120, the three on the deep kit the loudest (−20.6 to −20.8 LUFS) and the
    rim and shaker groove on the bright kit the quietest (−27.0), fifteen of
    the 66 pairs more than 4 LU apart. At the kit's own level they would be 4.5 LU
    apart, with four of them over what one part of a kit may peak at and two
    in a room of their own, so they are whole sounds at the bank's peak.
  - Two fills stay over a groove at the kit's level: the hat stutter (441)
    5 to 9 dB over the hats of a groove of its own character and the kick
    and snare fill (442) 4 to 7 dB over its clap or rim. That is the kit's
    balance and their marks, hats at `X` where a groove has `o`. The clap
    roll (440) starts on beat two, which the bench calls `LATE`, and at 140
    its last clap is only 22.6 dB down when the fade starts: the fade ends
    it.
  - A rise stops at its loudest, so the bench says `CUT` of the seven that
    rise (471 to 475: the last 50 ms, fade and all, are 11 to 14 dB under
    the peak; 478 and 479 end on the crash's stick with no fade), and
    `OFFKEY` of the two sweeps down and the falling sub (476, 477, 482):
    noise has no key and a slide passes every one. The two reverse crashes
    are also `LATE`: a crash dies fast, so its reverse is quiet for long,
    within 40 dB of its peak only 0.3 to 1.5 s into the one bar and 0.6 to
    3 s into the two, by key and tempo, and at −38.8 to −35.8 LUFS they are
    the quietest risers. Under 60 beats a minute a bar is longer than the
    crash and the reverse is played twice, a stick on the middle of the
    sound and one on its end. The loudest 50 ms of a noise riser ends 18 to 115 ms before the
    sound does (254 ms for the four-bar band at 96) and that of the chord
    riser (475) up to half a second before, by key; the last 50 ms are
    within 2.2 dB of it in all of them.
  - A single hit is mostly silence: the rim, the closed hat and the shaker
    are 45 to 80 ms of drum in the two seconds a sound is at least. Under
    the long kick (465) the hall has low resonances of its own that do not
    move with the key (44 to 75 Hz, 12 to 25 dB under the kick's note): 73
    to 92 % of the tail's power is within 50 cents of the note in every key
    and its strongest line up to 19 cents off it.
  - Echo and plate behind a kit: no stock echo that follows the tempo
    filters its first repeat (`tape-echo`'s low cut is in its feedback
    path), so a kick on every beat comes back whole once, 17.3 dB over a
    rim's first repeat on a dotted eighth, with the low cut at 120 Hz and
    at 800 Hz alike. The dub echo groove (409) writes its four echoes as
    strokes of the rim, each softer; the preset "Dub echo kit" has the kick
    in its first repeat, 9.5 dB under the hit like every other drum, and
    25 dB further down from the second. `plate-reverb` has no low cut:
    behind a whole kit the kick's tail is the loudest thing in it, 9 dB
    over the clap's, and above 300 Hz the ride leads. So the plate of the
    preset "Plate clap kit" is `shimmer` with Shimmer at 0, a plain reverb
    that has a low cut, set at 500 Hz: the clap's tail is the loudest by
    5.5 dB and the kick's is 9 dB under it.
  - The riffs: the organ, the pad and the string stabs (492, 494, 497) do
    not play the same wave twice (oscillators that run free, an ensemble),
    so they are folded at equal power, and laid end to end they differ from
    the next round played straight only 30 dB or more under their loudest.
    With two sawtooths running free at equal level a written note of the
    dub chords (495) cancelled for a whole stab in some keys and tempos (a
    fundamental over 20 dB down in 14 of 72 stabs), so it and the pad set
    `oscMix` to 0.25. The string stabs have their weakest note over 12 dB
    under in 10 of 144 bars and none gone. The tine chords (493) leave three
    of their four roots to the bass, and the rolling bass (500) steps into
    each next root on its last eighth, 29 of 32 notes a root or a fifth. The
    piano riff and the pumping pad are the dearest of the 81, 10.3 and 9.2 %
    of real time as the bench reads them (the piano 9.0 % in CPU time).
  - The variants bench flags 41 of 48 variants of the layers at an amount of
    1, `KIND` on most of them.
- `renderPatch`'s loop fold is an equal-power crossfade, which is right for
  noise and moving sound but adds a steady tone to itself in amplitude: a held
  note can come out up to 3 dB louder or quieter across the crossfade,
  depending on the phase it meets itself in. The organ, cello and string
  sounds get round it in `sounds/first.ts`: each note is retuned by under two cents
  to a whole number of cycles per loop, and a `freq-shifter` then moves
  everything a quarter of a cycle per loop, so every partial meets itself a
  quarter turn on, where amplitudes add in power.
