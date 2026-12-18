# @kieranklaassen/live-mix

## 0.2.0

### Minor Changes

- [`786b9a1`](https://github.com/kieranklaassen/live-mix/commit/786b9a1a81ee7688b3d1221029e696894012df89) Thanks [@claude](https://github.com/claude)! - A control moves over a whole piece, and by an LFO. `"moves"` stands on a part, a group, a
  space and the mix as it does in a section, and goes from the first beat to the last there. A
  way between two values is straight or bends (`"ease-in"`, `"ease-out"`, `"ease"`) or goes in
  steps, and it bends as it is heard: in octaves where the control is a frequency, in decibels
  where it is a level. An LFO is written `{"lfo": "sine", "every": 8, "from": 400, "to": 2000}`,
  with seven waves, among them `"random"` and `"drift"`; its speed is in beats and follows the
  tempo, or in rounds a second (`"hz"`). Its two ends may move as well, so a filter opens over
  a minute while it breathes. Where that makes a section louder one time than another, the
  report has both: `-22.0 to -14.5`. Where it leaves a section silent, the report names what
  does. Moves written before go through the same samples as they did.

- [`4e4aba0`](https://github.com/kieranklaassen/live-mix/commit/4e4aba0fe7b326971861b85f5c2de585cac57473) Thanks [@claude](https://github.com/claude)! - A piece that is baked for a game keeps what goes on over the ends of its sections. What moves over
  the whole piece goes on from one phrase to the next, and a section that comes again where it stands
  elsewhere is a file of its own. A phrase under the sustain pedal rings on until the pedal comes up
  in the one that follows, on an instrument with a pedal of its own as on one of recordings, and
  through all that is done to its part there. A note that is written past the end of its section does
  so too, and a part steps back for the strokes of a pickup only where that comes. A part that comes
  in late in its section after a long rest goes as hard into its own effects as in the piece. Chords
  go on from the ones before them as they do in the piece, also after a section without any. A game
  plays its phrases round and round, so what does not end where it began jumps back with each round,
  and the answers of `bake_game_audio` and `rehearse_game_audio` name it. They also name each section
  that is over 1 dB louder or softer beside the rest than in the piece, and each part whose instrument
  plays it over 1 dB louder or softer because a phrase begins with it at rest. Live music has its
  notes as long as the pedal has them ring, and the answer says that it is without the `"range"` of a
  part and without what moves over the whole piece. Whatever is left out of a part, it is as loud as
  its role and its `level` have it in the piece. A `felt-piano` with a `"range"` makes the noise of
  its pedal once, also where `pedalNoise` moves. A form of more than 256 sections is refused, since a
  game would play nothing of it.

- [#199](https://github.com/kieranklaassen/live-mix/pull/199) [`70a4f28`](https://github.com/kieranklaassen/live-mix/commit/70a4f28dd704344f2d527d01130ad7ef8d0153bf) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A gate (`gate`, `WORKLET_GATE_DESCRIPTOR`, in the dynamics group and among the stock devices `registerStockWasmDevices` registers): an AudioWorklet device that turns a sound down while it is under a threshold, keyed on itself, to take the room, a fan or breaths out of the pauses between words. Threshold, Range, Attack, Hold, Release and Hysteresis; a peak detector that falls in 10 ms, no look-ahead (latency 0), a click-free bypass, and its gain and level as meters. Its defaults are a gentle gate for a speaking voice (opens at -50 dB peak, 12 dB down when closed, 2 ms attack, 150 ms hold, 200 ms release, 4 dB hysteresis), and its presets are "Voice, gentle", "Voice, firm", "Noisy room" and "Hard gate". `GateKernel` holds the DSP for offline rendering and tests; the dsp entry has `loadGateProcessor`, `createWorkletGate` and `gateProcessorUrl` (`dist/worklets/gate.js`).

- [`1bdbc22`](https://github.com/kieranklaassen/live-mix/commit/1bdbc2275c5b20dbe41284b65a921c02e0ef6343) Thanks [@claude](https://github.com/claude)! - A mix can name a ready chain, and a piece that says nothing of its loudness comes out at -14 LUFS and
  no longer at -16. `"mix": {"preset": "Breaks with strings"}` stands for the loudness, the peak and the
  effects of the whole: a tone, a compressor, a tape, the width and a clip for the highest peaks. There
  are five, each for a kind of music: "Quiet acoustic", which has no clip, "Slow and wide", "Breaks with
  strings", "House and garage" and "Bright and short". `MIX_PRESETS` of `./headless` lists them,
  `describe_sounds` tells all that one stands for, and `docs/pieces.md` says what each is for. A
  loudness, a peak, fades and moves can stand beside the name. A control of a chain is turned for the
  whole piece by a move of one value, as in `"moves": {"ambient-eq.air": 3}`. A chain is kept written
  out, so a piece that has one stays as it is if its numbers ever change. The answers name it all the
  same: a report and a `check` have a line `mix:` with the chain, or the effects, that is on and with
  what was turned in it.

  A mix can also say how loud it comes to its effects, with `into`, from -40 to -6 LUFS. It is made
  without them first and measured, so all of it counts: what its spaces give back, what its groups make
  of it, and the moves of all its levels. A piece with long rooms, or one whose parts all come in and go
  out, meets a compressor as loud as any other then. A ready chain says -20. A mix that says nothing of
  it is met as before: its parts come there at -20 LUFS as their levels are written, and spaces and
  moves make that more or less.

  A change that names another chain puts it in the place of the one before, with the loudness, the peak,
  `into` and the settings that were made in it, and the answer names all that went. A change to other
  effects, or one that takes the whole mix away, also takes out the moves of what is gone, and says so,
  where it was refused before. The low peak of "House and garage" and of "Bright and short" was chosen
  for their clip, so a change that takes the clip out says that the peak stays.

  A piece that was made before and names no loudness is 2 dB louder when it is made again, and more of
  its peaks can be held down. The line that begins with `since` tells both. `"loudness": -16` in its
  `mix` gives it the loudness it had. The music of a game that plays such a piece is 2 dB louder from the
  next bake on, and `"level": -2` in the bank takes that back. `try_sounds` calls a trial soft under
  -24 LUFS, ten under what such a piece comes out at, and no longer under -26.

  The report asks for a ready chain where nothing on a piece gives it character, and where more than 6 dB
  of its peaks are held down with no clip in front of the limiter.

- [`786b9a1`](https://github.com/kieranklaassen/live-mix/commit/786b9a1a81ee7688b3d1221029e696894012df89) Thanks [@claude](https://github.com/claude)! - A part of a piece is played with the sustain pedal. `"pedal"` on a part, or for a part in a
  section, says where the foot is: `"chords"` changes with the harmony, `"bars"` and `"beats"`
  with the count, a number every so many beats, a list says each change by its beat, and
  `{"change": "chords", "depth": 0.5}` holds it half down. The foot comes up with the stroke
  and goes down again 70 ms after it, as players do it, so what is struck there rings on with
  no hole and what rang before is damped. A note rings until the foot comes up, its key is
  struck again or its string is still, in instruments of recordings as in those that are worked
  out. The report says on which beats of a section the pedal comes up, and names the bars in
  which it lets low notes ring on into another harmony (`muddy_pedal`). A piece in which no
  part has a pedal is not changed by this.

- [`696cc9e`](https://github.com/kieranklaassen/live-mix/commit/696cc9e965df4a79c2bb762299a6244e9813f4e2) Thanks [@claude](https://github.com/claude)! - A piece can say `performing`, and then a hand plays its parts. The highest note of a stroke carries
  the line for as long as it is held, and in a bass the lowest does. It is struck harder as it climbs
  and towards the middle of its phrase, and it comes a little before the rest, which is struck softer
  and rolled from low to high. A note is held into the next one, and the last of a phrase is let go
  early. How hard a note is struck is heard on nearly every instrument, also on one that by itself
  hardly answers: by 0.3 dB for each of the 127 units of strength from one note to the next, and by
  0.5 where the whole line goes there. Every key comes out as loud as it is meant, also on an
  instrument whose keys are uneven, as those of the felt piano are. So a line does not jump, and a
  tune stands over its chords. A soft section goes as deep as its instrument leaves room for, and a
  line that goes on over the end of one is as loud on both sides of the bar line. The music that a
  game has baked from such a piece, or plays of it note by note, goes as deep. The tempo pulls forward
  to the fullest note of a phrase, takes longer over its last beat and slows down at the end of the
  piece. There is one clock for everybody. The tune leads it, and where a drum plays, a loop or a part
  that nobody performs, the beat stays even.

  A part is played by the hand of its instrument, or of what a recording was heard to be. A document
  can name another one, ask for a share of each thing from 0 to 2 as in `{"bend": 0.5}`, or leave a
  part to its `feel` with `false`. Without `performing` a piece is exactly what it was.

  How a pianist strikes, rolls, holds and keeps time was measured over 88 recordings of 22 of them,
  or taken from a published model. How deep a part goes was set beside one phrase, in the take of it
  that was liked best. What the hand of any other instrument takes of a pianist's was chosen.
  `docs/performing.md` says which figure is which, and how near all of it comes to a pianist. Nothing
  in it is drawn at random.

- [`2b70d4c`](https://github.com/kieranklaassen/live-mix/commit/2b70d4cb5c027dfe92006743a51fd26cb51b613d) Thanks [@claude](https://github.com/claude)! - A part of a piece can make room for several others. With `"duck": ["keys", "kick"]`, or with
  `"by": ["keys", "kick"]` beside how far and how long, held strings step back for the hand that
  plays a figure and for the kick, as far for one as for the other. Up to eight parts stand in
  the list, and a drum of a kit is named after its part there, as in `"drums.snare"`. Before,
  this took a part of its own that played all their strokes and was not heard, which the report
  told as a fault. The report names each of them where a part steps back too far, and what it
  offers to try goes on making room for all of them.

- [`4bffb4c`](https://github.com/kieranklaassen/live-mix/commit/4bffb4c9d07ece0725f73e80238ba44409d39765) Thanks [@claude](https://github.com/claude)! - A person's own sounds, found by what they are. `DiskLibrary` (`./node`) is handed a folder
  and reads every sound file in it: WAV, AIFF, FLAC and, where ffmpeg is installed, the rest. It
  hears what each one is (a kick or a pad, a hit or a loop, its note, key and tempo) and keeps that
  with how sure it is and where it knows it from: what a person said, or a model, what the file says
  of itself, its name and its folders, or its sound alone. Files named by note, and SFZ and DSPRESET
  files, become instruments. `search` finds a sound by words, by key and tempo, or by another that it
  should be like, `audio` has its samples, and `correct` takes a person's word over everything else,
  also that a sound is not to be used again and why (`rejected`). The files stay where they are and
  are never written to. What was found is kept in `~/.live-mix`, or in the folder that
  `LIVE_MIX_HOME` names, and the next scan reads only what has changed.

  What a person already owns is read as well: the drum racks, instrument racks and sampler presets
  of Live (`.adg`, `.adv`), the instruments of the sampler in Logic and GarageBand (`.exs`), also
  those whose notes lie in one long file, and Apple's loops (`.caf`), with the beats, the key and the
  words that they are filed under. What a rack or an `.exs` names is looked for in every folder that
  was added, what an SFZ or a DSPRESET file names from where that file lies, and nothing outside those
  folders is opened. An instrument that lacks the sounds of a pack says which pack it is, and plays
  once that folder is added. Where there is no ffmpeg, a Mac's own `afconvert` unpacks what is packed,
  all but OGG. Tried on a Mac over ten real files, the two gave the same number of frames, one of them
  a frame later.

  `./library` is the part of it that needs no disk, for a page that is handed files: `decodeSound`,
  `hearSound`, `SoundLibrary`, and `planFit` with `fitLoop`, which bring a loop to another tempo and
  key. See docs/sound-library.md.

- [#202](https://github.com/kieranklaassen/live-mix/pull/202) [`d0f6e4e`](https://github.com/kieranklaassen/live-mix/commit/d0f6e4e6349f3a12cb75b0b0e8a52aa069b6ceaf) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Tunings for a piece's keys: `tuneKey(key, { tuning, root, chordRoot })` from `./dsp` turns a key into the fractional key it sounds at in Equal, By ear, Just, Pythagorean, Meantone, Slendro, Pelog, Rast or Bayati, with `KEY_TUNINGS`, `KEY_TUNING_LABELS`, `KEY_TUNING_SCALES` and `isKeyTuningId`. The root keeps its equal pitch in every tuning. `renderPatch`, `renderFactorySound` and `renderGeneratedSound` take `keyTuning`; a kit, and a sound made from another one, keep their own notes, and without one every render is as before. `GeneratedSound.steady` says a generated sound's tones loop whole. Measured offline in Node; never heard.

- [#200](https://github.com/kieranklaassen/live-mix/pull/200) [`a3b2d98`](https://github.com/kieranklaassen/live-mix/commit/a3b2d98d2e2cf005ea79de8c4b82cefbb10fa75c) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A rate at the pitch the sound was recorded at: `EngineOptions.keepPitch` takes the `signalsmith-stretch` factory, and `engine.preparePitch()` makes one `PitchKeeper` per audio track, which each track's voices are summed into ahead of its strip while the transport runs at another rate, shifted back by `−12·log2(rate)` semitones. Out of the path at rate 1. `IoLatency.keptSec` is what the keepers hold the sound back by (0 at rate 1), and `ChannelStrip.keepPitch(node)` sums a strip's sources into a node ahead of it. Never heard in a browser.

- [`26fa342`](https://github.com/kieranklaassen/live-mix/commit/26fa342d5b160a210f859cfc9a0f428aa352edda) Thanks [@claude](https://github.com/claude)! - A struck or plucked instrument made of recordings rings on where a recording stops while it
  still sounds. The louder strokes of a sampled piano are often recorded for a few seconds only,
  and a held note stopped dead there. Now each note that it is made of goes on from there and
  dies away as it does in a longer recording of the same or a near key, or by itself where there
  is none, for 30 seconds at the most. A short hole in a recording is closed. What is bowed,
  blown or sung, loops, kits and single recordings are left as they are. `"range"` on a part
  says how many decibels lie between `pp` and `ff`, from 3 to 40, and `describe_sounds` tells how
  many the recordings of an instrument had. Without it nearly every instrument of recordings goes
  16, whatever was recorded. A piece that was made before comes out otherwise where a note of it
  comes to such an end or such a hole. An index of the sound library that is there already reads
  its instrument files once more at the next scan. Ids stay.

- [`3426be2`](https://github.com/kieranklaassen/live-mix/commit/3426be23a1366c59d923bda3b251eea40f9937d4) Thanks [@claude](https://github.com/claude)! - A person's own sounds are known by their whole name, and found the way a person asks for them.
  A name is read with its folders, and what both say outweighs one word or one code that says something
  else. `no kick` says what is not in a loop, a loop of claps is `clap` and no `beat`, a riser made of
  strings is `riser`, and an upright is a bass or a piano by the notes that it reaches, or is told as
  both. A whole track is no loop, drums have no key, a mix in a key is no `beat`, and the number of a
  drum machine is no tempo. No folder has to be scanned again for it.

  `find_sounds` takes `without vocals` and `no kick` as what is not to be there, brings a sound that
  is asked for by its own name first, takes one number for `seconds`, and is a list of what a person
  has where it is asked for a `kind` or a folder without any words. A tempo and a key that fit count
  for more than a mood. Another note or key than was asked for counts against a sound, and the right
  one makes no other instrument of it. A kick or an 808 is meant to be struck once where nobody says
  `loop`, and a name with every word that was asked for comes before one that has some of them.

  From code a search takes `anyNote: true` for what is played at any note, as a part of a piece does. A
  key or a note in the words then only says which of two that are alike comes first.

- [`083f256`](https://github.com/kieranklaassen/live-mix/commit/083f2564bead9b227e7e5345d2de9f6fc29a0873) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The steady clock follows a rate. `steadyClock().read(reading, now, rate)` takes the rate the clock it reads is played at: between readings the steady time moves by `rate × elapsed`, and the lead it may run ahead of a reading is 10 ms times the rate. A change of rate alone is not a jump, so 1.5x to 2x glides; a seek is still taken at once at any rate. With no rate given it is 1 and the times are unchanged. Nothing in the motion folder reads a clock: the caller hands it the rate as it hands it `now`. Checked by the motion unit tests only; not yet watched in a video editor's preview played fast on a Mac.

- [`d5ff11d`](https://github.com/kieranklaassen/live-mix/commit/d5ff11d1bbc44dfe4accba231d11f610c9f31edc) Thanks [@claude](https://github.com/claude)! - A visual style can be drawn in a preset: a variation, where the knobs stand, and a world (the kinds' colours, tones, light, pace, framing, mist, and up to eight numbers the style's own shader reads as `uOwn`). `setVisualPreset`, `loadVisualPresets`, `loadPresetWords`, and a `preset` on a visual, written only where there is one. A style without one is drawn as before.

- [`5753123`](https://github.com/kieranklaassen/live-mix/commit/575312318fb1fd62184ccf6b275c6f20473205b5) Thanks [@claude](https://github.com/claude)! - Ten presets for each of the 141 visual styles, 1,410 in all: a style drawn in another world of the same kind, with numbers of its own that the style's shader reads, colours, light, pace and how the eye stands to it. `loadVisualPresets(style)` loads those of one style, and `loadPresetWords()` the names and sentences of all of them (docs/visuals.md). Every shader reads four to eight numbers of its own; with none of them set a style draws the picture it drew before.

  A style's own numbers are written into its program as plain numbers rather than read from a uniform, so what a preset does not use costs nothing: each set of numbers is a program, compiled when it is first drawn, and the picture that was there stays up until it is ready.

- [`541b265`](https://github.com/kieranklaassen/live-mix/commit/541b265ce6f0cd29f6b7402acc6207a09e34de40) Thanks [@claude](https://github.com/claude)! - A visual can be drawn in a look that is no preset's. `newLook({ kind, base })` makes one by chance: a variation of a preset, of another look or of the style as it draws itself, bred from the style's presets and looked at before it is handed over. A visual carries a look by value (`world`, `called`), `visualLook` reads the one it is drawn in, and `addVisual` and `setVisualPreset` take one where they take a preset (docs/visuals.md). Frames carry its world, so a second window draws it too.

- [#171](https://github.com/kieranklaassen/live-mix/pull/171) [`9d1e21c`](https://github.com/kieranklaassen/live-mix/commit/9d1e21c77aa69931c9be1fe5cbcba64b4ddc338a) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A source in one channel played at three levels, by what its strip had been used for: as loud as it came through a strip with no nodes yet, 3.01 dB quieter each side once the strip's nodes were made (the first touch of a fader, a pan, a mute or an insert), and as loud as it came again with a compressor, a WASM device or anything else ahead of the pan that gives two channels out for one in. So a voice recorded in one channel was 3.01 dB louder with a compressor in its chain than without one. A StereoPanner has two laws, equal power for one channel and unity at the centre for two, and which it used went by what it was fed. The pan stage of a strip, of a rack's chain and of the utility now takes two channels whatever it is fed (`createPan`), so one channel plays as two alike channels do.

  **Levels that change**, which is why this is a minor bump. A source in one channel is up to 3.01 dB louder at the centre than it was (0 dB each side, from -3.01 dB) wherever a pan stage was fed one channel: a strip whose nodes are made, a strip with no nodes that plays into a group (the group's own pan took the 3 dB), a rack's chain and the utility. Panned hard to one side it is 6.02 dB louder in that side, as two alike channels always were. Whatever is after the pan hears the same rise: a post-fader send, a meter's tap, and a group's or the master's compressor, limiter or ducker, whose gain reduction moves with it. What was fed two channels plays as it did: a source in two channels, a source through a compressor or a WASM device, one that shares its strip or its group with a source in two channels, and a strip with no nodes that plays straight to the master. No `AudioParam` event changes. `createPan` is exported for a host that makes a pan stage of its own.

- [#88](https://github.com/kieranklaassen/live-mix/pull/88) [`cf5a370`](https://github.com/kieranklaassen/live-mix/commit/cf5a37081492106b9d273631b18c19eaa57b4a18) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Plates for the ambient effects (`./react`): twenty-two more skins in `DEVICE_SKINS`, so a chain drawn with `skin={deviceSkin}` shows each of them as its own object.

  - Analog Delay, Analog Drive, Cascade, Echo Memory, Glitch, Half Speed, Low Bitrate, Micro Looper, Noise Floor, Octaves, Pad Follower, Patina, Pitch Shifter, Radio, Re-amp, Shaped Reverb, Stereo Detune, Sustain, Swarm Reverb, Vintage Digital, Vinyl and Vowel Reverb each have a plate colour of their own, a finish, a knob cap, four knobs on the face and a picture that follows the settings: Loss on Low Bitrate throws blocks away, Shape on Shaped Reverb redraws the envelope, Medium on Patina changes the glyph.
  - The new pictures stand clear of the name tag along the plate's foot.
  - No API change: `deviceSkin(device)` answers with the new skins, and `PLATE_PALETTES` carries their colours.
  - A knob's name on a plate is no longer cut with an ellipsis: a name of two words takes two lines, and a long word is set tighter (`lm-plate__knob--tight`).

- [#68](https://github.com/kieranklaassen/live-mix/pull/68) [`6d07790`](https://github.com/kieranklaassen/live-mix/commit/6d077901ba248f6021473837669fe71bd5fdf9ea) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Three mix devices made for ambient sound, and readings a device can report about its own work.

  - `ambient-eq`: broad tone controls (low cut, low, body, presence, air, high cut) and Clear, a slow spectral compressor that turns down a band that rings on above its neighbours once layers and reverbs have built up, and leaves a lone note alone.
  - `ambient-comp`: a seconds-scale leveller. Its detector ignores what is under a set frequency, so sub rumble does not drive it; with Tails on Hold it stops releasing while a sound dies away, so a tail keeps its own shape; a low drone passes without distortion at its fastest settings.
  - `ambient-limiter`: the true-peak brickwall behind a slow ride stage that turns a sustained over down smoothly first, so a drone leaning on the ceiling stays clean and one loud moment is soon over. 77 samples of latency at every sample rate (`TruePeakLimiter::prepare` takes an optional fixed lookahead in frames).
  - Meters: a spec device's manifest takes `meters`, its class a `float meter(int index) const`, and the module exports `device_meter`. `WasmDevice` is then a `MeteredDevice` (`meters`, `meter(name)`, `watchMeters()`; `isMeteredDevice`, `DeviceMeterSpec`), the worklet posts the readings 30 times a second (`DEVICE_METER_HZ`) only while something watches, `useDeviceMeter(device, name)` samples one on frames, a descriptor carries `meters`, and `DevicePanel` shows each reading in its title bar while the device is on. All three devices report `reduction` in dB.

- [`c9c250a`](https://github.com/kieranklaassen/live-mix/commit/c9c250af66b430f3a400f5fee6d33f0cb488d2c9) Thanks [@claude](https://github.com/claude)! - An agent is told how music and sound effects are made with this package. It brings six skills, plain
  Markdown as the open specification of agent skills has it: `skills/make-music`,
  `skills/make-music-from-a-story` for a piece that tells something and ends,
  `skills/make-sound-effects`, `skills/make-game-audio` for all the sound of a game,
  `skills/use-sound-libraries` for the folders of loops and samples that a person owns, and
  `skills/make-instruments-from-samples`. Each has the pages it sends an agent to, and a test reads
  every example in them the way the tools do. The tool `music_guide`, the first in `HEADLESS_TOOLS`,
  answers with the same pages for a model that has no skill files, one page to a call. It begins with
  the first one, which names all the others, when it is asked for nothing.

  The repository is a plug-in of agent programs as well. `claude plugin marketplace add
kieranklaassen/live-mix` and `claude plugin install live-mix@live-mix` give an agent the skills and
  start `live-mix mcp` for it, once the package is on npm.

- [`e0bf044`](https://github.com/kieranklaassen/live-mix/commit/e0bf04413bb86fd3a094c31e9041979c4236b1ef) Thanks [@claude](https://github.com/claude)! - A model makes music and sound effects, and finds the sounds for them. `./headless` is the engine
  with no browser. A piece of music is a document: its parts with their sounds and effects, its
  sections with the notes, chords, steps and loops they play, its form and its mix. `checkPiece`
  reads one and says what is wrong where, with the nearest thing that is right, and `renderPiece`
  makes the samples, the same ones every time. `renderSound` does so for a recipe of a sound
  effect, and 227 of those are in `RECIPES`. `reportPiece` and `reportSound` say what came out:
  loudness, the balance of the parts, what hides what, and the problems worth mending, measured and
  never heard.

  All of it renders on `HeadlessContext`, an offline audio context that needs no browser.
  `headlessContext()` hands one to `renderOffline` and `renderScore`, so a graph or a score of your
  own renders in Node as well, and `bounceScore` does that for a score in one call. `Pool`
  (`./node`) spreads the work over a thread for each core.

  `HEADLESS_TOOLS` puts that in a model's hands as tools, each with its description, the JSON schema
  of what it takes, and the function that does it. They find a sound in plain words and tell what is
  known of it (`find_sounds`, `describe_sounds`), make music and sound effects and change what was
  made (`make_music`, `make_sound`), and measure any of it (`measure_audio`). For a person's own
  sounds they take in a folder and list what is there (`add_sounds`, `sound_folders`), fetch more
  from a link (`fetch_sounds`), and put right what the library says of a sound or mark it as not to
  be used (`label_sound`). For a game they play all of its sound with a script of what happens in it
  (`rehearse_game_audio`), and make the files that it ships (`bake_game_audio`). There are three ways
  in. Code calls `callTool` over a host, which is `nodeHost({ out })` of `./node` on a person's
  machine. A terminal runs the package's new program, `live-mix <tool> <arguments>`. And a client of
  the Model Context Protocol starts `live-mix mcp`, or is answered by `serveStdio`. What is made
  lands in one folder as numbered versions of a WAV, its document, its report and a picture, and
  nothing that is there already is ever written over. Only the files that a game ships keep their
  names, and a bake writes over those of the bake before it.

  See docs/headless.md, docs/pieces.md, docs/sound-recipes.md and docs/mcp.md.

- [`fa39ac5`](https://github.com/kieranklaassen/live-mix/commit/fa39ac5a3340e2f6d39a62a3fbb4eea942df64fe) Thanks [@claude](https://github.com/claude)! - The bank has an electric piano that opens up the harder it is struck, with a felt piano quietly
  under every note, in a small room: `tines-over-felt`. The electric piano alone is the new preset
  "Clean and open" of `tine-piano`. The felt piano plays the very notes that are played, by a ninth
  rule of the note maker `companion-voice`, Unison, which has two presets, "Under one hand" and "An
  octave under". `describe_sounds` says of a sound with such a maker which second instrument plays each
  of its notes.

- [#194](https://github.com/kieranklaassen/live-mix/pull/194) [`0660f53`](https://github.com/kieranklaassen/live-mix/commit/0660f5339a3a5205f0f462b9c241de91a5bfd8f2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Nine devices of beats, pulses, noise and breath: six instruments and three effects, each named for its technique and described by what is heard. Each is a spec device on `cpp/kit` with a native test that measures what it claims, presets of its own (twenty-three or twenty-four on an instrument; sixteen on Ear Shift, twenty-four on Band Pulse and on Winding Down), a description of every control, and a plate of its own colour with a display. The bank gains thirty presets for each instrument and ten chains for each effect, which makes 1,304 presets over sixty-one instruments and 364 chains over ninety-eight effects. Every preset takes its figure from a rate or a shape that research has used, or from a place where beating is already an instrument (paired bars, a struck bowl, a detuned rank, two strings on one note), and its description gives the figure and what is heard. Each device was built by one worker and checked by a second. None is an emulation of a product, and none has been listened to: every trait is held by a measurement, and `docs/devices.md` says for each one what is weak or unproven and where a first listen should go.

  `docs/concepts/beats-and-pulses.md` is new: what each technique is, what research has found and what it has not, the table of sources the presets are drawn from, where a beat between the ears survives in a mix (it needs headphones, and a pan, speakers or a reverb's tail put it in the air), and the cautions the research gives. No device text promises a listener anything.

  Binaural, Twin Bars, Ear Shift and Still Point have an Ears control, one law that splits two parts between the ears: at 1 each ear has one part, and at 0 both ears have both and the beat is in the air, for speakers. Where the two parts are a pair of tones, the left ear has the higher one on every device.

  Instruments:

  - `binaural` (Binaural): on headphones each key is a pair of warm tones a few hertz apart, one to an ear, heard as a beat between the ears; a bed of coloured noise can lie under it, and Beat can glide to a Target over minutes.
  - `isochronic` (Isochronic): each key is a tone, or a band of noise at the key, switched on and off evenly by one pulse that all keys share, with its Duty, Edge and Depth; Offset sets the right ear's pulse behind the left's, and Rate can glide to a Target over minutes.
  - `coloured-noise` (Coloured Noise): a held key opens one bed of noise, from white through pink to brown at one level, with low and high cuts; keys can tint it with a faint pitch, and a slow drift that keeps no beat moves it.
  - `breath-pacer` (Breath Pacer): a swell of air and tone shaped by In, Hold, Out and Rest in seconds, with a soft mark at each turn; it starts at In with the first key and can slow down over minutes. Its description ends with a plain caution.
  - `still-point` (Still Point): held keys are warm steady tones and one sine sweeps slowly back and forth through them, so the beat with each key slows to stillness as they meet and speeds away after.
  - `twin-bars` (Twin Bars): on headphones each key strikes two bars of metal, wood or glass a few hertz apart, one nearer each ear, so every note beats at one rate from the lowest key to the highest.

  Effects:

  - `ear-shift` (Ear Shift): on headphones any sound beats between the ears; the band between Low and High is moved up by half of Beat in the left ear and down by half in the right. It has no Mix.
  - `band-pulse` (Band Pulse): pulses only the band between Low and High, up to forty times a second, with a set Duty and Edge, and leaves bass and air steady.
  - `winding-down` (Winding Down): layers of one pulse, each twice as fast as the next, glide together and fade in and out, so the pulse seems to slow, or quicken, without end. It only turns sound down.

- [`0fc3588`](https://github.com/kieranklaassen/live-mix/commit/0fc3588f82b248848ba8bd3466bc1e350ee4f52e) Thanks [@claude](https://github.com/claude)! - Five devices: three instruments and two effects. Each is a spec device on `cpp/kit` with a native test that measures what it claims, twenty-four presets of its own, a description of every control, and a plate of its own colour with a display that draws the device's own law. The bank gains twenty-four presets for each instrument, ten chains for Silent Keys and eleven for Buzzing Bridge, which makes 1,408 presets and 385 chains.

  Instruments:

  - `tierce-bells` (Tierce Bells): cast bells whose third is a control. It can stand anywhere from narrow minor to a fourth, follow the key of the music, or glide from one third to another inside a single strike.
  - `wheel-and-dog` (Wheel and Dog): a wheel that bows two melody strings and three drones without end, with a loose bridge that barks when a push of the wheel is sharper than its threshold.
  - `hand-horn` (Hand Horn): a natural horn with a crook and a hand in the bell. The notes the tube gives are open; every other key is stopped by the hand, darker the further it moved.

  Effects:

  - `silent-keys` (Silent Keys): strings under a chord that is held down without a sound, or a walk of chords. Whatever plays wakes only the partials it shares with them. Its roots and keys move with the bank's key.
  - `buzzing-bridge` (Buzzing Bridge): the buzz of a curved bridge, a membrane, loose shells, leather or paper, set off by the level and the pitch of the sound and climbing through its partials as it dies away.

  Nothing has been listened to: docs/devices.md says for each device what measurement found weak.

- [#40](https://github.com/kieranklaassen/live-mix/pull/40) [`e128b3e`](https://github.com/kieranklaassen/live-mix/commit/e128b3e5a5e5ab1d12818ecb747f3e79b662bcf5) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Real-audio browser golden (`browser-tests/`, `pnpm test:browser`,
  `scripts/ci-local.sh --browser`, `browser` CI job): headless Chrome with a real
  `AudioContext` renders a scripted session through the real engine, worklets
  and WASM on an `OfflineAudioContext`, plays it live and captures the master
  through the recorder worklet; asserts the real offline schedule equals the mock
  golden, and the live capture matches the render within loudness and spectral
  tolerance; plus a playground smoke.

  Fix it found: `LaneWriter` and `ClockLaneWriter` now hand a segment to the
  graph whole as soon as the write window reaches into it (Chrome renders a ramp
  issued after its segment began as a jump to the interpolated value). Same
  events, issued earlier; `writtenUntilSec` now lands on segment ends.
  `segmentEndAfter(lane, sec)` is exported from `ParamLane`.

- [#82](https://github.com/kieranklaassen/live-mix/pull/82) [`473ac06`](https://github.com/kieranklaassen/live-mix/commit/473ac065a31c391ed02a9447c32eda85d9a834e9) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A device of a chain is moved by taking its title bar, as a device is in a rack.

  - `DeviceChainView` no longer uses HTML drag and drop. A press on a device's title bar (or the grip at its left) that moves becomes a carry: the device's name rides the title row under the pointer, its panel stays dimmed where it was, and a marker (`lm-chain__marker`) stands in the gap it would land in. Letting go puts it there, as one `device.move` under an arbiter and a rebuild of the tail otherwise; Escape leaves it where it was. A device goes past a neighbour when the pointer is past that neighbour's middle. The chain's nearest sideways scroller scrolls while the pointer is near an end of it. Buttons, the preset picker and knobs keep their own presses.
  - `useChainReorder(onMove)`, `landingIndex` and `markerPosition` are exported for a rack a host draws itself: `data-lm-drag-handle` marks what a device is taken by, next to the kit's own `lm-chain__handle` and `lm-device__header`.
  - `DevicePanel` takes `hint`, a line added to its info text; a chain uses it to say the device can be moved.
  - The marker and the carried name are children of `lm-chain`. A host stylesheet that drew something between devices with `.lm-chain > * + *` should name `.lm-chain__item` instead.
  - `lm-chain__item--over` is gone.

  A plate (`DevicePlate`) in a chain is taken anywhere on its face that is not a control, and takes `hint` like a panel. A device keeps its panel or plate when it moves: the chain keys them by device, not by place. The click that follows a carry presses nothing.

- [#160](https://github.com/kieranklaassen/live-mix/pull/160) [`6985afe`](https://github.com/kieranklaassen/live-mix/commit/6985afe97e0e00dd0ef0f9e615cd80ca17606043) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A clip can take turns, and a variant can be put on a chord by name.

  `Clip.turns` (`{ sourceIds, every? }`) is the source a clip plays on each counted pass: `sourceIds[floor(pass / every) % n]`, a function of the pass alone, so a bounce and a device play the same turn and `setPass` lands on the right one. `AudioTrack` reads it when a start is handed over or a clip is entered partway, on the track's own passes where it has a loop of its own; `SampleRetainer` holds the source a start plays; the score validates the turns' sources (64 at most, `MAX_CLIP_TURNS`), `source.remove` refuses one a clip's turns still name, `clip.update` takes `turns: null`, and the renderer passes a change of turns to the track. A slot's clip keeps its turns too: they are validated, saved, refused a missing source like a clip's, and a launch puts them on the clip it places. `clipSourceOnPass`, `clipSourceIds`, `turnOnPass`, `turnLength` and `sameTurns` are exported. A clip without `turns` plays as it did.

  `varySound` and `renderFactorySound` take `chord` in a variation: steps along the white keys from where the sound is written, −3 to 3, in place of the chord the seed would draw, at any amount. `chordMoves(sound)` lists the steps a sound can take and `soundDegree(sound)` the white key it is written on. Every variant made without `chord` is note for note what it was.

- [#93](https://github.com/kieranklaassen/live-mix/pull/93) [`8db29fb`](https://github.com/kieranklaassen/live-mix/commit/8db29fbfe9413b290c889810f5b6e18dfe381a9c) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A console fader and meter for the kit (`./react`), and the grounds and depth a workstation is drawn with.

  - `Fader` takes `look="cap"`: a slot with a cap that rides it, grip lines and a centre line at the value, in place of the filled bar. A value sits where it did, so a scale drawn beside the fader still fits.
  - `Meter` takes `look="segments"`: bars lit in segments in three zones that stay fixed to the scale (`--lm-meter` up to `warmDb`, a new prop with a default of -12, `--lm-meter-warm` up to `hotDb`, `--lm-meter-hot` above), and a clip lamp that stays lit until the meter is clicked.
  - `heldPeak(previous, db, now, holdMs)` is the meter's peak-hold rule as a function, for an app that prints the held peak as a number.
  - The stylesheet derives fifteen tokens from each theme's own (`--lm-edge`, `--lm-bar`, `--lm-pane`, `--lm-head`, `--lm-line`, `--lm-line-strong`, `--lm-hair`, `--lm-slot`, `--lm-well`, `--lm-cap`, `--lm-cap-edge`, `--lm-meter-warm`, `--lm-shade`, `--lm-shade-in`, `--lm-light`), with formulas of their own for the dark themes. `LM_TOKENS` and every theme are unchanged.
  - Three classes use them: `lm-pane` (the kit inside stands on the pane's ground, with quieter lines), `lm-pane--raised` and `lm-well`.
  - Both looks are opt-in: a `Fader` or `Meter` without `look` is drawn as before.

- [#42](https://github.com/kieranklaassen/live-mix/pull/42) [`48ddf55`](https://github.com/kieranklaassen/live-mix/commit/48ddf5500baa21c9a93b5a16a41255e8d0269a1f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Control surface follow-ups from ambient-live's migration ([#28](https://github.com/kieranklaassen/live-mix/issues/28)): `persist()`
  saves `surface.table` (the state after listeners), not the emission payload;
  `beginLearn(target, { inferMode: true })` re-infers the mode from the new
  source on a re-learn; `ambientLiveMidiMapMigration(targetFor, { outputFor })`
  lets migrated mappings carry knob ranges; `MidiInput` follows `statechange`
  as a listener (or chains an existing `onstatechange`, restored on `close()`);
  `fromMidiAccess(access)` adapts the browser's `MIDIAccess` to `MidiAccessLike`
  without a cast.

  React kit (ambient-live [#29](https://github.com/kieranklaassen/live-mix/issues/29)): `Fader` accepts `axis` as an alias of
  `orientation`; a `meter-border` token draws the meter bar's border;
  `formatControlValue(value, unit, { digits, spacing: '' })` prints `20ms`.

- [#79](https://github.com/kieranklaassen/live-mix/pull/79) [`3ff62dc`](https://github.com/kieranklaassen/live-mix/commit/3ff62dcbdddfb3cf48f5d2fc2d837caa22bfd1f7) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Device plates: an effect in a chain can be drawn as an object of its own instead of a grey panel.

  - `DevicePlate` draws a device from a `DeviceSkin`: a plate colour and finish, a picture of what the device does that follows its settings, four knobs on the face with the skin's cap, a `+n` cell that opens the rest (the plate widens by whole 20 px cells), a name tag and a lamp that is the power switch. Presets, move and remove show while the plate is pointed at, in use or open. Every knob keeps its info text.
  - `DEVICE_SKINS` skins eighteen stock effects (Tides, Expanse, Ether, Cloud, Tape Echo, Shimmer, Tape Loop, Lattice, Chorus, Auto Filter, Tape, Reverse Delay, Spectral Blur, Bloom, Sympathetic, Saturator, Spring, Rotary). `QUIET_SKIN` is the plate of everything else, in the theme's colours. `deviceSkin(device, skins?)` picks one, and gives none to a device that draws itself.
  - `DeviceChainView` takes `skin`: a function from a device to its skin. Left out, every device is a panel as before.
  - `Knob` takes `cap` (`arc` by default, `disc`, `dot`, `skirt`, `pointer`), drawn in `--lm-plate-ink` on `--lm-plate`.
  - Finishes (`matte`, `grain`, `brushed`, `speckle`, `hammered`, `linen`, `fade`, `gloss`) are SVG noise or gradients drawn once; nothing is an image file and nothing runs per frame.

- [#156](https://github.com/kieranklaassen/live-mix/pull/156) [`0052527`](https://github.com/kieranklaassen/live-mix/commit/00525270fbcc10cddb127a913e34cfb3251c7921) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Three node devices do what their settings say, and a bypass no longer moves a sound in time. A cut's Q reaches the browser's filter in decibels, which is what a low-pass or a high-pass reads it in: the parametric EQ's low and high cut and the delay's damping are flat (Butterworth, 3.01 dB down at the corner and never over flat, where they stood 1.7 dB proud just past it), and the `filter` device's `q` is one number for every shape (0.707 a flat cut, 1 level at the corner, 2 a peak of 6 dB), so its "High-pass rumble" loses its bump and "Low-pass gentle" is 6 dB down at its corner (`cutQDb`, `FLAT_CUT_Q_DB`; a lane on `q` still ramps, through the new `ParamScale`). The `compressor` cancels the make-up gain a `DynamicsCompressorNode` adds by itself (`compressorNodeMakeupDb`), so `makeupDb` 0 means none: under the threshold a sound leaves as loud as it came, and the default device is 3.66 dB quieter than it was. Its presets carry what they were getting and sound as before: Gentle 2 → 5.51 dB, Voice 4 → 11.85, Glue 1 → 2.35, Limit 0 → 3.42; a compressor saved with its own numbers needs the same added (3.66 dB at the defaults). It reports the samples the node looks ahead (264 at 44.1 kHz, not 265), in seconds as well. A bypassed device plays its dry signal as late as it reports: a node device, a WAM plug-in and a rack hold it in a delay, a WASM device in its processor, so a bypassed compressor is no longer 288 samples early and a rack's `mix` under 1 no longer combs. `compressor` and `filter` are version 2, and the dynamics display's `nodeMakeupDb` is gone.

- [#161](https://github.com/kieranklaassen/live-mix/pull/161) [`8485935`](https://github.com/kieranklaassen/live-mix/commit/848593549c6de6687f61341e65b2d345120dfce3) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Drums, glitches and loops that keep time:

  - Two instruments whose keys are things, not pitches: `drum-kit` (four kits of
    twelve drums, each a model: kick, sub, snare, brush, rim, hats, shaker, clap,
    toms, tick) and `glitch-kit` (twelve faults: click, pop, pip, cut, static,
    zap, chirp, stutter, buzz, crackle, bit, double). Every C is the kick or the
    click, the octave a key is in tunes it, and a hit is a one-shot. Sixteen
    presets each, twenty bank presets each in a new preset category, `drum`,
    with its own preview phrase. `KIT_INSTRUMENTS` and `isKitInstrument` name
    them: a host that snaps played notes to a scale leaves a kit alone.
  - `FactorySound.bpm`: the tempo a sound that keeps time is written at.
    `soundAtTempo(sound, bpm)` gives it as it is played at another tempo (the
    same strokes on the same beats, as many beats long; echo times and LFO rates
    in its patch follow), and `renderFactorySound(sound, { bpm })` renders it
    there. Nothing is stretched. A sound without a `bpm` is the same object at
    every tempo. `FACTORY_TEMPO_RANGE` is what a tempo is kept inside.
  - 76 such loops in the bank, numbers 301 to 394, of whole bars at 120: 32 on
    the Drum Kit, 20 on the Glitch Kit, 24 pitched pulses on the stock
    instruments. The bank is 176 sounds and 740 presets.
  - `FactorySound.kit`: a sound played on a kit keeps its notes when the key
    moves (`transposeFactorySound` tunes the kit instead), and a variant of it
    takes no chord, drawn or named. A variant of a sound that keeps time moves a
    stroke by 10 ms at most (`VARIATION_LIMITS.beatTimingSec`).
  - `renderPatch` takes `alignLatency`: what the devices report of their own
    delay is rendered on top and left out of the start. `renderFactorySound`
    asks for it for a sound that keeps time.

  Nobody has listened to any of it: levels, onsets, loop joins and kinds were
  measured (docs/factory.md, docs/devices.md).

- [`b70a09d`](https://github.com/kieranklaassen/live-mix/commit/b70a09df8915f6c4c0dffbb4d737465f110f3423) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Eight brushes: every theme gains `brush-7` (a red) and `brush-8` (a purple) with their inks, in `LM_TOKENS`, each theme object and each `[data-lm-theme]` block of the stylesheet, with `lm-swatch--b7`/`--b8`, `lm-stroke--b7`/`--b8`, `lm-vstroke--b7`/`--b8` and `lm-row__swatch--b7`/`--b8`. `BRUSH_COUNT` is 8, so `brushIndex`, `Stroke` and `ChannelRowView` now wrap by eight: a 7 is red where it was a teal (brush 1), an 8 purple where it was brush 2, and a 9 is brush 1. Brushes 1 to 6 keep their values in every theme. Each new brush is at least 3:1 on the lane's ground (`sunken`), its ink at least 4.5:1 on the brush and on the stroke's wash, and the red is at least 12° of hue from `danger` and `record`. `lane-head-width` is 200 px (five columns) in every theme, up from 160 px, so a head with a swatch, a glyph, M, S and a host's menu button keeps at least six letters of its name. Seen in no browser by a person yet.

- [#58](https://github.com/kieranklaassen/live-mix/pull/58) [`9a3b3c1`](https://github.com/kieranklaassen/live-mix/commit/9a3b3c1c86436a267723cb91ddb006ac153b6a57) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Patches and a factory bank. A `Patch` is an instrument with its effects, or an effect chain: `validatePatch`, `createPatchDevice`, `createPatchEffects`, `replaceInserts`, `capturePatch` (core entry). `renderPatch` (`./dsp`) plays a phrase through a patch, or audio through a chain, on the device modules themselves with no audio context: sample-accurate notes, the same result in Node and in a browser, optional seamless loop and peak normalising. On top of both: `FACTORY_PRESETS` (every stock instrument), `FACTORY_CHAINS` (every WASM effect), `FACTORY_SOUNDS` (recipes rendered on demand to paint with), `renderPresetPreview`, `renderChainPreview` and `renderFactorySound`. `wasmDeviceDescriptor` now returns a `WasmDeviceDescriptor` that keeps its `definition`, which is what the renderer runs.

- [`78db7d6`](https://github.com/kieranklaassen/live-mix/commit/78db7d6bb7a278221732009e1c571d55cccc7896) Thanks [@claude](https://github.com/claude)! - Five packs of a hundred presets each, about the bells with a moving third, the
  hand-stopped horn, the wheel with a barking bridge, the silent keys and the
  buzzing bridge. No preset there was before has changed.

  Levels and the distance between presets were measured. Nobody has listened to
  any of it.

- [#81](https://github.com/kieranklaassen/live-mix/pull/81) [`1ad88ad`](https://github.com/kieranklaassen/live-mix/commit/1ad88ad0294dc4b14f98fb486c285401be062c11) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The factory bank in any key, and new sounds from a seed (`./dsp`). `factoryTranspose(key)` is how far the bank moves to sit in a key, `transposeFactorySound` moves a sound there (notes, devices set to a pitch, and the note names in its name and description) and `renderFactorySound` takes `transpose`. `generateSound({ seed, kind, key, degree })` makes a drone, pad, texture, one-shot or short phrase in a key and on one of its chords, the same sound for the same seed, and `renderGeneratedSound` renders it. Also `keyChord`, `chordTakes`, `chordTones`, `chordName`, `transposePatch`, `transposePhrase`, `transposeWords`, `relativeMajorRoot`, `pitchClassName`, `FACTORY_MODES`.

- [#45](https://github.com/kieranklaassen/live-mix/pull/45) [`e56c41a`](https://github.com/kieranklaassen/live-mix/commit/e56c41a1e75231b6a7ef66ed95636d1b9e6b238f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `GridView` in `./react` (U31 follow-up): the session grid — scenes × audio
  tracks over `useSession` / `useSlot`, a slot button per cell with its state
  (press launches, release ends a `gate` slot, keyboard too), scene launch per
  row, per-track stops and stop-all, a quantise selector (`GRID_QUANTIZE_CHOICES`,
  `quantizeKey` / `parseQuantizeKey` / `quantizeLabel`) — styled with the `--lm-*`
  tokens (`.lm-grid*`). The playground gains a "Session grid" section over a
  document-driven `Session` on its demo engine, and the browser smoke asserts it mounts.

- [#91](https://github.com/kieranklaassen/live-mix/pull/91) [`2cbc9b6`](https://github.com/kieranklaassen/live-mix/commit/2cbc9b64ab0bbfc9180ebfdc4186e316b5f56b73) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A hosted plug-in has a plate of its own (`./react`): a chain drawn with `skin={deviceSkin}` no longer shows it as a grey panel between the plates.

  - `hostedSkin(device)` gives a device with an editor a case picked by its id: one of eight colours in `HOSTED_PLATES`, a finish and a knob cap, the same every time. The picture is the plug-in's own window drawn small, with three sliders that follow its first three parameters.
  - `deviceSkin(device)` answers with that skin for a device with `openEditor`. It still gives none to a plug-in that is missing, which keeps its `DevicePanel` and its notice.
  - `DevicePlate` has an `Edit` cell for such a device (`lm-plate__edit`, named `Open <name> editor`) that calls `openEditor()`. The `+n` cell sits under it (`lm-plate__more--second`).
  - A host that passed `deviceSkin` and relied on a hosted plug-in being a panel can keep that with `skin={(device) => (isEditorDevice(device) ? null : deviceSkin(device))}`.

- [#71](https://github.com/kieranklaassen/live-mix/pull/71) [`eba7585`](https://github.com/kieranklaassen/live-mix/commit/eba7585c7a6426c3bdba313d390f25ac8e7587d4) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - An info view for the kit: point at a control and a pane says what it is and what it does.

  - `InfoView` and `useInfo` follow the pointer (and the keyboard focus) inside a root and show the entry of the nearest element that has one. `infoProps(title, text)` writes the two attributes a control carries (`data-lm-info-title`, `data-lm-info`); `resolveInfo` / `findInfo` read them, falling back to a control's `title` tooltip and then to whatever around it has an entry.
  - The kit's controls carry entries: `Knob` and `Fader` take `info` and add how they are worked (drag, Shift for fine steps, what a double-click returns to); `DeviceFrame`, `DeviceToggle`, `ToggleButton` and `Meter` take `info`; `DevicePanel` says the descriptor's description for the device and describes each knob, its preset picker, power switch, readings and remove button; `DeviceChainView` its handle, move buttons and add picker; the strips, transport bar, session grid and version list theirs (`STRIP_INFO`, `TRANSPORT_INFO`).
  - `ParamSpec` takes an optional `description`: what turning the parameter does to the sound. A spec device writes it per param in `device.json`. A parameter without one is described by the common meaning of its name (`paramInfo`: Mix, Attack, Feedback, …) or not at all.
  - Every stock device says what each of its knobs does: all 39 spec devices (in `device.json`), the hand-written WASM devices, the node devices and the ducker, about 580 parameters. The Faust devices get theirs through `describeParams(table, descriptions)`. The node devices and the nine WASM devices that had none gained a `description` of the device too. A test fails when a stock device is added without them.

- [#77](https://github.com/kieranklaassen/live-mix/pull/77) [`2ffc98d`](https://github.com/kieranklaassen/live-mix/commit/2ffc98dcc7ec61b8bcb82e8523a1a596cfd488a9) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A computer key can be a mapping source and something the host does a target,
  so a page can offer a key map next to its MIDI map over one
  `ControlSurface`.

  - `ControlSource` gains `{ kind: 'key', code }`, a key named by its
    `KeyboardEvent.code`. `describeSource` prints `Key 1`; `keyCodeLabel(code)`
    is exported. `isMidiSource` is false for it.
  - `ControlTarget` gains `{ kind: 'action', id }`: a function registered with
    `surface.registerAction(id, run)` (or `resolve.action`). It fires on a press
    or a rise past the midpoint, like a transport target, and has no value.
    `ControlResolver` has an `action(id)` lookup.
  - The kit's device views carry `data-lm-strip`, `data-lm-insert`,
    `data-lm-device`, `data-lm-param` and `data-lm-power`, for a host that
    draws a mapping overlay over them.

- [#139](https://github.com/kieranklaassen/live-mix/pull/139) [`82cf072`](https://github.com/kieranklaassen/live-mix/commit/82cf072fa3569e3d73fa49dd39e32cd5f7897932) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `ambient-limiter` gains Auto gain: it turns a quiet mix up to the ceiling by itself and holds the setting.

  - `autoGain` (0 to 24 dB, 0 by default): how far the limiter may turn the mix up. It works to the line the ride works to (Ceiling − 0.5 dB, read before Gain), so with it on Gain is how far the levelled mix is pushed into the ceiling.
  - It starts at the setting and gives way to what stands over the line. For the first 3 s of sound the first note sets it (50 ms); from then on a sustained over is taken out of it with a 3 s time constant while the ride holds the over down, and is handed back to the ride dB for dB, so the output does not dip. It rises 1.2 dB a minute, never on what is under −45 dBFS, and is kept through a sleep: a tail dies away as it would and nothing pumps.
  - At 0 the device is what it was, sample for sample (`node scripts/same-sound.mjs ambient-limiter --shipped`: defaults, every shipped preset and every parameter it had, swept). Every shipped preset keeps Auto gain at 0.
  - A third reading, `lift`: what the auto gain adds now, in dB. The plate's display counts it into the level arriving and prints it at the foot; Auto gain takes Ride's place on the face, and Ride is behind `+1`.
  - Two presets: "Full level" (ceiling −0.3 dBTP, up to 12 dB) and "Full and dense" (the same, pushed 3 dB into the ceiling). They are held to their own ceiling and gain by the preset tests (`FULL_LEVEL_PRESETS`), where every other preset stays under −1 dBFS and within 6 LU of the dry phrase.
  - `scripts/same-sound.mjs --shipped` plays the presets and sweeps the parameters a device had at the ref, for a device that has gained a parameter.
  - `limitRendered(audio, params)` (`./dsp`): the limiter over a finished render, in place. With Auto gain on it hears the whole of it first and holds the lowest gain it came to from the first sample to the last, which is what an export wants: live the gain is found as the piece plays, and a file would start too loud and come down over its first swell.

- [#83](https://github.com/kieranklaassen/live-mix/pull/83) [`b2362ba`](https://github.com/kieranklaassen/live-mix/commit/b2362ba39c426df07485d87682afbc5f3624e8cd) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Twenty-one effects and four instruments for ambient music: the pitch, drive, lo-fi, glitch, looping and reverb devices the library lacked. Each is a spec device on `cpp/kit` with a native test that measures what it claims, six or more presets of its own, a description of every control, and a place in the factory bank. Each was built by one worker and checked by a second. None is an emulation of a product, and none has been listened to: every trait is held by a measurement.

  Pitch:

  - `octaves` (Octaves): the notes you play one and two octaves down and up, following chords note by note with no audible delay.
  - `pitch-shifter` (Pitch Shifter): two shifted voices in four characters (Smooth, Grain, Vintage, Chords), with a delay and feedback that make the repeats climb or fall.
  - `stereo-detune` (Stereo Detune): a copy a few cents sharp on the left and flat on the right, each a few milliseconds late.
  - `half-speed` (Half Speed): what you are playing an octave down and twice as slow, in cycles that chop or run together.

  Drive and worn media:

  - `analog-drive` (Analog Drive): tape preamp, console, transformer, triode and pentode stages, with the level roughly held as Drive rises.
  - `re-amp` (Re-amp): an amplifier and one of five loudspeakers in a room, with a microphone you can pull back and turn away.
  - `vintage-digital` (Vintage Digital): an early sampler's converters, with true aliasing, hold images, companding and clock jitter.
  - `low-bitrate` (Low Bitrate): a starving audio stream: quiet detail thrown away, with lost and stuck packets.
  - `vinyl` (Vinyl): warp, crackle, pops, a scratch once a turn, hiss and rumble, a worn groove, and a platter that stops and starts.
  - `radio` (Radio): a night-time radio link that fades, with static, whistles and voices pitched wrong on sideband.
  - `noise-floor` (Noise Floor): tape hiss, record crackle, room rumble, mains hum, static or microphone air under whatever is playing.

  Glitch, loops and sustain:

  - `glitch` (Glitch): slices repeated, stuck, reversed or slowed to a stop by chance, as hard cuts or soft stumbles.
  - `micro-looper` (Micro Looper): an always-listening short looper that renews its loop as you play on.
  - `cascade` (Cascade): little loops of what you just played, stacked at octave and fifth speeds in a pattern.
  - `echo-memory` (Echo Memory): an echo under which moments from the last minute drift back.
  - `sustainer` (Sustain): catches what you play and holds it as an even pad; the next chord glides over.
  - `pad-follower` (Pad Follower): a string-section pad that grows out of what you play and follows its harmony.

  Delay and reverb:

  - `analog-delay` (Analog Delay): bucket-brigade repeats that dull as the time gets longer, with chorus and a stepped clock.
  - `shaped-reverb` (Shaped Reverb): a reverb whose level follows a drawn shape instead of dying away (Gate, Reverse, Bloom, Fall, Pulse).
  - `vowel-reverb` (Vowel Reverb): a hall whose tail is shaped by the formants of a sung vowel.
  - `swarm-reverb` (Swarm Reverb): a cavern of short echoes, with a Stretch control that resizes it and bends everything in it in pitch.

  Instruments:

  - `tape-orchestra` (Tape Orchestra): orchestral sections from a strip of worn tape under every key.
  - `west-coast` (West Coast): frequency modulation and wavefolding through a low-pass gate.
  - `zither` (Zither): harp, chord zither and hammered dulcimer, with twelve sympathetic strings.
  - `outdoors` (Outdoors): birds, crickets, frogs, a stream, thunder and wind chimes, synthesised live.

  Also:

  - The noise of Vinyl, Radio and Noise Floor carries on through gaps of about fourteen seconds, so slow playing keeps its bed; after that it fades and an idle track is exactly silent.
  - Every effect cleans its input on entry: one not-a-number or infinite sample no longer lodges in a filter.
  - The factory bank gains 42 chains, two for each new effect, and five presets for each new instrument: it now holds 170 presets for thirty-four instruments and 76 chains.

- [#84](https://github.com/kieranklaassen/live-mix/pull/84) [`ab9ecc7`](https://github.com/kieranklaassen/live-mix/commit/ab9ecc74055be4df1b8d3523174fddbde8d085d0) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Six more grid themes for the kit (`./react`): `dusk` and `night` (dark), `sand`, `groovebox`, `chalk` and `mist` (light).

  - Each is a full token set on the geometry of `graphite` and `paper`, exported by name, listed in `themes`, and carried by the stylesheet as `[data-lm-theme='<name>']`.
  - In all six a brush's ink reads on the brush itself as well as on the field (4.5:1 or better), and the field colour reads on the accent, for text on a lit control.

- [`be43101`](https://github.com/kieranklaassen/live-mix/commit/be43101301a17cd7440aa3873cec204b2f054807) Thanks [@claude](https://github.com/claude)! - `@kieranklaassen/live-mix/separation` takes a track apart into as many stems as a separator names, and every call written against four stems and a remainder compiles and behaves as it did, with the same samples from its default run. `Separator`, `SegmentModel`, `Separation`, `SeparationTracks` and `HybridModelSpec` take the stems' names as a type parameter that defaults to the four; a separator and a model say theirs in an optional `stems`, a `Separation` carries them in `names`, and `stemNames` and `partNames` read a separation's order. A name is a lower-case letter followed by lower-case letters, digits or hyphens, and never `remainder`. `joinSeparators([{ separator, take }])` makes one separator of several, run one after another, each kept for the stems the set takes of it. `splitPart(separation, name, separator, { rest })` answers a new separation in which one part is replaced by a second separator's stems and by what they leave of it, which keeps the part's name unless `rest` gives another; the remainder is not touched, and `report.splits` says what each split measured. `createSegmentSeparator(model, { shifts, seed })` can go over a track more than once, each later pass with up to half a second of silence in front drawn from the seed, and pools the passes; one pass, the default, is the run as it was. `createHybridModel` takes a spec of any stems, and two kinds of model join it: `createWaveformModel` for an export that takes a segment's sound and answers every stem's sound, and `createSpectrogramModel` for one that takes a segment's spectrogram and answers one stem's, with its transform at a size of a power of two times 1, 3, 5 or 15. A `SegmentModel` may say `standardize: false`, a `Separator` may say its `steps(frames)`, and progress is one count whose `total` does not change through the passes of a run and the separators of a joined set. `separationTracks` lays any number of parts, the stems in the separation's order and the remainder last, and counts the score's `master` among the ids that are taken. Three refusals a host of the four can meet: an answer that holds a stem its separator did not name is refused by that stem's name, where the stem was left in the remainder without a word; a part laid on a score at another length or channel count than the remainder is refused by the part's name, where it was laid; and a hybrid spec that names a stem twice is refused by that stem's name, where the refusal named the stem the spec lacked. Also the types `JoinMember`, `JoinedName`, `SplitOptions`, `SplitReport`, `WaveformModelSpec` and `SpectrogramModelSpec`. Checked on stand-ins in Node and, for the bounce of seven and eleven parts, in headless Chromium; with real model files in Node only, on a 10.9 s recording and on it repeated to 35.6 s: the default run the same samples as before, three passes, four one-stem files joined, and a split of the vocals. The waveform kind has run on stand-ins only. Nobody has listened to a stem (docs/separation.md).

- [`cd61d90`](https://github.com/kieranklaassen/live-mix/commit/cd61d90901b018747b91676f466e4348c4e743fb) Thanks [@claude](https://github.com/claude)! - Ninety-five packs about one thing in music, a hundred presets each: 9,500
  presets beside the 2,500 of the packs there were, none of which changed.

  - `FactoryPack.shelf` says which shelf a pack stands on: `scenes` (the packs
    there were), `harmony`, `melody`, `time` and `hands`. The type is
    `FactoryPackShelf`. A pack of the four new shelves has its presets on the
    few instruments its subject is for, and has no sounds and no chains.
  - `FactoryPreset.preview` may be a phrase written out (`Phrase`) as well as
    the name of one of the library's. `previewPhrase` takes both.
  - Eight of the packs are of the note makers: every one of their presets carries
    a `maker`, and many a part with an instrument of its own.
  - `loadFactoryPacks()` fetches the presets a shelf at a time, each a module of
    its own, and hands back one list as before.

  Levels and the distance between presets were measured. Nobody has listened to
  any of it.

- [`12532d6`](https://github.com/kieranklaassen/live-mix/commit/12532d6a174d42bfe96e8e1d4ae1b2a748ac0e65) Thanks [@claude](https://github.com/claude)! - Note makers: a patch may name a rule in front of its instrument
  (`Patch.maker`) that writes notes from the notes played into it. The same
  rule runs in a render (`makePhrase`, `madePhrase`) and live (`MakerPlayer`),
  some of its voices can have an instrument of their own, and it moves with the
  patch's key and tempo. See docs/makers.md.

- [`1ff8ace`](https://github.com/kieranklaassen/live-mix/commit/1ff8ace467b001c78e6fc2eb9eb4e9dfa4a296aa) Thanks [@claude](https://github.com/claude)! - One call makes an instrument out of recordings. The tool `make_instrument` takes the drums of a
  kit, the keys of an instrument with notes, or one recording in which somebody plays single notes,
  and a piece plays what it makes by its name. The recordings can have any names and lie in any
  folders of the library. They stay where they are and as they are: what is made is an `.sfz` in
  `~/.live-mix/instruments` that names each of them by its id. Tuning, levels, a late start and an
  end that was cut are put right by themselves, and that is told. So is what only another recording
  mends, how far the note of a kick is from a key, and how loud an open hat is by the time the closed
  one ends it. A note of one long recording that was let go while it rang is played up to there, and
  rings on. A change is the next version, `attic machine@2`, and a piece keeps the version it was
  made with. `DiskLibrary` (`./node`) has them as `instruments`.

  Drums end each other. An `.sfz` says it with `group` and `off_by`, a drum rack of Live with the
  numbers of its pads, and an `.exs` with those of its groups. All three are read now, so in a piece
  a closed hat ends the open one, also where the hats of one kit are parts of their own, and in the
  music of a game also from its last bar into its first. A zone of the zone sampler has it as
  `choke`, for whoever strikes its notes: the sampler by itself plays as before. A kit whose file
  says so sounds different from before, once its folder was looked through again: that reads each
  instrument file of a library anew, one time. With `performing`, a kit out of a library is played
  as drums are whatever it is called, so one that is named after a piano keeps time too.

  Any `.sfz` of the library can name a sound by its id, `sample=lib:…`, wherever that lies.

  `make_music` tells three things that it left unsaid, and plays each as before: the bars that a
  motif leaves empty where it is all that a part plays, the drums that fall silent where a section
  `like` another writes that kit anew, and a part that is called after one drum and is as loud as a
  whole kit. In the list of what was filled in or mended, a text that only repeats to fill its
  section comes last.

  `skills/make-instruments-from-samples` tells an agent of all this and has a page on kits. See
  docs/sound-library.md and docs/instrument-formats.md.

- [#85](https://github.com/kieranklaassen/live-mix/pull/85) [`5c32454`](https://github.com/kieranklaassen/live-mix/commit/5c32454d6f0155503b518565c99be81474dcf0a6) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Patina: one device that puts a mix on a medium, and fades in from clean.

  - `patina` (category `texture`): six media behind one set of amounts. Medium chooses Reel, Cassette, Vinyl, Radio, Sampler or Valve; Drive is how hard the signal hits it (harmonics and squashed peaks, on Sampler a lower bit depth); Wobble is what moves (wow and flutter on the tape media and the record, fading on Radio, sag on Valve, clock jitter on Sampler); Wear narrows the band (and lowers Sampler's rate); Noise is the medium's own (hiss, crackle and rumble, static and mains hum, converter hash, a buzz); Tone, Output and Mix finish it.
  - Zero is clean: with Drive, Wobble, Wear and Noise at 0 every medium passes the signal within 0.3 dB to 16 kHz, so a host can fade a character in from nothing, and a change of medium is one parameter (a 60 ms dip to the clean signal and back).
  - Level is held for a steady sound at −12 dBFS whatever the Drive. Noise is only made while the device is awake: it carries on for three seconds after the input stops, fades, and an idle track is exactly silent.
  - 271 samples of latency at every sample rate. 1.1% of real time at 48 kHz in WebAssembly at its defaults, 1.3% at its worst. Eight presets, and a factory chain, "Worn tape wash".

- [#99](https://github.com/kieranklaassen/live-mix/pull/99) [`cf1188e`](https://github.com/kieranklaassen/live-mix/commit/cf1188e3968551ff4beba23dde3541d056385e6f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The last eight preset packs, which brings the packs to twenty-five and 2,500 presets.

  - Eight more packs in `FACTORY_PACKS`, each a hundred presets across every instrument, held to the same rules as the first seventeen.
  - Every pack preset has now been measured for cost on a quiet machine: the median is about 3 % of real time and none is over 12 %. Four piano presets that were over (the piano with both its own room and its sympathetic strings on) have one of the two turned off and are levelled again.
  - Two presets of the bank lose a product's name, and their ids change with it, which is why this is a minor bump: `solina-hall` is now `ensemble-strings-hall` ("Ensemble strings, hall") and `ebow-octave-line` is now `sustained-octave-line` ("Sustainer at the octave"). A host that stored either id needs the new one.

- [#113](https://github.com/kieranklaassen/live-mix/pull/113) [`026c96c`](https://github.com/kieranklaassen/live-mix/commit/026c96c6d417330c77faf358f3e4c7a008d51258) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Three stock devices are renamed, because each carried a maker's or a product's name, and a device that is renamed keeps answering to the id it had.

  - **Breaking, in `./dsp`:** `dattorro` is `plate-reverb` (`PLATE_REVERB_DEVICE`, `PLATE_REVERB_PARAMS`, `PLATE_REVERB_DESCRIPTOR`, `createPlateReverb`, `PlateReverb`, `PlateReverbParamName`, `wasm/plate-reverb.wasm`), `zita-rev1` is `hall-reverb` (`HALL_REVERB_*`, `createHallReverb`, `HallReverb`, `HallReverbParamName`, `wasm/hall-reverb.wasm`) and `limiter-1176` is `fet-limiter` (`FET_LIMITER_*`, `createFetLimiter`, `FetLimiter`, `FetLimiterParamName`, `wasm/fet-limiter.wasm`). The old export names and file names are gone. The three `.wasm` files are byte for byte what they were.
  - **`DeviceDescriptor.formerIds`** (and `WasmDeviceMeta.formerIds`): the ids a device went by. `DeviceRegistry.has`, `get`, `describe`, `create` and `presets` find the device under each of them, `resolveId(id)` gives the id of today, and `ids` and `list` show the device once. `resolvePreset` takes a preset object saved under a former id, and so does `useDevice().applyPreset` where the device's descriptor is known. So a score, patch or preset saved before a rename loads the same device with the same settings.
  - **`withCurrentDeviceIds(score, devices)`** moves a score on to the ids of today and leaves instance ids alone; `parseScore(input, { devices })` does it too. A score saved under old ids validates and renders without it.
  - **`describeStockWasmDevice(id)`** (`./dsp`) looks a stock WASM device up by an id of today or a former one, with no registry; `renderPatch` and `canRenderPatch` use it by default.
  - The factory presets, chains, sounds and packs name the three devices by their new ids, and `shipped-presets.json` keeps its rows under the old ids, still checked, beside new rows under the new ones.

- [#85](https://github.com/kieranklaassen/live-mix/pull/85) [`5c32454`](https://github.com/kieranklaassen/live-mix/commit/5c32454d6f0155503b518565c99be81474dcf0a6) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The room placed clips are sent into has a character, and can change while it sounds.

  - `SpaceOptions` gains `levelDb` (how loud the room comes back, −24 to 12 dB), `grain` (0 smooth to 1 rough: the tail thins from dense noise to separate echoes at the same loudness), `driveDb` (0 to 36 dB into a saturator ahead of the room, level held for a steady sound at −18 dBFS) and `driftCents` with `driftHz` (the tail's pitch wanders, from a short delay after the room moved by two slow sines). With all four at their defaults the impulse is bit for bit what it was and the graph has no extra node.
  - `engine.setSpace(options)` puts every audio track in another room while it plays, and `engine.space` reads the room as it stands. A change of level, drive or drift alone is ramped in place; another impulse, or a room that gains or loses its saturator or drift, takes over the sends while the old room rings out and is then taken down (in an offline render, which has no clock to time the tail by, it is kept until the track goes). `AudioTrack.refreshSpace()` does the same for a track made by hand, which takes its `spaceColour` as an option.
  - `SpaceRoom` is the chain one track's sends go into (drive, convolver, drift). Exported with `spaceColour`, `spaceDrift`, `spaceDriveGains`, `grainEchoesPerSec`, `sameSpaceImpulse` and the limits (`MIN_SPACE_LEVEL_DB`, `MAX_SPACE_LEVEL_DB`, `MAX_SPACE_DRIVE_DB`, `SPACE_DRIVE_LEVEL_DB`, `MAX_SPACE_DRIFT_CENTS`, `GRAIN_ECHOES_PER_SEC`).
  - `@kieranklaassen/live-mix/testing`: `MockWaveShaperNode`, `createWaveShaper()` and `shapers` on the mock context.
  - Checked in a real browser (`browser-tests/specs/room-character.spec.ts`): a clean room adds no harmonics, drive adds them and holds the level, drift moves the tail's pitch by what it says, and a change of room mid-sound does not click.

- [`30366c2`](https://github.com/kieranklaassen/live-mix/commit/30366c298058f5a3ad3ad214cd8116e3c2267854) Thanks [@claude](https://github.com/claude)! - An engine can convolve its rooms itself. With `spaceKernel: true` every room on a live context, on a page that is cross-origin isolated, is worked out in WebAssembly on the audio thread in place of a `ConvolverNode`, for a tenth of the time or less and with the same sound. `Engine.spaceKernelReady` says whether it is in use, and `AudioTrack.spaceTailSec` how long a room rings whatever convolves it. A room that has rung out leaves the graph until something is sent into it. The default is what it was.

- [#63](https://github.com/kieranklaassen/live-mix/pull/63) [`122096e`](https://github.com/kieranklaassen/live-mix/commit/122096efd9af41de836a8573f76dc8129ec4de6f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - What is under the playhead sounds. Until now the `Scheduler` only handed over clips whose start fell inside the lookahead window, so pressing Play in the middle of a clip, or seeking into one while playing, left that clip silent until its start came round again (in ambient-live: up to a whole 32-second pass).

  - A schedulable can say it `joinsLate` (`AudioTrack` and `StretchTrack` playback and `SampleRetainer` do). On the first pass after a `start` or a `seek` it is also handed every clip the anchor is already inside, with the clock time that clip's start had, and enters it partway. `Schedulable.schedule` gets a third argument, `joining`, for that case; `AudioTrack` then eases the voice in over `JOIN_EASE_SECONDS` (5 ms) through the new `ClipVoiceOptions.easeInSec`, because there is no silence before a join to hide a cut. Equal-power clips are not entered partway.
  - A start such a schedulable declined (the sample had not decoded) is no longer lost once the window has moved past it: it is offered again, as a join, until it is taken or its clip is over. That is what `schedule`'s contract already promised.
  - `Scheduler.rejoin(clipIds, fadeSec?)` puts clips back in step with the transport after an edit: what they have sounding fades out (`REJOIN_FADE_SECONDS`, through `Schedulable.cancel(key, fadeSec)` and the new `AudioTrack.release`), and each one the position is inside is entered again as it now is. A host calls it for the clips an edit touched; `refresh()` still only keeps what sounds and waits for starts, with one addition: a sounding clip cut short of where the transport is now fades out. A sounding clip that could not come back at once is left as it sounds: a schedulable says so with the optional `Schedulable.keeps(key)`, which `AudioTrack` answers for equal-power clips and `StretchTrack` for every sounding voice (its source takes time to build).
  - A handover is remembered until its clip is over, not until the pass changes, on a schedulable that `joinsLate`. So after a loop change (which gives the transport a new pass number), or over the loop's end, `rejoin` and `refresh` still find what is sounding: `rejoin` lets the old voice go instead of starting a second one beside it, and enters a clip heard from the pass before under the start it had.
  - `clipsSoundingAt(clips, positionSec)` and the `WindowClip` type are exported; a schedulable's clips may carry `durationSec`.

  An offline render that starts partway into a score now includes the clips already in progress there.

- [#60](https://github.com/kieranklaassen/live-mix/pull/60) [`21e7d23`](https://github.com/kieranklaassen/live-mix/commit/21e7d230a6add12fb826f6ad2ea3108b1a320cce) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A score can carry the host application's own annotations on the document as a whole: `Score.meta`, a plain JSON object with one entry per concern (a key, a chord loop), written with the new `score.setMeta` operation (`patch`: a value sets an entry, `null` removes it, entries it does not name stay). Like `meta` on a clip or a source it is validated as JSON, saved with sorted keys, undone and redone with the rest of the document, and never read by the library; an empty one is dropped. `ScoreMetaPatch` is exported, and the agent API gains the `score_set_meta` tool under `arrange` consent.

- [#73](https://github.com/kieranklaassen/live-mix/pull/73) [`16883ed`](https://github.com/kieranklaassen/live-mix/commit/16883ed3224bcd47af2bbad973dbd454e9b215d6) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A seed, counted passes and chance on a clip, so what a piece leaves to chance plays the same way every time.

  - `Clip.chance` (0 to 1, absent = 1): how likely a clip is to sound each time its start comes round. The scheduler draws once per clip and counted pass from its seed (`soundsOnPass(clip, pass, seed)`), and on a pass a clip sits out it is neither started nor entered partway. `clip.add` and `clip.update` carry it; 1 is written as none.
  - A session slot's clip carries a `chance` too (`slotClipOf`, the score schema, the agent's slot schema), and launching the slot puts it on the clip it places, so a grid cell sits passes out the way an arrangement clip does.
  - `Transport.pass()`, `passOf(iteration)` and `setPass(pass)`: the counted pass, 0 on the first time through and one more each time the loop comes round. A pause, a seek and a loop change keep it (where `iteration` is new after every re-pin), `stop()` goes back to 0, and `setPass` is a seek to where the transport already is.
  - `Scheduler.seed`, `setSeed(seed)` and `sounds(clip, iteration?)`; `SchedulerOptions.seed`. A new seed while playing puts the clips left to chance in step at once.
  - `transport.seed` in a score (optional field of format 3, absent = 0) and the `transport.seed` operation, which the renderer hands to the scheduler; the agent registry has it as `transport_seed`.
  - `seededUnit(seed, ...parts)`, `seededRandom(seed, ...parts)`, `clipChance` and `normaliseSeed` for a host's own seeded choices.

- [#131](https://github.com/kieranklaassen/live-mix/pull/131) [`0763c85`](https://github.com/kieranklaassen/live-mix/commit/0763c8546e42df4dea109a258fc940c1d8800022) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The last six packs have their hundred sounds (`./dsp`): Austin Slow Brass (3001 to 3100), Sonoran Night Air (12001 to 12100), Berlin Sequencer, 1974 (21001 to 21100), Six Squared (23001 to 23100), Indiana Reel Room (24001 to 24100) and Stairwell Choir of One (25001 to 25100), each its pack's own presets played as drones, pads, textures, one-shots and phrases. `FACTORY_PACKS` says `sounds: 100` for all twenty-five packs now and `loadFactoryPackSounds()` gives 2,500. Nothing a host already has changes: every sound shipped before keeps its number, id, length and loop.

- [#123](https://github.com/kieranklaassen/live-mix/pull/123) [`5fb387b`](https://github.com/kieranklaassen/live-mix/commit/5fb387bf5d218f0f3f18effdee9348b48df0ecbc) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The first four packs have their hundred sounds (`./dsp`): Soft Pedal (2001 to 2100), Museum Window Garden (9001 to 9100), Old Broadcast Hall (17001 to 17100) and Ashram Harp and Organ (20001 to 20100), each its pack's own presets played as drones, pads, textures, one-shots and phrases. `FACTORY_PACKS` says `sounds: 100` for these four and `loadFactoryPackSounds()` gives the 400; the other packs still say 0. Nothing a host already has changes: the bank's hundred keep their numbers, and a pack sound is rendered when someone asks for it.

- [#129](https://github.com/kieranklaassen/live-mix/pull/129) [`830afd0`](https://github.com/kieranklaassen/live-mix/commit/830afd09581351592802164f69dc4fcdab01f4c3) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Five more packs have their hundred sounds (`./dsp`): Cornish Lucid Dreams (6001 to 6100), Coast Fog Four-Track (8001 to 8100), Pulse under the Forest (14001 to 14100), Far North Bowed Guitar (15001 to 15100) and Neon Rain, 2019 (22001 to 22100), each its pack's own presets played as drones, pads, textures, one-shots and phrases. `FACTORY_PACKS` says `sounds: 100` for nineteen packs now and `loadFactoryPackSounds()` gives 1,900. Nothing a host already has changes: every sound shipped before keeps its number, id, length and loop.

  `varySound`: a phrase played round whose first note is written just clear of the start (0.03 to 0.06 s in) keeps that note where it is at double time, as one written nearer the start already did. It no longer comes ahead of where the sound's attack may be.

- [#128](https://github.com/kieranklaassen/live-mix/pull/128) [`9797ed9`](https://github.com/kieranklaassen/live-mix/commit/9797ed917ba71b1adc5d9470648ad5099916dd0a) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Four more packs have their hundred sounds (`./dsp`): Empty Concourse (1001 to 1100), Rosewood Circles (10001 to 10100), Polar Night Signal (13001 to 13100) and Sunburnt Laptop Guitar (18001 to 18100), each its pack's own presets played as drones, pads, textures, one-shots and phrases. `FACTORY_PACKS` says `sounds: 100` for fourteen packs now and `loadFactoryPackSounds()` gives 1,400. Nothing a host already has changes: every sound shipped before keeps its number, id, length and loop.

- [#126](https://github.com/kieranklaassen/live-mix/pull/126) [`6761692`](https://github.com/kieranklaassen/live-mix/commit/676169270aff8afb683e61f8a4cfc1ab3f7a67a0) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Six more packs have their hundred sounds (`./dsp`): Shedding Oxide (4001 to 4100), Faded Nature Film (5001 to 5100), Static Cathedral (7001 to 7100), Park Bench Zither (11001 to 11100), Steel in Slow Orbit (16001 to 16100) and Island Patch Cables (19001 to 19100), each its pack's own presets played as drones, pads, textures, one-shots and phrases. `FACTORY_PACKS` says `sounds: 100` for ten packs now and `loadFactoryPackSounds()` gives 1,000. Nothing a host already has changes: every sound shipped before keeps its number, id, length and loop.

- [#123](https://github.com/kieranklaassen/live-mix/pull/123) [`5fb387b`](https://github.com/kieranklaassen/live-mix/commit/5fb387bf5d218f0f3f18effdee9348b48df0ecbc) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A variant of a factory sound (`./dsp`): the same recipe played once more, differently. `varySound(sound, { seed, chords, speed, pattern, touch })` gives the variant's recipe, `renderFactorySound` takes it as `vary`, and `describeVariant` says what it does. A seed is one variant, always the same one. Each kind of difference (`VARIATION_KINDS`) has an amount from 0 to 1 and `amount` is for every kind not given one; at 0 in every kind the sound itself comes back, so its render does not change. Chords plays the sound on another chord of the key by a weighted choice and moves notes by an octave; speed plays a phrase from half to twice as fast, or one that comes round at half or double time; pattern rests notes of a phrase as a Euclidean rhythm, changes the places of neighbours and thins a chord; touch moves each note a little in time, level and tuning and takes a held chord up at another moment. The instrument, the effects, the length, the loop, the key and the attack stay. `VARIATION_LIMITS` says how far each goes at an amount of 1. Bench: `FACTORY_REPORT=variants`, with `FACTORY_KIND` for one kind alone.

- [#45](https://github.com/kieranklaassen/live-mix/pull/45) [`e56c41a`](https://github.com/kieranklaassen/live-mix/commit/e56c41a1e75231b6a7ef66ed95636d1b9e6b238f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `StretchTrack` (U31 follow-up): a scheduler-driven clip track over
  `StretchSource` with the `AudioTrack` shape — stretch nodes built ahead by the
  preload schedulable, rates from warp markers on `engine.tempo`, semitones, and
  loop regions `[loopStartSec, loopEndSec)` entered anywhere (legato).
  `engine.addStretchTrack/stretchTrack/stretchTracks/removeStretchTrack`
  (`'stretch-track'` change events, PDC paths), `renderer.stretchTrack`/`clipTrack`,
  score audio tracks may set `stretch: true` (renderer option `createStretch`),
  `Clip.loopStartSec/loopEndSec` (validated, kept by `normaliseClip`; the session
  sets them from the slot region so legato loops the slot, not the source tail;
  `AudioTrack` honours them on buffer voices). `Session.liveTrack` finds stretch
  tracks; the offline renderer awaits stretch node builds.

- [#141](https://github.com/kieranklaassen/live-mix/pull/141) [`926cd13`](https://github.com/kieranklaassen/live-mix/commit/926cd13b7312a2259628b47f51f0a2599fa85405) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Tamer: an effect that finds the tones that ring out above the bed of sound around them, as they happen, and turns only those down.

  - `tamer` (category `eq`): six controls. Depth is how much of what stands out is taken away, Sharpness how narrow a thing has to be to count (a twelfth of an octave up to a whole one), Time how fast a cut comes in (it lets go four times slower), From (120 Hz to 2 kHz) and To (1 to 20 kHz) fence in where it works, and Listen plays only what is being taken away.
  - No latency: the sound only passes peaking filters that cut, up to 48 at once, so with nothing to cut the output is the input sample for sample. Two FFTs (4096 points under 1.6 kHz, 1024 above; twice that above 72 kHz, so 88.2 and 96 kHz hear as 44.1 and 48 kHz do) listen beside the path and say where to cut.
  - It needs a bed to stand out of, one that has lasted 0.2 s (0.07 s higher up) and is still there. A lone note, the partials of one note, a note with a hard start and a phrase of clean notes over other clean notes are left alone; a tone standing 15 dB out of noise is taken down by 6 dB at Depth 0.5 and 14 dB at Depth 1, with the bed an octave away moved by less than 0.2 dB. A tone 30 dB or more over what is around it is taken for the sound itself and left alone.
  - What it cannot do: tell a note with noise within some 15 dB under it, or one that stands out of a dense wash, from a ringing tone; touch anything under 120 Hz, or the topmost band; handle a piercing partial of a sound that has no bed at all.
  - A steady cut adds no level anywhere, and at the defaults no band comes out more than 0.05 dB louder. At Depth 1 with Time at 10 ms a fast-moving cut can add a few dB in a narrow band beside the tone it is cutting.
  - Under about 400 Hz its bands are 23 Hz wide, so cuts there are broader and slower.
  - Meters: `reduction` (the deepest cut in force with every cut counted together, dB) and twelve readings that carry the cut at 48 points from 40 Hz to 20 kHz for the plate's display.
  - A plate with its own display: the cuts as they happen, From and To as two points to drag, Depth as a third, Sharpness on the wheel.
  - Ten presets by use, and two factory chains that use it: Smooth long tail and Ringing eased.

  Measured on test signals in its native harness and never listened to. Costs about 0.5 % of real time on a plain signal and about 1.7 % with some twenty cuts at work.

- [`b461b40`](https://github.com/kieranklaassen/live-mix/commit/b461b40cb6c6926fbae66b2dd48439af646b05d0) Thanks [@claude](https://github.com/claude)! - Each of the hundred visual styles of 27 November 2026 has ten presets, and their shaders read all eight of their own numbers. A visual of one of them with no preset is drawn as before.

- [`4ac20f0`](https://github.com/kieranklaassen/live-mix/commit/4ac20f00f70102be59a73fb28aeb86728b5ed933) Thanks [@claude](https://github.com/claude)! - The report on what a model made answers to whoever hears it. Each of its problems and remarks that
  is heard in one place more than in another has the times of that, and `hidden_part` is said of a
  part that is covered in two bars in a row as well, with a change for those bars alone. So a piece
  can have a problem now in which none was found before. `make_reel` cuts those seconds out of a
  piece into one short file, with as many ticks before each place as its number, and with a question
  for each that is answered with yes, no or cannot tell. What they said no to is not asked about in a
  later version, unless a figure of the report says that it got worse by over 3 dB, and the report
  says behind it that it is fine by them. Every fourth such file is a blind one, in which one place
  was spoilt on purpose. `keep_verdict` keeps what a person said, in their words and
  by the codes of the report, beside what the report said of that very version. It then tells how
  often they heard what a report says, what they heard that it did not say, and, once the answers are
  in, which place was spoilt. `close` in a report has what came near to being a problem, and `unseen`
  names what nothing looked at. A new remark, `sudden_end`, is made of a piece or a recording that
  stops and does not die away. Two more tell of notes that no hand plays: `struck_at_once` of chords
  whose notes all begin in one instant, and `one_touch` of a part that strikes all of its notes about
  as hard, but for a bass that a hand plays. What is said of a version beside the one before it names
  each figure that moved by more than a little, another tempo and another key, the parts that play
  something else or another preset, and the problems and remarks that came or went, each with the part
  it is of.

  Sounds are chosen by ear. `try_sounds` plays up to six of them through one and the same passage,
  all equally loud. It is four bars of one tune, which a hand plays from soft to full, with others
  under it in the last two. What a person turns down stays out of every search, and out of what a
  piece asks for in words: a sound, a preset, an instrument, a folder or a series. A number of a
  trial can have a reason of its own, as in `"3: too shrill"`. A folder that is moved on the disk
  stays turned down where it is named again. `allow` takes one thing back and nothing beside it.
  Whoever names a sound that was turned down gets it, and the answer says so before all else.
  `describe_sounds` and `sound_folders` say it as well, `keep_verdict` with nothing sent lists all of
  it, and what a model turned down is never told as the person's word.

  A piece can be read beside recordings that a person names, in place of an even mix. `make_profile`
  keeps twelve numbers of each of them and none of its sound. With `profile` in `make_music` a piece
  goes by them: each report of it says how far it lies from the nearest of them and what brings it
  nearer, and what is missing where it cannot be as loud and as dense as they are. `measure_audio`
  reads any sound beside them once.

  `HEADLESS_TOOLS` has these four tools too. What they keep lies beside the library's index, in
  `~/.live-mix` or in the folder that `LIVE_MIX_HOME` names, and nothing of it goes into the folder
  of what is made. A host of your own needs `records` for that, such as `memoryRecords()`.
  `docs/report.md` says how a report is to be read and how often it stays silent, and the page
  `by-ear` of the skill `make-music` tells an agent how to ask. None of this changes a sample of a
  piece, unless that asks in words for a sound that was turned down.

- [`41e5c7d`](https://github.com/kieranklaassen/live-mix/commit/41e5c7d0f902ef07a9aaa00750a0b9357a3819c5) Thanks [@claude](https://github.com/claude)! - The report says when a groove is bare. Over drums that go round it counts, bar by bar, who
  joins the beat, the bass and the chords: whoever has a rhythm of its own, whoever moves all
  through the bar, whoever still sounds. Where in more than half of sixteen bars or more hardly
  anybody does, it tells the remark `bare`, with what usually fills such a groove: a chord that
  is held, a shaker in sixteenths, a voice that answers while the chords rest. It is counted from
  the notes, so `make_music` with `"check": true` says it before anything is rendered. It says
  nothing of how loud those who join are, and nothing of a piece without such drums.

- [`a0709b3`](https://github.com/kieranklaassen/live-mix/commit/a0709b3e45a0a3d5bc19c938cd51126912e2d7ac) Thanks [@claude](https://github.com/claude)! - The report counts whether a groove goes round. It lays what a part strikes on the steps of its bars
  and sets the bars side by side, whatever notes are in them. Where a rhythm of a bar or a few comes
  back, the line of the part ends with it: `2-bar figure`, or `2-bar figure 4 of 5` where one of five
  stretches is another. The data of the part has it as `figure`, with its length, its row of steps and
  how often it is there. A new remark, `no_figure`, is made where the drums go round and the chords
  over them never settle on a rhythm. That is a matter of taste, so it is not said of a piano that
  plays alone, over drums that change from bar to bar, of a recording in whole phrases, of a tune, or
  of chords that are held. `make_reel` has a question about it for whoever listens, and
  `docs/report.md` says what is counted, what the limits were set by and what it is known to miss.
  `"check": true` says all of it before anything is made. Where a part goes round with the drums,
  `struck_at_once` and `one_touch` no longer say to have a hand play it, and beside other parts they
  name the ones that a hand can play. `one_touch` also says that X, x and o in a `rhythm` tell how
  hard a stroke is, as `@` does behind a note.

  The skill `make-music` has a page on writing one, `grooves`: a rhythm of two bars each for the
  chords and the bass, how it stays the same every time round, what changes in its place, and a piece
  of 24 bars with sounds that come with the package. A second page, `layers`, says what fills such a
  groove: a part that holds, one that moves in sixteenths, one that answers and one that goes on while
  the others go round, how far under the keys each of them lies in an example of 18 bars, and how they
  make room for the figure. The pages `styles`, `variation`, `composing`, `glue`, `recordings`,
  `performing` and `checking` now say that over a drum machine chords and bass keep their rhythm,
  where they had asked for another one each time or said nothing of it. None of this changes a sample
  of a piece that was made before.

- [`aad20a8`](https://github.com/kieranklaassen/live-mix/commit/aad20a840a57c188d75dcb970c10afa9f4848727) Thanks [@claude](https://github.com/claude)! - A game plays all of its sound out of one document. `./game` is an audio engine for a page:
  `createGameAudio({ bank })` is told what happens, by name (`play`, `hold`, `music`, `ambience`,
  `room`, `dial`, `sting`, `say`), and decides what of it is heard, when and how loud. The bank is
  JSON and is changed without touching the game. It has sound effects in several variations, with a
  least time between two of one and a limit to how many sound at once, sounds that go round for as
  long as something lasts and stand somewhere in the world, music that changes at the end of a phrase
  and whose parts come in and leave with what happens, short pieces laid over it, ambience, rooms,
  and spoken lines that the rest steps back for.

  It begins with the first press, as a browser asks, and stands still while nobody looks at the page.
  It loads what the first minute needs and the rest as it is asked for, and beside what plays it keeps
  up to `budgetBytes` of decoded sound. No call throws: `state()` says what is heard, what was dropped
  and why, and what is missing. `readBank` says what is wrong in a bank and where, and `SPACES` has
  the places that a room can be, which a sound effect can be made in as well. A sound that has no file
  yet can be made in the page with `renderSound` of `./headless`.

  Two tools make a bank ready for a game. `rehearse_game_audio` plays it from a script of what the game
  does, before there is a game, and reports when music changed, how loud it was with each set of its
  layers, what was dropped and how far the rest was under each spoken line. `bake_game_audio` makes the
  files, packed, with `bank.json` beside them, and after a change only what was changed. See
  docs/game-audio.md.

- [#177](https://github.com/kieranklaassen/live-mix/pull/177) [`8262671`](https://github.com/kieranklaassen/live-mix/commit/82626717da4eac49c1d1cfcb1e30eca126dde8cb) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The fourth and last batch of the third ambient round: eight more effects, which makes forty in the round and ninety-five effects in all. A wall of fuzz between two reverbs, a reverb whose tail climbs or sinks for as long as it rings, a table of singing bowls tuned to a key, a body to play a sound inside, an amplifier's feedback that never runs away, a path round the head, width by frequency, and the quiet end of a sound brought up. Each is a spec device on `cpp/kit` with a native test that measures what it claims, sixteen presets of its own, a description of every control, and a plate of its own colour with a display that shows what the device is doing and can be taken hold of. Each was built by one worker and checked by a second, who measured it again and put right what that found. None is an emulation of a product, and none has been listened to: every trait is held by a measurement, and `docs/devices.md` says for each one where a first listen should go. Seven of the eight report no latency; Lift looks 288 samples ahead (6 ms at 48 kHz) and reports it. Haze, at 2.1 % of real time at its defaults, is the one effect of the round over the 2 % aim on its default patch; all eight are under the flag at their dearest setting.

  Reverbs and what rings:

  - `haze` (Haze): a short reverb into a soft fuzz into a long reverb, so notes blur, grow overtones as they are played harder and hang as one glowing wall.
  - `spiral` (Spiral): a reverb whose tail is carried by gliding voices an octave apart under a bell of level, so it climbs or sinks for as long as it rings and never arrives.
  - `bowls` (Bowls): a table of metal singing bowls tuned to a key; play in the key and the bowls you touch sing with you and ring on after, each with its own slow beat and its place between the sides.
  - `vessel` (Vessel): plays the sound inside a body that rings: a bottle, a pipe, a shell, a drum or a soundboard, of any size and material.
  - `howl` (Howl): the sound feeds back on itself like an amplifier in the room; held notes bloom into an overtone of the note Distance tunes, and it never runs away.

  Space and width:

  - `around` (Around): moves the sound round your head on a circle, a figure of eight, a swing or a slow wander, by what two ears go by; best on headphones.
  - `spread` (Spread): width by frequency, the bass held in the middle and the top opened wide, on a curve with points to drag, and it can make width where a sound has none.

  Level:

  - `lift` (Lift): brings up the quiet end, so tails, breaths and the air between notes rise towards a line and what is louder than the line is left alone. It reports 6 ms of latency.

- [#172](https://github.com/kieranklaassen/live-mix/pull/172) [`7c33910`](https://github.com/kieranklaassen/live-mix/commit/7c339106e8e3321de04242d99a7d72f29fa7f153) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The second batch of the third ambient round: ten more effects that move a sound instead of adding a tail to it. Bands that swell like water, a breath, a kind of weather, a depth of water, two gates that slide against each other, a whistle sung out of a drone, a ring modulator in key, a vibrato that waits, a flock, and the turn of a year. Each is a spec device on `cpp/kit` with a native test that measures what it claims, sixteen presets of its own, a description of every control, and a plate of its own colour with a display that shows what the device is doing and can be taken hold of. Each was built by one worker and checked by a second, who measured it again and put right what that found. None is an emulation of a product, and none has been listened to: every trait is held by a measurement, and `docs/devices.md` says for each one where a first listen should go.

  Slow movement:

  - `currents` (Currents): splits the sound into bands that each swell, fade and drift from side to side on a slow cycle of their own, so a still pad moves like water.
  - `breath` (Breath): a slow cycle of breathing in, holding, breathing out and resting that opens and closes the level, the brightness and the width of any sound.
  - `pulses` (Pulses): two soft gates pulse the sound on one pattern, the second a little faster, so the two drift apart and come back together.
  - `seasons` (Seasons): one dial turns the year, from a bright quick spring through a warm wide summer and a dark crumbling autumn to a thin frozen winter, and the year can turn by itself.

  Places:

  - `weather` (Weather): leaves the sound out in wind, passing clouds, rain, surf or a storm, each moving its level and tone and adding a thin sound of its own.
  - `underwater` (Underwater): takes the sound under water, muffled, slowly wavering and closing in from the sides, with bubbles rising off the attacks; one knob for how deep.
  - `murmuration` (Murmuration): turns one voice into a flock of up to sixteen that fly around the listener, each with its own distance, delay and bend in pitch.

  Pitch and tone:

  - `overtone-singer` (Overtone Singer): a narrow resonance that steps through the harmonics of a root note and sings a whistled melody out of a drone or a pad.
  - `ring` (Ring): a ring modulator tuned to a note of the key, with a slow drift, that turns plain tones into bells and gongs.
  - `late-vibrato` (Late Vibrato): a vibrato that waits: a held note begins straight and sways more the longer it lasts, and each new note sends everything back to straight. It reports 20 ms of latency.

- [#176](https://github.com/kieranklaassen/live-mix/pull/176) [`80e6ead`](https://github.com/kieranklaassen/live-mix/commit/80e6eade726495a6f7ac9cd5de4f6afac1dda013) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The third batch of the third ambient round: twelve more effects, the spectral ones, which take a sound apart into its frequencies and put it back another way. A stretch of up to a hundred times, a delay that fans a chord out by colour, a flicker inside the partials, a filter that lets through only the notes of a key, a shadow of pure sines, partials pulled apart into bells, organ stops for any sound, a sieve for tones, attacks and air, what a sound shares with its own past, what is quiet turned up, a tone colour learned from one sound and pressed on another, and the body of a sound made larger or smaller. Each is a spec device on `cpp/kit`, working a frame at a time on the kit's `Stft`, with a native test that measures what it claims, sixteen presets of its own, a description of every control, and a plate of its own colour with a display that shows what the device is doing and can be taken hold of. Each was built by one worker and checked by a second, who measured it again and put right what that found. None is an emulation of a product, and none has been listened to: every trait is held by a measurement, and `docs/devices.md` says for each one where a first listen should go. Ten of the twelve work a frame behind the sound and report it as latency, 48 to 192 ms at 48 kHz, which a host that does not compensate will hear. A spectral device's work also comes a frame at a time, so its dearest block costs several times its mean: `docs/devices.md` gives both, and names the four (Stretch, Scale Filter, Sift, Warp) whose dearest block passes 5 % of a block.

  Time and movement:

  - `stretch` (Stretch): plays what is played two to a hundred times slower at the same pitch, a slow cloud that trails behind the playing and runs up to the present again when it has fallen too far back. It reports no latency.
  - `prism` (Prism): splits the sound into colours and delays each by a different time, so a chord unfolds from low to high and every repeat fans out further. It reports 48 ms of latency.
  - `glimmer` (Glimmer): gives every narrow band of the spectrum a small tremolo of its own, so the partials catch the light and let it go while the level holds. It reports 48 ms of latency.

  Notes and partials:

  - `scale-filter` (Scale Filter): lets through only the notes of a key and scale, in every octave, so noise, a field recording or a drum loop comes out as a chord. It reports 192 ms of latency.
  - `sine-shadow` (Sine Shadow): finds the strongest partials of the sound and plays each as a pure sine that swells in behind it and lingers after it. It reports no latency.
  - `warp` (Warp): stretches or squeezes the spacing of the partials around a note that stays put, so strings turn into bells and bells into beating clusters. It reports 96 ms of latency.
  - `stops` (Stops): organ stops for any sound: copies of what is playing an octave below, a fifth, an octave, a twelfth and two octaves above, each on its own drawbar, speaking a little after the note as pipes do. It reports 96 ms of latency.

  What stays and what comes forward:

  - `sift` (Sift): sifts a sound into its tones, its attacks and its air as it plays, with a level and a blur for each. It reports 91 ms of latency.
  - `common-tones` (Common Tones): compares the sound with what was playing a moment ago and lets through only what the two share, so held tones hang on and changes vanish, or the other way round. It reports 96 ms of latency.
  - `reveal` (Reveal): turns up what is quiet inside a sound, frequency by frequency, so overtones, breath and room come forward while what is already loud stays where it is. It reports 48 ms of latency.

  Colour and body:

  - `imprint` (Imprint): learns the tone colour of what it hears, holds it, and presses that colour on everything played after; six colours are built in. It reports 48 ms of latency.
  - `size` (Size): makes the body of a sound smaller or larger and leaves its notes where they are, or moves the notes and keeps the body. It reports 48 ms of latency.

- [#165](https://github.com/kieranklaassen/live-mix/pull/165) [`4b1f7f5`](https://github.com/kieranklaassen/live-mix/commit/4b1f7f56fc76d243f7f637fa1e764aeb93c76cda) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Ten more effects for ambient music, each built on one idea no other device in the library has: echoes placed like stars or like a skipping stone, loops that turn against each other or wear away through a room, a tail that melts, grains that fall, sparks, a cloud with no tail, a sound that walks away, and a round from one line. Each is a spec device on `cpp/kit` with a native test that measures what it claims, sixteen presets of its own, a description of every control, and a plate of its own colour with a display that shows what the device is doing and can be taken hold of. Each was built by one worker and checked by a second, who measured it again and put right what that found. None is an emulation of a product, and none has been listened to: every trait is held by a measurement, and `docs/devices.md` says for each one where a first listen should go.

  Echoes and loops:

  - `constellation` (Constellation): up to twelve echoes scattered over one span of time like stars, each with its own moment, side and brightness, in a pattern that never falls on a pulse.
  - `skipping-stone` (Skipping Stone): echoes that land closer and closer together, softer and duller each time, crossing from side to side; or the other way, slowing down and spreading out.
  - `orbits` (Orbits): two to five loops of unequal lengths record what you play and turn against each other, so the layers never meet the same way twice.
  - `generations` (Generations): a loop that records itself again through a small room on every pass, until what you played has dissolved into the room's own ringing tones.

  Tails and grains:

  - `melt` (Melt): a tail that ages: the longer a sound has rung, the further it sags in pitch, darkens and blurs, or turned the other way lifts and evaporates.
  - `falling` (Falling): small pieces of the sound that each fall or rise in pitch as they fade, from a rain of quick drops to slow sighs.
  - `glints` (Glints): sparse bright sparks, short pieces of what is playing an octave or two up, thrown somewhere between the speakers.

  Space:

  - `fog` (Fog): blurs every attack into a soft cloud with no tail at all: the diffusion of a reverb without the reverb.
  - `distance` (Distance): moves the sound away as air and a room do, quieter, darker, later and narrower, and lets it wander nearer and farther with a bend in its pitch.

  A round:

  - `canon` (Canon): up to four followers repeat what you play, each one gap later and at its own interval, forwards or backwards, and the last can feed the line again.

  In the bank and in the kit: each of the ten has its place in the factory bank, 25 new effect chains, eight of which put two of the new effects together. `cpp/kit/stft.h` (`kit::Stft<Frame, Hop>`, a streaming short-time Fourier transform, with a recipe section "Spectral devices") ships with them for the spectral effects to come.

- [#69](https://github.com/kieranklaassen/live-mix/pull/69) [`22b156e`](https://github.com/kieranklaassen/live-mix/commit/22b156e76a98382cfea68b1e288ff9259c80c450) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The transport has a rate: `transport.setRate(rate)` makes the timeline run faster or slower against the audio clock while it plays (reason `rate` on `onChange`, `transport.rate`, `TransportOptions.rate`), and `position()` / `contextTimeAt()` and `positionFromAnchor(anchor, time, loop, rate)` follow it. The scheduler re-derives pending starts at their new clock times and passes the rate on (`Schedulable.retime`, tick reason `rate`); `AudioTrack` plays linear clips at it the way tape does (`track.rate`, `track.setRate(rate, at)`: `playbackRate`, with a sounding clip's fades and end rewritten), and `LaneWriter` takes it from its window (`LaneWindow.rate`). Equal-power clips, stretch tracks and element tracks keep playing at the clock's speed. At rate 1 every recorded `AudioParam` event and source start is unchanged.

- [`b99bd82`](https://github.com/kieranklaassen/live-mix/commit/b99bd8294ab7c2f49e09e341c8ee5770e459b1b6) Thanks [@claude](https://github.com/claude)! - Twenty-five instruments, with five hundred presets each:

  - Walking Voices, Unsung Voice, Returning Wave, Climbing Gong, Bronze Vowels,
    Turned Time, Night Drum, Undervoice, Dry Brush, Closed Eyes, Common Air,
    Slow Accord, Deep Roots, Rose Window, Clock Room, Bent Blade, Ridge Lines,
    Chord Clock, Setting Glass, Standing Water, Ringing Order, Spun Wire, Flame
    Organ, Wire Lantern and Singing Sand. Each has a plate with a display of its
    own, sixteen presets and twenty in the bank, which is 1,908 presets on 89
    instruments.
  - A set: five hundred presets of one instrument in ten directions of fifty,
    listed in `FACTORY_PACKS` on the new shelf `instruments` with the
    instrument it is of (`FactoryPack.instrument`) and its directions
    (`FactoryPack.directions`). Its presets come with the other packs'
    (`loadFactoryPacks`) and each says its direction
    (`FactoryPreset.direction`). `FACTORY_SET_SIZE` is how many a set holds;
    `FACTORY_PACK_SIZE` is still what a pack of any other shelf does.

- [#38](https://github.com/kieranklaassen/live-mix/pull/38) [`43efa32`](https://github.com/kieranklaassen/live-mix/commit/43efa324b660348782ea212782ef5fae3e0adee3) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Breathwork Live U26 follow-ups: linear fade-outs on `AudioTrack` and
  `ElementTrack` anchor at the current gain before ramping (a fade-out landing
  mid-fade-in no longer snaps to the cancelled ramp's start); `OutputRouter.
setMediaTitle(title, artist?)` and `metadata` for the lock-screen title switch
  at takeover; `ClockLaneWriter` — a clock-anchored, verbatim `ParamLane` writer
  (no join ramps or dedupe, `onEdit: 'rewrite' | 'append'`, override/release) so
  the breath guide can publish its cycles as a lane without changing its events.

- [#32](https://github.com/kieranklaassen/live-mix/pull/32) [`d45a82a`](https://github.com/kieranklaassen/live-mix/commit/d45a82af8357014588ce8e24b334195df04c8409) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Score document, operations, undo/redo, operation log and renderer (U28). The score (`Score`, `format: 1`) is a declarative, seconds-first JSON document — tracks (audio, live, instrument), groups, returns, strips with inserts and sends, clips, automation lanes, modulators and routes, master settings, transport loop — that is the source of truth for arrangement, automation and device graphs. `createScore`, `validateScore` (optionally against the device registry), `parseScore`/`serializeScore` (stable output), `migrateScore`. Every edit is a typed, JSON-serialisable `Operation` (46 types: track/group/return/strip/clip/device/send/lane/modulator/route/transport ops plus `batch`) with pure `apply(score, op)` and `invert(score, op)`; removals cascade and their inverses restore every piece at its index. `OperationLog` is append-only with authors, times and checkpoints; `History` gives undo/redo with one step per continuous gesture (same-key operations from one author coalesce within an explicit gesture id or a 500 ms window); `ScoreDocument` ties them together. `ScoreRenderer` / `loadScore(engine, document)` makes an engine follow the document through its public API — same graph, node order and AudioParam events as hand-driving it (golden test) — with live-input audio left to the app. Engine gains additive `onDispose`, `removeLiveInputTrack`/`liveInputs`, `removeReturnTrack`/`returnTracks`, `removeInstrumentTrack`/`instruments`. Docs in `docs/score.md`.

- [#39](https://github.com/kieranklaassen/live-mix/pull/39) [`4e6ba8a`](https://github.com/kieranklaassen/live-mix/commit/4e6ba8a851701212ed0e0cb455ac439dcc594620) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Agent control API (U29). `AgentController` is a tool surface over the score, the engine and a consumer's session: every U28 operation is a schema-described tool (`strip_set`, `clip_replace_from`, …, 51 in all) beside the coach's intents — `steer_music` (calmer/stronger/more-intense/change/brighter/darker through the Camelot/intensity ladder), `set_intensity`, `set_music_volume`, `set_ambience`, `duck` (softer under voice), `more_space`, `extend_section`, `advance_section`, `set_breath_pace`, `fade_out`, `match_key` — plus `get_state` and `undo`. `call(name, args, { author, dryRun })` validates against the tool's JSON Schema, runs the safety rails, compiles to score operations and effects, applies through `ScoreDocument.apply` with the agent as author, and records an audit trail (`AgentAuditLog`) that cross-references the `OperationLog`. `listTools()`, `toOpenAiTools()` (Responses/Realtime flat or Chat shape) and `toAnthropicTools()` export the catalogue. Rails (`Rails`, `DEFAULT_RAILS`, all configurable) outrank the agent: fader range 0..1, short-term LUFS (−14) and true-peak (−1 dBTP) ceilings read from the master meter (clamp or reject), gain slew (1/s per parameter), no hard mute or near-silence of the voice role while speaking, no muting or removing the music, per-tool rate limits with retry hints, consent scopes (`arrange`, `structure`) for structural operations, extension and fade bounds; dry runs apply nothing and consume no budget. `snapshot()` is a ≤ 2 KB prompt document (transport, section, now playing and upcoming, levels, meters, engaged devices, recent calls) with `diffSince(cursor)` and a settable cadence. The intensity ladder and steering resolver move from Breathwork Live's `musicResolver.ts` into `src/core/music/intensity.ts` (`targetIntensity`, `resolveReplacementTracks`, `rankTonal`). A zero-dependency JSON Schema subset validator (`validateSchema`) ships with it; tests check every tool schema under Ajv 2020-12 strict mode. Docs in `docs/agent-api.md`.

- [#46](https://github.com/kieranklaassen/live-mix/pull/46) [`5066d60`](https://github.com/kieranklaassen/live-mix/commit/5066d6014d32f0479c0abf73db3f78c8b51537d9) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Controller arbitration and version history (U30). `Arbiter` is one gate in front of `ScoreDocument.apply` that every writer goes through — the React hooks (`<LiveMixProvider arbiter>`), MIDI/OSC (`ControlSurface({ write: arbitratedControlWriter(arbiter) })`), the agent (`AgentController({ arbiter })`), automation and the rails — resolving competing writes to the same target by a documented policy (`DEFAULT_ARBITRATION_POLICY`, `policyTable()`, `formatPolicyTable()`): system 4 > human 3 = controller 3 > agent 2 > automation 1; a human or controller write takes a touch hold on its target for `holdMs` (5 s) after the last write or `release()` (`touch()` holds open-ended while a pointer is down); an agent write into a held target is deferred (latest per target, lands when the hold lapses if younger than `deferTtlMs`, else `stale`) or dropped with a reason when configured; automation writes drop and the target's `LaneWriter` is overridden until the hold ends (`automationResume: 'after-hold' | 'manual'`); system writes always land; `lock(target, { author, ttlMs, reason })` refuses everything below the lock's rank. Per-target state (`stateOf`), holds, locks, pending writes and events (`held`, `freed`, `locked`, `unlocked`, `deferred`, `landed`, `dropped`, `overridden`, `resumed`) drive UI badges. `Author.kind` gains `controller` and `automation` (`CONTROLLER_AUTHOR`, `AUTOMATION_AUTHOR`, `SYSTEM_AUTHOR`). `ScoreRenderer` adds `writerFor(target)`, `deviceIdFor(device)` and `writeThrough(target, value)`; `ControlBinding` gains `value(unit)` and `ControlSurface` a `write` hook. Agent calls report arbitration as a `RailNote` (`rail: 'arbitration'`, `action: 'deferred' | 'rejected'`).

  `VersionHistory` saves named versions and milestone checkpoints (`save(label)`, `checkpoint('start' | 'section' | 'end')`, automatic `start` on construction and `load`; `withVersionCheckpoints(session, versions)` adds `section`/`end` from the agent's session hooks), lists them, restores one as a single undoable `score.replace` operation (new; consent `structure` for the agent), removes and diffs (`diff(a, b)` → operation slice when known + `diffScores` field changes with id-keyed paths). Storage is compact — the operation-log slice since the previous version, a full score only at bases (first, after `load`, over `budgetBytes`, every `fullEvery`) — with a `totalBudgetBytes` that prunes the oldest automatic checkpoints (named versions never). `VersionStorage` adapters: `memoryVersionStorage`, `webStorageVersionStorage(localStorage)`, `indexedDbVersionStorage()`. `./react` adds `useArbiter`, `useArbiterTarget`, `useVersions`, `useMaybeArbiter`, `useMaybeVersions`, `VersionList`, `LiveMixProvider { arbiter, versions }`, and `touch`/`release`/`attributed` on the strip and device hooks (the kit's fader, pan and device knobs bracket drags with them). Docs: `docs/arbitration.md`, `docs/versions.md`.

- [#41](https://github.com/kieranklaassen/live-mix/pull/41) [`cf6afa0`](https://github.com/kieranklaassen/live-mix/commit/cf6afa097a8deb9712cb9ece41a4a46e66f230b4) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Session grid (U31, R8): scenes × clip slots over the score with quantised launch and follow actions. Score `format: 3` adds `scenes`, `slots` (one per audio track × scene: a `SlotClip` or a stop, `quantize?`, `launchMode` `trigger | gate | toggle`, `legato`, `follow?`) and `transport.quantize`; format-2 documents migrate (`2 → 3`: empty lists, `'bar'`; format 1 runs `1 → 2` first). New operations `transport.quantize`, `scene.add/remove/move/rename`, `slot.add/remove/update` (a scene takes its slots with it, a track its slots, a source in use by a slot cannot be removed); `normaliseClip` now keeps `warp`/`semitones`. `Session({ document, engine?, tempo?, random?, … })` performs the grid through operations: a launch is `clip.add` on the track's arrangement lane at the next grid line (`'none' | 'bar' | 'beat' | n bars | { seconds }` on the document's tempo map), a stop is `clip.trim` at the boundary plus a fade of the live voice, a scene launch or stop-all is one `batch`/undo step; one clip plays per track, legato carries the position across, gate releases and toggles stop on the grid. Follow actions (`none | stop | again | previous | next | first | last | any | other`, A/B with a probability and a follow time in bars or seconds) are evaluated on the scheduler tick from an injected random source. `quantizeLaunch`, `followTimeSeconds`, `drawFollowAction`, `resolveFollowAction`, slot/scene lookups and defaults are exported; `Scheduler.onTick(listener)` reports every pass with its `reason` (additive; `tick()`/`refresh()` gain an optional reason). `./react` gains `useSession` and `useSlot`. Docs in `docs/session.md`.

- [#33](https://github.com/kieranklaassen/live-mix/pull/33) [`b62b4cb`](https://github.com/kieranklaassen/live-mix/commit/b62b4cb7cba94639f065902d949db2988502729f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Offline rendering, stems, WAV export and live capture (U33): `renderOffline`
  pre-schedules an arrangement from a virtual clock and renders it on an
  `OfflineAudioContext` (deterministic, plugin-delay aligned via
  `alignLatency()`), `renderStems` solos each track in place per render,
  `encodeWav`/`audioBufferToWav`/`wavBlob`/`decodeWav`, and `createRecorder`
  taps the master or any bus/track through a capture worklet
  (`dist/worklets/recorder.js`) or `MediaStreamDestination + MediaRecorder`.
  `./testing` gains `MockOfflineAudioContext` and `scheduleSnapshotOf`.

  Hooks follow-ups: `engine.onChange` (track/group/return/live-input/instrument/
  element-track/bus added|removed, dispose), `Bus.targetLevel` + `Bus.onChange`,
  `engine.ioLatency()` (base + output + live-input latency),
  `LiveInputTrack.inputLatencySec`, change events on `removeLiveInputTrack`/`removeReturnTrack`/
  `removeInstrumentTrack`, `instruments` list;
  `MockAudioContext` takes `baseLatency`/`outputLatency` options.

- [#35](https://github.com/kieranklaassen/live-mix/pull/35) [`605a099`](https://github.com/kieranklaassen/live-mix/commit/605a099348c7d53387544eaaf7563f05d23f4b29) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Score format 2 and score bouncing (U33): `tempo` (TempoMap segments, kept in
  step on the new `engine.tempo`) and `elementTracks` (streamed beds, no strip)
  join the document with a `1 → 2` migration; operations `tempo.set`,
  `elementTrack.add/remove/route/setClips`; the renderer creates element tracks
  through `createElementSource`. `renderScore`/`renderScoreStems` bounce a
  document offline (`renderableScore` drops live inputs and element tracks); the
  score-driven render-equals-live golden compares the offline schedule with a
  live engine following the same document. `scheduleAhead` now awaits decodes
  a tick asks for (`SampleStore.settled()`/`pendingCount`).

- [#28](https://github.com/kieranklaassen/live-mix/pull/28) [`8cb0c8b`](https://github.com/kieranklaassen/live-mix/commit/8cb0c8b3f7b2850387c65806cef18a21f46c678a) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - WebAudioModules 2.0 host adapter (U35) on a new entry, `@kieranklaassen/live-mix/wam`.

  - `WamDevice.create(ctx, urlOrConstructor, { params, initialState, host, importModule, latencySec, id })` loads a WAM 2.0 plugin (dynamic `import()` of its ES module, or an imported constructor), instantiates it in the context's host group and exposes it under the `Device` contract: `getParameterInfo()` → `params` (`WamParamSpec` adds `type`, `step`, `choices`, `exponent` to `ParamSpec`; WAM ids are the param names), `setParam`/`setParams` → `setParameterValues` (clamped, snapped for discrete params), synchronous `getParam` mirror with `syncParams()` for GUI edits and automatic updates from `wam-automation` events, click-free 5 ms dry/wet `bypass`, `latencySec` and `latencySamples` from `getCompensationDelay()`, `getState`/`setState` for the plugin's native state, `createGui`/`destroyGui`, `scheduleParam`/`clearScheduled`/`scheduleEvents`/`sendMidi`, `NoteDevice` (`noteOn`/`noteOff` as MIDI), idempotent `dispose`.
  - `ensureWamHost(ctx, { groupId, groupKey, initialize })`: one `WamEnv` + `WamGroup` per context via the SDK's `initializeWamHost`, cached; only `@webaudiomodules/sdk/src/initializeWamHost.js` is imported so the entry is import-safe in Node/SSR (the SDK index is not).
  - Registry `kind: 'wam'`: `describeWamDevice(ctx, source, meta)` probes a plugin once and returns a `WamDeviceDescriptor` (`url`, `wam` descriptor, default id `wam:<identifier>`); `wamDeviceDescriptor(spec)` rebuilds one synchronously from a persisted table; `registerWamDevice` registers it. `registry.create(id, ctx, { preset, params })` works as for every other kind.
  - `wamDeviceParam(device, name, { stepSec })`: a `ScheduledParam` so `LaneWriter`/`engine.automation` drive WAM params; ramps become `wam-automation` points every 20 ms, cancels clear the plugin queue (plugin-wide, a WAM limit).
  - `@webaudiomodules/sdk@0.0.12` and `@webaudiomodules/api@2.0.0-alpha.6` are optional peer dependencies; `pnpm pack:check` now fails if `.`, `./dsp` or `./testing` reach an optional peer. `docs/wam.md` covers the mapping, licensing, the community gallery, a Faust → WAM recipe and a playground snippet.

- [#44](https://github.com/kieranklaassen/live-mix/pull/44) [`35777c5`](https://github.com/kieranklaassen/live-mix/commit/35777c57126810f76d8341fb53b01ebd9aff5e8b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Agent-authored scores (U38). `SessionScript` is the tuin breathwork skill's three-part script as typed JSON — grounding, active and integration parts with target durations, a breathing pattern each, timed voice cues with `<2s>` pause tags, breath holds, theme and intensity — with `SESSION_SCRIPT_SCHEMA` as the prompt contract a planner fills (the library never calls a model), `validateSessionScript` for the semantics the schema cannot express, `checkScriptCanon` for the tuin / Breathwork Live canon (three parts in order, active always intensity 3, exactly two holds, the closing cue, one sound release two thirds through, cue cadence, "part" never "journey") and `parseSessionScript` tying them together; `sessionScriptPromptContract()` renders schema and rules for a system prompt. `compileScript(script, library, options)` compiles a script into a score deterministically: music selected by a behaviour-for-behaviour port of tuin's `music_selector.py` (`selectTracksForSession`, `selectTracksForScript`) with `pythonChooser(seed)` reproducing CPython's `random.choice` (`PythonRandom`: MT19937, `getrandbits`, `_randbelow`) — 90 parity goldens recorded from the tuin script by `scripts/selector-parity-goldens.py` — full tracks chained with equal-power crossfades (or `fit: 'script'` with pydub's boundary fades), voice clips at part start + 7 s + cue time with a 2 s minimum gap from a `VoiceProvider` (`estimatedVoiceProvider`, `staticVoiceProvider`, `synthesizeVoice` around any async TTS), a ducking lane on the music fader around every cue (−6 dB, 80 ms / 800 ms), an optional looped ambience bed and a breath-guide `inputGain` lane shaped by the breathing pattern (silent through holds, switching at cues that carry a `breathing` override). `compileScriptDetailed` adds the timeline, the selection and warnings; `operationsToLoad` gives the one-batch, undoable operations that put a compiled score into a live document. `renderScriptToWav` compiles, bounces the master through `renderScore` and encodes WAV; a golden asserts a compiled script schedules identically through `loadScore` (live) and `renderScore` (offline). `scriptTools()` / `ScriptAuthoring` add three tools to the `AgentController`: `author_script` (validate, compile, load; `structure` consent; canon breaks rejected with their rules), `preview_section` (a part's timeline; optional seek of a stopped transport) and `render_session` (an offline WAV render job). Consumer tools' declared `rateLimit`s are now enforced by the rails (the controller's `rails.rateLimits` table still wins). Docs in `docs/agent-authored-scores.md`, including the proposal for tuin posting a script instead of rendering itself and the parity status.

- [#59](https://github.com/kieranklaassen/live-mix/pull/59) [`2eaac99`](https://github.com/kieranklaassen/live-mix/commit/2eaac99b837e9a544a6d89bf17cc066d87c3708f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - VST3 and Audio Unit plug-ins as devices (U39).

  - `native/host`: a JUCE 9 program a desktop shell starts next to the page. It scans the machine's plug-ins, loads them into slots, opens their own windows and speaks a small WebSocket protocol on the loopback interface. Built from source with CMake (`pnpm host:build`); its source ships in the package and its binary never does.
  - `@kieranklaassen/live-mix/native`: `NativeHostClient` (the control connection), `NativeDevice` (a loaded plug-in behind the `Device` contract, as an effect or an instrument, live and in an offline render), `registerNativeDevices` / `scanNativeDevices` (scanned plug-ins in a device registry, id `native:<plugin id>`), `registerMissingNativeDevices` (a document keeps a plug-in this machine does not have), `followNativeEdits` (changes made in a plug-in's own window reach the score document, grouped into undo steps) and `bridgeLatencyFor`.
  - `@kieranklaassen/live-mix/native/shell` (Node): `startPluginHost`, `buildPluginHost`, `pluginHostBinaryPath` for an Electron or Tauri shell.
  - `holdRenderAt(context, timeSec, task)`: the one way to pause an offline render at a time, so several callers can share a block. `Device.notice`, `NoteDevice.notesDelivered()`, `DeviceDescriptor.unavailable` and `dynamicParams`, and the `plugin` device category, are what hosted plug-ins needed from the core.
  - `@kieranklaassen/live-mix/testing`: `FakePluginHost`, a host in memory for an app's own tests.

  `DevicePanel` shows a device's `notice`, and a dense knob's value no longer overflows its cell. docs/native.md is the guide.

- [#200](https://github.com/kieranklaassen/live-mix/pull/200) [`a3b2d98`](https://github.com/kieranklaassen/live-mix/commit/a3b2d98d2e2cf005ea79de8c4b82cefbb10fa75c) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Six voice cleanup devices in a new `repair` group, among the stock devices `registerStockWasmDevices` registers (`CLEANUP_DESCRIPTORS`): `de-hum` (the mains hum and its harmonics, 50 or 60 Hz), `de-click` (mouth clicks drawn over by linear prediction; holds the sound about 6.5 ms), `de-plosive` (the lows of a pop, only while it lasts), `de-noise` (a steady noise learned as it goes by minimum statistics and turned down with a decision-directed Wiener gain; holds the sound one 21 ms frame), `de-reverb` (a room's echo and tail by spectral subtraction of the late reverberation; one frame) and `de-ess` (the hiss of an "s", judged against the voice so it works at any level). AudioWorklet devices in TypeScript: one bundled processor file (`dist/worklets/cleanup.js`, `loadCleanupProcessor`, `createWorkletCleanup`, `cleanupProcessorUrl`) and one host class (`WorkletCleanup`) for all six; a click-free bypass to the dry sound held as long as the device holds its own; one meter, `reduction`, the dB taken off lately. The kernels (`createCleanupKernel`, `CleanupKernel`) render offline for tests. Defaults are gentle and suit a speaking voice; each has a few presets. The device category list gains `repair` ("Repair"), after Dynamics.

- [#187](https://github.com/kieranklaassen/live-mix/pull/187) [`5a0a36b`](https://github.com/kieranklaassen/live-mix/commit/5a0a36b16e888a398b851262343e9b7c69f49f2e) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Ways of playing a sound (`./dsp`): twenty named rules in six families (`WAYS`, `WAY_FAMILIES`) that write the notes of a few takes of a sound from the sound's own notes, its key, a seed and one amount, `far`. Where a variant is the sound played once more, differently, a way gives two to eight takes that differ from one another, to be played in turn. `waysFor(sound)` lists the ways with something to play on a sound without rendering, `wayTakes(sound, { way, seed, far })` says how many takes there are and the round the way plays them in (or why there are none), `playSound(sound, { way, seed, far, take })` gives a take's recipe, `renderFactorySound` and `renderGeneratedSound` take it as `plays`, and `describeTake` says what a take does. A take keeps the sound's instrument, effects, length and loop, stays in its key, leaves every moment that holds the note the sound stands on as written, and plays its hardest note as hard as the sound's hardest. A way that gives fewer than two different takes on a sound has nothing to play there. `plays` and `vary` go together (`playAndVarySound`): the way writes the notes and the variant gives its chord and its touch, with every take of a way on the one chord the variant puts the sound on; a variant's speed and pattern are not read where a way has takes. `takeOrder(order, takes, { length, seed, holds })` lists take numbers for a stretch of passes in one of four orders (`TAKE_ORDERS`: in turn, dealt, mostly stays, grows), for a host to name in a clip's turns. Without `plays` every render is what it was. The table is in `docs/ways-generated.md`. Bench: `FACTORY_REPORT=ways`.

- [`7538ab7`](https://github.com/kieranklaassen/live-mix/commit/7538ab7ba39766f5223fb0a02131919799352c6a) Thanks [@claude](https://github.com/claude)! - The report tells three things that a person says when they hear a piece for the first time, and that
  no figure of loudness or of balance shows: a stroke up high that is one short tone and comes back as
  a tick, a noise such as rain or a hiss that stands still under most of the piece, and a recording
  that strays from the beat a drum keeps. Each is said once and before all other remarks, with the part
  it is in, how often or by how much, and what to do about it in words that can be copied into the
  document. Their codes are `ringing_stroke`, `held_noise` and `off_the_beat`. Where a report has no
  problem and one of these, its first line names it, and its last line asks for an answer to it before
  anybody listens. So it does with `no_figure` and `bare`, chords that never settle on a rhythm over a
  drum machine and a groove that nobody joins. A lead or a voice that is cut out of a recording has a new number in the table of the
  parts: how many of its pieces begin inside a phrase. `describe_sounds`, when it is given a `tempo`,
  says how far the hits of a recording lie from the beat, or how much slower or faster it is than it is
  taken for, so that a take can be left out before it is used. `docs/report.md` says what each of these
  looks for, what is let be, what was measured and what is missed. A piece that was made before comes
  out with the same samples.

- [`30c629a`](https://github.com/kieranklaassen/live-mix/commit/30c629a7b08fd6076d5a2ee0c2beeaa06343bb3b) Thanks [@claude](https://github.com/claude)! - What a track sends to a return can come back on the samples on which the track itself is heard. `engine.alignLatency({ sends: true })` holds each way out of a strip back by itself: what it plays into its destination behind its gate, and each of its sends in the send. Where sounds are summed, all that comes in is then as late as the latest of it, and every way a sound takes through tracks, groups, returns and buses reaches the output on one sample, by what the devices on it report. Returns that send to each other wait as one, ahead of where a sound comes into them, and what goes on round them is later by what they take, as it was. Before, a track was held back ahead of its sends, so with a saturator among a return's inserts a click was heard on sample 39 and again on sample 78 at 48 kHz, and what came back from a return was 416 samples ahead of a track in a group with a tape on it. `latencyReport()` then follows the sends as well: each path says whether it `sounds`, and lists what each of its `sends` is held back by and when it arrives. A strip that waits does so behind its gate, so a move of its fader or its mute is heard as much later. It is off unless asked for: `alignLatency()` makes the nodes and the delays it made and gives the report it gave. `renderOffline`, `renderScore` and the renders of stems take `alignLatency: { sends: true }`, and `bounceScore` of `./headless` always asks for it. Live inputs are held back only with `liveInputs`, and what an app connects by itself to a bus or a return is not held back.

- [`24a2da0`](https://github.com/kieranklaassen/live-mix/commit/24a2da0b4df2a55d23416bbb6bb33977e271f256) Thanks [@claude](https://github.com/claude)! - What a person said of the pieces before now reaches the next one by itself. A lesson is read off
  their verdicts and kept nowhere: it begins at the parts they said it of, widens to their role and
  then to the whole piece as other pieces bear it out, and goes on a later word of theirs that the
  matter is fine. That word is on the piece they say it of, and on others only where it is plainly
  meant of those as well: in the very same words, by the code alone, or by the code of what a report
  looks for with a part of the same kind and no place. `make_music` tells whoever writes a piece which
  lessons it breaks while it reads it, before anybody listens, and hands over their own words for the
  matters nothing here measures. `keep_verdict` with `{}` says which lessons hold and where, says how
  each one it names is taken off, with the call where it fits in the line, counts the matters they
  spoke of again and no longer call wrong, and counts apart the lessons nobody has spoken of since, so
  that silence is not read as repair. No word of a model raises, widens or lifts a lesson.

- [`9782d10`](https://github.com/kieranklaassen/live-mix/commit/9782d10fb6c9560a93a312f000653755ea0c3dea) Thanks [@claude](https://github.com/claude)! - `make_music` tells what a person said before in a place of its own, ahead of what was filled in or
  mended, so a long list of mended things no longer cuts it off. It begins with what the piece does again
  that they called wrong, then what they said of earlier versions of the same title, then what they said
  of other pieces, those with the same kinds of parts first, and ends with what they liked. A complaint
  that they did not repeat of a later version is marked as not said again, which is silence and no word
  that it is mended. A complaint from before the newest versions says how many renders there were since. Two
  versions of one piece now count as one piece where a lesson widens, also where the number is at the
  end of the title, and one message kept beside several pieces counts as one telling.

- [`a230e40`](https://github.com/kieranklaassen/live-mix/commit/a230e40649799266c55c9fac19c9d9e7f54d75ab) Thanks [@claude](https://github.com/claude)! - `hasWays` says whether `waysFor` names any way for a sound, and asks no further than the first that has something to play: a list that only shows the mark has it in a third of the time.

### Patch Changes

- [#148](https://github.com/kieranklaassen/live-mix/pull/148) [`7d636c1`](https://github.com/kieranklaassen/live-mix/commit/7d636c156763334b6baae011b5ec2a6b66ec2be2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A WASM device whose output is no number is left behind by a full bypass. One NaN sample at a device's input is enough for a reverb's or a chorus's memory, and everything it puts out afterwards is NaN; bypassing it did not bring the dry signal back, because the crossfade multiplied that output by a wet of 0 and NaN times 0 is NaN. Bypassed, the device now passes its dry input on, fading in over the bypass ramp as beside a healthy device. Finite output is mixed as before, a device that is not bypassed is passed on as it is, and what stands after the device in a chain is not cured by this: a device that has already taken NaN in keeps it.

- [`5c53a39`](https://github.com/kieranklaassen/live-mix/commit/5c53a3918606d51c1c361ecff3737dedf62346be) Thanks [@claude](https://github.com/claude)! - A bypassed device and an aligned strip are exact over a whole render.

  A device the score marks bypassed is made bypassed, where it used to be made working and then switched. `DeviceCreateOptions` has a new `bypass`, which `ScoreRenderer` passes for such a device and `registry.create(id, context, { bypass: true })` hands to the factory. A node device (`NodeDeviceOptions.bypass`) has its dry gain at 1 and its wet gain at 0 as it is made, with no ramp. A WASM device (`WasmDeviceOptions.bypass`), the gate (`WorkletGateOptions.bypass`) and the cleanup devices (`WorkletCleanupOptions.bypass`) are told in their processor options (`bypassed`), so nothing waits on a message. Such a device passes its input, as late as it reports, from the first sample of a render. Before, a node device crossed over 5 ms at the head of a bounce, and a device in a worklet stayed working until the `bypass` message reached it, which in an offline render could be after its first blocks or after its last. A bypass changed later still crosses over 5 ms.

  A factory that does not read `bypass` returns a working device, and the renderer sets `device.bypass = true` on it as before: a rack, the convolver reverb, the worklet ducker, a WAM plug-in, a hosted plug-in, a WASM device on a processor of the app's own, and a device an app registers without reading the option.

  A strip that `engine.alignLatency()` delays comes out late by the count of samples in the report, to the last sample of its sound. `AlignmentDelay` and the delay on a node device's dry path are each a `DelayNode` that keeps two channels whatever feeds it (`wholeSampleDelay` in `core/devices/pdc.ts`). Left to follow its input, the delay was emptied by Chromium when the last source with two channels ended, and the last of the sound, as much as the delay held, was missing from a bounce. A sound in one channel now leaves an alignment stage, and the dry path of a bypassed node device that takes time, as the same sound in two channels. `isAlignmentDelay`, the stage's id and the latency report mean what they did.

  A cleanup device whose source has ended goes on working on two channels. It used to fall to one, and play what it still held of the left on both sides.

  What changes for a host: a recorded graph (`scheduleSnapshot()`, the recording mocks) of a score with a bypassed device no longer holds the two ramps that device was bypassed with, and the two delays above read `channelCount` 2 and `channelCountMode` `'explicit'`.

  Measured in a real browser (`browser-tests/specs/bypassed-and-aligned.spec.ts`, headless Chromium 153 on Linux, 2026-11-22): white noise that ends half a second before the render does, through a bypassed WASM device of 9,216 and of 288 samples, the compressor, the filter, the gate and de-noise, and on a second strip the engine delays by 9,216 and by 288 samples, at 48 and 44.1 kHz and in one channel, each the noise that many samples late, sample for sample. Not tried: another browser, a playing engine, and a rack's own delay lines, which are as they were (docs/concepts/render.md).

- [#148](https://github.com/kieranklaassen/live-mix/pull/148) [`7d636c1`](https://github.com/kieranklaassen/live-mix/commit/7d636c156763334b6baae011b5ec2a6b66ec2be2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `useParamControl` (`Knob`, `Fader`): a press the browser takes back (`pointercancel`) after it has turned the control puts the value back, and what it put back was the value shown, which is the host's rounded to the control's step. A host's value between two steps (a preset's 0.3333 on a knob of hundredths, a fader level that is not a whole tenth of a decibel) came out of a cancelled touch changed to the nearest step. The value the host held at the press is given back as it was, also when the press had turned the control up a step and back down before it was cancelled. An uncontrolled control, and a press let go, are unchanged.

- [`e7204a3`](https://github.com/kieranklaassen/live-mix/commit/e7204a384eba893a57ebb1f830533a802a6ff035) Thanks [@claude](https://github.com/claude)! - `DeviceChainView` draws effects only: the alignment stage the engine puts on a strip is never shown, moved or removed.

  - `engine.alignLatency()` puts a delay stage (`isAlignmentDelay`) on a strip's inserts so its sound arrives with the others. The chain drew it as a device called `pdc-delay`, with move cells and a remove cell: its remove cell took the stage off the strip and disposed of it, and on a chain no score carries its move cells moved it among the effects. It is now left out of the chain, and so out of what a carry, the move cells, `pinned` and a host's `dropAt` count.
  - `useInserts` leaves alignment stages out too. A host that wants the engine's whole list reads `strip.inserts`. A host that finds a device by indexing `useInserts(host)` with an item's `data-lm-insert` reads `strip.inserts` for that: once a strip is aligned the two no longer count the same devices.
  - Under an arbiter the places a chain writes in `device.move` and `device.add` are the score's own, wherever in the engine's list a stage stands. Without one, a move is made on the engine's chain at the places the devices shown have there.
  - `data-lm-insert` on each item, and the index handed to `onRemove`, are still the device's place in the engine's chain, stages counted. A plate's display reads what goes into its device from what stands before it in that chain.

- [#168](https://github.com/kieranklaassen/live-mix/pull/168) [`38474d7`](https://github.com/kieranklaassen/live-mix/commit/38474d7b56a827d1ef7de6bdbbabe75da52c46b8) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `soundDegree` says the chord a sound is written on by the sound's name where
  the name says one: the first note it has in braces ("Thumb dub line {A}m" is
  on A), a black key counted with the white key under it. It went by the lowest
  written note alone, which is another note for a bass line that dips under its
  root or a round whose lowest voice is not its root: 26 sounds of the bank (21
  of the 35 bass lines that keep time among them) and 156 of the packs were
  named a chord their title does not say. A sound with no note in its name is
  named by its lowest note, as before.

  `chordMoves` goes by the same chord. For those sounds it leaves out the step
  that the name makes B, and offers the one that only brings the lowest note to
  B, which `SoundVariation.chord` now plays for a sound that plays the note it
  is named by (all but "Tanpura pluck D", whose instrument sounds that note).
  No step that moved a sound's notes is taken away or moves them differently:
  the step that is no longer offered still plays as it did, so a piece saved
  with it is the same piece. The chord a variant draws without one being said
  is unchanged.

- [#178](https://github.com/kieranklaassen/live-mix/pull/178) [`2e87c5f`](https://github.com/kieranklaassen/live-mix/commit/2e87c5f47768ae8e28b2c0a77f76b3b5e5850b0c) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A third kit, and house sounds for the bank:

  - `club-kit`: twelve synthesized drums for house and dance music, one on each
    key of the octave (kick, crash, snare, ride, rim, closed hat, shaker, open
    hat, clap, low conga, cowbell, high conga), in four characters (Firm, Deep,
    Dusty, Bright). Ten parameters, sixteen presets, twenty bank presets in the
    category `drum`. It is in `KIT_INSTRUMENTS`, and its `tune` follows the key
    of a piece as the other kits' does. The bank is 1,124 presets on 55
    instruments.
  - 81 sounds, numbers 401 to 502, written to be laid together at one tempo: on
    the Club Kit twelve grooves, twenty-four layers (one part of a groove
    alone), six fills and fifteen single hits; twelve risers, sweeps and
    impacts; twelve chord riffs and bass lines. The bank is 325 sounds.
  - A sound that keeps time can end. A fill or a rise has a `bpm` and no
    `loopCrossfadeSec`: whole bars played once from a bar line, which at another
    tempo (`soundAtTempo`, `renderFactorySound(sound, { bpm })`) are as many
    beats long and still end on their bar line. Until now every sound with a
    `bpm` was a loop: a host that took `bpm` to mean one should ask
    `loopCrossfadeSec`. A variant leaves such a sound at its own speed. A
    sound can name a control of its own instrument that is a length of time or
    a rate in that sound alone (`FactorySound.timedParams`): the two reverse
    crashes say so of the sampler's `end`. A sound that keeps time and is read from another one
    (`source` and `bpm`) is not detuned by a variant.
  - `FactorySound.kitLevel`: one part of a kit (a layer, a fill, a single hit)
    is rendered at its kit's own level and not brought to the bank's peak, so a
    row of hats is as far under a kick as the kit has it and parts laid over
    each other are balanced as one kit. Such a sound peaks between −6 and about
    −20 dBFS. `KIT_LEVEL_DB` (a new export) is the gain for each kit that has
    such sounds. A sound made from such a part (`source`) that says `kitLevel`
    is brought to that part's peak: a reverse crash ends as loud as its crash
    starts.
  - `renderPatch`: `peakAfterFades` is a new option. `normalizePeakDb` takes the
    peak before the fades, as it always has, so a recipe a host kept renders as
    it did; with `peakAfterFades` it takes the peak the fades leave, so a sound
    that is loudest in its last moments comes out at the level asked for.
    `renderFactorySound` asks for it for a sound that keeps time and ends and
    for a sound made from one part of a kit, and for nothing that shipped
    before; `gainDb` is a new option, a fixed gain for a result that is not
    brought to a peak; and `wholeFramePasses` is a new option that lays the
    passes of a phrase played round (`loopFold: 'linear'`) on whole frames of
    the loop, so at a tempo where a loop, or a stroke's place in it, is not a
    whole number of frames (126, 140) the fold does not take level off its
    first stroke (up to 1.1 dB, and 3 to 4 dB of its top on hats and a shaker).
    `FactorySound.wholeFramePasses` asks for it, and the loops of the house
    pack do (`barsFramed`, `inTimeFramed`). No loop that shipped before does:
    every sound that shipped, and every `renderPatch` call a host made, comes
    out sample for sample as it did, at every tempo and sample rate compared.
    (A host's own `FactorySound` with a `bpm` and no loop is the one shape
    that is read differently, as said above.)
  - A kit sound of one stroke is its own variant: `varySound` has nothing in it
    to move.

  Nobody has listened to any of it: levels, onsets, pitches, loop joins and
  kinds were measured (docs/factory.md, docs/devices.md).

- [#186](https://github.com/kieranklaassen/live-mix/pull/186) [`9aa7b7c`](https://github.com/kieranklaassen/live-mix/commit/9aa7b7cb53cd24b9df0ce2d213364205f1be162c) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Two more places where a clip cut in two was not the clip, on a track that joins its clips (`joinClips`).

  A first piece cut where its sound is at rest was left square whatever came after it. A piece after it that comes up by itself there (a piece of a looped sound, entered partway on a frame that is a step from silence) came up over 5 ms, so the two dipped to silence at the cut and back. The first now tails where the clip after it comes up on the frame its sound goes on to, and that clip comes up under the tail, as at any other join: the two are the sound. A first cut at rest before a clip that enters square is left square, as it was, and so is one that runs on over the end of the loop, where no clip after it is played. By hand the same holds for a voice played with `followedBy`. This tail alone does not stand by itself, since it begins on the step the next comes up for: with a next that is muted, moved or taken away after the first's voice was made, the first plays 5 ms of what the sound goes on to, fading, that one time.

  `release(key, seconds)` leaves a voice that is in its tail to finish it, as `stop(key)` does. The scheduler lets go of a clip whose end is behind the transport when the clip list is edited, so an edit in the 5 ms after a clip's end cut its tail dead: the step the tail is there to keep away.

  A placed voice (`pan`, `lowpassHz` or `spaceDb`) keeps the channels of its sound on its low-pass (`channelCountMode: 'explicit'`). A source that has ended gives one channel of silence, and a browser's filter whose channels change starts again from nothing: a stereo voice lost what its low-pass still rang with, from the block of the render after the one it ended in. Two placed pieces of stereo noise, cut square on a block, were up to 33 dB under full scale apart from the whole in Chromium. They are now as near it as two pieces of a sound of one channel, which never lost its ring: noise is 135 dB under full scale from the whole with the low-pass at 1000 Hz, and 104 dB at 200 Hz, where the browser lets a filter go once its ring is under a sample of 16 bits (`browser-tests/specs/cut-pieces.spec.ts`).

- [#152](https://github.com/kieranklaassen/live-mix/pull/152) [`4fd02cd`](https://github.com/kieranklaassen/live-mix/commit/4fd02cde44e3789de407da87ee40549541d5d1c8) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `PlateDisplayLayer` (and so `DevicePlate`): a display given another device while a handle was in hand went on dragging. The next move wrote the new device's parameters with no `onDragStart` for them, and the pointer's going up called the new owner's `onDragEnd` for a drag it was never told of. The drag now ends at the change, once, with the `onDragEnd` it began under, and the pointer moves nothing of the new device until it presses again. A turn of the wheel over a handle that was still open at the change ends the same way, where it was ended through the new owner. Another display for the same device ends nothing, as before, so a host that makes its display anew at every render keeps its drags. A plate keyed by its device, as `DeviceChainView` keys them, never met it.

- [#138](https://github.com/kieranklaassen/live-mix/pull/138) [`8ed19a5`](https://github.com/kieranklaassen/live-mix/commit/8ed19a5124b11b8b7a15d0a1606c0cc5c90da138) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - On the devices of a chain, by the pointer:

  - A double click is one act on what its first press was on. The browser sends
    the second press to whatever stands under the pointer by then, and a cell
    that moves away when it is pressed left something else there: a double click
    on a plate's "+N" cell put a knob the open plate drew in its place back on
    its default, one on "−" did the same to a knob of the next plate, and one on
    a cross took the next device out as well. A knob resets only for a double
    click that began on it, and a cell of a chain is pressed by a second press
    only when the first was on it too.
  - A move cell pressed again with the pointer held where it is goes on with the
    device it moved. The neighbour slides under the pointer with its own cell in
    the same place, and the next press sent that one the same way, which put the
    first device back: two presses moved nothing.
  - The wheel moves a knob that is a list of choices, or has few whole steps, one
    step for a notch. A notch is less of such a knob's travel than a step is,
    and what the wheel had turned was put back on the value shown at every
    render, so a notch at a time turned nothing; only a fast burst got through.
  - A time under a tenth of a second is told in milliseconds and a rate under one
    hertz with two decimals. "0.00 s" stood for every attack a compressor has,
    and "0.0 Hz" for the low part of a slow rate's travel.

- [#152](https://github.com/kieranklaassen/live-mix/pull/152) [`4fd02cd`](https://github.com/kieranklaassen/live-mix/commit/4fd02cde44e3789de407da87ee40549541d5d1c8) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A `WorkletDucker` made with a `reportHz` below 0, or one that is no number, said it had its two readings (`meters`: the duck gain and the key level) though its processor, which reports only at a rate above 0, never sent one: a display drew the gain standing at 1 and the key at 0. Only an exact 0 was taken as no reports. The device now reads the rate as the processor does, and has no readings to give at any rate that is not above 0.

- [`35bb7d9`](https://github.com/kieranklaassen/live-mix/commit/35bb7d9d982b2e9e53b13d1697d1c096348a46a3) Thanks [@claude](https://github.com/claude)! - The felt piano runs its strings four at a time with WASM vector instructions and works its room's mix out only when it moves: a third of the time it took (252 to 79 µs a block in `bench-devices`), the same sound to the last bit. It needs a browser with WASM SIMD (Safari 16.4 or later).

- [#147](https://github.com/kieranklaassen/live-mix/pull/147) [`7ff65b4`](https://github.com/kieranklaassen/live-mix/commit/7ff65b44b31e1c3decb3ac5e40383e9e4aaff894) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `subscribeFrames` (and with it `useFrameSampled`, `useMeter`, `useTransport`, `Meter`): a `FrameScheduler` whose `request` hands out no handle (a host's own loop that only queues the callback) was asked for a frame again by every subscriber that joined while the chain was running, and each of those requests then kept its own chain going: a page of meters mounted one after another ran as many frame callbacks per frame as it had meters. Whether a frame is asked for is now kept apart from the handle, and a frame asked for with no handle is not called off in name only when the last subscriber leaves (such a scheduler has nothing to cancel it by): it comes, and is the one chain for whoever has joined by then. So there is one chain whatever the scheduler returns, also when the only subscriber is replaced by another before the frame. The default scheduler always handed out a handle and is unchanged.

- [`5208782`](https://github.com/kieranklaassen/live-mix/commit/520878245e6fff1095c04f5519955b9a0839eca8) Thanks [@claude](https://github.com/claude)! - A hand that performs a part strikes every note of it on the instruments that make something else of
  their keys. A pedal steel, a chord harp and a bent blade take what comes within a few hundredths of
  a second for one chord, and a chord lies within six tenths of that now. A pedal steel used to bend
  the top note of a rolled chord away, and that is the tune. Some instruments slide from a key that is
  still held to the next one: the basses of one voice, a pedal steel, a hand horn on Solo, an ember on
  Legato. A chord harp plucks both. On these no note is held into the next one, so each note of a line
  is struck by itself. A chord that is struck under a tune and held, or that is strummed, is let go
  before the next chord is struck.

  The last note of a phrase is let go half a second before its end at the most, times `length`,
  however long it is written. So a chord of sixteen seconds on strings lasts for more than fifteen of
  them, and no longer stops after twelve. It is let go as early as pianists do it under their pedal
  only where the foot holds that very note: not under half a pedal, and not where the pedal comes up
  before the note is over.

  A pickup is played with the section it leads into each time that comes, so it leads there when the
  tune comes back as it did the first time. The last chord of a section is rolled no further than the
  next stroke allows, also where that is in the next section. A key that the tune and the chord under
  it have both goes down once. A hand that a piece names, as in `"performing": "piano"`, plays all of
  it but the drums. The music of a game goes round and round, so a hand no longer slows down at the end
  of each round where the piece does not say `"loop": true`. A piece that goes round in less than half
  a second is read.

  A piece that nobody performs is exactly what it was. One with `performing` is another take when it
  is rendered again.

- [`6a7167f`](https://github.com/kieranklaassen/live-mix/commit/6a7167f1c5c4d4f479175eede9c5f3a817dea675) Thanks [@claude](https://github.com/claude)! - A performed part lets its keys go as early as the measuring of players found
  where its `pedal` holds the notes: the key of the last note of a phrase goes up
  after about 0.55 of what is written, and the note rings on under the foot. Where
  no foot holds it the key stays down for 0.82 of it. Over whole performances a
  key was held for 0.5 to 0.6 of what is written, and that is the pedal doing the
  work, since the hand leaves the key and the string rings on. Until a pedal was
  there to hold the sound, shortening that far left a hole where the pianist left
  none, so the figure was held back for every part. Now the hand knows whether a
  foot is coming.

- [#167](https://github.com/kieranklaassen/live-mix/pull/167) [`bc6eff9`](https://github.com/kieranklaassen/live-mix/commit/bc6eff9398d32c8b406d83ca54f04d5045c1e03e) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `WasmDevice.playedNotes()`: a key held while 128 later notes were played was forgotten, so `frame.notes` lost it and an instrument's display went dark on a note that still sounded (a drone under an arpeggio, after sixteen seconds at eight notes a second). Past 128 remembered notes the oldest one that was let go now makes room, and a held one only when every note remembered is held.

- [`8146e74`](https://github.com/kieranklaassen/live-mix/commit/8146e74cafde440dfd229334c257bd53f6b26a16) Thanks [@claude](https://github.com/claude)! - A hundred new visual styles, a hundred and forty-one in all, each with two variations.

  `VISUAL_STYLES` has a hundred more entries and `VISUAL_GROUPS` five more groups: `paint` (Paint and ink), `made` (Cloth, paper, glass), `light` (Light and shadow), `form` (Shapes and rooms) and `rule` (Lines and patterns). `VisualGroupId` names them. The styles there were keep their ids, their pictures and their order. A style's shader is still a script of its own that is loaded the first time the style is drawn, so a page that draws one loads one.

  A host that lists every style with all its words should expect a longer list: the words of all of them are about 100,000 characters.

- [#147](https://github.com/kieranklaassen/live-mix/pull/147) [`7ff65b4`](https://github.com/kieranklaassen/live-mix/commit/7ff65b44b31e1c3decb3ac5e40383e9e4aaff894) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `paramInfo`: a parameter with no description of its own is described by what its name always means, and the name was looked up in a plain object. A hosted plug-in's parameter named "Constructor" (or `__proto__`) was then described by the object's own machinery, and the info view printed `function Object() { [native code] }` for its knob in a `DevicePanel` or on a `DevicePlate`. Only the names listed are looked up; such a knob gets the panel's "A setting of …" line like any other name with no common meaning.

- [#150](https://github.com/kieranklaassen/live-mix/pull/150) [`6e6db62`](https://github.com/kieranklaassen/live-mix/commit/6e6db62ac3c91632593b3ee0b0c59e30c75c343e) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - What a knob or a fader reads, and what the info view says a double-click does:

  - No minus before a zero. `formatControlValue` wrote "-0.00" for −0.004,
    "-0.0 dB" for −0.04 dB and "-0.0 ms" for −0.04 ms: a tone or a pan a hair
    under its centre read as minus nothing. A value that rounds to zero at the
    decimals printed reads "0.00", "0.0 dB", "0.0 ms". Every value that is
    printed as something reads as before, "+3.0 dB" too.
  - A frequency that is printed as a thousand is said in kilohertz.
    `formatControlValue(999.6, 'Hz')` and `hzText(999.6)` gave "1000 Hz" where
    1000 gives "1.00 kHz" and "1 kHz"; the unit is now chosen by the number
    printed.
  - A unit the formatter does not know is printed with the decimals of the step
    the value moves in, two at the most: `formatControlValue` takes the step in
    its options (`{ step }`), `Knob` and `Fader` give it theirs, and
    `formatParamValue` gives the step the parameter's knob turns in
    (`paramStep`). A lattice's degree reads "1200 ct" where it read
    "1200.00 ct", a phase "90.0 deg". A value that stands between two steps (a
    fine key, a preset's 386.31 ct) keeps its two decimals, and so does a value
    with no step. The units the formatter knows are printed as before.
  - A knob that carries a device's own words names no value for a double-click.
    A hosted plug-in words the value it holds now, so the info view said a
    double-click "returns it to 9.6 s" with 9.6 s the present value. `Knob`
    takes `formatPresentOnly` for a `format` of that kind, `DevicePlate` and
    `DevicePanel` set it on such a knob, and the line then reads "returns it to
    its default". `controlGestureInfo` says the same when it is given no
    `reset`.

- [`68c18eb`](https://github.com/kieranklaassen/live-mix/commit/68c18eb566cc5fe2d1f5feff64d50e56a726322f) Thanks [@claude](https://github.com/claude)! - `sound_folders` tells a folder of tens of thousands of sounds in a moment again: what is left out of it
  because it was rejected is no longer looked for in the whole list once for each sound.

- [#152](https://github.com/kieranklaassen/live-mix/pull/152) [`4fd02cd`](https://github.com/kieranklaassen/live-mix/commit/4fd02cde44e3789de407da87ee40549541d5d1c8) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The plug-in host refuses a `linkStart` that names no beat. Its answer for a beat that is not finite was already "linkStart needs a beat", but a beat that was left out, or `null` (what a NaN is once `NativeLink.start` or `followStart` has sent it as JSON), read as the number 0: the host took it for beat 0 and moved the session's beat there, and the call resolved. Such a call is now rejected and the beat stays where it is. A beat has to be written as a JSON number: a number in a string (`"4"`) and `true`, which the host read as 4 and 1, are refused the same way; `NativeLink` never sent either. `FakePluginHost` (`/testing`) answers the same, where it too took the beat for 0.

- [#147](https://github.com/kieranklaassen/live-mix/pull/147) [`7ff65b4`](https://github.com/kieranklaassen/live-mix/commit/7ff65b44b31e1c3decb3ac5e40383e9e4aaff894) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `infoName` (and so `findInfo`, `resolveInfo` and `InfoView`, for a control given no title): a `select` was named by the text of its entries and a `textarea` by the text it started with. A list inside a `<label>Mode …</label>` came out as "ModeLow-passHigh-pass", one with no label as "SineSaw", whenever the entries together were short enough to pass for a name. A label is now read without the list or box it stands around, and a list or a text box with no label, `aria-label` or placeholder has no name instead of its contents. Controls that are given a title with `infoProps`, or an `aria-label`, are named as before.

- [`1685ef0`](https://github.com/kieranklaassen/live-mix/commit/1685ef0e4e38526e79261b70e6706740723ab2d0) Thanks [@claude](https://github.com/claude)! - `@kieranklaassen/live-mix/analysis`, a new entry that measures a stretch of sound on plain arrays, with no Web Audio and no DOM. `new Measurer(sampleRate, channels)` takes one or two channels a chunk at a time (`push`) and gives the figures once (`finish`), so a worker can read a file by slices; `measure(channels, sampleRate)` does a whole buffer. A `Measurement` holds the integrated loudness, the highest momentary and short-term loudness, a short-term series of at most 120 points and the loudness range (ITU-R BS.1770-4, EBU Tech 3341 and 3342), the true peak and the sample peak, the mean level and the crest factor, the level in seven bands from 20 Hz to 20 kHz for the sound, its mid and its side, the width, the correlation of left and right, each channel's DC offset, whether the stretch is silent, and the version of the measuring. A figure the stretch cannot give is null, so a result is JSON as it stands (docs/analysis.md).

- [#151](https://github.com/kieranklaassen/live-mix/pull/151) [`3c9712f`](https://github.com/kieranklaassen/live-mix/commit/3c9712f71ca65c6dc511e663f7c4ff9ea52dcac2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The plug-in host holds a WebSocket message that arrives in pieces to the same 256 MB as one that arrives whole. The limit was asked of each piece, so the pieces of one message could add up to any size in the host's memory.

- [#147](https://github.com/kieranklaassen/live-mix/pull/147) [`7ff65b4`](https://github.com/kieranklaassen/live-mix/commit/7ff65b44b31e1c3decb3ac5e40383e9e4aaff894) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `Meter` on a `source`: a meter that stayed mounted while its source changed (a strip's analyser made anew, another channel selected) kept what it had of the last one. The clip lamp of the `segments` look stayed lit for a signal that never clipped, the peak-hold mark stood where the last signal had peaked until its time was up, and a meter with `active={false}` went on showing the last source's level, since it reads its source only once. A meter is now its source's: given another source it is made anew, so that source is read at once and the lamp and the mark start afresh with it. Its elements are new ones from then on; a host that kept hold of the meter's element across a change of source holds one that is no longer on the page.

- [#151](https://github.com/kieranklaassen/live-mix/pull/151) [`3c9712f`](https://github.com/kieranklaassen/live-mix/commit/3c9712f71ca65c6dc511e663f7c4ff9ea52dcac2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `@kieranklaassen/live-mix/testing`: `MockAudioContext.allNodes()` left out the nodes made by `createWaveShaper()`, though it is said to give every node the context made. A test that walks all nodes to see that nothing is left connected after a dispose, or that compares two graphs node by node, did not see a saturator. They are in the list now, in creation order with the rest; a test that counted `allNodes()` on a graph with a wave shaper in it counts one more for each.

- [#152](https://github.com/kieranklaassen/live-mix/pull/152) [`4fd02cd`](https://github.com/kieranklaassen/live-mix/commit/4fd02cde44e3789de407da87ee40549541d5d1c8) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `@kieranklaassen/live-mix/testing`: `MockAudioNode.disconnect(param)` left the node connected to nothing at all; taken off a parameter, a node now keeps the nodes it feeds, as in a browser. `disconnect()` and `disconnect(output)` still take everything off.

- [#147](https://github.com/kieranklaassen/live-mix/pull/147) [`7ff65b4`](https://github.com/kieranklaassen/live-mix/commit/7ff65b44b31e1c3decb3ac5e40383e9e4aaff894) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `DeviceChainView`: a move cell pressed with the focus on it where the press moves nothing (a device already at the chain's end, pressed again with the pointer held where it was; a step the arbiter dropped) was still kept as the cell to give the focus back to. The next change of the chain, from anywhere and however much later, then handed that cell the focus if the focus had gone to the page meanwhile, and the keys were about a move cell nobody had gone to. A press that moves nothing keeps no cell, unless a step before it is still on its way into the chain. A step the arbiter holds back is on its way too: its cell is kept, and has the focus again when the step lands, as before.

- [#147](https://github.com/kieranklaassen/live-mix/pull/147) [`7ff65b4`](https://github.com/kieranklaassen/live-mix/commit/7ff65b44b31e1c3decb3ac5e40383e9e4aaff894) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `DevicePanel`: a panel that stays on the page and is given another device (a host that shows the selected device in one panel, with no `key`) went on naming the preset picked on the device before, though nothing had been picked on this one. The pick is the device's it was made on: another device starts at "Preset…".

- [#152](https://github.com/kieranklaassen/live-mix/pull/152) [`4fd02cd`](https://github.com/kieranklaassen/live-mix/commit/4fd02cde44e3789de407da87ee40549541d5d1c8) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `LinkAudioReceiver`: a block of a peer's channel that says a sample rate above 768000 Hz is not read. A peer says its channel's rate itself, the plug-in host passes it on as it is, and the playout keeps two seconds of a stream at the stream's own rate: a block that said four thousand million had the playout ask for 32 GB in the audio worklet, which threw and left it half set up. 768000 Hz is the most the host takes from a page that sends, so every rate a page can send can still be heard.

- [#152](https://github.com/kieranklaassen/live-mix/pull/152) [`4fd02cd`](https://github.com/kieranklaassen/live-mix/commit/4fd02cde44e3789de407da87ee40549541d5d1c8) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `PlateDisplayLayer` (and so `DevicePlate`): a pen's double press on a point of a display put it back only from within a mouse's reach of it (9 px), though the pen takes the point from as far off as a finger does (18 px). Between the two the double press took the point twice and put nothing back. It now puts the point back from wherever the pen took it, for a pen that stays as still within each press as a mouse must (2 px); a pen that drifts further in a press makes two nudges, as before. A mouse's and a finger's double press are as they were.

- [#157](https://github.com/kieranklaassen/live-mix/pull/157) [`b6ae69b`](https://github.com/kieranklaassen/live-mix/commit/b6ae69bd4bc00b83eb773f9561147c1809d25263) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `./react` has the list a cell opens, moved from Ambient Live: `PickerPanel` and its parts (`PickerSearch`, `PickerGroup`, `PickerAction`, `Keycap`, `Highlight`, `pickerPlace`, `cursorStep`, `tabStops`, `focusCell`, `useRowInView`), the search behind it (`searchRows`, `searchScore`, `matchRanges`, `queryWords`), and `PickList` and `PickCell`, a searchable list of named things with one cursor and one action (`pickRows`, `pickSlug`, `deviceItems` for a registry's devices, `patchItems` for chains). The panel opens above its cell or, new here, below it (`side`), and stops above a `rail` an app names. The panel is drawn in a portal, so `react-dom >= 18` is an optional peer beside `react`: the build imports it and never carries it, and `pnpm pack:check` fails on a built script that holds a bundled module.

- [#174](https://github.com/kieranklaassen/live-mix/pull/174) [`c76fa74`](https://github.com/kieranklaassen/live-mix/commit/c76fa74f8e8397c1cb9250dbfe598af718f40304) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Device plates have a second look, `studio`: the plate as a photograph from straight above, lit by one soft lamp from the upper left. Satin paint with a rolled edge, knobs of turned aluminium anodised in the plate's own colour (one kind of knob for each of the skin's caps), the display and the preset cell under glass let into the box, the `+n` and `Edit` cells as low caps, the lamp in a bezel on a hex nut. `<PlateLookProvider look="studio">` asks for it over any part of the page and `look="studio"` on a `DevicePlate` for one plate; `usePlateLook`, `useStudioLook`, `studioReady` and `studioPalette` are exported with them. The flat plate is still the default, and nothing changes without one of the two.

  The photograph is one canvas under the plate's own parts, drawn by one fragment shader in one WebGL context shared by every plate, from where the parts stand on the page: effects and instruments, upright, lying and spread, opened or not. Nothing a hand or a script finds changes with the look: the plate's size, every control with its test id and info text, where each knob, cell and lamp stands, and the display, which draws what it drew (it lays no ground of its own on the glass: `DisplayColours.ground`). It is drawn again only when a knob turns, the lamp goes on or off, a part moves or the skin's colours change. The colours are made from the skin's three, with the lettering held at 4.5 to 1 or better on the paint. A knob's indicator holds 3 to 1 on the metal beside it, also where the lamp's fan crosses the top. Where the photograph cannot be taken (no WebGL, a lost context, more than 64 knobs, on the server) the plate is the flat one, with nothing of the studio look in its markup.

- [#179](https://github.com/kieranklaassen/live-mix/pull/179) [`87ca630`](https://github.com/kieranklaassen/live-mix/commit/87ca6307d2e80180b8ed95739dc6b63fc7ffd32f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `PlateDisplayLayer` and `StudioFace` (and so `DevicePlate`): a plate a host shows larger or smaller, by a CSS `zoom` on it or around it, keeps its display's points under the pointer and its pictures sharp. A press, a drag, a wheel turn and a double press on a display were counted in the page's px, so on a plate shown at 1.2 times a point drawn at 90 px was looked for at 75 and a press on it took nothing; they are counted in the display's own px now. The display's canvas and the photographed face hold the screen's pixels for the size they are shown at (the screen's ratio times the zoom), where they held the pixels for their own size and were stretched. A plate at its own size is as it was. New exports from `PlateDisplay`: `shownScale(element)` and `pixelsPerPx(element)`.

- [#158](https://github.com/kieranklaassen/live-mix/pull/158) [`054bac8`](https://github.com/kieranklaassen/live-mix/commit/054bac8dd9a837523977bac41118df29499efc89) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A plate can stand upright, as a pedal on a board (`./react`):

  - `DevicePlate` takes `upright`, and `DeviceChainView` takes it for every plate
    it draws (a panel stays as it is). An upright plate is 220 px wide and 300
    high. The display or the picture lies across the top, a display at 204 by
    100; the knobs stand under it in two rows, eight on the face where the device
    has that many, the ones its skin chose first. Up to four knobs stand two
    abreast and are 36 px, and a lone one has the middle. Under them are the
    `+n` cell at the left and the tools at the right, then the host's
    `presetPicker` in a row of the plate's whole width, then the foot with the
    name tag and the lamp.
  - A plate with no display and no picture has four rows of four knobs from the
    top. Opened, an upright plate widens by columns, its rows stand in the
    middle and its display stretches with it; the height stays.
  - With no picker of the host's, the kit's own list of presets has four cells of
    the tools' row, so the name it shows can be read.
  - `plateLayout` takes `upright` as its fourth argument and then answers with
    an `upright` field too: the plate's height, where its knobs start, a row's
    height and a knob's size.
  - Without `upright` a plate is as it was: 140 px high, the same face, the same
    layout.

- [#157](https://github.com/kieranklaassen/live-mix/pull/157) [`3dd8433`](https://github.com/kieranklaassen/live-mix/commit/3dd8433d844bbcc6c467812f58d5a553338ca739) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `./react`: a device plate or panel can hand its writes to its host. `useDevice(device, { writes })`, and the `writes` prop of `DevicePlate` and `DevicePanel`, take a `DeviceWrites`: the host hears a control taken in hand, every value as it moves, the control let go, and the lamp, and the kit sets nothing on the device itself. It is for a host that keeps its own document with its own undo (Everycut's edit), which plays a drag as it moves and keeps it as one step. Left out, a plate writes the device or the arbiter as before.

- [#151](https://github.com/kieranklaassen/live-mix/pull/151) [`3c9712f`](https://github.com/kieranklaassen/live-mix/commit/3c9712f71ca65c6dc511e663f7c4ff9ea52dcac2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A plug-in scan searches a folder that holds a link back to itself, or to a folder above it, once. One such link had the scan list every plug-in under it many times over, and two had the plug-in host search for ever and answer nothing more until it was ended by hand. A plug-in is now listed by the paths that do not go round such a link: a list saved while the link was there keeps its entries, and after a scan that starts over a plug-in that had been picked by one of the longer paths is no longer known by it.

- [#146](https://github.com/kieranklaassen/live-mix/pull/146) [`4a90e5e`](https://github.com/kieranklaassen/live-mix/commit/4a90e5e405b73866ffd33488f3d4fc0a5dbeb85b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `WamDevice.createGui`: a device disposed while the plug-in was still making its GUI kept the element that then arrived and handed it to the caller, with nothing left to destroy it. The element is destroyed as it arrives and the call resolves to `null`, as it does on a device disposed before the call. A plug-in that throws when asked to destroy it then does not turn that `null` into a rejection.

- [#157](https://github.com/kieranklaassen/live-mix/pull/157) [`46f9ef6`](https://github.com/kieranklaassen/live-mix/commit/46f9ef6d98104ea11cd8ea61c738a752d2f7cf19) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `./react` has the preset cell Ambient Live puts on an effect: `PresetCell` names the preset the parameters are on (`Default` where the device starts, `No preset` when they fit none), steps to the one before and after, and opens the list of them. `DevicePresetCell` reads it off a device, lists an app's own presets before the device's (`presets`, `ownOnly`), and with `writes` hands a pick to a host as one write of every parameter. It goes in a plate's `presetPicker`. `presetLabel` is what the cell says. The list's search field names the effect as it is written (`Search presets of EQ`).

- [#149](https://github.com/kieranklaassen/live-mix/pull/149) [`92b2a18`](https://github.com/kieranklaassen/live-mix/commit/92b2a181b3de850b60f69df68e2c575debdb4e5d) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `Knob` and everything else on `useParamControl`: a control of **two places** (`wholeSteps` with one step for all of its travel: an Off and On parameter of a device, so every such knob of `DevicePanel` and `DevicePlate`) is switched by a **press**. A press let go within 4 px of where it went down, by mouse, pen or finger, puts it on its other place inside the gesture the press began (`onChangeStart`, one `onChange`, `onChangeEnd`), so a host's undo takes it back in one step. A drag, the wheel and the arrow keys turn it as before. **Enter** with the keys on it switches it too, at the click the browser makes of the key, so a host that keeps clicks from a control keeps this one; Space is still the page's. A double-click on such a control is two presses and no longer resets it (Delete does); the second press of a double click that began on something else, which moved away, is left alone as a double click there is. Controls of three places or more, continuous ones and `Fader` are unchanged. The info view's hint line for such a knob says "A press switches it, and so does Enter with the keys on it. …". New exports: `hasTwoPlaces`, and `twoPlaces` on `controlGestureInfo`'s options; `ParamControlHandlers` gains `onClick`.

- [#151](https://github.com/kieranklaassen/live-mix/pull/151) [`3c9712f`](https://github.com/kieranklaassen/live-mix/commit/3c9712f71ca65c6dc511e663f7c4ff9ea52dcac2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `@kieranklaassen/live-mix/wam`: a descriptor from `describeWamDevice` or `registerWamDevice` given `host: { initialize }` kept the probe's group id and key and dropped the initializer, so `create` on any context but the probe's (an offline render, the context of the next session) installed the WAM host with the stock SDK's `initializeWamHost` and not the one the caller gave. The descriptor now keeps the initializer beside the probe's group. On the context of the probe nothing changes: its host is installed once and shared.

- [`cf6d85c`](https://github.com/kieranklaassen/live-mix/commit/cf6d85cb8ef6a694eb839f0e602508388dbab607) Thanks [@claude](https://github.com/claude)! - A reference beside the mix: the engine can play the tracks' own sound at the output in place of the mix.

  `engine.setHeard({ source, mixGain, referenceGain })` says what is heard at the output, and `engine.heard` reads it. `source` is `'mix'` or `'reference'`, and what is left out stays as it was. The reference is the sum of what every audio track (clip tracks and stretch tracks) hands its strip, so no strip, group, bus, return or master is in it: a mute, a solo, a level, a pan and a chain leave it as it is. The mix and the reference each pass a gain of their own at the output, cross over 20 ms (`HEARD_CROSS_SECONDS`) while both keep playing, and are heard at `mixGain` and `referenceGain`. Those gains are after the master's meters, its taps and a recorder on the master, and no render has them: `renderOffline` and `renderScore` build an engine that never makes a reference.

  The reference is held back by one delay, set to the latest arrival of the latency report when it is made and after each `engine.alignLatency()`, so it stays in time with the mix as devices that take time come onto a chain and off it, for a host that lines up after such a change. It holds a second at most.

  Nothing is made until the first `setHeard`, so the default graph and its order of nodes are as they were. The first call makes two gains at the output, a sum and a delay, and plays the master into the mix's gain.

  New on the parts: `OutputRouter.heard`, `OutputRouter.heardGains()` and `OutputRouter.setHeard()`, with the types `Heard`, `HeardSource` and `HeardGains`; `MasterBus.playInto(node)`, which plays the master's last stage into another node in place of the output; and `ChannelStrip.tapSources(node)`, which lets a node hear what goes into a strip, before its trim, for as long as the strip lasts.

  Checked on the recording stand-ins in Node. Not tried in a browser, and nothing was listened to (docs/concepts/mixer.md).

- [#147](https://github.com/kieranklaassen/live-mix/pull/147) [`7ff65b4`](https://github.com/kieranklaassen/live-mix/commit/7ff65b44b31e1c3decb3ac5e40383e9e4aaff894) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Undo and the agent layer: a refused undo that moved its step to the other stack, schemas that refused a looping clip, and an undo that hid the call it had put back.

  - `ScoreDocument.undo`, `redo`: a step whose operation no longer fits the score (its track removed with `history: false`, say) threw as it should, but had left its stack first. A refused undo lay on the redo stack with nothing undone, so redo offered what was never undone and the next undo took back the step before it. The operation is applied before the step leaves its stack, and a refused step stays where it was.
  - The agent's operation schemas (`clip_add`, `clip_update`, `clip_replace_from`, `track_add`, `slot_add`, `score_replace`): a clip's `loopStartSec`, `loopEndSec` and `warp` markers and a track's `stretch` were not in them, so a looping or warped clip, and any stretch track, was refused with `invalid_args` before it reached the score that holds it. They are there now, held to what the score's own validator takes.
  - `undo` (the agent's intent): an undo that was itself undone had taken nothing back, yet the call it named stayed marked as undone: a plain `undo` passed over it and took back an older call, and naming it answered "already undone". `AgentAuditLog.isUndone(entry)` follows the mark to its undo, and the call stands while that undo is undone.
  - `withVersionCheckpoints`: the wrapped session was a spread of the one given, so a session that is an instance of a class lost every hook on its prototype, and a hook that reads `this` read the copy. Every hook is called on the session it came from. Only a class's methods are taken along: a getter is not read, so wrapping a session runs none of its code.
  - `validateSessionScript`: a hold that runs past its part, or overlaps another, was named by its place in time and not its place in the script, so with the later hold written first the path pointed at the other one.

- [`6146a30`](https://github.com/kieranklaassen/live-mix/commit/6146a308e159ee0e08b3a8f28e655a7ada24b194) Thanks [@claude](https://github.com/claude)! - Registering a device writes the sentence of a fault only where there is one, not for each of its parameters and presets.

- [`00a3698`](https://github.com/kieranklaassen/live-mix/commit/00a3698cf00cf9cda7306a801c3adf7690e3ada3) Thanks [@claude](https://github.com/claude)! - `renderPatch` makes no view of a block that is already as long as the render asks for, folds a loop without making an array for each of its samples, and keeps no silent input for an instrument. What it renders is the same, sample for sample.

- [`b277973`](https://github.com/kieranklaassen/live-mix/commit/b2779738a2480992a3d015382b9f26d5ade10784) Thanks [@claude](https://github.com/claude)! - A render starts every strip where it is set. A track muted, soloed, turned down, trimmed or panned before a render begins is so from the first sample of the file, and so is the master's level.

  A strip approaches a new level, pan, input gain, mute or solo over 5 ms, so that a move made while sound passes is never a step. A render made the same approach, from its first sample: a muted track was heard for about the first 60 ms of a bounce, a track at half level began at full, a soloed track's neighbours leaked in at the head, and every stem of `renderStems` and `renderScoreStems` began with the other tracks in it. Before a render begins no sound passes, so there is nothing for a step to click in. On an `OfflineAudioContext` that has not started rendering, `ChannelStrip` (`setLevel`, `setPan`, `setInputGain`, `setMute`, `setSolo`, `setRide`, and the gates a solo closes) and `Bus.setLevel` now write the value for the first sample (`setValueAtTime(value, 0)`), and a shadow of the strip, which a track that shares its room sends through, starts with it. That covers `renderScore`, `renderScoreStems`, `renderOffline`, `renderStems` and an engine a host makes on an offline context itself.

  What is as it was:

  - A live engine. On an `AudioContext` each of these is an approach over the strip's time constant, at any time, 0 included.
  - A value given with a time constant of its own or for a later time: `setLevel(0, { at: 0, timeConstant: 2 })` is still a fade from the first sample, `{ at: 0, timeConstant: 0 }` is still handed to `setTargetAtTime` as it is, and `{ at: 3 }` is an approach from 3 s.
  - A move made once a render is under way (at an `OfflineAudioContext.suspend`), which approaches as it does live.
  - A render whose strips and master are left alone: the same samples as before.

  A render and live playback are now told different things in this one place: where the live engine is told `setTargetAtTime(value, now, 0.005)`, a render that has not begun is told `setValueAtTime(value, 0)`. A test that holds a render's `scheduleSnapshot()` against a live engine's, for a build or a score that sets a strip, differs in those events and no others. Three of the engine's own references began with a strip away from its default and changed that way: the build of `OfflineRenderer.test.ts` (a track at 0.8), the score of `renderScore.test.ts` (a pan, a mute and the master at 0.9) and the compiled script of `render.golden.test.ts` (a track at -12 dB). The session of the browser golden (`browser-tests/session.ts`, a level and a pan) is told the same on the stand-ins as in a real browser, as before, both now with the two values written for the start.

  What the samples hold is measured in a real browser (`browser-tests/specs/render-starts-strips.spec.ts`): two tracks of noise bounced with a strip muted, soloed, at half level, trimmed, panned, under a group or a master turned down, as a stem, and with the muted track sending into a shared room, each held against the mix of the two noises from the first sample on.

- [#170](https://github.com/kieranklaassen/live-mix/pull/170) [`0bd6c0f`](https://github.com/kieranklaassen/live-mix/commit/0bd6c0f7b5f834d717241d6c9754649d45dfea63) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A render of a mix with a WASM device (a reverb, a limiter) or the worklet ducker in it left its sound in memory until the page was closed: Chromium never lets go of an `OfflineAudioContext` a worklet module was loaded on, and the context keeps the buffer it rendered into, 23 MB for each minute of stereo at 48 kHz. `createFramedOfflineContext` makes the context in a hidden frame of its own (pass it as `createContext`), and `releaseOfflineContext(context)` takes the frame away, and the context and its buffer with it. Every worklet node the library makes on such a context is made with the frame's own `AudioWorkletNode`: `setWorkletNodeConstructor(context, constructor)` says which, for a host that makes its own frame, and `createWorkletNode` is what every worklet host now makes its node with (WASM devices, the ducker, the LUFS meter, the recorder, hosted plug-ins, the Link taps). A `createNode` handed to one device still wins. `renderOffline` is unchanged unless asked: its default context is the page's.

- [#146](https://github.com/kieranklaassen/live-mix/pull/146) [`4a90e5e`](https://github.com/kieranklaassen/live-mix/commit/4a90e5e405b73866ffd33488f3d4fc0a5dbeb85b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `useParamControl` (`Knob`, `Fader`): Delete, Backspace, a double click or `setValue` while a pointer is down on the control no longer ends the pointer's gesture under the hand. `onChangeEnd` came at the key, and what the pointer turned after it was announced with no gesture around it, so a host that overrides an automation lane or groups an undo step by the gesture let go in the middle of the drag. The value is still set at once; the gesture ends when the pointer lets go, as it already did for the stepping keys.

- [#151](https://github.com/kieranklaassen/live-mix/pull/151) [`3c9712f`](https://github.com/kieranklaassen/live-mix/commit/3c9712f71ca65c6dc511e663f7c4ff9ea52dcac2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A track's own room that is driven (`driveDb` above 0) left its saturator connected to the gain after it when the room was taken down: when the track was disposed, and each time the room became another one and the old had rung out. The two gains either side were disconnected and the wave shaper between them was not. Nothing fed it and nothing left the gain, so nothing was heard; it is disconnected with the rest now, as the shared room's feed already did with its own.

- [`26e4e7b`](https://github.com/kieranklaassen/live-mix/commit/26e4e7b13bc76ed5760d841677553c1cedae6049) Thanks [@claude](https://github.com/claude)! - A second hundred of visual styles, two hundred and forty-one in all, each with two variations.

  `VISUAL_STYLES` has a hundred more entries in the groups there were. The styles there were keep their ids, their pictures, their presets and their order, and a new style stands after the older ones of its group. Each new style reads own numbers (`world.own`, up to six of them), and its sixth header line says what each does; it draws as designed where all of them are 0. The new styles have no presets yet.

  A style's shader is still a script of its own that is loaded the first time the style is drawn. A host that lists every style with all its words should expect a longer list: the words of all of them are about 180,000 characters.

- [#190](https://github.com/kieranklaassen/live-mix/pull/190) [`6a30329`](https://github.com/kieranklaassen/live-mix/commit/6a30329eb7f86795339f3847c3baf970f97aafac) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `./visuals`: the picture on a second screen, and a table to lay gear on.

  - `sendVisuals(name, frameAt)` sends a desk's frames down a line (a
    `BroadcastChannel` where nothing else is handed over) for as long as a
    screen listens there, and works out and sends nothing while none does.
    `receiveVisuals(name).frameAt` is what another window hands to
    `showVisuals`: the frame that came last, moved on by that window's own
    clock, so the picture drifts evenly where the sender is slowed down.
    `live()` says whether frames are coming.
  - A new style, `table`, in a new group, Backplates: a table seen from straight
    above, in wood or under a woven cloth, lit by one lamp that breathes with
    the mix, with the piece glowing along its far edge. It is a ground for what
    a host lays over the picture. `VisualGroupId` gains `'backplates'`.

  Forty-one styles now. See `docs/visuals.md`.

- [#145](https://github.com/kieranklaassen/live-mix/pull/145) [`9d0ea27`](https://github.com/kieranklaassen/live-mix/commit/9d0ea27e7805648c1618de75bb264779f6e47889) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A stretch node that could not be filled, and a render whose clock does not move.

  - `StretchSource.create`: a node that could not take its configuration or the sample's channels was left holding what it had taken, with nobody to let it go; a stretch track asks again on every tick, so each try left another. The node's buffers are dropped before the failure is thrown on.
  - `renderOffline`, `renderStems`, `scheduleAhead`: a `tickSec` of 0 or less stepped the virtual clock without end and hung the page, and one that was not a number made no tick, so the render came back silent. Both are refused, as a duration of 0 already is.

- [#188](https://github.com/kieranklaassen/live-mix/pull/188) [`9c191e7`](https://github.com/kieranklaassen/live-mix/commit/9c191e7c88c0811cb1d74fffdf4056d02994f899) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `Stroke` shows whether a sound changes from pass to pass. `turns` is how many different passes it has (1 for a sound played from notes that plays the same every time, left out for a recording), drawn as pips on the lower edge: one a pass, eight at most, 4 px wide and narrowing to 3 and 2 px as the stroke shortens, and none on a stroke with no room between its round ends, under 14 px high, or under 20 px beside its name. `turn` is the pass that sounds, from 0, and lights its pip. `next` is the peaks of the next different pass, drawn as a thin line behind the wave on a stroke 30 px high and up. `strokePips` and `strokeOutlinePath` are exported with the rest of the stroke's geometry. For the host that feeds them, `turnsRound(turns, key?)` numbers each turn of a clip by the different source it plays, with how many there are, and `nextOtherTurn(turns, pass, key?)` is the next turn that plays another; `key` is the host's word for which sources play the same. A stroke given none of the three is drawn as it was, to the last attribute.

- [#182](https://github.com/kieranklaassen/live-mix/pull/182) [`5f7243a`](https://github.com/kieranklaassen/live-mix/commit/5f7243ad0348f95391ab5345128c638a05d68e42) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `Stroke` takes a `phase`: how far into a pass of its sound the stroke begins, as a fraction of one (0 up to 1). A host that cuts a repeating stroke inside a repeat can draw the piece after the cut as it plays: the wave goes on from where the cut fell, the hits move back by as much, the first seam stands where the sound comes round to its top, and the passes after that sit back. `strokeLevels`, `strokeWavePaths`, `repeatSeams` and `hitPositions` take the same `phase`; `passPhase` and `strokeRepeats` are exported with them. With no `phase`, or 0, every stroke is drawn as it was, to the last bit.

- [#146](https://github.com/kieranklaassen/live-mix/pull/146) [`4a90e5e`](https://github.com/kieranklaassen/live-mix/commit/4a90e5e405b73866ffd33488f3d4fc0a5dbeb85b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `resolveReplacementTracks`: a `remainingSeconds` of `NaN` (what is left of a track whose length has not loaded yet) picked nothing, where the function promises at least one track. It now picks one, as a time left of 0 does.

- [#151](https://github.com/kieranklaassen/live-mix/pull/151) [`3c9712f`](https://github.com/kieranklaassen/live-mix/commit/3c9712f71ca65c6dc511e663f7c4ff9ea52dcac2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `@kieranklaassen/live-mix/testing`: `VirtualPush.turn(encoder, steps)` never came back for a number of steps that is NaN or an infinity, so a test that worked its steps out wrong hung the whole run with no message. It throws a `RangeError` now. Every finite turn sends what it sent.

- [#151](https://github.com/kieranklaassen/live-mix/pull/151) [`3c9712f`](https://github.com/kieranklaassen/live-mix/commit/3c9712f71ca65c6dc511e663f7c4ff9ea52dcac2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The plug-in host takes no parameter value and no sample rate that is no number. JSON cannot write one, but the host read one out of the text `"nan"`: `setParam` clamped it to 0..1, where it is still no number, and gave it to the plug-in, which put it into every sample it played from then on; `load` made the plug-in at that rate. `setParam` now leaves the parameter where it is, and `load` answers that the sample rate is out of range. A number past either end of a parameter, however far, is taken to that end as before.

- [#152](https://github.com/kieranklaassen/live-mix/pull/152) [`4fd02cd`](https://github.com/kieranklaassen/live-mix/commit/4fd02cde44e3789de407da87ee40549541d5d1c8) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `@kieranklaassen/live-mix/testing`: `VirtualPush.plug()` brings the device back "as it powers up", and now also without the MIDI start it had received (`animating` is false again until the host sends one), with the touch strip at rest and its LEDs dark, with the first MPE channel next, and with no display frame half received: a host that was in the middle of a frame when the cable came out had its next frame's header taken for pixels, and the device reported an error a real one would not have. The LED and display brightness are kept as before. `VirtualPush.usb().requestDevice` rejects with "No device selected." while the cable is out, as a chooser with nothing to pick does, where it handed the display out and marked it allowed.

- [#192](https://github.com/kieranklaassen/live-mix/pull/192) [`a99287f`](https://github.com/kieranklaassen/live-mix/commit/a99287f09c5266fcb8d9206e0c25c6d765e6a1a6) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A way of playing has something to play on a drone (`./dsp`). A held sound with fewer than two notes above the one it stands on had no way at all: there was no chord to deal. It is now read with notes lent to it from its key, the third, the fifth and the octave above the standing note where the sound does not hold them, until three notes are above it, so the six ways that play a held chord (Rising, There and back, Outside in, Staggered entries, Voices come and go, Unequal rounds) play a held note or a held pair as well. `lentNotes(sound, key)` lists what a sound is lent, low to high, and is empty for a sound with a chord of its own, for a phrase and for keys that are not pitches. A lent note sounds only in a take: without `plays` every render is what it was, and so is every take of a sound that is lent nothing. One thing differs for a sound that had takes before: a held sound of two notes played Rising, There and back or Outside in past half of `far` (the one case such a sound had takes in) now deals its lent notes too. The rows of those six ways say "A held note or chord" under what they need.

- [#72](https://github.com/kieranklaassen/live-mix/pull/72) [`782e8a5`](https://github.com/kieranklaassen/live-mix/commit/782e8a513599b77eba15e5cbd6918d02a150fa2c) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Ableton Link and Link Audio, through the plug-in host.

  A page cannot be a Link peer (Link is multicast UDP), so the host a desktop shell already runs for hosted plug-ins joins the session, using Ableton's own library (Link 4.1, pinned in `native/host/cmake/LiveMixLink.cmake`; `--no-link` builds without it).

  - `NativeLink` (`./native`): the session as the page sees it. `set({ enabled, name, bpm, quantum, startStopSync, audio })`, `state` and `onChange` (peers, tempo, playing, Link Audio channels), `beatAt` and `localMsAtBeat` on the page's clock, `start(beat, { playing })` which answers when the beat falls (at once alone; on its place in the bar with peers), `followStart` and `stop` for start/stop sync.
  - `OutputClock`, `LinkClockOffset` and the beat arithmetic (`linkBeatAt`, `linkPhase`, `nextBeatInPhase`): from a session beat to an `AudioContext` time.
  - `LinkAudioSender`: connect a node to its `input` and the session gets a Link Audio channel, stamped with the beat each block is heard at. New worklet bundles `worklets/link-tap.js` and `worklets/link-audio.js`.
  - `Transport.nudge(deltaSec)`: slides a playing transport by a few milliseconds without re-pinning it, for following an outside clock.
  - A tempo change that keeps clips on their beat: `Transport.rescale(ratio)` stretches the position and the loop, `Scheduler.rescale(apply)` takes starts already handed over along to their clips' new positions (`Schedulable.rekey`, which `AudioTrack` has) so sounding clips play on, and `ScoreRenderer.stretchTimeline(ratio)` does both for the next edit of a score document.
  - Host protocol: `link`, `linkPing`, `linkStart`, `linkStop`, the `link` event, the `/link-audio` path; `hello` gains `link` and `linkVersion`.
  - `FakePluginHost` in `./testing` answers the Link messages, with `host.link` (`FakeLinkSession`) to move the session by hand.
  - `buildPluginHost({ link, linkDir })` and `pluginHostLinkPeerPath` in `./native/shell`.

  Checked on Linux and macOS against a second peer that is Ableton's library (in the host's own tests and, on Linux, in Chromium with a real `AudioContext`); not against another Link program or over a real network. A host built with Link is covered by Link's GPL. See `docs/link.md`.

- [#66](https://github.com/kieranklaassen/live-mix/pull/66) [`5489141`](https://github.com/kieranklaassen/live-mix/commit/5489141765375c8da4dd51c2e4546bfa5c9dd1da) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Ableton Push 2 and Push 3 as a control surface with feedback: pads, buttons, encoders, touch strip, LEDs and the display.

  - `PushDevice` (over a MIDI input and output, found with `findPushPorts`): what the device sends arrives as `PushEvent`s (`pad`, `pad-pressure`, `button`, `encoder`, `touch`, `strip`, `pedal`), and its LEDs are set by name with `setPad` and `setButton`, with colour animations. It puts the app's colours into the device's palette (`open({ colors })`, `setColors`), sends an LED only when it changes, configures the touch strip and the pressure mode (channel, poly, and MPE on Push 3), and on `close` gives the device back its palette and settings. Without the sysex permission it falls back to the default colours Ableton documents.
  - `PushDisplay` (over WebUSB): `PushDisplay.request()` asks for the device, `show(rgba)` sends a 960 × 160 picture. It keeps the newest frame when frames come faster than they go out and repeats the last one so the display stays lit. `encodePushFrame` and `decodePushFrame` are the pixel format on their own.
  - `pushPadPitches` / `pushPadPitch`: Push's two note layouts (in key and chromatic, rows a fourth apart) for any scale, with each pad's role (`root`, `scale`, `outside`).
  - The protocol as constants and pure functions: `PUSH_BUTTONS`, `PUSH_3_BUTTONS`, `PUSH_ENCODERS`, `PUSH_DEFAULT_COLORS`, `pushSysex`, `pushSetPaletteEntry`, `parsePushIdentity` and the rest, from Ableton's published Push 2 interface manual. Push 3 has no published manual; what it adds (product id, extra buttons, the jog wheel, MPE) is taken from open-source drivers and marked so in the code.
  - `VirtualPush` in `./testing`: the device's side of the protocol with no hardware. It stands in for `navigator.requestMIDIAccess()` and `navigator.usb`, shows what a device would show (pad colours, the screen's pixels) and lists anything sent that is outside the documented protocol.

  Nothing here has run against a physical Push; see `docs/push.md`.

- [#142](https://github.com/kieranklaassen/live-mix/pull/142) [`b8e4500`](https://github.com/kieranklaassen/live-mix/commit/b8e45007bf9c4014965e414f49a2858ba9b67338) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The agent layer: a batch whose children went unchecked, a write that waited and was nobody's to undo, and the lookups that every object answers.

  - `validateSchema`: a `required` key that every object answers to (`constructor`, `valueOf`) counted as given when it was not. The value's own keys are asked.
  - `validateSchema`: a list with a place that holds nothing (`[1, , 3]`) went past its `items`; every place is checked.
  - `validateSchema`: a value JSON cannot carry (`undefined`, a function, a symbol, a bigint) was taken for a `null` and went past a schema that allows one. Where a type is asked for, it is refused and named by what it is.
  - `AgentController.call('batch', …)`: a batch's children were known by their `type` alone. A child with an argument missing or of the wrong kind reached the rails: a `strip.set` with no `value` left no number in the fader's slew budget, so every later move of that fader failed, a `value` of `null` set the level to 0 and answered ok, and a `batch` among them with no `ops` made the call throw with no audit entry. Each child is held to the schema of its own tool, a batch inside a batch too, and the call fails with `invalid_args` naming the place (`ops[1].value`).
  - `Rails.rateLimitFor`: a tool named as every object answers (`constructor`), or `default`, was given that member or the default row and not the limit its own spec declares.
  - `device_set_param`, `device_set_params`: a parameter named `constructor` (or `toString`) was taken for one the device has and failed with a range of `undefined..undefined`. Only the device's own parameters have a range.
  - `Rails.slewGain`: a move from or to what is no number spent the budget and left no number in it. Such a move passes unslewed and spends nothing.
  - With an `Arbiter`: a write that waited behind a hold and then landed was in no call's audit entry, so `undo` after it took back the call before it and the landed write stayed. The controller listens to the arbiter and adds a landed write, and its inverse, to the entry of the call that asked for it.
  - With an `Arbiter`: a call that applied some of its writes and left one waiting behind a hold looked finished to `undo`, which took back only what had applied and marked the call undone; the waiting write then landed on an undone call and stayed, past an `undo` that answered "already undone". Such a call carries what it still waits for (`entry.waiting`) and `undo` refuses it until the write lands or is let go.
  - With an `Arbiter`: an `undo` whose own write waited and was then dropped (stale, superseded, cancelled) had marked its call as undone, and the call could not be undone again. The mark is taken off when the undo applied nothing.
  - `useArbiter`, `useArbiterTarget`, `useVersions`: a hook given another arbiter, another target or another history at the same revision count went on returning the one before. The source and the target are part of what is compared.
  - `useArbiterTarget`: a target in hand stayed held against every agent write when the control was given another target or left the page before `release`. The hook lets go of its own touch on both, as `useStrip` and `useDevice` do.

- [#54](https://github.com/kieranklaassen/live-mix/pull/54) [`23dd209`](https://github.com/kieranklaassen/live-mix/commit/23dd209b4c15b9468b2764fa6eaeadcaa779f3e9) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Foundation for the ambient instruments and effects, and the first of them:

  - `cpp/kit`: a JUCE-free, allocation-free DSP kit shared by new devices (delay lines, TPT/ladder/biquad filters, PolyBLEP oscillators, LFOs and drift, ADSR, voice pool, FDN helpers, Hilbert pair, FFT, delay pitch shifter, 2x halfband oversampler, grain pool, sample store, idle gate, parameter smoothing), with a native test.
  - Spec devices: a device whose `cpp/devices/<id>/device.json` carries its parameter table gets its C++ parameter header, ABI shim, TypeScript module, registry descriptor and build/test entries generated by `scripts/gen-devices.mjs`. `scripts/dev-device.sh <id>` is the inner loop for one device.
  - `tape-echo` (`createTapeEcho`, `TAPE_ECHO_DESCRIPTOR`): tape delay with three heads, wow and flutter, saturation and a band-limited loop. It sleeps when idle.
  - `ParamSpec.choices`: labels for an enumerated parameter; `DevicePanel` and `formatParamValue` print them. `DeviceDescriptor.description`, more `DeviceCategory` values (`delay`, `modulation`, `pitch`, `drive`, `texture`) and `DEVICE_CATEGORIES` for grouping a device browser.
  - `WasmDevice.loadSample(channels, sampleRate)` and the `device_sample_*` ABI entry points, for devices that play a loaded sound.
  - `registerStockWasmDevices()` now also registers the generated devices.

  `InstrumentTrack.setDevice(device)` swaps the instrument on a track and keeps its strip. `DeviceChainView` now edits any insert chain (a track, a strip or a bus such as the master), takes `pinned` and `filter`, and groups its picker by category without instruments.

  Under `lm-dense` a device chain lays out as a rack (`--lm-rack-rows`, `lm-device--rack`). `SAMPLE_DEVICE_IDS` lists the stock devices that take a sound through `WasmDevice.loadSample`, which posts a `sample` message to the worklet.

- [#54](https://github.com/kieranklaassen/live-mix/pull/54) [`23dd209`](https://github.com/kieranklaassen/live-mix/commit/23dd209b4c15b9468b2764fa6eaeadcaa779f3e9) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Ambient devices, built as spec devices on `cpp/kit` and registered by `registerStockWasmDevices()`. Each has a native harness under `cpp/test` and presets in its `device.json`.

  Ported from the kkfonie DSP (each manifest records the source commit and every deviation from it):

  - Instruments: `ember` (16-voice subtractive pad synth) and `thesis` (chords of resonant noise bands, mirrored around a centre note within a scale).
  - Effects: `chorus`, `flanger`, `phaser`, `saturator`, `auto-filter`, `lattice` (scale-aware four-voice harmonizer), `sympathetic` (strings tuned to a scale that ring with the input) and `bloom-reverb` (a tail read through reversed, pitch-shifted grains).

  New:

  - Instruments: `grain-synth` and `sampler` (both play a loaded sound, see `SAMPLE_DEVICE_IDS`), `fm-glass`, `tine-piano` and `organ`.
  - Reverbs: `shimmer`, `expanse` (with a lossless freeze) and `spring-reverb`.
  - Delays and loops: `tape-loop`, `reverse-delay` and `grain-delay`.
  - Texture and pitch: `grain-cloud`, `spectral-blur`, `freq-shifter` and `tape`.
  - Movement and dynamics: `tremolo`, `rotary` and `swell`.

  A `WasmDeviceDefinition` that gives only `latencySamples` now reports `latencySec` as well, so delay compensation sees the device whichever field it reads.

- [#55](https://github.com/kieranklaassen/live-mix/pull/55) [`a8ab597`](https://github.com/kieranklaassen/live-mix/commit/a8ab597d2e594a7515100232a8114b00297289be) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - More ambient instruments, built as spec devices and registered by `registerStockWasmDevices()`:

  - `wavetable`: a pad that travels through five additive tables (glass, vowels, reed to saw, hollow, spectral).
  - `drone`: held keys of just-intoned partials that each drift in pitch, level and position, with a sub, tuned air and a latch.
  - `atmosphere`: wind, rain, sea, fire, vinyl and hum, synthesised and played from the keys.
  - `bowed-string`: one waveguide string, plucked, held by an ebow or bowed. It is marked `experimental`: twelve bowed notes with the detuned second string measure about 6 % of real time in WASM, over the 5 % line.
  - `choir`: a wordless voice pad, two or three singers per note through one bank of five formants that morphs Ah, Eh, Ee, Oh, Oo.
  - `modal-bells`: struck and rubbed metal, glass and wood (church bell, singing bowl, vibraphone, bar, kalimba, glass, gong) as banks of decaying modes.

  `ember` is now marked `experimental` as well: its unison presets pass 5 % of real time in WASM with eight notes held (Super Saw measures 8.7 %). `docs/devices.md` has the measured cost of every spec device and the kit follow-ups found while building them.

  `InstrumentTrack.setDevice` now leaves the outgoing device's output wired into the strip, so the release of the notes it was holding is heard instead of being cut. The strip no longer tracks that node: the caller disposes the old device, or disconnects its output, once the tail has gone.

- [#152](https://github.com/kieranklaassen/live-mix/pull/152) [`4fd02cd`](https://github.com/kieranklaassen/live-mix/commit/4fd02cde44e3789de407da87ee40549541d5d1c8) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `Knob` and everything else on `useParamControl`: Enter on a control of two places whose click a host kept (a mapping mode that picks a control and does not work it) left the control armed until the next key on it, a blur or a click that reached it, so a later click that no pointer made (a script's `element.click()`, a screen reader's) switched it. Enter is over when the key goes up. An Enter whose click reaches the control switches it as before. `ParamControlHandlers` gains `onKeyUp`.

- [#146](https://github.com/kieranklaassen/live-mix/pull/146) [`4a90e5e`](https://github.com/kieranklaassen/live-mix/commit/4a90e5e405b73866ffd33488f3d4fc0a5dbeb85b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `ScoreRenderer`: a pass in which an insert's id changes strip goes through,
  whichever of the two strips is built first.

  A pass gives the strips their inserts one after another (the master, new
  owners, then the rest), and each strip dropped what had left it only on its own
  turn. An id that was on one strip in the score rendered and on another in the
  next was therefore still rendered when the strip it goes to came first:
  `device "<id>" is already rendered`, the pass did not land, and every later
  pass failed the same way. A host reached it by loading one piece over another
  that has the same instance id on another strip (an equaliser on an instrument
  track in one, on the master in the other), or with two edits folded into one
  pass.

  Where the strip an id goes to comes first, the insert it leaves is now taken
  off its strip once the new one is made. It is made anew where it goes, as it
  already was in the passes that went through, and those passes, like every pass
  in which no insert changes strip, make the same calls in the same order as
  before. A pass that fails before the new one is made leaves the insert where it
  was.

  `swapInstrument` takes back only the name it gave: an instrument that could not
  be made under an id an insert or another owner's device still has no longer
  leaves that device without its name in the renderer.

- [`a3d7d15`](https://github.com/kieranklaassen/live-mix/commit/a3d7d15254de911edfadb705d26591d24541418a) Thanks [@claude](https://github.com/claude)! - An SFZ file is read as the instrument it is when a key is struck. `parseSfz` counted key
  switches, pedals, wheels, chance and fades as unsupported and read every region all the
  same, so four articulations sounded at once, a piano played its recordings for the pedal up
  and the pedal down together, and random takes lay on top of each other. The map holds what
  plays on the instrument as it stands after loading, with nothing else touched: one
  articulation, controllers where the file puts them, random takes in turn, one layer at a
  time where layers fade by velocity or key, and each recording at the level and on the side
  its controllers give it. What waits for something else is left out, and `warnings` says so
  in one sentence for each kind. So is what never plays: a range that is upside down, which
  was turned round before, and a place that its sequence does not have.

  `parseSfz` takes a function, `loop`, that says where a sound repeats by its own file. A
  region that says nothing of a loop, or asks for one without its points, repeats there. The
  sound library gives it, so a held sound in an instrument file is held. An `#include` that
  stands between the opcodes of a line is read as well.

- [#166](https://github.com/kieranklaassen/live-mix/pull/166) [`246a5f1`](https://github.com/kieranklaassen/live-mix/commit/246a5f174f0230dc4771799a853729ad437fba34) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Every stock instrument has a skin, and a plate can show an instrument
  (`./react`):

  - `DEVICE_SKINS` has a plate for each of the 37 instruments, the two kits
    among them: a colour of its own, a finish, a knob cap, and a display. `deviceSkin(instrument)` answers
    with it where it gave the quiet skin before.
  - An instrument's display shows the instrument as its knobs set it (strings as
    long as they ring, bars, a tube, a wave, an envelope), lights the part a note
    plays for as long as the device lets it sound, and shows the level that comes
    out. The figures a display works that out from are the device's own, and each
    family's test holds them to the DSP header they were read from.
  - `DevicePlate` takes `spread`: every knob on the plate at once, with no `+n`
    cell. Upright, the display keeps a pedal's window at the top left, and the
    knobs stand in two rows beside it and two rows under it; up to eight knobs
    the plate is exactly a pedal, and more widen it by whole cells.
  - A skin (and a `PlateFace`) takes `sections`, the knobs in groups that belong
    together, each kept as a block with an empty column to the next, and `wide`,
    a display twice as wide on a plate of nine columns or more.
    `plateLayout` takes `spread` as its fifth argument and answers with a
    `spread` field: the display's columns, the rows' heights and each knob's
    cell. `plateSections` reads a skin's sections for the knobs a device has.
  - A display can be told the notes its device was sent: `live: { notes: true }`
    fills `frame.notes` (`DisplayNote`: id, frequency, gain, and seconds since it
    began and since it was let go). `WasmDevice` remembers them (`playedNotes()`,
    `NoteWatchDevice`, `isNoteWatchDevice`, `PlayedNote` from the root entry): the
    held notes and, for a minute, the ones let go. Nothing of it reaches
    the sound, and a display that does not ask is given none.
  - A display is told how long the sound a sample device was handed is:
    `frame.sampleSeconds`, from `WasmDevice.loadedSampleSeconds()`
    (`SampleWatchDevice`, `isSampleWatchDevice` from the root entry), null while
    the device plays the sound it is built with and once it is handed
    an instrument of zones.
  - `instrumentDisplayKit` has what the instruments' displays share (a pitch's
    place and name, the foot that fills with the level), for a host that draws
    a display for an instrument of its own.
  - The plate bench shows instruments with `?instruments=1`, each played a phrase.

  An effect's plate, a flat plate and an upright plate without `spread` are as
  they were.

- [#48](https://github.com/kieranklaassen/live-mix/pull/48) [`d64e686`](https://github.com/kieranklaassen/live-mix/commit/d64e6863840e64eafbf8e24abc31ec630423ed8d) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Review follow-ups on the arbiter, the strip hooks and warped clip entry:

  - `Arbiter`: a `score.replace` (a `VersionHistory.restore`, or its undo/redo) now cancels every write still waiting, so stale deferred writes no longer land on the restored score — including in the same release pass in which a deferred restore itself lands.
  - `Arbiter`: a write from an author that takes no hold (e.g. `system` rails) still writes through to the graph while a hand's override keeps the renderer off the parameter; before, the document changed but the graph did not.
  - `useStrip`/`useTrack`: `toggleMute`/`toggleSolo` flip the score's value when arbitrated (the engine strip follows the renderer later), so two quick toggles alternate instead of repeating.
  - `warpClipSecAt` is now the exact inverse of `warpSourceSecAt` before the first segment as well, so a warp whose first marker is not on beat 0 enters at the marker's timeline position instead of the clip start.

- [#159](https://github.com/kieranklaassen/live-mix/pull/159) [`67f9295`](https://github.com/kieranklaassen/live-mix/commit/67f9295afd8bdf809fefad4e9322440466f16899) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Bass. Four new instruments, each with sixteen presets of its own: `sub-bass` (a sine with a pitch drop at the strike, harmonics that can be added and a drive), `fm-bass` (two operators with feedback and a sub), `acid-bass` (one oscillator through a resonant low-pass, with accents and slides between overlapping keys) and `string-bass` (plucked electric, fretless and upright strings). The bank has a `bass` category with a preview phrase of its own (`FACTORY_PRESET_CATEGORIES`, `FactoryPhraseName`) holding 91 presets: twenty on each new instrument (a few of those under other categories) and 24 on the instruments that were there, ten of them on `ladder-bass`. 68 bass sounds, numbers 201 to 268: 23 single notes, 9 held tones that loop and 36 lines of 4, 8 and 16 seconds on the synthesizers and on the strings, 35 of which have a `bpm` and keep time at any tempo (`inTime` in `sounds/rhythm.ts` writes a timed loop as strokes). The bank is now 844 presets and 244 sounds.

  Each of the four has its plate (`./react`): a colour, finish and knob cap in `DEVICE_SKINS`, and a display that shows the instrument as its knobs set it and lights the note being played: the wave and the note's fall onto its key (`sub-bass`), the partials and how they close (`fm-bass`), the line of notes under the filter's edge (`acid-bass`), four strings from above (`string-bass`). Each display's figures are held to its DSP header by its own test.

- [#132](https://github.com/kieranklaassen/live-mix/pull/132) [`52ff5a1`](https://github.com/kieranklaassen/live-mix/commit/52ff5a173d005a290d6da66fe1fb25c4be1719c9) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A move cell keeps the focus, and a carry scrolls back no further than the chain's start.

  - `DeviceChainView`: with the focus on a device's "Move later" cell, Return moved the device and the focus fell to the page, since the block that moves is the one taken out of the page and put in again. The cell that was pressed while it had the focus is given it back once the device stands in its new place; at the chain's end, where that cell goes dim, the cell beside it. On a plate the tools are not drawn once the focus is gone, and what is not drawn takes no focus: the plate carries `data-lm-refocus` for the moment of that focus, and the stylesheet draws the tools under it. A focus that went elsewhere meanwhile is left alone.
  - `useChainReorder`: a device carried with the pointer held at the scroller's near edge scrolled the bar back past the chain's first device, into whatever the host stands before the chain. The carry now scrolls back no further than the chain's own start (`carryScrollMin`).
  - A device taken within the edge's reach no longer sets the bar scrolling at once: an end scrolls only after the pointer has been clear of it, or has moved towards it (`armedEnds`).

- [#140](https://github.com/kieranklaassen/live-mix/pull/140) [`196ae02`](https://github.com/kieranklaassen/live-mix/commit/196ae024003234bf6e6b5d3e574595a941f15e91) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A hundred effect chains for every pack: 2,500 more chains, fetched apart from the bank.

  - `loadFactoryPackChains()` fetches every pack's chains once, each a `FactoryChain` stamped with its `pack`; `FactoryPack.chains` says how many a pack holds and `FACTORY_CHAIN_PACK_SIZE` is the hundred. They are a chunk of their own, like the packs' presets and sounds.
  - A pack chain is two to four effects in one of the bank's seven groups, every effect on one of its own presets, with an id under its pack's.
  - The chains are drawn, not written: a bench in the repository (`src/dsp/factory/chain-packs/bench/`, no part of the package) fills recipes from a lexicon of the 826 presets of the 54 effects there were when they were drawn by each pack's palette, brings each chain to level and keeps it only inside the bank's limits and clear of every chain kept before it. Measured on three dry sounds and read, a reader to a pack, for what a measurement cannot see, three times over as what each reading struck was mended and drawn again; never heard. See "Pack chains" in `docs/factory.md`.

- [#116](https://github.com/kieranklaassen/live-mix/pull/116) [`21e05fb`](https://github.com/kieranklaassen/live-mix/commit/21e05fb922b79d172a9bec6dc5d264983f2c7e89) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A chain takes a host's own tools on each device, and marks where something carried in from outside would land.

  - `DeviceChainView` takes `deviceActions(device, index)`: tool cells of the host's own for one device (swap it for another, keep its settings), drawn after the two move cells and before the remove cell, on a plate and on a panel. `index` counts among the devices shown. A button there keeps its own press and never starts a carry.
  - `DeviceChainView` takes `dropAt`, the place among the devices shown where something carried in from outside the chain would land (0 heads them, their number ends them, `null` is none). The chain stands its marker (`lm-chain__marker`) in that gap and has the class `lm-chain--receiving` meanwhile. A carry of the chain's own has the marker while it lasts, and a chain that shows no device marks nothing.
  - `chainDropIndex(chain, clientX)` reads that place for a pointer off the chain's element (`.lm-chain`): past a device's middle is after it. `dropIndex(spans, x)` and `dropMarkerPosition(spans, index)` are the same counting and the marker's place without the page, for a rack a host draws itself.

- [#107](https://github.com/kieranklaassen/live-mix/pull/107) [`c5db9a6`](https://github.com/kieranklaassen/live-mix/commit/c5db9a6d498e3cca3074b4d9d0eed54f506f1b1f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A linear clip with no fade of its own no longer clicks where it starts or ends, and a looped sound that follows itself is still unbroken.

  A clip with no fade-out used to end with a hard stop, and one with no fade-in to start at full level. For a sound that starts on its attack and dies away that is right. A sound made to loop starts and ends partway through a wave, so it stepped from silence onto its first frame and from its last to silence, and a clip cut partway through any sound stepped where it was cut: a click, on every pass when the clip ends where the loop does.

  `AudioTrack` now looks at the sound (`clips/seam.ts`: `entersOnStep`, `leavesOnStep`, `comesRound`, a jump against the sound's own largest move in the 5 ms beside it) and, for a clip with no fade of its own at that end:

  - **Cut partway through its sound**, where the cut is a step: the voice sounds on for 5 ms past the clip's end, fading, on what the sound goes on to (a tail). A cut within those 5 ms of the source's end tails as far as the source goes.
  - **Ending where its sound does, on a sound made to loop** (it comes round on itself and starts partway through a wave): the same tail, on the start of the sound. A clip that does not loop has its source brought round for it.
  - **Ending where its sound does, on a sound that just stops partway through a wave**: its last 5 ms fade.
  - **Starting on a sound made to loop**: it comes up over 5 ms.

  The tail and the come-up are each other's mirror, so a looped sound followed by itself (a clip the length of the loop when the loop comes round, two clips end to end) sums to the sound unbroken, as it was before, and followed by anything else it is a 5 ms crossfade. A sound that starts from rest is not touched at its start, a sound that has died away is not touched at its end, a clip's own fade is left as drawn, and a clip drawn longer than a sound that does not loop is left to run out as before. A rate change moves the tail with the clip's end. Equal-power clips are untouched.

  A voice that starts on time from silence, by the come-up or by a fade-in of its own, is also silent from half a frame before its start: the source starts on the frame nearest its time and the level takes hold on the first frame after it, so about every other start sounded one frame at full level ahead of its fade.

  `voice.endTime` is still the clip's end; the tail is past it. This replaces the ease-out over a cut clip's last 5 ms from [#105](https://github.com/kieranklaassen/live-mix/issues/105): that left the next pass to start on a step, and made a dip where a tail makes a crossfade.

  Measured in ambient-live with an 8 second harmonium loop across the piece, as the largest jump between frames against the sound's own largest (0.019): at the end of a one-shot export 0.073 before and 0.015 after, at the start of the file 0.076 and 0.013, where a 14 second piece comes round 0.078 and 0.015, where a 32 second piece (four repeats) comes round 0.015 both times.

- [#181](https://github.com/kieranklaassen/live-mix/pull/181) [`3b82cdb`](https://github.com/kieranklaassen/live-mix/commit/3b82cdba994b92b0c38bf7e7618e857be45cf8a4) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A clip cut in two can sound as it did whole: `EngineOptions.joinClips` (and `AudioTrackOptions.joinClips`, `follows` and `followedBy` on `AudioTrack.play`). Off by default, and nothing a host plays changes until it asks.

  A linear clip with no fade of its own is let in and out by itself: cut partway through its sound it tails for 5 ms past its end, and a clip entered partway on time starts at full level. Two clips of one sound laid end to end, the second playing on from where the first stops, were so not what one clip over both plays: for 5 ms the tail and the second clip summed to up to twice the level, a bump of up to 6 dB, and a clip that ended with its sound just before a clip that came up on it left a dip of 10 ms.

  A track that joins its clips lets the two in and out as each other's mirror. The second comes up under the first one's tail, on the frames the tail reads. A first that ends with its sound tails on the frames the next clip enters on, where the sound comes round there, and the next comes up under it; it is left square only where its sound ends at rest and the next enters square. Clips are joined when they are of one source on that pass, play the same way round, have linear fades and none of their own at the join, touch on the timeline, and neither is muted or sat out of the pass by chance. The second comes up only under a tail the voice before it has when the second is handed over: where play starts at or just before the cut, the first was stopped by then, or the first has no tail because the second was put there after it was handed over, it enters as it did.

- [#143](https://github.com/kieranklaassen/live-mix/pull/143) [`c45982f`](https://github.com/kieranklaassen/live-mix/commit/c45982f6e4c2c7edabb0ac6c623eae8c0c65af11) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The control layer: a controller on a list of choices, a target that changes hands, and ports and sockets that come and go.

  - `ControlSurface`, `resolveBinding`: a controller mapped to a parameter that is a list of choices (`ParamSpec.choices`) wrote the place between two of them (`type: 1.488`) into the device and, through `arbitratedControlWriter`, into the score. It writes the whole choice the devices already round to. A relative encoder and soft takeover on such a parameter go by where the controller stands, which the new optional `ControlBinding.hold` keeps.
  - `resolveBinding`: a device parameter named as every object answers (`constructor`, `toString`) was taken for one the device has and wrote `NaN`; through the arbiter the write threw. Only the device's own parameters bind.
  - `ControlSurface.setTable`, `map`, `unmap`: a target mapped to another source kept the last controller's edge and pickup memory, so the first press of the new button did nothing, and a fader with pickup could jump. A target that changes source, or loses its mapping, starts afresh; one mapped again to the same source keeps what it had.
  - `toggledValue`, `nudgedValue`: a stored `output` span that runs outside 0..1 let a toggle or a relative step answer a value outside it (7 for a span of -5..7), and such a toggle never came back down. Both keep to the part of the span inside 0..1, as `shapeValue` does.
  - `matchOscAddress`: a negated character class, or a range that spans it, took a `/` and so matched across two parts of an address (`/a[!b]c` matched `/a/c`). A class never takes a `/`.
  - `fromMidiAccess`: a port pulled out and plugged in again, which some browsers hand out as a new object under the same id, was answered with the wrapper of the old one, and `MidiInput` heard nothing from it. A wrapper is kept for the port object, not its id.
  - `webSocketTransport`: `ready`, and so `OscInput.open()`, never settled when the input was closed while the socket was still connecting. It resolves when closed.
  - `PushDisplay.open`: opened twice at once it started two keep-alive timers and `close` stopped one, so frames went on to a closed display. The second open finds the first done. `framesSent` starts at 0 with every open.
  - `PushDevice`: closed while `open()` or `setColors()` was still asking the device, it was closed and the app's colours were written over the palette it had just been given back, with their names still answering an index. An open or a `setColors` overtaken by `close` stops there.

- [#144](https://github.com/kieranklaassen/live-mix/pull/144) [`84ab76c`](https://github.com/kieranklaassen/live-mix/commit/84ab76c2d9bc0566155558f3d66b3b5f58170d38) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `Knob`, `Fader` and everything else on `useParamControl`: **Delete** or **Backspace** with the keys on the control returns it to its default (`resetValue`, else `defaultValue`), as a double-click does, as one gesture (`onChangeStart`, one `onChange`, `onChangeEnd`) so a host's undo takes it back in one step. The key stops at the control, so a page behind it does not also delete what is selected there. With a modifier held the key is left to the page, a held key is one press, and a disabled control takes nothing. The info view's hint line says so: "Double-click, or Delete with the keys on it, returns it to …".

- [#65](https://github.com/kieranklaassen/live-mix/pull/65) [`64efa11`](https://github.com/kieranklaassen/live-mix/commit/64efa11388e249d33133ef06d996e72940d50243) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Six device faults the factory bench found are fixed in the devices themselves (new `.wasm` for each). `ether-reverb`: a freeze switched on with nothing ringing (the "Frozen" preset, a saved session) waits for a sound and holds its tail, where it used to stay silent. `fet-limiter`: a ceiling after the compressor stops what the attack lets through at 0 dBFS (a click left at +18 dBFS with 24 dB of drive). `saturator`: DC Block works under the curve's ceiling, so a clipped low note no longer leaves up to 3.7 dB over full scale; aliasing figures are unchanged. `ember`: the pulse is centred on zero at every width (no DC off centre). `grain-synth`: the built-in sound folds to mono at every position. `hall-reverb`: the dry/wet balance is levelled, so the output no longer falls up to 7 dB as `mix` rises; saved `mix` values keep their balance and come out louder. The nineteen factory presets that end in `hall-reverb` are trimmed by what they gained and sit where they were.

- [#162](https://github.com/kieranklaassen/live-mix/pull/162) [`c29ba0e`](https://github.com/kieranklaassen/live-mix/commit/c29ba0eae8a4c872f310eff0eef88c9c87a17f79) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - An LFO on a WASM device's knob is worked out on the audio thread. `WasmDevice.modulate(name, { routes })` hands the stock worklet a parameter's travel, its base and the numbers of what moves it (`lfo` and seeded `random` sources); the worklet sets the parameter once a block from the block's own place on the audio clock, so the swing is smooth live and is there, the same every time, in an offline render, where the matrix's 40 ms `setParam` never moved a WASM device at all. `getParam` stays the knob's set value and `paramAt(name)` is where the value is now, from the same formula (`modulatedParamValue`). `ScoreRenderer` hands a score's `lfo` and `random` routes on such a device to it instead of the `ModMatrix`; the score's format is unchanged. Modulation of any device parameter now goes along the knob's travel (octaves on a log parameter, whole steps on a stepped one), in the matrix too. `Knob` takes `modulation` and draws the swing and the moving value outside React; `DevicePlate`, `DevicePanel` and `DeviceChainView` take `knobHint`; a device can be made already moving (`modulations` in the create options, so an offline render has it from its first block with no message to wait for), and `scoreDeviceModulations` gives a host that renders by hand what to make each device with.

- [#64](https://github.com/kieranklaassen/live-mix/pull/64) [`0385f24`](https://github.com/kieranklaassen/live-mix/commit/0385f24f9aec91473e4aebef1e15092df58c33b5) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A score can hold the whole sound of a track: the instrument an instrument track plays can be changed in the document, and a device can carry state besides its parameters.

  - `ScoreDevice.state`: opaque text a device holds besides its parameters (a hosted plug-in's own chunk, base64). `device.setState` sets or clears it. A device is created from its state (`DeviceCreateOptions.state`) with its `params` on top.
  - `device.replace { id, device }`: another device where one is. An insert keeps its place, an instrument track or a return keeps its strip. Automation on the old device goes with it and comes back on undo; the same instance of the same device with other settings keeps it.
  - `patchInstrumentOps(score, track, patch)`: the operations that load an instrument preset onto an instrument track (its instrument, then its effects), one undo step as a `batch`.
  - `ScoreRenderer` swaps a replaced instrument in on the track that is there instead of rebuilding it: strip, inserts and sends stay, and the old instrument rings out for `instrumentTailSec` (default `DEFAULT_INSTRUMENT_TAIL_SECONDS`, 10 s). `whenIdle()` also waits for a state on its way into a device.
  - `StatefulDevice` / `isStatefulDevice`: the contract for a device whose state a score keeps. `NativeDevice` implements it: `setState` skips a state it already holds and resolves to whether it loaded, `onStateChange` fires when the plug-in says its state changed or its window closes, `editorOpen` says whether the window is open. A value the plug-in reports where it already was is no longer an `onEdit`.
  - `followNativeEdits` keeps each hosted plug-in's state in the document (no undo step): when the plug-in first appears, after changes that came from it, when it says so, when its window closes, and every few seconds while the window is open (`state`, `stateDelayMs`, `statePollMs`, `onStateError`). `captureNativeState(document, renderer)` reads every plug-in now, for a save or an export.
  - Plug-in host: a `stateChanged` event when a plug-in tells its host that its state changed without a parameter moving.
  - The stand-in for a plug-in that is missing or does not load (`MissingNativeDevice`) takes notes and plays nothing, and a hosted instrument that fails to load now comes back as that stand-in instead of rejecting: an instrument track whose plug-in is not there renders silent and keeps its settings and state.

- [#89](https://github.com/kieranklaassen/live-mix/pull/89) [`a144554`](https://github.com/kieranklaassen/live-mix/commit/a14455496a594bf893781a9fd879937814226cd3) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Devices that cost less: nine more rest when there is nothing left to hear, and the mixer EQ's analysis takes a third of the time.

  - **Nine devices sleep.** `plate-reverb`, `fdn-reverb`, `ether-reverb`, `stereo-widener`, `true-peak-limiter`, `spectral-drifter`, `felt-piano`, `hall-reverb` and `fet-limiter` ran their whole DSP on silence for as long as they lived. Each now rests behind `kit::IdleGate` once its input is silent and its own tail is over, and wakes on input, a note or a parameter. At rest the nine together cost 2.8 µs a block where they cost 124 µs (`node scripts/bench-devices.mjs`, 128 frames at 48 kHz).
    - `plate-reverb`, `fdn-reverb`, `ether-reverb`, `stereo-widener` and `true-peak-limiter` render the same bits as before, after a sleep too: the reverbs keep their modulators turning while they sleep, and a held freeze never sleeps.
    - `hall-reverb` is the same while awake and after it wakes; asleep it writes exact zeros where it used to leave 1.6e-20 for ever. `fet-limiter` differs by at most 2.4e-7 after a sleep.
    - `spectral-drifter` and `felt-piano` are the same until their first sleep. After one, their free-running clocks (the grain cycle; the room's LFOs and the grit noise) go on from where they stopped, not from where they would have been: the same sound at another moment of its drift.
    - A Faust device states its own hold, the second argument of `FaustDevice<Dsp, IdleHoldSeconds>`: longer than anything the DSP goes on doing in silence that its output does not show (`docs/faust-devices.md`).
  - **`kit::Fft::forward_real`**: `forward()` for a real signal in half the butterflies. Only the lower half of every stage is worked out, with `forward()`'s arithmetic in `forward()`'s order, so bins 0 to N/2 come out as the same floats (`test_real_fft` in `cpp/test/kit_test.cpp`); the half spectrum is packed in one array of N. `ambient-eq`'s analysis and `spectral-blur`'s forward transform use it, and `ambient-eq` no longer steps what has settled. Both render the same bits as before; `ambient-eq` costs 4.7 µs a block where it cost 12.6 µs, `spectral-blur` 24 µs where it cost 31 µs (old and new alternated in one process).
  - `scripts/bench-devices.mjs` times every built device the way the worklet runs it, at work and at rest, and prints one JSON object: the way to compare two builds of the whole set (`--wasm <dir>` names the other build).

- [#70](https://github.com/kieranklaassen/live-mix/pull/70) [`84c4cf7`](https://github.com/kieranklaassen/live-mix/commit/84c4cf7678dc8ade1a4bbc876b2da6e12d0a9bdf) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `engine.stats` reports real figures, and a disposed WASM device stops taking processor time.

  - **Load.** `AudioContext.renderCapacity`, which `EngineStats` relied on, is in no shipping browser, so `supported` was false everywhere. Where it is missing and the page is cross-origin isolated, the engine now measures its own worklet processors (every WASM device and the plug-in bridge): each marks the time it works in a shared cell, and a worker (`worklets/load-sampler.js`) looks at that cell at random moments. `averageLoad` is their share of real time over the last interval, `peakLoad` the busiest of the last ten intervals, and `loadSource` says which figure it is (`'render-capacity'`, `'devices'`, or null: none). On a page that is not isolated there is no way to measure (the audio thread's only clock ticks in milliseconds, in step with the audio callbacks) and `supported` stays false. The browser's own nodes are not in the figure. Sampling runs only while something is subscribed.
  - **Devices.** `snapshot().devices` lists the worklet devices by kind, costliest first: how many, their load (devices source) and the memory their instances hold. The memory is there on every page.
  - **Dropouts.** Where the browser has playback statistics (`context.playbackStats`, `playoutStats` in older Chromium) `glitches` counts output underruns since the last reset and `underrunSec` is how long they lasted; `glitchSource` says what is counting.
  - **Fix.** `WasmDevice.dispose()` now tells its processor to stop. Before, the processor kept answering `true`, so every device ever removed from a chain went on being rendered, disconnected, for as long as the context lived: six disposed reverbs still took 8 % of real time. An app-local processor (`definition.processor`) should answer the new `{ type: 'dispose' }` message by returning `false` from `process`.
  - `LoadProbe`, `loadCells`, `LOAD_CELL_BUSY` and `wasmMemoryBytes` are exported for hosts with worklet processors of their own: claim a mark with `LoadProbe.for(context).claim(label)`, pass `claim.slot` in `processorOptions.load`, and store the mark in the busy cell around `process`.

  Measured against the same device modules run in a worker at the audio thread's pace (`browser-tests/specs/engine-load.spec.ts`): 9.4 % against 9.4 % for four Hall Reverbs and two Shimmers in headless Chromium. Run flat out, as `docs/devices.md` times them, the same modules take about half that: a block that starts on a cold cache every 3 ms costs about twice a block in a tight loop.

- [#145](https://github.com/kieranklaassen/live-mix/pull/145) [`9d0ea27`](https://github.com/kieranklaassen/live-mix/commit/9d0ea27e7805648c1618de75bb264779f6e47889) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A clip with `fadeCurve: 'equalPower'` and no fade-in, no fade-out, or fades longer than itself no longer throws while its voice is made.

  - `AudioTrack`, `StretchTrack`, `ElementTrack`: the equal-power envelope was written as two `setValueCurveAtTime` curves whatever their lengths. A browser refuses a curve of no length and a curve laid over another, so such a clip never sounded and stopped the scheduler's tick each time it was offered. With no fade-in the level is 1 from the start, with no fade-out it stays there, and fades longer than the clip (or than what is left of a stretch clip joined late) keep the fade-in and give the fade-out what is left, as the linear envelope does. Where both fades have a length and fit, the events written are unchanged.
  - `fadeOutVoice` / `fadeOut` on an equal-power voice over 0 seconds is a cut instead of a curve of no length.

- [#108](https://github.com/kieranklaassen/live-mix/pull/108) [`2a63c2a`](https://github.com/kieranklaassen/live-mix/commit/2a63c2aac3002a8ed2ecb91675c6d2f4097290fa) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The factory bank is four times the size: 680 presets (twenty for each of the thirty-four stock instruments, was five) and 216 effect chains (twenty more in each of the seven groups, was 76).

  - Nothing that shipped has changed: every earlier preset and chain keeps its id, its name and every value, and the new ones follow them in the same files. `FACTORY_CHAINS` is now put together from a file per group under `src/dsp/factory/chains/`.
  - A preset of the bank is held to the levels of a pack preset (raw preview peak at or below −8 dBFS, loudest 400 ms between −30 and −22 dBFS, side no louder than mid), so the bank and the packs play at one loudness in one list. A chain stays within 4 LU of the dry phrase and peaks at or below −5 dBFS. No two presets of one instrument may sound within 1 dB of each other (`printDistance`), and no two entries may be set exactly alike. Two presets and one chain that shipped outside the new levels stay as they shipped and are named in `src/dsp/factory/__tests__/support.ts`.
  - The bench (`FACTORY_REPORT=presets|chains`) flags what leaves the limits and lists each entry's nearest in sound; `FACTORY_WITH_PACKS=1` compares with the packs, `FACTORY_CATEGORY` narrows chains to a group, and `FACTORY_REPORT=stress` leaves each entry to ring for half a minute, plays it at full velocity and at the ends of the keyboard, and feeds a chain full scale and nothing.

  Every new entry was rendered and measured on the committed device modules; none has been listened to. What the bench found in the devices on the way (reverbs that put a single note to one side, mixes that are crossfades, noise that outlasts the notes) is in `docs/factory.md`.

- [#87](https://github.com/kieranklaassen/live-mix/pull/87) [`c4949dd`](https://github.com/kieranklaassen/live-mix/commit/c4949ddac5e826a337858873d57afd50c8871480) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Fifteen instruments ambient music is made with. Each is a spec device on `cpp/kit` with a native test that measures what it claims, six or more presets of its own, five factory presets, and a description of every knob. None is a sample or circuit emulation, and none has been listened to: every trait is held by a measurement.

  - `dusk` (Dusk): an eighties chorus polysynth. One oscillator a key with a locked sub octave, a four-pole filter that can sing, and a two-line stereo chorus (I, II, I + II).
  - `aurora` (Aurora): a dual-layer brass and string pad that starts dark, overshoots and keeps swelling while held, with a ring modulator sweep at the onset.
  - `ladder-bass` (Ladder Bass): a one-voice bass of two beating oscillators and a sub through an overdriven four-pole filter, with glide.
  - `chord-harp` (Chord Harp): the keys you hold are the chord, and each press sweeps it across up to four octaves of soft plucks over a held pad.
  - `guitar` (Guitar): a clean electric guitar through a pickup whose colour follows the fret, an amplifier and a speaker, with strum and swell.
  - `acoustic-guitar` (Acoustic Guitar): steel, nylon and twelve strings through a wooden body, plucked with a fingertip, a nail or a pick.
  - `pedal-steel` (Pedal Steel): long-ringing strings where an overlapping key bends the held one, with a shared bar vibrato and a volume-pedal swell.
  - `harp` (Harp): a concert harp with koto and guzheng strings, strings that ring in sympathy, pressed bends and a glissando.
  - `chamber-strings` (Chamber Strings): one to six bowed players on every note, each with their own pitch, vibrato and bow, through wooden bodies.
  - `tanpura` (Tanpura): a four-string drone plucked round and round, each pluck blooming into a sweep of overtones on its curved bridge.
  - `flute` (Flute): concert and low flutes, shakuhachi, pan pipes and wood flute, with breath in the tone.
  - `clarinet` (Clarinet): a soft reed from a clarinet's cylinder to a saxophone's cone, breathy when quiet.
  - `horns` (Horns): French horn, flugelhorn, trumpet open and muted, and low brass, in sections of up to four with a parallel harmony voice.
  - `mallets` (Mallets): marimba, vibraphone, xylophone, glockenspiel and celesta, with a motor and a roll.
  - `handpan` (Handpan): a hand-played steel pan and tongue drum whose ringing notes answer each other.

  Also:

  - `kit::PluckedString` and `kit::PluckExciter` (`cpp/kit/string.h`): one tuned delay loop with decay times at the fundamental and at a high partial, stiffness, a pluck-position comb and a pickup tap. Guitar, Acoustic Guitar, Pedal Steel and Harp are built on it.
  - Two more factory preset groups, `plucked` and `wind` (`FactoryPresetCategory`, `FACTORY_PRESET_CATEGORIES`), after `string` in browser order. The bank now holds 150 presets for thirty instruments.
  - Fixed: `kit::Adsr` kept a fast release that was cut short by the next note, so a key struck again while every voice was busy released in the steal time whatever Release said. Organ, Choir, String Machine, Atmosphere, Drone, Wavetable, Grain, Sampler, Glass and Bow are rebuilt with the fix.

- [#138](https://github.com/kieranklaassen/live-mix/pull/138) [`8ed19a5`](https://github.com/kieranklaassen/live-mix/commit/8ed19a5124b11b8b7a15d0a1606c0cc5c90da138) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Shift with an arrow key on a knob whose value the host holds (every knob of a
  device on a plate) adds up: ten fine steps are one whole step. Each fine press
  started again from the value shown, which is the host's rounded to whole steps,
  so the knob moved a tenth of a step once and then stayed, however often the
  key was pressed. Knobs that keep their own value were right already.

- [#138](https://github.com/kieranklaassen/live-mix/pull/138) [`8ed19a5`](https://github.com/kieranklaassen/live-mix/commit/8ed19a5124b11b8b7a15d0a1606c0cc5c90da138) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `DeviceChainView`: a finger on a plate's face no longer lifts the plate.

  A plate is taken anywhere on its face, and the face leaves a touch to the browser, which scrolls the chain with it. A carry began after 4 px sideways for any pointer, so the few px a resting finger slides before the browser calls it a swipe lifted the plate; near an end of the view the chain then ran under the still finger, and the plate landed a place or two away when the finger came up. A touch now takes a device only by the parts that keep a touch to themselves (`touch-action: none`): the grip, a panel's title bar, a host's own `data-lm-drag-handle`. A mouse and a pen take a plate by its face as before, and the plate's info text says which is which.

- [#145](https://github.com/kieranklaassen/live-mix/pull/145) [`9d0ea27`](https://github.com/kieranklaassen/live-mix/commit/9d0ea27e7805648c1618de75bb264779f6e47889) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Hosted plug-ins, racks and Link Audio: what is let go of when something is given up, and a few names and values that were taken for what they are not.

  - `NativeDevice.create` in an offline render: a device whose host did not open audio in time was given up half taken down. It went on listening to the host client, which outlives the render, and its bridge worklet was never told to stop. It is disposed whole.
  - `NativeDevice.create`: a saved value under `constructor` or `toString` was taken for one of the plug-in's parameters, because every object has those names, and sent to the host with no index, which the host takes for the plug-in's first parameter: that knob went to zero. Only the plug-in's own names are sent. `ScoreRenderer` asked the same way in three places (the values put back after a state has landed, a hand over a lane-bound control, a lane removed) and now asks for the table's own names there too.
  - `NativeHostClient`: a frame that is JSON and no object (`null`) threw out of the socket's handler. A `hello` answered with nothing, or with an error, left the socket open with nobody holding the client; it is closed and the connection refused.
  - `validatePatch`, `presetParams`, `patchDeviceParams`, `DeviceRegistry.create`: a device whose table is only known once it is made (`dynamicParams`, every hosted plug-in) had the values a chain or a preset holds for it refused (`has no parameter "p7"`) or dropped, though the descriptor says its names are not checked. They are let through as given, as the score's schema and the renderer already did; the device clamps them.
  - `validateDescriptor`: a factory preset that sets `constructor` passed where one that sets any other unknown parameter is refused.
  - `createMacroMapping`, `Rack.mapMacro`: a macro could be mapped onto `constructor`; the mapping had a function for a spec and no range. It is refused like any other parameter the device does not have.
  - `captureRackPreset`: a rack whose mapped device had been taken off its chain threw. The mapping is left out of the preset.
  - `createRackFromPreset`: when a device could not be made or a mapping named a missing device, the rack and the devices already made stayed connected with nobody holding them. They are disposed before the error is passed on.
  - `Rack.addChain`: a chain made with a gain or a pan that is no number kept `NaN` and wrote it to an AudioParam, which a browser refuses. It starts on the default, as `setGain` and `setPan` already did for a later change.
  - `buildLatencyReport`: a path whose destination is itself was counted twice, and every path feeding it carried the extra. A cycle of one is broken like any other.
  - `LinkAudioSender`, `LinkAudioReceiver`: what the worker had posted before it heard of a `dispose` arrived after it, so a disposed channel went back to `open` and called `onStatus` (and the sender `onStats`). A disposed channel stays closed. And one made with an `offsetMs` that is no number told its worker a clock that is no number; it is taken for no offset, as `setOffsetMs` already did.

- [#169](https://github.com/kieranklaassen/live-mix/pull/169) [`9ff0d29`](https://github.com/kieranklaassen/live-mix/commit/9ff0d29df78c190334fa493d25cfca81ea33e53d) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A skin can keep its finish off the lettering (`clearLettering`): the display
  and the names under the knobs then stand on plain plate, which runs out softly
  into the finish around them, and the plate carries `data-lettering="clear"`.
  The Ice plate has it: its speckle, as dark as its ink on so pale a plate, ran
  through the knobs' names and the words of the display. No other plate changes.

- [#76](https://github.com/kieranklaassen/live-mix/pull/76) [`0a2d1da`](https://github.com/kieranklaassen/live-mix/commit/0a2d1da2af3a7e57e601ce8c49c8ef7bf0572172) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `useInfo` and `InfoView` follow a `root` ref whose element is mounted after the view, or mounted again under the same ref: before, a view that rendered ahead of its root never listened and stayed on its idle line. `describeParams` is pinned in the public entry's export list.

- [#145](https://github.com/kieranklaassen/live-mix/pull/145) [`9d0ea27`](https://github.com/kieranklaassen/live-mix/commit/9d0ea27e7805648c1618de75bb264779f6e47889) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - An insert that cannot be wired or was disposed first no longer silences its strip, and a WAV whose header names no channels is refused.

  - `ChannelStrip.addInsert`, `Bus.addInsert`: the chain's tail was taken off what it fed before it was connected through the device. When one of those connects threw (a device of another context), the tail fed nothing: the track was silent, a bus listed the device all the same and lost its destination and its taps, and in a browser every later `addInsert` on the strip threw too. Both put the chain back as it was before they rethrow.
  - `ChannelStrip.removeInsert`: a device disposed before it was taken out has let go of what it fed, and a browser's node throws when told to let go of a node it does not feed. The call stopped half done: the chain open at the device, the device still listed, every further `removeInsert` of it throwing. The chain is now closed around the device all the same.
  - `readWavInfo`, `decodeWav`: a header that names 0 channels gave a frame of no bytes and a count of frames without end, and `decodeWav` then walked its frame loop for ever. Such a header (and one whose samples have 0 bits) is refused with an error, like a file that is not a WAV.

- [`1bd4dcc`](https://github.com/kieranklaassen/live-mix/commit/1bd4dcc19624ef37aa70c3bf928775ce05230791) Thanks [@claude](https://github.com/claude)! - An SFZ or DSPRESET file that is written to take for ever is read in a moment. Names that
  stand for each other many times over, comments and elements that are never closed, and
  thousands of names are each met once and said in the warnings.

- [#100](https://github.com/kieranklaassen/live-mix/pull/100) [`85d7b04`](https://github.com/kieranklaassen/live-mix/commit/85d7b043bc52a39e3c7c880644252b60d50ae326) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Two instrument presets and one mode lose a product's name.

  - `string-machine`: the preset "Solina" is now "Ensemble strings".
  - `bowed-string`: the preset "Ebow swell" is now "Sustained swell", the mode "Ebow" reads "Sustain", and the descriptions speak of a sustainer. The mode keeps its value, 1.
  - Both old preset names are in the devices' `formerPresets`, so a saved piece or patch that names one still loads the same sound. The bank and the two pack presets that loaded them name the new ones.

- [#164](https://github.com/kieranklaassen/live-mix/pull/164) [`04ad166`](https://github.com/kieranklaassen/live-mix/commit/04ad166a7ba1df9bcf1951fdb44d6acfb79a19d8) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Thirteen instruments of ideas no one instrument has, each with sixteen presets of its own and twenty in the bank. `flock`: every key calls a handful of small voices that fly in from elsewhere in pitch and space, gather on the note and hover. `magnet-piano`: piano strings sung by magnets tuned to one harmonic of the string, so a note swells out of nothing and can be swept up its own overtones, with a felt hammer to taste. `overtone`: a throat, pipe or reed drone whose mouth picks single harmonics out of its own tone and walks them by itself. `staircase`: stacked octaves under a fixed bell of loudness that glide, step in semitones or walk the held chord, always rising or falling and never arriving. `shortwave`: every key a far station in static, a whistle, a warble, pips or a murmur that slides in to its note, fades and drifts. `ice`: a frozen lake tuned to the keys, where a strike far off arrives as a falling chirp, echoes off the shores and the ice cracks by itself under held keys. `rewind`: notes played backwards that swell into their strike, after a set time or when the key is let go. `droplets`: the chord held is rained on, from an even pulse to loose rain, onto glass, wood, metal, water or felt. `prepared-piano`: a piano with a bolt, rubber, felt or paper on its strings, and a Mixed setting where every key has its own object. `graft`: breath, a bow, a mallet or a pluck set on a string, a stopped pipe, a bar or a bowl, sixteen crossings from two choices. `wind-harp`: the keys held are strings and the wind plays them, its speed lighting one harmonic of each string after another. `afterglow`: a felt, bell, pluck or glass strike whose own partials are caught and raised into a pad that blooms after the strike and fades on its own time. `feedback`: a string held in the air by its own amplifier, plucked and then caught by the loop, where the notes of a chord fight for the amplifier and the lead passes between them.

  Each has a plate of its own in `DEVICE_SKINS`: a colour no other plate has, a finish, a knob cap, and a display that shows the instrument as its knobs set it and lights what is played (`instrument-wires.ts`, `instrument-voices.ts`, `instrument-weather.ts`, `instrument-turns.ts`, `instrument-bodies.ts`). Prepared Piano is `experimental`: all twelve voices struck twice a second cost more than 5 % of real time in wasm.

- [#135](https://github.com/kieranklaassen/live-mix/pull/135) [`0769280`](https://github.com/kieranklaassen/live-mix/commit/0769280f12a6967074d23e4c4b399086a999e79e) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The React kit: a move always ends, a held mark comes down, and five smaller faults.

  - `useParamControl` (`Knob`, `Fader`): a control that left the page in the middle of a move never called `onChangeEnd`, so a host that took hold of a parameter at `onChangeStart` kept it. The move now ends once on every way out: the control taken off the page, switched off under the pointer (`disabled`), or the pointer taken from it (`lostpointercapture`, which a control taken out of the page and put in again gets in place of the pointer going up). The handlers gained `onLostPointerCapture`.
  - `PlateDisplayLayer`: the same for a handle of a display in hand: `onDragEnd` is called when the display leaves the page or loses the pointer.
  - `Meter` with `source`: the held mark stayed up for as long as the reading stood still (silence after a peak), since a reading like the last was not drawn. It now comes down when its time is over.
  - `quantize`: a step that is no power of ten (0.25) was rounded to the decimals of its size, not of how it is written, and gave 0.3 and 0.8. No stock parameter has such a step; a hosted plug-in may.
  - `Knob` / `useParamControl`: new `wholeSteps`. With it a key moves a whole step with Shift held too. `DevicePanel` and `DevicePlate` set it for a list and for a parameter with a step of its own, where Shift and an arrow sent a value between two entries (a filter's Type at 0.1) while the knob went on showing a whole one.
  - `onDisplayFrame`: a display whose draw threw left the shared loop with no frame asked for, and every display on the page stood still. The one that throws is left out and the rest go on.
  - `useChainReorder`: a chain changed by something else during a carry (a device added, removed or moved) had another device moved when the carried one was let go. Such a carry now moves nothing.
  - `Stroke`: seams were keyed by their px, and a short sound repeated more often than the stroke is px wide left seams of the old picture in the page when it was drawn again.

- [#119](https://github.com/kieranklaassen/live-mix/pull/119) [`22abb90`](https://github.com/kieranklaassen/live-mix/commit/22abb90940595ebe96b934dcc6f98e1e28b14302) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The kit (`./react`) does less work per frame, and draws what it drew.

  A `Meter` on a source no longer renders on every sampled frame. React renders it once, and again when its props change or an element comes or goes (the peak-hold marker, the bars and the readout of a LUFS meter); between those renders each reading is written straight to the elements, with the strings React wrote before and only where a string changed. The document reads the same after every frame, and a click still clears the clip lamp. `<Meter reading={…}>` renders through React as it did, and `useMeter` and `useDeviceMeter` are unchanged.

  Everything sampled on one frame scheduler now rides one chain of frame requests instead of one per hook, and subscribers with the same `fps` fire on the same frames, so a page of meters moves together. `subscribeFrameSampled(scheduler, intervalMs, sample, onValue, isEqual?)` is the same sampling without React state, for a host that writes a value to the DOM itself, and `subscribeFrames(scheduler, intervalMs, onFrame)` is the bare frame. `useFrameSampled` keeps its signature; a hook that joins others at its rate waits for their next frame instead of taking the one after it mounted.

  The waveform of a `Stroke` is worked out in about a quarter of the time, to the same paths. `strokeWavePaths(options, window)` returns the halo, the wave and the bars in one call: the columns are laid out once instead of being read back as an array of pairs for each path, the `L{x}` of a column is shared by every edge it is on, and a coordinate is printed without `toFixed` wherever that provably gives the same text (a tie, or a number next to one, still goes to `toFixed`). `strokeLevels`, `levelsOutlinePath`, `levelsBarsPath` and `fadePaths` return what they returned, character for character, and take less time doing it; a copy of the old implementation in the tests holds them to that over a few hundred random strokes and every edge the code has.

- [#137](https://github.com/kieranklaassen/live-mix/pull/137) [`3b06722`](https://github.com/kieranklaassen/live-mix/commit/3b06722d98ab3020b982bcf777319e35e1711e29) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The React kit's views: a timeline that hung the page, holds that were never let go, and eleven smaller faults.

  - `TimelineView`: a loop switched on over a timeline with no end (a new engine's, by the transport bar's Loop button) made the canvas infinitely long and the ruler never came to its last tick, so the page stood still. Such a loop is drawn as no loop, and `rulerTicks` gives a length that is not finite no ticks.
  - `TimelineView`: a clip's waveform is drawn when its sound is decoded after the clip is on the lane, and taken away when the store lets the sound go. Before, a lane read the store once as it rendered.
  - `useStrip` (`useTrack`, `useGroup`, `ChannelStripView`, `ChannelRowView`): with an arbiter, a fader in hand stayed held against every agent write when the view was given another strip in the middle of the move, when it left the page, or when the score dropped the track before the pointer went up. The hook keeps what it touched and lets go of it on each of these.
  - `useDevice`, `useDeviceParam`: the same for a parameter in hand when the panel is given another device or leaves the page.
  - `useFrameSampled`: the render that turns the sampling on took the value of the last time it was on, so a playhead moved at rest and then started stood for one frame where it last ran. The value is taken afresh in that render.
  - `useTransport`: new `pass`, the counted pass of the loop (`Transport.pass`). `TransportBar` printed `iteration + 1` as the loop pass, which is a new number after every start and every seek; it prints the pass.
  - `TransportBar`: the loop button of a timeline with no end read "0:00.0". It carries a length only when there is one.
  - `MixerView`, `TimelineView`, `ChannelStripView`: strips, lanes and sends were keyed by name, and names are unique per kind only. Two of one name left a copy of one of them in the page when the list was put in another order. The keys are unique now.
  - `ChannelStripView`: a send taken off and put on again at another level (what the score's renderer does when a send gains or loses its level) went on showing the old level.
  - `MasterStripView`: a device put on the master, or taken off it, shows without the mixer being drawn again.
  - `useSchedule` (and a lane of `TimelineView`): a clip with a `chance` was marked as sounding or coming up on a pass the scheduler's draw sits it out of. It is asked `soundsOnPass` for the counted pass it would start on, with the seed of the provided engine's scheduler, and is drawn again when that seed changes (new `Scheduler.onSeedChange`).
  - `VersionList`: `onRestore` was called for a restore the arbiter dropped under a lock. It is called when the restore was applied or waits.
  - `useInfo`, `InfoView`: a control taken away with no press on it (erased by the agent, or by a button outside the described part) stayed described until the pointer next moved. The view reads again when the page under it gains or loses an element, and starts from nothing said when the element its `root` names is mounted again.
  - Stylesheet: `.lm-device__notice` read `--lm-text-muted`, which nothing declares; it reads `--lm-muted`.
  - `validateSchema`: a key that every object answers to (`constructor`, `toString`, `hasOwnProperty`, `__proto__`) was taken for a declared property and went past `additionalProperties: false`, so a tool was run with it. Only a schema's own properties are looked up.

- [`adf4f32`](https://github.com/kieranklaassen/live-mix/commit/adf4f32f73a4a370261b86437c211b6c7ee43bda) Thanks [@claude](https://github.com/claude)! - A meter is read in a sixth of the time, with the same figures.

  Reading the level of a window, and every other loop of the engine over samples,
  walked its array with an iterator, which takes six times as long as an index: 23
  µs for a meter's window of 2,048 samples, and 3.5 now. A page with a dozen meters
  reads seven hundred windows a second, at rest too. The same goes for the peak of
  a render, the parts of a separation, the Ducker's key, the picture's ear and a
  WAV's samples.

- [#96](https://github.com/kieranklaassen/live-mix/pull/96) [`45482d2`](https://github.com/kieranklaassen/live-mix/commit/45482d2ec9d5d5e4004da468c8e3d1d84c68ede5) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Receiving Link Audio: a channel another Link program sends comes out of a node, on the beat.

  - `LinkAudioReceiver` (`./native`): `create(context, client, link, { channel })` with the `id` of an entry of `link.state.channels`; connect `output` (stereo) where a microphone would go. It plays every sample a fixed delay after the moment it was heard at the sender, `delaySec`, which it settles on from how late the first quarter second of blocks arrive (`onDelay`), grows when blocks keep coming too late, and never shrinks; `delayMs` holds a figure of your own. A recording of `output` belongs `delaySec` earlier. A channel at another sample rate, or from a device whose clock runs a little apart, is read between its samples at the speed that keeps it on its moments. `onStats` reports blocks that arrived, were lost and were missed.
  - New worklet bundles `worklets/link-source.js` (the playout) and `worklets/link-receive.js` (the intake worker).
  - Host: the `/link-audio-in?channel=…` path writes a peer's channel to the page as it arrives, each block stamped with when its first frame was heard at the sender and the sender's count of it; `hello` gains `linkAudioReceive`. A host built before this closes that path, and `LinkAudioReceiver.create` says the host is too old.
  - `NativeHostClient.linkAudioInUrl`, `NativeHostInfo.linkAudioReceive`, `encodeLinkAudioInBlock` for a test host; `FakePluginHost` says `linkAudioReceive`.
  - `link.state.channels` holds the channels of the session's other peers; this program's own were never in it, and the documentation no longer says they are.

  Checked against a second peer that is Ableton's library, on one machine: in the host's own tests, and in Chromium with a real `AudioContext` (a 44.1 kHz channel into a 48 kHz context, clicks within 0.04 ms of their beat). Not against another Link program, over a real network or by ear. See `docs/link.md`.

- [`28542cf`](https://github.com/kieranklaassen/live-mix/commit/28542cfd3fd3f8f323dcf5a21f4b5a30fb967c2e) Thanks [@claude](https://github.com/claude)! - Loudness is measured ten times as fast through silence, and the meter costs no more there than over sound: the weighting filters' state is let go once it is too small to count.

- [#157](https://github.com/kieranklaassen/live-mix/pull/157) [`0cce3b3`](https://github.com/kieranklaassen/live-mix/commit/0cce3b3f7aac86aec8bdc18b0238bd004784894b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A host's `data-*` attributes reach every control that does a pick: the action cell at the foot of a `PickList` carries them too (`actionProps`, and a `PickerAction` takes any `data-*`), beside the cell and the rows, and `DataAttributes` is exported. A cell names the list it opens while it is open (`aria-controls`; `PickList` takes an `id`). A `DevicePlate` can be told whether it is open (`open`, with `onOpenChange` asking) and takes marks for its `+n` cell (`moreProps`). Where an app's own preset has the name of one of the device's, a `DevicePresetCell` lists the app's alone. A list whose row under the cursor has gone puts the cursor back where it would open, the action cell reads "Applies …" in the info view, and the cells render on a server without a warning.

- [`6526e3b`](https://github.com/kieranklaassen/live-mix/commit/6526e3beea78ec43ba5e62e48ec281714633b9d6) Thanks [@claude](https://github.com/claude)! - A stretch of sound is measured in under half the time, with the same figures.

  The loudness analyser interpolates only the runs that can pass the highest true
  peak so far, keeps its filters in the loop that runs them, and the transform
  behind the bands takes its stages two at a time. Every figure is the same to the
  last bit. A minute of two channels took 753 ms of one core and takes about 300.
  `TruePeakDetector` has `pushBlock`, which takes a block of samples at once. The
  transform is also the one a separation and the two spectral clean-up devices
  use.

- [`479da35`](https://github.com/kieranklaassen/live-mix/commit/479da3513eb1482b812cba7d8f2260d0c1b50ee8) Thanks [@claude](https://github.com/claude)! - A meter on a source moves its fills and its held mark without being painted again.

  A fill cut with `clip-path` or given a length on every frame had the browser
  paint it again and put every layer of the page together again. Its fill now
  stands painted in a window of its own (`.lm-meter__window`), and the window, the
  fill or the mark is moved by an animation that stands still. In a page with
  twelve meters that took drawing from 8 ms of a frame to 2. Where elements cannot
  be animated, and where a pixel is not a whole number of the device's, a meter
  writes its styles as before. The fill is a grandchild of its bar's window now
  and no longer a child of the bar.

- [#109](https://github.com/kieranklaassen/live-mix/pull/109) [`e492753`](https://github.com/kieranklaassen/live-mix/commit/e492753d30a9e8adf8cb6a1e4d2db0898816de85) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The factory bank has a hundred sounds: sixty-six new ones (numbers 135 to 200) beside the first thirty-four, which render as they did.

  - Held drones on acoustic and modelled instruments, synthesizer drones, synthesizer and acoustic pads, textures (water, weather, night, rooms, a radio), one-shots, phrases, and sounds made from other sounds of the bank. Every one is a recipe rendered from the stock devices; no audio ships.
  - `loopFold: 'linear'` on `renderPatch` and on a `FactorySound`: the loop's end is folded over its start at equal amplitude instead of equal power, for a phrase played round again, where the two are alike. Seven of the new phrases and one pad use it and come round on themselves.
  - A factory loop is held to the clip seam measure (`comesRound`), and a factory sound that ends to `entersOnStep` and `leavesOnStep`, in the bank's tests.
  - A shipped sound keeps its number, id, length and whether it loops (`shipped-sounds.test.ts`): hosts store a sound by its number and paint strokes to its length.
  - The sounds are in `src/dsp/factory/sounds/`, a file per family. `docs/factory.md` says how one is written and what the new sounds showed about the devices.

- [#155](https://github.com/kieranklaassen/live-mix/pull/155) [`bbeaf3a`](https://github.com/kieranklaassen/live-mix/commit/bbeaf3a72ea6c1a041460d7528ec1822e0b0180b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A motion entry (`./motion`): how a layer of a picture arrives, leaves and moves between, as plain functions of time. It is Cutroom's motion engine, moved here whole so other projects can use it; `docs/motion.md` documents it.

  - `resolveLayerMotion` and `motionAt` (and `layerMotionAt` for a single read): nine values for a layer at a time — `x`, `y`, `scale`, `rotation`, `opacity`, `blur`, `reveal`, `offsetX`, `offsetY` — from its rest pose, its keyframes and the preset each side plays. `motionIssues` says what is wrong with a stored motion.
  - Presets: `pop`, four slides, `fade`, `scale`, `blur`, `typeOn` and `none`, each with an in and an out (`PRESETS`, `PRESET_NAMES`, `presetPose`, `presetDuration`). Their numbers are pinned by golden tables.
  - Easing: named curves, a bezier or a spring (`curveOf`, `bezierOf`, `cubicBezier`, `isEasing`, `EASING_NAMES`). Springs in closed form, by bounce or by stiffness, damping and mass, landing on exactly 1 (`springValue`, `springDuration`, `springCurve`, `bounceCurve`, `dampingRatio`).
  - Keyframes on six properties (`valueAt`, `keyframeTrack`, `trackValue`, `withKeyframe`, `withoutKeyframe`, `keyframeAt`, `keyframeTimes`).
  - `MotionProfile` (`motionProfile`, `NEUTRAL_PROFILE`): a theme's duration scale, overshoot and ease over every preset. `shutterTimes` for motion blur. `steadyClock`, which smooths a clock that moves in steps, such as the audio clock a picture follows.
  - The entry imports nothing, names no DOM, Web Audio or WebGL type and keeps no value between calls: `tsconfig.motion.json` compiles it without the DOM, and `pnpm pack:check` fails when its built file imports anything.

- [#146](https://github.com/kieranklaassen/live-mix/pull/146) [`4a90e5e`](https://github.com/kieranklaassen/live-mix/commit/4a90e5e405b73866ffd33488f3d4fc0a5dbeb85b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The effects as code: a name that is no parameter, and a render that was called off.

  - `limitRendered`: a value under a name every object has (`constructor`, `toString`) was taken for the limiter's first parameter, so a saved limiter that carried one had its file limited to that value in place of its ceiling. Only the limiter's own parameters are set.
  - The registry's `ducker`: a value in `params` under a name that is an option of its host took that option's place: `windowSize` set the key's window, `reportHz: 0` took the meters away, `createNode` or `processorUrl` made the device fail to build. Only the ducker's own parameters are taken from `params`.
  - `renderPatch`: the abort signal was looked at only after a slice of rendering, so a render shorter than a slice, or one asked for in one go (`sliceMs: 0`), was rendered to the end for a signal that had aborted before the call or while the modules were compiled. It is looked at before the first block as well.

- [#122](https://github.com/kieranklaassen/live-mix/pull/122) [`b7a68ec`](https://github.com/kieranklaassen/live-mix/commit/b7a68ec17e55a09aaf16093f678966a5914f393d) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Fixes from a sweep of the core for orders of events.

  `Transport` tells its changes in the order they happened. A listener that moves the transport while it is being told of a change (the scheduler pausing a start at the end of a timeline whose loop is off) had its change told first to the listeners after it, so a host that keeps `change.state` was left showing "playing" on a paused transport. A change made inside a listener now waits until every listener has heard the one before it.

  `Transport.setLoop` and `setPass` use one reading of the clock. They read it once for where the playhead is and once more to pin it there, and the position fell back by the time between the two. `setPass` before a start pinned ahead has been reached keeps that start where it was pinned; it began at once, as did a `start(at)` on a bar line still to come. `seek` and `seekElapsed` refuse a place that is not a finite number with a `RangeError`, where `seek(Infinity)` while looping and `seekElapsed(Infinity)` left the position `NaN` until the next stop.

  `Performer` notes the beat and the clock it was counted on from one reading, so a loop change after a seek is no longer taken for a jump and a beat already told is not told again.

  `AudioTrack.setRate` leaves a voice that has played out, and whose `ended` has not come yet, as it is. Moved to a slower rate, its end fell before the change: in the first seconds of an audio clock that is a time below zero, which a browser refuses with a `RangeError` out of `Transport.setRate`. Nothing that is heard changes.

  `SampleStore`: a hold released after a `forget` or a `clear` lets go of nothing. It took one from a later hold on the same id, and with `evictOnRelease` evicted a sample still in use.

  `MidiInput.close()` while `open()` is still waiting for access closes the input. The access that arrives later is not attached; before, the ports came up on an input that had been closed.

  A name every object answers to (`constructor`, `toString`, `__proto__`) is a name like any other. `keyCodeLabel` returns such a key code as it is, where it returned a function. For a device parameter or a `score.setMeta` entry of such a name, `validateScore` with a registry reports the parameter as unknown, `ScoreRenderer.effectiveParams` leaves it out, and undo takes it away again, where it threw.

  `Arbiter`: a timer that fires a moment before the clock says a hold has lapsed is set again, where a waiting write stayed waiting until the next write. A writer's own lock no longer carries it through another writer's hold on the same target. A waiting write that lands while its lane is still overridden (`automationResume: 'manual'`) reaches the graph.

  A `ScoreRenderer` disposed while a render runs (`loadScore` again, `unloadScore`, the engine disposed) stops that render. It went on building: tracks and inserts were left in the engine, the next renderer failed with "already exists", and the render reported an error.

- [#120](https://github.com/kieranklaassen/live-mix/pull/120) [`675bdf8`](https://github.com/kieranklaassen/live-mix/commit/675bdf82deabd358457d632ce056df48ff23bb62) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Pack sounds: a hundred sounds to paint with for each pack, its own presets played.

  - `loadFactoryPackSounds()` fetches every pack's sounds as a chunk of their own, as `loadFactoryPacks()` does the presets. Each is a `FactorySound` with its patch written out and the `pack` it belongs to, so `renderFactorySound` and `transposeFactorySound` take it as they take a sound of the bank.
  - `FactoryPack.sounds` says how many sounds a pack holds before any are fetched: `FACTORY_SOUND_PACK_SIZE` (100), or 0 for a pack whose sounds are not written yet.
  - Pack sounds are numbered from a thousand times their pack's place (1001 to 1100 for the first), clear of the bank's own numbers. A host renders one when it is asked for, not when it starts.

- [#52](https://github.com/kieranklaassen/live-mix/pull/52) [`f6491e4`](https://github.com/kieranklaassen/live-mix/commit/f6491e4ff13d8d082fa1301eb4a5b06ad0cbc15d) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The paint kit and the grid themes (`./react`), plus sound analysis in the core.

  - `Stroke`: one sound as a pill, a thin ring in the brush colour around the sound's own waveform (halo, filled shape, fine bars). It draws repeats (later passes dimmed behind a dashed seam), fades and crossfades, detected hits, an automation line, and the selected, muted and reversed states. The geometry is exported (`strokeLevels`, `levelsOutlinePath`, `fadePaths`, `fadeGainAt`, `repeatSeams`, `hitPositions`, `automationPositions`).
  - `SoundIcon` (texture, pad, drone, one-shot, melodic, beat loop, loop, reverse), `PaintField` (the grid strokes sit on) and `ChannelRowView` (a mixer strip in one 20 px row over `useStrip`).
  - Themes `graphite`, `paper` and `water` (`data-lm-theme`, `themeStyle`): a 40 × 20 px module, square controls, a Futura-style sans in regular weight; `.lm-dense` applies the density rules. New tokens on every theme: `grid-line`, `grid-line-strong`, `rule`, `automation`, `brush-1…6`, `brush-ink-1…6`, `row`, `col`. Hosts that set every token themselves need to add these.
  - `analyzeSound` classifies a decoded sample (`SoundKind`), finds its onsets and estimates its tempo (`detectOnsets`, `estimateTempo`); `samples: { analysis: true }` on the engine keeps the result on each `LoadedSample`.

- [#143](https://github.com/kieranklaassen/live-mix/pull/143) [`c45982f`](https://github.com/kieranklaassen/live-mix/commit/c45982f6e4c2c7edabb0ac6c623eae8c0c65af11) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A parameter a device does not have: a value saved for one no longer stops a render, and a name every object answers to is no longer taken for one.

  - `ScoreRenderer`: a piece can hold a value for a parameter a hosted plug-in had when it was saved and has no more. Loaded over a piece with the same plug-in under the same id and another value there, the renderer wrote the changed value to the plug-in, which throws for a name it does not have: the render failed and nothing after it reached the graph. A changed value is written only under a name the device lists. The stand-in for a plug-in that is not there (`MissingNativeDevice`) lists none and is still told every value.
  - `validatePatch`, `presetParams`, `patchDeviceParams`, `applyPreset`: a parameter named `constructor`, `toString` or `__proto__` was found in the device's table, because every object has those. `validatePatch` called the patch valid and the score refused it at render; `presetParams` and `patchDeviceParams` put the name into the parameter map with `NaN` for a value; `applyPreset` set it on the device and listed it as applied. It is reported, dropped and listed as skipped, like any other parameter the device does not have.

- [#191](https://github.com/kieranklaassen/live-mix/pull/191) [`0ab0213`](https://github.com/kieranklaassen/live-mix/commit/0ab02137e3c85897fd360e10f2d7f8a9d07a755f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `./visuals`: pedals laid on the picture.

  - A `VisualSet` gains `pedals`: the piece's devices that lie on the picture as
    their own plates, as gear lies on a table that is filmed from above. A
    `VisualPedal` is a device's id, where its middle lies (`x`, `y`, 0 to 1), how
    tall it is as a share of the picture (`size`) and how far it is turned
    (`turn`, degrees). `layPedal`, `movePedal`, `liftPedal`, `liftPedals`,
    `pedalOf`, `freePedalSpot`, `withoutLostPedals` and `carryPedals` are the
    edits; each hands back the next set. `pedals` is written only where one
    lies, and a build from before keeps it as it was written. Drawing the plates
    is the host's (`DevicePlate` over the canvas).
  - `VisualSet.pedals` is a field every set has: a set a host builds by hand
    needs `pedals: []`.
  - `./react`: a plate drawn into another window's document (a host that opened
    a window for a second screen and renders into it) asks that window for its
    screen's pixel ratio, its computed colours and its observers, where it asked
    the page's own before.

  See `docs/visuals.md`.

- [#114](https://github.com/kieranklaassen/live-mix/pull/114) [`01080a0`](https://github.com/kieranklaassen/live-mix/commit/01080a01b634789f0d300a59489509e02254258b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Performing a piece: scenes, dials and cues that ride on top of the mix and never write to it.

  - `ChannelStrip.setRide(value, { layer, at, timeConstant })`: a gain after the fader and before the gate, at 1 until moved, made on first use. Layers are named and stack (`ride(layer)`, `rideLayers`, `rideNode(layer)`); sends and shadow pairs follow it; `onChange` reports `ride`. A strip nobody rides keeps the graph it had.
  - A perform set (`PerformSet`, plain JSON a host keeps under `score.meta.perform`): scenes (which tracks are in and how far, dial values, a morph in bars, a follow rule), dials (one value moving several targets through ranges and curves, `ladderTargets` for one that brings tracks in one after another), cues (a sample played once). `normalisePerformSet` reads anything without throwing; `withScene`, `withoutDial` and the rest edit a set and keep it consistent.
  - `Performer`: plays a set on an engine. `go(scene)` lands on the next bar and morphs, `ride(track, value)` moves one sound, `dial(id, value)` moves at once, `cue(id)` plays on the next beat, `capture` keeps the moment as a scene, `reset` gives the piece back as composed. Follow rules are drawn from the seed, so a set can play itself the same way twice. Events `scene`, `queue`, `ride`, `dial`, `cue`, `bar` and `beat` carry audio-clock times, for a game or a page that follows the music.

  Covered against the mock graph; not yet heard in a browser. See `docs/perform.md`.

- [#61](https://github.com/kieranklaassen/live-mix/pull/61) [`a9d436e`](https://github.com/kieranklaassen/live-mix/commit/a9d436eac4e199610e6abdc76ccd7a3050e1d73c) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A clip can say where it sits, apart from the other clips on its track: `Clip.pan` (left to right, ahead of the track's pan), `Clip.lowpassHz` (a low-pass on that clip alone) and `Clip.spaceDb` (how much of it goes into the track's space, in dB against the clip's own level). A clip with any of the three is placed: an audio track plays it through a trim, a low-pass and a panner of its own, so two clips of one source on one track can sound in different places at once, and a placed clip's `gainDb` reaches down to −60 dB. A mono clip placed in the centre is as loud as the same clip unplaced.

  The space is a long dark room with no early slap (`generateSpaceImpulse`, `SpaceOptions`: noise that swells in, falls 60 dB over five seconds and dulls as it goes, its level set in the low mids, 150 Hz to 1.5 kHz, so a steady musical sound sent at 0 dB comes back as loud as it went in and hiss comes back quieter). Each audio track convolves for itself ahead of its strip, so its inserts, fader and mute act on the space as on the dry clips; every track of an engine reads the same impulse (`createEngine({ space })`, `engine.spaceImpulse()`), so the tracks sound as if they shared one room. The room is made when a clip first sends into it.

  A sounding placed clip follows its edits: when a track's clip list changes, each scheduled voice's trim, pan, low-pass and send approach the clip's new values over a few milliseconds without the clip starting again (`AudioTrack.place` does the same for a voice an adapter started). A clip that names no placement is wired exactly as before.

  In the score: the three fields are validated (`pan` within ±1, `lowpassHz` of 20 or more), normalised (kept as given, a `pan` of 0 included, since it still says the clip is placed), compared by the renderer and in the agent's clip schemas. `clip.update` takes `null` to take a placement field off a clip, which is what the inverse of adding one says. A session slot's clip carries the three fields too (`slotClipOf`, the score schema, the agent's slot schema), and launching the slot puts them on the clip it places. `clipPan`, `clipLowpassHz`, `spaceSendGain` and `isPlacedClip` are the same numbers as plain functions, for a drawing. A real-audio browser spec (`placed-clips.spec.ts`) measures all of it on an `OfflineAudioContext`.

- [#124](https://github.com/kieranklaassen/live-mix/pull/124) [`9d69b3a`](https://github.com/kieranklaassen/live-mix/commit/9d69b3a90460e4610c6a89499650024e27e7746c) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Plate displays, the second batch, and the plate itself.

  - Pitch: the Pitch Shifter and the Spectral Drifter draw a ruler in semitones with their voices or grains on it, the Octaves five bars to drag, the Half Speed the cycle it holds and where it is read, the Frequency Shifter a scale in hertz with the partials of a tone moved by the shift, and the Lattice its scale with the note played and where each voice is sent. The Octaves, Half Speed, Frequency Shifter and Lattice report readings for the display; their sound is unchanged.
  - Texture: the Sustainer and the Pad Follower draw the last eight seconds of what is played and what they hold of it, the Cloud its grains over the sound it keeps, the Glitch its slices and what each does, the Blur the spectrum that hangs on with its tone, and the Cascade the score of its replays. All six report readings for the display; their sound is unchanged.
  - Delay: the Delay, the Analog Delay, the Tape Echo and the Echo Memory draw the repeats of one loud click on a scale of seconds, over the sound that went in running on into its repeats. A point sets Time and Feedback. The Analog Delay, the Tape Echo and the Echo Memory report readings for the display; their sound is unchanged.
  - Loops: the Tape Loop draws its tape between two decks, the Reverse Delay the chunks it plays backwards, the Grain Delay its grains over what it holds, and the Micro Looper what it remembers and the loop within it. Length or Time can be dragged. All four report a clock of their own and where their heads are; their sound is unchanged, and a level is worked out only when a display asks.
  - Wear: the Tape, the Vinyl, the Patina, the Radio, the Low Bitrate, the Vintage Digital and the Noise Floor draw what the medium does to the sound over its spectrum, with what it adds in the accent: a tape's roll-off, hiss and wobble, a record's wear, ticks and warp, a radio's band and static, a codec's lost bands and packets, a converter's steps and aliases, a bed of noise following the playing. The roll-off, wear, tuning, loss, rate and level can be dragged. Six of them report readings for the display; their sound is unchanged.
  - A plate with a strip is 280 wide, as wide as one with a window, so a chain of them is even: its face of four knobs shares that room and the strip under it is 224 wide. A preset's name has room at the foot beside the plate's own; five plates print a short name (`Ambient Comp`, `Ducker`, `Convolver`, `Drifter`, `Freq Shifter`).
  - On a plate with a display, and on one with neither display nor picture, the tools an app gives it (`actions`, with remove) stand two abreast in the column at the right, under the cell that opens the rest, so a row of tools never lies over the last knob. A plate with only a picture keeps the row.
  - The names under a plate's knobs are one size. A word too long for its column is set closer and then narrower, never smaller.
  - A display stands still after eight seconds of silence in and out (`live.settle` for one that shows more of the past than that) and runs again at the first sound, a moved knob or a pointer. `settledDisplays()` says how many are standing.
  - The plate bench gives each plate as many tools as an app does, and `window.plates.registry`.

- [#121](https://github.com/kieranklaassen/live-mix/pull/121) [`117d1fd`](https://github.com/kieranklaassen/live-mix/commit/117d1fd6a9c4d5e1d57c995efb89a77d39376b90) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Plate displays, family by family.

  - Stereo: the Stereo Widener, the Utility and the Stereo Detune show the stereo field: the fan the width makes, the lean of the pan, the two detuned copies where the device has them, over a cloud of the sound itself with its correlation and the two levels. Width and pan can be dragged. Stereo Detune reports where its two copies are for its display; its sound is unchanged.
  - EQ and filters: the Filter, the three-band EQ, the Ambient EQ and the Auto Filter draw their response from 20 Hz to 20 kHz over the spectrum of what comes out, with a point to drag for each band or cutoff. The Ambient EQ shows the cut its resonance control is making now, band by band, and the Auto Filter where its cutoff is at this moment. Both report those readings for the display; their sound is unchanged.
  - Drive: the Saturator, the Analog Drive and the Re-amp draw the curve the sound is bent by, in against out, with the part in use lit and the level on the input axis, over a strip of the tone that follows. Drive, bias and the cuts can be dragged. Analog Drive and Re-amp report their level and sag for the display; their sound is unchanged.
  - Modulation: the Chorus draws its voices swinging about the delay, the Flanger its comb and the Phaser its notches sliding over the span they travel, and the Rotary its two rotors turning with the level each microphone hears. The Flanger's and the Phaser's point can be dragged for delay or centre and feedback. All four report where their LFO or rotors are for the display; their sound is unchanged.
  - Dynamics: the Compressor, the FET Limiter, the Ambient Limiter, the Sidechain Ducker and the Swell join the Ambient Compressor: the curve or shape at the left, and at the right the level over the last seconds with what is being taken off hanging from the top in the accent and written as a figure. Threshold, drive, ceiling, depth and sensitivity can be dragged. The Compressor, the Ducker, the Ambient Limiter and the Swell report their gain for the display (`COMPRESSOR_METERS`, `DUCKER_METERS`, and `meters` in the two `device.json`); their sound is unchanged.
  - A plate may label any knob it has (`labels` on a face), not only the ones on its face. `trackPhase` settles on the reading it is given, and stands on a reading that stops coming (a device asleep) instead of running on by the clock. `crisp` keeps within half a pixel of its value.

- [#134](https://github.com/kieranklaassen/live-mix/pull/134) [`06dce9b`](https://github.com/kieranklaassen/live-mix/commit/06dce9b7155b16f6a2d961f9755d70ea0593620e) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Plate displays, a fresh look by reviewers who did not build them.

  - **The wheel over a display's point** goes by the size of the turn (a notch of 100 px is one step, as before; a trackpad's small events add up to the same), is one undo step for the whole gesture, and leaves a swipe that goes more across than up or down to the chain. A knob or an upright fader does the same: a wheel swipe more across than up or down turns nothing and scrolls on (with Shift held a sideways delta is still a fine turn).
  - **`ParamSpec.step`** (new, optional): `1` for a count or whole semitones. A parameter is a list of choices only when it has `choices`, or `step: 1` and no unit; the guess from a whole-number range is gone, so the eleven knobs that run -1 to 1 (and the vowel) set and show what is between. `device.json` takes `"step": 1`; `Filter.type` and the Spectral Drifter's five lists carry their `choices`.
  - **A finger**: a swipe that starts on a display beside its points scrolls the chain (`touch-action: none` is off the canvas; a press on a point is kept by a `touchstart` listener), a point at the display's edge is taken where it stands, two quick nudges are not a double press (a press that wobbles a pixel, or a tap that wobbles a few, still counts as half of one), and a finger's first 4 px on a knob are held back, and all of the way while it goes more across than along, so a swipe the browser takes turns nothing and leaves no undo step. A pointer the browser cancels puts a control back where it was taken.
  - **Two points one on the other**: the one moved last is the one taken.
  - **Compressor, Ambient Compressor, Ambient Limiter, Swell, Sidechain Ducker**: the line is the level coming out, the figure what the reduction comes to in what is heard (Mix and the make-up counted), a bypassed plate forgets its past, the Ambient Compressor's Ratio point sets the ratio whose mixed curve ends under the hand (under a Mix below 1 it ran on to an end of the knob a move at a time), the Ducker says "no key" when nothing keys it, the Swell stays shut in silence.
  - **Parametric EQ** draws its curve through each band's own frequency; **Lattice, Spectral Drifter, Octaves, Pitch Shifter** show what the device does (a root keeps its row, the drifter keeps its age, voices rise with Attack, the shift's sign follows Mode).
  - A knob's value in hand is set whole on its patch instead of being cut at the knob's width.
  - **A display that stands still** listens every 100 ms over the last 150 ms (it was the newest 43 ms every 200 ms), so a short sound between two listenings sets it running. `DisplayTaps.listen(floor, seconds)` is the call; the analyser keeps the longer stretch while the display stands and a reading puts the window back.
  - **Reverbs**: a time is written one way everywhere ("2.0 s", "900 ms", to the tenth under ten seconds), the six tail displays light only what Mix lets out and run on for their span after silence (`live.settle`), a figure at the foot of a room's tail stands on a patch, the Vowel's letter stands clear of its handle, a tail's end on the right edge is drawn out by a hand that goes on past it, and the Ether's Decay has no unit (it is an amount on top of Size; the display writes the time). The Sympathetic's strings are lit as loud as Mix lets them out, and at Mix 0 not at all. The Convolver's accent is a gold that can be told from its ink.
  - **Tremolo**: Vibrato with Shape Random draws the pitch, Vibrato under 1 Hz bends as little as the device does, Harmonic sets the right side apart by Stereo Phase, and the point stays in reach under half the Mix. **Rotary** gives each rotor the level Balance gives it. **Stereo Detune** says the Detune that is set while the device sleeps. **Delay, Analog Delay, Tape Echo, Echo Memory** draw their repeats as loud as Mix lets them out, and a Time point in hand goes on past the right edge to the knob's end.
  - **Wear and texture**: the Radio's static is off once nothing sounds, the Vinyl draws what the record adds as loud as Mix leaves it, and Cascade, Glitch, Grain Cloud, Pad Follower, Spectral Blur, Sustainer and Low Bitrate draw the device at work only while Mix lets it be heard. They go on following the device meanwhile, so nothing that did not just happen is drawn when Mix comes back. A point whose setting lies past the picture's edge is taken where it is drawn and moves from where the setting lies, without a jump, to both ends of its range (Patina, Vintage Digital's Bits, Tape's Tone, the noise floors). The Grain Cloud's Pitch point sets whole semitones (and leaves a Pitch between two as it was while the hand only goes across), the Cascade's words say the repeats that are played, Vintage Digital's grain follows Drive's make-up, and the Grain Cloud and the two hold displays end at rest after the sound stops.
  - **`DisplayHandle.drag(x, y, hold?)`**: the plate hands every move of one drag the same `DisplayHold`, empty at the press, so a display that has to keep something for the length of a drag keeps it there and two hands on two points each keep their own. The wear displays keep how far past the picture's edge the setting lay in it.

  No device's `process` changes.

- [#127](https://github.com/kieranklaassen/live-mix/pull/127) [`40b34ed`](https://github.com/kieranklaassen/live-mix/commit/40b34ed8d2906aeb7eb6981864b4e6a7ddc4bd2c) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Plate displays, after the third batch.

  - Octaves and the Pitch Shifter move with the sound. Octaves draws what the loudest note gets of each voice pale and, inside it, a meter of that voice that rises and falls with the level going in; the Pitch Shifter has a light at 0 and under each voice, as tall as the voice by full scale. Both are still in silence, as every display is.
  - The chain's drop marker is edged in the ground's colour, so it reads on a plate whose colour is near the accent's (a cream plate under a teal marker).
  - Points to drag on five more displays: Depth on the Tremolo and the Chorus (a ring on the line the swing reaches at its furthest), Spread on the Rotary (the ringed microphone, taken round the horn), Bloom on the Spectral Drifter (the far end of the line the grains drift along), and Delay with Width on the Stereo Detune (the mark across the left copy). Each stops at the exact ends, gives the default on a double press and stands still while the display runs.
  - The Tremolo draws Pan the way the device pans: the line rises towards the "L" when the sound goes left. It was drawn upside down.

- [#125](https://github.com/kieranklaassen/live-mix/pull/125) [`fcbcb65`](https://github.com/kieranklaassen/live-mix/commit/fcbcb6547cc471f525615acf538babbe81ae8419) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Plate displays, the third batch: every stock effect now has one.

  - Reverbs: the Plate, Tides, Hall, Ether and Spring reverbs draw the first moments of one click above and the tail below, on a scale of seconds, with the time the tail takes to fall 60 dB written on it and worked out from the device's own loop (the diffusers in the loop are counted). Points set where the tail starts, how long it is and how soon its highs go. The Shaped Reverb draws its shape, its tail and the repeats, the Convolver the fall of its room. While a sound lasts a level at the left says what comes out against what goes in; when it stops, a dot rides down the tail.
  - Long tails: the Bloom draws how far its tail has drifted and in which interval, the Expanse how the sound arrives and how long it hangs, the Shimmer the ladder of its octaves, the Swarm its cloud of echoes and the size it has now, the Sympathetic its strings and which of them ring, and the Vowel Reverb the vowel it speaks over the spectrum. Each tail's time is the device's, by band, and what was played is lit where it has got to on the fall. Decay, Stretch, Root and Vowel can be dragged. The Bloom, Swarm, Sympathetic and Vowel Reverb report readings for the display; their sound is unchanged.
  - The ground of a display hushes the plate's finish under it, so a thin line is not read against specks or a brushing.
  - Words on a display are drawn in full ink; one that stands back (a scale's numbers, a part not in use) is never fainter than 0.62 of it. No display sets type under 8 px, and a test holds every one to that.
  - Reading the level and the wave a display follows costs a quarter of what it did (an indexed loop over the samples).

- [#130](https://github.com/kieranklaassen/live-mix/pull/130) [`c2accf1`](https://github.com/kieranklaassen/live-mix/commit/c2accf1a46f44cf4917cbc4bc59564b9555bcbeb) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Plate displays: words that can be read.

  - A word on a display is never drawn fainter than 0.8 of the plate's ink (it was 0.62, which measured about 2.5 to 1 against the ground on the Octaves and Lattice plates). A word that stands for the part in use is drawn in full ink: the "0" of Octaves, the root note of the Lattice, the kind the Glitch plays now, the rows a Cascade uses.
  - The Cascade names its half-speed rows ".5" and "1.5": the fraction in one glyph sets its figures at half the type's size.
  - Echo Memory's reach ("20 s") and the Vowel Reverb's "1k" stand on a patch of the plate, as the Compressor's figures do: both were set straight onto a fill in the same ink. The helper is `label` in the display kit.
  - `TEXT_LEAST` is exported, and the test every display passes holds each word to it and refuses a one-glyph fraction.

- [#117](https://github.com/kieranklaassen/live-mix/pull/117) [`35fe157`](https://github.com/kieranklaassen/live-mix/commit/35fe157a7912f606dc4dfc46847a7466b47a7bf0) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Plates get displays, and every stock effect a plate.

  - `PlateDisplay` (`display` on a `DeviceSkin`): a canvas on a plate that shows what the device is doing while it does it, drawn on frames from the parameters, the device's own readings and the sound going in and coming out. Two places: a `strip` under a row of four knobs, a `window` beside two rows. It runs only while it is in view and its device is on, on one frame loop shared by every display.
  - Handles: points on a display that can be dragged (`handles`), with the wheel and a double press. A drag writes the same parameters as the knobs, as one undo step: `useDevice()` gains `touchMany`, `setMany` and `releaseMany`.
  - `displayKit`: what displays share (ground, ink strengths, dB and frequency scales, traces, `spectrum`, `History`, filter responses, LFO shapes, `trackPhase`). `PLATE_FACES`: the stock displays by device id. The Ambient Compressor, the Parametric EQ and the Tremolo are the first three.
  - `DEVICE_SKINS` has a skin for every stock effect: 22 more (the EQs and filters, compressors and limiters, the plain delay and reverbs, the utilities, flanger, phaser, tremolo and the rest).
  - `DeviceChainView` tells each plate what feeds its device (`source` on `DevicePlate`), so a display can show the level going in.
  - A meter may be for a display only: `"display": true` in `device.json`, `DeviceMeterSpec.display`. `printedMeters(device)` is what a panel or a foot prints. Tremolo reports its LFO this way; its sound is unchanged (`scripts/same-sound.mjs`).
  - `playground/plates.html`, the plate bench, and `scripts/plates/shoot.mjs`, its camera.

- [#106](https://github.com/kieranklaassen/live-mix/pull/106) [`31d1999`](https://github.com/kieranklaassen/live-mix/commit/31d1999e2a2bad67df4e29dde72ec3ab56962d6d) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A plate pressed with a finger or a pen is in hand (`lm-plate--held`) until a
  press lands anywhere else, and shows its tools as a plate under a pointer
  does. Beside a host's preset picker the tools come up over the end of the
  plate's name on a touch screen too, so the picker keeps the room the name
  leaves it instead of one cell.

  Under those tools the plate's name now shows whole words or nothing: it was
  cut wherever the tools began ("VINTAGE DIG"). A tool is a cell of
  `--lm-plate-tool` (16 px), which a host sets to make them larger under a finger.

- [#118](https://github.com/kieranklaassen/live-mix/pull/118) [`99c24a0`](https://github.com/kieranklaassen/live-mix/commit/99c24a010598f0b0d19ecc84cba8c0c8b944ff4f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A plate's parts say which device and parameter they are. `DevicePlate` writes `data-lm-device` on its element, `data-lm-param` on each knob and `data-lm-power` on its power cell, as `DevicePanel` does, so a host that finds what can be mapped to a key or a MIDI control by those attributes finds the knobs of an effect drawn as a plate.

  A beat is told on its line though the clock moves on. `Performer` read the audio clock twice when it worked out when a beat or a scene's line falls, once for the playhead and once more for the count of beats; on a busy page the thread is put aside between the two, and the time came out early by as long as that took (3 to 6 ms measured in a browser). Both sums use one reading.

- [#110](https://github.com/kieranklaassen/live-mix/pull/110) [`d3aaa3c`](https://github.com/kieranklaassen/live-mix/commit/d3aaa3cd4fe32e2d0c5497af24549a76089e7d3e) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Beside a host's preset picker a plate's tools stand in a row of their own just
  above the foot (`lm-plate__tools--above`) instead of over the end of the name.
  The name stays whole while the plate is pointed at or in hand; with the tools
  over it, most names went blank. `lm-plate__lead` is gone.

- [#97](https://github.com/kieranklaassen/live-mix/pull/97) [`5dfe08c`](https://github.com/kieranklaassen/live-mix/commit/5dfe08ce0e63329ef09e80797d3fdbbd2484d81b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - An empty `scan-in-progress.txt` left by an earlier host no longer makes the scan unfinished.

  - A host from before scans ran in a process of their own noted the plug-in it was in and took it out of the note again after it, so a scan that reached its end left an empty file. The host read any such file as a scan that had been cut short, `scanUnfinished` came back true, and an app that carries on an unfinished scan at launch scanned everything again. Only a note that names a plug-in means that now; an empty one is removed and nothing else.

- [#90](https://github.com/kieranklaassen/live-mix/pull/90) [`6e2c962`](https://github.com/kieranklaassen/live-mix/commit/6e2c9628d799f3b6b25f0a63496b05502cac09c5) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The plug-in host scans in a process of its own.

  A plug-in that crashed while it was scanned took the host down with it, and everything loaded in the host and Link too; the next start scanned from nothing and met the next one. The host now starts its own binary a second time for the scan (`--scan-worker`), reads what it finds as it goes, and starts another after a plug-in that ended it.

  - A plug-in that crashes, that keeps the scan waiting without using the processor (`idle` seconds, default 10) or that takes longer than `timeout` seconds (default 120) is left out, and the scan goes on in the same run. A crash after other plug-ins in the same process gets one more go alone before it is held against the plug-in.
  - One scan process takes 40 plug-ins (`perProcess`) and the next carries on where it stopped: what plug-ins leave behind in a process adds up, and a long list ended the process whichever plug-in came next.
  - `scan` answers with `crashed` (what is left out, from this scan and earlier ones; `rescan: true` tries them again) and `names` (what to call each entry of `failed` and `crashed`; an Audio Unit is listed by a code). `scanProgress` carries `name`.
  - The list is saved while a scan runs. A host that is quit half way says so at the next start (`NativeHostInfo.scanUnfinished`), has what it found until then, and another scan carries on from there.
  - Version 3 Audio Units are listed and asked from a thread other than the main one, as they have to be; the scan inside the host skipped them. The system makes them outside the scan process, so only `timeout` holds for them.
  - `pluginHostTroublePluginDir` (`./native/shell`) and `FakePluginHost`'s `scanUnfinished` and `crashed` options, for tests.

- [#94](https://github.com/kieranklaassen/live-mix/pull/94) [`5754852`](https://github.com/kieranklaassen/live-mix/commit/5754852a53c0e07717192eebe82436bb5ad8fd76) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A plug-in scan keeps its plug-ins' windows off the screen, can be stopped, and a plug-in's own window comes to the front.

  - On a Mac the scanner takes every window a plug-in opens while it is looked at off the screen again, and is never the app in front: a plug-in that asks for its licence in a dialog no longer puts that dialog over what the person is doing. It waits unanswered and is left out like any plug-in that never answers. `LIVE_MIX_SCAN_WINDOWS=1` in the host's environment lets the windows show, for the plug-in that can only be authorised from that dialog.
  - `client.stopScan()` (the `stopScan` request) ends the scan that is running. The scan answers at once with what it found so far and `stopped: true`; the plug-in it was in is not held against it, and the host's `scanUnfinished` stays set, so the next scan carries on from there.
  - A hosted plug-in's window is ordered in front of other apps' windows when it is opened and when it is asked for again, not only in front of the host's own.
  - `FakePluginHost` takes `holdScans` (a scan stays running until `finishScan()` or a `stopScan`).

- [#92](https://github.com/kieranklaassen/live-mix/pull/92) [`cbd3f76`](https://github.com/kieranklaassen/live-mix/commit/cbd3f767efd851b2d42ef644741f50ec7aaaf5b7) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The plug-in host remembers the files it could load no plug-in from, and a scan can give one plug-in another go.

  - A file a scan loaded no plug-in from is kept with the host's list, like a plug-in that crashed: later scans and later runs do not open it again. A plug-in that asks for its licence in a dialog every time it is looked at is met once.
  - `scan({ retry: [entries] })` takes the named entries of `failed` or `crashed` off those lists first, so the scan looks at them again, and otherwise only at what is new. `rescan: true` still starts over.
  - `client.known()` answers with the list and with `failed`, `crashed` and `names` as the host keeps them, without a scan; the `plugins` request carries them. `failed` and `crashed` no longer overlap: a plug-in that ended a scan is in `crashed` only.
  - `FakePluginHost` says what it has left out from the start (`crashed`, and a new `failed` option), takes a retried entry off, and exports `FAKE_BROKEN_FILE`.

- [#97](https://github.com/kieranklaassen/live-mix/pull/97) [`5dfe08c`](https://github.com/kieranklaassen/live-mix/commit/5dfe08ce0e63329ef09e80797d3fdbbd2484d81b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A plug-in scan says why a file gave it no plug-in.

  - `scan()` and `known()` answer with `reasons`: for an entry of `failed`, what is wrong with the file in plain words. The bundle holds no program for this system; the program is built for another processor ("It is built for Intel only, and this app runs as Apple silicon. It needs a version of the plug-in for Apple silicon."); or what the system said when it was asked to load it. The scan process looks while the plug-in still counts as the one being scanned, so a file that crashes or hangs when it is loaded is left out like any other.
  - The reasons are kept with the host's list between runs, and asked again when a file is given another go.
  - `FakePluginHost` gives `FAKE_BROKEN_REASON` for every file it could not load.

- [#95](https://github.com/kieranklaassen/live-mix/pull/95) [`3cfeca4`](https://github.com/kieranklaassen/live-mix/commit/3cfeca484ac293a3a2d9b8cc053f3c8b217812f2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Preset packs: a hundred presets each, across every instrument, that share one idea of sound.

  - `FACTORY_PACKS` (`FactoryPack`: `id`, `name`, `description`, `count`), `FACTORY_PACK_SIZE` and `factoryPack(id)` come with the bank: a few lines of names a host can list before anything is fetched.
  - `loadFactoryPacks()` gives every pack's presets, each an ordinary `FactoryPreset` with the new optional `pack` field. They are a module of their own behind a dynamic `import()`, so a bundler keeps them out of the script a page starts with; the fetch happens once and is tried again after a failure.
  - Every pack has at least two presets for each of the thirty-four instruments and gives the rest to the instruments its idea turns on. Ids start with the pack's id, so they never meet the bank's.
  - Packs are held to tighter levels than the bank (peak at or below −8 dBFS, loudest 400 ms between −30 and −22 dBFS), so a list of thousands plays at one loudness, and no two presets across the bank and the packs share a name or the same settings. `FACTORY_REPORT=packs FACTORY_PACK=<id>` measures one pack.

  A pack takes after a way of making music and never says whose: no artist, record, label or maker is named. Nothing here has been listened to; every preset was written by hand and held to what can be measured. See the Packs section of `docs/factory.md`.

- [`e8435c9`](https://github.com/kieranklaassen/live-mix/commit/e8435c9196e5119b26bbd9a08c0fcf6014c6dc06) Thanks [@claude](https://github.com/claude)! - No preset of a visual style calls `smoothstep`, `pow` or a root outside what it is defined for, where a graphics card may draw what it likes. The pictures are as before.

- [#23](https://github.com/kieranklaassen/live-mix/pull/23) [`b76da6c`](https://github.com/kieranklaassen/live-mix/commit/b76da6c59b10e536b8212dd42186567c627a6652) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - One `ensureProcessor` (add a worklet module once per context) in core, used by the WASM device host, the worklet ducker and the LUFS meter; exported from `.` and `./dsp`.

- [#67](https://github.com/kieranklaassen/live-mix/pull/67) [`6a7dba7`](https://github.com/kieranklaassen/live-mix/commit/6a7dba78c24c2a8d4e7e131b7fc4dbee2bab847a) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Push: a third MIDI port under the device's name is no longer taken for the Push, and the stand-in can be plugged back in.

  - `parsePushPortName` (and so `findPushPorts`) returns null for a port that is neither the Live nor the User port: a Push 3 has MIDI sockets of its own, and the port for what is plugged into them carries that instrument's notes, not the pads.
  - `VirtualPush.plug()` puts the cable back after `unplug()`: the same ports report `connected` again and the device is as it powers up, so an app's reconnect can be tested. `usb().getDevices()` lists nothing while it is unplugged.

- [`e395726`](https://github.com/kieranklaassen/live-mix/commit/e395726810a3e4f4cf5cbd780f1410e57044e7d1) Thanks [@claude](https://github.com/claude)! - Fifty-odd devices take less time for the same sound, to the last bit. Forty are built with the vector instructions: the bloom reverb, the spectral drifter, the tine piano, the modal bells, the delay network reverb and the binaural device take about half the time they took or less, the prepared piano and the drone about a third less, and the spectral devices a sixth to a third less, since the kit's Fourier transform works four bins at a time there. The oversampler that the tape, the saturator and others share reads its past in a row. `"vector": true` in a `device.json` builds a device this way (`docs/recipes/adding-a-spec-device.md`), which needs a browser with WASM SIMD (Safari 16.4 or later).

- [`8e78ac2`](https://github.com/kieranklaassen/live-mix/commit/8e78ac2b3481b725d903450645bb6eb4768409c2) Thanks [@claude](https://github.com/claude)! - Devices no longer slow down as they die away. The felt piano took ten times its playing cost for two seconds after the last note was let go (750 to 30 µs a block), the bowed string four times (590 to 105 µs), and the flute, Rewind, the widener and Thesis some more while they played or rang out: a level that only dies away is let go before it is too small for the machine to be quick with. They sound the same.

- [#50](https://github.com/kieranklaassen/live-mix/pull/50) [`3235aea`](https://github.com/kieranklaassen/live-mix/commit/3235aead993eebb715ab6809425f73e31a6cffc9) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - README rewritten for a general audience: a one-paragraph pitch, a grouped feature list, a quick start (install, Vite, a hello mix), five generic examples (an adaptive loop with a microphone duck, a Faust device modulated by an LFO, a score loaded, edited, undone and bounced, an AI narrator steering the mix through `AgentController` with rails and a snapshot, a React `LiveMixProvider` + `MixerView`), the architecture diagram, the entry map, browser and iOS notes, re-measured bundle figures, a docs map, status and a single "Used by" line. The unit status table moved to `docs/status.md`, which also states what is stable and what is experimental. Every README code sample is a file under `examples/readme/`, type-checked against `src/` by `pnpm typecheck` (`examples/tsconfig.json`) and compared verbatim with the README by `src/__tests__/readme-examples.test.ts`, so the samples cannot drift from the API. `docs/getting-started.md` and the adaptive-session and live-instrument recipes were retitled and lightly edited to match the README's generic framing; the consumer guides are unchanged.

- [#102](https://github.com/kieranklaassen/live-mix/pull/102) [`5046e0b`](https://github.com/kieranklaassen/live-mix/commit/5046e0b78e0eb26e1b3a810b6cb19d8135edeec5) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A disposed WASM device gives its memory back at once, and an engine's inserts are disposed with it:

  - The WASM device processor lets go of its `WebAssembly.Instance` and every view into its memory when it is told to dispose, instead of only ending the node the next time it is rendered. A context that has stopped rendering (an `OfflineAudioContext` once its render is done) never renders its processors again, so they kept their memory for as long as the page lived; Chromium has room for about 120 WASM memories at a time, and offline renders past that came out silent (the twentieth bounce of a piece with six devices).
  - `ScoreRenderer`: when its engine is disposed it now disposes the inserts it made on tracks, groups, returns and the master. A strip leaves its inserts to whoever made them, so before this nobody disposed them. `engine.dispose()` after `renderOffline`, `renderScore` or `renderStems` is what frees a render's devices.

- [#136](https://github.com/kieranklaassen/live-mix/pull/136) [`6eb5042`](https://github.com/kieranklaassen/live-mix/commit/6eb5042b382b834dace564ee6d53a2839fc945ae) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Two faults at the edges of a render and of a generated sound. No factory sound renders differently: all 2,600 are the same samples as before.

  - `renderPatch`: a render with a NaN in it was handed back, scaled as if it were sound, where one with an infinity is refused ("rendered a non-finite sample"). `peakOf` skipped a NaN, which is larger than nothing, so the guard never saw it. `peakOf` now gives NaN for audio with a NaN in it, and the render throws as it does for an infinity. No stock device puts one out.
  - `generateSound`: a mode that is no mode is taken as major, and so is now one named like something every object has (`constructor`, `toString`), which came out as a sound called "Drift pad undefined" in the mode "constructor".

- [#145](https://github.com/kieranklaassen/live-mix/pull/145) [`9d0ea27`](https://github.com/kieranklaassen/live-mix/commit/9d0ea27e7805648c1618de75bb264779f6e47889) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Renders that fail, recorders stopped twice or disposed, and what the engine left running behind it.

  - `renderOffline`, `renderStems`: a render that failed (in the build, the alignment, the scheduling or the rendering) left the engine it had made, with every device on it, where nobody could reach it; `renderStems` also left the stems already rendered. Both dispose what they made and throw the render's own failure.
  - `WorkletRecorder`, `MediaStreamRecorder`: a `stop()` made while another waited took its answer and left the first waiting for ever, and so did `dispose()`. Disposed while recording, the capture processor and the browser's `MediaRecorder` went on. Every `stop()` is answered, and `dispose()` stops what was recording. A `MediaRecorder` that refuses to start leaves the recorder idle.
  - `MasterBus.installLimiter`, `installLufsMeter`: a master disposed while the device or the meter was being made refused it without disposing it.
  - `StretchTrack`: a stretch source built for a start that never came (a pause, stop or seek before it, a clip moved or removed) was kept, with its worklet and its copy of the sample, until the track was disposed. It is let go when its start is called off.
  - `EngineStats.subscribe`: the same listener subscribed twice started a second timer over the first, which nothing stopped.
  - `ElementSource.unlock`, `Engine.activateOutput`: unlocking muted and paused an element that was already playing, paused a voice that started while the unlock was under way, and two unlocks at once left the element muted. A playing element is left alone, one unlock runs at a time, and a play that comes meanwhile is heard.
  - `LiveInputTrack.detach`: the detached stream's latency stayed in `Engine.ioLatency()`.
  - `Engine.dispose`: a dispose listener that threw stopped the call with the engine marked disposed and nothing taken down. The rest is taken down, then the failure is thrown on.

- [`003938c`](https://github.com/kieranklaassen/live-mix/commit/003938cb342e715a68f55e68b1cb0c093e4aad51) Thanks [@claude](https://github.com/claude)! - A room that has rung out is not called by the audio thread any more. It led nowhere, and a browser goes on calling a worklet that has no output connected at all; it now leads to a gain that leads nowhere.

- [#57](https://github.com/kieranklaassen/live-mix/pull/57) [`c3efbb5`](https://github.com/kieranklaassen/live-mix/commit/c3efbb5ffb83f628ec22d448f114c12bb146f10d) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Clips can play backwards: `Clip.reversed` plays the clip's slice of its source from the far end back to `offsetSec` on an audio track, and a looping clip cycles backwards over its region. The fades and the gain stay on the clip. The track reads a mirrored copy of the decoded buffer, made once per buffer ahead of the start. `mirrorSlice` and `reversedSourceSec` give the same mapping as numbers, so a drawing (`Stroke`'s `reversed`) matches what plays. In the score: validated, normalised (`false` is the same as absent), patched with `clip.update`, and in the agent's clip schemas. A session slot's clip carries the flag to the clip a launch places, and a legato entry into a reversed one-shot skips the part that would already have played.

  `DeviceChainView`'s move buttons step through the score's own order when the score holds the chain, so two quick clicks carry a device two slots instead of back to where it started, and never in front of a pinned insert. `isJsonValue` is pinned in the public entry. The renderer now hands a track its clips again when only a clip's loop region (`loopStartSec`, `loopEndSec`) changed.

- [#115](https://github.com/kieranklaassen/live-mix/pull/115) [`840e71c`](https://github.com/kieranklaassen/live-mix/commit/840e71c889469723c7e899a0ac2ca1d030e15207) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A ride arrives. `ChannelStrip.setRide` takes `arriveAt`, an audio-clock time by which the layer is at its value: the approach never quite gets there, so from `arriveAt` a second one with a 20 ms time constant (`RIDE_ARRIVAL_TIME_CONSTANT`) closes what the first left. `Performer` gives every scene ride, single ride, dial ride and `reset` the end of its morph or glide, so a sound taken out is silent a tenth of a second after its morph ends instead of 35 dB down and still falling.

  Two fixes to performing that reached the branch after it merged: a scene or ride queued with its own `quantize` keeps that grid when a seek moves it to the next line (it fell back to the set's), and `normalisePerformSet` no longer clamps a host target's output range at 0, so a dial can drive a signed unit (dB, pan). A ride's range is still held to 0…2.

- [#101](https://github.com/kieranklaassen/live-mix/pull/101) [`ca2d181`](https://github.com/kieranklaassen/live-mix/commit/ca2d1811d3e5a18d15a1560f18525caca631a3eb) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A sounding clip that is turned down takes its room down with it, and a clip without a place follows its level.

  A placed clip's trim sits ahead of its send, and a room rings for seconds: a clip pulled down 30 dB while it sounded was still heard through what it had already sent, 10 dB down after 0.4 s at the back of a room. And a clip that names no place did not follow an edit at all until its next start.

  - `AudioTrack.place` (and every `clip.update` of a scheduled clip) turns the track's own room by what the change does to the power its sounding clips send in: one clip of one down 30 dB is 30 dB, one of two equal clips about 3 dB. A room is only ever turned down; a clip turned up gives back what an earlier change took and no more.
  - `SpaceRoom.tilt(ratio, at, rampSec)`: a gain after the convolver comes down and one ahead of it (after the saturator of a driven room) goes up by as much, on the same straight line in dB, so what is ringing changes and what is sent from then on does not. Both return to 1 at `SPACE_TILT_RETURN_DB_PER_SECOND` (2 dB a second). The two gains are only made on the first tilt; a room that is never tilted is the convolver alone, as before.
  - A placed clip's trim and send now glide to a new level over `PLACEMENT_GLIDE_SECONDS` (40 ms, a straight line in dB) instead of approaching it; a send that opens from, or closes to, silence still approaches, as do pan and low-pass (`PLACEMENT_RAMP_SECONDS`).
  - A voice started without a place follows its clip's `gainDb` while it sounds, through its trim; one that was started at unity is given a trim then. `place` still returns false when the clip has come to name a pan, a low-pass or a send the voice has no nodes for. `ClipVoice.trim` is no longer `readonly`.
  - `ParamGlide`: a gain moved along exponential ramps that remembers what it wrote, so two gains can be kept reciprocal while both move.

  A shared room (`sharedSpace`) is not tilted: other tracks ring in it. A host where a level has to be heard to follow the hand, room and all, gives each track its own room.

- [`c12bdec`](https://github.com/kieranklaassen/live-mix/commit/c12bdece8dfbefd978eb1e5c4f3583669a196bde) Thanks [@claude](https://github.com/claude)! - Rooms in the engine's kernel (`spaceKernel`) lie where rooms of another length lay before them: a room given back leaves its ground to any room that fits, where it was kept for one of the very same length and each new decay took more of the memory's 1 GB. Where the memory is full a room has the browser's node, as it has where the kernel does not load, and no longer throws into the scheduler. The memory is grown ahead and not several times for each room. `planarFromAudioBuffer` copies into arrays of its own page also from a frame's context, so a removed frame is let go. Shared rooms make no impulse before something is sent into one. `SCALAR=1` and `scripts/vector-sound.mjs` compare a device's vector build with its plain loops.

- [#86](https://github.com/kieranklaassen/live-mix/pull/86) [`976992e`](https://github.com/kieranklaassen/live-mix/commit/976992e44dfc7ba7d8c980f014703f87e3421f2e) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `SampleStore.load(id, source, known?)`: a caller that already has a sample's waveform peaks or its analysis (`KnownSample`) hands them over, and the store keeps them as they are instead of reading every frame again on the calling thread. A field left out is worked out as the store's `peaks` and `analysis` options say. For an app that renders or analyses audio in a worker, or keeps what it worked out between visits.

- [#151](https://github.com/kieranklaassen/live-mix/pull/151) [`3c9712f`](https://github.com/kieranklaassen/live-mix/commit/3c9712f71ca65c6dc511e663f7c4ff9ea52dcac2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The plug-in host keeps the two files a scan and its scanner talk through beside its plug-in list, in the data folder, and no longer in the system's temp folder. What the scanner writes down is taken as its word for what each plug-in file holds, and on Linux the temp folder is every person's and every program's to write in: a line somebody else put into the results file named a plug-in of theirs as one the scan had found, and it was saved with the list. A data folder that cannot be written still falls back to the temp folder.

- [#62](https://github.com/kieranklaassen/live-mix/pull/62) [`88db815`](https://github.com/kieranklaassen/live-mix/commit/88db81515e985f8a0f8347a0772ec88cd2f76c93) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A clip that starts exactly where the transport is started is no longer skipped now and then. The audio clock belongs to the audio thread, so it can move on between `Transport.start()` pinning the anchor and the `Scheduler`'s first pass in the same task (a render quantum ends, or a listener ahead of the scheduler takes its time). The position had then left the anchor behind, the first window began after it, and a clip at the anchor (typically one at 0 when playing from the top) was not handed over until the loop came round: one silent pass, about once in forty starts in ambient-live. The first window after a `start` or a `seek` now runs from the anchor's own position up to the usual lookahead, so such a clip is handed over with the anchor's clock time and the track joins it a few milliseconds in, as it does after a throttled timer. `Scheduler.tick` also reads the clock once per pass instead of once for the position and again inside it. A loop change still re-derives from the position, because it keeps what is sounding; a schedulable registered mid-play still starts from where the transport is.

- [#56](https://github.com/kieranklaassen/live-mix/pull/56) [`13aaae4`](https://github.com/kieranklaassen/live-mix/commit/13aaae48c4809192b023ba61d4f2cb2b0f1858c2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The score can now hold an application's whole arrangement, edited one undo step per gesture:

  - `Clip.muted` keeps a clip in place without sounding it (the scheduler, `useSchedule` and the renderer honour it; `isAudibleClip`, `ClipList.audible()`), and `meta` on clips and sources carries the host's own plain-JSON annotations untouched (`JsonValue`, `JsonObject`, `isJsonObject`, `canonicalJson`, `sameJson`, `normaliseMeta`).
  - New operation `source.update { id, patch }` for `url`, `durationSec`, `analysis` and `meta` (`null` clears), also in the agent vocabulary.
  - Operations applied with the same explicit `gesture` id now join into a single undo step even when they differ in type or target, and `document.apply(op, { history: false })` applies an amendment that is logged and rendered but is not an undo step.
  - Under an arbiter, `DeviceChainView` adds, removes and reorders inserts through the score (`freshDeviceId`), and `useDevice`'s bypass, presets and reset are score operations, so device chains save and undo with the rest.

- [#143](https://github.com/kieranklaassen/live-mix/pull/143) [`c45982f`](https://github.com/kieranklaassen/live-mix/commit/c45982f6e4c2c7edabb0ac6c623eae8c0c65af11) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The score layer: operations that took what the validator refuses, and a renderer that stayed stuck after one device failed to load.

  An operation the document takes has to leave a score `validateScore` accepts: the renderer validates every score it is handed and a saved piece is validated when it is read. These took something it refuses, so every render after threw and the piece, once saved, could not be read back. Each now fails with a `ScoreOperationError` and changes nothing.

  - `apply`, `invert`: an operation whose `type` is none of the vocabulary fell through the `switch` and was returned in place of the score (`apply`) or of the inverse (`invert`); in a `batch` it became the score the next child was applied to. Both refuse it.
  - Every operation: a number that is `NaN` or infinite (a tempo, a clip's start, a breakpoint, a send's level) went into the score. `clip.replaceFrom` with a `fromSec` of `NaN` dropped every clip of the track and its inverse brought none back. Any number an operation carries has to be finite; what a source's `analysis` holds is the host's own and is left alone.
  - `track.add`, `group.add`, `return.add`, `elementTrack.add`: the record was taken as it came. A send to a return that is not there, two sends to one return, a clip of an unknown source, two clips of one id, a stretch track with a loop length, a return that sends to itself are refused.
  - `device.add`, `device.replace` and the adds above: a device could be given the id `master`, which is the master strip's own name as an owner.
  - `source.update`: the `url` could be taken from a source an element track streams. `source.add` and `source.update` took an empty `url`, and `source.add` an empty id or a length below zero.
  - `strip.set`: the value was written under whatever `param` it was given, so `mute` or `inserts` put a number where the strip keeps a switch or its devices. `lane.add` and `route.add` took such a strip target too, and a device target with an empty parameter name.
  - `clip.add`, `clip.move`, `clip.trim`, `clip.update`, `clip.replaceFrom`, `elementTrack.setClips`: only a clip's `chance` was held to its range, and only by `clip.update`. A start, offset, length or fade below zero, a `pan` past ±1, a `lowpassHz` under 20 and an unknown fade curve are refused, and so are two clips of one id handed to `elementTrack.setClips`. A loop that ends before it starts is refused of a clip handed whole and of an update that names both ends; an update of one end is taken against whatever the score has for the other, as before, so that an undo can bring one end back over an amendment that moved the other.
  - `score.setMeta`, and the `meta` of a clip or a source (`clip.add`, `clip.update`, `clip.replaceFrom`, `elementTrack.setClips`, `source.add`, `source.update`): an entry named `__proto__`, at any depth, was written by assignment, which sets the object's prototype. The operation applied and the entry was not in the score. It is refused.
  - `ScoreRenderer`: when a device put in the middle of an insert chain could not be made (its module did not load), the inserts after it had already been taken off the strip and were left off: no longer heard, and still counted as rendered, so every later render failed with `device "…" is already rendered`. They go back on in the order they had before the error is passed on; under a renderer disposed meanwhile they are disposed.
  - `diffScores`: a `0` beside a `-0` was reported as a change (`0 → 0`), between a document and the same document read back from what was saved.

  What follows for a caller: inside a `batch` a record has to come after what it names (the `return.add` before the `track.add` that sends to it, the `source.add` before the clip of it); `clip.replaceFrom` needs a finite `fromSec`; and a stored log or version chain is replayed through the same `apply`, so one that holds an operation refused here stops at it. What `validateScore` and `parseScore` say of a score is unchanged.

- [#89](https://github.com/kieranklaassen/live-mix/pull/89) [`a144554`](https://github.com/kieranklaassen/live-mix/commit/a14455496a594bf893781a9fd879937814226cd3) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - One room for the tracks that would each convolve for themselves and sound no different.

  Every audio track with a placed clip has had a convolver of its own, ahead of its strip. A convolver with a long impulse is the costliest stock node there is: in a piece of eight placed tracks the rooms were about half of the audio thread's work. `EngineOptions.sharedSpace` lets the tracks whose strip only sets a level send into one room for each destination instead.

  - `createEngine({ sharedSpace: true })`. Default false: nothing changes for a host that does not ask.
  - A track shares while its strip does nothing but set a level: centre pan, no input trim, no post-fader send, and no insert except a `utility` that only changes gain. Its sends are driven (if the room is), take the track's level, and reach the shared convolver, which returns to what the track's strip feeds, so a group's strip still acts on all of it. A track that takes an effect, a pan or a send moves to a room of its own from then on, and back when it is plain again; what it had sent rings out where it is.
  - The same sound while levels stand still: a gain ahead of a convolution is that gain after it. Rendered in Chromium, four tracks with a room each against the same four sharing differ by rounding (-129 dBFS at the worst sample in a clean room; in a driven, drifting room the difference is 113 dB under the sound). What differs is a level that moves: a shared track that is muted or faded stops sending and its room rings out, where its own room is cut with it. A strip's meter (`useStripMeter`) hears what a sharing track sends into the room as well as its strip, through `ChannelStrip.tap(node)`, so it still moves with a sound that sits far back; it does not show the room's tail.
  - `ChannelStrip.shadow()`: a fader and a gate that take every ramp the strip gives its own, for sound of the track that leaves another way. `ChannelStrip.tap(node)`, `ChannelStrip.hasSends`.
  - `Meter.levels()`: peak and RMS from one read of the analyser; `readMeter` uses it, so a drawn meter does half the work.
  - `NodeDevice.follow(name, param)`: keeps an AudioParam outside the device in step with a parameter, a lane written ahead included. `isUtility`, `utilityIsLevelOnly`.
  - `SharedSpaces`, `SpaceFeed`, `stripOnlySetsLevel`; `SpaceRoom.leave()` lets a whole room ring out before it takes itself down.

  Not followed: a ramp written straight onto `strip.fader.gain` (a ducker, a lane on the strip's level), and a send added to a track that already shares (it is seen at the next change of the strip).

- [#151](https://github.com/kieranklaassen/live-mix/pull/151) [`3c9712f`](https://github.com/kieranklaassen/live-mix/commit/3c9712f71ca65c6dc511e663f7c4ff9ea52dcac2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Six device parameters that their devices take as whole numbers say so with `step: 1`: `felt-piano` **Polyphony**, `thesis` **Center Note** and `lattice` **Voice 1 to 4 Degrees**. Each device rounds the value to the nearest whole number, a half going up, so the hundredths a knob turned in were settings that did not exist. `DevicePanel` and `DevicePlate` now move these knobs by one and print them whole with their unit ("32 voices", "62 note", "2 steps", where it was "32.00 voices"); a value held between two whole numbers reads as the one that plays. Only the kit reads `ParamSpec.step`: the value a device is given, what a score carries and what an agent's `device.setParam` accepts are unchanged, and no `.wasm` changes.

- [#163](https://github.com/kieranklaassen/live-mix/pull/163) [`a7168b7`](https://github.com/kieranklaassen/live-mix/commit/a7168b78e6f89985ced184b2531f62c0563ba66a) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Every instrument has sixteen presets of its own: 304 new ones across the 34 instruments that had five to ten (Ember keeps its seventeen), appended after the ones that shipped, which load what they did. Each is played alone and measured by `instrument-presets.test.ts`: it is heard, peaks under -3 dBFS, sits within 6 dB of the middle preset of its instrument, and is at least 1 dB from every sibling on the bank's sound print; thirty-nine shipped presets outside one of those stay as they are and are listed (`AS_SHIPPED`). The presets cover what the bank left out: the Minor and Sus 2 zither chords, Glass ratios 5 and 9, seven Thesis scales, Dusk's Medium low cut, the Tape Orchestra's cellos. docs/devices.md, "Instrument presets".

- [#112](https://github.com/kieranklaassen/live-mix/pull/112) [`952746d`](https://github.com/kieranklaassen/live-mix/commit/952746d1aaa9a55694bfbb499332c14621abb60d) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - On a device, Play and a seek while playing start what is due there on the frame it was written for.

  The audio clock runs on while the page hands a start over: a browser renders a whole device buffer of blocks in one burst, and the page reads the clock as the last block left it. A transport pinned at the clock as it was read was therefore already behind by the time its first voices reached the audio thread. A voice due at the anchor then began a block into its sound with nothing to ease it, or under a come-up that was already part of the way up, and a voice entered partway came up the same way. Either is a step: in ambient-live about one Play in ten of a looped sound, and one jump of the playhead in fifty.

  - `startFloorSec(ctx)` is how far ahead of the clock a start has to be for the device to keep it to the frame: one device buffer (`baseLatency`) and one block. `startLeadSec(ctx)` is that and two blocks more, for the page to hand over every start due at the anchor: 10.7 ms at 48 kHz on a 128-frame buffer. Both are 0 on a context with no device buffer (an offline render, a test's mock), where the clock does not move while the page writes, so a render is the same to the frame.
  - `Transport` takes `startLeadSec` (a number, or a function read at each pin; default 0). `start()` with no time, `seek()` and `seekElapsed()` while playing pin the anchor that far ahead of now, and the position stands at the anchor until then. `start(at)` is left where it was asked for. A loop change before a start pinned ahead is reached keeps its moment. `transport.startLeadSec` reads the lead: a caller that seeks to put the transport in step with another clock aims that far along. An `Engine` gives its transport `startLeadSec(context)`.
  - `AudioTrack` linear voices: one whose time has passed joins `startFloorSec` ahead of the clock and eases in over 5 ms, whether or not it was handed over as a join; one due sooner than that plays whole from there; a voice let go (`stop(key)`, `stopAll()`, and `release` for a voice taking its place) falls from there, off its own envelope, which is where the voice entered in its place comes up. Equal-power voices are as they were.
  - A linear voice reads the clock once it is wired, and is written against that reading. Its first send into a space makes the space, which took 150 ms of a first Play here: the voice was then started at a time long past.
  - The scheduler does not take a loop change made before a start pinned ahead is reached for a fold of the timeline.

- [`690a16a`](https://github.com/kieranklaassen/live-mix/commit/690a16ad1fe3cddd9652a082ecdd2c0eeed32cca) Thanks [@claude](https://github.com/claude)! - `@kieranklaassen/live-mix/separation`, a new entry that takes a finished track apart. `separateTrack(audio, separator)` gives four stems (vocals, drums, bass, other) and a remainder, the track minus the four, each at the track's sample rate, length and channel count, with a report of the remainder's level; it refuses a stem that is not finite or peaks more than 12 dB over the track. `separationTracks(score, separation)` returns one operation that adds the five as audio tracks, their buffers and what `renderScore` is told, so the untouched score bounces back to the track. `createSegmentSeparator` runs a model of fixed segment length over a whole track with progress and an `AbortSignal`, and `createHybridModel` (with `HYBRID_MODEL_SPEC`) runs a waveform-and-spectrogram model through the ONNX runtime's tensor class and the session a host hands in. Also `STEM_NAMES`, `PART_NAMES`, `SeparationError` and the types. The library imports no runtime, ships no model and gives no address for one; `scripts/try-separation.mjs` runs a real export in Node (docs/separation.md).

- [#111](https://github.com/kieranklaassen/live-mix/pull/111) [`3346ac7`](https://github.com/kieranklaassen/live-mix/commit/3346ac706cf9693cc3bb73e30f7184c542e195ba) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Stop, pause and a seek no longer click on an `AudioTrack`.

  `stop(key)` and `stopAll()` without a time, which is what the transport's stop (with no fade), pause, end and seek come to, stopped each source dead: a step wherever the wave stood, up to ten times the sound's own largest move from one frame to the next. A voice that is sounding now falls silent over `JOIN_EASE_SECONDS` (5 ms) from the level its envelope has there (the one it was written with: where a clip's two fades overlap the fade-in is played out first, which is not the triangle `fadeGain` draws), and is forgotten at once, so its key is free; its nodes go when its source ends. A voice that has not started is dropped as before, one in its tail is left to finish it, and `dispose()` still cuts, since the graph goes with the track.

  A seek while playing is then a 5 ms crossfade from what was sounding onto the clips entered at the new place.

  Measured in ambient-live (headless Chromium, an 8 second harmonium loop, the largest jump between frames around the press against the sound's own 0.016): Stop 0.163 before and 0.018 after, Pause 0.154 and 0.018, both over 60 presses; a seek 0.152 before, and after it the sound's own in all but about one in fifty, where the clip entered at the new place starts a block late.

- [`c2ae485`](https://github.com/kieranklaassen/live-mix/commit/c2ae485ea96256939446416db130acdbc0775553) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Streaming loudness metering takes less elapsed time to process 128-frame stereo blocks with periodic meter reads. The true-peak detector skips filter phases whose output cannot exceed the peak already measured.

- [#47](https://github.com/kieranklaassen/live-mix/pull/47) [`7f0586b`](https://github.com/kieranklaassen/live-mix/commit/7f0586b063798a277f3c286f9a77ed1d12f816a9) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - StretchTrack / GridView follow-ups from review: a warped clip enters at its
  `offsetSec` (legato carries a position) with the source position wrapped into
  the loop region (`warpClipSecAt`, `wrapIntoLoop`); the preload schedulable keeps
  offering a start until its stretch node is built (a late decode still builds
  ahead); stretch tracks get a `SampleRetainer`; `renderStems`, control-surface
  and React strip lookups, `MixerView`'s default list and the agent snapshot see
  stretch tracks; buffer voices joining a looping clip late wrap into the region;
  `GridView` ignores key auto-repeat and captures the pointer so a gate releases
  when the finger slides off the pad.

- [#133](https://github.com/kieranklaassen/live-mix/pull/133) [`0c0d46a`](https://github.com/kieranklaassen/live-mix/commit/0c0d46a51328c1285666279c164f814c7e7110ac) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A stroke shows the word of its line ("Level") whole or not at all.

  - On a stroke under 60 px high the name and the line's word share one row, and on a short one the word ran into the name: it was written over the name, or, under a host that stands the name on top, a piece of it stuck out from behind. The word now gives way whole where the two would meet.
  - On a narrow stroke the word was cut by the stroke's left end. It is now left out where it does not fit inside the ring, round end included.
  - Where there is room nothing moves: the word ends where it did.
  - The word stands in a new element, `.lm-stroke__automation-room`, one row high, which is the row from the name's end (or the round end) to where the word ends. Beside a name the room is inside `.lm-stroke__tag`; `.lm-stroke__automation-label` is no longer positioned itself. No measuring and no state: the stylesheet wraps a word too long for its room out of sight. A host that gave `.lm-stroke__tag` a `z-index` to keep the name on top can drop it.

- [#173](https://github.com/kieranklaassen/live-mix/pull/173) [`092cba3`](https://github.com/kieranklaassen/live-mix/commit/092cba3a7a6095440d9ccde04e1648f4268fcd4d) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `./react` has the parts a block of a bar is laid out with, moved from Ambient Live, whose bottom bar is built from them: `Places` (the places of a surface, the one in view filled), `BlockHead` and `State` (the way back, what this is, its state with a lamp), `ListRow` (a row of a list to go into), `Says`, `MainAction` and `PlainAction` (with no word its icon alone, filled while `on`, lit while `aria-busy`), `Choice` (one of a few in one frame, on to a second row with `wrap`), `Dropdown` (the platform's select in the same frame) and `DropdownButton` (that frame as a button over a list of the caller's own), `ChoiceList` (one of a few as rows of a list, a sentence under each name), `Tick`, `Pill`, `Tally` (how many of a thing), `SearchField` (a magnifier, the field, what it found and a cross that empties it), `Room` (a size container, `lm-room`, that draws the parts in it lower where the bar is low, and a finger's size with `finger`), `Group` (with a `note` at the end of its name's row), `BarGroup` (a named group of a bar that is one row tall, its parts as low as the row; `bare`, `low`, `ruled`) and `Joined` (parts that are one control in one frame), `Row`, `Hint`, `Figure` (a number in a frame with its unit), `Well`, `Card` (one that `goes` into its thing, one for a thing not there `yet`, a `hue` and a `level`), `Step` (one step toward a thing that is not there yet), `NamedChip` (a swatch, a name, a `count`, a star, filled while `on`), `Offer` (an offer to make something new, in a dashed frame), `KeptSheet` (a sheet opened with `open` that stays mounted while closed, so what lives in it goes on working; `Sheet` is unchanged) with `SheetPart`, and the glyphs `Chevron` and `Star`. Their rules stand at the end of `./react/styles.css` and use only tokens every theme has. Presentational: nothing reads the engine.

- [`754bb60`](https://github.com/kieranklaassen/live-mix/commit/754bb60372aec553d2a95b1e8fe658c0cbe9f08f) Thanks [@claude](https://github.com/claude)! - An install from git takes a minute or two and 2 GB of memory. It took over five minutes and 7.3 GB,
  which is more than Node gives a process on an ordinary machine. esbuild writes the scripts and
  TypeScript writes the types of each source as they are. So `dist/` has a declaration for each source
  that an entry's types lead to, and not one large one for each entry. Every name of every entry is
  there as it was, with the type that it had.

- [#152](https://github.com/kieranklaassen/live-mix/pull/152) [`4fd02cd`](https://github.com/kieranklaassen/live-mix/commit/4fd02cde44e3789de407da87ee40549541d5d1c8) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `SampleStore.load(id, arrayBuffer)` no longer empties the caller's `ArrayBuffer`. A browser's `decodeAudioData` detaches the buffer it is handed and rejects one that is detached already, so bytes a host kept (what its `resolveSource` hands over) decoded once only: asked for again after the sample was dropped by the budget, a release or a `forget`, or by a second engine on an offline render's context, the load failed and the track skipped the clip in silence. The store now hands the decoder a copy. Bytes fetched from a URL are handed over as before; the cost is one copy of the encoded bytes for the length of a decode.

- [#175](https://github.com/kieranklaassen/live-mix/pull/175) [`b89aff6`](https://github.com/kieranklaassen/live-mix/commit/b89aff6762687ca8a7b73b624129f36c50ea41bb) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `./react` has three parts a channel of a mixer is laid out with, moved from Ambient Live, whose mixer strips are built from them: `PeakReadout` (the highest level a meter has read since it was last let go, as a number that is also the button that lets it go; it takes the hot colour from `hotDb` up and is filled with it once the signal has reached `clipDb`), `ChannelSwitch` (a switch that carries the channel's number or a letter, an outline while off and filled while `on`; `pressed` is what it tells a screen reader where that differs from being lit, and `tone="solo"` lights it in the solo colour) and `MeterScale` (the marks a meter is read against, in dB under full scale, a line between each two; its numbers thin out as the size container it is in gets lower). Their rules stand at the end of `./react/styles.css` and use only tokens every theme has. Presentational: nothing reads the engine.

- [#196](https://github.com/kieranklaassen/live-mix/pull/196) [`4c624d7`](https://github.com/kieranklaassen/live-mix/commit/4c624d7e7856d0d55077bfc8327c37b2a2c87cee) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The picture follows a performance, with nothing to set up (`./visuals`).

  - A `DeskReading` takes `perform`, a `PerformReading`: how much of the sounds that can leave the Energy dial lets through (`ladder`), how much of those the rides leave in (`rides`), and how long the last move takes (`overSec`). Left out or `null`, the desk makes the frame it made.
  - With fewer sounds in, the visuals that paint for the whole piece leave one after another, the last drawn first and the first never. Every visual that paints shows less and stands further off, the palette is calmer, and the `energy` a style or a knob follows is the lower of the dial and the fullness. A visual linked to a stroke or drawn for a stretch is not thinned out.
  - Tone off its rest asks for a filter over the finished picture: under it the fine detail goes and the picture dims, over it the broad light goes. Space over its rest lets the light stay, drift outward and spread; under it the piece's own trails are shortened. Both do nothing within `DIAL_REST_SPAN` of the middle.
  - The picture is taken there by the time that went by, each value at the pace of the move that last changed it, so it arrives with the sound.
  - A `VisualFrame` may carry `filter`, a `VisualFilter` (`soft`, `dim`, `thin`, `spread`). The stage draws it on the canvas that is shown, after the picture and before the grain, and never into what Trails keeps. A frame goes down a line whole, so a second screen paints it too.
  - `frameOf` takes how full the piece is as a fifth argument, 1 where it is left out. `performMoves`, `fullnessOf`, `staying` and `paintsWholePiece` say what a performance does to a picture in plain values, for a host to put into words.
  - The performer's `scene`, `ride` and `dial` events carry `seconds`, how long the move takes as the sound makes it (0 for a cut), so a host can hand the desk `overSec` without reading it off the state.

  A piece as composed is drawn exactly as before: every addition is optional, and a reading at rest asks nothing.

- [#151](https://github.com/kieranklaassen/live-mix/pull/151) [`3c9712f`](https://github.com/kieranklaassen/live-mix/commit/3c9712f71ca65c6dc511e663f7c4ff9ea52dcac2) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `PlateDisplayLayer`: the wheel turned over a handle while the pointer holds it (a band of an EQ dragged with one hand and its width turned with the other) is part of that drag. It was a turn of its own: `onDragStart` was called a second time in the middle of the drag and `onDragEnd` 400 ms after the last notch, with the handle still in hand, so with an arbiter the one drag was two or three undo steps and one undo left the point halfway. With a handle in hand the wheel now only writes (`onDrag`); the drag begins at the press and ends when the hand lets go, as one step. A turn of the wheel with no handle in hand is as before.

- [#145](https://github.com/kieranklaassen/live-mix/pull/145) [`9d0ea27`](https://github.com/kieranklaassen/live-mix/commit/9d0ea27e7805648c1618de75bb264779f6e47889) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Time and what fires on it: edges of the transport, the session grid, lanes, modulators and the performer.

  - `Transport`: `start(NaN)`, a loop with `lengthSec: undefined` (which a partial loop lets a host write) and `setPass(Infinity)` throw a `RangeError` before anything is changed. The first left a position that is no number, the second a transport that says it plays with no anchor and no length, the last an elapsed time without end, on which a `Performer` told beats for ever.
  - `ClockLaneWriter`: a lane edited while it was overridden keeps the value its `release` set. The next tick cancelled from the same time on and took that value with it, so the ramp that followed started from where the override had left the parameter.
  - `nodeDeviceParam`: a segment with the curve `exponential` that ends on silence once the device has turned its units (a delay's `mix` at 1, a utility's `gainDb` at the bottom, its `width` at 1) is written as a straight ramp. The graph refuses an exponential ramp to 0, and the refusal stopped every lane and route written after it on each control pass.
  - `EnvelopeFollower`: a level or a time that is no number is passed over and the envelope held. One such reading left the envelope at `NaN` until `reset()`.
  - `Session`: a slot stopped and launched again before its stop had come has two launches, and a stop reached only the one already ending: a gate let go a second time inside the bar played on with no key down, and a toggle could not be stopped until the line had passed. A stop ends every launch of the slot, and a toggle reads the one placed last.
  - `Session`: `stopSlot`, `stopTrack` and `stopAll` no longer start a transport that is not playing. `autoStart` is for launches.
  - `Performer`: a dial named `constructor`, `toString` or the like is left where it is by a scene that does not name it (it was set to a function, and its targets to `NaN` or the bottom of their range), and `restore` puts back a ride on a track with such a name.
  - `Performer`: a bar or beat inside the lookahead of a start is told once. It was told twice when the transport was started just short of the line, or when a second scheduler pass ran before the clock moved, and not at all, with its new time, after a pause just short of it.
  - `Performer`: `load` with an edited follow rule for the scene in play leaves following switched on or off as `follow()` last put it. The set's own switch is taken only when it is the switch that changed.
  - `Performer`: `dispose` puts every ride back at 1 though the `host` callback throws for a dial's target.

- [#74](https://github.com/kieranklaassen/live-mix/pull/74) [`fff9cc7`](https://github.com/kieranklaassen/live-mix/commit/fff9cc709c64b5db3493f1b426ca2818ee00470b) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A track can loop at a length of its own, so loops of unequal length slide against each other.

  - `Transport.elapsed()`: how far the timeline has run since its origin, in timeline seconds, with every pass of the loop counted in. A pause keeps it, a `seek` moves it by as much as the position, `stop()` puts it back to 0. `seekElapsed(sec)` goes to a point on the whole run and `contextTimeAtElapsed(sec)` says when one is reached. `Math.floor(elapsed() / loop.lengthSec)` is a count of passes that survives a pause and a seek.
  - `Cycle`: a loop of any length on the transport's timeline (`elapsed() % lengthSec`), as a `Timebase`, the slice of `Transport` the scheduler and the lane writers read. Its passes are numbered and never reused, like the transport's.
  - `AudioTrack.loopLengthSec` (and the `loopLengthSec` option of `addAudioTrack`): the track repeats its clips at that length whether or not the transport loops. Set while playing, the track moves over at once: what sounds fades out over 5 ms and the clips its loop now stands inside are entered there. `null` follows the transport's loop.
  - `Schedulable.timebase`: the clock a schedulable's clips are placed on. The scheduler runs each one on its own clock (windows, catch-up, entering what is under the position, `rejoin`) and moves it over when the clock is swapped or its length changes. `Scheduler.transport` is now readable.
  - `Automation.add(lane, param, { timebase })`: a lane on a clock of its own.
  - Score: `loopLengthSec` on an audio track (optional; a stretch track has none) and the `track.loop` operation, undoable and in the agent's tools. The renderer gives the track its loop and puts the lanes on its strip, inserts and device on it too.
  - A transport loop made shorter than where the position is folds it, and `elapsed()` with it. What sounds is still left to sound, as on any loop change, and the scheduler now enters the clips the transport and each cycle have landed inside, on a schedulable that `joinsLate`, instead of waiting for their starts to come round.
  - Fixed: a `LaneWriter` on a loop whose length a float cannot hold exactly (35.765 s, 25.9 s) never returned from the tick that reached the end of certain passes (the sixth at 35.765 s), which froze the page. A pass written to its end now hands over to the next pass's own start.
  - With the counted pass: `setPass` takes `elapsed()` to that pass and `seekElapsed` lands on the pass its point is in, so the two count one run. `Timebase.passOf(iteration)` is the counted pass on any clock (`Cycle.passOf` counts the cycle's own passes from the origin), and a clip with a `chance` on a track with a loop of its own is drawn on that track's passes.
  - `Cycle` is at the start of a pass, not the last instant of the one before, at a point of the run where its lengths add up to one in floats only nearly (29 lengths of 35.765 s).
  - With `Transport.rescale`: the stretch takes `elapsed()` with it, and a track whose `loopLengthSec` is stretched in the same `Scheduler.rescale` keeps its place in its own pass and what it has sounding.
  - A schedulable moved onto another clock, or landed somewhere by a folded loop, also enters a clip that runs over the loop's end and is in its tail there, under the pass it began on and with that pass's chance. Not on a clock's first counted pass: nothing began before the origin of the run.
  - `Transport.seekElapsed` to a whole number of loop lengths a float cannot hold exactly lands on the start of the pass they open, as a `Cycle` of that length does, not on the last instant of the pass before.
  - `ModTarget.timebase`: the clock a lane base is read on. The score renderer gives a lane under modulation its track's own loop, so a modulated swell on a track with `loopLengthSec` comes round with its clips.
  - A start or a seek that lands in the tail of a clip running over the loop's end enters it there too, on the transport and on a cycle, under the pass it began on. It used to be silent until the clip's start came round.

- [#184](https://github.com/kieranklaassen/live-mix/pull/184) [`e1c4911`](https://github.com/kieranklaassen/live-mix/commit/e1c4911a6bb9d27a2bf62d620e3a41b973e067eb) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `useTransport` no longer takes two readings of a playing transport for two states. Its snapshot carried the position, which is the clock's while the transport plays, so on a real `AudioContext` a render that took longer than one step of the clock found the store changed, asked for another render, and so on until React gave up with "Maximum update depth exceeded" and the page went blank (the playground did, on a scene launched while playing). While it plays the position is now left out of that comparison; the playhead is sampled on frames as before, and a pause, a seek, a loop change and a stop still come through at once.

- [#21](https://github.com/kieranklaassen/live-mix/pull/21) [`b03a230`](https://github.com/kieranklaassen/live-mix/commit/b03a230fa9e1833742e26d9ba37319012e1ea86a) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Master limiter and LUFS/true-peak meters (U16). `createTruePeakLimiter` (dsp): a stereo-linked lookahead brickwall behind the device ABI whose detector is the BS.1770-4 four-phase true-peak FIR (`ceilingDb` −20..0 dBTP default −1, `releaseMs`, `inputGainDb`; 77 samples of latency at 48 kHz). `engine.master.installLimiter(factory)` places any device as an unbypassable fixed stage after the fader and inserts, ahead of the meter and terminus (`master.limiter` exposes params only). `LufsMeter` + `worklets/meter.js`: an AudioWorklet sink posting momentary/short-term/gated-integrated LUFS, sample peak and true peak at ≤ 30 Hz; `engine.master.installLufsMeter()` taps the limited output, `bus.addTap/removeTap` feeds any bus into any meter across insert changes. `LoudnessAnalyzer` is the same DSP for offline use. `engine.stats` counts render underruns via `AudioContext.renderCapacity` where available. Nothing is added to the default graph.

- [#26](https://github.com/kieranklaassen/live-mix/pull/26) [`108e2c0`](https://github.com/kieranklaassen/live-mix/commit/108e2c0a547bd13b20efc13f808e7d6d927e3b3e) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - React headless hooks on the `./react` entry (U24, R32). `LiveMixProvider` / `useEngine`, `useTransport` (state, frame-sampled playhead at a bounded `fps`, controls), `useStrip` / `useTrack` / `useGroup` (level, pan, mute, solo, audible, inserts, members, with ramped setters), `useMeter` (analyser peak/RMS and the `LufsMeter` reading when installed, sampled on frames), `useDevice` / `useDeviceParam` (values, bypass, presets, taper-aware `normalized`), `useLane` / `useModulation`, `useSampleStore` (metrics), `useEngineStats`, `useClips` / `useSchedule` (sounding and upcoming clips through the Scheduler's window function). All subscriptions go through `useSyncExternalStore`; the entry is SSR-safe and the `.` and `./dsp` entries never import React. Additive change events in core for the hooks: `ChannelStrip.onChange`, `ClipList.subscribe`, `ParamLane.onChange`, `ModMatrix.onChange` + `setRoute`, `SampleStore.onChange`, `ObservableDevice.onChange` on `NodeDevice`, `WasmDevice`, `ConvolverReverb` and `WorkletDucker` (`isObservableDevice`), `EngineStats.reset` now notifies, and a shared `Emitter`.

- [#36](https://github.com/kieranklaassen/live-mix/pull/36) [`3253e7e`](https://github.com/kieranklaassen/live-mix/commit/3253e7ea5f085ed43c82fa699dcfba500c66d09c) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - React UI kit on the `./react` entry (U25, R32, R33), built on the U24 hooks and themed through `--lm-*` CSS variables with an optional stylesheet at `./react/styles.css` (JAXA-Zen defaults, `data-lm-theme="dark"`, `ambientWater` preset, `themeStyle`, `LM_TOKENS`). Primitives ported from ambient-live's `components/daw` and made controlled/uncontrolled, pointer, wheel and keyboard accessible (Shift fine adjust, double-click reset, ARIA slider, `onChangeStart`/`onChangeEnd` gestures): `Knob`, `Fader` (with a console `fader` taper), `DeviceToggle`, `ToggleButton`, `Meter` (peak / RMS / LUFS / true-peak bars with peak hold), `TransportBar`. Composite views: `ChannelStripView` (`MixerStrip`; dB fader through `dbToGain`/`gainToDb`, pan, mute/solo, sends, inserts, tapped meter via `useStripMeter`), `MixerView` + `MasterStripView`, `DevicePanel` (`DeviceView`) generated from `ParamSpec`s with taper-aware knobs, bypass and presets, `DeviceFrame`, `DeviceChainView` (reorder via `reorderInserts`, remove, add from the registry), `TimelineView` over `useClips`/`useSchedule` with playhead, loop region and `Waveform` from decoded peaks. `useParamControl` and the control maths (`normalizeValue`, `quantize`, `faderDbToLevel`, `dbToMeterPosition`, `formatControlValue`, `paramStep`, …) are exported. `sideEffects` now lists `*.css` so bundlers keep the stylesheet import. A `playground/` Vite page (not published) mounts the kit on a demo engine.

- [#24](https://github.com/kieranklaassen/live-mix/pull/24) [`d73deeb`](https://github.com/kieranklaassen/live-mix/commit/d73deeb3467ceefa3b8c828340c38b115bd5661f) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Warping (U32): `TempoMap` (seconds ↔ beats/bars, quantize), `StretchSource` over a `signalsmith-stretch` node (optional peer, injected factory; rates from warp markers, semitones, reported latency), warp math (`warpSegments`, `warpRateAt`, `warpSourceSecAt`), and Camelot key matching (`camelotCompatible`, `camelotDistance`, `transposeCamelot`, `keyMatch`, `rankByKeyMatch`) with parity to Breathwork Live's selector rule. `Clip` gains optional `warp` and `semitones`.

- [#27](https://github.com/kieranklaassen/live-mix/pull/27) [`eed857e`](https://github.com/kieranklaassen/live-mix/commit/eed857eda8beb4ad5f5ef1b0eb5294edb3fddf0e) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Racks, macros and plugin delay compensation (U34, R10/R12). `Rack` is a composite `Device` of parallel `Chain`s (ordered inserts, own gain/pan/mute, reserved key/selector zones) summed to one output with a linear `mix` and a dry/wet bypass; it goes anywhere a device does and nests. Eight macros (`macro1`…`macro8`) are U19 `Macro` controls mapped onto inner device params with a range and a curve in the param's taper (`mapMacro`, `Macro.ts` maths, `macroTarget` for the ModMatrix); registered as `rack` in the default registry so U23 presets cover macro and mix values, and `captureRackPreset` / `createRackFromPreset` / `serializeRackPreset` / `parseRackPreset` cover the whole structure with every device as a U23 preset. Delay compensation: the `Device` contract gains an optional `latencySamples` (NodeDevice and WasmDevice always report it; the true-peak limiter exactly via `truePeakLimiterLatencySamples`), chains inside a rack are aligned to the longest with sample-exact `DelayNode`s, `engine.latencyReport()` exposes own/total/arrival/deficit latency per track, group, bus and the master, and `engine.alignLatency()` inserts `AlignmentDelay` stages so clip and instrument tracks arrive together with the longest path — live inputs are never delayed unless asked. `Bus.destinationNode`, `MasterLimiter.latencySamples`, `rampParamTo` and `definitionLatencySamples` are exported. Nothing is added to the default graph.

- [#34](https://github.com/kieranklaassen/live-mix/pull/34) [`bff2bbd`](https://github.com/kieranklaassen/live-mix/commit/bff2bbd2145b1f81ce153a4234266bb3b5dc1f76) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - MIDI and OSC learn (U36, R15). `src/core/control` on the `.` entry: `ControlTarget` (strip level/pan/mute/solo/trim by track name, send level, master, device parameter by registered instance id with taper-aware normalisation, macro, transport action) and `ControlSource` (MIDI note, CC, 14-bit CC pair, pitch bend, channel pressure with omni channels; OSC address pattern + argument index); a pure, immutable `MappingTable` (`createMapping`, `mapTarget`, `unmapTarget`, `unmapSource`, `updateMapping`, `resolveControlEvent`) with `set`/`toggle`/`relative` modes, input ranges, output spans, curves, soft takeover (`pickup`) and relative-encoder encodings; learn (`learnFromEvent`, 7-bit → 14-bit upgrade); versioned serialisation with migration hooks and a `StorageLike` adapter (`serializeMappingTable`, `parseMappingTable`, `loadMappingTable`, `saveMappingTable`, `ambientLiveMidiMapMigration` for ambient-live's U27 format-1 tables); `MidiDecoder` (running status, 14-bit pairing, `decodeRelative`) and an OSC 1.0 codec (`decodeOscPacket` incl. nested bundles, `encodeOscMessage`, `matchOscAddress`); `MidiInput` over Web MIDI and `OscInput` over WebSocket, both injectable, neither touching a browser global at import time; and `ControlSurface`, which owns the table, learn state, device/macro registries and attached `LaneWriter`s, dispatches through the engine's ramped setters and overrides automation with cancel-and-hold (R29) until `release`. `normalizeParam` / `denormalizeParam` moved to core (`.` entry; still exported from `./react`). `./react` adds `useControlSurface` and `useLearn`. Docs: `docs/control-surface.md` with the ambient-live migration path.

- [#31](https://github.com/kieranklaassen/live-mix/pull/31) [`cdddfdb`](https://github.com/kieranklaassen/live-mix/commit/cdddfdb842e0d64d44414f0df6449045fd5b129c) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Ether reverb device (U37): kkfonie's Ether as a stereo WASM insert. `createEtherReverb` / `ETHER_REVERB_DEVICE` / `ETHER_REVERB_PARAMS` (dsp entry): Freeverb exactly as `juce::dsp::Reverb` runs it (eight combs and four allpasses per channel, 23-sample spread, JUCE's constants) behind Ether's `predelayMs`, its `decay`/`size` → roomSize and `damping` law, and `freeze` (lossless combs, input and dry muted); linear `mix`. `etherReverbLaw` is the knob → Freeverb mapping for UIs. Registered as `ether-reverb` (category reverb) with Ether/Room/Cathedral/Frozen presets. One intentional difference from JUCE: tails decay to exact zero instead of idling in JUCE_UNDENORMALISE's −116 dBFS limit cycle.

- [#37](https://github.com/kieranklaassen/live-mix/pull/37) [`d26dbd8`](https://github.com/kieranklaassen/live-mix/commit/d26dbd8895f6667954da5a6c3cffd1c3f78c9cbb) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Felt piano instrument (U37): kkfonie's physically modelled felt piano as a WASM `NoteDevice` for `InstrumentTrack`. `createFeltPiano` / `FELT_PIANO_DEVICE` / `FELT_PIANO_PARAMS` (dsp entry): Felt's character (felt, hardness, detune, stiffness), mechanics (thump, action, pedalNoise, grit), pedal (resonance, damper) and space (reverbMix, reverbSize, width, outputDb) controls plus `sustain` (continuous CC64), `sostenuto`, `soft` and a `polyphony` cap (1..32). `noteOn(id, frequency, gain)` rounds to the nearest key and uses gain as velocity; `feltPianoKeyFor` exposes the mapping. Felt's ten DSP sources are byte-identical (SHA in `device.json`); the JUCE voice/synthesiser/processor are ported. Registered as `felt-piano` (category instrument) with Felt/Bare/Intimate/Hall/Lean presets and **`experimental: true`** (new optional `DeviceDescriptor.experimental`): the wasm costs 8 % (six-note chord under the pedal) to 19 % (32 voices ff) of real time on the CI core, over the 5 % gate, and the iPhone measurement the plan gates on is still open. `scripts/build-wasm.sh` gains `EXTRA_EXPORTS` for the instrument entry points.

- [#29](https://github.com/kieranklaassen/live-mix/pull/29) [`f99d02c`](https://github.com/kieranklaassen/live-mix/commit/f99d02c83562e41d0085a14f1c97f7ccbf2281a9) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - SpectralDrifter device (U37): kkfonie Bloom's granular pitch drifter as a stereo WASM insert. `createSpectralDrifter` / `SPECTRAL_DRIFTER_DEVICE` / `SPECTRAL_DRIFTER_PARAMS` (dsp entry): `mix`, `bloom`, `direction` (Up/Down/Scatter), `season`, `seed`, `interval` (Fifth/Octave/Fifth+Octave/Atonal), `decay`, and Bloom's activity-based age tracker on the input (`ageMode` 0) or a host-driven `age` (`ageMode` 1); `spectralDrifterIntensity` is the drift law for UIs. Registered as `spectral-drifter` with Bloom/Shimmer/Winter drift/Scatter presets in `registerStockWasmDevices`. The C++ under `cpp/devices/spectral-drifter/` is Bloom's `SpectralDrifter.{h,cpp}` with the JUCE references replaced and denormal flushes added (source SHA in `device.json`); `docs/devices.md` starts the per-device CPU record.

- [#43](https://github.com/kieranklaassen/live-mix/pull/43) [`2881426`](https://github.com/kieranklaassen/live-mix/commit/28814267e009c66e5e7b8aafd03cf9f3d75f89eb) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Playground and documentation (U40, R37). The README is a landing page — vision, architecture diagram, entry map, documentation map, unit status table, measured bundle figures — and its reference material moved into `docs/`: a getting-started guide (private install via GitHub Packages or `github:`, Vite, worklet/`.wasm` asset resolution, iOS output activation, headless tests), concept pages (time, the mixer, devices and the registry, automation, the score, agent control and rails, the session grid, control surfaces, live input, memory, rendering), recipes (an adaptive session, a live instrument with MIDI, an offline bounce, adding a C++/Faust device, adding a WAM), consumer guides for Breathwork Live and ambient-live, a decisions log distilled from the plan's KD/KTD entries, and a contributing guide. `pnpm docs:api` generates a TypeDoc API reference over the five public entries into `docs/api` (gitignored; the `docs` CI job uploads it as an artefact), and the entry files carry `@module` doc comments. The `playground/` demo is now a score document the engine follows: an agent console over the `AgentController`'s tools, a session grid over `useSession`, "Render offline" through `renderScore`, and the stock WASM devices with real audio (served worklets, explicit `processorUrl`). The playground smoke spec in `browser-tests/` drives real audio, the device chain, the bounce, agent calls and a scene launch and screenshots the page; `pnpm playground:smoke` runs it and `scripts/ci-local.sh` includes it when Google Chrome is installed.

- [#154](https://github.com/kieranklaassen/live-mix/pull/154) [`724b379`](https://github.com/kieranklaassen/live-mix/commit/724b379a40b8e6d59fb4893a522adde3cae64639) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The video kit (`./react`): what a timeline of picture and sound, a panel, a sheet and a note are drawn with, for an app that edits video on the grid themes. Cutroom's editor is built from it.

  - Timeline: `TimeRuler`, `Playhead`, `Lane`, `LaneHead`, `VideoStroke` (a `Stroke` for a picture: a strip of the clip's frames, click ticks, a speed ramp as the automation line, linked and missing states), `TimelineItem` (plate, envelope and span, for what is not media), `LinkMark`, `RangeSelection`, `CutSeam`, `CutNotch`, `TransitionMark` and `Overview`. The arithmetic is exported: `rulerScale`, `rulerLabels`, `zoomAround`, `fitPxPerSecond`, `pageScroll`, `clampPxPerSecond`.
  - Panels and controls: `Panel`, `PanelHead`, `Tabs`, `SectionLabel`, `PropRow`, `TextButton`, `Input`, `Select`, `Segmented`, `Check`, `Menu`, `MenuItem`, `Sheet`, `InlineNote`, `Progress`, `StateMark`, `WhoMark`, `JobRow`, `LogRow`, `TranscriptWord`, and `Glyph` with 32 kinds drawn by `SoundIcon`'s rules.
  - Notes, a colour role of their own: `NoteTab`, `NotePin`, `NoteSpan`, `PictureMark`, `NoteBubble`, `ContextChip`, `ReferenceChip` and `ChangedMark`.
  - New tokens on every theme: `stage`, `scrim`, `removed`, `record`, `note`, `note-soft`, `note-mark`, `mark-edge`, `bar-height`, `panel-width`, `lane-head-width`, `read-size`, `handle-size`. Hosts that set every token themselves need to add these. `.lm-app` is the ground an app built from the kit stands on; `.lm-read` and `.lm-time-large` are two type styles.
  - `ToggleButton` passes any `data-*` attribute to its button.
  - `followStep` (the core entry), with `FOLLOW_SEEK_TOLERANCE`, `FOLLOW_DRIFT_SEEK` and `FOLLOW_MAX_SEEK_LEAD`: the rule by which a media element follows a clock it is not the master of, such as a video element under a picture that follows the audio clock.
  - `playground/video-kit.html` mounts every element in any theme.

- [#195](https://github.com/kieranklaassen/live-mix/pull/195) [`b8c5264`](https://github.com/kieranklaassen/live-mix/commit/b8c5264409e3face2346d3cc7e5921321962d7e4) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - The visuals come in with the sound, and how far apart the two are can be measured (`./visuals`).

  - A level the picture follows (each kind of sound, the mix, the sixteen bands, the live input) comes up to what it reads in about 30 ms and falls back in about 120 ms. It rose and fell in 120 ms alike, so a sound was a fifth of a second in before its picture was most of the way there. It also follows by the time that really went by: a frame longer than a tenth of a second was taken for a tenth, so a page that painted seldom followed the music slower still. `time` and `travel` still take no frame to be longer than that.
  - A style placed for a stretch of beats is all there an eighth of a beat after the stretch starts, where it came in over a whole beat: half a second at 120 beats a minute, a second at 60. It still goes out over its last beat, and a bend is still eased over a beat at either end.
  - The ear evens each reading of the spectrum with the one before by 0.4, where it was 0.55, and `ear.read(agoSec)` answers what it read that long ago (it keeps half a second): for an output that takes long, where the picture would run ahead of what is heard. `outputLatencySec(context)` says how long the output takes as far as the browser knows.
  - `sendVisuals` takes `every: (turn, ms) => stop`, the pace its frames go at, the page's own `setInterval` where nothing is said. A browser slows the timers of a covered page to one a second, and the picture on a second screen then follows a second late; a host hands over a pace kept in a worker.
  - `SyncScope` measures how far one trace is behind another as they run: levels are put down on one clock, and `behind(trace, against, now)` lays the rises of one over the rises of the other and says how far apart they fit best and how well; `rate` and `longest` say how often a trace was put down and the longest it went without, which for a picture is how often it is painted. `hearTrace(context, master, clock)` puts down the sound for it, every 5 ms at the time it leaves the speakers, and `lightOf(canvas)` says how lit a picture is.

  A picture drawn with this build is not the same frame for frame as one drawn with the build before: it rises sooner, and a style on a stretch is there at its start.

- [#189](https://github.com/kieranklaassen/live-mix/pull/189) [`adb3e57`](https://github.com/kieranklaassen/live-mix/commit/adb3e574b4978824d9cdbcc9bce1d0fcb8b50a8a) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - A new entry, `@kieranklaassen/live-mix/visuals`: pictures that follow the
  music, moved here from Ambient Town so that other software can show them.

  - Forty shader styles in four groups (dots, worlds, gradients, earth and sky),
    each in two variations, four bends that work on what was drawn (trails,
    mirror, spin, more grain), sixteen palettes and film grain over all of it.
  - A piece's visuals are plain data (`VisualSet`): a visual is placed on a row
    for a stretch of beats or for the whole piece, or linked to a stroke, and
    every edit is a function from one set to the next. `visualsToJson` and
    `visualsFromJson` write and read the shape a score's `meta.visuals` keeps,
    and `carryVisualLinks` moves a link on when a stroke is cut.
  - Every knob of a visual can follow something: the whole mix, its low, middle
    or high part, one kind of sound, the keys, the live input, a performer's
    dial or the place in the piece. `VisualDesk` turns the piece and what is
    heard into one frame a frame, and `createEar` listens to the master, or with
    `tapOf` to any node, through a tap of its own.
  - `showVisuals(canvas, frameAt)` paints it. One WebGL 2 context serves every
    canvas of a page, a style's shader is a script of its own that is loaded
    when that style is first drawn, and a style that cannot be made is given up
    on alone.

  The entry takes only the JSON types from the rest of the library, so a page
  that only draws loads none of the audio engine. Nothing else in the package
  changes. See `docs/visuals.md`.

- [#122](https://github.com/kieranklaassen/live-mix/pull/122) [`b7a68ec`](https://github.com/kieranklaassen/live-mix/commit/b7a68ec17e55a09aaf16093f678966a5914f393d) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - One piece rendered twice off the clock is one file: `AudioTrack` leaves a voice whose source has ended in the graph when its context is an `OfflineAudioContext`.

  A voice that ends is taken out of the graph when the page hears `ended`. On a device that is as it should be. In an offline render the page's own thread hears it at whichever block the render has reached by then, which is another block every time, and a voice unwired in the first blocks after its end loses what its low-pass still rings with. Two renders of one score could so differ by up to some fifty steps of 24 bits for a few samples where a sound ends, far below what is heard and enough that two files were not the same bytes. In a render the voice now stays where it is, silent, until the track is disposed. Nothing changes on a live context.

- [`ea3c4f8`](https://github.com/kieranklaassen/live-mix/commit/ea3c4f8b27ac755fae5b11bab48220b660a2adfd) Thanks [@claude](https://github.com/claude)! - The WAV writer and reader use one scale, and the writer can dither.

  `encodeWav` multiplies a sample by 32,768 at 16 bits and by 8,388,608 at 24, the counts `decodeWav` divides by, where it used to multiply by 32,767 and 8,388,607. A 16 or 24 bit file read and written again at its depth is now the same file, byte for byte. The highest number a file holds is one step under full scale and the lowest is full scale itself, and a sample past either is held there, so a sample of exactly 1 is written one step low.

  What changes for a host: every 16 and 24 bit file the engine writes (`encodeWav`, `wavBlob`, `audioBufferToWav`, and the WAV of an authored score's render) differs from the one it wrote before by at most one step in a sample. A 32 bit float file is the same bytes as before.

  `WavEncodeOptions` has a new `dither` (`{ seed }`). With it, each sample of a 16 or 24 bit file has triangular noise added before the rounding: one random number less another, two steps from its lowest to its highest, as strong at every frequency. A sample is then within a step and a half of the sound, the error is right on average, and silence is written as -1, 0 and 1. The noise is drawn from the seed in the order the samples are written, so the same sound, depth and seed give the same file and another seed gives another. Left out, the file is undithered as before, and at 32 bits the option does nothing (docs/concepts/render.md).

- [`ef3d0ea`](https://github.com/kieranklaassen/live-mix/commit/ef3d0ea0a80b914febcd8aa2d8bdc4c42bc72afa) Thanks [@claude](https://github.com/claude)! - The sound of a game and the engine without a browser do what their pages say in more cases.

  In a game a sound that is held by a number, or with no id, ends again. A piece that leaves plays up
  to its end and no longer falls silent about a second before it. Music that is wished for is loaded
  before music that was only prepared, and `prepare()` leaves the piece that plays as it is and makes
  the `rooms` that are named. What could not be had is asked for again after 30 s on a page that still
  waits for its first press too, and nothing is asked for after `dispose()`.

  A bake that is ended early waits for what is being written and leaves a `bank.json` that goes with
  the files beside it. Two titles that come to the same name have a folder each, so that no game is
  baked over another. A call with a `format` or a `folder` is no longer answered with a bake of that
  game that was begun without them: it is told to wait for that one.

  `live-mix` ends in good order when it is told to. A call exits with 143 then, and with 129 when its
  terminal is closed, as with 130 at Ctrl-C, and the server with 0. No lock and nothing half made is
  left. `new Pool({ threads })` raises a `RangeError` for less than one thread, where nothing would
  ever be made, and with an `idleMs` of `Infinity` a thread no longer ends at once.

  On a `HeadlessContext` nothing of an earlier sound is heard once a delay or a compressor has rested.
  A loop never plays the sample behind its end, and of two ramps that end at one time both are kept.
  `channelCount` takes 1 to 32 and refuses anything else with a `NotSupportedError`. `bounceScore`
  refuses a source that has only a `url` with the same error, names it, and asks no address for it.

  An `.sfz` file whose `#define` names make it more than 5,000,000 signs longer is read up to there,
  and a warning says so. A name that ends with a sign that no name can end with is refused with a rule
  that says so, and a space at an end of a name is shown.

- [#157](https://github.com/kieranklaassen/live-mix/pull/157) [`58e8c5d`](https://github.com/kieranklaassen/live-mix/commit/58e8c5d86ee03a9f0f35d1b8dfffe6d58bc8d47e) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Which preset a device is on, in the root entry: `presetIsOn`, `currentPreset`, `stepPreset`, `atDefaults` and `retiredPresets`. A device does not say which preset it is on; a preset is a set of parameter values, so the one that is on is the one whose values the parameters still have, the named ones at the preset's values and the rest where the device starts them. They were Ambient Live's (`instrument-presets.ts`) and are here so that a preset cell names the same settings alike in Ambient Live and in Everycut.

- [#25](https://github.com/kieranklaassen/live-mix/pull/25) [`7f88aaf`](https://github.com/kieranklaassen/live-mix/commit/7f88aaf2822ef8fa6c096fa35007edc6f35d1e55) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `WORKLET_DUCKER_DESCRIPTOR` (`kind: 'worklet'`, category dynamics, presets) joins `STOCK_WASM_DEVICES`, so `registerStockWasmDevices()` lists the sidechain ducker; `registry.create('ducker', ctx, { params, processorUrl, createNode })` builds a `WorkletDucker` (key it with `device.key(node)`).

- [#153](https://github.com/kieranklaassen/live-mix/pull/153) [`fbe76e6`](https://github.com/kieranklaassen/live-mix/commit/fbe76e651744ae9e70fb3c240e951bc197a1baf3) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `zone-sampler`, a multi-sample instrument: zones of one sound each with a root and fine tune, a key range, a velocity range, a gain, an optional loop with a crossfade and an optional round-robin group; keys no zone covers play the nearest zone repitched. 48 voices, attack, release, tone, velocity and volume. `WasmDevice.loadZones(map, samples)` hands it a plain JSON zone map and decoded audio, fitted to the device's fixed sample memory first: over budget it refuses with the reason, or with `overBudget: 'thin'` loads fewer layers and says which. `renderPatch` takes the same instrument as `zones`. `parseSfz`, `writeSfz`, `parseDspreset` and `writeDspreset` read and write SFZ and Decent Sampler presets as zone maps and report what they could not use (docs/zone-sampler.md, docs/instrument-formats.md).

## 0.1.0

### Minor Changes

- [#4](https://github.com/kieranklaassen/live-mix/pull/4) [`139068a`](https://github.com/kieranklaassen/live-mix/commit/139068aa35a15fbf65139129d730ee92f1717d7a) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Add the `fdn-reverb` WASM device: kkfonie's Tides 8-line Feedback Delay Network (coprime delays, Hadamard mixing, input diffusion, modulated allpass-interpolated lines, DC blocker, damping) extracted JUCE-free into `cpp/devices/fdn-reverb/fdn_reverb.h`. Params `mix`, `decay`, `damping`, `predelayMs`, `size`, `breathRate`, `breathDepth` are exported as `FDN_REVERB_PARAMS` from `@kieranklaassen/live-mix/dsp`, with `fdnReverbBreathLaw` for UI parity with the Tides breathing law.

- 0.1.0 — Phase 0 complete: engine core (transport, scheduler, clip tracks with both fade families, live-input tracks, sends/returns, ducker, output router with iOS element mode, sample store), the WASM device host with five stock devices (Dattorro, FDN reverb, StereoWidener, zita-rev1, limiter-1176) and the node-device registry, channel strips and groups, automation lanes and modulators, sample eviction and element tracks, the worklet sidechain ducker, and the recording test harness. Adopted by ambient-live and, behind a flag, Breathwork Live.

- [#5](https://github.com/kieranklaassen/live-mix/pull/5) [`c3f958e`](https://github.com/kieranklaassen/live-mix/commit/c3f958e6aaf7619dc73df606e8fd10fd036526a3) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Add the `stereo-widener` WASM device: kkfonie's S1-style StereoWidener (source copied unchanged from Felt/Bloom/Sympathetic/Thesis) behind the device ABI, with a single `width` parameter (0 = mono, 0.5 = normal, 1 = allpass decorrelation + micro Haas; bass below 200 Hz kept narrow). Exports `STEREO_WIDENER_PARAMS` and `StereoWidenerParamName` from `@kieranklaassen/live-mix/dsp`; ships `wasm/stereo-widener.wasm`.

- [#13](https://github.com/kieranklaassen/live-mix/pull/13) [`b3d74c4`](https://github.com/kieranklaassen/live-mix/commit/b3d74c45c27e7a6f7d7cbe1a26bb58c8d71026ef) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Node devices, device registry and presets (U23).

  - `NodeDevice` hosts stock Web Audio graphs behind the `Device` contract: GainNode input/output, params clamped and ramped over 5 ms (`NODE_DEVICE_RAMP_SECONDS`, the WASM bypass length) on the underlying AudioParams, click-free dry/wet bypass that keeps the chain running. `defineNodeDevice` builds new ones from a param table and a `build(context)` graph.
  - Six stock node devices: `filter` (one biquad, `type` picks the response), `eq3` (low shelf / peaking / high shelf), `parametric-eq` (low cut, four peaking bands, high cut), `compressor` (DynamicsCompressor + make-up, `reductionDb` meter, 6 ms lookahead reported as latency), `delay` (damped feedback loop, linear dry/wet mix) and `utility` (gain, pan, width down to mono, polarity). Each ships `*_PARAMS`, `*_DEVICE`, `*_DESCRIPTOR`, `create*()` and factory presets.
  - `DeviceRegistry` (`register`, `unregister`, `list({ kind, category })`, `describe`, `create(id, ctx, { params, preset, ...factoryOptions })`, `presets`, `capturePreset`, `onChange`) with descriptor validation; the default `devices` registry is pre-seeded with the node devices. `./dsp` adds `wasmDeviceDescriptor`, one `*_DESCRIPTOR` per stock WASM device (dattorro, fdn-reverb, stereo-widener, zita-rev1, limiter-1176), `STOCK_WASM_DEVICES` and `registerStockWasmDevices()`.
  - Presets are serialisable partial param snapshots (`Preset`, `capturePreset`, `applyPreset`, `serializePreset`/`parsePreset`, `listPresets`, `defaultPreset`, `presetParams`); unknown params are dropped and values clamped on load so older presets keep working.
  - `dbToGain` / `gainToDb`.

### Patch Changes

- [#20](https://github.com/kieranklaassen/live-mix/pull/20) [`b5ed908`](https://github.com/kieranklaassen/live-mix/commit/b5ed908b6f4da245c674ed83ed66c912bcd3c930) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Engine wiring for automation and memory: `engine.automation` (control-rate loop driving `LaneWriter`s inside the lookahead while playing, resetting them on stop/pause/end) and `engine.modulation` (a `ModMatrix` updated on every control tick, lazily started); a `SampleRetainer` per audio track (`retainSamples`, default on); `engine.addElementTrack`; `activateOutput()` now returns a promise that resolves once element tracks are unlocked; `Clock` gains `setTimeoutFn`/`clearTimeoutFn`.

- [#9](https://github.com/kieranklaassen/live-mix/pull/9) [`af45e84`](https://github.com/kieranklaassen/live-mix/commit/af45e84ae740044b571b1f3650445e59f5df2bf7) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Add the Faust toolchain and two stock Faust devices on the WASM device ABI (U22).

  - `scripts/build-faust.sh` builds a pinned Faust 2.88.0 (C++ backend only) from the release tarball and compiles `cpp/faust/*.dsp` to committed C++ (`cpp/faust/generated/`) and generated `ParamSpec` tables (`src/dsp/devices/faust/`); CI job `faust` regenerates and diffs them like the `wasm` job does for the artefacts.
  - `zita-rev1.wasm` (`re.zita_rev1_stereo`: pre-delay, crossover, low/mid decay, damping, mix) and `limiter-1176.wasm` (`co.limiter_1176_R4_stereo`: input gain, output gain) ship next to `dattorro.wasm`; `createZitaReverb`, `createLimiter1176`, their `*_DEVICE` definitions and `*_PARAMS` tables are exported from `@kieranklaassen/live-mix/dsp`.
  - Native and WASM harnesses cover the parameter contract, impulse/step behaviour, param ranges and stability. Integration notes and licence position in `docs/faust-devices.md`.

- [#6](https://github.com/kieranklaassen/live-mix/pull/6) [`e5c0c18`](https://github.com/kieranklaassen/live-mix/commit/e5c0c18925400fbd216922833755a19dbfe0724d) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Distribution moves to GitHub Packages (private): `publishConfig.registry` = `npm.pkg.github.com`, release workflow publishes with `GITHUB_TOKEN` and pushes a `next` snapshot when changesets are pending; the `github:` fallback and CI job authenticate with a token. `scripts/ci-local.sh` runs the whole CI matrix locally.

- [#12](https://github.com/kieranklaassen/live-mix/pull/12) [`746b693`](https://github.com/kieranklaassen/live-mix/commit/746b6933db5b9fc3369b3549238699d852209046) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `InstrumentTrack` + `engine.addInstrumentTrack`, the `NoteDevice` contract, `note-on`/`note-off` device messages (processor calls optional `device_note_on/off` exports), `WasmDevice.noteOn/noteOff/postMessage`, and a definition-level `processor: { name, url }` so an app can host an app-local worklet on the same ABI.

- [#15](https://github.com/kieranklaassen/live-mix/pull/15) [`1d74b33`](https://github.com/kieranklaassen/live-mix/commit/1d74b33d28ebadfc60e304e29a78ce17133db478) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `AudioTrack.fadeOutVoice` (unconditional fade for adapters that keep their own timeline); `ConvolverReverb` joins the device contract (clamped `wet`, `params` option, presets, `CONVOLVER_REVERB_DESCRIPTOR` in `NODE_DEVICES`); `EngineOptions.devices` and `engine.devices` (defaults to the shared registry).

- [#18](https://github.com/kieranklaassen/live-mix/pull/18) [`e5921bc`](https://github.com/kieranklaassen/live-mix/commit/e5921bc497e3f655e2bdf7e725d90dd33fb68a50) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `ChannelStrip` on every track (`AudioTrack`, `LiveInputTrack`, `InstrumentTrack`, `ReturnTrack`): input gain → inserts → `StereoPanner` pan → fader → mute/solo gate → destination, post-fader `sends`, every change a `setTargetAtTime` approach (5 ms). Strips create no nodes until first used, so Phase 0 node order is unchanged. `GroupTrack` + `engine.addGroup/group/hasGroup/groups/removeGroup`: a summing strip members route into (nesting, `add/remove`, loop check, dissolve re-routes members). `SoloInPlace` (`engine.solo`): solo-in-place across tracks, groups and returns — soloed strips heard through their normal routing, others ramped to silence, groups pass soloed members, returns solo-safe by default, mute wins.

- [#17](https://github.com/kieranklaassen/live-mix/pull/17) [`5593ba1`](https://github.com/kieranklaassen/live-mix/commit/5593ba16a701263af0244c21a4464c72eda81b05) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Audio-thread sidechain ducker (U17): `WorkletDucker` runs envelope detection and the gain inside an AudioWorklet (`dist/worklets/ducker.js`, two inputs: signal and key) with the Phase 0 defaults plus attack/hold/release, depth, key scale and gain time constant as device params; no main-thread timer or `setTargetAtTime` traffic. `engine.addDucker(bus, { mode: 'worklet' })` inserts it post-fader (opt-in; the legacy poll stays the default and unchanged), both implement the new `SidechainDucker` interface. dsp entry: `loadDuckerProcessor`, `createWorkletDucker`, `duckerProcessorUrl`, `ensureProcessor`. `DuckerKernel` exposes the DSP for offline rendering and tests.

- [#16](https://github.com/kieranklaassen/live-mix/pull/16) [`99708e0`](https://github.com/kieranklaassen/live-mix/commit/99708e08793702f7e84240de69d24dfb52b9a266) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `SampleStore` eviction (U18, R34): an LRU byte budget (`budgetBytes`, default unbounded), `pin`/`unpin`, counted holds via `retain(id)`, `evictOnRelease`, `evict()`, `onEvict`, `metrics`, `bytes`, `peek`/`touch`/`ids`, `bytesOfBuffer`, and `LoadedSample.kind: 'buffer'`/`bytes`. `SampleRetainer`: a Schedulable that follows a track's preload window and holds each upcoming clip's sample until the clip has ended. `ElementSource` (HTMLMediaElement + MediaElementAudioSourceNode, `prime`/`unlock`/`play`) and `ElementTrack`, which plays element sources with `AudioTrack`'s envelope events and Schedulable contract, with documented timing differences; `ClipSource = LoadedSample | ElementSource`. Testing: `MockMediaElement`, and `createMediaElementSource` rejects a second node per element as browsers do.

- [#14](https://github.com/kieranklaassen/live-mix/pull/14) [`2f5a211`](https://github.com/kieranklaassen/live-mix/commit/2f5a211e251be1b32c647c006a705bf6d32c62b9) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Add automation lanes and modulators (U19): `ParamLane` breakpoints with step, linear,
  exponential and smooth curves evaluated offline (`valueAt`, `render`); `LaneWriter`, which
  writes a lane ahead into an AudioParam inside the scheduler window, follows loops, and
  yields to a live override with cancel-and-hold (Firefox fallback included); the modulation
  sources `Lfo` (free-running, Tides' breathing law `1 − depth·(1 − breathMod)`),
  `ExternalPhase` (breath phase), `EnvelopeFollower`, `Random` (seeded sample-and-hold) and
  `Macro`; and `ModMatrix`, which routes sources onto any AudioParam or device parameter with
  depth and polarity as click-free ramps.

- [#1](https://github.com/kieranklaassen/live-mix/pull/1) [`a86aeaf`](https://github.com/kieranklaassen/live-mix/commit/a86aeaf9e687010fc5e226b454ab08f356f7ee72) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `./testing`: complete the recorded-AudioParam harness — `createMockContext()`, `advance()`, `configureMocks({ spy, advanceTimers })` for runner integration, and mocks for compressor, delay, oscillator, media-element source and worklet message ports.

- [#2](https://github.com/kieranklaassen/live-mix/pull/2) [`ba23184`](https://github.com/kieranklaassen/live-mix/commit/ba231842681a6deab1be5d9d8b4c17d814ebccfe) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Add the clip primitives (U3): the seconds-first `Clip` record, `fadeGain` and the
  equal-power `equalPowerFadeIn`/`equalPowerFadeOut` curves, `computePeaks`/`slicePeaks`
  waveform peaks, and the pure `clipsInWindow` lookahead window — ported from
  ambient-live and Breathwork Live with their tests.

- [#7](https://github.com/kieranklaassen/live-mix/pull/7) [`0d20395`](https://github.com/kieranklaassen/live-mix/commit/0d20395f48d6e0c2d0f63187a6335b89b1ae24a5) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Add the transport and scheduler (U4): `Transport` (play, pause, stop with fade, seek,
  loop with numbered passes, position derived from an anchor on the audio clock),
  `Scheduler` (one lookahead timer over `Schedulable`s with per-schedulable
  `lookaheadSec`, idempotent `clipId:iteration:startSec` keys, and catch-up from the
  anchor after a throttled timer), plus `positionFromAnchor`, `startsInWindow`,
  `scheduleKey`, `wrapPosition` and `isLooping` — ported from ambient-live's
  `use-clip-transport` with parity tests against it and against Breathwork Live's
  `MusicEngine` handoff rule.

- [#10](https://github.com/kieranklaassen/live-mix/pull/10) [`e0f8a9a`](https://github.com/kieranklaassen/live-mix/commit/e0f8a9a2e37170500c9894b2cd2f279a32ae9f92) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `SampleStore` (fetch/decode cached by id, optional peaks) and `AudioTrack` clip playback with both envelope families verbatim — ambient-live's linear late-join voices and Breathwork Live's equal-power `setValueCurveAtTime` voices with the ±12 dB trim — plus `ClipList`, playback/preload Schedulables for the engine `Scheduler`, `fadeOut`/`stop`/`stopPending`/`stopAll`, `engine.addAudioTrack`, `engine.samples`, `engine.stop({ fadeSec })`.

- [#8](https://github.com/kieranklaassen/live-mix/pull/8) [`c08b305`](https://github.com/kieranklaassen/live-mix/commit/c08b305b34b212bdbd7fee3a2d77b24963974aaa) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - Core spine: `createEngine`/`Engine` (adopts a context, owns `OutputRouter`, `MasterBus`, named `Bus`es, the `Transport` and `Scheduler`, and an injectable clock/timers), `OutputRouter` with iOS element mode + `MediaSession` (lifted from Breathwork Live), `Bus`/`MasterBus` with post-fader inserts, `Meter`. `Scheduler` accepts injectable `setIntervalFn`/`clearIntervalFn`.

- [#11](https://github.com/kieranklaassen/live-mix/pull/11) [`2fc43ef`](https://github.com/kieranklaassen/live-mix/commit/2fc43eff7bbc7cf7293ac5a6fd3989406f0e8864) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `LiveInputTrack` (MediaStream or node, dry gain per attach, sends re-wired on re-attach, `onAttach` hook), `ReturnTrack` + `SendList`, `ConvolverReverb` with Breathwork Live's generated hall IR, main-thread `Ducker` with the identical envelope follower and `setTargetAtTime` writes; `engine.addLiveInputTrack/addReturnTrack/addDucker`, `engine.stop()` stops duckers.

- [#3](https://github.com/kieranklaassen/live-mix/pull/3) [`badbf28`](https://github.com/kieranklaassen/live-mix/commit/badbf285e9ac2f5fec286c8c2fa487b76e051844) Thanks [@kieranklaassen](https://github.com/kieranklaassen)! - `./dsp`: main-thread `WasmDevice` host (`WasmDevice.create`, `defineWasmDevice`) with module compiled once per page and the processor loaded once per context; lazy asset resolution with `{ processorUrl, wasm }` overrides; in-thread click-free `bypass`; `Device` contract and `ParamSpec` in core; `createDattorroReverb(ctx, options)`.
