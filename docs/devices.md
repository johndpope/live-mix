# Devices: catalogue and CPU cost

Every WASM device ships as a committed `.wasm` (`src/dsp/wasm/`, rebuilt
reproducibly by `scripts/build-wasm.sh` with Emscripten 4.0.15), a native C++
parity harness (`cpp/test/`, `pnpm test:native`), a TypeScript param table and
factory (`src/dsp/devices/`), a registry descriptor (`src/dsp/registry.ts`) and
a Vitest suite on the artefact. This page records what each device is, where
it came from and what it costs.

## CPU budget

The plan's budget for the audio thread is **under 5 % of one core on a current
iPhone at 48 kHz** for the meter and ducker together with two devices
(Verification Contract, R38). No iPhone is available to the library's CI, so
each device records two proxies at 48 kHz / 128-frame stereo blocks:

- **native**: the C++ harness's own timing (`g++ -O2`, one Xeon core), printed
  by `pnpm test:native`;
- **wasm**: the committed artefact driven in Node 22 (V8, the same engine as
  Chrome's AudioWorklet), 10 s of signal after a warm-up, on the same core.

A device whose wasm figure exceeds **5 % of real time** for its stated worst
case is marked `experimental: true` in its registry descriptor
(`DeviceDescriptor.experimental`) until the iPhone number is recorded and the
flag is lifted by hand. Figures below were
measured on the CI VM (Intel Xeon, Node 22.14, emsdk 4.0.15); a current
iPhone's performance core is faster than this machine's, so they are upper
bounds.

### Load while it runs

Those figures time a device in a tight loop. In an audio thread a block of
each device runs once every 3 ms, on a cache the other devices and the
browser have been through since, and costs about twice as much: four Hall
Reverbs and two Shimmers took 4.6 % of real time flat out and 9.4 % at the
audio thread's pace, in the same headless Chromium on the same machine.

`engine.stats` gives the running figure (`averageLoad`, `peakLoad`, and
`devices` by kind with the memory they hold). No browser reports its audio
thread's load, and the thread cannot time itself (its only clock ticks in
milliseconds, in step with the audio callbacks), so the processors mark when
they are at work in shared memory and a worker samples the mark
(`src/core/load.ts`). That needs a cross-origin isolated page; on any other
page `supported` is false and there is no load figure, only the device list
and its memory. The figure covers the engine's worklet processors (WASM
devices, the plug-in bridge), not the browser's own nodes, and a hosted
plug-in's work is in the host's process, not in it.
`browser-tests/specs/engine-load.spec.ts` holds it against a worker's timing
of the same modules.

## Catalogue

| Device id           | Source                                                                        | Kind         | Params                                                                                                                                                             | `.wasm`  | Native cost                                                 | wasm cost (Node)                                            | Flag             |
| ------------------- | ----------------------------------------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------- | ----------------------------------------------------------- | ----------------------------------------------------------- | ---------------- |
| `buzzing-bridge`    | Buzzing Bridge                                                                | live-mix     | texture                                                                                                                                                            | 14       | 41,868 B                                                    | 52.8 µs, 1.98 %                                             | 46.8 µs, 1.75 %  | 0   | 4   |
| `ether-reverb`      | kkfonie Ether (Freeverb as `juce::dsp::Reverb`, pre-delay, decay law, freeze) | reverb       | mix, decay, damping, predelayMs, size, freeze                                                                                                                      | 7,718 B  | 6.8 µs / block, 0.25 %                                      | 8.4 µs / block, 0.32 %                                      |                  |
| `fdn-reverb`        | kkfonie Tides (8-line FDN, breathing gate)                                    | reverb       | mix, decay, damping, predelayMs, size, breathRate, breathDepth                                                                                                     | 14,369 B | —                                                           | 31.7 µs / block, 1.19 %                                     |                  |
| `felt-piano`        | kkfonie Felt (modal felt piano; ten DSP sources byte-identical)               | instrument   | felt, hardness, detune, stiffness, thump, action, pedalNoise, grit, resonance, damper, reverbMix, reverbSize, width, outputDb, sustain, sostenuto, soft, polyphony | 49,438 B | typical 152 µs / block, 5.7 %; worst 340 µs / block, 12.7 % | typical 218 µs / block, 8.2 %; worst 512 µs / block, 19.2 % | **experimental** |
| `fet-limiter`       | Faust                                                                         | dynamics     | inputGain, outputGain                                                                                                                                              | 7,668 B  | —                                                           | 4.9 µs / block, 0.18 %                                      |                  |
| `hall-reverb`       | Faust `re.zita_rev1_stereo`                                                   | reverb       | see `src/dsp/devices/faust/hall-reverb.ts`                                                                                                                         | 18,357 B | —                                                           | 7.8 µs / block, 0.29 %                                      |                  |
| `hand-horn`         | Hand Horn                                                                     | live-mix     | instrument                                                                                                                                                         | 16       | 45,946 B                                                    | 35.5 µs, 1.33 %                                             | 22.7 µs, 0.85 %  | 0   | 4   |
| `plate-reverb`      | ambient-live's plate (Dattorro 1997)                                          | reverb       | mix, decay, damping, predelayMs                                                                                                                                    | 10,383 B | —                                                           | 7.5 µs / block, 0.28 %                                      |                  |
| `silent-keys`       | Silent Keys                                                                   | live-mix     | reverb                                                                                                                                                             | 38       | 29,996 B                                                    | 25.9 µs, 0.97 %                                             | 22.1 µs, 0.83 %  | 0   | 4   |
| `spectral-drifter`  | kkfonie Bloom `SpectralDrifter` (de-JUCEd)                                    | other        | mix, bloom, direction, season, seed, interval, decay, ageMode, age                                                                                                 | 12,930 B | 18.5 µs / block, 0.69 %                                     | 43.4 µs / block, 1.63 % (Atonal/Scatter, bloom 1)           |                  |
| `stereo-widener`    | kkfonie StereoWidener (byte-identical)                                        | spatial      | width                                                                                                                                                              | 3,878 B  | —                                                           | 3.8 µs / block, 0.14 %                                      |                  |
| `tierce-bells`      | Tierce Bells                                                                  | live-mix     | instrument                                                                                                                                                         | 18       | 40,014 B                                                    | 47.0 µs, 1.76 %                                             | 32.4 µs, 1.22 %  | 0   | 4   |
| `true-peak-limiter` | live-mix (BS.1770 true-peak brickwall)                                        | master stage | ceilingDb, releaseMs, inputGainDb                                                                                                                                  | 5,813 B  | —                                                           | 6.3 µs / block, 0.23 %                                      |                  |
| `wheel-and-dog`     | Wheel and Dog                                                                 | live-mix     | instrument                                                                                                                                                         | 20       | 36,101 B                                                    | 58.1 µs, 2.18 %                                             | 38.7 µs, 1.45 %  | 0   | 4   |

Costs for the devices that predate this page were measured with the same Node
harness when it was introduced (U37); their native harnesses do not print a
timing.

## Spec devices

The devices below are spec devices: a `cpp/devices/<id>/device.json`, one C++
class on `cpp/kit` and a native harness, with everything else generated (see
the [recipe](./recipes/adding-a-spec-device.md)). Their parameters and presets
are listed in [devices-generated.md](./devices-generated.md); this table
records what each costs. "kkfonie" in the source column means the DSP is a
port, and the manifest's `origin` block records the commit, the file hashes
and every deviation from the source.

Costs are for 128-frame stereo blocks at 48 kHz on the same VM as above, with
nothing else running: the native figure is the first load the harness prints
(instruments hold 8 to 20 notes, effects process a tone), the wasm figure is
the best of three runs of `scripts/smoke-wasm-device.mjs` (10 s; instruments
hold 8 notes).

