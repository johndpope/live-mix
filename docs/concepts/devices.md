# Devices and the registry

A **device** is any processor that satisfies one contract (R9): typed
parameters with range, taper, unit and default; `setParam`/`getParam`;
`bypass`; reported latency; an `input` and `output` node; `dispose`. Five
kinds satisfy it and a strip, bus, master or rack chain hosts any of them
without knowing which:

| Kind      | Class           | Runs                                                                               | Where                                                                                               |
| --------- | --------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| `node`    | `NodeDevice`    | Native Web Audio nodes                                                             | core entry (`filter`, `eq3`, `parametric-eq`, `compressor`, `delay`, `utility`, `convolver-reverb`) |
| `wasm`    | `WasmDevice`    | C++/Faust compiled to the C ABI, one `WebAssembly.Instance` per `AudioWorkletNode` | `./dsp` — nine stock devices ([catalogue](../devices.md))                                           |
| `worklet` | `WorkletDucker` | A hand-written AudioWorklet processor                                              | `./dsp` (`ducker`)                                                                                  |
| `rack`    | `Rack`          | Parallel chains of other devices                                                   | core entry (`rack`)                                                                                 |
| `wam`     | `WamDevice`     | A WebAudioModules 2.0 plugin                                                       | `./wam` ([wam.md](../wam.md))                                                                       |
| `native`  | `NativeDevice`  | A VST3 or Audio Unit plug-in, in a plug-in host process beside a desktop shell     | `./native` ([native.md](../native.md)); not in a browser tab                                        |

```ts
interface Device {
  readonly id: string // device type, e.g. 'plate-reverb'
  readonly params: Record<string, ParamSpec> // { id, name, min, max, default, taper: 'linear' | 'log', unit }
  readonly input: AudioNode
  readonly output: AudioNode
  readonly latencySec: number
  readonly latencySamples?: number // exact where known (limiter: 77 at 48 kHz)
  bypass: boolean // 5 ms dry/wet crossfade, chain keeps running
  setParam(name: string, value: number): void // clamped, ramped
  getParam(name: string): number
  dispose(): void
}
```

`NoteDevice` adds `noteOn(id, frequency, gain?)` / `noteOff(id)` (instruments;
`isNoteDevice`), `ObservableDevice` adds `onChange` (every stock kind; what
`useDevice` subscribes to). Parameter tables live in TypeScript next to each
device, readable before it is instantiated, and `normalizeParam` /
`denormalizeParam` map a value to a 0..1 knob position through its taper —
the same maths the UI kit, the control surface and the macros use.

## Node devices

Stock Web Audio graphs behind `NodeDevice`: every parameter change ramps the
underlying `AudioParam` over the same 5 ms the WASM bypass crossfades. Each is
held to what its settings say, where the browser's node says something else:

- A `BiquadFilterNode` reads the Q of a low-pass and a high-pass in decibels.
  A cut's Q is written in decibels (`cutQDb`, `FLAT_CUT_Q_DB`): the
  `parametric-eq`'s low and high cut and the `delay`'s damping are flat
  (Butterworth: 3.01 dB down at the corner, never over flat), and the
  `filter`'s `q` is one number for every shape, 0.707 a flat cut and 2 a peak
  of 6 dB.
- A `DynamicsCompressorNode` adds a make-up gain of its own
  (`compressorNodeMakeupDb`, 3.66 dB at its defaults). The `compressor` takes
  it off again, so `makeupDb` is all the gain there is: at 0 a sound under the
  threshold leaves as loud as it came. (The node always gives two channels, so
  a mono sound leaves it stereo.)

A new node device is a param table plus a `build(context)` returning the chain
and one applier per param:

