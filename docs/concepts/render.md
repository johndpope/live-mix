# Rendering, stems, export and recording

**Deterministic and testable** (Goals): the same score renders identically
live and offline, and behaviour is asserted at the `AudioParam` boundary and
in rendered goldens (R22, KTD15). The offline renderer is the second renderer
of the score ([score](./score.md)); it is also how the library proves itself
in Node.

## Offline render

```ts
import { renderOffline, wavBlob } from '@kieranklaassen/live-mix'

const result = await renderOffline({
  durationSec: 240,
  sampleRate: 48_000, // default
  numberOfChannels: 2, // default
  startSec: 0, // timeline position to start from
  engine: { samples: { peaks: false }, devices }, // any EngineOptions but context and clock
  build: async (engine, { stem, sampleRate, durationSec }) => {
    // Exactly what the app does live: tracks, samples, clips, devices, lanes.
    await engine.samples.load('a', '/music/a.mp3')
    engine.addAudioTrack('music').clips.add(clipA)
  },
})
result.audio // PlanarAudio: { channels: Float32Array[], sampleRate }
result.buffer // the AudioBuffer
result.latency // LatencyReport after alignment
result.engine.dispose() // left intact for inspection; yours to dispose
download(wavBlob(result.audio, { bitDepth: 24 }))
```

`renderOffline` builds the same engine on an `OfflineAudioContext`, replaces
the timers with a virtual clock (`tickSec`, default 50 ms) and pre-schedules
the whole arrangement — scheduler and automation ticks stepped through the
duration plus lookahead — before `startRendering()`. A bounce is therefore a
pure function of the arrangement: identical every run, and identical **at the
level of every source start and `AudioParam` event** to what the live engine
tells its graph, with one difference. A strip or a bus given a level, pan,
trim, mute or solo before the render begins starts there: the value is
written for the first sample, where a playing engine approaches it over 5 ms,
so a muted track is out of the file from its first sample. A value given with
a time constant of its own, or for a later time, is approached in a render as
it is live. The browser's own compressor is shut when it is made and takes up
to a fifth of a second to open: leave that much silence before the first sound
of a render with a `compressor` in it, or its first stroke comes out too soft.

The settings of a WebAssembly device are no `AudioParam`s, and are told to it
by message. So an automation line on one of them stands still in a browser's
render, and not always at the same value: there one run can differ from the
next. What an LFO moves does move.