| Device id         | Name               | Source              | Kind       | Params | `.wasm`   | Native cost per block | wasm cost per block (Node) | Latency (samples) | Memory (MB) |
| ----------------- | ------------------ | ------------------- | ---------- | ------ | --------- | --------------------- | -------------------------- | ----------------- | ----------- |
| `acid-bass`       | Acid Bass          | live-mix            | instrument | 10     | 22,322 B  | 32.9 µs, 1.24 %       | 17.6 µs, 0.66 %            | 0                 | 4           |
| `acoustic-guitar` | Acoustic Guitar    | live-mix            | instrument | 10     | 28,418 B  | 55.8 µs, 2.09 %       | 32.5 µs, 1.22 %            | 0                 | 4           |
| `afterglow`       | Afterglow          | live-mix            | instrument | 12     | 32,285 B  | 18.6 µs, 0.70 %       | 37.9 µs, 1.42 %            | 0                 | 4           |
| `ambient-comp`    | Ambient Compressor | live-mix            | dynamics   | 9      | 11,205 B  | 3.8 µs, 0.14 %        | 5.5 µs, 0.21 %             | 0                 | 4           |
| `ambient-eq`      | Ambient EQ         | live-mix            | eq         | 8      | 28,200 B  | 16.3 µs, 0.61 %       | 21.3 µs, 0.80 %            | 0                 | 4           |
| `ambient-limiter` | Ambient Limiter    | live-mix            | dynamics   | 5      | 9,318 B   | 10.0 µs, 0.38 %       | 12.0 µs, 0.45 %            | 77                | 4           |
| `analog-delay`    | Analog Delay       | live-mix            | delay      | 12     | 19,255 B  | 28.2 µs, 1.06 %       | 18.3 µs, 0.68 %            | 0                 | 4           |
| `analog-drive`    | Analog Drive       | live-mix            | drive      | 10     | 33,308 B  | 79.8 µs, 2.99 %       | 31.5 µs, 1.18 %            | 39                | 4           |
| `around`          | Around             | live-mix            | spatial    | 9      | 17,383 B  | 6.8 µs, 0.26 %        | 7.6 µs, 0.29 %             | 0                 | 4           |
| `atmosphere`      | Atmosphere         | live-mix            | instrument | 10     | 33,556 B  | 44.5 µs, 1.67 %       | 34.8 µs, 1.31 %            | 0                 | 4           |
| `aurora`          | Aurora             | live-mix            | instrument | 10     | 23,749 B  | 34.3 µs, 1.29 %       | 28.9 µs, 1.08 %            | 0                 | 4           |
| `auto-filter`     | Auto Filter        | kkfonie Tatami      | eq         | 12     | 23,170 B  | 21.0 µs, 0.79 %       | 22.8 µs, 0.86 %            | 31                | 4           |
| `band-pulse`      | Band Pulse         | live-mix            | modulation | 7      | 15,707 B  | 14.7 µs, 0.55 %       | 11.0 µs, 0.41 %            | 0                 | 4           |
| `bent-blade`      | Bent Blade         | live-mix            | instrument | 21     | 50,474 B  | 72.8 µs, 2.73 %       | 67.7 µs, 2.54 %            | 0                 | 4           |
| `binaural`        | Binaural           | live-mix            | instrument | 11     | 33,141 B  | 21.7 µs, 0.81 %       | 32.7 µs, 1.23 %            | 0                 | 4           |
| `bloom-reverb`    | Bloom              | kkfonie Bloom       | reverb     | 8      | 25,205 B  | 68.9 µs, 2.58 %       | 82.4 µs, 3.09 %            | 0                 | 4           |
| `bowed-string`    | Bow                | live-mix            | instrument | 12     | 34,141 B  | 85.8 µs, 3.22 %       | 108.2 µs, 4.06 %           | 0                 | 4           |
| `bowls`           | Bowls              | live-mix            | reverb     | 10     | 37,560 B  | 35.7 µs, 1.34 %       | 25.9 µs, 0.97 %            | 0                 | 4           |
| `breath`          | Breath             | live-mix            | modulation | 11     | 24,103 B  | 6.2 µs, 0.23 %        | 6.4 µs, 0.24 %             | 0                 | 4           |
| `breath-pacer`    | Breath Pacer       | live-mix            | instrument | 13     | 39,281 B  | 34.4 µs, 1.29 %       | 28.4 µs, 1.06 %            | 0                 | 4           |
| `bronze-vowels`   | Bronze Vowels      | live-mix            | instrument | 22     | 59,636 B  | 64.8 µs, 2.43 %       | 50.8 µs, 1.91 %            | 0                 | 4           |
| `canon`           | Canon              | live-mix            | delay      | 12     | 32,045 B  | 13.3 µs, 0.50 %       | 10.0 µs, 0.37 %            | 0                 | 32          |
| `cascade`         | Cascade            | live-mix            | texture    | 12     | 29,332 B  | 23.3 µs, 0.87 %       | 28.6 µs, 1.07 %            | 0                 | 16          |
| `chamber-strings` | Chamber Strings    | live-mix            | instrument | 10     | 38,707 B  | 55.5 µs, 2.08 %       | 44.3 µs, 1.66 %            | 0                 | 4           |
| `choir`           | Choir              | live-mix            | instrument | 12     | 33,143 B  | 66.9 µs, 2.51 %       | 46.7 µs, 1.75 %            | 0                 | 4           |
| `chord-clock`     | Chord Clock        | live-mix            | instrument | 22     | 43,365 B  | 60.6 µs, 2.27 %       | 63.5 µs, 2.38 %            | 0                 | 4           |
| `chord-harp`      | Chord Harp         | live-mix            | instrument | 8      | 28,108 B  | 90.2 µs, 3.38 %       | 15.4 µs, 0.58 %            | 0                 | 4           |
| `chorus`          | Chorus             | kkfonie Tatami      | modulation | 8      | 12,666 B  | 24.3 µs, 0.91 %       | 18.7 µs, 0.70 %            | 0                 | 4           |
| `clarinet`        | Clarinet           | live-mix            | instrument | 8      | 26,190 B  | 86.2 µs, 3.23 %       | 39.6 µs, 1.49 %            | 0                 | 4           |
| `climbing-gong`   | Climbing Gong      | live-mix            | instrument | 21     | 58,048 B  | 58.3 µs, 2.19 %       | 52.6 µs, 1.97 %            | 0                 | 4           |
| `clock-room`      | Clock Room         | live-mix            | instrument | 21     | 66,792 B  | 68.3 µs, 2.56 %       | 64.1 µs, 2.41 %            | 0                 | 4           |
| `closed-eyes`     | Closed Eyes        | live-mix            | instrument | 22     | 67,179 B  | 39.4 µs, 1.48 %       | 43.1 µs, 1.62 %            | 0                 | 4           |
| `club-kit`        | Club Kit           | live-mix            | instrument | 10     | 35,998 B  | 24.1 µs, 0.90 %       | 1.8 µs, 0.07 %             | 0                 | 4           |
| `common-air`      | Common Air         | live-mix            | instrument | 22     | 61,100 B  | 74.6 µs, 2.80 %       | 78.2 µs, 2.93 %            | 0                 | 4           |
| `common-tones`    | Common Tones       | live-mix            | texture    | 9      | 22,763 B  | 18.7 µs, 0.70 %       | 28.3 µs, 1.06 %            | 4608              | 8           |
| `coloured-noise`  | Coloured Noise     | live-mix            | instrument | 10     | 40,480 B  | 21.5 µs, 0.81 %       | 16.8 µs, 0.63 %            | 0                 | 4           |
| `constellation`   | Constellation      | live-mix            | delay      | 10     | 33,746 B  | 17.8 µs, 0.67 %       | 21.5 µs, 0.80 %            | 0                 | 8           |
| `currents`        | Currents           | live-mix            | modulation | 10     | 20,109 B  | 14.9 µs, 0.56 %       | 9.4 µs, 0.35 %             | 0                 | 4           |
| `deep-roots`      | Deep Roots         | live-mix            | instrument | 22     | 56,888 B  | 25.0 µs, 0.94 %       | 24.1 µs, 0.90 %            | 0                 | 4           |
| `distance`        | Distance           | live-mix            | spatial    | 9      | 31,693 B  | 19.7 µs, 0.74 %       | 27.5 µs, 1.03 %            | 0                 | 4           |
| `drone`           | Drone              | live-mix            | instrument | 13     | 32,220 B  | 56.1 µs, 2.11 %       | 73.5 µs, 2.75 %            | 0                 | 4           |
| `droplets`        | Droplets           | live-mix            | instrument | 12     | 30,128 B  | 6.0 µs, 0.22 %        | 8.7 µs, 0.33 %             | 0                 | 4           |
| `drum-kit`        | Drum Kit           | live-mix            | instrument | 10     | 29,156 B  | 17.9 µs, 0.67 %       | 0.7 µs, 0.03 %             | 0                 | 4           |
| `dry-brush`       | Dry Brush          | live-mix            | instrument | 21     | 57,758 B  | 81.4 µs, 3.05 %       | 61.8 µs, 2.32 %            | 0                 | 4           |
| `dusk`            | Dusk               | live-mix            | instrument | 10     | 23,428 B  | 36.8 µs, 1.38 %       | 31.7 µs, 1.19 %            | 0                 | 4           |
| `ear-shift`       | Ear Shift          | live-mix            | spatial    | 4      | 15,710 B  | 27.7 µs, 1.04 %       | 15.2 µs, 0.57 %            | 0                 | 4           |
| `echo-memory`     | Echo Memory        | live-mix            | delay      | 12     | 25,341 B  | 27.2 µs, 1.02 %       | 16.4 µs, 0.61 %            | 0                 | 20          |
| `ember`           | Ember              | kkfonie Tatami      | instrument | 43     | 37,239 B  | 55.8 µs, 2.09 %       | 75.8 µs, 2.84 %            | 16                | 4           |
| `expanse`         | Expanse            | live-mix            | reverb     | 11     | 31,432 B  | 60.4 µs, 2.27 %       | 33.3 µs, 1.25 %            | 0                 | 6           |
| `falling`         | Falling            | live-mix            | texture    | 11     | 22,598 B  | 14.5 µs, 0.54 %       | 29.3 µs, 1.10 %            | 0                 | 10          |
| `feedback`        | Feedback           | live-mix            | instrument | 11     | 30,214 B  | 15.7 µs, 0.59 %       | 33.1 µs, 1.24 %            | 0                 | 4           |
| `flame-organ`     | Flame Organ        | live-mix            | instrument | 18     | 55,970 B  | 70.9 µs, 2.66 %       | 88.9 µs, 3.33 %            | 0                 | 4           |
| `flanger`         | Flanger            | kkfonie Tatami      | modulation | 7      | 11,926 B  | 11.9 µs, 0.45 %       | 10.4 µs, 0.39 %            | 0                 | 4           |
| `flock`           | Flock              | live-mix            | instrument | 11     | 31,243 B  | 16.0 µs, 0.60 %       | 32.5 µs, 1.22 %            | 0                 | 4           |
| `flute`           | Flute              | live-mix            | instrument | 9      | 25,369 B  | 76.8 µs, 2.88 %       | 44.2 µs, 1.66 %            | 0                 | 4           |
| `fm-bass`         | FM Bass            | live-mix            | instrument | 10     | 20,995 B  | 24.0 µs, 0.90 %       | 4.4 µs, 0.16 %             | 0                 | 4           |
| `fm-glass`        | Glass              | live-mix            | instrument | 12     | 26,809 B  | 90.2 µs, 3.38 %       | 42.0 µs, 1.57 %            | 0                 | 4           |
| `fog`             | Fog                | live-mix            | reverb     | 9      | 27,090 B  | 34.7 µs, 1.30 %       | 15.2 µs, 0.57 %            | 0                 | 4           |
| `freq-shifter`    | Frequency Shifter  | live-mix            | pitch      | 10     | 14,333 B  | 26.8 µs, 1.01 %       | 18.9 µs, 0.71 %            | 0                 | 4           |
| `generations`     | Generations        | live-mix            | texture    | 9      | 44,594 B  | 35.4 µs, 1.33 %       | 35.5 µs, 1.33 %            | 0                 | 32          |
| `glimmer`         | Glimmer            | live-mix            | modulation | 9      | 24,163 B  | 11.8 µs, 0.44 %       | 11.0 µs, 0.41 %            | 2304              | 4           |
| `glints`          | Glints             | live-mix            | texture    | 10     | 22,764 B  | 8.9 µs, 0.34 %        | 13.9 µs, 0.52 %            | 0                 | 4           |
| `glitch`          | Glitch             | live-mix            | texture    | 12     | 21,163 B  | 10.3 µs, 0.38 %       | 5.3 µs, 0.20 %             | 0                 | 10          |
| `glitch-kit`      | Glitch Kit         | live-mix            | instrument | 9      | 30,863 B  | 2.6 µs, 0.10 %        | 0.6 µs, 0.02 %             | 0                 | 4           |
| `graft`           | Graft              | live-mix            | instrument | 12     | 49,489 B  | 30.2 µs, 1.13 %       | 56.3 µs, 2.11 %            | 0                 | 4           |
| `grain-cloud`     | Cloud              | live-mix            | texture    | 12     | 15,870 B  | 18.4 µs, 0.69 %       | 23.8 µs, 0.89 %            | 0                 | 10          |
| `grain-delay`     | Grain Delay        | live-mix            | delay      | 11     | 17,855 B  | 27.2 µs, 1.02 %       | 32.8 µs, 1.23 %            | 0                 | 10          |
| `grain-synth`     | Grain              | live-mix            | instrument | 14     | 32,018 B  | 61.6 µs, 2.31 %       | 72.0 µs, 2.70 %            | 0                 | 12          |
| `guitar`          | Guitar             | live-mix            | instrument | 10     | 30,037 B  | 48.6 µs, 1.82 %       | 27.3 µs, 1.02 %            | 0                 | 4           |
| `half-speed`      | Half Speed         | live-mix            | pitch      | 10     | 27,007 B  | 48.4 µs, 1.82 %       | 33.6 µs, 1.26 %            | 0                 | 8           |
| `handpan`         | Handpan            | live-mix            | instrument | 9      | 25,680 B  | 21.4 µs, 0.80 %       | 10.2 µs, 0.38 %            | 0                 | 4           |
| `harp`            | Harp               | live-mix            | instrument | 10     | 28,801 B  | 14.2 µs, 0.53 %       | 17.1 µs, 0.64 %            | 0                 | 4           |
| `haze`            | Haze               | live-mix            | reverb     | 9      | 43,419 B  | 105 µs, 3.9 %         | 59.7 µs, 2.24 %            | 0                 | 4           |
| `horns`           | Horns              | live-mix            | instrument | 9      | 34,673 B  | 53.2 µs, 2.00 %       | 43.9 µs, 1.64 %            | 0                 | 4           |
| `howl`            | Howl               | live-mix            | drive      | 10     | 27,611 B  | 33.3 µs, 1.25 %       | 34.4 µs, 1.29 %            | 0                 | 4           |
| `ice`             | Ice                | live-mix            | instrument | 11     | 34,542 B  | 10.2 µs, 0.38 %       | 20.9 µs, 0.78 %            | 0                 | 4           |
| `imprint`         | Imprint            | live-mix            | eq         | 8      | 28,075 B  | 15.4 µs, 0.58 %       | 22.1 µs, 0.83 %            | 2304              | 4           |
| `isochronic`      | Isochronic         | live-mix            | instrument | 12     | 32,671 B  | 25.4 µs, 0.95 %       | 26.1 µs, 0.98 %            | 0                 | 4           |
| `ladder-bass`     | Ladder Bass        | live-mix            | instrument | 10     | 19,637 B  | 34.0 µs, 1.28 %       | 0.8 µs, 0.03 %             | 0                 | 4           |
| `late-vibrato`    | Late Vibrato       | live-mix            | modulation | 10     | 22,584 B  | 18.1 µs, 0.68 %       | 16.0 µs, 0.60 %            | 960               | 4           |
| `lattice`         | Lattice            | kkfonie Lattice     | pitch      | 59     | 34,723 B  | 52.7 µs, 1.98 %       | 62.2 µs, 2.33 %            | 0                 | 4           |
| `lift`            | Lift               | live-mix            | dynamics   | 11     | 17,472 B  | 8.2 µs, 0.31 %        | 8.3 µs, 0.31 %             | 288               | 4           |
| `low-bitrate`     | Low Bitrate        | live-mix            | texture    | 10     | 32,898 B  | 11.7 µs, 0.44 %       | 12.6 µs, 0.47 %            | 4096              | 4           |
| `magnet-piano`    | Magnet Piano       | live-mix            | instrument | 12     | 28,672 B  | 11.8 µs, 0.44 %       | 19.3 µs, 0.72 %            | 0                 | 4           |
| `mallets`         | Mallets            | live-mix            | instrument | 10     | 27,223 B  | 27.3 µs, 1.02 %       | 2.3 µs, 0.09 %             | 0                 | 4           |
| `melt`            | Melt               | live-mix            | texture    | 9      | 23,052 B  | 21.3 µs, 0.80 %       | 15.5 µs, 0.58 %            | 0                 | 8           |
| `micro-looper`    | Micro Looper       | live-mix            | delay      | 10     | 40,216 B  | 40.5 µs, 1.52 %       | 43.2 µs, 1.62 %            | 0                 | 16          |
| `modal-bells`     | Bells              | live-mix            | instrument | 12     | 24,210 B  | 58.5 µs, 2.20 %       | 40.6 µs, 1.52 %            | 0                 | 4           |
| `murmuration`     | Murmuration        | live-mix            | modulation | 10     | 23,818 B  | 25.9 µs, 0.97 %       | 19.4 µs, 0.73 %            | 0                 | 4           |
| `night-drum`      | Night Drum         | live-mix            | instrument | 21     | 56,166 B  | 58.7 µs, 2.20 %       | 51.7 µs, 1.94 %            | 0                 | 4           |
| `noise-floor`     | Noise Floor        | live-mix            | texture    | 8      | 44,023 B  | 20.0 µs, 0.75 %       | 15.7 µs, 0.59 %            | 0                 | 4           |
| `octaves`         | Octaves            | live-mix            | pitch      | 10     | 65,517 B  | 95.7 µs, 3.59 %       | 48.2 µs, 1.81 %            | 0                 | 4           |
| `orbits`          | Orbits             | live-mix            | delay      | 9      | 29,264 B  | 17.1 µs, 0.64 %       | 20.6 µs, 0.77 %            | 0                 | 32          |
| `organ`           | Reed Organ         | live-mix            | instrument | 13     | 23,100 B  | 127.0 µs, 4.76 %      | 70.4 µs, 2.64 %            | 0                 | 4           |
| `outdoors`        | Outdoors           | live-mix            | instrument | 9      | 103,411 B | 81.2 µs, 3.05 %       | 35.4 µs, 1.33 %            | 0                 | 4           |
| `overtone`        | Overtone           | live-mix            | instrument | 12     | 26,084 B  | 38.1 µs, 1.43 %       | 45.1 µs, 1.69 %            | 0                 | 4           |
| `overtone-singer` | Overtone Singer    | live-mix            | eq         | 11     | 18,920 B  | 8.5 µs, 0.32 %        | 12.1 µs, 0.46 %            | 0                 | 4           |
| `pad-follower`    | Pad Follower       | live-mix            | texture    | 10     | 47,099 B  | 41.8 µs, 1.57 %       | 38.3 µs, 1.43 %            | 0                 | 4           |
| `patina`          | Patina             | live-mix            | texture    | 8      | 36,191 B  | 39.8 µs, 1.49 %       | 29.2 µs, 1.10 %            | 271               | 4           |
| `pedal-steel`     | Pedal Steel        | live-mix            | instrument | 9      | 31,754 B  | 25.7 µs, 0.97 %       | 23.6 µs, 0.88 %            | 0                 | 4           |
| `phaser`          | Phaser             | kkfonie Tatami      | modulation | 9      | 14,298 B  | 13.9 µs, 0.52 %       | 10.9 µs, 0.41 %            | 0                 | 4           |
| `pitch-shifter`   | Pitch Shifter      | live-mix            | pitch      | 12     | 50,960 B  | 64.8 µs, 2.43 %       | 41.7 µs, 1.56 %            | 0                 | 6           |
| `prepared-piano`  | Prepared Piano     | live-mix            | instrument | 11     | 31,857 B  | 12.1 µs, 0.45 %       | 29.3 µs, 1.10 %            | 0                 | 4           |
| `prism`           | Prism              | live-mix            | delay      | 12     | 26,410 B  | 20.8 µs, 0.78 %       | 25.3 µs, 0.95 %            | 2304              | 16          |
| `pulses`          | Pulses             | live-mix            | modulation | 12     | 13,470 B  | 5.5 µs, 0.21 %        | 7.6 µs, 0.29 %             | 0                 | 4           |
| `radio`           | Radio              | live-mix            | texture    | 9      | 33,188 B  | 25.8 µs, 0.97 %       | 22.2 µs, 0.83 %            | 0                 | 4           |
| `re-amp`          | Re-amp             | live-mix            | drive      | 10     | 53,528 B  | 98.6 µs, 3.70 %       | 62.5 µs, 2.34 %            | 39                | 4           |
| `returning-wave`  | Returning Wave     | live-mix            | instrument | 22     | 53,937 B  | 54.0 µs, 2.02 %       | 48.5 µs, 1.82 %            | 0                 | 4           |
| `reveal`          | Reveal             | live-mix            | dynamics   | 9      | 25,441 B  | 18.1 µs, 0.68 %       | 18.7 µs, 0.70 %            | 2304              | 4           |
| `reverse-delay`   | Reverse Delay      | live-mix            | delay      | 8      | 15,057 B  | 17.1 µs, 0.64 %       | 13.2 µs, 0.50 %            | 0                 | 20          |
| `rewind`          | Rewind             | live-mix            | instrument | 12     | 33,769 B  | 4.9 µs, 0.18 %        | 8.2 µs, 0.31 %             | 0                 | 4           |
| `ridge-lines`     | Ridge Lines        | live-mix            | instrument | 22     | 66,348 B  | 97.7 µs, 3.66 %       | 66.2 µs, 2.48 %            | 0                 | 4           |
| `ring`            | Ring               | live-mix            | modulation | 12     | 21,746 B  | 9.2 µs, 0.35 %        | 7.1 µs, 0.27 %             | 0                 | 4           |
| `ringing-order`   | Ringing Order      | live-mix            | instrument | 21     | 60,010 B  | 42.9 µs, 1.61 %       | 49.2 µs, 1.85 %            | 0                 | 4           |
| `rose-window`     | Rose Window        | live-mix            | instrument | 22     | 53,711 B  | 72.0 µs, 2.70 %       | 56.8 µs, 2.13 %            | 0                 | 4           |
| `rotary`          | Rotary             | live-mix            | modulation | 9      | 16,495 B  | 25.3 µs, 0.95 %       | 27.2 µs, 1.02 %            | 0                 | 4           |
| `sampler`         | Sampler            | live-mix            | instrument | 13     | 27,588 B  | 46.8 µs, 1.76 %       | 30.9 µs, 1.16 %            | 0                 | 24          |
| `saturator`       | Saturator          | kkfonie Tatami      | drive      | 9      | 23,626 B  | 46.1 µs, 1.73 %       | 40.5 µs, 1.52 %            | 39                | 4           |
| `scale-filter`    | Scale Filter       | live-mix            | eq         | 11     | 26,396 B  | 32.5 µs, 1.22 %       | 30.9 µs, 1.16 %            | 9216              | 4           |
| `seasons`         | Seasons            | live-mix            | texture    | 10     | 33,248 B  | 28.9 µs, 1.08 %       | 41.3 µs, 1.55 %            | 0                 | 4           |
| `setting-glass`   | Setting Glass      | live-mix            | instrument | 22     | 47,862 B  | 50.7 µs, 1.90 %       | 52.7 µs, 1.98 %            | 0                 | 4           |
| `shaped-reverb`   | Shaped Reverb      | live-mix            | reverb     | 12     | 34,325 B  | 57.2 µs, 2.15 %       | 35.5 µs, 1.33 %            | 0                 | 6           |
| `shimmer`         | Shimmer            | live-mix            | reverb     | 10     | 26,901 B  | 70.4 µs, 2.64 %       | 39.1 µs, 1.47 %            | 0                 | 4           |
| `shortwave`       | Shortwave          | live-mix            | instrument | 12     | 34,955 B  | 14.3 µs, 0.53 %       | 20.0 µs, 0.75 %            | 0                 | 4           |
| `sift`            | Sift               | live-mix            | texture    | 10     | 27,130 B  | 39.0 µs, 1.46 %       | 50.8 µs, 1.91 %            | 4352              | 4           |
| `sine-shadow`     | Sine Shadow        | live-mix            | texture    | 10     | 54,445 B  | 19.0 µs, 0.71 %       | 19.5 µs, 0.73 %            | 0                 | 4           |
| `singing-sand`    | Singing Sand       | live-mix            | instrument | 21     | 58,057 B  | 133.4 µs, 5.00 %      | 75.3 µs, 2.82 %            | 0                 | 4           |
| `size`            | Size               | live-mix            | pitch      | 9      | 25,645 B  | 24.8 µs, 0.93 %       | 33.6 µs, 1.26 %            | 2304              | 4           |
| `skipping-stone`  | Skipping Stone     | live-mix            | delay      | 10     | 23,593 B  | 8.6 µs, 0.32 %        | 9.4 µs, 0.35 %             | 0                 | 12          |
| `slow-accord`     | Slow Accord        | live-mix            | instrument | 22     | 63,686 B  | 35.3 µs, 1.32 %       | 36.9 µs, 1.39 %            | 0                 | 4           |
| `spectral-blur`   | Spectral Blur      | live-mix            | texture    | 9      | 18,615 B  | 42.8 µs, 1.60 %       | 53.1 µs, 1.99 %            | 2304              | 4           |
| `spiral`          | Spiral             | live-mix            | reverb     | 9      | 36,414 B  | 67.7 µs, 2.54 %       | 69.4 µs, 2.60 %            | 0                 | 4           |
| `spread`          | Spread             | live-mix            | spatial    | 10     | 18,739 B  | 26.7 µs, 1.0 %        | 14.1 µs, 0.53 %            | 0                 | 4           |
| `spring-reverb`   | Spring             | live-mix            | reverb     | 9      | 22,946 B  | 33.2 µs, 1.25 %       | 26.1 µs, 0.98 %            | 0                 | 4           |
| `spun-wire`       | Spun Wire          | live-mix            | instrument | 22     | 50,041 B  | 75.3 µs, 2.82 %       | 89.0 µs, 3.34 %            | 0                 | 4           |
| `staircase`       | Staircase          | live-mix            | instrument | 11     | 28,945 B  | 18.1 µs, 0.68 %       | 34.9 µs, 1.31 %            | 0                 | 4           |
| `standing-water`  | Standing Water     | live-mix            | instrument | 20     | 66,342 B  | 69.1 µs, 2.59 %       | 45.9 µs, 1.72 %            | 0                 | 4           |
| `stereo-detune`   | Stereo Detune      | live-mix            | spatial    | 8      | 25,561 B  | 51.9 µs, 1.95 %       | 28.9 µs, 1.08 %            | 0                 | 4           |
| `still-point`     | Still Point        | live-mix            | instrument | 8      | 26,426 B  | 16.2 µs, 0.61 %       | 20.9 µs, 0.78 %            | 0                 | 4           |
| `stops`           | Stops              | live-mix            | pitch      | 12     | 26,397 B  | 14.3 µs, 0.54 %       | 18.7 µs, 0.70 %            | 4608              | 4           |
| `stretch`         | Stretch            | live-mix            | texture    | 9      | 69,009 B  | 38.0 µs, 1.43 %       | 45.0 µs, 1.69 %            | 0                 | 24          |
| `string-bass`     | String Bass        | live-mix            | instrument | 10     | 27,976 B  | 20.4 µs, 0.77 %       | 6.2 µs, 0.23 %             | 0                 | 4           |
| `string-machine`  | String Machine     | live-mix            | instrument | 10     | 19,113 B  | 31.0 µs, 1.16 %       | 22.4 µs, 0.84 %            | 0                 | 4           |
| `sub-bass`        | Sub Bass           | live-mix            | instrument | 10     | 18,949 B  | 20.4 µs, 0.76 %       | 20.6 µs, 0.77 %            | 0                 | 4           |
| `sustainer`       | Sustain            | live-mix            | texture    | 11     | 41,796 B  | 23.9 µs, 0.90 %       | 23.8 µs, 0.89 %            | 0                 | 4           |
| `swarm-reverb`    | Swarm Reverb       | live-mix            | reverb     | 12     | 28,358 B  | 51.3 µs, 1.93 %       | 31.6 µs, 1.18 %            | 0                 | 4           |
| `swell`           | Swell              | live-mix            | dynamics   | 8      | 4,842 B   | 3.9 µs, 0.15 %        | 5.2 µs, 0.20 %             | 960               | 4           |
| `sympathetic`     | Sympathetic        | kkfonie Sympathetic | reverb     | 7      | 31,992 B  | 19.7 µs, 0.74 %       | 23.1 µs, 0.87 %            | 0                 | 4           |
| `tamer`           | Tamer              | live-mix            | eq         | 6      | 35,182 B  | 46.2 µs, 1.73 %       | 14.2 µs, 0.53 %            | 0                 | 4           |
| `tanpura`         | Tanpura            | live-mix            | instrument | 8      | 30,393 B  | 58.6 µs, 2.20 %       | 55.0 µs, 2.06 %            | 0                 | 4           |
| `tape`            | Tape               | live-mix            | texture    | 10     | 22,263 B  | 45.2 µs, 1.70 %       | 33.7 µs, 1.27 %            | 415               | 4           |
| `tape-echo`       | Tape Echo          | live-mix            | delay      | 10     | 16,147 B  | 19.5 µs, 0.73 %       | 18.3 µs, 0.69 %            | 0                 | 4           |
| `tape-loop`       | Tape Loop          | live-mix            | delay      | 10     | 18,730 B  | 19.3 µs, 0.72 %       | 21.3 µs, 0.80 %            | 0                 | 24          |
| `tape-orchestra`  | Tape Orchestra     | live-mix            | instrument | 12     | 41,483 B  | 28.8 µs, 1.08 %       | 32.8 µs, 1.23 %            | 0                 | 4           |
| `thesis`          | Thesis             | kkfonie Thesis      | instrument | 15     | 36,421 B  | 21.1 µs, 0.79 %       | 19.6 µs, 0.73 %            | 0                 | 4           |
| `tine-piano`      | Tine               | live-mix            | instrument | 11     | 17,742 B  | 76.9 µs, 2.88 %       | 44.9 µs, 1.68 %            | 0                 | 4           |
| `tremolo`         | Tremolo            | live-mix            | modulation | 9      | 12,884 B  | 7.7 µs, 0.29 %        | 8.1 µs, 0.30 %             | 0                 | 4           |
| `turned-time`     | Turned Time        | live-mix            | instrument | 22     | 47,569 B  | 52.0 µs, 1.95 %       | 45.6 µs, 1.71 %            | 0                 | 4           |
| `twin-bars`       | Twin Bars          | live-mix            | instrument | 9      | 25,988 B  | 40.5 µs, 1.52 %       | 18.3 µs, 0.69 %            | 0                 | 4           |
| `undervoice`      | Undervoice         | live-mix            | instrument | 22     | 55,534 B  | 65.2 µs, 2.44 %       | 67.2 µs, 2.52 %            | 0                 | 4           |
| `underwater`      | Underwater         | live-mix            | texture    | 10     | 25,841 B  | 32.0 µs, 1.20 %       | 22.4 µs, 0.84 %            | 0                 | 4           |
| `unsung-voice`    | Unsung Voice       | live-mix            | instrument | 22     | 71,693 B  | 48.5 µs, 1.82 %       | 42.7 µs, 1.60 %            | 0                 | 4           |
| `vessel`          | Vessel             | live-mix            | texture    | 9      | 26,968 B  | 13.9 µs, 0.52 %       | 20.3 µs, 0.76 %            | 0                 | 4           |
| `vintage-digital` | Vintage Digital    | live-mix            | texture    | 8      | 28,499 B  | 71.7 µs, 2.69 %       | 15.5 µs, 0.58 %            | 129               | 4           |
| `vinyl`           | Vinyl              | live-mix            | texture    | 10     | 37,003 B  | 38.0 µs, 1.43 %       | 26.6 µs, 1.00 %            | 0                 | 8           |
| `vowel-reverb`    | Vowel Reverb       | live-mix            | reverb     | 12     | 42,778 B  | 106.1 µs, 3.98 %      | 53.0 µs, 1.99 %            | 0                 | 4           |
| `walking-voices`  | Walking Voices     | live-mix            | instrument | 22     | 74,645 B  | 143.5 µs, 5.38 %      | 42.1 µs, 1.58 %            | 0                 | 4           |
| `warp`            | Warp               | live-mix            | pitch      | 9      | 32,438 B  | 12.9 µs, 0.48 %       | 12.7 µs, 0.48 %            | 4608              | 4           |
| `wavetable`       | Wavetable          | live-mix            | instrument | 12     | 25,229 B  | 48.4 µs, 1.82 %       | 35.9 µs, 1.34 %            | 0                 | 5           |
| `weather`         | Weather            | live-mix            | texture    | 10     | 30,937 B  | 12.0 µs, 0.45 %       | 11.9 µs, 0.45 %            | 0                 | 4           |
| `west-coast`      | West Coast         | live-mix            | instrument | 12     | 31,237 B  | 115.7 µs, 4.34 %      | 8.2 µs, 0.31 %             | 0                 | 4           |
| `wind-harp`       | Wind Harp          | live-mix            | instrument | 12     | 35,654 B  | 17.7 µs, 0.67 %       | 29.2 µs, 1.10 %            | 0                 | 4           |
| `winding-down`    | Winding Down       | live-mix            | modulation | 7      | 15,604 B  | 13.1 µs, 0.49 %       | 17.1 µs, 0.64 %            | 0                 | 4           |
| `wire-lantern`    | Wire Lantern       | live-mix            | instrument | 20     | 61,363 B  | 47.1 µs, 1.77 %       | 46.2 µs, 1.73 %            | 0                 | 4           |
| `zither`          | Zither             | live-mix            | instrument | 13     | 50,006 B  | 50.8 µs, 1.91 %       | 27.9 µs, 1.05 %            | 0                 | 4           |
| `zone-sampler`    | Zone Sampler       | live-mix            | instrument | 7      | 32,368 B  | 48.0 µs, 1.80 %       | 6.5 µs, 0.24 %             | 0                 | 64          |

What the table does not show:

- **`ember`, `bowed-string` and `prepared-piano` are `experimental`**
  (Prepared Piano: see the invented instruments below). Ember's default patch
  costs 2.9 % with eight notes, but unison multiplies it: the Super Saw preset
  (seven unison voices) measures 8.7 % with eight notes. Eight bowed notes
  cost 4.1 %, and the worst case (twelve, with the detuned second string)
  about 6.2 %; with Detune at 0 the same twelve cost 3.4 %.