```ts
import { defineNodeDevice, NodeDevice } from '@kieranklaassen/live-mix'

const TILT = defineNodeDevice({
  id: 'tilt',
  params: {
    tilt: { id: 0, name: 'Tilt', min: -6, max: 6, default: 0, taper: 'linear', unit: 'dB' },
  },
  build(ctx) {
    const low = ctx.createBiquadFilter()
    low.type = 'lowshelf'
    const high = ctx.createBiquadFilter()
    high.type = 'highshelf'
    low.connect(high)
    return {
      input: low,
      output: high,
      nodes: [low, high],
      apply: {
        tilt: (value, ramp) => {
          ramp(low.gain, -value)
          ramp(high.gain, value)
        },
      },
    }
  },
})
const tilt = new NodeDevice(ctx, TILT, { params: { tilt: 2 } })
```

`ConvolverReverb` (`createConvolverReverb`, a generated hall impulse) is the
node reverb Breathwork Live puts under the coach's voice.

## WASM devices and the C ABI

**One DSP source, two hosts** (KD3, KTD5): a device is C++ compiled with
Emscripten to a flat C ABI, and the same source builds natively in JUCE.
Every module exports exactly this (`cpp/common/device_api.h`):

```c
void   device_init(float sample_rate, int max_block_frames);
void   device_set_param(int param_id, float value);
float* device_in_left(void);  float* device_in_right(void);
float* device_out_left(void); float* device_out_right(void);
int    device_max_block_frames(void);
void   device_process(int frames);   // allocation-free
// instruments add: device_note_on(id, frequency, gain), device_note_off(id)
// devices with meters add: float device_meter(int index)
```

