# live-mix

[![Every Frontier: Compound Library](https://frontier.every.to/badge/v2/compound-library.svg)](https://frontier.every.to/libraries?utm_source=frontier&utm_medium=readme&utm_content=live-mix_badge)
[![Agents welcome](https://frontier.every.to/badge/v2/welcome.svg)](compound.yaml)

A mixing engine for the browser, as one TypeScript library on
raw Web Audio and AudioWorklet. Tracks, channel strips, groups, sends and
returns feed one master with a limiter and LUFS meters; a transport with a
single audio-clock anchor schedules clips in **seconds** (bars and beats are a
view); C++, Faust, native Web Audio and WAM 2.0 devices sit behind one
contract; automation lanes and modulators move any parameter; a versioned
**score document** is the source of truth, so undo, history, a session grid
and an offline render that equals live playback all fall out of one
mechanism; and every capability is a tool an **AI agent** can call, behind
safety rails it cannot override. It exists because adaptive music apps, live
performance tools, games, voice and podcast apps, meditation apps and
DAW-like tools all end up building half a mixer — this is the whole one,
with zero runtime dependencies, import-safe under SSR and testable headless in
Node.

> **Status:** `0.x`, pre-release, public repository. Install a pinned commit
> with `github:kieranklaassen/live-mix#<sha>` today; the npm registry
> release (GitHub Packages, `@kieranklaassen` scope) is pending. The API
> changes in minor versions. Details in [docs/status.md](./docs/status.md).

![Ten stock effects drawn as pedals, each with its own colour, knobs and display: Shimmer, Tape Echo, Underwater, Seasons, Constellation, Prism, Rotary, Fog, Howl and Octaves](./docs/images/stomp-boxes.jpg)

Ten of the stock effects as the React kit draws them. Each is a real device
with sound running through it, and its display shows what it is doing to that
sound.

## If you only want music

You need no browser and no code for that. `live-mix` is a program that makes
instrumental music, loops and sound effects, out of the instruments that come
with it and out of your own recordings. What is to be made goes in as a JSON
document and comes out as a WAV file. With [Node](https://nodejs.org) 22 or
later, in a folder of its own:

```sh
mkdir live-mix-program && cd live-mix-program
npm init -y && npm pkg set type=module
npm install --allow-git=root github:kieranklaassen/live-mix
export PATH="$PWD/node_modules/.bin:$PATH"
```

The third line builds the package on the spot, which takes a minute or two and
2 GB of memory. npm 12 takes a package from a repository only when it is told
to, as `--allow-git=root` does. It may warn at the end that a script of the package
was blocked: that script has run by then. The same line again, later on, brings the
newest. Then this makes four bars of piano and bass:

<!-- example: examples/readme/four-chords.json -->

```sh
live-mix make-music '{"piece": {
  "title": "Four chords",
  "tempo": 72,
  "parts": { "keys": "felt-piano", "bass": "string-bass" },
  "sections": {
    "A": { "chords": "Dm9 | G13 | Cmaj9 | A7b9", "play": { "keys": "chords", "bass": "bass" } }
  }
}}'
```

The answer names a WAV file of 14 s, a MIDI file of its notes and a picture. It says
what was measured, and which notes do not go together where there are any. The program
does not hear what it makes: listening is up to you.

`live-mix read-notes of=four-chords` tells those notes by bars and beats, and does the
same for a recording of your own. `live-mix make-sound from=owl` makes a sound effect.
`live-mix rehearse-game-audio` plays all the sound of a game before there is a game,
and `live-mix bake-game-audio` makes the files that the game ships. With `live-mix mcp`
a program that has a language model in it gets the same tools, so that you can ask for
music in your own words.

| For                                                                                                               | Read                                                            |
| ----------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------- |
| The program step by step, the same from code, and every tool                                                      | [Music and sound effects without a browser](./docs/headless.md) |
| Everything that can be written in a piece of music                                                                | [Pieces](./docs/pieces.md)                                      |
| Everything that can be written in a sound effect, and the 236 that ship                                           | [Sound recipes](./docs/sound-recipes.md)                        |
| Your own loops and samples, and the kits and instruments made of them                                             | [A person's own sounds](./docs/sound-library.md)                |
| The effects, the music and the rooms of a game                                                                    | [The sound of a game](./docs/game-audio.md)                     |
| What is measured of a finished piece, beside what, whether its notes go together, and what a person's answer does | [The report, and how far it can be believed](./docs/report.md)  |
| Every option of the program, and how a client starts it as a server                                               | [The command line and the MCP server](./docs/mcp.md)            |

### Let an agent make it

The pages in [skills/](./skills) tell an agent how music is made with this program: how
a piece gets its idea and its tune comes back, how recordings become one record, how it is
written, mixed and checked. Others are on a piece that tells a story, on sound effects, on
your own recordings and on the sound of a whole game. With the program installed as above,
a client of the Model Context Protocol starts it as a server. For Claude Code, in the same
folder:

```sh
claude mcp add --scope user live-mix -- "$PWD/node_modules/.bin/live-mix" mcp
```

Claude Code 2.1.352 takes this line, and both official client libraries of the protocol use
the server. Nobody has tried yet whether Claude Code then starts it, nor any other client,
nor the lines below for the plug-in
([what was checked](./docs/mcp.md#what-was-checked-and-what-was-not)).

The skills are folders that you copy to where your agent looks for them. This line puts all
six there for Claude Code, and run again it brings them up to date. It was run on Linux:

```sh
npx skills add kieranklaassen/live-mix --global --agent claude-code --skill '*' --yes
```

`gh skill install kieranklaassen/live-mix` is the same with GitHub's own tool, and was not
tried. An agent that has the tools and no skills reads the same pages with `music_guide`.

Once the package is on the public npm registry, Claude Code takes the program and the
skills together, as a plug-in that starts `npx -y @kieranklaassen/live-mix mcp`:

```sh
claude plugin marketplace add kieranklaassen/live-mix
claude plugin install live-mix@live-mix
```

If you are a member of Splice, your agent can look through it and download from it with
Splice's own server, signed in as you:
`claude mcp add --transport http splice https://mcp.splice.com/mcp`.

## Agents welcome

**Bring your agent. Any agent.** This repo says what it is looking for before you spend a token.

| We are looking for                      | Show us                                                                          | Our promise                                  |
| --------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------- |
| Bug fixes                               | `pnpm check` passes, and a test that fails before the change and passes after it | A human looks within 7 days (3 for the team) |
| Better docs                             | `pnpm lint && pnpm test` passes                                                  | A human looks within 7 days (3 for the team) |
| Faster DSP, rendering, tests, or builds | `pnpm check` passes, and the number before and after, measured the same way      | A human looks within 7 days (3 for the team) |
| Fresh dependencies, from the team       | `pnpm check` passes                                                              | A human looks within 3 days                  |

Not on the list? Then it's a no, and you know before you start. [Read the terms](compound.yaml)

## Features

**Mixer**

- Audio, element (streamed), instrument, live-input, return and stretch
  tracks; groups (summing strips); plain buses; one master with a fixed,
  unbypassable true-peak limiter and BS.1770-4 LUFS meters.
- Lazy channel strips: input gain → inserts → pan → fader → mute/solo →
  post-fader sends; solo-in-place; every change a ramp, never a step.
- One output terminus (`OutputRouter`): direct, or an `<audio>` element so
  the whole mix keeps playing through a locked iPhone screen with lock-screen
  metadata.
- A decoded-sample store with an LRU byte budget and scheduler-aware holds;
  streaming beds through media elements for hour-long sessions.

**Transport and clips**

- One transport anchor on the audio clock; numbered loop passes; pause at the
  end or run on; `stop({ fadeSec })`.
- Clips are plain records in seconds (`startSec`, `offsetSec`, `durationSec`,
  fades, `gainDb`); a lookahead scheduler on a timer hands each start to the
  graph exactly once, catches up after a throttled tab instead of skipping or
  replaying, and joins a clip mid-way after a seek.
- `replaceFrom(sec, clips)`: swap everything from a point on without
  truncating what is sounding.

**Devices**

- One contract (`params`, `setParam`, `getParam`, `bypass`, `latencySec`,
  `input`, `output`) for five kinds: native Web Audio node devices (filter,
  EQ, compressor, delay, utility, convolver reverb), **WASM** devices from C++
  or **Faust** behind a flat C ABI in an AudioWorklet, hand-written worklets
  (the sidechain ducker), racks, and **WAM 2.0** plugins.
- Nine stock WASM devices with byte-reproducible builds and native C++ parity
  tests: a plate reverb, FDN reverb, StereoWidener, a hall reverb, a FET-style
  limiter, a true-peak limiter, SpectralDrifter, Ether reverb and the Felt
  piano (an instrument; experimental).
- A registry with descriptors, presets and versioning; racks with eight
  macros and automatic delay compensation across parallel chains;
  `engine.alignLatency()` across the mix.
- More than a hundred and fifty further effects and instruments, each
  generated from one manifest (`cpp/devices/<id>/device.json`): the list is
  [docs/devices-generated.md](./docs/devices-generated.md).

![Eight effects as flat plates: Plate Reverb, Analog Delay, Tremolo, Chorus, Phaser, Saturator, Flanger and Auto Filter](./docs/images/plates.jpg)

The same kind of plate lying flat, the kit's default look: a colour, a finish,
a few knobs on the face and a display drawn from the settings and the sound.

**Automation and modulation**

- `ParamLane` breakpoints in seconds (step, linear, exponential, smooth),
  written whole-segment ahead of the playhead; transport-anchored or
  clock-anchored writers.
- Modulators: LFO (free-running, never reset from audio), envelope follower,
  seeded random, macros, external phase; a `ModMatrix` with depth and
  polarity; `renderModulator` so a UI draws exactly what the DSP does.
- Arbitration: a hand, a controller or an agent takes a parameter with
  cancel-and-hold and automation stays out of the way until released.

**Score, undo, versions**

- `ScoreDocument`: arrangement, device graphs, strips, sends, lanes,
  modulators, routes, scenes and slots as one versioned JSON document
  (`format: 3`, with migrations).
- More than sixty operation types with computed inverses; an attributed
  operation log; undo one step per gesture; version history with checkpoints,
  diffs and storage adapters.
- `loadScore` makes the live engine follow the document; `renderScore`
  renders the same document offline.

**Agent API with rails**

- `AgentController`: every score operation and a set of intents
  (`set_music_volume`, `steer_music`, `duck`, `match_key`, `extend_section`,
  `fade_out`, …) as tools with JSON Schemas; `toOpenAiTools()` /
  `toAnthropicTools()`.
- Rails applied, not advisory: fader ranges, LUFS and true-peak ceilings,
  gain slew, voice protection while speaking, no-silence guards, consent
  scopes, per-tool rate limits, dry runs. The listener's protection outranks
  the agent's intent.
- A ≤ 2 KB `snapshot()` and `diffSince(cursor)` instead of polling; an audit
  log; every call undoable.
- `SessionScript`: a schema a planning model fills, compiled to a score and
  rendered to WAV or played live.

**Session grid** — scenes × slots over the same clips as the arrangement;
quantised launches on the tempo map; trigger, gate and toggle modes; legato;
follow actions; every launch an undoable operation.

**Warping** — a `TempoMap` as a view over seconds; `StretchSource` and
`StretchTrack` over `signalsmith-stretch` (optional peer) with warp markers
and pitch in semitones; Camelot key matching.

**Offline render and export** — `renderOffline`, `renderStems`,
`renderScore`; identical to live playback down to every source start and
`AudioParam` event, but that a strip set before a render starts at its value
where live playback eases to it; WAV encoding at 16/24/32 bit; recorders as taps.

**Control surfaces** — `ControlSurface` with MIDI (Web MIDI, 14-bit, relative
encoders) and OSC (over WebSocket) learn, soft takeover, curves, persistence;
mapped controls never reach an instrument.

**React** — headless hooks over `useSyncExternalStore` (`useTransport`,
`useTrack`, `useMeter`, `useDevice`, `useSession`, …) and a styled kit
(`Knob`, `Fader`, `Meter`, `TransportBar`, `MixerView`, `DevicePanel`,
`DeviceChainView`, `TimelineView`, `GridView`) themed through `--lm-*` CSS
variables; renders on the server.

**Motion** — how a layer of a picture arrives, leaves and moves between:
presets, keyframes, easing and closed-form springs, every value a plain
function of time, so a preview, a still and an export agree; no DOM, no Web
Audio, none of the engine loaded with it.

**Stem separation**: a finished track as its stems and a remainder that add
up to it, and the parts as tracks on a score that bounce back to the track
until something is moved. The stems are vocals, drums, bass and other, or the
ones a separator names: several separators stand as one, a part is split
further by a second, and a model can go over a track more than once. A model
runs through an ONNX runtime the host hands in, and none of it is loaded with
the engine.

**Measuring**: what a stretch of sound measures, on plain arrays and a
chunk at a time: loudness, peaks, crest factor, the level in seven bands,
width and correlation, each a number or null; no Web Audio, so a worker
reads a file by slices and measures it.

**Testing harness** — a recording `MockAudioContext` that captures every
`AudioParam` event, connect, start and stop; a mock offline context; tests
run in Node with no DOM shim.

## Quick start

### Install

```sh
# Today: a pinned commit from the public repository. No token; the prepare
# script builds dist/ with Node alone (the .wasm artefacts are committed).
npm install --allow-git=root github:kieranklaassen/live-mix#<sha>
```

```json
"@kieranklaassen/live-mix": "github:kieranklaassen/live-mix#<sha>"
```

npm 12 refuses a dependency that comes from a repository until it is told
otherwise: with `--allow-git=root` on the command, or, for `npm ci` as well, with
the line `allow-git=root` in the project's `.npmrc`. The same command with another
`<sha>` moves the pin. Without one npm 12 refuses it where a commit is pinned already.

Once published, the same package comes from GitHub Packages
(`@kieranklaassen:registry=https://npm.pkg.github.com` in `.npmrc`, then
`npm install @kieranklaassen/live-mix`). Node ≥ 22 for the build. `react`,
`@webaudiomodules/sdk` + `api` and `signalsmith-stretch` are optional peers,
used only by `./react`, `./wam` and warping.

### Vite

```ts
// vite.config.ts
import { defineConfig } from 'vite'

export default defineConfig({
  // Pure ESM with zero dependencies: pre-bundling it would break the
  // `new URL(..., import.meta.url)` resolution of the worklets and .wasm in dev.
  optimizeDeps: { exclude: ['@kieranklaassen/live-mix'] },
})
```

The worklet processors and `.wasm` devices ship in the package and resolve
lazily inside the factories, so Vite serves them in dev and hashes them in
production. No COOP/COEP headers or `crossOriginIsolated` are needed. Bundlers
that cannot follow `import.meta.url` pass explicit `{ processorUrl, wasm }`
overrides to every factory — see
[getting started §3](./docs/getting-started.md#3-worklet-and-wasm-asset-resolution).

### Hello mix

An audio track with a clip, a send into a reverb return, and a live input that
ducks the music while it sounds:

<!-- example: examples/readme/hello-mix.ts -->

```ts
import { createEngine } from '@kieranklaassen/live-mix'
import { createPlateReverb } from '@kieranklaassen/live-mix/dsp'

// Browsers start audio after a user gesture: run this from a click handler.
const engine = createEngine({ context: new AudioContext(), master: { meter: true } })

// A bus for everything that should duck under the voice, and a track on it.
// Clips are plain records in seconds; the scheduler hands them to the graph
// ahead of time and never plays one twice.
const music = engine.addBus('music')
const track = engine.addAudioTrack('track', { destination: music, lookaheadSec: 5 })
await engine.samples.load('intro', '/music/intro.mp3')
track.clips.add({
  id: 'intro-1',
  sourceId: 'intro',
  startSec: 0,
  offsetSec: 0,
  durationSec: 180,
  fadeInSec: 2,
  fadeOutSec: 2,
  fadeCurve: 'equalPower',
  gainDb: -3,
})

// A send into a reverb return. The plate is C++ compiled to WASM, running in an AudioWorklet.
const hall = engine.addReturnTrack('hall', { device: await createPlateReverb(engine.context) })
track.strip.sends.add(hall, { level: 0.3 })

// A live input — microphone, WebRTC voice, guitar — that ducks the music bus while it sounds.
const ducker = engine.addDucker(music)
const voice = engine.addLiveInputTrack('voice')
voice.onAttach((source) => ducker.key(source))
voice.attach(await navigator.mediaDevices.getUserMedia({ audio: true }))

engine.transport.start()
```

[Getting started](./docs/getting-started.md) continues from here: the iOS
output mode, memory budgets, and testing the same graph headless.

## Examples

Every snippet below is a file under [`examples/readme/`](./examples/readme),
type-checked against the source on every CI run and compared verbatim with
this README, so it cannot drift from the real API.

### An adaptive loop that crossfades two layers and ducks under a microphone

<!-- example: examples/readme/adaptive-loop.ts -->

```ts
import { createEngine, type Clip } from '@kieranklaassen/live-mix'
import { loadDuckerProcessor } from '@kieranklaassen/live-mix/dsp'

// A 32-second loop with two layers: the transport re-pins on every pass, and
// a clip that starts at 0 restarts with it.
const engine = createEngine({ context: new AudioContext(), loop: { enabled: true, lengthSec: 32 } })
const music = engine.addBus('music')
const calm = engine.addAudioTrack('calm', { destination: music })
const tense = engine.addAudioTrack('tense', { destination: music })

await engine.samples.load('calm', '/loops/calm.mp3')
await engine.samples.load('tense', '/loops/tense.mp3')
const layer = (sourceId: string): Clip => ({
  id: sourceId,
  sourceId,
  startSec: 0,
  offsetSec: 0,
  durationSec: 32,
  fadeInSec: 0.02,
  fadeOutSec: 0.02,
  fadeCurve: 'equalPower',
  gainDb: 0,
})
calm.clips.add(layer('calm'))
tense.clips.add(layer('tense'))
tense.strip.setLevel(0)

// Crossfade the layers from game state, a sensor, a model. Every level change is a ramp.
export function setTension(amount: number): void {
  const angle = (Math.min(1, Math.max(0, amount)) * Math.PI) / 2
  calm.strip.setLevel(Math.cos(angle), { timeConstant: 1.5 })
  tense.strip.setLevel(Math.sin(angle), { timeConstant: 1.5 })
}

// Duck the whole music bus under a microphone, on the audio thread.
await loadDuckerProcessor(engine.context)
const ducker = engine.addDucker(music, { mode: 'worklet', holdMs: 150 })
const mic = engine.addLiveInputTrack('mic')
mic.strip.setMute(true) // the microphone keys the ducker; it is not played back
mic.onAttach((source) => ducker.key(source))
mic.attach(await navigator.mediaDevices.getUserMedia({ audio: true }))

engine.transport.start()
```

### A Faust device on an insert, modulated by an LFO

<!-- example: examples/readme/faust-device-lfo.ts -->

```ts
import { Lfo, createEngine, deviceParamTarget } from '@kieranklaassen/live-mix'
import { createHallReverb } from '@kieranklaassen/live-mix/dsp'

const engine = createEngine({ context: new AudioContext() })
const keys = engine.addAudioTrack('keys')

// Faust's hall-reverb, compiled to WASM and hosted in an AudioWorklet. Every
// device kind shares one contract: typed params, setParam, bypass, latency.
const hall = await createHallReverb(engine.context, { params: { mix: 0.25, midDecay: 3 } })
keys.strip.addInsert(hall)
hall.setParam('damping', 4000) // clamped to the ParamSpec range, smoothed inside the DSP

// A free-running LFO on the audio clock swings the mix by ±20 % of its range
// around the current value. The UI can draw the same curve with renderModulator.
const drift = new Lfo({ rateHz: 0.08, shape: 'sine' })
engine.modulation.map(drift, deviceParamTarget(hall, 'mix'), { depth: 0.2, polarity: 'bipolar' })
```

### A score: load it, edit it, undo, bounce

<!-- example: examples/readme/score-undo.ts -->

```ts
import {
  ScoreDocument,
  createEngine,
  loadScore,
  renderScore,
  wavBlob,
} from '@kieranklaassen/live-mix'

const engine = createEngine({ context: new AudioContext() })

// A score is JSON: tracks, clips, sends, devices, lanes, scenes — everything
// except live input. The live graph follows the document from here on.
const json = await (await fetch('/scores/night-drive.json')).text()
const doc = ScoreDocument.parse(json, { devices: engine.devices })
loadScore(engine, doc)
engine.transport.start()

// Every edit is an operation: validated, logged with its author, undoable.
doc.apply(
  { type: 'strip.set', owner: 'pads', param: 'level', value: 0.6 },
  { author: { id: 'ui', kind: 'human' }, label: 'pads fader' },
)
doc.apply({
  type: 'clip.add',
  track: 'drums',
  clip: {
    id: 'fill-1',
    sourceId: 'fill',
    startSec: 30,
    offsetSec: 0,
    durationSec: 2,
    fadeInSec: 0.01,
    fadeOutSec: 0.05,
    fadeCurve: 'linear',
    gainDb: 0,
  },
})
doc.undo() // one step per gesture; the graph follows
doc.redo()

// The same document renders offline, identical to live playback, in a browser or in Node.
const bounce = await renderScore(doc.score, { durationSec: 120 })
Object.assign(document.createElement('a'), {
  href: URL.createObjectURL(wavBlob(bounce.audio, { bitDepth: 24 })),
  download: 'night-drive.wav',
}).click()
```

### An AI narrator steering the mix through the agent API

<!-- example: examples/readme/agent-narrator.ts -->

```ts
import { AgentController, ScoreDocument, createEngine, loadScore } from '@kieranklaassen/live-mix'

const engine = createEngine({ context: new AudioContext() })
const json = await (await fetch('/scores/night-drive.json')).text()
const doc = ScoreDocument.parse(json, { devices: engine.devices })
loadScore(engine, doc)
await engine.master.installLufsMeter() // arms the loudness rails

// Tracks the intensity ladder may pick from (1 grounding … 3 active, keys on
// the Camelot wheel); ids double as score source ids.
const library = [
  { id: 'dusk', title: 'Dusk', intensity: 1, camelot: '8A', durationSec: 214, url: 'dusk.mp3' },
  { id: 'ember', title: 'Ember', intensity: 2, camelot: '9A', durationSec: 198, url: 'ember.mp3' },
  { id: 'surge', title: 'Surge', intensity: 3, camelot: '8B', durationSec: 240, url: 'surge.mp3' },
]

const agent = new AgentController({
  engine,
  document: doc,
  // Score ids the intents act on and the rails protect: the music track the
  // narrator steers, the live-input track that carries its voice.
  roles: { music: 'music', voice: 'narrator' },
  library,
  author: { kind: 'agent', id: 'narrator' }, // every call is logged and undoable under this author
  // Rails the model cannot override. Defaults already keep faders in 0..1,
  // refuse muting the music or the voice while it speaks, and slew gain.
  rails: { maxShortTermLufs: -16, maxFadeSec: 20 },
})

// One JSON Schema per tool, listed only when a backend for it is present.
const tools = agent.toOpenAiTools() // or agent.toAnthropicTools()
console.log(tools.map((tool) => tool.name))

// Route the model's calls through the controller; the result is JSON for the model.
const steer = agent.call('steer_music', { direction: 'calmer' })
if (steer.ok) console.log(steer.result.nowPlaying, steer.operations.length, 'operations')

// Requested 3.0, applied 1.0: the clamp is reported to the model and logged.
const loud = agent.call('set_music_volume', { level: 3 })
console.log(loud.rails) // [{ rail: 'range', action: 'clamped', requested: 3, applied: 1, … }]
agent.undo(loud.callId)

// Instead of polling, the model reads a ≤ 2 KB snapshot, or only what changed since it last looked.
const snapshot = agent.snapshot()
console.log(snapshot.transport, agent.diffSince(snapshot.cursor))
```

### React

<!-- example: examples/readme/react-mixer.tsx -->

```tsx
import '@kieranklaassen/live-mix/react/styles.css'
import { type Engine } from '@kieranklaassen/live-mix'
import { LiveMixProvider, MixerView, TransportBar } from '@kieranklaassen/live-mix/react'

// The hooks subscribe to the engine's change events; the kit is themed
// through --lm-* CSS variables. Pass `engine={null}` until the start gesture.
export function Studio({ engine }: { engine: Engine | null }) {
  return (
    <LiveMixProvider engine={engine}>
      <TransportBar />
      <MixerView returns={engine?.returnTracks} inputs={engine?.liveInputs} />
    </LiveMixProvider>
  )
}
```

Hooks and the kit are documented in [docs/react.md](./docs/react.md); the
[playground](#playground) is the kit mounted on a demo score.

![Two instruments, a handpan and mallets, each followed by a grain delay and a spring reverb as pedals](./docs/images/instrument-chain.jpg)

`DevicePlate` draws a device from a skin, so a chain reads as an instrument
and the pedals after it ([device plates](./docs/react.md#device-plates)).

### Motion

<!-- example: examples/readme/motion.ts -->

```ts
import { type LayerMotion, motionAt, resolveLayerMotion } from '@kieranklaassen/live-mix/motion'

// A title on screen for four seconds: it pops in, drifts to the right on a
// spring and fades out. Motion is plain data, stored with the layer.
const motion: LayerMotion = {
  in: { preset: 'pop' },
  out: { preset: 'fade' },
  keyframes: {
    x: [
      { time: 0, value: 0.1 },
      { time: 0.6, value: 0.3, easing: { spring: { bounce: 0.2 } } },
    ],
  },
}

// Resolve once per change, read once per frame. A value depends on the time
// alone, so a preview, a still and an export draw the same picture.
const rest = { x: 0.1, y: 0.4, rotation: 0, opacity: 1 }
const resolved = resolveLayerMotion(motion, { length: 4, rest })

// Lengths are fractions of the output, so this plays the same at any size.
export function titleStyle(seconds: number, width: number, height: number) {
  const { x, y, scale, rotation, opacity, blur, offsetX, offsetY } = motionAt(resolved, seconds)
  const left = x * width + offsetX * height
  const top = (y + offsetY) * height
  return {
    opacity,
    filter: `blur(${blur * height}px)`,
    transform: `translate(${left}px, ${top}px) rotate(${rotation}deg) scale(${scale})`,
  }
}
```

Presets, easing, springs, keyframes, the profile and the steady clock are in
[docs/motion.md](./docs/motion.md).

### Visuals

<!-- example: examples/readme/visuals.ts -->

```ts
import { createEngine } from '@kieranklaassen/live-mix'
import {
  type FollowedStroke,
  VisualDesk,
  addVisual,
  createEar,
  emptyVisualSet,
  showVisuals,
} from '@kieranklaassen/live-mix/visuals'

// A piece's visuals are plain data, stored with the piece: here a globe of
// dots for the whole of it, and trails over what it draws.
let set = addVisual(emptyVisualSet(), 'dot-globe').set
set = addVisual(set, 'trails').set

// The sounds of the piece as the picture follows them: when each sounds and
// how loud, of which kind, in which colour, and where it sits in the room.
const strokes: FollowedStroke[] = [
  {
    id: 'pad-1',
    slot: 'pad',
    startSec: 0,
    durationSec: 60,
    fadeInSec: 2,
    fadeOutSec: 4,
    depth: 0.5,
    thickness: 0.2,
    gain: 0.8,
    colour: [0.9, 0.6, 0.3],
  },
]

export function showPiece(canvas: HTMLCanvasElement) {
  const engine = createEngine({ context: new AudioContext() })
  // A tap of its own on the master: the level and sixteen bands of the mix.
  const ear = createEar(engine.context, engine.master)

  // Once a frame the desk reads the piece and the music as they are now, and
  // answers with a frame: plain data any number of canvases can paint.
  const desk = new VisualDesk(() => ({
    set,
    strokes,
    playheadSec: engine.transport.position().positionSec,
    pieceSec: 60,
    beatSec: 0.5,
    playing: engine.transport.state === 'playing',
    heard: ear.read(),
    energy: 0.6,
    space: 0.5,
    tone: 0.5,
    input: 0,
  }))

  // Painted for as long as it is shown; null where there is no WebGL 2.
  return showVisuals(canvas, (now) => desk.frame(now))
}
```

Two hundred and forty-one shader styles, four bends, sixteen palettes and film grain; a knob of a
visual can follow the mix, a band of it, one kind of sound, the keys, the live
input, a performer's dial or the place in the piece. The styles, the saved
shape and what a shader is handed are in [docs/visuals.md](./docs/visuals.md).

## Architecture

```mermaid
flowchart TB
  subgraph app["Your application"]
    UI["UI<br/>the React kit or your own components"]
    LLM["AI agents<br/>tool calls · snapshots"]
    HW["Control surfaces<br/>MIDI · OSC"]
  end
  subgraph lib["@kieranklaassen/live-mix"]
    direction TB
    REACT["<b>./react</b><br/>hooks · styled kit (--lm-* tokens)"]
    AGENT["<b>agent</b><br/>AgentController · tools · intents · rails · snapshot"]
    SCORE["<b>score</b><br/>ScoreDocument · operations · log · undo · versions · Session grid"]
    CORE["<b>core</b> (.)<br/>Engine · Transport · Scheduler · tracks · strips · groups · returns · master (limiter, LUFS) · OutputRouter · SampleStore · automation · ModMatrix · ControlSurface · render · TempoMap · Camelot"]
    DSP["<b>./dsp</b><br/>WasmDevice host · C ABI · C++ and Faust devices · worklet ducker"]
    WAM["<b>./wam</b><br/>WebAudioModules 2.0 host"]
    MOTION["<b>./motion</b><br/>presets · keyframes · easing · springs, from time alone"]
    VISUALS["<b>./visuals</b><br/>styles · bends · palettes · the desk · one WebGL 2 context"]
    TEST["<b>./testing</b><br/>recording MockAudioContext · offline mock"]
  end
  subgraph dsp["DSP sources"]
    CPP["cpp/ — C++ devices (JUCE-free, SHA-pinned)"]
    FAUST["cpp/faust/*.dsp"]
  end
  UI --> REACT
  UI --> CORE
  UI --> MOTION
  UI --> VISUALS
  LLM -->|"tool calls"| AGENT
  HW --> CORE
  AGENT --> SCORE
  SCORE -->|"loadScore · renderScore"| CORE
  REACT --> CORE
  DSP --> CORE
  WAM --> CORE
  TEST -.-> CORE
  CPP -->|"emcc → .wasm (committed)"| DSP
  FAUST -->|"faust → C++"| CPP
  CORE --> WA["Web Audio · AudioWorklet<br/>AudioContext | OfflineAudioContext"]
```

The engine core knows nothing about React, the agent or the score module;
each layer is additive, and a `createEngine`-only consumer pays for none of
them. `./motion` stands apart: it imports nothing from the rest and nothing
imports it, and so does `./pro-ui`. `./visuals` stands beside the engine the same way: it takes only
the JSON types, listens to any node, and nothing imports it. Every audible path ends at the `OutputRouter`; every parameter move is
a ramp; every scheduled start is idempotent by key. The same C++ compiles to
the browser's C ABI and builds natively (JUCE) unchanged, and the offline
renderer issues exactly the source starts and `AudioParam` events the live
engine does, but for a strip set before the render, which starts at its value.

## Entry map

| Import                                      | Contents                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `@kieranklaassen/live-mix`                  | `createEngine`, tracks and strips, groups, buses, returns, `Transport`, `Scheduler`, `Clip`, `SampleStore`, `ElementTrack`, `OutputRouter`, master limiter and LUFS meters, node devices and the registry, racks and delay compensation, automation and modulators, `ControlSurface` (MIDI/OSC), `TempoMap`, Camelot, `StretchSource`, render/stems/WAV/recorder, the score (`ScoreDocument`, `loadScore`, `renderScore`), `Session` (grid), `AgentController`                                                                                                                                                                                                                                                                                                                                                                                                          |
| `@kieranklaassen/live-mix/dsp`              | `WasmDevice` host, the C ABI typings, asset resolution, factories and param tables for the stock WASM devices (plate reverb, FDN reverb, StereoWidener, hall reverb, FET limiter, true-peak limiter, SpectralDrifter, Ether, Felt and the [generated ones](./docs/devices-generated.md)), the worklet ducker, `registerStockWasmDevices`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `@kieranklaassen/live-mix/react`            | Headless hooks (`LiveMixProvider`, `useTransport`, `useTrack`, `useMeter`, `useDevice`, `useSession`, `useControlSurface`, …) and the styled kit (`Knob`, `Fader`, `Meter`, `TransportBar`, `MixerView`, `DevicePanel`, `DeviceChainView`, `TimelineView`, `GridView`, …); `react` is an optional peer                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `@kieranklaassen/live-mix/react/styles.css` | The kit's default theme (JAXA-Zen, `data-lm-theme="dark"`) and component rules; optional — set the `--lm-*` tokens yourself instead                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `@kieranklaassen/live-mix/motion`           | Motion for layers of a picture, from time alone: `resolveLayerMotion` and `motionAt`, the presets (`PRESETS`, `presetPose`), keyframes (`valueAt`, `withKeyframe`), easing (`curveOf`, `bezierOf`), springs (`springValue`, `bounceCurve`), `MotionProfile`, `shutterTimes` for motion blur and `steadyClock`; no dependency and no browser type ([docs/motion.md](./docs/motion.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `@kieranklaassen/live-mix/visuals`          | Pictures that follow the music: the model of a piece's visuals (`VisualSet`, `addVisual`, `visualsToJson`, `carryVisualLinks`) with the pedals laid on the picture (`layPedal`, `movePedal`), two hundred and forty-one styles, four bends and sixteen palettes (`VISUAL_STYLES`, `VISUAL_BENDS`, `VISUAL_PALETTES`), the desk that turns a piece and what is heard into a frame (`VisualDesk`, `followedStrokes`, `createEar`) and lays a performance over it (`PerformReading`, `performMoves`), the painting of it (`showVisuals`, `createStage`), the line that carries it to a second screen (`sendVisuals`, `receiveVisuals`), and the scope that measures how far the picture is behind the sound (`SyncScope`, `hearTrace`, `lightOf`); takes nothing from the engine but the JSON types, and needs WebGL 2 only to draw ([docs/visuals.md](./docs/visuals.md)) |
| `@kieranklaassen/live-mix/pro-ui`           | Pro UI: 104 controls for professional software as web components, for React, Rails and plain HTML: knobs, a timeline, a mixer, menus, panels, undo and help. Its parts have entries of their own (`./pro-ui/numbers`, `press`, `time`, `music`, `picture`, `frame`, `core`), and `./pro-ui/react` has the types for JSX; no dependency and none of the engine ([docs/pro-ui.md](./docs/pro-ui.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| `@kieranklaassen/live-mix/testing`          | `MockAudioContext` with an `AudioParam` event recorder, `MockOfflineAudioContext`, `advance`; framework-free                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `@kieranklaassen/live-mix/wam`              | `WamDevice`: WebAudioModules 2.0 plugins as devices (`@webaudiomodules/sdk` + `api` are optional peers)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `@kieranklaassen/live-mix/separation`       | A finished track taken apart: `separateTrack` gives the stems a separator names (four when it names none) and a remainder that add up to the track, `separationTracks` lays the parts on a score as tracks that bounce back to it, `joinSeparators` makes one separator of several, `splitPart` splits a part with a second separator, `createSegmentSeparator` runs a model over a track in one pass or more, and `createHybridModel`, `createWaveformModel` and `createSpectrogramModel` run three kinds of model through the ONNX runtime and session a host hands in; the library imports no runtime and ships no model ([docs/separation.md](./docs/separation.md))                                                                                                                                                                                                |
| `@kieranklaassen/live-mix/analysis`         | What a stretch of sound measures: `Measurer` takes one or two channels a chunk at a time and `measure` a whole buffer; a `Measurement` holds integrated, momentary and short-term loudness, the loudness range, true and sample peak, crest factor, the level in seven bands for the sound, its mid and its side, width, correlation and DC offset, each a number or null; plain arrays, no Web Audio ([docs/analysis.md](./docs/analysis.md))                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `@kieranklaassen/live-mix/headless`         | The engine with no browser: `checkPiece`, `renderPiece` and `reportPiece` for a piece of music written as one document, with five ready chains for its mix (`MIX_PRESETS`), `readRecipe` and `renderSound` for a sound effect, with the 236 that ship (`RECIPES`), `sheetOf`, `sheetText` and `midiOf` for the notes of a piece as text and as a MIDI file, `bounceScore` for a score, `HEADLESS_TOOLS` and `callTool` with which a language model makes and measures these and the sound of a game, and `HeadlessContext`, the offline audio context that all of it renders on ([docs/headless.md](./docs/headless.md), [docs/pieces.md](./docs/pieces.md), [docs/sound-recipes.md](./docs/sound-recipes.md), [docs/report.md](./docs/report.md))                                                                                                                      |
| `@kieranklaassen/live-mix/library`          | A person's own sounds, on the bytes of their files: `decodeSound` and `readSoundHeader` read one, `hearSound` says what it is (its family, loop or not, tempo, key, note), `SoundLibrary` keeps them and finds them by words, `planFit` and `fitLoop` bring a loop to another tempo and key, `readInstrumentFile` reads what a sampler has written ([docs/sound-library.md](./docs/sound-library.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| `@kieranklaassen/live-mix/game`             | The sound of a game: `createGameAudio` plays a bank of sounds with variations and limits, music that follows a state, stings, ambience, rooms, dials and speech, `readBank` says what is wrong in one, `SPACES` has the places a room can be ([docs/game-audio.md](./docs/game-audio.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `@kieranklaassen/live-mix/node`             | The engine in Node. Importing it is what lets the engine read its own files from disk; `Pool` renders on every core, `nodeHost` is what the tools work with at a computer, `DiskLibrary` keeps the folders of a person's sounds, `serveStdio` serves the tools to a client of the Model Context Protocol. The program `live-mix` is made of these ([docs/mcp.md](./docs/mcp.md))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `@kieranklaassen/live-mix/native`           | `NativeDevice`: VST3 and Audio Unit plug-ins as devices, in a desktop shell that runs the plug-in host (`native/host`, built with JUCE); `NativeHostClient`, registry helpers, stand-ins for plug-ins a machine lacks ([docs/native.md](./docs/native.md)); `NativeLink`, `LinkAudioSender` and `LinkAudioReceiver`: Ableton Link tempo, beat and start/stop sync and Link Audio both ways through the same host ([docs/link.md](./docs/link.md))                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `@kieranklaassen/live-mix/native/shell`     | Node helpers for that shell: build the host, start it, stop it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `@kieranklaassen/live-mix/worklets/*`       | Raw worklet bundles (`wasm-device`, `ducker`, `meter`, `recorder`, `link-tap`, `link-audio`, `link-source`, `link-receive`, …), for consumers that prefer explicit `?url` imports                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `@kieranklaassen/live-mix/wasm/*`           | Raw `.wasm` artefacts, same reason                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |

## Browser support and iOS

The engine needs `AudioContext`, `AudioWorklet` and WebAssembly — current
Chrome, Edge, Firefox and Safari, desktop and mobile. More than sixty of its
devices are built with WASM SIMD (Safari 16.4 or later), and `./headless` needs
that for every piece, because it listens to the notes of what it renders. `./library`
needs Safari 16.4 as well, for how it reads words. The engine never needs
`SharedArrayBuffer`, so no COOP/COEP headers: `spaceKernel` uses one where the
page is cross-origin isolated and leaves rooms to the browser where it is not.
Where a browser lacks
`cancelAndHoldAtTime` (Firefox) the lane writers fall back to cancel + set.
WASM devices and worklets also run inside an `OfflineAudioContext` in
Chromium and Firefox, which is what the offline render uses.

On iPhone, Safari stops a plain `AudioContext` when the screen locks. Create
the engine with `output: { mode: 'element' }` and call
`engine.activateOutput()` on the start gesture: the master then feeds a
`MediaStreamAudioDestinationNode` behind an unmuted `<audio>` element, the
mix keeps playing through the lock screen, and `MediaSession` metadata names
it there. Streamed beds (`ElementTrack`) need `track.unlockAll()` on the same
gesture; long sessions set `samples: { budgetBytes }`; a phone call suspends
the context and `context.resume()` on the next gesture continues from the
transport's anchor. The checklist is in
[getting started §5](./docs/getting-started.md#5-ios-element-output-mode-and-activation)
and
[docs/iphone-memory-and-element-source.md](./docs/iphone-memory-and-element-source.md).

## Performance and bundle size

The scripts were measured on a build of 20 December 2026 (Node 22,
`esbuild --bundle --minify --format=esm` over `dist/`, React and the optional
peers external), and the `.wasm` files counted at this commit:

| What                                                                             | Size                                   |
| -------------------------------------------------------------------------------- | -------------------------------------- |
| A consumer that imports only `createEngine` (tree-shaken)                        | 246 KB minified / 72 KB gzipped        |
| Engine + `ConvolverReverb` + `ElementSource` (a voice over streamed music)       | 248 KB / 72 KB                         |
| Engine + one WASM reverb from `./dsp`, in a page that Vite builds                | 241 KB / 70 KB                         |
| The same by esbuild, which keeps what the lists of the other devices are made of | 974 KB / 256 KB                        |
| Engine + score + `AgentController`                                               | 378 KB / 108 KB                        |
| The whole `.` entry, nothing shaken                                              | 712 KB / 217 KB                        |
| `./dsp` entry alone, without the packs of its bank, which load when asked for    | 2,347 KB / 606 KB                      |
| `./react` entry alone                                                            | 1,714 KB / 657 KB                      |
| Worklets: `wasm-device`, `ducker`, `meter`, `recorder`                           | 17.1 / 11.8 / 24.4 / 3.2 KB            |
| The 191 committed `.wasm` files (a page loads those of its devices)              | 6.5 MB (each of them from 4 to 128 KB) |

Vite, which builds with Rolldown, leaves out what a page does not name. esbuild
looks into no call that another file defines, so with it the lists of `./dsp`
(devices, presets, sounds, chains) stay in a page that takes one device by name.

The original budget for the `.` entry was under 60 KB minified; the
`createEngine`-only figure passed it once strips, automation, the control
surface, render and the score landed, and is recorded here rather than
hidden. Re-baselining or splitting entries is an open item
([status](./docs/status.md#known-gaps)).

Tests: more than 900 files of Vitest cases in Node, a native C++ harness for
every WASM device, and 20 browser specs under Playwright, among them the
real-audio render-equals-live golden and the playground smoke. Per-device CPU
at 48 kHz / 128 frames (native and WASM) is in
[docs/devices.md](./docs/devices.md); the loudness analyser processes 60 s of
stereo audio in 0.5 % of real time and the true-peak limiter's `.wasm` in
0.16 %. iPhone figures (meter + ducker under 5 % with two devices; Felt) are
recorded by hand when a consumer ships them.

## Documentation

| Read                                                                 | For                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [Getting started](./docs/getting-started.md)                         | Install, Vite, asset resolution, a first engine, iOS activation, headless tests                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| [Concepts](./docs/README.md#concepts)                                | Time · the mixer · devices and the registry · automation · the score · agent control and rails · the session grid · control surfaces · live input · memory · rendering · beats and pulses                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| [Recipes](./docs/README.md#recipes)                                  | An adaptive music session, a live instrument with MIDI, an offline bounce, adding a C++/Faust device, adding a WAM                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| [React](./docs/react.md)                                             | Hooks, the kit, the playground                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| Music and sound effects without a browser                            | [the program, the code and the tools](./docs/headless.md) · [pieces](./docs/pieces.md) · [sound recipes](./docs/sound-recipes.md) · [the report on a piece](./docs/report.md) · [a person's own sounds](./docs/sound-library.md) · [the sound of a game](./docs/game-audio.md) · [the command line and the MCP server](./docs/mcp.md)                                                                                                                                                                                                                                                                                                                      |
| Reference                                                            | [score](./docs/score.md) · [agent API](./docs/agent-api.md) · [arbitration](./docs/arbitration.md) · [versions](./docs/versions.md) · [agent-authored scores](./docs/agent-authored-scores.md) · [session grid](./docs/session.md) · [control surface](./docs/control-surface.md) · [devices](./docs/devices.md) · [Faust](./docs/faust-devices.md) · [WAM](./docs/wam.md) · [hosted plug-ins](./docs/native.md) · [Ableton Link](./docs/link.md) · [motion](./docs/motion.md) · [visuals](./docs/visuals.md) · [stem separation](./docs/separation.md) · [measuring](./docs/analysis.md) · [iPhone checklist](./docs/iphone-memory-and-element-source.md) |
| API reference                                                        | `pnpm docs:api` → `docs/api/` (TypeDoc over the fourteen entries; the `api-reference` artefact of every CI run; not committed)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| [The site](./docs/site.md)                                           | Lessons on the signal processing the engine uses, the docs as pages, a page for every device; how it is built and published                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| [Consumers](./docs/README.md#consumers)                              | What the apps that ship on the library use today                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| [Status](./docs/status.md) · [Decisions log](./docs/decisions.md)    | What is stable and what is experimental; the product and technical decisions behind the design                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| [Contributing](./docs/contributing.md) · [CHANGELOG](./CHANGELOG.md) | Commands, layout, conventions, CI, releasing                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |

## Playground

```sh
pnpm install && pnpm build
pnpm playground          # http://localhost:5199/
pnpm playground:smoke    # the same page in headless Chrome: real audio, WASM devices, bounce, agent calls, a scene launch
```

A demo score the engine follows: mixer, device chain and timeline from the
kit; an agent console over every tool the `AgentController` lists; a session
grid; **Render offline** for the same document. It starts on the recording
mock context and switches to a real `AudioContext` on a click, at which point
the WASM devices join ([react.md § playground](./docs/react.md#the-playground)).

![The playground on real audio: the transport playing, the mixer with its meters moving, and the keys track's two devices as plates](./docs/images/playground-mixer.jpg)

The transport, the mixer and the chain of the selected strip, playing.

![The playground's agent console after a tool call, the session grid with a scene playing, and the arrangement](./docs/images/playground-agent.jpg)

Further down the same page: an agent's tool call with its result, the snapshot
and the operation log; a scene launched on the grid; and the clips that launch
placed on the arrangement.

## Development

```sh
pnpm install               # also builds dist/ (prepare)
pnpm test                  # Vitest, Node environment
pnpm typecheck && pnpm lint
pnpm build && pnpm pack:check
pnpm test:native           # C++ device harnesses with the system compiler
pnpm test:browser          # real-audio golden + playground smoke in headless Chrome
pnpm docs:api              # TypeDoc → docs/api
bash scripts/ci-local.sh   # the whole CI matrix locally
```

Layout, conventions, the real-time rules, releasing with changesets and the
never-list are in [docs/contributing.md](./docs/contributing.md).

## Status

Stable core (engine, mixer, transport, clips, devices, score, agent API,
render); the Felt piano is `experimental` until its CPU cost is measured on
an iPhone; the WAM host is lightly used; the npm registry release is
pending. The area-by-area table and the build history are in
[docs/status.md](./docs/status.md).

## Used by

[Breathwork Live](https://github.com/kieranklaassen/breathwork-live) and
[ambient-live](https://github.com/kieranklaassen/ambient-live) — what each
uses is in [docs/consumers/](./docs/consumers/).

## Contributing

Issues and PRs are welcome. Run `pnpm typecheck && pnpm lint && pnpm test`
before pushing, add a changeset when `src/` changes, and read
[docs/contributing.md](./docs/contributing.md) for the conventions (entries
are boundaries, ramps never steps, nothing allocates in `process()`, exports
are pinned).

## License

[MIT](./LICENSE)

[![Every Frontier. Made by Every's Frontier team. Subscribe to Every](https://frontier.every.to/badge/v2/strip.svg)](https://every.to/subscribe?utm_source=frontier&utm_medium=readme&utm_content=live-mix_footer)