- **Over the 2 % aim on their default patch, under the flag at their worst
  preset:** `bloom-reverb` (3.3 %; about two thirds of it is the two shared
  `SpectralDrifter`s), `drone` (3.6 %), `grain-synth` (3.4 %), `saturator`
  (2.8 % at 4x oversampling), `lattice` (2.7 %; about 70 % of it is the pitch
  tracker's FFT), `thesis` (2.6 %) and `organ` (2.5 %). The worst preset of
  every other device stays under 2.4 %.
- **The fifteen ambient instruments** (Acoustic Guitar, Aurora, Chamber
  Strings, Chord Harp, Clarinet, Dusk, Flute, Guitar, Handpan, Harp, Horns,
  Ladder Bass, Mallets, Pedal Steel, Tanpura) all stay under 2.1 % in wasm
  with eight notes. Two wasm figures are of notes that have died: Ladder Bass
  is one voice whose default patch is a pluck, and Mallets' bars ring out and
  sleep, so read their native figures (a held drone, sixteen bars rolled).
  Heaviest loads measured natively: all 32 guzheng strings of the Harp with
  bends and full Halo 3.7 %, Chord Harp sweeping six keys over four octaves
  3.4 %, twelve Chamber Strings notes of six players each 3.1 %, eight Horns
  notes of four players with Harmony and Breath 2.8 %.
- **The second ambient round** (Analog Delay to Zither, twenty-one effects
  and four instruments): every one is under the flag. The wasm column is the
  default patch on a tone; the native column is each harness's heaviest
  setting, and some of those are well above the default: Octaves with all
  four voices costs 3.5 to 3.7 % in wasm on chords and 4.6 % on noise (1.8 %
  at its default), Vowel Reverb with the vowel full up and moving 4.0 %
  natively, Re-amp at its heaviest 3.7 %. Pitch Shifter's Chords mode at
  96 kHz with both voices costs 4.1 %. West Coast's wasm figure is of plucks
  that have died; eight held notes at its heaviest cost 3.5 % in wasm (4.3 %
  natively). Sustain analyses once per caught note: up to three blocks of a
  catch cost 6 to 9 % of their time, the rest under 1 %. Low Bitrate (4,096
  samples), Vintage Digital (129) and the two drives (39) report latency.
- **The three kits** (Drum Kit, Glitch Kit, Club Kit) play one-shots, so the
  wasm figure, eight notes held for ten seconds, is of hits that have died and
  a device asleep. Read the native one: a busy bar on every key, played round.
  Before the Drum Kit's noise envelope was flushed its tail ran on subnormals
  and the same bar cost 1.8 %. The Club Kit's bar, in CPU time, costs 0.71 to
  0.99 % natively by character and 0.90 to 1.07 % in wasm, where the Drum
  Kit's costs 0.68 to 0.84 % in wasm on the same notes; a block of it awake
  with nothing sounding costs 0.85 µs, asleep 0.06 µs.
- **The four bass instruments** (Acid Bass, FM Bass, String Bass, Sub Bass)
  are one voice each, but for String Bass, which has four strings. Only Sub
  Bass holds its default patch: the wasm figures of the other three are of
  notes that die inside the ten seconds and a device asleep for the rest, so
  read their native ones (a note held on Acid Bass and FM Bass, eight keys
  over the four strings). Sub Bass at its heaviest (everything up, a key
  every 100 ms) costs 0.9 % natively.
- **The thirteen invented instruments** (Afterglow, Droplets, Feedback,
  Flock, Graft, Ice, Magnet Piano, Overtone, Prepared Piano, Rewind,
  Shortwave, Staircase, Wind Harp) were measured apart from the rest: the
  native column is from the CI job of the pull request that added them (a
  faster core: the Harp read 0.44 % there against the 0.53 % of its row), the
  wasm column is CPU time on a cloud machine (the Harp read 0.70 % there
  against 0.64 %). Eight held notes of the default patch stay under 2.2 % in
  wasm, Graft the dearest. Heaviest loads measured in wasm: Ice far off with
  the shore full and the lake cracking at its full rate 3.8 %, Wind Harp with
  four strings, Ring 20 s and Gust 1 3.0 %, sixteen Afterglow keys 2.8 %,
  Magnet Piano with Hammer and Bright at 1 2.6 %, Rewind with eight keys in an
  8 s swell and Ghost and Shimmer full 2.2 %; the worst preset of each of the
  others costs at most 2.3 %. **Prepared Piano is over the flag when it is
  struck hard and often:** a strike wakes up to 42 partials a key, which go
  to sleep as they die, so its cost follows the playing, not the notes held.
  Eight notes held cost 1.1 %, eight keys struck every second 3.6 to 3.9 %,
  and all twelve voices struck twice a second 6.2 % (2.8 % natively), so it is
  `experimental`.
- **The third ambient round** (Canon, Constellation, Distance, Falling, Fog,
  Generations, Glints, Melt, Orbits, Skipping Stone: ten effects): every one
  is under the flag at every setting its second checker could build. The wasm
  column is that checker's own loop on the default patch, CPU time of the
  process and the lowest of several runs, not the smoke test (Falling's and
  Fog's are wall clock on a quiet machine). Dearest settings in wasm:
  Constellation with skies crossing all the time 2.1 % (1.2 % with twelve
  stars at rest), Falling 1.9 % (1.4 % of CPU time), Generations with five
  controls moved on every block 1.8 %, Canon with four transposed crabs and
  Gap moved on every block 1.6 % (its dearest single block, where two splices
  search at once, takes 4.8 % of its time), Orbits cutting over all the time
  1.5 %, Skipping Stone 1.4 % (2.5 % with First moved on every block), Glints
  1.2 %, Fog 1.3 %, Distance 1.0 %, Melt 0.7 %. At 96 kHz Falling costs
  2.9 %, Glints 2.4 %, Orbits 2.1 %, Fog 1.9 % and Melt 1.5 %. The native
  column is CPU time at the defaults: the second checker's figure for Canon,
  Fog, Melt and Orbits; for the other six, whose checkers had only readings
  from a loaded machine, the lowest of three goes of one loop over each
  device's C API on a held chord (eleven runs of five seconds a go). That loop
  read a third to three quarters of the checkers' figures on the four both
  measured (Fog 0.44 %, Melt 0.47 %, Orbits 0.45 %, Canon 0.37 %), so the
  native column of these ten is rough. Canon, Generations and Orbits keep
  32 MB each for their lines and loops, Skipping Stone 12, Falling 10,
  Constellation and Melt 8. None reports latency.
  The round's second batch (Breath, Currents, Late Vibrato, Murmuration,
  Overtone Singer, Pulses, Ring, Seasons, Underwater, Weather: ten more
  effects) is under the flag too, at every setting its second checkers could
  build. Its wasm column is each checker's own loop at the defaults by CPU
  time, the lowest of several runs (Breath's defaults read 0.24 to 0.28 % and
  Murmuration's 0.73 to 0.88 %; Overtone Singer's figure is its dearest
  reading, both sides gliding, the only one its checker gave). Dearest
  settings in wasm: Seasons in winter with everything up 1.7 % (0.47 % with
  Space at 0 and 0.33 % with Depth at 0, where the room is not run),
  Murmuration with sixteen birds scattered at Range 60 1.4 %, Underwater with
  every knob up and Depth swept on every block 1.1 %, Late Vibrato 0.8 %,
  Weather in a storm with everything up and Pace 4 0.6 to 0.8 %, Ring on its
  diode wave with Second on, a low carrier and Drift 1 0.6 %, Overtone Singer
  0.5 %, Currents with six bands and its filters retuned on every block 0.4 %,
  Pulses and Breath 0.3 %. At 96 kHz Underwater costs 1.6 % at the defaults
  and 2.2 % at its worst; the other nine were not measured there. The native
  column is the second checker's CPU time at the defaults for Late Vibrato,
  Murmuration, Overtone Singer, Pulses, Underwater and Weather, and for
  Currents the builder's figure on a quiet machine, which lies inside its
  checker's 0.54 to 0.67 %. Breath, Ring and Seasons had no figure at the
  defaults from their checkers: theirs is the first batch's loop again, the
  lowest of three goes, which read 0.6 to 0.9 of the figures above on the
  seven it could be held against, so those three are rough and likely low.
  Each of these ten keeps 4 MB, the least there is. Late Vibrato reports 960
  samples of latency at every rate (20 ms at 48 kHz), the room its read point
  sways in, with the dry path delayed alike; the other nine report none.
  The round's third batch, the spectral one (Common Tones, Glimmer, Imprint,
  Prism, Reveal, Scale Filter, Sift, Sine Shadow, Size, Stops, Stretch, Warp:
  twelve more effects, all on the kit's `kit::Stft`), is under the flag in
  the mean at every setting its second checkers could build. Dearest settings
  in wasm at 48 kHz: Sift with everything up 2.3 %, Stretch 1.7 to 2.3 %, Sine
  Shadow following 24 partials of noise 2.1 %, Size 1.9 %, Scale Filter 1.2 to
  1.9 %, Stops with every rank drawn 1.4 to 1.9 %, Warp 1.1 to 1.4 %, Common Tones
  1.1 %, Prism 0.95 %, Imprint 0.8 %, Reveal 0.7 %, Glimmer 0.45 % (0.6 %
  with Grain turned all the time). At 96 kHz Sift costs 4.5 % (by wall clock
  on a loaded machine), Stretch 3.0 to 4.5 %, Sine Shadow 1.3 % at the
  defaults and 3.5 % at its worst, Stops 2.3 to 2.8 %, Scale Filter 2.2 to
  2.3 % natively (2.8 to 4.2 % with a knob moved on every block), Reveal 1.4
  to 1.7 % and Glimmer 0.85 % (1.5 % with Grain turning); the other five were
  not measured there.
  **The mean is not the whole cost of a spectral device.** Its work comes a
  frame at a time, and its dearest block is the one in which the kit's
  forward and inverse transforms fall together, so the worst block is several
  times the mean. Four of the twelve pass 5 % of a block at 48 kHz or 10 % at
  96 kHz in that block: Stretch (141 to 169 µs of the block's 2,667 at its
  default window, 5.3 to 6.3 %; 258 to 386 µs, 10 to 14 %, at Very long; at
  96 kHz 239 to 349 µs of 1,333, 18 to 26 %), Scale Filter (270 to 277 µs,
  10 %, and 16 to 25 % while a knob is turned, since the mask is worked out
  again in that block; at 96 kHz 249 to 263 µs, 19 to 20 %, once 33 %, and 29
  to 49 % with a knob turning), Sift (145 to 356 µs, 5.4 to 13.3 %, by wall
  clock on a loaded machine) and Warp (139 to 177 µs, 5.2 to 6.6 %, at the
  95th percentile under its heaviest load, up to 239 µs at the 99th). The other eight stay under:
  Size 3.1 % at the defaults and 4.5 % at its worst, Stops 4.0 to 4.3 % with
  every rank drawn (5.8 to 8.3 % at 96 kHz), Common Tones about 4.1 %, Sine
  Shadow 1.3 % at the defaults and 3.7 % at its worst (2.8 and 6.4 % at
  96 kHz), Imprint 3.4 % in 99 blocks of 100, Reveal 1.9 to 2.5 % (3.8 to
  4.8 % at 96 kHz), Prism 1.3 % (natively, its builder's figure), Glimmer 0.8
  to 0.9 % (2.2 % at 96 kHz with Grain turning). The kit already works the
  right side's frames half a hop after the left's. Within a side the two
  transforms of a frame still land in one block: splitting them half a hop
  apart would about halve the worst block, and it has not been done.
  The wasm column of these twelve is each checker's own loop at the defaults
  by CPU time (Sift's is wall clock on a loaded machine; Prism's is its
  dearest setting, the only one its checker gave; Scale Filter's and
  Stretch's are the lowest of the range read). The native column is the
  second checker's figure at the defaults for Imprint, Reveal, Scale Filter,
  Stops and Warp, the middle of the checker's 0.6 to 0.8 % for Common Tones,
  the lowest of the checker's 0.78 to 1.04 % at the dearest setting for
  Prism, the lowest of the 19 to 26 µs its checker read on a loaded machine
  for Sine Shadow, and the builder's lowest figure for Glimmer, Sift, Size
  and Stretch, whose checkers gave none at the defaults: so the native column
  of these twelve is rough. Stretch keeps 24 MB for its memory of what was
  played, Prism 16, Common Tones 8 and the other nine 4. Ten report latency,
  the frames they work in, as the same count of samples at every rate: Scale
  Filter 9,216 samples (192 ms at 48 kHz), Common Tones, Stops and Warp 4,608
  (96 ms), Sift 4,352 (91 ms), and Glimmer, Imprint, Prism, Reveal and Size
  2,304 (48 ms). A host that does not compensate will hear them late. Sine
  Shadow and Stretch report none: what they make is added behind the sound as
  played, which passes without delay.
  The round's fourth batch (Around, Bowls, Haze, Howl, Lift, Spiral, Spread,
  Vessel: eight more effects, forty in the round) is under the flag at every
  setting its second checkers could build. Dearest settings in wasm at 48 kHz,
  by CPU time: Haze with Haze, Octave, Blur, Feed and Decay at the top 2.7 %
  (2.2 % at the defaults, 59.7 µs, so it is over the 2 % aim on its default
  patch), Spiral with six voices under the widest bell, Climb at its end, Blur
  1, Size 1 and Decay 60 1.9 to 2.1 % for an input the same on both sides and
  2.7 to 3.2 % for one whose sides differ (the side has a tail of its own
  then), Bowls with twelve bowls, everything up and Root thrown every
  second, so that the old bowls ring out beside the new, 1.8 % (1.1 % without
  the changes of key), Howl 1.3 to 1.7 % (the machine's load moved it more
  than the settings did), Vessel with a change of Body every 60 ms and every
  knob of the body gliding 1.6 %, Spread with all ten controls moved on every
  block 0.8 % (0.74 % with everything up), Around on Wander with everything up
  0.3 to 0.4 %, Lift 0.3 %. At 96 kHz Bowls costs 2.0 % at the defaults, 2.8 %
  with twelve bowls and everything up and 4.5 % with the changes of key as
  well, and Vessel 1.4 % at the defaults and 2.9 % at its worst; the other six
  were not measured there. The wasm column of these eight is each checker's
  own loop at the defaults by CPU time (Spiral's and Howl's are the lowest of
  the range read; Around's is its dearest setting, the lowest of the range
  read there, the only one its checker gave). The native column is the second
  checker's figure at the defaults for Bowls, Haze, Howl, Lift and Vessel, a
  line of the native harness on a loaded machine for Spiral, the lowest of the
  checker's 1.0 to 1.3 % for Spread, and for Around the lowest of the 6.8 to
  8.8 µs read at its dearest setting. Haze, Spiral, Spread and Bowls read
  dearer natively than in wasm, which says more of the load on the machine
  than of the devices: the native column of these eight is rough. Each of the
  eight keeps 4 MB. Lift reports 288 samples of latency at every rate (6 ms at
  48 kHz), the look-ahead that lets a lift be gone before a loud note lands,
  and it is there at every setting, Mix 0 included; the other seven report
  none.
- **The nine beat and breath devices** (Band Pulse, Binaural, Breath Pacer,
  Coloured Noise, Ear Shift, Isochronic, Still Point, Twin Bars, Winding
  Down) were measured apart from the rest, by CPU time on a shared cloud
  machine, so read them against each other more than against the rows
  above. The native column is the first load each harness prints: eight keys
  with Cross and the bed on Binaural, eight keys of tone and noise on
  Isochronic, eight keys on Breath Pacer and on Still Point, one key at the
  defaults on Coloured Noise, sixteen keys ringing on Twin Bars, and the
  three effects as they start. The wasm column is the smoke test's load
  (eight notes held, or a 330 Hz tone) for ten seconds, the best of three
  runs. All nine are under the flag, and under the 2 % aim on their default
  patch. Twin Bars' wasm figure is of bars that have rung down (Decay is 6 s
  and the run eleven), so read its native one. Heavier loads the harnesses
  print natively: Coloured Noise with ten keys and Tint 1.97 %, Ear Shift
  with Low and High moved on every block 1.37 %, Band Pulse at Rate 40 with
  both edges moved on every block 0.70 %, Winding Down with five layers at
  Rate 8 and the ears apart 0.59 %; Twin Bars with Beat moved on every block
  read 2.23 % by the wall clock in a run where its sixteen keys read 2.04 %
  by the wall clock and 1.52 % by CPU time. At 96 kHz Breath Pacer costs
  2.58 %, Isochronic 2.20 %, Ear Shift 1.86 %, Binaural 1.57 %, Still Point
  1.14 to 1.21 % and Band Pulse 0.94 %. Each keeps 4 MB and reports no
  latency.
- **The horn, the wheel, the bells, the silent keys and the bridge** (Buzzing
  Bridge, Hand Horn, Silent Keys, Tierce Bells, Wheel and Dog) were measured
  apart from the rest, on a shared cloud machine, so read them against each
  other more than against the rows above. The native column is the load each
  harness prints: twelve bells struck at once, six horns at once, Wheel and
  Dog as it starts with its keys down, eight strings of twelve partials under
  noise by CPU time, and Buzzing Bridge on Grazing. Its other models cost
  2.11 % (Membrane), 2.10 % (Paper), 1.92 % (Leather) and 1.10 % (Shell). The
  wasm column is the smoke test's load (eight notes held, or a 330 Hz tone)
  for ten seconds, the best of three runs. All five are under the flag.
  Wheel and Dog and Buzzing Bridge are near the 2 % aim on their default
  patch. The checkers' own loops by CPU time read, dearest settings in wasm:
  Tierce Bells 4.1 to 4.4 %, Hand Horn 1.4 to 2.0 %, Wheel and Dog 1.9 to
  2.4 %, Silent Keys 1.0 to 2.1 %, Buzzing Bridge 2.1 to 2.35 % and 4.05 % at
  96 kHz. Each keeps 4 MB and reports no latency.
- **The twenty-five instruments from Walking Voices to Singing Sand**
  (Bent Blade, Bronze Vowels, Chord Clock, Climbing Gong, Clock Room, Closed Eyes, Common Air, Deep Roots, Dry Brush, Flame Organ, Night Drum, Returning Wave, Ridge Lines, Ringing Order, Rose Window, Setting Glass, Singing Sand, Slow Accord, Spun Wire, Standing Water, Turned Time, Undervoice, Unsung Voice, Walking Voices, Wire Lantern) were measured in one run after the
  others were built, on a shared cloud machine, so read them against each
  other more than against the rows above. The native column is the first load
  each harness prints, eight keys held for most; the wasm column is the smoke
  test's load (eight notes held) for ten seconds, once. Wall clock, both. Each
  reports no latency.
- **Memory** is the module's fixed linear memory (`memoryMb`), which holds the
  delay and sample buffers: 20 to 24 MB for the long loops and the sampler,
  64 MB for the zone sampler's pool of sounds ([zone-sampler.md](./zone-sampler.md)).
- **Levels.** One note at velocity 0.8 peaks between -16 and -22 dBFS on the
  default patch of every instrument here, and ten notes at full velocity stay
  under 0 dBFS. `felt-piano` predates this convention and is about 15 dB
  hotter.

### Kit follow-ups

Building these devices on `cpp/kit` turned up the same gaps several times. None blocks a device (each one works around it locally and says so in a comment), but each is a candidate for the kit before the next batch:

- **Mix and pan.** `kit::equal_power(1)` leaves the dry gain at about -4e-8 instead of 0, so devices that promise exact silence at full wet force it to zero; it also calls `sin` and `cos` on every call, so several devices cache its result.
- **LFOs.** `kit::Lfo` keeps a `float` phase, which is coarse near 0.01 Hz, and has no rising saw. Flanger and phaser share a local `mod_lfo.h` (six shapes, `double` phase) that belongs in the kit.
- **Smoothing and sleep.** `kit::Smoother` at 5 ms is too fast for delay times, has no cheap path once settled, and keeps ramping while a device sleeps. `kit::IdleGate` has a fixed, block-quantised hold and no wake hook; delays and loops need a hold that follows a setting.
- **Oversampling.** `kit::Halfband2x` lets its transition band fold just under Nyquist (18.5 to 22 kHz at 44.1 kHz), has no short second stage for 4x and no decimate-only mode with whole-sample latency.
- **FFT.** A real-input transform would cut Lattice's pitch tracker (about 70 % of its cost) and the STFT devices.
- **Delay lines.** `kit::DelayLine` is power-of-two only and reads at a `float` position; long loops need a ring with `double` positions (tape loop and reverse delay each carry one), and high-Q waveguides have to compensate for the Hermite read's loss.
- **Grains and samples.** `kit::GrainPool` has no per-voice ownership and reads one channel at a time. `kit::SampleStore::commit` scans every frame (3.5 ms for 31 s of stereo) and does not expose its channel count.
- **Small helpers that got copied.** An anti-aliased waveshaper (rotary, tape), a three-multiply band-pass (drone, atmosphere), per-octave band-limited tables (wavetable, drone), a splice-search pitch shifter (shimmer), a seed hash so two generators seeded in sequence do not correlate (drone, atmosphere).
- **Test kit.** It lacks a power spectrum, a spectral centroid, a fast narrow-band level and pitch measure and an aliasing measure, so harnesses carry their own; `dominant_frequency` takes seconds per call; `check_instrument` has no block-size check.
- **Generator and smoke test.** `latencySamples` cannot vary with the sample rate; a class constant named like a parameter (`kPartials`) silently shadows the generated enum; the smoke test's cost is wall-clock and swings under load.

Building the fifteen ambient instruments added to the list:

- **Oscillators.** `kit::BlepOsc` cannot give a saw, a pulse and a sub octave from one phase, and its two-sample correction leaves fold-back near -40 dB at C6 with the filters open. Dusk, Aurora, Ladder Bass and Chord Harp each carry their own oscillator (a four-sample PolyBLEP, a closed-form band-limited pulse).
- **A driven pipe.** Flute, Clarinet and Horns each carry a `driven_pipe.h` (a closed-form harmonic series whose brightness follows breath pressure, with noise through a comb); the three were written apart and want to be one kit block.
- **A resonator bank.** Chamber Strings (`body.h`), both guitars, Harp and Tanpura each build a bank of fixed body resonances by hand.
- **Plucked strings.** `kit::PluckedString` cannot make the top of a note die more than about `(high_hz / f0)²` faster than its fundamental, so above about 900 Hz Harp and Guitar set the high decay nearer the fundamental; its pluck comb is whole-sample; and a line too short for the lowest note at the host's rate plays sharp without saying so (`lowest_hz` is there to be asked).
- **Voices.** Two faults found here are likely in older instruments and were not checked there: a voice whose `level()` is stale until the next control tick is stolen by the second note of a chord (Bells), and a key struck twice inside a steal fade can leave a voice sounding (Bow, Bells). The same goes for smoothers that keep gliding from before a sleep.
- **Test kit and smoke test.** Every harness carries its own narrow-band level, fine pitch and spectrum helpers; `max_step` does not see a click under a bright tone; the smoke test times a voice that has gone to sleep when the default patch decays; and conformance has no check for a key struck again in phase, which piles a modal note up.

Building the twenty-one effects and four instruments of the second ambient round added:

- **Bad input.** `take_input` hands on whatever the host wrote, and `check_effect` never feeds a bad sample. One not-a-number sample lodged in a filter or a feedback loop of most of the new effects until each was given a guard on entry (not a number becomes silence, an absurd value is held to a bound), with a harness check. The guard belongs in `take_input` and the check in `check_effect`; older devices have neither (`tape-echo` still sticks on a NaN).
- **Reading between samples.** There is no windowed-sinc read: Vinyl (`sinc_read.h`), Echo Memory (`memory.h`) and Stereo Detune (`SpliceShifter.h`) each wrote one. The splice-search shifter and the stereo ring of any length now each exist three times.
- **Filters and transforms.** No Butterworth cascade (Radio's `radio_parts.h`), no bank of state-variable filters with shared coefficients and no fast dB-to-gain (Vowel Reverb's `vowels.h`), no short halfband (Octaves' `Halfband.h`), no MDCT and no FFT of a size chosen at run time (Low Bitrate's `mdct.h`).
- **Noise.** `kit::Noise::seed` does not reset the pink filter's state, so a second `init` is not the same sound as the first; Outdoors rebuilds its voices instead.
- **Sleep.** `kit::IdleGate::asleep()` with a short hold can read true after one silent 2,048-frame block at a low sample rate. A noise bed that has to outlast the gaps of slow playing (Vinyl, Radio, Noise Floor: fourteen seconds, then a fade) keeps its own timer; the gate's hold is fixed.
- **Test kit.** `check_instrument` still has no block-size check, and Zither's output depended on the host's block size while strings were being stolen until the second worker's own render showed it.

Building the Club Kit added:

- **Oscillators.** `kit::BlepOsc::pulse` (`cpp/kit/osc.h`) puts out 2.0 where it should be near 0 when the phase is one step of a float under the width: 3 of 80 million samples. The Drum Kit's hats use it; the Club Kit carries a pulse of its own, which has no such sample and costs less.
- **Denormals.** `flush_denormal` (`cpp/common/dsp_util.h`) compiles to a branch on the sign of the signal, which mispredicts on noise. On `kit::Svf` the Club Kit's busy bar costs 1.37 to 1.71 % natively, against 0.71 to 0.99 % with its own filter ticks, which give the same samples. Written with `std::fabs` in a scratch copy it brought the bar on `kit::Svf` from 1.7 % to 0.93 %, and the Drum Kit's from 1.05 % to 0.59 %.
- **Tails.** Nothing a device reports says how long it rings, so a renderer has to know that a crash can take a minute.

### The second ambient round: what measurement says is weak

None of these twenty-five has been listened to. Each was built by one worker and checked by a second, who rebuilt it, rendered every preset on played material, swept and jumped every control while sounding and fed it broken samples. What that left open, device by device, so the first listen knows where to go:

| Device            | Weak or unproven                                                                                                                                                                                                                                      | Listen first                                                                                   |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `octaves`         | Dense or bright chords come out rougher than single notes (one up: 26 dB clean in the middle, 13 dB at worst); a held note's octave drops for a moment when another note enters a few semitones away; a low legato step of a tone answers weakly      | An arpeggio over held notes; the first tenth of a second of a struck chord; a low legato line  |
| `pitch-shifter`   | The default mode, Chords, answers 193 ms late, so on plucks the shifted voice can read as an echo; Smooth wavers on chords; low attacks smear                                                                                                         | A piano through the default; a note struck over a held pad                                     |
| `stereo-detune`   | At Mix 1 a stereo source loses its side (the copies come from the mono sum); a level hold stops chords sagging and leaves stray tones 37 dB down                                                                                                      | A soft held chord and one held note at the default, for a copy fading out and back on one side |
| `half-speed`      | Wet peaks run up to 3.4 dB over the dry peak where slowed notes overlap                                                                                                                                                                               | "Smooth octave" on a phrase                                                                    |
| `analog-drive`    | Auto Gain is a fixed curve: a quiet pad gets louder as Drive rises                                                                                                                                                                                    | A quiet pad with Drive turned up                                                               |
| `re-amp`          | Part-way Mix notches near 3 kHz (dry against the speaker's phase); the far presets are wide (the mono sum is 3 dB down); a held pure tone far away fades slowly by 9 dB or more                                                                       | Held single notes on "Down the hall"                                                           |
| `vintage-digital` | Part-way Mix dips at 0.44 of Rate; Jitter near 1 hisses                                                                                                                                                                                               | "Dusty"                                                                                        |
| `low-bitrate`     | Residue is spiky on struck notes; the default is subtle on a dull pad; 4,096 samples of latency                                                                                                                                                       | Residue on a pad, then on a piano                                                              |
| `vinyl`           | The crackle's voicing                                                                                                                                                                                                                                 | The default on sparse notes: does the surface sit right through the gaps                       |
| `radio`           | Output is mono; on "Far station" the music is under the static about half the time, by design; the bed builds over the first slow notes                                                                                                               | "Far station"; Sideband between notes                                                          |
| `noise-floor`     | Vinyl and Static were re-voiced with a ceiling on their ticks and may be too woolly                                                                                                                                                                   | "Old record", "Radio static"                                                                   |
| `glitch`          | Level depends on what an event lands on (0.8 to 2.4 dB down at Chance 0.6)                                                                                                                                                                            | Soft stumbles on a pad                                                                         |
| `micro-looper`    | Double speed folds back on very bright held material; a loop shorter than about fifty periods of the note can land off phase                                                                                                                          | A held note through the default, for a dip where the loop joins                                |
| `cascade`         | A held tone whose period divides Time piles up to +10 dB in Drone with many repeats                                                                                                                                                                   | "Long drone" on one held note                                                                  |
| `echo-memory`     | The echo leans left by 1 to 1.5 dB at the default Spread (the first repeat lands left)                                                                                                                                                                | The default on a mono source                                                                   |
| `sustainer`       | A note under about -37 dBFS is not caught at the default Sensitivity; a note with vibrato is held at the pitch of the instant it was caught; a catch made while the last chord still fades keeps a ghost of it; the default sits 2 to 2.6 dB over dry | A bowed or sung note with vibrato; a slow pad swell; a fast run into a chord                   |
| `pad-follower`    | The pad is sines with a section's movement, so it may read as an organ with chorus; on a sustained source the dry sound and the pad beat slowly                                                                                                       | An organ or synth chord held at the default; lower Ensemble if it swims                        |
| `analog-delay`    | The compander softens the attack of each repeat; "Runaway" never ends; a clock whine 62 dB down at the longest time with Age at 1                                                                                                                     | Plucked notes through the default                                                              |
| `shaped-reverb`   | A held pure tone sits on the comb of the taps                                                                                                                                                                                                         | Gate and Reverse on single struck notes                                                        |
| `vowel-reverb`    | The formant table is Bennett and Rodet's of 1989; presets heavy on the vowel wander 1.4 to 2.4 dB on a steady chord; a slow balance trim on the wet side is unheard                                                                                   | A held pad chord at the default; a hard-panned source                                          |
| `swarm-reverb`    | Each note sits a little left or right (-2.4 to +1.4 dB over a phrase) and at its own level: the comb of fourteen taps; above Modulation 0.5 held notes swell and fade                                                                                 | Single held notes up the keyboard at the default                                               |
| `tape-orchestra`  | A leveller takes most of the pumping out of held keys (1.1 to 2.9 dB left); keys above 4 kHz alias 54 to 60 dB down; horns and choir speak slowly                                                                                                     | One high choir, reed or flute key held for twenty seconds                                      |
| `west-coast`      | Plucks are peaky (crest 19 dB) and nearly mono; aliasing 50 dB down in the worst corner                                                                                                                                                               | The default pluck; "Slow bloom"                                                                |
| `zither`          | No stiffness, so partials are exactly harmonic; the finger and body detail is subtle; ten loud keys reach the limiter on three presets                                                                                                                | A strummed chord on the chord zither presets                                                   |
| `zone-sampler`    | Nobody has listened to it; not loaded with an instrument another tool made; the previews play three built-in tones, so its bank presets are untried on real instruments                                                                               | A loop's crossfade on a real recording; keys between two zones; a steal at 48 voices           |
| `outdoors`        | Birds are whistled syllables and frogs a formant buzz, so both may read as synthetic                                                                                                                                                                  | Birds, the frog buzz, the near crack of thunder                                                |

### The third ambient round: what measurement says is weak

None of these forty has been listened to. Each was built by one worker and checked by a second, who rebuilt it, rendered every preset on played material, moved every control while sounding, fed it broken samples and measured what the builder had said was weak; where the two disagree the second is given here. What that left open, effect by effect, the round's first batch, then its second, then its third, the spectral one, then its fourth, so the first listen knows where to go:

| Device            | Weak or unproven                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | Listen first                                                                                                                                                                                                                              |
| ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `constellation`   | A held pure tone through the dry sound and the echoes swings by many dB as they line up and cancel (default: the quietest quarter second 15 dB under, the loudest 7 dB over; "Centre dust" 27 dB under at its worst), a chord of many partials within 2 dB; Again at the top with Tone open sits 2.9 dB over on held noise; every echo passes a pair of all-pass chains, so the shape of a drum's first milliseconds is not the shape that went in; the presets heavy on Again are quiet on a short phrase ("Endless sky" 3.1 LU under)                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | A held organ note or sine pad through the default and "Centre dust"; a snare through "Wide pair" and "Close flicker"                                                                                                                      |
| `skipping-stone`  | Drop gives each skip its own pitch, so the skips of a held note beat ("Sinking away" on a pure tone: the skips swing 14 dB under to 5 dB over about 1.5 times a second) and a sharp attack lands up to 30 ms early or late; an even throw combs a held tone (14 dB under to 3 over by frequency); Ripple's rings repeat every 33 ms in their last tenth; the skips are mono; "Long way out" takes about three minutes to fall 60 dB; the top third of Loss does little                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Held notes through "Falling steps", "Endless descent" and "Sinking away"                                                                                                                                                                  |
| `orbits`          | A level hold on the old layers is level-true by measurement and unheard: for a fifth of a second after playing stops the old layers are still pressed (up to 10 dB when the playing was in time with the loop), and nonstop playing at Feedback over 0.7 presses them about 3 dB a pass; loops that have not yet slid apart add (five loops at Offset 0.1 % come back 7 dB hot at the first return; "Pulse pair" 3.5 LU over on a held chord); a held pure tone breathes as the loops phase; Feedback at 1 keeps an offset it was given; the default rings for 227 s                                                                                                                                                                                                                                                                                                                                                                                                                                        | "Never fades", and the default with a figure played in time with the 2 s loop; a struck note over a full loop                                                                                                                             |
| `generations`     | The level hold in the loop was rewritten by the second checker and is unheard; the first loops after playing stops fall 2 to 7 dB faster than Keep says; dense playing at a high Keep meets the ceiling ("Long patience"); Width up loses to the mono sum as a loop ages (8.7 dB under by the thirty-second pass); Length moved while sounding repeats or cuts a slice; "Tones alone" sits 3.5 LU over                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Playing over an old loop at the default and on "Room tone hangs"; the first seconds after stopping; the mono sum                                                                                                                          |
| `melt`            | With Sag at 0 a single held pure tone sits 5 to 7 dB under its mean at times ("Still halo"; 12 dB with Hold at 20 s), and the level hold dips on that preset; a held pure tone against its own sliding tail beats by 3 to 9 dB; Dim at 0 still darkens the very top; the lower half of Size changes little                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | The default on a piano: is 30 cents a second plain enough; held notes on "Still halo"; "Sudden slump"                                                                                                                                     |
| `falling`         | Very bright sound bent far down loses its top (a 16 kHz tone at Fall -24 comes back 12.7 dB under), and rising grains start duller, both from the guard against aliasing; Again at 0.95 on full-scale input peaks at twice full scale; the top of Density does nothing at long Sizes (sixteen grains at once is the most); the display shows two grains a reading                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | A held chord through "Sinking drone", "Stairs down" and "Deep well", for the level hold; "Rising mist" on bright material; cymbals at Fall -24                                                                                            |
| `glints`          | On a pure sustained sound the sparks stand up to 6 dB over its peak, and all wet with Sparkle over 0.6 they peak 8 dB over the input; how Follow weighs loudness against brightness is untuned; the Overtones lie between the keys (the fifth harmonic 14 cents flat, the seventh 31), as the description says                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | The default on a flute or a sine pad                                                                                                                                                                                                      |
| `fog`             | Mix near the middle cancels held notes at some pitches, so the presets keep to the ends, and the three at Mix 0.2 ("Thin veil", "Bright haze", "Upper glow") are doubted; Width, rebuilt in a third pass after the bank's chains showed it rising and falling along the knob, now turns the right side against the left by one angle at every pitch (65 degrees at 1), so the sides top out 3.8 dB under the middle and a held key loses at most 1.6 dB in mono; the ladder of all-passes that does it holds the lows back a few milliseconds and is unheard; under Mix 1 the dry sound against the cloud can still take a note down in mono ("Morning mist" 4.9 dB under at its worst key); Size moved bends the pitch and can let a tone out at three times its level; Soften also softens slow deep beats; Drift at 1 wavers high notes by up to 2.6 dB at 8 kHz                                                                                                                                         | A bright held pad through "Soft cloud" and "Deep fog"; a low held chord with Soften at 1; the three Mix 0.2 presets against bypass                                                                                                        |
| `distance`        | The room, rebuilt by the second checker as nested all-passes to take the ringing notes out, is unheard, and so is its drawing in with the source, added in a third pass after the bank's chains showed far reading wider than near (now 6.5 dB narrower at 32 m at Width 0.5, 14 dB at Width 1); at the default, where the direct sound and the room are equally loud, one held pure tone sits up to 11 dB under at its worst pitch while the source stands still (7 dB with the default's walk), and "Through fog" folds a single held note up to 16 dB under in mono where a chord loses half a dB; Level is a model of the power of pink noise, so the presets land 2.0 LU under to 1.4 over on a played phrase; the room's first return is prompt in a small room with a long Decay; Decay turned near its foot bends what is ringing; the fastest walks were not measured for their sound ("Restless" bends up to 352 cents)                                                                           | A click, then a held chord, through "Far shore", "Lost in the hall" and "Stone stairwell"; the default against bypass (1.5 LU under the dry on a played phrase), and one held note through it in mono                                     |
| `canon`           | A single line through a transposed follower is clean (55 dB down), a dense chord is not (8 to 19 dB of its power beside the partials, which no two-head splice betters); a level hold on the round, new in the last pass and unheard, stays turned down for a lap and a quarter after a loud held sound and moves with the playing at the shortest gaps; the first lap after a held chord falls by 0.75 where Round says 0.85; unison followers comb a held chord, so its level follows the pitch (0.5 to 4.5 dB over at the default); a crab's join moves a pad by 1.8 dB, a transposed crab is 6 to 24 ms late, and its gaps are counted from the first note after a rest, so playing that never rests is cut where it falls; "Endless round" is 48 dB down 55 s after the playing                                                                                                                                                                                                                        | A loud chord held through "Endless round" and let go, then a quiet line after a short rest; struck notes through "Octave shadow" and "Triad from one line"; a held full chord through "Canon at the fifth"; a phrase through "Crab canon" |
| `currents`        | Full Depth can push a dense sound over what came in (3.9 dB overall, 6.5 dB on one side with Focus at 0), and past Depth 0.6 the whole grows quieter (1.5 dB at Depth 1); the deep presets dip a dense sound ("Undertow" 7.6 dB under, "Deep swell" 6.7); "Flutter" is still a 12.6 Hz tremor on its top band; "Glass notes" and "One slow wheel" move a note that lies between two bands by only 2.0 and 3.1 dB; a single held note dips at its worst quarter second by 15.7 dB through "Breaking waves", 13.4 dB through "Breathing" and 5.9 dB at the default; fed the bank's phrase at -1 dBFS "Flutter" alone peaks over full scale (1.2 dB over)                                                                                                                                                                                                                                                                                                                                                      | The default on a held pad; the dips of "Deep swell" and "Undertow"; "Flutter"; Depth from 0.6 to 1; Depth 1 with Focus 0 into a limiter                                                                                                   |
| `breath`          | On a held chord the default averages 2.9 dB under the dry sound; the breath noise at the default Air is a trace (28 dB under) and the widening is gentle; the bottom 15 % of Colour does under 0.4 dB; the cycle is a free clock, so a preset's preview begins full and a note played after silence can land in the Rest; "Gasp", "Panting", "Deep water" and "Long held breath" are doubted, and Vary on the long presets                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | The default on a held pad, then switched on over a channel that is sounding; Air at the default and "Only the air"; single piano notes through "Tide" and "Opening wide"; a note played into silence while the breath rests               |
| `weather`         | Voice and Force at 1 make the weather louder than the playing (5 to 7 dB over); with Linger at 10 s the weather stands alone after the playing stops (peaks to -7 dBFS on "Breakers" and "Hail on glass") and is up to 15 dB over a dying tail; Storm with Force 1, Exposure 1 and Calm 0 sits 8 to 9 dB down; rain ticks at Voice 1 and Force 1 peak at -2.2 dBFS; two devices set alike are the same weather, gust for gust; a gated loudness figure reads it too low, because its own sound fills the gaps between the notes: "Breezy day" reads 1.1 LU under at Voice 0.4 and 2.4 LU under at Voice 0.8 while its ungated level goes from 0.8 dB under to 0.1 dB under, and "Gale" reads 4.2 LU under at 1.7 dB under ungated; "Far thunder", with Linger at 30 s, stands 15.3 dB under the playing's loudest second 19 s after the playing has stopped, where 6 s after it stood 17.0 dB under                                                                                                         | "Breezy day" on a pad; the whistle of "Whistling gap"; the ducking of "Downpour"; "Storm front" for headroom; the seconds after the playing stops                                                                                         |
| `underwater`      | The bubbles are not tuned to the playing (339 to 4932 Hz); Mix is shallower water, not a parallel blend ("Half in"); Mix thrown to 0 with Waver up bends the pitch by up to 45 cents for up to 1.2 s; soft piano notes under a pad mostly send no bubbles up; full Pressure on a dense low chord rides its beats; "Sea floor" is 5.0 dB down on loud material; the deep presets take the top notes away while the bank's quiet phrase reads louder than dry: "Deep water" 1.7 LU over with a held A5 17.0 dB down, "Far below" 1.5 LU over and 24.1 dB down, "Sea floor" 2.0 LU over and 32.7 dB down                                                                                                                                                                                                                                                                                                                                                                                                       | The bubbles of "Diver", "Fizz" and "Big slow bubbles", then of the default; "Half in" against bypass                                                                                                                                      |
| `pulses`          | The make-up gain is worked out from the settings, not from the sound: pulses peak up to 4 dB over the input at sparse settings, while "Bright sparks", "Sparse signals", "Loose stitches" and "Wide weave" sit 2.2 to 2.9 LU under; Drift turned to zero drops what the second gate had gained; the display never comes to rest; "Flutter", "Hard chop" and "Bright sparks" are doubted; fed the bank's phrase at -1 dBFS, 10 of the 16 presets peak over full scale, the default among them (0.4 dB over; "Bright sparks" 1.7), and Floor 0.7 with Accent 0.6 brings the default 0.9 dB under; "Left then right" folded to mono loses 4.2 dB of a held note on average and 7.1 dB at worst (its side is 2.2 dB under its middle)                                                                                                                                                                                                                                                                           | Whether the default, which moves the level by 7.5 dB, is alive enough; the level from preset to preset; the hardest Edge on a low drone; Steps or Fill changed in the middle of a pulse; whether Shade does enough                        |
| `overtone-singer` | The ceiling that holds the level follows the input in 20 ms, so on a dense chord it adds products of its own (25 to 31 dB under the partials of a held Am7); over a full drone the sung harmonic stands out less than it might (13.8 dB over at Focus 0.6, 4.9 dB at Focus 0), and Drone is the lever, not Focus; "Vowel colour", "Slow wander", "Low chant" and "Faint melody" lie close to the dry phrase and may be hard to tell from bypass; a held Focus 1 with Drone at 0 rings on for up to half a second; fed the bank's phrase at -1 dBFS, four presets with all the Drone peak 0.1 to 0.2 dB over full scale, the default among them ("Overtone melody", "Vowel colour", "Bugle call", "One held note"), and Drone at 0.9 brings the default 0.8 dB under                                                                                                                                                                                                                                         | The default on a held pad: is the melody clear with Drone at 1; a dense chord at high Focus; "Running scale" and "Bird calls" after a loud note; a loud hit over a quiet pad                                                              |
| `ring`            | With Mix near the middle the peak stands 2 to 4.2 dB over the dry sound's (rms within 0.6 dB); between 4 and 16 Hz, where the tremolo's law and the ring's are blended, the level goes up to 0.8 dB over, and slow presets sit lower ("Slow pulse" 1.8 LU under with its Mix at 0.2, a pulse that dips 4.4 dB; at Mix 0.5, a pulse down to silence, it read 4.4 LU under); "in key" is the carrier only: the sums and differences are near harmonics of the root, not notes of the scale; a sum of roughness stood in for an ear; "Tin box" and "Metal voice" are clangs kept on purpose; fed the bank's phrase at -1 dBFS, 12 of the 16 presets peak over full scale, the default among them ("Bell on the root" 0.7 dB over, "Gong" 3.4, "Glass bells" 3.7), and Low Cut at 400 Hz brings the default 0.6 dB under; "Side to side" has as much side as middle (0.2 dB apart), and a held note through it folded to mono is 4.0 dB down on average and 10.2 dB at worst, through "Under water" 3.4 and 8.7 | "Bell on the root" on a held chord with a third in it; "Dark bell" and "Fifth halo"; "Gong"; "Wide drone" on low notes; Frequency swept through 4 to 16 Hz with Mix at half; Octave jumped by several octaves                             |
| `late-vibrato`    | What counts as a new note is the open question: a melody 9 dB under a held chord is mostly not taken as new, so the chord goes on swaying; the default is patient and shows nothing on a busy phrase; the way home after a new note is a falling bend of up to the Depth over 50 to 150 ms; Mix part way dips a sound of few partials by up to 10 dB; Swell at full lifts bright material; "Wide shake", "Seasick", "Bloom only" and "Tape wobble" are doubted; 20 ms of latency, which a host that does not compensate will hear                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | A melody over a held chord, for what counts as a new note; the default on a slow line; "Singer", "Finger vibrato" and "Every touch"                                                                                                       |
| `murmuration`     | A flock of copies swells and fades a single held note: up to 7 dB over at the defaults ("Wheeling" 8.6), and 10 dB down 1.7 % of the time (3 to 6 % on the wide presets, about twice as often folded to mono); fully wet with Ground off a 262 Hz note is 10 dB down a quarter of the time ("Seasick" is left so on purpose); Ground is a first-order split, a shallow comb of its own at Mix 1; Range jumped far bends hard; Speed above 2 does nothing at Range 60; Lift is slight below a half; "Comb by the ear" is a flanger; the flock is drawn larger than life, by the factor written on the display; on the bank's held notes, read in quarter seconds, the best moment is 4.0 to 5.3 dB over on eleven presets and the worst 6.2 to 9.0 dB under on thirteen; fed the bank's phrase at -1 dBFS five presets peak over full scale ("Wheeling" 1.6 dB over, "Straight ahead" 1.1, "Cloud far off" 1.0, "Wet shimmer" 0.6, "Scattered room" 0.3)                                                     | Single held notes at the defaults, a piano or a sine pad between 300 Hz and 2 kHz: do they breathe or drop out (the cure is less Mix); "Wheeling" and "Wet shimmer"; "Two close by" and "Slow drift" for a dip that lasts a second        |
| `seasons`         | Two held notes a semitone apart make products 37 to 50 dB down, the price of the room standing back under a held sound, where it is at most a quarter of it; "Leaf fall" and "Dry leaves" lose 3.7 and 4.8 dB above 3 kHz; "Wide midsummer" puts an input in anti-phase 7.1 dB over; the loudness wanders by up to 2.6 LU round the year with the spectrum; on the display the lit line of the year cannot be dragged; the dearest of the batch (1.6 % at the defaults); "Leaf fall", "Dry leaves" and "First frost" are the loud end (1.8, 1.7 and 1.4 LU over the bank's phrase, the other thirteen from 1.8 under to 1.1 over), and fed at -1 dBFS "Leaf fall" peaks 0.1 dB over full scale and "First frost" at it                                                                                                                                                                                                                                                                                      | "Quick year" on a held chord; "Deep winter" and "Frozen lake" on a sustained note; "Leaf fall" and "Dry leaves" on something with top; "Leaf fall" against "Slow year", "High summer" against "Backward year"; winter on a full mix       |
| `stretch`         | A pure tone alone, fully scattered at Long or Very long, moves by -4.9 to +3.6 dB over 400 ms ("Hundred times", "Distant memory", "Cloud alone"): four overlapping frames of random phase, not a beat against the dry; Width, rebuilt in a third pass, leans a partial's sides at most 75 degrees apart: they reach 2.6 dB under the middle, a held note loses at most 2 dB in mono, a note still being played leans less with the dry in, so close presets are narrow ("Near shadow" 12 dB under), and a note detuned between its sides can dip 7 dB on one in its first second; past 0.75 of full scale the cloud is bent so the output never goes over, unheard like the run back to the present; the Short window cannot part notes closer than about 90 Hz; after silence the first attack comes out once at full level; the lowest tenth of Diffuse does little; "Bright mist" reads 3 LU under; the worst block is 4 to 7 % of a block by default, 9 to 13 % at Very long (18 to 26 % at 96 kHz)     | "Slow cloud" on a phrase: smooth, no grain, no ring; Width from 0 to 1 on it, then in mono; playing past 9 s for the run back to the present, then "Jump cuts"; Freeze on a chord; one held note through "Cloud alone"                    |
| `prism`           | A held note breathes against its own echo: at the default its level wanders between -6.9 and +3.0 dB (one side -11.0 to +3.5), under -6 dB for 0.6 s at a time, and with Drift at 0 it is a fixed comb of the same depth; under 200 Hz there is one colour, so a bass line comes back whole and at the default nothing arrives between 75 and 266 ms; two held tones 35 to 45 Hz apart astride a strip's edge lose 4.5 to 9 dB; every arrival is spread by the frame (a kick's over 79 to 169 ms); Feedback 1 with Tilt at the middle holds a sound until it is turned down; "Short flutter" is a comb, "Colours alone" leaves one side of a top note at -13 dB and "Long fan" takes 115 s to fall asleep; Width 1 in mono loses 2.6 dB of the top octave; 48 ms of latency                                                                                                                                                                                                                                 | A held piano note or pad through the default: breath or fault (the cure is a lower default Mix, as on "Faint trail"); a low chord through the default: does it unfold, or come as bass and then the rest                                  |
| `scale-filter`    | The bass is coarse, which is the frame: under about C3 at 48 kHz noise is not shaped while it sounds, close chords lose 3 to 4 dB and a wrong note a semitone from a right one is only a few dB down, all of it an octave higher at 96 kHz, where a note under 47 Hz cannot be placed; Glow is one gain for the whole frame, so a held note comes up 2.8 to 4.2 dB while something loud and off the key sounds with it (5 to 8 dB after a thump on "Hairline chord"); full-scale noise comes out up to 4.9 dB over full scale on the long, narrow settings with Glow up; "Low chord only" is nearer a low-pass on noise and "Between the keys" is meant for noise; 192 ms of latency, not a filter to play through live; the block a frame lands in takes 10 % of a block (20 % at 96 kHz), 25 and 49 % while a knob is turned                                                                                                                                                                              | The default on noise or a field recording with the low end soloed: should Low start near 120 Hz; a pad with a drum loop, Glow from 0 to 1: does the chord swell with every hit; "Long glass" on a bass line with passing notes            |
| `sift`            | Hold on dense low chords: where partials beat inside a bin, holding puts a steady level in place of the beat (C2 E2 G2 at the default -0.2 dB, moving between -1.0 and +0.5; Hold at the top with Mix 0.5 -1.4 dB, -2.6 to -0.4); Hold fills the troughs of a tremolo (a 4 Hz one comes up 6.5 dB in its troughs, 8.6 on "Pedal down"); a wide vibrato reads partly as attacks (60 cents at 6 Hz: 0.55 dB down, 50 ms readings from -2.5 to +0.7), which Edge down cures; Soften and Scatter are fresh random phase in every frame, measured for level and spread and heard by nobody; Scatter needs air on both sides; "Only the strikes" and "Soft puffs" are 11.8 and 7.7 LU quiet, as their names say (strikes alone at full scale are 10 LU under a sound that is nearly all tone, and no control makes that up); a strike made late raises the peak, up to 3.2 dB at unity; coarser at 96 kHz, where it costs 4.5 %; 91 ms of latency; the worst block reads 5 to 13 % of a block on a loaded machine | A low close chord held through the default against bypass, then "Long wash" and "Pedal down"; the texture of "Soft puffs" and "Wide air"; a tremolo and a wide vibrato through the default                                                |
| `imprint`         | The level hold is a judgment: it tells a beating partial from a note that ends by whether the frame's power lies in bands that held little just before, so a chord that beats keeps its gain within 3.1 dB and a note that stops under a chord that goes on leaves the level up to 6 dB out for half a second; a strike over a held sound gets its own gain only if it stands 3.5 dB over what the frame held and needs 3 dB less gain within a hop, a softer or slower one still leaves up to 6 dB over for 10 ms; a slow swell on new pitches under a tall bell is unmeasured; at high Replace the curve moves with every note, by 20 dB and more where the sound is bare ("All vowel", "Distant pipe"); Capture learns anything, a click included, and is not saved with a piece; "Remembered notes" presses single partials 30 dB up while it still learns (its second note up to 3.2 dB over); whether the vowels read as vowels is unheard; 48 ms of latency; the frame softens a hard attack's front | A chorused or detuned pad through "Round vowel", "Large body" and "All vowel"; slow single notes through the default: is each as loud as played from its start; loud plucks through "All vowel"; Capture off, then Shape to Captured      |
| `common-tones`    | It takes level away by its idea; Make Up cannot give it all back: it rises 1 dB a second and stops at the loudest frame that came in, so a phrase from cold gets 2 to 3 dB (without the stop the Changes presets go over full scale); held notes pass whole, passing notes lose what a preset turns down: on a six-second phrase "Drone finder", "Two seconds ago" and "Attacks forward" are 2.0 to 2.1 LU under (3.5, 3.4, 3.0 before their Floor came up), "Slow ear" 2.8, "Only what stays" 2.6; played over and over "Fresh only" is 4.2 under; a change of material catches the make-up out (a held sound about 2 dB over for seconds; new notes 2.4 to 2.7 dB over with a Changes preset over a drone); Changes above Strict 0.65 lets a noise's own wandering through; notes nearer than about 35 Hz are one note (a whole tone under middle C); Common softens every attack (4 dB down in the first half second at the default Mix); each side is worked alone, so width moves; 96 ms of latency    | The default on slow chords and on a pad with a line over it; "Only what moves" and "New notes ring" on a breathy source: any chirping; "Frozen ground" and "Long hold": a smooth tail or a metallic freeze; the default on plucks         |
| `glimmer`         | A flash stands over the input by the lift (up to 6 dB), so a peak depends on where the clock stands when a note is struck: fed at -1 dBFS from cold every preset stays under full scale, but begun at sixteen other places six go over at one to four of them ("Moving as one" and "Slow weather" by up to 2.0 dB, "Sudden glints", "Long tide", "Stirring lows", "Rising ripple"); the level holds over a cycle, and for a chord through narrow bands (deep and slow, 4 to 5 dB down in its quietest quarter second from Grain 0.7 up), not for one held note (7 to 13 dB at any Grain) nor through broad bands (a chord 10.7 dB): "Long tide" takes a note 10.8 dB down, as its name says, "Slow weather" 8.2; the lift stops at +6 dB, so the deep, sudden, varied corner is quiet; "Long tide" is 1.9 LU under; an attack that stands out takes the flicker away for 45 ms or until a struck note is past its highest sample (30 % of the time at eight notes a second); 48 ms of latency               | The default on a held pad and on one held note: is 1 Hz calm; a plucked phrase through the default and "Sudden glints", then soft notes into a ringing chord; a fast arpeggio through "Glitter on top"; "Wide twinkle" in mono            |
| `sine-shadow`     | Mix at half sits 1.1 to 1.9 LU over the dry sound, a matter for ears; tones nearer than 9 Hz are one sine between them, swelling as they beat (a minor second below about A2), and above 1.2 kHz so are tones nearer than about 35 Hz; a partial that moves faster than about 70 cents in 21 ms loses its sine for 60 ms (a vibrato of 100 cents at 6 Hz between 520 and 990 Hz); the shadow's sway trails the sound's by two frames, the price of no latency; Snap with the sound in the mix beats, as its words say (-8.5 to +4.6 dB on a tone 10 cents off); of two close tones of unequal level only the stronger may get a sine; the shadow adds to the sound: a slow full note peaks up to 5.2 dB over the input's, and plucked notes whose body is their peak, fed at -1 dBFS, leave over full scale through most presets (the default +0.7 dBFS) where a struck phrase stays under; "Tuned drone" is 20 dB down 9 s after the last note and 45 dB after 22 s ("Long linger" 34 and 73), as named    | The default on a played phrase, then on a held pad: should Mix at half sit that far over the dry; a low close chord (A2 C3 E3); a voice or a string with wide vibrato                                                                     |
| `warp`            | Width's side is the same from a twentieth of the knob up (a held bright note 6.7 dB under the middle; the bank's phrase 0.2 dB wider): it parts the sides' overtones in pitch around each note, Follow on or off (third pass: with Follow off a held C3 fell 13.5 dB in mono, now 1.1); Follow still loses a melody note on a harmonic of a held pad note and no stronger than that overtone (of twelve over a sawtooth pad 1 at the pad's level, 4 at 12 dB under, 10 at 20); a soft note within 47 Hz of a louder partial goes with it; bright pads keep a few overtones in place; pure sines with Follow on are not moved; with Follow off dense material falls as Stretch rises (white noise 5.2 dB at the default); part way up Mix "Wide drone", "Fifth shadow" and "Bell below" beat by 1 to 3.4 dB on low notes; a moved partial lands 40 ms after its attack; Drift is unheard; DC going in comes out a low tone when Shift is up; 96 ms of latency; the worst block reads 5.2 to 6.6 % of a block | A melody over a held pad at the default, the melody softer than the pad; a held pad with overtones: do the notes hold while the overtones spread, and does Width do more past its first tenth; a plucked note's first 40 ms; Drift        |
| `stops`           | None of it could be heard: a new note over a held one has its ranks 5 ms early at 7 dB under their loudest (12 dB at Speak 120), since a sounding note holds the door open; vibrato and glides trouble the upper ranks (50 cents at 6 Hz on 440 Hz: the octave dips 3.3 dB and wanders 11 cents; on 1760 Hz dips of 9.3 dB and jumps of 200 cents; 20 cents is clean); notes nearer than about 26 Hz merge and their ranks fall away (C2 E2 G2: octaves 17 to 27 dB down), an octave higher at 96 kHz; a rank that lies on a note's own harmonics moves its level (held notes at the default between -3.1 and +1.9 dB, on "Full organ" -5.1 to +0.5); the ranks add to the sound, so Unison starts at 0.8 to leave them room, and one struck note can still peak 1.6 dB over what went in ("Full organ"); Chiff at its default is a breath 20 dB under the rank; 96 ms of latency, not for playing through live; the block a frame lands in takes 4 % of a block with every rank drawn (6 to 8 % at 96 kHz) | A voice or a bowed string with vibrato through the default and "Full organ"; a low close chord (C2 E2 G2); a new note over a held one at Speak 40; a slide of an octave down                                                              |
| `reveal`          | The bed breathes with the notes: a gain belongs to a band, so hiss comes up 2.1 to 6.6 dB and a room tone 9.3 dB while notes sound at the default, and is back 0.3 s after they stop; "Everything level" brings any bed to 16 to 24 dB under the notes; Floor's default of -48 dB is a choice made on measurements only; the ceiling costs a single bright held note with its partials in step 0.8 dB ("Even glow", "Everything level"); a frame is 43 ms, so the bed moves in the 45 ms before a pluck (0.7 dB at the default, 2.7 to 3.0 at "Cling") and the first 5 ms of a struck bar crest 5.7 dB over at "Everything level"; after something much louder the full lift takes about 15 s to come back; a bed left alone for more than about eight seconds becomes the sound and its hiss comes up (17 dB at "Room forward", 24.6 at "Even glow"); two unlike sides are held as one; 48 ms of latency                                                                                                   | Notes over tape hiss or a room at the default: does the bed coming up under each note bother; a bowed string through "Even glow" and "Everything level"; plucks over a pad at "Cling"; a quiet passage straight after a loud one          |
| `size`            | Chords shimmer: there is one outline for everything that sounds and the slow beats between the partials of a chord are in it, so a held triad's third-octave bands swing 3.4 to 4.4 dB where the dry chord's swing 1.9, and single partials move by 6 to 12 dB at the worst; with Detail up a quiet note under a loud one is taken for a valley of the body and lifted (6.9 dB at the default, 15.4 at Detail 1); from 880 Hz up only 0.59 of the move comes out; Pitch works in frames of 43 ms, so a hard start is heard before it starts (23 to 24 dB under the note 4 ms early) and a dense bright swell loses 2.5 dB; hiss within some 40 dB of the loudest partial is raised as body ("Music box", "Small and low"); "Second player" beats 7.5 dB deep on a pure tone; the upper half of Detail, and Width on a sound that is already wide, do little; 48 ms of latency                                                                                                                               | A held triad through "Larger" and "Giant"; a quiet pad under a louder lead with Detail up; plucked notes through "Octave above" and "Octave below"; a quiet, hissy recording through "Music box"                                          |
| `haze`            | A held note keeps the level the wall answers its pitch with: the lines stand still (their sweeps took a held note down 7.3 dB) and the wall's middle is held at its share of the playing, so a whole note stays within 0.6 dB (1.2 in mono) at its worst, but its partials come out 10 dB under to 9 dB over where they went in (3.4 dB spread; the swept wall evened that to 1.4); Width at full is narrower, the side 7.0 dB under the middle on a phrase where it was 4.7; the top of Feed moves a held note by 2 dB (2.8 in mono, 7.4 at 96 kHz), makes the tail at most twice as long where it was 2.7 times, and leans it 75 cents flat; the wall begins with the fuzz itself, 9.8 dB under a click at Mix 0.5 where it was 24; at Haze 0.9 its first 10 ms are 11.8 dB under a clean wall's; no line in the display for Feed or Blur; at 2.2 % still the one effect of the forty over the 2 % aim; listen first to a held note in "Wall alone", "Feedback cloud", "Endless wall" and "Bite and tail" |
| `spiral`          | A voice that glides through the played pitch beats against the dry sound: at the default Mix a held pure tone dips on one side to 8.2 dB under the input for a moment once every 20 s at every note, which is the effect; the tail's sides differ in phase alone, a quarter turn at most: at Width 1 the side is 3 to 5 dB under the middle on the phrase (1 to 10 by a held note's pitch) and a held note loses up to 2.8 dB in mono; the tail opposes the dry sound on both sides alike ("Held still" held notes to -3.2 dB, "Two falling" -3.6); a stereo input costs 2.6 to 3.2 %; two voices under the narrowest bell ("Pure glide") hand over between octaves in a crossfade of 1.4 s while the spectral centre falls 0.76 octave; at rest an odd count of voices is not centred ("Held still" is the played pitch and the octave below at equal level); a drum hit's low body comes back 55 ms after it at -4 dB, a reverb's early pattern; the tail reads 7 to 11 % shorter than Decay says         |
| `around`          | The path is held back by Radius (1.1 dB at 0.25, 1.9 at 0.5, 2.75 at 1) so that no ear gets more of the moving sound than came in and the two ears together stay level round the lap (to 0.01 dB with Head at 0, 0.9 dB up to 2 kHz with it at 1): every preset reads 1.4 to 4.7 LU under the dry phrase, and a lap as loud as the dry phrase would put the near ear 2.75 dB over the input again; Blur's echoes are added and lift a peak (0.4 dB at Blur 0.5, 1.95 dB on plucked notes in "Mostly room") and comb held tones (the far ear 22 dB down at a pitch); with Near at 1 a held note falls 16.3 dB at its worst quarter second in "Far side fades" and 10.8 in "Passing by", as the names say; the side may still be only panned and dull: the lateness lives in the bass (0.64 ms at 40 Hz, 0.22 at 500 Hz, none over 4 kHz), front and back differ by 4.8 dB at 7.5 kHz and little else, and the top of Rate is nearly plain panning ("Fast spin", "Dizzy"); Wander repeats after 16 turns      |
| `spread`          | The peaks of bare synth waves rise, since the middle is turned in phase near the splits: a full-scale square comes out 4.5 to 7.5 dB higher in peak and a saw 2.7 to 6.2 dB, as loud as before, and with every width at 1 the device is that turn, not a wire; widening adds peak and nothing holds it: fed at -1 dBFS the presets stay under by their Output ("Wide bass" by 0.1 dB), but every region at 2 with Make 1 and Safe off reaches +3.4 dBFS; "Everything wide" is 3.0 dB quieter on one speaker than on two on held notes and chords (1.8, 0.7 and 0.3 dB with Safe at 0.5, 0.75 and 1), and Make's dips on one speaker alone reach 30 dB there (5 dB at the default); Safe takes hold in 0.1 to 0.5 s and lets go over 3 s, so after a narrower passage it holds up to 3 dB too deep for 2 to 3 s, and moves by up to 3 dB over a phrase; Slope shows only where a region is narrowed; a step between two widths takes about three octaves; "Air only" and "Everything wide" are doubted       |
| `bowls`           | Playing outside the key still rings the table: at the default an attack a semitone off rings the bowls near it about 10 dB under what a note on a bowl gets, so dense playing off the key piles up a faint wash in the table's key, and Strike is the lever (its default of 0.5 is a judgment, 0.35 the next to try); within about 25 cents a bowl sings at the played pitch and is back at its own a twentieth of a second after, which may be heard as a small bend; a change of key sounds both keys while the old bowls ring out, and they are not drawn; low bowls at a short Ring tell a note from its neighbour poorly (C2 at 0.5 s by 2.7 to 5.9 dB); the lowest three eighths of Metal change little; "Long ring" and "Wide and slow" sit 2.2 and 2.3 LU under; at 96 kHz its worst is 4.5 %                                                                                                                                                                                                       |
| `vessel`          | The level hold has seams: for about 100 ms after a change of Body a phrase can be 7.6 dB under the input; the first 50 ms of a chord on a resonance are up to 4 dB over; one gain holds all the wet sound, so a note right after one that rang the body is up to 5.3 dB under for its first 50 ms ("Glass tube"; 4.1 at the default) and the beat of two close notes on a sharp resonance is followed; over -3.6 dBFS it limits the wet peak: a held full-scale chord wanders up to 3 dB; at high Width a held note is up to 6.9 dB under the dry on one side ("Wind in the pipe"; 6.1 with no Air); Width does little on large bodies and Position nothing in the smallest bottle; what the level match has learnt stays until a knob of the body moves; a click through a bright body holds the level down for its whole ring; the shells and "Hint of wood" stay 14 to 22 cents off a note (a cluster and a soundboard have no one pitch); their tables are invented, and every strength is set by hand  |
| `howl`            | Long loops sing in a crowd: at Distance near 40 ms the overtones are 25 Hz apart and with Gain high many grow together, bounded and in tune but a few dB a second off the law; a fast wide wander flutters ("Flicker", Move 1 at Pace 2: the level ranges 14.3 dB over a tail and 2 of 80 quarter seconds hold one overtone), and whether that is a sound or a fault is taste; Follow answers attacks only, so soft playing without attacks is not ducked; under the middle of Gain the loop rings only what the playing puts on the overtones of Distance's note, so "Ring, no howl" and "Faint sustain" depend on the key (the feedback 12 dB under a C pad, 21 dB under a D minor one); Body under the loop's note picks nothing lower; Hold at 30 s holds what one loud moment set, 8 s to come back; "Reed buzz" tunes G2 where the other fifteen tune C                                                                                                                                               |
| `lift`            | Noise under a lifted tail rides up with it, as under any upward compressor: with hiss at -60 dB the top is up by at most 9.5 dB at the default, 13.1 dB on "Air on top", 14.5 dB on "Long tails", 16.6 dB on "Real pauses only", and for a second or two after it, while the lift is let down at 8 dB a second (1.1 dB in the worst second at the default, 5.5 dB on "Real pauses only"); in a pause hiss at or under the Floor is not lifted (0.0 dB at -55 dB and under, on "Long tails" at -60 dB and under) but hiss over it is (8.1 dB at -50 dB at the default); Sides widens only what is narrower than its own middle; a quiet held pad is brought up (7.1 dB at -30 dB at the default, 15.7 dB on "Slow tide"); playing that stays under the line for longer than Hold is lifted to its loudest recent level; Limit over 18 dB does nothing at the default; at 96 kHz the fade before a note is half as long (1.39 ms); "Just the ends" is hardly told from the dry on a phrase without pauses     |