`engine.alignLatency({ liveInputs: true })` runs after the build so
plugin-delay compensation is the same in every render; `alignLatency: false`
skips it. `createContext` is injectable, which is how the render-equals-live
golden runs on the recording mocks in Node; the real-audio version runs in
headless Chrome (`pnpm test:browser`, below). `alignLatency: { sends: true }`
lines up what is sent as well
([below](#what-comes-back-from-a-return-in-time)).

### A bypassed device and an aligned strip

A device the score marks bypassed is made bypassed. It is not made working
and then switched: `ScoreRenderer` asks the registry for it with
`{ bypass: true }`, and the device starts dry. A node device has its dry gain
at 1 and its wet gain at 0 as it is made, with no ramp. A WASM device, the
gate and the six cleanup devices are told in their processor options, so
nothing waits on a message. Such a device passes its input, as late as it
reports, from the first sample of a render to the last of its sound. Made
working and bypassed afterwards, as it was before, a node device crossed over
5 ms at the head of the file, and a device in a worklet stayed working until
the message reached it, which in a render could be after its first blocks or
after its last. A bypass changed later, while a device plays or once a render
is under way, still crosses over 5 ms.

A factory that does not read `bypass` returns a working device, and the
renderer then sets `device.bypass = true` on it as before. That is so for a
rack, the convolver reverb, the worklet ducker, a WAM plug-in, a hosted
plug-in, a WASM device on a processor of the app's own (told by message), and
any device an app registers without reading the option.

A strip the engine delays to line it up with the others
(`engine.alignLatency()`, which `renderOffline` runs) comes out late by the
count of samples in the report, to the last sample of its sound. The stage is
one `DelayNode` that keeps two channels whatever feeds it, and so is the delay
on a node device's dry path (`wholeSampleDelay`). Left to follow its input, a
delay line in Chromium is emptied when the last source with two channels
ends, and the last of the strip's sound, as much as the delay held, was
missing from the file: up to 9,216 samples behind the stock device that takes
longest. A sound in one channel goes through such a delay as the same sound
in both. A cleanup device whose source has ended likewise goes on working on
two channels, where it used to play what it still held of the left on both
sides.

What ran, and where: `browser-tests/specs/bypassed-and-aligned.spec.ts`, in
headless Chromium 153 on Linux, on 2026-11-22. White noise that ends half a
second before the render does is bounced through `renderScore` and
`renderScoreStems`, and the bounce is held against the same noise moved later
by a count of samples written in the spec.

- **Bypassed, on one strip.** The scale filter (9,216 samples) at 48 and
  44.1 kHz and Lift (288) at 48 kHz, which are WASM devices. The compressor,
  a node device whose latency is the browser's (288 samples at 48 kHz, 264 at
  44.1 kHz), in two channels at both rates and in one channel. The filter set
  to take the highs off and the gate set to stay shut, which take no time.
  De-noise, which holds 1,024 samples.
- **Aligned.** Two strips play the noise. The first holds the bypassed scale
  filter or Lift, so the engine delays the second by 9,216 or 288 samples.
  The second strip by itself, and the two together, at 48 and 44.1 kHz in two
  channels and at 48 kHz in one.
- **The stage alone**, at 122 counts of samples at each of the two rates: one
  sample, what each stock device reports, what each two of them in a chain
  add up to, and one second, which is the most a stage holds.

In every one of them the render is the expected sound sample for sample,
where the spec asks for a difference under -120 dBFS. On the code before, the
aligned strips and the bypassed compressor in two channels were off by as
much as -8 dBFS, all of it in the last of the sound. The bypassed filter and
gate were off by -8.7 and -8.6 dBFS at the head. De-noise was off by -2.1 dBFS
at its end. The WASM devices were right in some runs and working, not
bypassed, in others, by whether the message won its race with the first
block. The cases in one channel were right before, as a source in one channel
never changed the delay's count of channels. Each case was also seen to fail
with the last 9,216 samples of the expected sound silenced and with the
expected sound moved by one sample.

A delay line takes its time in seconds, and the count of samples is written
to it as `count / sampleRate`. That every count comes back whole is the
browser's doing. Besides the 122 counts above, a probe run once by hand and
not kept put noise through a bare `DelayNode` at 428 counts between 1 and the
rate, at 44.1, 48 and 96 kHz, and each came out sample for sample.

Not tried: any browser but that Chromium. A playing engine on an
`AudioContext`, where the same nodes are used and nothing was measured. A
rack's own delay lines (each chain's, and its dry path's), which are as they
were. A stage that has to hold more than a second, which is still cut at
`PDC_MAX_DELAY_SECONDS`. Nothing here was listened to.

### What comes back from a return, in time

A render lines up the tracks and not what they send: what comes back from a
return with a saturator on it is 39 samples behind the track that sent it, at
48 kHz. With `alignLatency: { sends: true }` the sends are counted
([devices](./devices.md#what-is-sent)), and a track and all that comes back of
it are on the same samples. A render that does not ask for it, with nothing
said or with `true`, is the render it was. `renderScore`, `renderStems` and
`renderScoreStems` take it as `renderOffline` does. `bounceScore` and
`renderPiece` of `./headless` always ask for it, and from the start of a piece
what everything is late by is taken off, so it sounds where it is written.

What ran, and where: `src/headless/__tests__/render-sends.test.ts`, in Node 22
on Linux, on 2026-12-14. A single click at 48 kHz goes through a score, and the
render is held against the same click on a track of its own for every way it
took, moved by hand by what that way has to wait, with no send and nothing
lined up. The cases:

- A return made of a saturator (39 samples), of a tape (415), and of a limiter
  (77) with a saturator among its inserts.
- A track in a group with a tape on it and a return that takes no time.
- Two tracks in one return with a saturator, one of them through a tape.
- A group that sends, and a return that sends to another return.
- A send added and an insert taken out between two calls.
- A room that two tracks share (`sharedSpace`), and the way a track takes
  there, through a mute, a ride and a move of its fader.
- Two returns that send to each other, whichever of them is come to first. They
  go round as they do in a render that does not count the sends.

In each case no sample is further than 0.000001 from what was made by hand, or
from that other render of the two returns, and where the sound is a click there
is one click, but for those that come round again. Before, the first case came
out as two, on samples 0 and 39, and the track in a group as two that were 416
samples apart: a tape's sound comes out nearly a sample after the 415 it
reports, and is as much behind the rest with the sends counted. A score in which
nothing takes time comes out sample for sample as it did. Measured once by hand:
so did a score with a limiter on one track of two and no send, held against the
code before, and stems rendered with the sends counted and a return that is
solo-safe added up to the mix to within 0.00000005.

Not tried: any browser. The delays are those of the context that renders here
without one, which holds a whole count of samples exactly, as Chromium was
measured to [above](#a-bypassed-device-and-an-aligned-strip). Nothing here was
listened to.

### A render that gives its memory back

Chromium keeps an `OfflineAudioContext` that a worklet module was loaded on,
and the buffer it rendered into, until the page is closed: 23 MB for each
minute of stereo at 48 kHz, at every render of a mix with a WASM device (the
reverbs, the limiters) or the worklet ducker in it. A mix of node devices
alone keeps nothing. A context made in a frame goes when the frame does, so
an app that renders more than once makes its contexts in a frame:

```ts
import { createFramedOfflineContext, releaseOfflineContext } from '@kieranklaassen/live-mix'

const result = await renderOffline({
  durationSec: 60,
  createContext: createFramedOfflineContext,
  build,
})
const { audio } = result // the page's own copy of the samples
result.engine.dispose()
releaseOfflineContext(result.engine.context) // the frame goes, and the context and its buffer with it
```

`createFramedOfflineContext` makes a hidden `<iframe>`, the context with that
frame's `OfflineAudioContext`, and has every worklet node the library makes on
it made with that frame's `AudioWorkletNode` (`setWorkletNodeConstructor`, for
a host that makes its own frame; a `createNode` handed to one device still
wins for that device). `releaseOfflineContext` removes the frame, and does
nothing for a context made any other way. Four things to keep to:

- Release after the render is read and its engine disposed: nothing can be
  made on the context afterwards. `result.audio` is a copy and outlives it;
  `result.buffer` belongs to the frame.
- Make **every** offline context the page loads a worklet on this way. After
  one the page made itself, Chromium kept a share of the framed ones that
  followed, anywhere from none to all of them. A live `AudioContext` with worklets does no harm.
- `renderOffline` does not do this unless asked: its default context is the
  page's, as it always was.
- A render that fails releases its own context (`renderOffline`, and
  `renderStems` for the stems it had finished): the caller never held it. A
  `renderStems` that succeeds hands back one context a stem to release.

Measured by hand in Chromium 141 on Linux: eight 60 s renders kept 23.5 MB
each on a context of the page and 1.4 MB each in a frame (a page that renders
with no worklet at all read 0.4 to 0.8 MB a render by the same count). What
`browser-tests/specs/render-lets-go.spec.ts` holds is that of the contexts and
buffers of three framed renders of a session with a plate reverb, a FET
limiter and the ducker, none is left after a collection, and that their nodes
were made by the frame's constructor. That the frame's own constructor matters
was measured in Electron 44 on a Mac, in Everycut; in Chromium 141 on Linux a
framed context was let go with the page's constructor as well.

Not covered: a node the library does not make. A stretch track's node comes
from the host's `createStretch`, and a WAM plug-in's from its own class, both
with the page's constructor.

What cannot render offline: main-thread followers (the legacy `Ducker`,
analyser `Meter` readings) have no clock there — use the worklet ducker for
bounces with sidechain ducking; live-input tracks and element tracks (media
elements play in real time only) are dropped by `renderableScore` with the
lanes and routes on them. WASM devices and worklets do run offline (Chromium,
Firefox); the playground's "Render offline" button bounces its demo through
the plate reverb and StereoWidener.

## Stems

`renderStems({ stems: ['music', 'voice'], …build })` renders the master plus
one **solo-in-place** pass per named track: the build runs once per stem
(`info.stem` tells it which), the track is soloed, and returns follow the
solo tree, so a stem carries its own reverb tail. Every stem shares the
alignment of the master render, so they sum back to it.

## Score bounces

`renderScore(score, { durationSec, … })` and `renderScoreStems(score, { stems })`
load a document onto the offline engine through the same `ScoreRenderer` the
live engine uses — F4 in the plan: a planning LLM emits a score, the bounce
and the live session are two renders of it ([score.md § Bouncing](../score.md#bouncing-a-score-u33)).

## Encoding

`encodeWav(planar, { bitDepth: 16 | 24 | 32 })` writes PCM or float WAV in
one pass (`audioBufferToWav`, `wavBlob`; `decodeWav`/`readWavInfo` for tests
and imports; `interleave`/`deinterleave`/`planarFromAudioBuffer` for the
plumbing). Compressed formats come from the browser: the `media-recorder`
mode below.

**One scale.** A 16 or 24 bit sample is a whole number of steps, and full
scale is 32,768 of them at 16 bits and 8,388,608 at 24. The writer multiplies
a sample by that count and rounds it to the nearest whole number, and the
reader divides by the same count. So a 16 or 24 bit file that is read with
`decodeWav` and written again at its depth with no dither is the same file,
byte for byte. The highest number a file holds is one step under full scale
(32,767 and 8,388,607), and the lowest is full scale itself. A sample past
either is held there, so a sample of exactly 1 is written one step low, and
the writer counts no sample it held: a host that wants to say how many were
over full scale counts them in the render. A 32 bit float file keeps every
sample as it is, the ones over full scale too.

**An undithered file** is what the writer makes when it is asked for nothing
more. Each sample inside what the depth holds is within half a step of the
sound, nothing is drawn, and the same sound is the same file. The error
follows the sound: a fade that falls under half a step is written as exact
silence.

**Dither.** `encodeWav(planar, { bitDepth: 24, dither: { seed } })` adds a
noise to each sample, counted in steps, before the rounding: one random number
between 0 and 1 less another. That noise is triangular, two steps from its
lowest to its highest, and as strong at every frequency. It is not shaped.
Each sample is then within a step and a half of the sound, the error is right
on average and as loud whatever the sound does (half a step, as a level), and
silence is written as -1, 0 and 1. The noise is drawn from `seed`, a whole
number a `Uint32` holds, in the order the samples are written, so each channel
has noise of its own, and the same sound, depth and seed give the same file
byte for byte. Another seed gives another file. At 32 bits nothing is
rounded, and the option does nothing: the file is the one written without it.
`wavBlob` and `audioBufferToWav` take the same options.

What ran: `src/core/render/__tests__/encode.test.ts`, in Node, on 2026-11-22.
It holds every sentence above for a second of two tones at 16 and at 24
bits, and a 32 bit float file to the bytes the writer made before it could
dither. Not tried: a file of the writer opened in another program. Nothing
here was listened to.

## Recording

Recorders are **taps** — nothing is inserted into the audible path (R23):

```ts
import { createRecorder, encodeWav } from '@kieranklaassen/live-mix'

const take = createRecorder(engine.context, engine.master) // or a track, a bus, any { output } / AudioNode
take.start()
const { audio, durationSec } = await take.stop() // planar, sample-exact
await engine.samples.load('take-1', encodeWav(audio)) // decoded again → a new clip source
take.dispose()

const clip = createRecorder(engine.context, voice, {
  mode: 'media-recorder',
  mimeType: 'audio/webm',
})
clip.start()
const { blob } = await clip.stop() // a Blob the browser encoded
```

The default `worklet` mode taps through `worklets/recorder.js`, which posts
planar chunks (`chunkFrames`, default `DEFAULT_RECORDER_CHUNK_FRAMES`);
`media-recorder` feeds a `MediaStreamAudioDestinationNode` into
`MediaRecorder`. Recorded input sits `report.maxArrivalSamples` early relative
to the aligned mix ([devices § latency](./devices.md#latency-and-delay-compensation));
compensate by that offset when the take becomes a clip.

## Goldens

Four layers. In `pnpm test`: the recording mocks assert every `AudioParam`
event the graph is told (Breathwork Live's parity harness runs against them),
and the render-equals-live goldens compare an offline render's source starts
and events with a live engine following the same build or the same score.
`pnpm test:native` compares each WASM device's DSP with its origin in C++,
and the committed `.wasm` must reproduce byte-for-byte with the pinned emsdk.
And `pnpm test:browser` (`browser-tests/`, Playwright over the installed
Chrome) is the **real-audio golden**: a page over the built package with a
Web Audio call recorder proves that a real `OfflineAudioContext` receives
exactly the source starts and `AudioParam` calls the Node mocks record for
the same session, that audio flows through the real worklets and WASM (a
plate return included), and that a live capture of the same session
through the recorder worklet matches the offline render within 1.5 dB RMS /
3 dB per band. Its first catch changed the lane writers: a ramp issued after
its segment had begun renders as a jump, so `LaneWriter` now hands each
segment to the graph whole as soon as the write window reaches into it.