Built with `emcc -O3 -fno-exceptions -fno-rtti --no-entry -s ALLOW_MEMORY_GROWTH=0`,
no JS glue, one static instance per module. On the main thread
`WasmDevice.create(ctx, definition, options)` compiles the module once per
page, adds the worklet script once per context, and gives each device its own
node and `WebAssembly.Instance`. Parameters travel over the `MessagePort`
(`set-param`) and are smoothed inside the C++; bypass is an in-thread 5 ms
crossfade; every factory accepts `{ processorUrl, wasm }` overrides
([getting started §3](../getting-started.md#3-worklet-and-wasm-asset-resolution)).
A device can report what it is doing, such as a compressor's gain reduction:
its manifest names the readings (`meters`), the module exports `device_meter`,
and once something watches (`device.watchMeters()`, or `useDeviceMeter` in
React) the worklet posts them 30 times a second. Nothing
is posted while nobody watches. `isMeteredDevice(device)` tells such a device
from a plain one.

The committed `.wasm` artefacts reproduce byte-for-byte with the pinned
emsdk (CI gate), and `pnpm test:native` runs every device's C++ parity harness
with the system compiler. Adding one is a [recipe](../recipes/adding-a-wasm-device.md);
the nine stock devices, their origins, parameters and measured CPU cost are in
[devices.md](../devices.md); Faust's path onto the same ABI is
[faust-devices.md](../faust-devices.md).

## The registry and presets

`devices` (a `DeviceRegistry`) maps ids to descriptors — metadata, param
table, factory presets, version and factory — so an engine or a UI can
enumerate and instantiate any device uniformly (R31). The node devices are
pre-registered; the WASM devices join with one call from `./dsp`; a WAM joins
after a probe ([wam.md](../wam.md#registry-kind-wam)).

```ts
import { devices } from '@kieranklaassen/live-mix'
import { registerStockWasmDevices, wasmDeviceDescriptor } from '@kieranklaassen/live-mix/dsp'

registerStockWasmDevices() // plate-reverb, fdn-reverb, stereo-widener, hall-reverb, fet-limiter, ducker, spectral-drifter, ether-reverb, felt-piano
devices.register(wasmDeviceDescriptor(MY_DEVICE, { name: 'Mine', category: 'reverb' }))

devices.list({ category: 'reverb' }).map((d) => d.name)
const plate = await devices.create('plate-reverb', ctx, {
  preset: 'Small plate',
  params: { mix: 0.2 },
})
const preset = devices.capturePreset(plate, 'Tonight') // { name, deviceId, deviceVersion, params }
localStorage.setItem('plate', serializePreset(preset))
applyPreset(plate, parsePreset(localStorage.getItem('plate')))
```

An engine takes its own registry (`createEngine({ devices })`) — the
playground gives its mock-context demo a registry without WASM devices, since
the mock cannot host a worklet. Presets are partial param snapshots stamped
with the descriptor version; on load, unknown params are dropped and values
clamped, so a preset from an older device version still applies. A descriptor
may carry `experimental: true` (Felt today: over the CPU gate) for hosts to
label or hide.

A preset is one device. A **patch** is an instrument with its effects, or an
effect chain: `validatePatch`, `createPatchEffects` and `replaceInserts` load
one, `renderPatch` (`./dsp`) plays one without an audio context, and the
factory bank is 1,408 instrument presets, 385 chains and 325 sounds built that way
([factory.md](../factory.md)).

## Racks and macros

A `Rack` is a `Device` made of parallel `Chain`s summed back to one output, so
it sits anywhere a device does — a strip, a bus, the master, another rack.
Each chain is an ordered insert list with its own gain, pan and mute (5 ms
ramps) and a `keyZone`/`selectorZone` reserved for instrument racks. An empty
rack passes audio; `mix` is the rack's dry/wet (linear law, default wet) and
bypass crossfades to dry. Racks nest.

```ts
import { Lfo, createCompressor, createFilter, createRack } from '@kieranklaassen/live-mix'

const rack = createRack(engine.context, { name: 'Space' })
const dry = rack.addChain({ name: 'Dry', gain: 0.8 })
const wet = rack.addChain({ name: 'Wet', pan: 0.3 })
const squash = createCompressor(engine.context)
const tone = createFilter(engine.context)
wet.addInsert(squash)
wet.addInsert(tone)
music.strip.addInsert(rack)

// Macros: eight 0..1 params (`macro1`…`macro8`, plus `mix`) mapped onto inner
// device params with a range and a curve, following the param's taper (a log
// frequency sweeps geometrically). A macro's first mapping adopts the param's
// current position, so nothing jumps; later mappings move the param.
rack.mapMacro(0, tone, 'frequency', { min: 200, max: 8000, curve: 'logarithmic' })
rack.mapMacro(0, squash, 'threshold', { min: -12, max: -36 }) // inverted range
rack.macros[0].name = 'Tone'
rack.setParam('macro1', 0.5) // ≡ rack.macros[0].set(0.5)

// The macros are Macro modulators: lanes and LFOs drive them through the
// engine's ModMatrix, and they are ModSources other routes can read.
engine.modulation.attach(rack.macroTarget(0, { base: toneLane }))
engine.modulation.map(new Lfo({ rateHz: 0.1 }), rack.macroTarget(1), 0.3)
```

`devices.create('rack', ctx, { preset: 'Centred' })`, `capturePreset(rack)`
and `applyPreset` cover the macro and mix values. A whole-rack preset is the
structure too: `captureRackPreset(rack, 'Tonight', { registry: devices })`
records every chain's settings, every device as a preset (nested racks
recursively), macro names, values and mappings; `serializeRackPreset` /
`parseRackPreset` are its JSON form, and
`await createRackFromPreset(ctx, preset, { registry: devices })` rebuilds it
through the registry (`deviceOptions: (id) => ({ processorUrl, wasm })` hands
per-device factory options through).

## Latency and delay compensation

Every device reports `latencySec`, and those that know it exactly also report
`latencySamples` (the true-peak limiter: `truePeakLimiterLatencySamples(sampleRate)`,
77 at 48 kHz; every `NodeDevice` and `WasmDevice` derives it from the seconds
otherwise; `deviceLatencySamples()` reads either). Plugin delay compensation
(R12) then works at two levels:

- **Automatic inside a rack.** Each chain ends in a `DelayNode` set
  sample-exactly to the longest chain's latency minus its own, updated whenever
  any chain's inserts (or a nested rack's) change, so parallel processing never
  smears. The rack reports its longest chain as its own latency.
- **On request across the mix.** `engine.alignLatency()` gives every clip and
  instrument track an `AlignmentDelay` insert (one `DelayNode`, zero reported
  latency) sized so all of them reach the output together with the longest
  path; re-run it after inserts change and the stages resize in place.

Reported only, never delayed: **live-input tracks** (monitoring stays
immediate; `{ liveInputs: true }` opts in — the offline renderer does), returns
(sends are post-fader, so a return hears its sources already aligned), plain
buses, groups, element tracks, and sends themselves. A device's latency counts
whether or not it is bypassed, so toggling bypass never moves a delay line, and
a bypassed device plays its dry signal as late as it reports (a node device, a
WAM plug-in and a rack hold it in a delay, a WASM device in its processor), so
the bypass never moves the sound either. A device can be made bypassed
(`registry.create(id, context, { bypass: true })`, which a score's renderer
does for a device the score marks bypassed): it is dry from its first sample,
with no crossfade ([render § A bypassed device and an aligned strip](./render.md#a-bypassed-device-and-an-aligned-strip)). Compensation is capped at
`PDC_MAX_DELAY_SECONDS` (1 s) per stage. Returns, groups and sends are held
back too once the sends are counted ([below](#what-is-sent)).

```ts
const report = engine.latencyReport() // creates no nodes
report.masterSamples // inserts + limiter on the master (77 with the true-peak limiter at 48 kHz)
report.maxArrivalSamples // what alignLatency brings every alignable path to
for (const path of report.paths) {
  // { key: 'track/music', kind, ownSamples, compensationSamples, latencySamples,
  //   arrivalSamples, arrivalSec, deficitSamples, devices: [{ id, latencySamples, compensation }],
  //   destination: 'group/drums' | 'master' | null, alignable }
}
engine.alignLatency() // returns the report afterwards; alignable paths show deficitSamples 0
```

The whole mix is late by `maxArrivalSamples` relative to a dry input;
recorded input is compensated against that offset when it becomes a clip.

### What is sent

A track that is held back among its inserts sends as late as it is itself, so
what it sends comes back from a return later still, by what the return takes.
With a saturator among the return's inserts (39 samples at 48 kHz) a click was
heard on sample 39 and once more on sample 78. The other way round, a track in
a group with a tape on it was heard 416 samples after what came back from a
return that takes no time.

`engine.alignLatency({ sends: true })` holds each way out of a strip back by
itself instead. Every way a sound takes through the engine, by its strip and by
each of its sends, then brings it to the output on one sample (what is not held
back is listed below):

- **What a strip plays into its destination** waits in an `AlignmentDelay`
  behind its gate. The sends are taken off ahead of it. The fader, the pan, the
  mute and a ride are ahead of it too, so a move of theirs is heard as much
  later as the strip waits. With the delay among the inserts it is heard at
  once.
- **What it sends** waits in the send, behind the send's level.
- **Where sounds are summed** (the input of a group, a return, a bus or the
  master) all that comes in is as late as the latest of it.

All of it goes by what each device reports, as every alignment here does. A tape
reports 415 samples and its sound comes out nearly 416 late, so what went
through a tape is about a sample behind the rest.

A way with nothing to wait for is given no delay. Groups, returns and
instruments are held back as tracks are, and the device a return or an
instrument plays through counts as an insert does. No stage is needed among the
inserts: one that an `alignLatency()` without `sends` left there is brought to
0, and the other way round. A return that nothing is sent to moves nobody,
however long its device takes.

Call it again after a send, an insert or a track has come or gone, or a strip
plays somewhere else: it resizes the delays that are there, to 0 where nothing
is left to wait for, and with nothing changed it writes nothing. A delay begins
empty. So a strip that is given one while it plays, as a group is when a track
that waited moves into it, is silent once for as long as it waits. What is
removed takes its delay with it. A send to a return that is gone stays with
whoever made it, and so does the delay in it, until that send is removed.

**It is off unless asked for.** `engine.alignLatency()` makes the nodes and the
delays it always made and gives the report it always gave, and so do
`renderOffline` and `renderScore`. A render asks with
`alignLatency: { sends: true }`
([render](./render.md#what-comes-back-from-a-return-in-time)).

```ts
const report = engine.alignLatency({ sends: true })
for (const path of report.paths) {
  // and two fields more: { sounds, sends: [{ target, compensationSamples, arrivalSamples }] }
  // with target: 'return/hall' | 'bus/fx' | null
}
```

`latencyReport()` follows the sends as well from then on, until
`alignLatency()` is called without `sends`. Every path that sounds has one
`arrivalSamples` and a `deficitSamples` of 0, but for those below.
`latencySamples` and `arrivalSamples` begin with how late the latest sound comes
into the path, `compensationSamples` is what waits behind its gate, and each
entry of `sends` says what waits in that send. `sounds` is false for a return
that nothing is sent to.

What is not held back:

- **Live inputs**, unless `{ liveInputs: true }` asks for it. What a live input
  goes through is left alone with it, so whatever else goes in there waits
  ahead of it.
- **What goes on round a ring.** Returns that send to each other make one, and
  so do a group and a return that plays into the group that sends to it. A delay
  inside would come again each time round, so a ring waits as one, ahead of
  where a sound comes into it. What goes on round it is later by what the ring
  takes, as it was, and nothing is measured by it. Only where a sound has two
  ways from one member of a ring to another does the shorter of them wait for
  the longer.
- **What the app connects by itself** to a bus, a group or a return, and
  element tracks. A plain bus has no delay of its own: the strips that feed it
  wait ahead of it, and one that no strip feeds says in `deficitSamples` how far
  ahead it is. A return that only the app's own nodes feed counts as one that
  nothing is sent to.
- **What is read from a strip** (`strip.output` and `strip.tap`: a meter, a
  ducker's key). It leaves ahead of the delay, as the sends do, so a key can
  come earlier than the sound it ducks. Only what a `tap` hears of a room the
  track shares has waited. Without `sends` the delay is among the inserts, and
  what is read from the strip has waited with it.
- **More than `PDC_MAX_DELAY_SECONDS`** in one delay. The report says what is
  missing.

What ran, and where: `src/core/devices/__tests__/pdc-sends.test.ts`,
`src/core/__tests__/Engine.latency.test.ts` and
`src/core/tracks/__tests__/ChannelStrip.test.ts` in Node, on descriptions of
paths and on the recording stand-ins for Web Audio, and
`src/headless/__tests__/render-sends.test.ts`, which renders
([what it holds](./render.md#what-comes-back-from-a-return-in-time)), on
2026-12-14. Run by hand that day and not kept, on mixers put together by chance:

- 2,499 rendered with a click in each track: 26,016 clicks by 62,598 ways, every
  one of them on the sample the report gives.
- 4,963 followed node by node as they were wired, 583 of them with a ring that
  takes no time: every way came to the output when the report has it, and no
  delay was in a ring.
- 498 changed while they played and lined up again: every click on its sample up
  to the change, and after it.
- 600 told 120 things each: every delay was in the one way it is for after each
  of them, and a disposed engine left no more connected than the code before.
- 800 that never ask for `sends`: the nodes, connections, writes and reports of
  the code before, in the same order, and 220 others rendered to its samples.

A strip that waits 415 samples was also measured by hand: a mute, a fader, a pan
and a ride were heard 415 samples later than with the delay among its inserts.
Not tried: any browser. Nothing here was listened to.

## Real-time rules every device follows

- Nothing allocates inside `process()`; WASM memory is fixed and heap views are
  taken once.
- Denormals are flushed in software (`flush_denormal`) in every feedback path
  — WASM has no flush-to-zero.
- Parameter changes are click-free: ramps or curves inside the device, never a
  hard switch.
- The engine never touches `window`, `document` or `AudioContext` at import
  time; asset URLs resolve inside factories.