### The three kits: what measurement says is weak

No kit has been listened to. Each was built by one worker and checked by
a second, who rebuilt it, played every key at five octaves and three sample
rates, swept every control and broke the code on purpose to see the harness
catch it (63 changes to the Drum Kit, 43 caught at first and all that change
the output caught now). The Club Kit's second reader worked at six sample
rates from 22.05 to 192 kHz and broke it 48 times: 44 were caught at first,
and the three of the rest that change the output are caught now. What that
left open:

| Device       | Weak or unproven                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | Listen first                                                                                                                         |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `drum-kit`   | Every drum is a model, none a recording, and whether a kick reads as a kick is unheard; short or dark also means quieter for the hats and shaker (Length 0.25: shaker 11 dB down); Drive is louder (1 to 5 dB at 1); a drum struck at two octaves at once is one drum, the second cuts the first                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           | The four kits on one bar; "Muffled"; the hats with Tone turned down; a kick an octave down                                           |
| `glitch-kit` | A click's level is set as it is struck, so Tone moved under a ringing crackle does not re-level it; under Crush 1 a click's level wanders 6 dB with its octave; in a stutter the click grain is 10 dB under the pip grain in energy at equal peak; Crush does nothing below 0.04 at 44.1 kHz                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | Clicks up and down the octaves; "Low bitrate kit"; the stutter with Scatter up                                                       |
| `club-kit`   | Every drum is a model, none a recording, and whether it reads as a house kit is unheard; at 22.05 kHz the hats lose level (2.2 dB on Firm, 6.1 on Bright, where the crash loses 2.8 and the shaker 2.2); the top of Tone does nothing to the cymbals (the crash from 0.875 up on Firm and from 0.594 on Bright, the ride from 0.938 and 0.656, Bright's hats from 0.812); the kick is the loudest drum only near the defaults (with Tone at 1 and Punch at 0, Dusty's snare is up to 3.2 dB over it and Bright's closed hat 4.2); the Deep kick is held at 24 Hz from Tune -11 down and is off key there (64 cents at -11, 164 at -12); Variation above 0.25 takes the pitched drums more than 5 cents off (18.9 at 1); the longest tail is about a minute (Bright's crash at Length 4 three octaves down is 60 dB down at 29 s and let go at 54 s, at 64 s with Variation at 1) and nothing reports its length; the Deep clap is 1.2 and 1.4 dB louder at 96 and 192 kHz on the one noise draw it repeats | The four characters on one bar; the hats and the crash with Tone up; "Glass tops"; the Deep kick an octave down; a crash at Length 4 |

