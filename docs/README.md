# live-mix documentation

Everything here is prose you can read on GitHub; the API reference is
generated from the fourteen public entries and lives in CI, not in git.

## Start

- [Getting started](./getting-started.md) — install (a release from
  npm, or any commit from the repository), Vite, worklet/`.wasm` asset resolution,
  a first engine, iOS output activation, headless tests. The
  [README](../README.md#quick-start) has the shortest path: a hello mix and
  six type-checked examples.
- [React](./react.md) — the headless hooks, the styled kit, and the
  `playground/` app (`pnpm playground`), with its browser smoke test.
- [The site](./site.md) — the lessons on the signal processing the engine
  uses, these docs as pages and a page for every device: how it is built,
  checked and published.

### Music, sound effects and the sound of a game

Written as documents and rendered to files with no browser: from a terminal,
from code, or by a language model that is given the same tools.

- [Music and sound effects without a browser](./headless.md): installing the
  program, a first piece in three commands, the same from code, every tool, and
  where what is made is kept.
- [Pieces](./pieces.md): everything that can be written in a piece of music.
- [Sound recipes](./sound-recipes.md): everything that can be written in a sound
  effect, and the 236 that ship.
- [A person's own sounds](./sound-library.md): folders of recordings, what is
  worked out about each sound, and the instruments, kits and loops made of them.
- [The sound of a game](./game-audio.md): effects, music that follows what
  happens, ambience and rooms in one document, the engine that plays it, and the
  tools that rehearse it and make its files.
- [The command line and the MCP server](./mcp.md): how the program is called,
  and how a client starts it.

## Concepts

The vocabulary the engine is built on, one page each, with the pointers into
the reference documents.

| Page                                                              | What it teaches                                                                                                                         |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| [Time](./concepts/time.md)                                        | Seconds first; the transport anchor; the scheduler's catch-up and late join; clips; tempo map, warping and Camelot as views             |
| [The mixer](./concepts/mixer.md)                                  | Track kinds, lazy channel strips, groups, buses, returns and sends, solo-in-place, the master's limiter and meters, the output terminus |
| [Devices and the registry](./concepts/devices.md)                 | The one device contract; node, WASM, worklet, rack and WAM kinds; the C ABI; registry and presets; racks and macros; delay compensation |
| [Automation and modulation](./concepts/automation.md)             | Lanes written ahead of the playhead; the override rule; LFO, envelope, random, macro, external phase; the matrix                        |
| [The score](./concepts/score.md)                                  | The document as source of truth; what stays live; operations, log, undo; rendering rules                                                |
| [Agent control and rails](./concepts/agent-api.md)                | Tools over the score and session hooks; intents and the intensity ladder; rails that outrank the agent; the snapshot                    |
| [The session grid](./concepts/session-grid.md)                    | Scenes × slots as arrangement clips; quantised launch on the tempo map; launch modes, legato, follow actions                            |
| [Control surfaces](./concepts/control-surface.md)                 | MIDI/OSC learn: sources, targets, modes, soft takeover, how automation yields                                                           |
| [Live input and ducking](./concepts/live-input.md)                | Pass-through tracks, monitoring latency, the two duckers, recording a take                                                              |
| [Samples, memory and streaming](./concepts/samples-and-memory.md) | The sample store's budget and holds, streaming beds through media elements, the iPhone story                                            |
| [Rendering and export](./concepts/render.md)                      | Offline render equals live; stems; score bounces; WAV; recorders as taps; the golden layers                                             |
| [Beats and pulses](./concepts/beats-and-pulses.md)                | The nine beat and breath devices by technique; what research has and has not found; where a two-ear beat survives in a mix; cautions    |

## Recipes

| Recipe                                                            | Shape                                                                                             |
| ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| [Adaptive music session](./recipes/adaptive-session.md)           | A voice over adaptive music: one engine, a duck bus keyed by the voice, a streaming bed, an agent |
| [Live instrument with MIDI](./recipes/live-instrument.md)         | A looping timeline, a synth from keys, a guitar monitored through the mix, knobs learned          |
| [Offline bounce](./recipes/offline-bounce.md)                     | Render, stems, a score bounce, proving render equals live, running in Node                        |
| [Adding a C++ or Faust device](./recipes/adding-a-wasm-device.md) | From kkfonie source to a registered device both apps list                                         |
| [Adding a WAM](./recipes/adding-a-wam.md)                         | A WebAudioModules 2.0 plugin as an insert, an instrument, a registry device                       |

## Consumers

- [Breathwork Live](./consumers/breathwork-live.md) — what it uses today, the
  coach's tools, install and build, what Kieran checks by hand.
- [ambient-live](./consumers/ambient-live.md) — what it uses today, the MIDI
  migration, latency figures, install and build.

## Reference

Written next to the subsystem they document, by the unit that built it.

| Document                                                                     | Subsystem                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [score.md](./score.md)                                                       | Schema, the operations, log and history, undo granularity, rendering rules                                                                                                                                                                                                      |
| [agent-api.md](./agent-api.md)                                               | Every tool, intent compilation, rails table, results, audit, snapshot, wiring                                                                                                                                                                                                   |
| [agent-authored-scores.md](./agent-authored-scores.md)                       | The session script a planner fills, its canon, the compiler to a score (tuin selector parity), live and offline renderers, the authoring tools                                                                                                                                  |
| [arbitration.md](./arbitration.md)                                           | Controller arbitration: authors, the policy table, touch holds, deferral, locks, where each writer plugs in                                                                                                                                                                     |
| [versions.md](./versions.md)                                                 | Version history: saves and milestone checkpoints, undoable restore, compact delta storage and budgets, diff, storage adapters                                                                                                                                                   |
| [session.md](./session.md)                                                   | The session grid: model, operations, quantisation, launch modes, follow actions, runtime API                                                                                                                                                                                    |
| [performing.md](./performing.md)                                             | Performing a written part: what a machine gives away, how a document asks, whose hand plays, every figure of the touch, the depth, the timing and the clock with where it comes from, how near they come to a pianist, what it does not do                                      |
| [perform.md](./perform.md)                                                   | Performing a piece: rides on a strip, the perform set (scenes, dials, cues, follow rules), the `Performer` runtime and its events                                                                                                                                               |
| [control-surface.md](./control-surface.md)                                   | Mapping model, decoders, persistence, React hooks, ambient-live migration                                                                                                                                                                                                       |
| [push.md](./push.md)                                                         | Ableton Push 2 and 3: pads, encoders, LEDs, touch strip and display; what is published and what is not; the stand-in for tests                                                                                                                                                  |
| [devices.md](./devices.md)                                                   | The device catalogue with origins, parameters and measured CPU cost                                                                                                                                                                                                             |
| [factory.md](./factory.md)                                                   | Patches (an instrument with its effects, or a chain), the offline patch renderer, the factory bank and what it is held to, variants and ways of playing a sound, what the bench found                                                                                           |
| [makers.md](./makers.md)                                                     | Note makers: a rule in front of an instrument that writes notes from the notes played, how a patch names one, how one is written and what each is held to                                                                                                                       |
| [faust-devices.md](./faust-devices.md)                                       | Faust → C++ → the ABI; adding a Faust device                                                                                                                                                                                                                                    |
| [zone-sampler.md](./zone-sampler.md)                                         | The multi-sample instrument: parameters, the zone map, how samples load, the memory budget and what happens over it                                                                                                                                                             |
| [instrument-formats.md](./instrument-formats.md)                             | Reading SFZ, Decent Sampler, the racks and presets of Live, the instruments of the sampler in Logic and GarageBand, and Apple's loops; which drums end which; a sound by its id; writing the first two; what is left out and what has not been tried                            |
| [wam.md](./wam.md)                                                           | The WAM host adapter end to end, gallery and licensing                                                                                                                                                                                                                          |
| [native.md](./native.md)                                                     | VST3 and Audio Unit plug-ins as devices: the plug-in host, the shell's side, latency, offline rendering, scores, the protocol, licensing                                                                                                                                        |
| [iphone-memory-and-element-source.md](./iphone-memory-and-element-source.md) | The iPhone verification checklist for eviction and streaming                                                                                                                                                                                                                    |
| [motion.md](./motion.md)                                                     | The motion entry: a layer's motion, how a value is put together, the presets and their numbers, easing, springs, keyframes, the profile, shutter times, the steady clock, what holds it                                                                                         |
| [pro-ui.md](./pro-ui.md)                                                     | Pro UI: 104 controls as web components, its entries, when to take it and when the kit of `./react`, where it is worked on                                                                                                                                                       |
| [visuals.md](./visuals.md)                                                   | The visuals entry: what a host hands the desk, a piece's visuals and their saved shape, the two hundred and forty-one styles, bends, palettes and grain, knobs and what they follow, painting, pedals on the picture, a second screen, what a shader is handed, what is checked |
| [separation.md](./separation.md)                                             | The separation entry: a track as stems and a remainder, naming stems, the parts on a score, a separator of one's own, three kinds of model, joining, splitting, more passes, progress, what a host serves, costs, licenses, what was measured and what was not                  |
| [analysis.md](./analysis.md)                                                 | The measuring entry: a stretch of sound fed in chunks, what a measurement holds and in which units, how each figure is taken, which figures are null and when, how long it takes, what was checked and what was not                                                             |
| [report.md](./report.md)                                                     | The report on a piece, and how far it can be believed: when in it something is heard, whether its notes go together, the seconds in doubt as a file, reading it beside recordings, sounds side by side, what a person said of it, how often it stays silent                     |
| **API reference**                                                            | `pnpm docs:api` → `docs/api/` (TypeDoc over `.`, `./dsp`, `./react`, `./motion`, `./visuals`, `./testing`, `./wam`, `./native`, `./separation`, `./analysis`, `./headless`, `./library`, `./game`, `./node`); the `api-reference` artefact of every CI run; not committed       |

## Project

- [Status](./status.md) — what is stable and what is experimental, the
  plan's units and their PRs, known gaps.
- [Decisions log](./decisions.md) — KD/KTD distilled, plus what each unit
  decided on the way.
- [Contributing](./contributing.md) — commands, layout, conventions, CI,
  releasing, the never-list.
- [CHANGELOG](../CHANGELOG.md) — produced by changesets; one entry for each
  change that a user of the package sees.
- [Plans](./plans/) — the plan of record (U1–U40), the library assessment and
  the earlier plan it superseded.

## Why `docs/api` is generated, not committed

TypeDoc output for these entries is ~16 MB of HTML that changes with every
export. Committing it would make every unit's PR conflict on generated files
and drift the moment one merged. Instead: `pnpm docs:api` builds it locally in
seconds (`scripts/ci-local.sh` runs it too, so a broken doc comment fails the
merge gate), the `docs` CI job uploads it as the `api-reference` artefact for
each commit, and the module pages come from the `@module` doc comment at the
top of each entry file.