A drum is one drum whatever octave its key is in: struck at two octaves at
once, the second strike cuts the first in 4 ms. Closed hat and shaker choke
the open hat in the order notes arrive, so an open hat then a closed one in
the same block leaves only the closed one. The Club Kit does the first with
two slots to a drum: one struck again while it rings takes its other slot
and the older one fades in 4 ms, so a pile of notes is bounded at 24 slots
(a roll every 16 samples reaches 11 dB over one stroke and no further). It
differs in the second: only the closed hat chokes the open hat, to nothing
in 8 ms, and the shaker plays under it. The keys of the three kits are in
`rhythm.ts` (`KIT`, `CLUB`, `FAULT`) and in [factory.md](./factory.md#kits).

### The four bass instruments: what measurement says is weak

None of the four has been listened to. Each was built by one worker and read
by a second, who measured the pitch of every preset from E0 to A3 at several
sample rates, looked for a click at every kind of key change, played every
preset on a bass line, moved every control end to end against what its
description says and broke the device on purpose to see whether its harness
noticed. What that left open:

| Device        | Weak or unproven                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Listen first                                                                         |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| `sub-bass`    | A sine with harmonics added up to the seventh, so its held presets differ mostly in how they start, fall and glide; "Pure sine" has nothing over its fundamental and is not heard on small speakers; with Volume at the top a high key folds back 37 dB down; the keys of a chord that land together over a note still ringing slide from one to the next in Glide, where out of silence they sound at once                                                          | "Soft sub" against "Pure sine" on the speakers a piece is for; "Deep dive"           |
| `fm-bass`     | "Held hum" and "Deep weight" (Ratio 1/2) sound an octave under the key; at Ratio 1/2 with Depth near the top, Sub cancels that lower partial (no preset goes there); "Low growl" struck at full gain has its fundamental 22 dB under the rest for 0.15 s; the loudest corner (Ratio 7, Depth 0.95, Sub 1, from B flat 4) passes the clip knee                                                                                                                        | "Low growl" played hard; "Held hum" for the octave it reads as                       |
| `acid-bass`   | A key pressed over a held one slides, comes back to full loudness and does not strike the filter or the accent again, so a line of keys that all overlap opens the filter once; an accent (a key struck over 0.7) also shortens the decay, a second straight after opens the filter further and a third adds 2 % more; a hard key tied over a held one is 6 dB louder though it strikes nothing; at C4 "Held sub tone" and "Dub weight" are 14 dB thinner than at A1 | "Rubber slides" and "Long glide drone" with overlapping keys; Drive on a dark square |
| `string-bass` | Growl is trains of impulses through a band-pass, not a model of a string on a neck; Mute at the top flattens a note by up to 8 cents; four strings struck at full gain pass the clip knee on thirteen presets (by up to 8 dB on "Near the bridge") and one string does on three; every pluck differs a little by design, so a loop made of it never comes round to the same samples; the upright's thump has no pitch                                                | "Singing fretless" on a slow line; "Slapped upright"; four low strings played hard   |

### The invented instruments: what measurement says is weak

Instruments of ideas that no one instrument has: each was built by one worker
and checked by a second who had not seen it written, and none has been heard.

| Device           | Weak or unproven                                                                                                                                                                                                                                                                                                                                                                                             | Listen first                                                                                                            |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `flock`          | One held note breathes as its voices beat (2.5 to 4 dB under its median a tenth of the time at the default); "Falling in" on a low note dips 16 dB for up to 1.2 s; Birds, Gather, From and Octaves act from the next key press                                                                                                                                                                              | "Evening flock" on a chord and its release; Stray turned to 0 under a held chord; "Hollow pair" held; "Falling in" low  |
| `magnet-piano`   | Harmonic 8 is 5 to 46 cents sharp of the keyboard, as a stiff string's is; the hammer's contact leaves corners near -60 dBFS under each strike; Hammer and Bright both at 1 cost 2.6 % with eight notes                                                                                                                                                                                                      | A held "Glass swell" note; "Soft hammer" trilled; "High whistle"; "Slow tide"                                           |
| `overtone`       | Over a minor chord the walk puts a major third (harmonics 5 and 10) on every note; from C6 up the whistle gives way and a key is a plain tone; "Open vowels" is a moving vowel more than a whistle                                                                                                                                                                                                           | A minor chord at the default; "Reed drone" on a chord; C6 up                                                            |
| `staircase`      | In Chord with a full chord 7 of 32 steps still read downward and the register circles over two thirds of an octave; one key with Chorus in Chord pumps 4 to 6 dB; steps at Slide 0 are corners (1 % of peak); Span 2 folds across octaves                                                                                                                                                                    | "Chord stairs" on a full chord; "Sliding chord" on one key; a quick arpeggio at Slide 0                                 |
| `shortwave`      | Voices may still read as a breathy organ; a jump of Band leaves a faint zipper 55 dB under the note; Fading 1 with a 3 s attack sits 5 dB under unfaded; the first note after silence always fades the same way; the low drone presets are near pure sub-bass sines                                                                                                                                          | "Far whistle" on a chord; "Far voices"; "Lost station"; "Slow dial"                                                     |
| `ice`            | Sixteen strikes a second on one key reach -5.7 to -3.3 dBFS on six far presets; echoes and the lake's own cracks meet a ringing note in random phase, some dB either way; long rings with the lake at full fill the voices with ghosts an octave up; the dearest setting costs 3.8 %                                                                                                                         | "Far crack" and "Zing" (the chirp is measured, not heard); "Brittle snap" with many keys; fast rolls on the far presets |
| `rewind`         | Notes that land within 40 ms share one strike, a choice that needs ears; on low bell keys the tallest sample comes 14 to 80 ms after the strike; Tone moves loudness 7.6 dB; Tail or Snap moved after a note starts is not levelled again                                                                                                                                                                    | An eight-key chord on "Snap shut"; "Held bowl" held and let go                                                          |
| `droplets`       | A full-gain triad at Splash 1 with Size 0 peaks over the knee (0.66); a felt thud varies up to threefold from drop to drop; on "Tin roof" the rain sits within 3 dB of the strike, on "Slow drip" and "Deep pool" the strike is 9.6 dB over; wood and water are the closest surfaces (3.0 dB apart)                                                                                                          | A five-note chord on "Glass rain"; felt at Splash 1; "Wood ticks"; "Tin roof"                                           |
| `prepared-piano` | Eight notes struck every second cost up to 3.9 % in wasm and twelve at full gain twice a second 6.2 %, so it is `experimental`; the thud is the same on every key, so the knocks of a chord add in step; ten keys at 0.7 pass the clip knee in five presets; "Wood blocks" sits 4.6 dB under the middle preset                                                                                               | The default (is the buzz too much?); "Paper sizzle"; one key repeated fast                                              |
| `graft`          | A blown or bowed string at 28 Hz takes 0.6 to 0.8 s to speak; a hard mallet on high keys answers velocity by only 3.3 dB; held chords other than those measured reach the clip knee (0.51); the four percussive presets sit 3.5 dB under the middle one                                                                                                                                                      | "Blown bar", "Bowed bar", "Blown bowl" and "Bowed bowl" at high Pressure and Air; a held note at Wander 0.3             |
| `wind-harp`      | That it reads as wind on strings and not as moving sines is measured, not heard; every preview plays the first weather (strong for 3 s, then falling); the costliest setting (four strings, Ring 20 s, Gust 1) costs 3.0 %                                                                                                                                                                                   | The default on a held chord for 30 s; "Night wind"; "Long lulls"                                                        |
| `afterglow`      | A key struck again adds its strike to the glow in phase, up to 4.6 dB over one strike; "Slow bloom", "Restless light" and "Only the glow" swell 1 to 4.5 dB after a short run, as meant; sixteen keys cost 2.8 %; with Width up an overtone's glow blooms on the other side from its strike (4.0 dB to the far side at the default, the strike 2.1 dB to the near), which the code's own names do not intend | "Felt afterglow" on one key repeated, then a fast run; a held "Bell halo" chord                                         |
| `feedback`       | Chords sit low (one note peaks at -22 dBFS); Bloom reaches the held level in 0.6 of its time; a chord with octaves on "Out of the hum" and "Edge of hold" beats 1.2 to 4.3 dB over minutes; a held note is up to 4 cents sharp; Grit lowers the Gain a note holds from (0.5 at Grit 0, 0.27 at Grit 1), though Gain's description gives the middle                                                           | "Fighting chord" and "Singing string" chords held for 30 s; "Out of the hum" on a low E                                 |

### The beat and breath devices: what measurement says is weak

None of the nine has been listened to, and what three of them are for cannot
be measured at all: a beat between the ears is made by the listener. Each was
built by one worker and checked by a second, who was set to rebuild it from
clean, write measuring programs of their own, render every preset and break
the device one trait at a time to see whether its harness noticed; where the
two disagree the checker's figure is given. What each technique is, what
research has and has not found, and where a two-ear beat survives in a mix
are in [beats-and-pulses.md](./concepts/beats-and-pulses.md). What that left
open:

| Device           | Weak or unproven                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                   | Listen first                                                                                                                                                                                                                                                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `binaural`       | The beat between the ears is made by the listener and no measurement shows that it is heard: proven is only that each ear's tone sits half of Beat from the key (to five decimals at 44.1, 48 and 96 kHz); nor is it shown that the 5 ms fade of a stolen voice or a jump of Beat under a held chord passes unnoticed; the bed is added on top of the chord scale, so with Bed at 1 the peaks pass the soft clip's knee (0.15 % of samples with one key at full gain, 0.31 % with eight, peaks to 0.80), where the clip adds tones of its own inside each ear; on the bench's phrase no preset reaches the knee (worst peak 7.4 dB under full scale), but that phrase is not a full pool: with eight keys held at full gain at 48 kHz five of the six own presets with the bed pass it, "Dark bed, three" by 1.7 dB on a chord of fourths in 14 s and 2.5 dB in 120 s, and by 4.3 dB with the eight keys on one pitch (the clip bends that peak 0.36 dB and what it adds is 56 dB under the sound), "Brown bed, slow" by 0.1 dB on the chord and 3.0 dB on one pitch, "Pink bed, six", "Rising to three" and "Ten down to six" by 1.7, 1.3 and 0.5 dB on one pitch (less on eight octaves of A) and not on the chord; of the bank's thirty presets only "Struck pairs, seven" and "Eight and four", with no bed and Volume 2 and 2.5 dB over the default, pass it, by 0.4 dB with eight keys on one pitch at full gain and not at gain 0.8; Cross is 3.0 dB lower than Pair and Warmth at 1 is 3.7 dB lower than at 0 at the same peak, so two of the three Cross presets sit 3 dB under the middle of the bank                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | On headphones, one key of "Six a second" with one earpiece lifted (the beat should stop); "Forty crossed" against "Forty in the air"; eight keys held and a ninth struck; A1 over A2, two keys on one pitch; "Dark bed, three" at a hard touch, for grit                                                                                  |
| `isochronic`     | The sum is divided by the root of the keys' envelopes squared, so a held key gets louder as the others die: with three of four keys let go it rises 6.0 dB in all (1.79 dB in the first 100 ms at Release 2 s, 2.3 dB at 0.5 s), with seven of eight 9.0 dB in all and up to 3.9 dB in 100 ms; by the same law a chord of five let go together holds its level for 0.2 s at Release 1.5 s and for 2 s at Release 15 s before it falls; Rate thrown at an Edge of 2 ms while a key sounds puts 24 dB under the tone above 1.5 kHz, 21 to 24 dB more than the pulse's own edge, with no step, and whether that is heard as a tick is not known; with Air part way eight keys at full strength pass the clip's knee (a chord on 23 samples in ten minutes, eight keys on one pitch on 1.9 % of samples), and that is at the default Volume: with eight keys held at full gain at 48 kHz four own presets with Air part way ("Fourteen a second", "Eighteen light", "Ten to six", "Eleven to two") pass it by 0.9 to 1.2 dB on one pitch and none on a chord, as do four bank presets at the default Volume, and five of the six bank presets with Volume raised pass it, four of them with Air at 0; the furthest, the bank's "Eight short keys" and "Forty clicks", 3 and 2.5 dB over the default Volume, are 0.8 and 1.3 dB over the knee on a chord in ten seconds ("Eight short keys" 2.3 dB over in 120 s) and 3.0 and 2.5 dB over on one pitch, from five keys at full gain, where the clip bends the peak 0.12 dB at the most and what it adds is 43 dB under the sound; at gain 0.8 they pass on one pitch only, from six and seven keys; the noise is the same in both ears and 3 dB under the tone; a change of Duty or Edge waits for the next pulse, up to 2.4 s at the slowest Rate                                                                                                                                                                                                                                                                                                                                                                                                                                                      | A chord let go one key at a time at a short Release; Rate turned quickly at Edge 2 ms; a full chord with Air near a quarter                                                                                                                                                                                                               |
| `coloured-noise` | Unproven by ear: whether the swells feel unpaced (the same train of swells follows every silence), whether a band on white noise reads as a pitch, and whether anyone notices that an eleventh key waits 50 ms for its voice; at the default Volume the loudest 400 ms of the bank's held phrase reads -31.3 dBFS, 1.3 dB under the bank's floor, and a bank preset needs Volume near -8 dB, where ten low keys at full gain on brown noise at Tint 1 touch the clip's knee twice in ten minutes (1,470 times at -6 dB); as shipped nothing passes the knee: with ten keys held at full gain at 48 kHz no own preset and none of the thirty bank presets (Volume 2 to 6 dB over the default) puts a sample over 0.5 in 10 to 16 s, and of the nine patches held for ten minutes, the default and eight bank presets, the highest is the bank's "Pink chord" at 0.452, 0.9 dB under the knee, with ten ids on one low pitch (0.432 on ten low keys a major third apart); Tint makes the whole louder by nothing to 4.4 dB depending on Colour and key; keys a semitone apart share part of one band and were not measured against the knee; an id sent again at another pitch while a second key holds the bed up reads 0.16 to 0.18 on the click measure (0.04 of the sound's peak in eight samples)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               | High cut swept down from its open end on white noise at 44.1 kHz; one low key repeated on brown noise at Tint 1 under a long Release; an eleventh key struck into ten held ones                                                                                                                                                           |
| `breath-pacer`   | Whether the swell is easy to follow and whether the marks sit well in the air are unproven; a voice counts as sounding for 1.67 times Release after key up (8.3 s at Release 5) and a key played inside that joins the breath where it stands, so a player who lifts and plays again can land in a silent Rest, hear nothing start, and strike no mark until the next turn; a chord let go together holds its level at first (five keys are 6 dB down after 0.18 of Release, one key after 0.10); the bench's chord reads -31 to -25 dBFS across the presets (middle -28.4, 2 to 8 dB under the older pads), so a bank preset must set Volume near -6; the marks are added on top of the tone's scale and scaled by their own power, so keys whose marks line up pass the clip's knee: with eight keys held at full gain at 48 kHz "Marks alone" is 2.8 dB over it on the first eight partials of 110 Hz and 5.5 dB over on one pitch (the clip bends that peak 0.80 dB), "Marks over a tone" 2.0 and 4.6 dB over, "Two two struck" 1.1 dB over on one pitch, and none of the three passes on a chord of minor thirds; nine of the thirty bank presets pass, five of them on the partials, the furthest "Marked slow down" and "Marks over a drone", 2.5 dB over the default Volume: 4.5 dB over the knee on the partials (bend 0.42 dB, what the clip adds 40 dB under the sound) and 7.7 and 7.1 dB over on one pitch (bend 2.05 and 1.66 dB, 25 and 26 dB under), from two keys at full gain on one pitch or a minor third apart and from three on one pitch at gain 0.8, while a chord of minor thirds is back under from five keys                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | The default on a held chord through two breaths; a key struck again one second into a Release of 5 s; eight keys let go together; two keys a minor third apart at the hardest touch on the bank's "Marked slow down", then eight keys on the overtones of one low note on "Marks alone", for grit on the marks                            |
| `still-point`    | How the sine's slide sounds when a far key is added is unproven (a key two octaves up takes the sine up to two octaves in about two seconds, through pitches that are neither key), as is whether a chord let go slowly behaves as a player expects (the sweep's range is kept only when the fingers lift within tens of milliseconds: a chord 27 semitones wide keeps 14 with its keys let go 300 ms apart); where the sine meets a low key the tone stays down: with pure keys at Level 0.5 it dips 6 dB and sits 3 dB under for up to 2.2 s on D2 at the default Time and Reach, and up to 16 s at Time 120 with Reach 0.1; at Level 1 it fades right out and is 12 dB under for up to 1.2 s at the default Time and Reach, and up to 9.2 s at Time 120 with Reach 0.1; "Deep slow beat" was lowered to Level 0.75 so that it never reaches 12 dB under, yet it still sits 6 dB under for up to 7.4 s on A1; against the clip's knee, with eight keys held at full gain at 48 kHz, no own preset passes (the highest, "Split and pure", peaks at 0.499 on one pitch) and one bank preset does: "Short tones and echo", whose Volume of 0 dB is 6 dB over the default, is 0.2 dB over with the eight keys on one pitch, at gain 0.8 as at full gain, and 0.8 dB under on a chord of minor thirds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | One low key held through a meeting at Level 0.5, then at Level 1 with Time 60; a key added two octaves up in mid sweep; "Split and pure" on speakers, where the two ears fold into one beat that can cancel                                                                                                                               |
| `twin-bars`      | The room law that keeps sixteen keys of a chord under the clip at the default patch turns the whole sum down as keys are added: a held key at gain 0.8 falls 2.3 dB within a millisecond when three more keys land beside it (5.1 dB at full strength) and comes back at 2 to 4 dB per 100 ms as they die, faster with Damp up; above 1 kHz the fall is 52 to 73 dB under the strokes that cause it, so it is not a click, but whether it is heard as pumping only an ear can say, and inside a big chord a key rings longer at first than Decay says; with the hardest mallet and the brightest Tone four wooden keys at gain 0.8 pass the clip's knee (peak 0.68, eight metal keys 0.59), and two presets as shipped do on eight keys: at 48 kHz eight keys a semitone apart from C4 peak at 0.58 on "Flam of wood" and 0.61 on "Wood knock" at full gain (0.57 and 0.59 at gain 0.8), the first passing from three such keys at full gain and four at gain 0.8, the second from six at either; the room law counts the low tones only, so the overtones and a preset's Volume are outside it, and the harness holds sixteen keys on three chords at the default Volume and never on one pitch: sixteen ids on one pitch at full gain are 2.9 dB over the knee at the default patch and pass it on 18 of the 24 own presets, and sixteen keys a semitone apart pass it on six ("Wood knock" by 3.7 dB, "Flam of wood" 3.5, "Wood flutter" 1.9, "Scattered metal" 1.2, "Eight, hard" 0.5, "Three, short" 0.3); in the bank, where 26 of the thirty presets have Volume over the default, all thirty pass on one pitch and 25 with different pitches, the furthest "Flam on wood" at 4.1 dB over on the semitones (bend 0.31 dB, what the clip adds 48 dB under the sound) and 9.3 dB over on one pitch (bend 3.4 dB, 30 dB under), from three close keys at full gain and four at gain 0.8; a roll below full strength swells 3.5 to 4.3 dB over one stroke where a roll at full strength is held to 1.3 dB; a key struck again keeps its beat only while its low tone is less than 40 dB under the new stroke, after which the beat starts again at its crest; a key rolled faster than Scatter strikes its second bar less often than its first | On headphones, one low key held on "Four a second" while short four note chords are played above it, for the held key ducking and coming back; one key struck every half second on "Slow metal bowl", for the beat running on through each stroke; six or more keys close together at a hard touch on "Wood knock", for grit on the knock |
| `ear-shift`      | That two ears 6 Hz apart are heard as one sound beating inside the head is unproven: measured is only that 440 Hz in reads 443 Hz in the left ear and 437 Hz in the right at 44.1, 48 and 96 kHz, natively and through the built module, with the other sideband 44 dB under or better across the band; a note on Low or High is half shifted and half not, so each ear hears it fall to silence at half of Beat, and it still wavers 4.4 dB half an octave from the edge and 1.1 dB an octave away; Low starts at 60 Hz for that reason: notes from A2 to A4 then waver 1.5 dB at the most (28 dB at 147 Hz with Low at 150), but bass notes from 42 to 85 Hz waver 4.4 dB or more, and partials near High always do (880 Hz reads 12 dB at the defaults); the mono fold at Ears 1 pulses to silence at Beat, which is what speakers or a reverb fed from both sides make of it; peaks rise by the turn of phase, 7.4 dB on white noise and 8.2 dB on a square wave at an unchanged level, though on the piano phrase fed 1 dB under full scale no preset passed full scale from twenty starts (worst 0.4 dB over the input); at 192 kHz the kit's phase pair runs out and a 60 Hz tone keeps its other sideband only 24 dB under; a knob thrown on a soft low tone leaves a tick 50 dB under the tone                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            | On headphones, a held chord round middle C at the defaults, each ear alone and then both; a bass note near 60 Hz; the same folded to mono                                                                                                                                                                                                 |
| `band-pulse`     | The split turns phase and nothing trims the peak (no make-up, no clip, no dry path): even with Depth at 0 a bare square wave fed at -1 dBFS comes out 9.5 dB over its own peak, one saw 7.5 dB and a chord of saws 4 to 5 dB, and the pulse can add 1.8 dB more; the bank's phrase is safe: fed at -1 dBFS the worst presets, "Three high ticks" and "Eight up high", peak 0.46 dB over the input and none passes full scale; the gap is only as deep as the band is wide: at Depth 1 with Low 200 and High 1000 a tone at the middle of the band falls 22.5 dB, one at Low or High only halves, the band as a whole falls 11 dB and sound half an octave outside it ripples 3 to 4 dB; four octaves are needed for silence at the middle, and "Narrow flutter", an octave wide, dips 9 dB; with Edge under 2.5 ms a thrown Rate, Duty or Offset is 0.16 to 0.23 of the way in 8 samples, and 0.32 at Rate 40 with Duty at 0.1 or 0.9, where the edge is held to 1.25 ms; a fast pulse writes new tones beside every partial: at Rate 40 a 220 Hz tone gains one at 180 Hz 16 dB down, and sound under 100 Hz 33 dB down, under a Low of 200; unproven: whether a 2 ms edge on a low note ("Hard chop", "Forty ticks") is itself heard as a click, and whether the presets above twelve a second are told apart by ear, since the preset tests cannot read those rates                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             | A bare bright synth fed hot, for clipping after the device; the default, for whether it reads as a pulse on the middle or as a tremolo on everything near it; Rate, Duty or Offset thrown at Edge 2 ms, for a tick                                                                                                                        |
| `winding-down`   | That the pulse is heard to slow, or to quicken, without end is unproven: the layers, their rates, their weights and the wrap follow the law within 0.000007 at 44.1, 48 and 96 kHz and the wrap adds no step of its own, but whether an ear follows one pulse slowing or only hears layers come and go is for a listener; with two layers the level swells 1.2 dB once in every halving (0.01 dB or less with three to five); at Rate 8 with five layers 15 % of the pulse weight (30 % at the most) is above 16 Hz, the quickest layer near 38 Hz, which is a flutter on top of the slow pulses; noise comes out 4.3 dB under its input at the defaults and nothing is added back; a Halving of 120 s moves a twentieth of an octave in six seconds, so a short listen shows almost none of it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    | "Two crossing" over two whole halvings, for the swell; "Eight, woven", for the flutter; "Two minute slide" for some minutes, to hear whether the slide is felt at all                                                                                                                                                                     |

Against the soft clip the six instruments of the family share one weakness.
Volume comes before the clip, which is exactly linear to 0.5 and bent from
there to 1, so a sample over 0.5 at the output has passed its knee. Each
harness holds a full pool of keys at or under the knee at the default Volume,
on the default patch and a few settings round it (Binaural's lets the bed by,
Isochronic's the noise with Air part way, and Twin Bars' holds chords and
never one pitch, as their rows say), and none goes through the presets.
Measured at 48 kHz, natively, with a full pool held at full gain on every own
preset and every bank preset, 30 of the 142 own presets pass the knee (25 of
them at or under the default Volume; 10 with different pitches, the rest with
every key on one pitch or on octaves of one note) and so do 51 of the 180
bank presets: 41 of the 94 whose Volume is over the default, 30 of those with
eight to sixteen different pitches, and 10 at or under it. With different
pitches the clip bends the peak 0.42 dB at the most and what it adds is 40 dB
or more under the sound; with a full pool on one pitch it bends the peak up
to 3.4 dB and what it adds is 25 dB under at the nearest. The bank's Volumes
were set for the bank's loudness window and not for the knee: the loudest 400
ms of a preset's preview phrase must read between -30 and -22 dBFS with the
peak under -8 dBFS, the 180 presets read from -28.5 to -23.4 dBFS there, and
at the default Volume 54 of the 94 raised presets would fall under the floor.
So a preset is measured with a full pool, on a chord and on one pitch, and is
not assumed to stay under the knee because its device does at the default.

A reverb after any of them changes where a beat is heard: the figures for the
bank's own reverbs, and for the effects that keep the two sides apart, are
under [What the engine has measured](./concepts/beats-and-pulses.md#what-the-engine-has-measured).

### The horn, the wheel, the bells, the silent keys and the bridge: what measurement says is weak

None of the five has been listened to. Each was built by one worker and checked
by a second, who was set to rebuild it from clean, write measuring programs of
their own, render every preset and break the device one trait at a time to see
whether its harness noticed; where the two disagree the checker's figure is
given. Every check found faults that were mended before it ended. What that
left open:

| Device           | Weak or unproven                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `tierce-bells`   | The figures that worry most are about what makes a strike sound like a bell. Every key has the same level, the same decay and the same mixture of partials from C1 to C8, so a C7 rings as long as a C2 (Decay says how long, as the spec asked) and nothing thins or shortens up the keyboard; a small real bell does both. The strike is bright and clean: a hard clapper is heard as a burst of filtered noise 17 dB under the strike at Hardness 1 (its level over the first 10 ms, 25 dB under at the default 0.5), set by measurement only, and whether it reads as iron on bronze or as a hiss is for an ear. Struck again on a ringing bell the new strike goes in a quarter turn from what rings, so it adds as power at every pitch (1.44 times, 3.2 dB, for two equal strikes at 0.6), and a bell may hold up to 1.12 of a full strike a partial; two strikes at full gain end 1 dB up and not 3, and a roll at full strength does not build. A strike with Lean on a bell whose third has come to rest takes the ringing third along to the new place in 0.12 s: it does not jump and no loudness is lost, but it is a short slide (110 cents in an eighth of a second) that a listener may or may not notice. The spec's Glide goes to 0 and this one starts at 0.02 s. Follow on Key leaves the Tierce knob without effect on every note the scale answers, and at the default patch that is every white key. Room under the clip. Twelve keys at full gain struck once stay under the knee on every own preset (peaks of 0.34 to 0.49 against 0.5, the worst of four chords in four registers), and eight keys at gain 0.8 at 0.21 to 0.40. Struck four times in a row without stopping the same chords pass it on 15 of the 24, to 0.74 on "Major bell" and on "Carillon in D minor" (3.4 dB over; the clip there takes 0.1 to 0.2 dB off the peak), because what was arranged to miss in phase in the first strike no longer does. Strikes piled on one key reach at most 3.4 dB over one strike, with Lean on and the gaps as short as 4 ms. Listen first, on headphones, to "Four to three" with one key held for ten seconds, for the third moving 4/3 to 5/4 inside the one strike; then strike the same key again after six seconds, for the slide; then repeat a low key at full strength on "Cracked tower", for the clapper's noise.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `hand-horn`      | The figure that worries most is that the shadow is judged by centroid and level alone. On the C crook at the default Shadow, F4 (51 cents) has its centroid at 585 Hz and 2.1 dB less level than open, A4 (69) 557 Hz and 3.4 dB, F sharp 4 (102) 524 Hz and 5.5 dB, against 689 Hz for an open G4; weighed by amplitude instead of power F4 and A4 are within 2 Hz of each other (716 and 717), and only against their own open tones does A4 come out darker (x 0.73 against 0.79). E flat 4 (86 cents) is 11 Hz under F sharp 4, since it is three semitones lower and the rule knows only cents. The nasal band is a share of what lies above 1 kHz: over what is above it, it rises by 9.5, 9.7 and 16.1 dB, but of the whole sound it has less with the hand in than without, and only at a full stop does it stand over the harmonics below it, by 2 to 3 dB. Whether that says "stopped" or only "dull" an ear must say. A stopped key under C3 peaks about 5 dB under an open one (minus 26.4 to minus 28.7 dBFS at gain 0.7 against about minus 22), so the low half of a chord on one crook is uneven by design; the level guide's floor is minus 24. Raising it meets the clip: six keys at full gain peak at 0.47 of the 0.5 the knee allows, worst among about 300 chords that were tried, at the default patch. Also unproven by ear: the lip is a switch with a dead range. On the C crook in equal temperament the keys from C3 to C5 open at 2, 4, 12, 14, 31, 41, 49, 51 and 60 cents, so nothing changes between Lip 14 and 31 or between 32 and 40: the rule says so and the description says that a small turn may change nothing, but a player who turns it there hears nothing. At Lip 52 and over F4 itself opens, and the covered keys the device is about go with it. A lipped up note is thinner by a fundamental up to half gone and 1.5 dB, at most, which at B4 is 0.9 dB. Tremble lowers an open note and then raises it by the same 28 cents though an open hand has no further to open. Two ids on one key are one horn, the newer: the older goes out in 30 ms, so a long Attack leaves a hole of seconds under a held key. A key struck again dips about 7 dB for 20 ms, the tongue or a fault. Every own preset keeps six keys at full gain under the knee on a few dozen chords (the nearest are "Air in the tube" at 0.48 and "Dark corner" at 0.48), and the bank's sounds were not made when this was measured. Listen first, on headphones, to a C major scale and then an F major scale on "Hand on the C crook" in an open octave, for whether F and A turn dark or merely quiet; then to a slide of a tenth on "Ladder of a tenth" for whether the rungs are heard as rungs; then to "Rough start" for grit that may be too fast to hear as a crack.                                                                                                                                                |
| `wheel-and-dog`  | The figures that worry most are the bark's. It is made hot and held under a ceiling, so from a push a little over the dog's threshold upward it is one loudness: with Dog at 0.55 the loudest 20 ms are 4 dB under the drones' level at a push of 0.3, level with them at 0.4, and 1 dB over at 1; at Dog 1 and Depth 1 they are 3 dB over the drones' average and 1 dB under the drones in the same push. That is inside the rule it was built to, but all of the bark lies in 2 to 6 kHz, where the strings are 12 dB down, so to an ear it may well stand far in front, and with Third drone turned up it goes up with it. Whether it is a wooden buzz or an electric one, and whether its three fixed resonances are heard as a vowel, only an ear can say. The strings are a drawn wave with a filter after it, not a bowed string: the bow's pressure and speed change its level, its edge and its hiss, and nothing chaotic ever happens at an attack. Cotton is 9 % hiss by energy against 0.35 % at the defaults, which may not be whisper enough. Also unproven by ear: at the default Detune the third drone stands within a twentieth of a cent of a pure fifth, so over minutes its fundamental and the low drone's third partial turn slowly against each other and the level moves 2.6 dB in five minutes (0.7 dB in sixteen seconds); a melody key on A over D drones beats and at some moments loses 6 dB of its fundamental, as two such strings do, while a key on a drone's very own note leans on it by up to six cents for up to a second and then stands at one level; a D an octave up has no such help and moves 1.8 dB with the moment it is struck. In Duo a single key has both strings, so it falls 4.8 dB when a second key takes one of them. With Rosin and Brightness at 1 the folded partials of a key from C6 up are 45 to 50 dB under it, at the defaults 60 to 80. Six presets come within 1 dB of the clip's knee at the hardest touch on every key ("Long run down" 0.1 dB, "Bright reel" 0.4, "Mad dog", "Raw wheel" and "Wooden keys" 0.5, "Four to the turn" 1.0) and none passes it on the keys tried, drones on D. "Turning wheel" and "Three barks a turn" are the nearest two presets, 1.3 dB apart on the print. Listen first to "Three barks a turn" on a held D2, for the bark against the drones; then play D3, A3 and D4 over it, for how the melody sits in the drones; then let a chord go on "Long run down".                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `silent-keys`    | The figure that worries most is how tonal the answer stays when a rhythm is put through it: at the default patch the strings alone come out 1.7 dB under a made drum loop, 2.7 under made rain and made speech, 10.5 under white noise and 10.9 under 5 ms clicks, but a loop is answered mostly by the low drum gliding past the lowest keys, and a chord away from it falls (the list's seventh chord, rooted at E4, is 18.6 dB under the same loop), and a hat with nothing under 7 kHz wakes next to nothing (70 dB under itself), the strings having no partial up there. So whether the rhythm is heard as the chord's own, or as a chord under a loop, only an ear can say. The default Lift was raised from 18 to 22 dB and the default Sharpness lowered from 0.55 to 0.5 (with a gate that now bites only in the upper half of Sharpness) to make noise speak; the price is the contrast between notes. A low D into C3 E3 G3 wakes its two shared partials about 15 and 20 dB under the C3 a low C wakes, and the whole answer is 11 dB under, where it was 18; E3 stays 60 dB and more under C3, so the staccato example holds with room. Raised to 36 dB, Lift brings the two answers closer still. Also unproven by ear: the level of what rings depends on the loudness of the last second and not only on what wakes it. A tone held on a partial rises 7 dB over a third of a second when bursts of noise begin above it and then stays level under them, and the first quiet notes after a loud passage are answered as if they were louder. A steady tone near a partial at a part-way Mix stands against the string's own phase: it came out between 3.2 dB under its dry share and 1.6 dB over the input. Bass at full adds about 5 dB to a phrase whose notes are in the chord and all of it stands in the centre. A sound whose channels are a quarter turn apart is heard by every second partial only: a rich one loses 2.3 dB at the most, a lone sine on one partial can be missed (43 dB under in the worst case found). White noise up to the top of the band is answered 3 dB weaker at 192 kHz and 1 dB at 22 kHz, since the gate measures a share of all there is. At Ring 30 s with Every a quarter of a second, noise is answered 3 dB weaker than a chord that stays. A walk starts again after the strings have died and two seconds or one Every of exact silence; a source with a noise floor never gives it that silence, so the walk then runs on, and at a middling Ring (2 s, sounds 3 s apart) whether it starts again depends on whether the strings had died. Listen first, on headphones, to short brushed noise and speech on the default patch with Mix at 1, for whether the chord speaks with the syllables; then to one bass note every two seconds on Walk of four, for the change of chord under a ringing tail; then to Glass strings on anything with clicks in it, the brightest preset. |
| `buzzing-bridge` | The figure that worries most is attacks, since Loose shell is nothing else. Of 1,344 notes in fast ringing runs made up for it (plucks, dull plucks, bars and soft sine bells, four to eleven a second, half of the runs with every other note at half strength) the shell is knocked by 926 (it was 816 before the check). Plucks and bars at eight a second are nearly all heard, bass plucks mostly, high plucks at eight a second about three in eight, and bells with a soft start at eight a second about two in eight. The other way round, a deep tremolo, vibrato, hiss, beating saws and held chords knock nothing after their start, but a held cluster of three notes a semitone apart, each of three detuned saws, still knocks twice in four seconds (18 dBFS down, 10 dB under the pad). Around the same listening also sits the pitch: on a held detuned chord with two or three possible roots it still leaps about once in four to five seconds (42 times in ten chords before, 9 now), and a note reached with no attack takes a quarter of a second to be believed, so a slur drags the bridge's place a little behind it. A chord with no common period has no pitch at all and the bridge sits where it would for Resonance / 16. The bridge on a held sound is the second thing. On a pluck the default is plain by any figure (buzz 12 dB under the sound, the dying upper partials 10 to 40 dB over what they were from half a second on), but a saw or a pad that does not die had only a 3 dB rise about its third partial, so now it climbs half of its way over some seconds (kHeldClimb) and the end of the climb is heard throughout (kEndShare): 4 to 6 dB about the fifth partial and 1.5 to 3 dB above 1.5 kHz on a pad. Whether that is a buzz or a colour only an ear can say; a steady bright saw gains under 1 dB up there. Peaks are now held to twice the sound by a gain that catches at once (5.85 dB over at the worst of 11,000 renders, up to 11.2 dB before), which at Amount 1 takes 0.5 to 1.4 dB off the buzz of Membrane, Paper and Loose shell and nothing off the default; that gain cuts the first crest that meets it, which is not measured for what it adds. On a pluck the octave under the bridge's place can sink 2 to 3 dB where the buzz meets the sound's own second partial. Measured at 44.1 to 192 kHz every model is within 1 dB in level, and Grazing at 192 kHz is 1.2 dB brighter above 3 kHz at the attack of a note over a ringing one. Listen first to the default on one plucked note left to ring, then on a held organ-like chord, then to Three shells on fast repeated plucks with soft notes among them.                                                                                                                                                                                                                                                           |

### The twenty-five instruments of November: what measurement says is weak

None of the twenty-five has been listened to. Each was built by one worker and
checked by a second, who rebuilt it from clean, wrote measuring programs of
their own and broke the device one trait at a time to see whether its harness
noticed; what they found was mended. What each was left with is in full in
`cpp/devices/<id>/WEAK.md`. The first thing to listen for, and the weakest
point, in short:

| Device           | Listen first, and what is weak                                                                                                                                                                                                         |
| ---------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `walking-voices` | A slow chord change with one key held through, then a quick tune: two singers answer each key and the rest slide after them, softer, which may smear. Agreement, Vibrato and Reach move the print by 1 dB a quarter at most.           |
| `unsung-voice`   | The defaults for ten seconds: a voice nobody sings, or a whistle laid on top? It stands 26 dB over its neighbours with the throat and 16 with the reed. Which meetings a chord has depends on the chord, so Tolerance works in stairs. |
| `returning-wave` | One long low key: the return at twelve seconds should be heard as an arrival. Flow is mostly breath by pitch and can be very quiet, and Bowl's Wave and Density are under 2 dB apart.                                                  |
| `climbing-gong`  | The default chord held for five seconds: does the climb read as one slow opening, or as two sounds? Fall back over a half with a roll may be too even, and felt, brush and yarn are just over 3 dB apart.                              |
| `bronze-vowels`  | One held D3: does it say Ah, Oh, Oo, or only get darker? Formants say the vowels are there up to C5; Ee is the weakest under D3. On keys struck together, Contagion upward does little.                                                |
| `turned-time`    | Slow playing: is a turn heard as a turn, and is the landing too bright with Strike up? The choices of Neck are 2.2 to 4.2 dB apart on short overlapping keys.                                                                          |
| `night-drum`     | The default chord: a warm tone or a patter? Many drums at once stand back several dB, which must never be heard as pumping. Thread is barely heard under brush, rub or a bright hum.                                                   |
| `undervoice`     | The default chord: the door to the octave below should read as dark voices that open and shut, and not as a level that wobbles. Whispers on bright vowels are hissy, and three low close keys lose most of their floor.                |
| `dry-brush`      | The default chord for ten seconds: do the hairs blur into one warm stroke? Then Dryness at the top with little Ink. Soak, Lean and Bleed do little under Dry field.                                                                    |
| `closed-eyes`    | A slow chord let go: does the opposite read as the light behind the note, or as another note that enters? Lamp and Reed, Reed and Vowel, Mirror and Sides are just under 4 dB apart.                                                   |
| `common-air`     | The turn of the breath, two and a half seconds into a chord: it falls some ten decibels and comes back reed by reed, a breath or a hole. One random patch in four is bright or thin over 2 kHz.                                        |
| `slow-accord`    | The slides: at most three overtones move at once, each a pure tone. Metal learning, or a whistle? One random patch in eight is harsh or muddy.                                                                                         |
| `deep-roots`     | The default chord: the bass on D2 should grow in and feel like the chord's own. When a finger moves it may slide or swap for half a second, and which bass carries a chord is decided by a table of intervals.                         |
| `rose-window`    | A slow chord while Fold, Curl and Turn move: whether Curl sounds like vowels is not known. Broken takes a whole key down for a second at a time. One random patch in nine is poor.                                                     |
| `clock-room`     | The default chord for ten seconds: the clocks fall into step over two, and the level moves by about 8 dB with the swing, which may be taken for a tremolo. The gongs are voiced tables and not measured metal.                         |
| `bent-blade`     | The default chord bowed and then breathed: is the breath air or hiss with Edge over three quarters? Straight and Nearest are 1 to 1.5 dB apart at the default Glide.                                                                   |
| `ridge-lines`    | The default chord for ten seconds: do the overtones glide past each other, or do they only shimmer? Parallax, Vibrato and Company are heard more than the print shows.                                                                 |
| `chord-clock`    | The default chord for ten seconds, then Octave stair keys and Sevens on the loom. Fully drawn ratios move keys up to 17 cents at the default and 49 with elevens: beside a tempered instrument turn Agree down.                        |
| `setting-glass`  | The clearing, from breath near the tones down to the tones themselves: glass, or filtered noise over bells? Release on Remelt, and Neighbours at each new strike, are the next two.                                                    |
| `standing-water` | The default chord: the splash, a dip of about 7 dB a fifth of a second later, and the swell. Water or a hole? A patch under its threshold with little Splash is quiet.                                                                 |
| `ringing-order`  | The defaults for ten seconds: each overtone moves by 10 to 20 dB in its turn. The orders are about 3 dB apart, since long ringing hides them, and at Overlap near 1 they close up.                                                     |
| `spun-wire`      | The seam where plucks become a rub, and the coast of a chord let go: its last five plucks should slow and soften together. Nail and Air are 3.1 dB apart.                                                                              |
| `flame-organ`    | The default chord for ten seconds: whether the notes that lift by themselves are a gift or a mistake (Lift is the knob). Flared with Spirit and much Roar is the brightest corner.                                                     |
| `wire-lantern`   | The default on a slow chord: every note carries its own fourth under its octave, which may cloud close chords. Bow models no friction, and the solids are 2 to 3 dB apart under Breath.                                                |
| `singing-sand`   | Dry from the middle up in Far rain and Flint plucks, where single grains may sound like a bad line, and the bottom of Lockstep, which may be too weak to play a tune on.                                                               |

## Effect presets

Every effect comes with presets of its own: sixteen each or more (Band Pulse,
Buzzing Bridge, Silent Keys and Winding Down have twenty-four), fewer for the nine
that say why not in `FEWER_PRESETS` (`src/dsp/__tests__/effect-preset-support.ts`),
1,588 over the 100 effects. A preset lists only what it changes and, loaded by
name, puts the rest back where the effect starts, so what it sounds like does
not depend on the preset that was on before.

Each is rendered alone on two things and measured
(`src/dsp/__tests__/effect-presets*.test.ts`, in `pnpm test`): the dry electric
piano a chain preview plays, and that piano under a swell of bright saws, 4 dB
over full scale, for the presets that only bite on a loud or bright signal. A
preset passes when it

- puts out numbers, peaks under -1 dBFS on the piano and leaves no offset;
- is within 12 LU under and 6 LU over the dry phrase;
- is told from the dry phrase, unless it is the effect as it starts;
- is told from every sibling.

"Told from" is a distance between two sounds as grids of level, eighteen bands
by 43 ms frames, for the middle and the sides, over the cells within 50 dB of
the loudest: 1 is about the least a listener notices and the bar, 3 is plainly
another sound. A delay of a few samples does not count, as it would sample by
sample. The presets named in `QUIET_PRESETS` are let off the last two rules:
the settings a host's mixer starts a channel's EQ and compressor on, and the
limiter's ways of doing one job.

**A shipped preset never changes what it loads.** A saved score names the
presets it loads (`{ deviceId, preset, params }`) and leaves the rest to the
device's defaults, and so do the factory sounds, chains and packs. Retune a
preset in place and every piece saved with it sounds different the next time
it is opened. So a retune gets a new name, and the old name moves to the
device's `retiredPresets` with the settings it had: `resolvePreset` and
`hasPreset` still find it, and no list shows it. Fifteen presets were retuned
here (up to 14 LU over the dry phrase, 12 LU under it, or too close to it or
to a sibling), and each is both: auto-filter "Auto-Wah" as it was, and "Touch
wah" as the retune. The factory sounds that loaded one name the retune and
carry the old value of the retuned control as `params`, so they resolve to
what they were tuned with.

`src/dsp/__tests__/shipped-presets.json` holds every preset that has shipped,
on every device, with every parameter filled in, and
`shipped-presets.test.ts` holds the devices to it: a changed value, a changed
default or a name that no longer loads fails the suite and says what to do. A
new preset, device or parameter is added to the file with
`UPDATE_SHIPPED_PRESETS=1 pnpm vitest run src/dsp/__tests__/shipped-presets.test.ts`,
which adds what is missing and never changes a row that is there.

A saved score names the presets it loads, so a preset that is renamed keeps
its old name in the device's `formerPresets` (old name to the name of today),
which `resolvePreset` and `hasPreset` follow. Five were renamed here. Three
carried a product's name: tape-echo "Space echo" is "Warm repeats", swell
"Slow gear" is "Slow attack", tremolo "Brownface shimmer" is "Harmonic
shimmer". Two leaned on a record's title: tape-echo "Discreet" is "Short and
soft", tape "Disintegrating loop" is "Worn thin". The factory sounds name the
new ones.

**A shipped device keeps answering to its id.** A saved score, patch or
preset names a device by its id, so a device that is renamed lists the id it
had in `formerIds` on its descriptor. The registry finds it under each of them
(`has`, `get`, `describe`, `create`, `presets`), `resolveId` gives the id of
today, and `ids` and `list` show the device once. A document saved under the
old id validates and renders as it is; `parseScore(input, { devices })` and
`withCurrentDeviceIds(score, devices)` move it on to the new id, for a host
that keys anything of its own by device id, and leave instance ids alone.
`describeStockWasmDevice(id)` is the same lookup over the stock WASM devices
with no registry, which is what `renderPatch` uses. Three devices were renamed
here, because each carried a maker's or a product's name: `dattorro` is
`plate-reverb`, `zita-rev1` is `hall-reverb`, `limiter-1176` is `fet-limiter`.
Their sources and exports follow the new ids, and the three `.wasm` files are
byte for byte what they were. The rows of `shipped-presets.json` under the old
ids stay as they are and are still checked, through the former id.

The bench the presets were written at prints a line per preset:

```sh
EFFECT_PRESETS=tape-echo,chorus pnpm vitest run src/dsp/__tests__/effect-presets.test.ts
EFFECT_PRESETS=all pnpm vitest run src/dsp/__tests__/effect-presets.test.ts   # tmp/effect-presets-all.txt
```

None of them has been listened to. What the bench does not show, for the first
listen:

- **Latency.** `low-bitrate` and `spectral-blur` are not compensated in the
  render, so even a transparent setting reads 4 to 5.5 from the dry phrase.
  Their subtle presets ("Watery trace", "Faint haze") were measured against a
  transparent setting of the same effect instead.
- **Anything longer than the render.** A loop of 8 s or more never returns
  inside it ("Endless hold" on `tape-loop` is 7 s for that reason), and the
  rotary's rotors start at speed, so its acceleration does not show.
- **A pitch wobble in mono.** "Pitch wobble" on `tremolo` passes by a slight
  left and right offset, not by more wobble.
- **Freeze and Hold.** No preset loads frozen or held: nothing has been played
  at that moment, so the wet side would be silent (`expanse`, `grain-cloud`,
  `spectral-blur`, `sustainer`).
- **Level where there is no trim.** `swell`, `lattice`, `flanger`, `phaser`,
  `tremolo`, `radio` and `vinyl` have no output control, so some of their
  presets sit 3 to 6 LU under the dry phrase; "Piano to pad" on `swell` is
  8.6 LU under. The presets with "alone" or "only" in the name are all wet,
  for a send.

## Instrument presets

Every instrument comes with sixteen presets of its own or more (Ember has
seventeen; of the six beat and breath instruments Binaural, Coloured Noise,
Isochronic and Twin Bars have twenty-four, Breath Pacer and Still Point
twenty-three, Hand Horn, Tierce Bells and Wheel and Dog twenty-four, and the
twenty-five instruments of November sixteen each), 1,495 over the 89
instruments: the list a player steps through where the instrument stands, apart from the bank's sounds, which are an instrument with
effects after it. Until this list was filled most instruments had six.

Each is played alone, with no effect after it and not normalised, on the
phrase most of the instrument's bank sounds are auditioned with, and measured
(`src/dsp/__tests__/instrument-presets.test.ts`, in `pnpm test`; the limits
are `INSTRUMENT_PRESET_LIMITS` in `instrument-preset-support.ts`). A preset
passes when it

- puts out numbers, is heard (the loudest 400 ms over -50 dBFS), peaks under
  -3 dBFS and leaves no offset;
- has its loudest 400 ms within 6 dB of the middle preset of its instrument,
  so stepping through the list does not send a hand to the fader;
- is 1 dB or more from every sibling on the print the bank's sounds are told
  apart by (`soundPrint`, `printDistance`);
- has a name of 20 characters at most, as it stands beside the instrument's.

Thirty-nine presets that shipped before the limits sit outside one of them and
stay as they shipped, listed with what each is outside of in `AS_SHIPPED`: a
shipped preset never changes what it loads. No preset written since is let
off. The level is measured against the middle of the list, so a preset added
to a list can carry a shipped one across the line.

`INSTRUMENT_REPORT=1 INSTRUMENT_PRESETS=harp pnpm vitest run src/dsp/__tests__/instrument-presets.test.ts`
prints, for one instrument, what each preset measured, its nearest sibling and
how far apart they are, and writes the same to `tmp/instrument-presets/`.

What the measure does not hear, so what a preset's name rests on is the DSP as
it was read: the phrase's notes are short and overlap, so a glide, a slow
vibrato, a roll and an attack of seconds are under-measured; the print mostly
follows level over time, less so timbre; and nobody has listened to them.

What reading the instruments for these presets turned up, none of it changed
here:

- `ladder-bass`: Wave mixes a saw and a square of opposite polarity, so near
  0.42 every odd harmonic cancels and the note is a saw an octave up, about
  11 dB quieter; the shipped "Singing lead" (0.3) and "Rubber pluck" (0.6) sit
  in it. At Beat 0 the two oscillators are never brought back in step, so a
  preset with no beat can come up thin after one with a beat.
- `thesis`: it has no volume, and a low Resonance is far louder (every band
  shares one noise source); Rate does nothing in Gravity.
- `tine-piano`: Drive has no make-up, so a loud note gets quieter as it rises.
- `bowed-string`: Position is barely heard under the bow; only Pluck hears it.
- `handpan`: in the tongue drum Shimmer moves only the weak octave.
- `modal-bells`: Release does nothing while it is longer than Decay.
- `flute`: Chiff does next to nothing at attacks over a tenth of a second.
- `organ`: Breath at full is about 19 dB under one held key.
- `felt-piano`: the pedal's noise sounds only when Sustain crosses halfway.
- `sampler`: Crossfade is ignored unless Loop is Forward.
- `zone-sampler`: its three built-in tones have nothing above about 2.6 kHz.
- `wavetable`: Spread widens nothing while Detune and Motion are both 0.
- `drone`: Shape does nothing at Partials 0. `west-coast`: Colour does
  nothing on a pure sine.

What reading them once more for their displays turned up, none of it changed
either:

- `bowed-string`: with Release at or over Decay, a string let go in Sustain or
  Bow keeps the loss it had while driven, because `shape()` is not run again
  (`bowed_string.h`, the two release paths): at 880 Hz with Decay 6 it rings
  2.9 s, not 6.
- `handpan`: `Handpan::start` draws a note's size and its sign in one product,
  so which is drawn first is the compiler's choice. gcc and clang draw the
  size first; the WASM build's order was not checked.
- `modal-bells`: `ModalBells::gains` tilts Brightness by a mode's ratio before
  Stretch, so Stretch moves a mode without moving how bright it is.
- `tine-piano`: the header says the right side's tremolo is behind the left;
  the code puts it ahead. The sound is as the code has it.
- `harp`: Sweep rolls only the keys that arrive in one block of 128 frames
  (`Harp::schedule`), so a chord from a clip is rolled and the same chord
  played by hand, its keys a few milliseconds apart, never is.
- `ember`: at Unison 8 with Unison Detune 0 the copies start an eighth of a
  cycle apart and stay there, so they cancel: the fundamental comes out about
  18 dB down (measured).
- `thesis`: Resonance above 50 changes nothing (the output is the same to the
  bit), Gravity only puts bands a fifth up, and Root C stops at B6. Its
  `StereoWidener::AllpassFilter::process` stores its input, not its output, so
  it is a feed-forward comb and not an allpass: past Width 75 a band's level
  swings with its pitch and its side (880 Hz at Width 80 comes out 15 dB down
  on the left and 1.5 dB down on the right).
- `drum-kit`: `drum_kit.h` says a hit's hardness is 1 at the reference gain
  of 0.7; `0.5 + 0.7 * gain` gives 0.99 there. The comment is off, not the
  sound.

## ambient-limiter: auto gain

With `autoGain` above 0 the limiter turns a quiet mix up by itself, by at most
that many dB, to the line its ride works to (Ceiling − 0.5 dB, read before
Gain). It starts at the setting and gives way to what stands over the line:
the first 3 s of sound set it (50 ms), after that a sustained over is taken out
of it with a 3 s time constant while the ride holds the over, handed back to
the ride dB for dB so the output does not dip. It rises 1.2 dB a minute and
never on what is under −45 dBFS, and it is kept through a sleep, so a quiet
passage stays quiet and a tail dies away as it would. At 0 the device is what
it was before the parameter, sample for sample
(`node scripts/same-sound.mjs ambient-limiter --shipped`).

A file cannot be found out as it plays: it would start too loud and come down
over its first swell. An export that ends in this limiter with Auto gain on
leaves it out of the graph and runs the render through it afterwards:

```ts
import { limitRendered } from '@kieranklaassen/live-mix/dsp'

const { autoGainDb } = await limitRendered(audio, { ceiling: -0.3, autoGain: 12 })
```

It hears the whole of `audio` once, takes the lowest its auto gain came to, and
then limits with that one gain on what goes in and Auto gain off, in place and
with the lookahead taken off again (mono or stereo, at any rate). That is the
level the piece has live once the limiter has heard it through.

## spectral-drifter

Bloom's granular pitch drifter (`Bloom/Source/SpectralDrifter.{h,cpp}` at
kkfonie `0c4ae88`) as a stereo insert. Eight Hann-windowed grains of 6144
samples, staggered by 768, each read the last two seconds of input backwards at
a pitch ratio that blends from unison towards the chosen interval by an
intensity `bloom * (0.3 + 0.7 * age)`; the sum passes season shaping
(Spring/Summer/Autumn/Winter one-poles), seed emphasis (Fundamental lowpass
blend, Odd `tanh`, Even asymmetric), `tanh(0.8x) * 1.1` and two smoothing
stages. Left and right run independent drifters, as Bloom does on its even and
odd FDN taps, mixed equal-power with the dry input.

Age. Bloom measures how long each FDN line has carried signal and feeds the
drifter `age / (2 * decay)`. Standing alone, the device runs that tracker on
each input channel (`ageMode` 0: age grows while |x| > 1e-4, clamps at
`2 * decay` seconds, decays by `0.9999^(44100/fs)` per sample in silence), so a
reverb tail placed before it drifts further the longer it rings and a new onset
starts fresh. `ageMode` 1 uses the `age` param directly, for automation or a
modulator (breath phase). What an insert cannot reproduce is Bloom's
re-injection of 25 % of the drifted signal into its own feedback loop, which
makes the shift compound per recirculation; on a return track the closest
equivalent is the send feeding a reverb whose return holds the drifter.

Choice params take the option index (`SPECTRAL_DRIFTER_DIRECTIONS` etc. in
`src/dsp/devices/spectral-drifter.ts`); values are rounded to the nearest
index. Quirks kept from Bloom: the buffer is 88200 samples and the grain 6144
samples at any sample rate (so the grain is 128 ms at 48 kHz, 64 ms at 96 kHz),
and Atonal mode applies the intensity twice (once choosing the target semitones,
once blending towards them).

Verification: `cpp/test/spectral_drifter_test.cpp` measures the dominant
output frequency of a tone for Octave/Fifth/Down/Scatter/Atonal, bloom 0,
the age law (`getCurrentDrift` at ages 0, 0.5, 1 and after silence), every
season/seed pair, 20 s of loud input, denormal flushing, 44.1/96 kHz, and
prints the CPU cost; `src/dsp/__tests__/spectral-drifter-wasm.test.ts` repeats
the octave-up/down, bloom 0, mix law and silence checks on the artefact.

## ether-reverb

kkfonie's Ether (`Ether/Source/PluginProcessor.cpp` at `0c4ae88`). Ether's
reverb is `juce::dsp::Reverb`, which is Freeverb (Jezar at Dreampoint) with
JUCE's constants; `cpp/devices/ether-reverb/freeverb.h` is that algorithm
written JUCE-free: eight parallel damped comb filters and four series
allpasses per channel, tuned {1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617}
and {556, 441, 341, 225} samples at 44.1 kHz with the right channel 23 samples
longer and `(int) rate * tuning / 44100` scaling, input gain 0.015 on L+R,
feedback `roomSize * 0.28 + 0.7`, comb damping `damping * 0.4`, allpass
feedback 0.5, wet scale 3, 10 ms linear parameter ramps. Around it,
`ether_reverb_device.*` reproduces Ether's `processBlock`: a per-channel
linear-interpolating pre-delay (0..200 ms), the knob law `decayFactor =
(decay - 0.5) / 29.5`, `roomSize = min(1, size + 0.3 decayFactor)`,
`damping = max(0, damping - 0.2 decayFactor)`, and freeze (`>= 0.5`): roomSize
0.999 → JUCE forces feedback 1, damping 0 and input gain 0, while Ether feeds
the pre-delay silence and mutes the dry, so whatever is in the combs hangs
losslessly until released. Output is Ether's linear `dry * (1 - mix) + wet *
mix`.

Freeze on an empty room is the one place the device does not follow Ether.
There, freeze shuts the input and the dry signal the moment it is on, so the
"Frozen" preset, or a session saved with freeze on, loaded to silence and
stayed silent whatever was played. Here a freeze with nothing in the room
(the reverb's own output under about −50 dBFS) is armed: the device runs
unfrozen, the first sound gets in and is heard, and once its tail has turned
and fallen 3 dB from its top the room is held (2 s after the tail became
audible at the latest, so a pad that keeps swelling is held too). From then
on it is Ether's freeze. Thrown while the room is ringing it holds at once.

Deviations, all recorded in `device.json`: `mix` and the freeze dry-mute ramp
over 5 ms (Ether steps them per block); the reverb's parameters are applied
before the rate is set so there is no start-up ramp from JUCE's constructor
defaults; and JUCE_UNDENORMALISE (`x += 0.1f; x -= 0.1f` on every stored
sample) is replaced by `flush_denormal`. That last one matters: the 0.1f
add/subtract quantises the loop to multiples of 7.45e-9 and, measured, an Ether
tail then idles in a −116 dBFS limit cycle forever; here it decays to exact
zero. Freeverb has no limiter and neither does Ether: at decay 30 / size 1
(feedback 0.98) a tone on a comb resonance can gain ~+18 dB into the wet path
(measured wet peak 7.8 for a 3.2-peak input at mix 1), so keep the master
limiter in the chain.

Note on RT60: Ether's `decay` is not an RT60 in seconds. It moves roomSize
(feedback 0.7..0.98) and damping, so decay 1 s at size 0.6 measures a short
room and decay 30 s a long hall; `size` adds to it. `ETHER_REVERB_PARAMS`
shares its first five ids with `FDN_REVERB_PARAMS` so presets keep their shape.

Verification: `cpp/test/ether_reverb_test.cpp` checks the line lengths at
44.1/48/96 kHz, the knob law and Freeverb's mapping, the linear mix and
input-bus contract, onset at the shortest comb (1214 / 1239 samples at 48 kHz)
and with pre-delay, a decaying tail whose RT60 grows with decay and size and is
rate-independent, damping, freeze (held level over 8 s, no more input once
held; armed on an empty room, silent until a sound arrives, then held near
the top of its tail, at 44.1, 48 and 96 kHz), 10 s of loud input at maximum feedback, the flush to exact zero, the 5 ms
host ramps, and prints the CPU cost; `src/dsp/__tests__/ether-reverb-wasm.test.ts`
repeats the mix law, onsets, tail-to-silence, freeze and stability checks on
the artefact.

## felt-piano

kkfonie's Felt (`Felt/Source/*` at `0c4ae88`): a physically modelled felt
piano with no samples. Per note, `ModeTable::buildNote` fills a `ModalBank` of
up to 200 complex one-pole resonators (inharmonic partials from measured
Fletcher/Young tables, Weinreich double decay via one to three detuned unison
strings per partial, longitudinal-mode precursors below C4, the measured
Steinway body curve); `HammerExciter` strikes it with a half-sine force pulse
whose duration is the Askenfelt/Jansson contact time shaped by velocity,
hardness and the felt strip; `VelvetBurst` adds hammer thump, strike splash,
key action and damper felt; a `GhostPool` fades stolen voices; on the bus a
`SympatheticBank` of twelve Karplus-Strong strings blooms under the pedal, then
grit, `StereoWidener` width, `FeltReverb` (the Bloom/Tides 8-line FDN) and a
soft limiter. Those ten sources are byte-identical to kkfonie (`device.json`
lists every SHA-256); `felt_voice.h`, `felt_synth.h` and `felt_piano_device.*`
are live-mix's JUCE-free `FeltVoice`, `juce::Synthesiser` and
`PluginProcessor::processBlock`.

Notes and pedals. The worklet host's `noteOn(id, frequency, gain)` becomes a
key press: the frequency rounds to the nearest key (A0..C8; `feltPianoKeyFor`
is the same law in TypeScript) and `gain` is the MIDI velocity 0..1; `noteOff(id)`
releases it. `juce::Synthesiser`'s rules are kept: re-striking a sounding key
releases the old voice and starts a new one, a free voice is taken before
Felt's steal policy (quietest tail voice, else quietest non-sostenuto voice)
hands the old state to the ghost pool, sustain holds released keys and is
inherited by notes started under it, sostenuto holds what was sounding when it
went down. Pedals are params (`sustain` continuous: ≥ 0.5 holds, below that it
sets the half-pedal damping rate; `sostenuto`, `soft`), so automation and
modulators can drive them, and a sustain transition fires Felt's damper-felt
burst exactly as CC64 does.

Deviations (all in `device.json`): percent knobs are 0..1; `polyphony`
(1..32) caps the pool new notes may start in, the CPU knob; sostenuto-up clears
the voice's sostenuto flag before releasing it, where `juce::Synthesiser`
leaves it set and Felt's damper therefore never falls on a key released under
sostenuto (reported to kkfonie); and denormal hygiene Felt gets for free from
`juce::ScopedNoDenormals`: once per block, resonator states under 1e-18 snap to
zero and rung-out velvet bursts are reset (measured natively without FTZ: 186 %
of real time → 5.7 % for a six-note chord), and after one second of exact bus
silence with the output under −180 dBFS the room, sympathetic strings, widener,
damper filters and grit envelope are reset once.

CPU. This is the device the plan gates on an iPhone measurement. On the CI
core at 48 kHz / 128 frames: a six-note chord under the pedal restruck every
two seconds costs **5.7 % native / 8.2 % wasm**; Felt's README worst case (32
voices ff under the pedal, restruck every second) **12.7 % native / 19.2 %
wasm**. Both exceed the 5 % gate, so the descriptor is `experimental: true`
until the iPhone figure is recorded. Levers, in order: `polyphony` (cost is
close to linear in sounding voices); and skipping the ghost pool render when no
slot is active. The wasm figures above are from before `ModalBank::process` ran
its modes four at a time (`wasm_simd128`, built with `-msimd128`, 26 November
2026): `scripts/bench-devices.mjs` then read 252 µs a block before and 79 µs
after, and 17 million samples of notes, pedals and moving parameters through
both builds were the same to the last bit. A browser without WASM SIMD (Safari
before 16.4) cannot load the device. The loop without vectors is what the native
tests build.
The memory footprint is 2.4 MB static (32 voices × 31 KB, 1 MB of
room delay lines), inside the 4 MB module.

Verification: `cpp/test/felt_piano_test.cpp` checks frequency→key mapping,
Felt's defaults, silence with no notes, the fundamental of A2/A4/C6 (Goertzel),
velocity level and brightness (share of energy above 1.5 kHz), felt darkening
and shortening, release vs held decay, sustain (hold, lift, inherit),
half-pedal ordering, sostenuto capture and release, same-key retrigger, 48 keys
through the steal path (≤ 32 voices, |x| ≤ 1, all freed), the polyphony cap,
output gain, width, room, the idle flush to exact zero (notes and pedal noise
alone), pitch and level at 44.1/48/96 kHz, and prints both CPU figures;
`src/dsp/__tests__/felt-piano-wasm.test.ts` repeats silence, fundamental,
release/sustain, the 48-key stress and the flush on the artefact, and pins the
note entry points.

## Voice cleanup: de-hum, de-click, de-plosive, de-noise, de-reverb, de-ess

The repair tools of a dialogue editor, as six worklet devices in the `repair`
group (`CLEANUP_DESCRIPTORS`, among the stock devices
`registerStockWasmDevices` registers). They are written in TypeScript like the
gate, not compiled to WASM: one bundled file (`dist/worklets/cleanup.js`)
registers a processor for each, and one host class (`WorkletCleanup`) serves
all six. Each kernel (`src/core/devices/native/cleanup/`) is a plain class
over blocks, so the tests render the exact audio-thread code offline. The
order of `CLEANUP_KINDS` is the order a chain runs them: hum, clicks, pops,
noise, the room, then sibilance.

| Device       | What it does                                                                                                                                                                                                                                                        | Holds the sound              |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| `de-hum`     | A band-pass Width Hz wide at the mains (50 or 60 Hz) and each harmonic asked for picks out the hum, and all but Reduction dB of it is taken away.                                                                                                                   | 0                            |
| `de-click`   | A jump over 4 kHz far above the highest the voice reached there in the last few ms, lasting no longer than Length, is drawn again by linear predictors (order 16) learned from the 3 ms either side and crossfaded. A longer jump is a consonant and is left alone. | about 6.5 ms (313 at 48 kHz) |
| `de-plosive` | While the lows under Frequency stand more than Threshold dB over the voice above it, the voice is crossfaded toward its high-pass by the excess, Range dB at most.                                                                                                  | 0                            |
| `de-noise`   | Minimum statistics over the last Adapt seconds learn the noise per band; a decision-directed Wiener gain, floored at Reduction, keeps the voice.                                                                                                                    | one frame, about 21 ms       |
| `de-reverb`  | Spectral subtraction of the late reverberation (Lebart): each band's power Early ms ago, faded by the Tail's decay, is the room's share now.                                                                                                                        | one frame, about 21 ms       |
| `de-ess`     | While the part over Frequency comes within Threshold dB of the whole voice's level, the voice is crossfaded toward its low-pass, 4:1, Range dB at most. Level-independent.                                                                                          | 0                            |

The two spectral devices work in frames of about 21 ms (`cleanupFrameSize`:
1024 samples at 44.1 and 48 kHz) a quarter of a frame apart under a
square-root Hann window, and their two channels ride one complex transform
with one gain per band, so the stereo image never moves. Every device is
bypassed to the dry sound held as long as it holds its own, so turning one
off moves nothing in time, and reports one meter: the dB it took off lately.

**Measured** (`src/core/__tests__/CleanupKernels.test.ts`, 48 kHz, made-up
sounds): a 60 Hz hum with two harmonics 30 dB down, a tone 5 Hz off a
harmonic 0.2 dB down; clicks in a voice repaired to within 0.03 of the clean
voice, and a voice with none passed sample for sample; a 40 Hz thump 8.6 dB
down and a 90 Hz voice untouched; white noise 10 dB down at Reduction 12,
noise under speech 7 dB down; a room's tail 8 dB down where the sound that
rang it lost 2.6; hiss over 5.5 kHz 8 dB down, alike at two levels 30 dB
apart; speech with nothing wrong in it within 0.1 dB through every device but
de-reverb, which takes 2.2 dB of a dry voice's steady part for room (the
method cannot tell a held sound from its own reverb).

**Not yet done.** Nobody has listened to any of them on a real voice, and
their CPU has not been measured on an iPhone or in a browser. The numbers
above are on synthetic sounds; a real room, a real noise and a real mouth
will want the defaults looked at again.
