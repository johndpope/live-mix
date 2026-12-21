# Music and sound effects without a browser

A piece of music or a sound effect goes in as one JSON document. A finished WAV
file comes out, with a picture of it and a report of what was measured. Beside a
piece lies a MIDI file with its notes. No browser takes part: the engine that plays
in a page runs in Node here, on an audio context of its own.

It is asked from a terminal, from code, or by a language model through a server
of tools. This page has the program, the code, the list of tools and the folder
that what is made is kept in. Beside it stand:

- [Pieces](./pieces.md): everything that can be written in a piece.
- [Sound recipes](./sound-recipes.md): everything that can be written in a sound effect.
- [A person's own sounds](./sound-library.md): folders of recordings, and how they are played.
- [The sound of a game](./game-audio.md): banks, and the engine that plays them.
- [The command line and the MCP server](./mcp.md): every option, and how a client starts it.
- [The report, and how far it can be believed](./report.md): what is told of a finished piece, beside what, and what comes of a person's answer to it.

## What it is, and what it is not

It is an offline renderer. It takes the same devices, the same instruments and
the same mixer that a page plays through ([Render](./concepts/render.md)), and
writes files. It needs Node 22 or later and nothing else. One other program
helps where it is there: ffmpeg unpacks MP3, AAC and OGG files of a person's own.
On a Mac without it `afconvert`, which every Mac has, unpacks all of these but OGG.

It plays nothing aloud, takes no live input and hosts no plug-ins. It does not
hear what it makes either: it measures it, and says so under every report.

## Install it

In a folder of its own:

```sh
mkdir live-mix-program && cd live-mix-program
npm init -y && npm pkg set type=module
npm install --allow-git=root github:kieranklaassen/live-mix
export PATH="$PWD/node_modules/.bin:$PATH"
live-mix --version
```

The last line prints the version and which build of it this is, as `0.2.1+1a2b3c4d`. The
third one fetches the repository and builds the package on the spot, which takes a
minute or two and 2 GB of memory. npm 12 takes a package from a repository only when it
is told to, as `--allow-git=root` does. It may warn at the end that a script of the
package was blocked: that script has run by then.

A release from npm comes built, so `npm install @kieranklaassen/live-mix@latest` in place
of the third line needs neither the wait nor the 2 GB, from the first release on.
`npx live-mix`, without the scope, would ask npm for a name that is not this program's.

`export PATH` holds for the terminal it is typed in. Without it the program is
`./node_modules/.bin/live-mix`.

The third line again, in the same folder, brings the newest. `live-mix sound-folders`
says then whether a folder of yours is to be read again. In a project whose
`package.json` names one commit npm 12 refuses that line: write the new commit into it,
as `github:kieranklaassen/live-mix#<sha>`.

The command works in any folder. A program of your own that imports the package
finds it only from inside this folder, or from another one that it is installed in.

## A first piece, in three commands

Look for a sound, make a piece, change it. The first asks for an electric piano
in plain words:

```sh
live-mix find-sounds text="soft electric piano" kind=instrument limit=4
```

```
What comes with Live Mix:
- tine-piano with the preset "Soft suitcase": instrument (keys), C1 to C8
- ember-tine-keys: instrument (keys), C1 to C8. A sine with a triangle an octave up and a quick filter bark, fading while held, panned gently from side to side.
- tines-over-felt: instrument (keys), C1 to C8. A clean electric piano that opens up the harder it is struck, with a felt piano quietly under every note, in a small room.
- tine-piano with the preset "Dark felt": instrument (keys), C1 to C7

None of the person's own sounds are in the library yet. add_sounds takes a folder of them.

A part plays one with {"sound":"tine-piano","preset":"Soft suitcase"}. describe_sounds has all that is known of any.
```

The second makes a piece out of a file. A file behind the command holds all its
arguments, so the piece in it stands under `"piece"`. This one has two sections of
four bars and four parts. Its `mix` names one of the
[five ready chains](./pieces.md#a-chain-by-name) that finish a whole piece. Save it
as `first-light.json`:

<!-- example: examples/headless/first-light.json -->

```json
{
  "piece": {
    "title": "First light",
    "tempo": 76,
    "key": "G major",
    "parts": {
      "tune": { "sound": "felt-piano", "role": "lead", "send": { "hall": -12 } },
      "keys": { "sound": "tine-piano", "preset": "Soft suitcase", "send": { "hall": -16 } },
      "bass": { "sound": "string-bass" },
      "drums": { "sound": "drum-kit", "preset": "Brushed", "send": { "hall": -20 } }
    },
    "spaces": { "hall": { "device": "hall-reverb" } },
    "sections": {
      "A": {
        "bars": 4,
        "chords": "Gmaj9 | Em9 | Cmaj7 | D9sus4",
        "play": {
          "tune": "r:1 B4:.5 D5:.5 F#5:1.5 E5:.5 | D5:2 r:.5 B4:.5 G4:1 | r:1 E4:.5 G4:.5 B4:1.5 A4:.5 | A4:3 r:1",
          "bass": { "follow": "bass" }
        }
      },
      "B": {
        "like": "A",
        "play": {
          "keys": { "follow": "chords" },
          "drums": {
            "steps": {
              "kick": "x... .... ..x. ....",
              "brush": ".... x... .... x...",
              "hat": "..x. ..x. ..x. ..x."
            }
          }
        }
      }
    },
    "form": "A B",
    "mix": { "preset": "Breaks with strings" }
  }
}
```

```sh
live-mix make-music first-light.json
```

```
first-light@1 is made.
file: /home/you/songs/live-mix/first-light/first-light@1.wav
midi: /home/you/songs/live-mix/first-light/first-light@1.mid
picture: /home/you/songs/live-mix/first-light/first-light@1.png

filled in or mended:
- mix.preset: the chain "Breaks with strings" is on, and is kept as what it stands for: {"loudness":-14,"peak":-1,"into":-20,"effects":[{"device":"ambient-eq","params":{"lowCut":28,"low":2,"body":-2.5,"presence":-3,"air":1.5,"clear":0}},{"device":"compressor","params":{"threshold":-18,"ratio":2,"attack":0.03,"release":0.15,"knee":10}},{"device":"tape","preset":"Mastering deck","params":{"drive":0.3,"hiss":0,"tone":0.65}},{"device":"stereo-widener","params":{"width":0.5}},{"device":"saturator","params":{"curve":"Hard","driveDb":9,"outputDb":-9}}]}. A change sets one of its knobs to another value by its name: {"mix": {"moves": {"ambient-eq.air": …}}}
- sections.B.play.drums.steps: 1 bar of kick, brush and hat repeats to fill 4

First light: no problem found. 26.3 s, 8 bars, 76 BPM, G major

whole: -14.0 LUFS (asked -14), peak -1.7 dBTP, peaks held down: none, range 5.0 LU, sides 17.7 dB under the middle
mix: the chain "Breaks with strings"
balance, in dB beside an even mix that is as loud: sub -4.2, bass +2.3, low mids +3.2, mids -1.0, upper mids -9.9, highs -9.6, air -13.2

section | bars | starts | LUFS | notes a bar | plays
A | 4 | bar 1 (0:00) | -15.6 | 4.0 | tune and bass
B | 4 | bar 5 (0:13) | -13.1 | 16 | all

part | sound | role | LUFS | heard | notes | what | bars
tune | felt-piano: Felt | lead | -17.9 | clear | 24 | E4 to F#5 | 8, 4 different
keys | tine-piano: Soft suitcase | chords | -22.5 | clear | 16 | E3 to C5 | 4, 4 different
bass | string-bass: Warm fingers | bass | -18.1 | clear | 8 | E1 to D2 | 8, 4 different
drums | drum-kit: Brushed | drums | -15.0 | clear | 32 | kick, brush and closed hat | 4, all alike

each part in each section, in dB beside the whole of it:
part | A | B
tune | -2 | -5
keys | . | -9
bass | -2 | -5
drums | . | -2

notes heard, in % of the time: C 24, D 34, E 49, F# 20, G 52, A 21, B 32

worth a look (wet and narrow):
- its rooms ring on into the next note: half a second after one they are still 26 dB under what is played by then, and 27.5 dB under leaves it alone. Most of it is "tune" in "hall": {"spaces":{"hall":{"params":{"lowDecay":2.4,"midDecay":1.7}}}} is short enough
- the sides lie 17.7 dB under the middle, where they are hardly heard: "pan" moves parts aside, and a space opens it

Nobody looked at its timing, its parts in mono or the tuning of its drums and hits.
This was measured, and nobody has heard it. Ask the person to listen, and say what is above.
A change to it is sent as {"from": "first-light@1", "change": {…}}.
```

The places of files are shortened on this page. All else is as it was printed. `midi` is a
file with the notes of the piece, for a person to open in the program they write music with.

The third takes up the first remark. The second is 1.5 dB over its limit, and
a long room can be meant, so it is left as it is. The change moves two parts aside, and
turns one setting of the chain by its name: how wide the whole is. A change names only
what is different:

```sh
live-mix make-music from=first-light change='{"parts":{"tune":{"pan":-0.3},"keys":{"pan":0.4}},"mix":{"moves":{"stereo-widener.width":0.56}}}'
```

It answers with a report of the same kind. Among the lines that differ are these:

```
first-light@2 is made.

whole: -14.0 LUFS (asked -14), peak -1.4 dBTP, peaks held down: none, range 4.9 LU, sides 15.6 dB under the middle
mix: the chain "Breaks with strings", with stereo-widener.width at 0.56 (0.5 in the chain)

since first-light@1: moves now: "mix.stereo-widener.width" (over the whole piece); also changed: "tune" (pan) and "keys" (pan); its sides +2.1 dB; no longer worth a look: narrow; no other figure moved by much
```

`first-light@1` is still there. Listen to both: that is the part no report does.

## The same from code

Save this as `first-piece.ts` in the folder the package is installed in, with
`first-light.json` beside it:

<!-- example: examples/headless/first-piece.ts -->

```ts
// A written piece made into a WAV file by a program: checked, rendered on every
// core, measured, and written with its picture and its notes beside it.
//
//   node first-piece.ts first-light.json

import { readFile, writeFile } from 'node:fs/promises'

import { encodeWav } from '@kieranklaassen/live-mix'
import {
  checkPiece,
  issueLine,
  midiOf,
  renderPiece,
  reportPiece,
  reportText,
  sheetOf,
} from '@kieranklaassen/live-mix/headless'
import { Pool } from '@kieranklaassen/live-mix/node'

const [, , file = 'first-light.json'] = process.argv
const { piece: written } = JSON.parse(await readFile(file, 'utf8'))

// Every mistake at once, each with its place. `document` is the piece as it is to be kept.
const { piece, document, issues } = await checkPiece(written)
for (const issue of issues) console.log(`${issue.kind}: ${issueLine(issue)}`)
if (!piece || !document) throw new Error('Nothing was made. Put right what is wrong first.')

// One thread for each core. Without `workers` everything happens on this one.
const pool = new Pool()
try {
  const rendered = await renderPiece(piece, {
    workers: pool,
    onProgress: ({ done }) => console.error(`${Math.round(done * 100)}%`),
  })
  const { report, picture } = await reportPiece(rendered, document, { workers: pool })

  // The dither is drawn from a seed, so the same piece gives the same bytes.
  const wav = encodeWav(rendered.audio, { bitDepth: 24, dither: { seed: 1 } })
  await writeFile('first-light.wav', new Uint8Array(wav))
  await writeFile('first-light.png', await picture())
  // Its notes as a MIDI file, for a program that music is written with.
  await writeFile('first-light.mid', midiOf(await sheetOf(piece, { workers: pool })))
  console.log(reportText(report))
} finally {
  await pool.close()
}
```

`node first-piece.ts first-light.json` runs it there, as `node` runs the other
programs on this page: Node 22 has taken a `.ts` file as it stands since 22.18. The
WAV file and the MIDI file it writes hold the same bytes as those of the command above.

| Function                                          | What it takes and gives                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `checkPiece(written, options?)`                   | Any JSON value, read as a piece. Gives `{ piece, document, issues }`. An issue is `wrong`, which stops the work and leaves `piece` null, or `mended`, which was taken in the one way it could be meant. One of those that is `usual` as well says only that a text comes again to fill its section. `finder` in the options says where a part's `sound` is looked for: what ships, unless given |
| `issueLine(issue)`                                | One issue as a line, with its place in the document, its bar and the nearest names                                                                                                                                                                                                                                                                                                              |
| `changePiece(document, change)`                   | `{ document, issues }`: a document with a change merged into it, by names, and what went because of that. `null` takes a field away. The new `document` goes to `checkPiece`                                                                                                                                                                                                                    |
| `renderPiece(piece, options?)`                    | The sound: `audio` (planar samples, `sampleRate`), `loudness`, `peak`, `gainDb` (what it was turned up by), `heldDb` (how far peaks were held), `liftLostDb` (how much lift that took), `up` (its gain into the effects of its mix: 1 unless that says `into`), and what it was made of in `prepared` and `parts`                                                                               |
| `reportPiece(rendered, document, options?)`       | `{ report, picture }`. The report is JSON, and `picture()` draws a PNG file                                                                                                                                                                                                                                                                                                                     |
| `reportText(report, options?)`                    | A report as the text above. With `since` or `beside`, `{ name, changes }`, it says what is different from another one. With `kept` it says that what it only names stands whole in the `.json` beside the file. With `allUnseen` it names all that nobody looked at, as it does by itself of a piece without `since`. `cutFrom` is the report on all of a piece, for one on a stretch of it     |
| `compareReports(before, after, how?, documents?)` | Those `changes`, in words. `how` is `'beside'` where `after` was not made from `before`: then it tells what is there alone and here alone. With `documents`, `[before, after]`, it names all that is another in what was written, and says where nothing is. Without them it goes by the two reports. After them, `{ said, parts }` tells of what plays another recording under the same name   |
| `sheetOf(piece, options?)`                        | The notes of a piece, with nothing rendered: what is written, what a part makes of the chords it follows, and what was read in each recording, each with its beat, its second, its pitch and how sure it is. A few keys of each instrument are struck and heard for it. `workers`, `held` and `signal` are those of `renderPiece`                                                               |
| `sheetOfRecording(recording, options?)`           | `{ sheet, playing, grid }`: the same of one recording, `{ id, title, audio }`, with `loop` where its length in beats is known                                                                                                                                                                                                                                                                   |
| `sheetText(sheet, options?)`, `midiOf(sheet)`     | A sheet as text, of one `part` or one `section` where it is told so, and as the bytes of a MIDI file                                                                                                                                                                                                                                                                                            |
| `outlinePiece(piece)`, `outlineText(outline)`     | What a piece comes to with nothing rendered: its bars, seconds, sections and parts                                                                                                                                                                                                                                                                                                              |
| `encodeWav(audio, options)`                       | From the main entry. `bitDepth` 16, 24 or 32 (16 unless given), and `dither: { seed }`, which gives the same bytes every time                                                                                                                                                                                                                                                                   |

The options of `renderPiece`:

| Option       | Default             | What it does                                                                                                                                                                                                                                                                                             |
| ------------ | ------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `workers`    | `inline`            | Who makes the parts. `inline` is the thread that calls. A `Pool` of `./node` has threads                                                                                                                                                                                                                 |
| `held`       | a new `HeldRenders` | What was rendered before and is held for the next piece, or for the [next round of a game](./game-audio.md#a-second-round). Hand the same one to every call, and a change renders only what it changed. `new HeldRenders(bytes)` holds 1 GB unless told otherwise, which is about 45 minutes of one part |
| `sampleRate` | 48,000              | Of the piece, in Hz                                                                                                                                                                                                                                                                                      |
| `onProgress` | none                | Hears `{ done, parts, of }`: 0 to 1, and how many of the parts are made                                                                                                                                                                                                                                  |
| `signal`     | none                | An `AbortSignal` that ends it                                                                                                                                                                                                                                                                            |
| `sliceMs`    | 12                  | How often a thread that renders is given back, in ms. What is worked out of a whole part once it is rendered, and of the whole mix, is not cut up and holds it for longer. 0 renders in one go                                                                                                           |
| `onlySound`  | `false`             | Set for a piece of which nobody asks a report. What its effects over the whole give back is not tried then, which can take longer than those effects do, and no space is knocked on. `reportPiece` raises an error for one made so that has such effects or sends a part to a space                      |

`new Pool({ threads, idleMs, script })` starts a thread when there is work for
one, up to one for each core (`threads`), and ends one that had nothing to do for
30 s (`idleMs`). `script` is what a thread runs, for a bundle that has the file in
another place. `threads` is 1 or more, and anything less raises a `RangeError`.
`await pool.close()` ends them all.

Import `@kieranklaassen/live-mix/node` in Node even where nothing of it is
called. The engine loads its WebAssembly modules with `fetch`, and that import
has it read them from the disk. Without it a render ends with `fetch failed`.

### A sound effect

<!-- example: examples/headless/sound-effect.ts -->

```ts
// Sound effects out of recipes: three doors that creak, no two alike, and a
// heavier one made by changing the recipe they came from.

import { writeFile } from 'node:fs/promises'

import { encodeWav } from '@kieranklaassen/live-mix'
import {
  issueLine,
  readRecipe,
  recipeNamed,
  renderSound,
  reportSound,
  reportText,
} from '@kieranklaassen/live-mix/headless'
import '@kieranklaassen/live-mix/node'

const creak = recipeNamed('door-creak')
if (!creak) throw new Error('There is no such recipe.')

// 0 is the recipe as it is written, and every number after it is another door.
for (const variation of [0, 1, 2]) {
  const audio = await renderSound(creak.recipe, { variation })
  await writeFile(`door-${variation}.wav`, new Uint8Array(encodeWav(audio, { bitDepth: 24 })))
}

// A recipe is plain data. This one says only what is different from the one in `from`.
const { value: heavy, issues } = readRecipe({
  from: 'door-creak',
  title: 'Heavy door',
  seconds: 3,
  space: 'stone cellar',
})
if (!heavy) throw new Error(issues.map(issueLine).join('\n'))
const audio = await renderSound(heavy)
await writeFile('heavy-door.wav', new Uint8Array(encodeWav(audio, { bitDepth: 24 })))
const { report } = await reportSound(heavy.title, { audio })
console.log(reportText(report))
```

`RECIPES` holds all that ship, each with its `id`, its `family` and its
`recipe`. `renderSound(recipe, options?)` takes `variation` (0), `first`, the
first of the variations where it is rendered already, to whose loudness a later
one is brought, `sampleRate` (48,000, from 8,000 to 192,000), `signal`,
`sliceMs`, and `sounds`, a function that gives the samples behind the name in a
`recorded` layer.

### A score

A [score](./score.md) is the document an app plays, and it renders with no page
as well. `renderPiece` gives none: a piece is made into scores on its way to sound,
and they are not handed out. `bounceScore` makes the mix of a score. The sounds of its
clips are handed in through `sources`, since the `url` of a source is not loaded here.
`decodeWav` of the main entry reads one from a WAV file:
`decodeWav(new Uint8Array(await readFile('low.wav')).buffer)`.

<!-- example: examples/headless/score.ts -->

```ts
// A score rendered with no page: the document an app would play, with a sound
// for its clips made on the spot, written as a WAV file.

import { writeFile } from 'node:fs/promises'

import {
  createScore,
  defaultStrip,
  encodeWav,
  masterDestination,
  type PlanarAudio,
} from '@kieranklaassen/live-mix'
import { bounceScore } from '@kieranklaassen/live-mix/headless'
import '@kieranklaassen/live-mix/node'

const RATE = 48_000

/** Two seconds of a tone that dies away. */
function tone(hz: number): PlanarAudio {
  const wave = Float32Array.from({ length: 2 * RATE }, (_, i) => {
    return 0.4 * Math.exp(-i / (0.4 * RATE)) * Math.sin((2 * Math.PI * hz * i) / RATE)
  })
  return { channels: [wave], sampleRate: RATE }
}
const sounds: Record<string, PlanarAudio> = { low: tone(220), high: tone(330) }

const score = createScore({ id: 'two-tones', name: 'Two tones' })
score.sources = Object.keys(sounds).map((id) => ({ id }))
score.returns = [
  {
    id: 'hall',
    name: 'Hall',
    destination: masterDestination(),
    strip: defaultStrip(),
    device: { id: 'hall-1', deviceId: 'hall-reverb', params: {}, bypass: false },
  },
]
score.tracks = [
  {
    kind: 'audio',
    id: 'tones',
    name: 'Tones',
    destination: masterDestination(),
    strip: defaultStrip({ sends: [{ target: 'hall', level: 0.4 }] }),
    clips: ['low', 'high', 'low'].map((sourceId, index) => ({
      id: `clip-${index}`,
      sourceId,
      startSec: index * 1.5,
      offsetSec: 0,
      durationSec: 2,
      fadeInSec: 0,
      fadeOutSec: 0.1,
      fadeCurve: 'linear',
      gainDb: 0,
    })),
  },
]

const audio = await bounceScore(score, { durationSec: 7, sources: ({ id }) => sounds[id] })
await writeFile('two-tones.wav', new Uint8Array(encodeWav(audio, { bitDepth: 24 })))
```

| Option                                  | Default               | What it does                                                                                                                                              |
| --------------------------------------- | --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `durationSec`                           | needed                | How much of the score is rendered                                                                                                                         |
| `sampleRate`                            | 48,000                | In Hz                                                                                                                                                     |
| `sources`                               | none                  | The samples behind a source. A source with neither samples nor a `url` is silent, and one that has a `url` alone ends the bounce with `NotSupportedError` |
| `seed`                                  | 0                     | What chance is drawn from                                                                                                                                 |
| `devices`                               | `seededDevices(seed)` | Where devices come from: every one that ships                                                                                                             |
| `sliceMs`, `signal`, `onProgress(done)` | 12, none, none        | As above. `done` goes from 0 to 1                                                                                                                         |

A bounce brings what comes back from a return in time with the track it was
sent from. A page gets the same mix from `renderScore` with
`alignLatency: { sends: true }`, which is off there unless it is asked for.

`renderOffline` renders without a browser itself, given
`createContext: headlessContext()`. `renderScore` does so too, with
`renderer: { devices: seededDevices(0), resolveSource }` beside it: the devices that
ship, and a function that gives an `AudioBuffer` for each source.
`new HeadlessContext({ numberOfChannels, length, sampleRate })` is the context under
all of it: an offline context for code of your own, with the nodes that the engine
makes. [`renderPatch`](./factory.md#rendering-without-an-audio-context) of `./dsp`
renders one instrument with its effects.

### The tools as functions

<!-- example: examples/headless/tools.ts -->

```ts
// The tools as functions of a program: the same calls as from a terminal, with
// the same words in answer.

import { homedir } from 'node:os'
import { join } from 'node:path'

import { callTool, HEADLESS_TOOLS } from '@kieranklaassen/live-mix/headless'
import { nodeHost } from '@kieranklaassen/live-mix/node'

// What is made is kept under `out`. A call waits for as long as its work takes.
const host = await nodeHost({ out: join(homedir(), 'live-mix'), waitMs: Infinity })

async function call(name: string, sent: Record<string, unknown>) {
  const tool = HEADLESS_TOOLS.find((each) => each.name === name)
  if (!tool) throw new Error(`There is no tool called ${name}.`)
  const answer = await callTool(tool, sent, host, {
    onProgress: (done, said) => console.error(`${Math.round(done * 100)}%  ${said}`),
  })
  // A call that did not do what was asked says why, and what to send instead.
  if (answer.failed) throw new Error(answer.text)
  return answer
}

try {
  const found = await call('find_sounds', { text: 'frozen lake', kind: 'recipe', limit: 1 })
  console.log(found.text)
  const made = await call('make_sound', { from: 'ice-lake', change: { seconds: 6 } })
  console.log(made.text)
  // The same for a program: its name, where its files are, and all that was measured.
  console.log(made.data?.name, made.data?.files)
} finally {
  await host.close()
}
```

`callTool(tool, sent, host, { signal, onProgress, onKept })` rejects only when `signal`
ended the call. Whatever else goes wrong is an answer with `failed: true` and a
text that says what to send instead. `data` is the same for a program: the name,
the files and the whole report of what was made. `onKept` hears under which name
what was sent is kept as a draft, before anything is made of it. Where the making of
it fails after that, the answer names it too.

`nodeHost(options)` is what the tools stand on at a computer:

| Option   | Default                          | What it does                                                                                   |
| -------- | -------------------------------- | ---------------------------------------------------------------------------------------------- |
| `out`    | needed                           | The folder that what is made is kept in                                                        |
| `waitMs` | 40,000                           | How long a call waits for its work before it answers how far it is. `Infinity` for no limit    |
| `home`   | `LIVE_MIX_HOME` or `~/.live-mix` | Where the library of a person's own sounds is kept, and the [records](#what-is-kept-and-where) |
| `ffmpeg` | looked for                       | The whole path of ffmpeg, or `null` to start no other program                                  |
| `pool`   | one thread for each core         | The options of its `Pool`                                                                      |
| `cwd`    | the folder it was started in     | Where the place of a file starts from that is not written in full                              |

It starts no thread, makes no folder and opens no library before one is needed.
`await host.close()` ends what goes on. In a page there is no such host. One of
your own takes `workers: inline`, `held: new HeldRenders()`, `works: memoryWorks()`,
which keeps what is made in memory, and `making: new Making()`. With
`records: memoryRecords()` it also keeps profiles, what a person said and what they
turned down, for as long as it runs. Without it `make_profile` and `keep_verdict`
answer that nothing can be kept there. What keeps them in a place of your own is of the
type `Records`. Its `all` leaves out what it cannot read and tells the function that it may
be handed of each, so that an answer can say what does not count. What it tells is an
`Unread`: the `path` where the record lies, and `why` it cannot be read, which is `newer`
where a later live-mix wrote it, `broken` where it was cut off or is no record, and `closed`
where the program may not open it. `where` can be left out. It gives the path of a record by
its kind and its name. With it an answer knows which record it is that cannot be read, and
says nothing of one that counts all the same, such as a rejection that the library has too.
`list` can be left out as well. It names each record of a kind without a look into it, so
that `keep_verdict` reads all that was said before once and not twice. Where other programs
keep theirs there too, give it `alone`: it does what it is handed while no other program is at
the same, so that nothing is lost of a record that is read, changed and kept again, and what
comes twice is kept once.

A `library` of your own is of the type `ToolLibrary`. It can do without `roots`, which
gives its folders with no count of what is in them, without `rejected`, which tells what
it keeps as turned down, without `allowed`, which tells what a person said can be used
and keeps that from going with an instrument that a model turns down, and without
`known`, which gives the id of the sound at a place, so that what is cut out of a
recording goes with it where that is turned down.
`bake_game_audio` writes files, so it needs `games`, of the type `Games`: a folder for
each game, which reads files, writes them and takes them away, and what packs sound.
Without it that tool answers that nothing is written to a disk there. A rehearsal goes
without.

## Three ways in, one list of tools

| Way in                   | How a tool is called                                 | Page               |
| ------------------------ | ---------------------------------------------------- | ------------------ |
| A terminal               | `live-mix make-music first-light.json`               | [mcp.md](./mcp.md) |
| Code                     | `callTool(tool, sent, host)` out of `HEADLESS_TOOLS` | above              |
| A client of the protocol | `tools/call` with the name `make_music`              | [mcp.md](./mcp.md) |

All three run the same tools and answer with the same words. The names have
underscores in code and over the protocol. In a terminal dashes do as well.

| Tool                  | What it does                                              | What it touches                                                                                                                                                                                       |
| --------------------- | --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `music_guide`         | Tells how it is done, page by page. The one to begin with | Reads its own pages. Changes nothing                                                                                                                                                                  |
| `find_sounds`         | Finds sounds by ordinary words                            | Reads. Changes nothing                                                                                                                                                                                |
| `sound_folders`       | Tells what is in the person's own folders                 | Reads. Changes nothing                                                                                                                                                                                |
| `describe_sounds`     | Tells all that is known of up to six sounds               | Reads. Changes nothing                                                                                                                                                                                |
| `try_sounds`          | Plays up to six sounds through one passage, in one file   | Reads files that the call names. Writes to the output folder                                                                                                                                          |
| `add_sounds`          | Takes a folder of sounds into the library                 | Reads the folder that the call names. Writes the library's own files                                                                                                                                  |
| `fetch_sounds`        | Gets a sound or a library from a link                     | Goes to the network. Writes what it fetched under the output folder, and the library's own files                                                                                                      |
| `label_sound`         | Says what a sound is, where the library has it wrong      | Writes the library's own files, and to the records where an instrument is turned down or something is offered again                                                                                   |
| `make_instrument`     | Makes an instrument or a kit of recordings                | Reads recordings of the library. Writes files of the library's own                                                                                                                                    |
| `make_music`          | Makes a piece                                             | Reads files that the piece names. Writes to the output folder, and to the records which recordings it goes by                                                                                         |
| `make_sound`          | Makes a sound effect                                      | Reads files that the recipe names. Writes to the output folder                                                                                                                                        |
| `rehearse_game_audio` | Plays the sound of a game before there is a game          | Reads files that the bank names. Writes to the output folder                                                                                                                                          |
| `bake_game_audio`     | Makes the files that a game ships                         | Reads files that the bank names. Writes to `game_audio` in the output folder, where it brings up to date what it made before. With `tidy` it takes away what it made there and nothing plays any more |
| `measure_audio`       | Measures a sound that is there already                    | Reads a file that the call names. Keeps nothing of it                                                                                                                                                 |
| `read_notes`          | Reads the notes of a piece, a sound or a file             | Reads a file that the call names. Writes a MIDI file to the output folder                                                                                                                             |
| `make_profile`        | Measures recordings, for a piece to be read beside        | Reads files that the call names, or that lie in a folder it names. Writes figures of them to the records, and deletes them there                                                                      |
| `make_reel`           | Cuts out the seconds that a report is in doubt about      | Reads a file that the call names. Writes to the output folder, and what each place of it is to the records                                                                                            |
| `keep_verdict`        | Keeps what a person said of what they heard               | Writes to the records, and to the library's own files where a sound of it is rejected or offered again                                                                                                |

A tool says which of these it does in its `reach`: `read`, `write`, `open` (it
also reads a place on the computer that the call names) or `reach` (it goes to
the network). No tool changes or deletes a file that it did not make. The records are
[kept apart](#what-is-kept-and-where) from the output folder.

Arguments that a tool does not have are refused, with the nearest one it does
have. `live-mix help make-music` prints what a tool does and takes.

What a person calls something that was made for them is often not its name: they
speak of "the foggy one". No tool takes that for the thing itself. The answer says that
there is nothing of that name, and names three things at most that were made here and
have a word of it in their title, a piece before its reels and trials, and each with its
newest version where it has several: `foggy-pier@12`, `reel-of-foggy-pier`. What is
only spelled like it comes behind them. Where nothing is like it in either way, the answer
names some of what there is, and calls none of that the nearest: `There is: long-road.`

### `music_guide`

| Input of `music_guide` | What it is                                                                        |
| ---------------------- | --------------------------------------------------------------------------------- |
| `topic`                | The page to read. The first page is answered without it, and names all the others |

### `make_music` and `make_sound`

| Input of `make_music` and `make_sound` | What it is                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `piece`, `sound`                       | A whole new document: `piece` for `make_music`, `sound` for `make_sound`. It is kept under its `title`                                                                                                                                                                                                                                              |
| `from`                                 | The name of one that was made. For `make_sound` also the id of a recipe that ships                                                                                                                                                                                                                                                                  |
| `change`                               | What is different from the one in `from`. `null` takes a field away. All that is made stays, and the change is the next version                                                                                                                                                                                                                     |
| `check`                                | `true` tells what is wrong and what it comes to, and makes nothing. Of a piece it also tells [which notes do not go together](./report.md#whether-the-notes-go-together). What was checked is kept as a draft. Beside the name of one that is made and no change, its document is checked anew by what the program knows today, and nothing is kept |
| `picture`                              | `true` sends the picture with the answer, to a client that shows pictures. A terminal shows none. It is kept beside the sound in any case                                                                                                                                                                                                           |
| `stop`                                 | `true` ends the making of the one in `from`                                                                                                                                                                                                                                                                                                         |
| `profile`                              | For `make_music`. The name of recordings that `make_profile` measured: the report says how the piece lies [beside them](./report.md#beside-recordings) and not beside an even mix, and so does that of each version after it. `"none"` ends that                                                                                                    |

Once something that was made is called as a recipe is, `from` means what was made:
`make-sound from=owl` makes `owl@1` out of the recipe, and a change to `owl` after that
is one to `owl@1`. A whole new document begins with the recipe all the same:
`sound='{"from":"owl"}'`.

A change can be to an older version. Then nothing is in it that was changed since, and the
answer begins with that, in a check as when it is made: `This starts from version 1. The
newest is version 3, and what was changed there is not in this one.` So it does where a
draft is gone on with that was begun from an older one, and in `rehearse_game_audio`. A
whole new document is only set against the version in `from`, and nothing of the kind is
said of it.

A check says behind each thing that it finds in the notes what the person said of that in
[a version before](./report.md#what-is-told-of-it-afterwards), as the report does once the
piece is made.

A document with mistakes is not made. All of them are told at once, and it is
kept as a draft, so that the next call sends only what puts it right:

```sh
live-mix make-music from=first-light change='{"tempo":84,"parts":{"bass":{"sond":"string-bass"}}}'
```

```
Nothing was made: one thing is wrong.
- parts.bass.sond: there is no "sond" here. Nearest: sound, send.

filled in or mended:
- sections.B.play.drums.steps: 1 bar of kick, brush and hat repeats to fill 4

It is kept as first-light@draft. Send only what puts it right, and null for a field that should not be there: {"from": "first-light@draft", "change": {…}}
```

A piece in which more than half of the notes are those of an example in `music_guide` is made
as any other is. The answer says so with the page, since it shows how a piece is written, and
whoever asked for one gets their own.

An answer has room for 24 things that are wrong and 12 that were mended, and says
how many more there are. What is the same of several parts or bars is one line of these,
with where it is: `sections.A.play.keys, bars 2 and 4: …`. What the music is without or has
otherwise comes first, then how something was read. What only comes again until its
section is full, as the bar here does, stands last, and more than one of it are one line:

```
- what is shorter than its section repeats to fill it, with this many bars of its own: in A (4 bars) keys 2, bass 1; in B (8 bars) keys 4
```

`checkPiece` in code gives 60 of each, and 60 more of what comes again.

A command waits for as long as its work takes, and a call to the server 40
seconds. After that the answer says how far it is, the work goes on, and
`{"from": "first-light@draft"}` with nothing else waits for the rest
([more on that](./mcp.md#calls-that-take-longer-than-a-client-waits)). It is the
same with every other tool whose work can take long.

What `sound` in a part names is looked for in this order:

1. An instrument that ships or a preset of the factory bank, by its id or its name:
   `felt-piano`, `ember-tine-keys`.
2. A file by its place: `~/…`, `/…`, `./…` or `C:\…`.
3. A piece or a sound effect that was made here. A piece needs its version, as in
   `first-light@1`, since a piece is often called after what is in it. The title alone,
   `First light`, is that of the newest sound effect that has it.
4. A recipe that ships, by its id: `door-creak`.
5. An instrument that was made with `make_instrument`, by its name, or by that of a
   version: `attic machine@1`. One drum of such a kit is no sound of its own but a row
   of its steps, and `attic machine/closed hat` is answered with that row.
6. A sound of the library, by its id, its name or that of any of its files.
7. A file by its name alone, such as `kick.wav`, where the program was started.
8. An instrument with one of its own presets behind it, as in `felt-piano: Bare`, or a
   preset of a [pack](./factory.md#packs) by its id. The name of an instrument's preset
   alone is read as plain words: `Driven grand` leads to that preset, `Bare` to a drum.
   Where that preset was taken, the answer says how it is written:
   `felt-piano: Driven grand`. A `preset` that stands beside either goes before that one,
   and the answer says so.
9. An instrument, a preset or a recipe that ships, by its name with a slip in it: a
   letter is wrong, left out or one too many, as in `ladder-bas`, or two stand the wrong
   way round. A slip in the first letter alone is not looked for: `xelt-piano` is
   refused. So is a short name that could as well be another word, such as `defbris`, and
   what was meant, here `debris`, is not always among the names that are told with that.
   Words that sounds are called or looked for by are no slip: `soft twang` is read as
   plain words, though a preset is called "Short twang". A name with a dash that is one
   letter from one that ships is that one, whatever its words say: `fluttering-times` is
   `fluttering-tines`. Of two words the one with that letter must be nothing that sounds
   by itself, so a `metal-bass` is no `metal-bars`. A sound of the library that has every
   word in its name or its path comes before all of these.
10. Plain words. The id of an effect, such as `tape`, is refused and said to be one, unless
    something that sounds has that very name. For all else the nearest sound of the library
    is taken where it is near enough, then the nearest recipe, then an instrument. A crash
    and a splash are cymbals in a part, and so is a `soft crash`. A `car crash` and a
    `splash of water` say what they are. In a part with the role `texture` and in a sound
    effect the words alone mean the car and the water. A name with a dash, a dot or an
    underscore in it is read as words where each of them says something of a sound, as in
    `warm-pad`, or where what they lead to has each of them. Any other, such as
    `lab-hooves`, is refused.

What was taken is written into the kept document, and the answer says it wherever
the name was not that of one thing. Where a name is refused, each of the names that it
is told are nearest can be written in its place as it stands: a sound effect that was
made here by its name, a piece by its version, as in `first-light@1`. A draft has no
sound and is not among them.

In a layer of a sound effect that is `recorded` such a name is never read as words: it is refused
where nothing is called so, with the names that are spelled most like it, and words such as
`hooves on gravel` find the nearest. The bank of a game takes names alone, and words are
answered with the nearest names.

### `measure_audio`

| Input of `measure_audio` | What it is                                                                                                                                                                                                 |
| ------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `of`                     | Needed. Something that was made (`first-light@2`, `deep-snow@1-3` for a third variation), a sound of the library, or a file by its place                                                                   |
| `against`                | Another sound, named the same way. The report says what is different                                                                                                                                       |
| `from`, `to`             | A stretch in seconds. With `against`, the same stretch of both. A file of more than ten minutes is measured this way                                                                                       |
| `picture`                | `true` sends the picture with the answer, as above                                                                                                                                                         |
| `profile`                | What it is read beside, this once: recordings, by their name in `make_profile`, or `"none"` for an even mix. Unless given, a piece is read beside what it goes by, which `profile` of `make_music` changes |

What was made here is answered with the report it was kept with, unless a
stretch or one variation is asked for. Where another build of the program wrote that,
the answer says which, and what makes it anew. Beside recordings a stretch is told where
it lies [and no more](./report.md#what-a-piece-goes-by). Of a file with more than two
channels the first two are measured. Where they are silent, the answer says in which
channel its sound is. A folder is no sound, and the answer says what is done with one:
`make_profile` measures the recordings in it, for a piece to be read beside them, and
`add_sounds` is for what a piece is to play.

### `read_notes`

| Input of `read_notes` | What it is                                                                                                                       |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `of`                  | Needed. A piece that was made (`first-light@2`, or `first-light` for the newest), a sound of the library, or a file by its place |
| `part`                | One part of a piece by its name, with all of its notes                                                                           |
| `section`             | One section of a piece by its name                                                                                               |

It answers with the notes, the chords and the drum strokes by bars and beats, in the
[notation of a piece](./pieces.md#the-text-of-notes), and with the place of a MIDI file of them. It
makes no sound:

```sh
live-mix read-notes of=first-light section=B
```

```
This is first-light@2 ("First light"), a piece that was made here.
midi: /home/you/songs/live-mix/first-light/first-light@2.mid

"First light" is 0:25 long: 8 bars at 76 BPM in G major.

tune (Felt Piano): written, 24 notes, E4 to F#5.
keys (Tine): made of the chords, 16 notes, E3 to C5.
bass (String Bass): made of the chords, 8 notes, E1 to D2.
drums (Drum Kit): written, 32 strokes: 16 of closed hat, 8 of kick and 8 of brush.

Keys of which nothing is said sound their own note alone, struck once. A row that is shorter than its section comes again.

B, bars 5 to 8
chords as written: Gmaj9 | Em9 | Cmaj7 | D9sus4
tune: r:1 B4:0.5 D5:0.5 F#5:1.5 E5:0.5 | D5:2 r:0.5 B4:0.5 G4:1 | r:1 E4:0.5 G4:0.5 B4:1.5 A4:0.5 | A4:3 r:1
keys: [G3 B3 F#4 A4]:4 | [E3 D4 F#4 G4]:4 | [E3 C4 G4 B4]:4 | [E3 D4 G4 C5]:4
bass: G1:4 | E1:4 | C2:4 | D2:4
drums kick: x... .... ..x. ....
drums closed hat: ..x. ..x. ..x. ..x.
drums brush: .... x... .... x...
```

Of a piece it tells what each part sounds: what is written, what a part makes of the chords
it follows, and what was read in a recording, cut, stretched and moved as the piece has it.
Bars that are like others are named and not told again. The names of notes and beats are
what it gives, and, but for drums, not how strong each is. A piece has to be made before it
can be read: a draft is refused. So is a
[blind reel](./report.md#one-place-that-was-spoilt-on-purpose), whose notes would say what
is wrong in it.

What a recording plays is listened for, and that can be wrong. Each answer says how sure
it is, in percent. That was counted in 81 short recordings which were made for it out of
sampled instruments, one at a time, and of which every note is known. Of the notes, strokes
and chords it was more than 80 percent sure of, 1,604 of 1,635 were right. Of those between
60 and 80 percent it was 78 of 99, and of those between 40 and 60 percent 44 of 69. Of the
chords it finds the lowest note (84 of 84) and seldom the highest (14 of 91). In recordings
with a singer, with several instruments or with noise more of it is wrong, and nobody has
counted how much. In a whole drum loop a stroke is often called by a wrong name. Twelve
loops were held against the parts that they had been made of: of 100 strokes that were
called a kick 78 were one, of 100 that were called a shut hat 43, and of 100 that were
called a snare or a clap 24. One stroke in five was not told at all.

Where each note of a sound of the library stands alone, it can be the keys of an instrument.
The answer says that with the call of `make_instrument` for it, which works as it stands.
`describe_sounds` names it beside the two other ways to play a recording, whole and cut, where
that has notes and no beat.

`make_music` says so too where a piece only lets such a take run, with `{"hold": true}` or cut into
stretches. It is a numbered line with its change, after the problems of the report: where the first
notes come in their bars, how many are cut off or are in no stretch, and the call. Of a take of over
a minute it says after how many seconds it is cut off, and not how many notes. It is told with each
version that still does it, as a problem of the report is. Stretches that each begin with their only
note are told where they come in the order of the recording, once or in rounds, three different
notes or more: such a part plays the take, and no tune. The last of them can be any. In an order of
their own, or where they turn back on the way, nothing is said of them, since there every note comes
where somebody put it. Two or more that begin over half a second before their only note are told as
longer ones are. Of those that come on the beat and are whole nothing is said, whatever else of the
take is left out.
Nothing is said of a take that somebody played from note to note, of one whose notes follow each
other within a second and a half or turn up and down, as those of a tune do, or of one that goes by
a beat. It goes by what was read of the recording for the MIDI file of the piece, so nothing is read
twice for it. That such a part comes by no beat, which the report has as `off_the_beat`, is not said
once more beside it: the JSON has both.

Two more things stand in that list. One is a beat that stops before the piece is half over and does
not come back: a part plays only in the sections whose `play` has it, so a loop that is let run in
the first of three sections is gone after it. The change gives the other sections what was last
played. Where the piece is to go on without, write `"off"` for that part in one of them, or a rest,
and it is told no more. A few strokes, such as a crash and a boom, are no beat, and no more is a
recording with no beat of its own that is let run once. Nothing is said either where what follows
was there without drums before. The other is a piece with the notes of an example of the guide,
which shows only how a piece is written.

A recording that is known to be of a cymbal, by how it was made or by what it is called, has
no notes, and each of its strokes is told as `cymbal`. One that is only called so has them
where chords, or three different notes or more, are surely read in it. Those of a hat are
told as `hat` or `open hat`. By their sound alone the strokes of `crash-cymbal`,
`splash-cymbal` and `ride-bell` are taken for those of a snare.

The MIDI file has a track for each part, and one with the tempo, the meter, the key and the
sections. It begins where the sound begins, so the two lie one under the other where both
are put at the same place. Where more than fifteen parts have notes, some of them share a
channel, and one with a pedal keeps a channel of its own. A note lasts for as long as its
key is down, and a pedal lies beside the notes as controller 64, with how far down it is.
Where a hand plays the piece the tempo of the file gives and takes as that does, and the
notes come a little before or after the beat, as they are heard. Drums are on the channel
for drums. Notes lie on whole keys, however a part is tuned. What an instrument is, and how
a part is mixed, is not in it.

### `find_sounds`

| Input of `find_sounds` | What it is                                                                                                                                                                   |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text`                 | What it is to be, in ordinary words: `dusty break`, `huge dark hall`. A tempo or a key in it counts as that of the piece                                                     |
| `kind`                 | `instrument` (plays notes or drums), `loop` (goes round or on), `one-shot` (is played once), `effect` (a device a part goes through) or `recipe` (a sound effect that ships) |
| `from`                 | `library`, `built-in` or `made`: only the person's own, only what ships, or only what was made here, the last first                                                          |
| `in`                   | A folder of the library, by its path or its name alone                                                                                                                       |
| `tempo`                | Of the piece it is for, 20 to 300. Each loop is told with what has to be done to it, and what needs the least comes first                                                    |
| `key`                  | Of the piece it is for: `D minor`, `F# dorian`                                                                                                                               |
| `seconds`              | How long it may last: a list of the least and the most, `[0.5, 4]`, or one number for about that long, from three quarters of it to four thirds                              |
| `like`                 | A sound of the library: finds others, and those that sound most like it come first                                                                                           |
| `limit`                | 1 to 40, 8 unless given                                                                                                                                                      |

At least one of them besides `limit` is needed. `in`, `like` and `from=library` ask
for the person's own sounds, so they do not go with `effect`, `recipe` or
`built-in`. With `from=made` only `text` and `limit` go, and anything else beside it
is refused. How a search reads words is on
[sound-library.md](./sound-library.md#search-in-plain-words).

A search lists the sounds that were made here before, and no piece: that is nothing for
another one to play. Where a call has words alone, and what was made here that is no
sound has all of them in its title, one line names it and says that `from=made` finds it.

The first line tells what is not there of what was asked for: `There is no "harp" in the
library.`, or `No "piano" in the library is called "felt" or anything like it.` Such a word
was held against the whole library, also against what a `kind` or a `tempo` leaves out.
[What each of these sentences means](./sound-library.md#search-in-plain-words) is told with
the search. Where a field leaves out what was asked for, and fewer come than `limit` allows, the
answer says how many: `"kind" leaves out 4 more that fit.` Where nothing at all fits every field, it
names what there is without one of them, three sounds at most, as each is asked for:
`There is something without "kind": pickup and coin.` Of takes that differ only in a number
two at most stand among the first five where something else fits as well, and the line says how
many more there are and what brings them: a higher `limit`, or the folder as `in`.

With `kind=loop` come also an ambience, a texture and a noise of four seconds or more, which
go on without a beat. With a `key`, a single note is told as `goes into any key`, since it
can be played as any other.

With a `tempo` a loop that goes in only when it is counted at half or at double comes
behind those whose tempo changes by up to 15 percent, and before those that need more.

Each find is one line. For what ships, that line also says what matters to whoever
writes for it. An instrument has its range there, and so has a sound effect that a tune can
play: `plays D2 to D6`. A note beyond that is refused. Sounds of the library and those that
were made here have it as well. That it comes in slowly is told from
0.15 s on, that it rings on from 1 s, and that it is dark or bright only where a chord
on it lies below 300 Hz or above 1,000 Hz, and never of a bass. How much louder or
quieter something gets is told of effects alone, from 2 dB on. `describe_sounds` has the
rest.

### `describe_sounds`

| Input of `describe_sounds` | What it is                                                                                                                                                                               |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sounds`                   | Needed. A list of one to six, each by its id or its name. A preset stands after its device: `tape: Hot glue`. In a terminal one name can stand by itself: `live-mix describe-sounds owl` |
| `tempo`                    | Of the piece they are for, 20 to 300. It tells how a loop comes to it                                                                                                                    |
| `key`                      | Of the piece they are for                                                                                                                                                                |

Of an instrument or an effect it tells every control with its range, where it stands
unless it is set and what it does, and every preset. Where the keys of an instrument are not
equally loud, it tells how far apart they are, and which:

```sh
live-mix describe-sounds sounds='["felt-piano","delay"]'
```

Of whatever ships it tells every figure that was measured of it, and what that was counted
from:

- **An instrument**: how loud it is over the phrase it was heard with, and on what pitch its
  sound is centred. Then a note that is held for 4 s, or the first drum of a kit: after how
  long it is there, which is within 6 dB of its loudest, and how long after its key is let go
  it is gone, which is 40 dB under that. Nobody listened for longer than 8 s after that.
- **An effect**: how loud what comes out of it is where -20 LUFS go in, on what pitch that
  is centred, how much more or less of the sound lies over 2 kHz than before, and how long it
  goes on after what goes in stops.
- **A sound effect**: how loud it is where it is loudest, on what pitch it is centred, after how
  long it is there, and how long after its loudest moment it is gone. Of one that goes round
  it is how long once round takes.

Of a recipe it tells the whole of it, and of a
[ready chain](./pieces.md#a-chain-by-name) for a mix where it stands and what it
stands for. Of something that was made, its versions and its document. Of an
instrument that `make_instrument` made, what that told when it made it. Of a sound of
the person's own, all that is known of it and who says so. Of whatever was turned down
it says that as well, with [what was said against it](./report.md#left-out-of-every-search).

### The two for a game

`rehearse_game_audio` plays all the sound of a game with a script of what happens in
it, and `bake_game_audio` makes the files that the game ships. What they take and what
they answer is in [game-audio.md](./game-audio.md#bake-and-rehearse).

### The four for a person's ear

A report is measured, and a person hears. These four go from the one to the other and
back, and [report.md](./report.md) has them in full.

| Tool           | Its input                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `try_sounds`   | `sounds` (needed): one to six, each named as a part of a piece names its sound. `as`: the role they are heard in, that of the first unless given. `tempo` and `key`: what loops are fitted to. `title`: what it is kept under                                                                                                                                                                                                                                                                                            |
| `make_profile` | `name`: what the person calls that music. `of`: the recordings, each named as in `measure_audio`, or a folder for those that lie in it. `add: true` adds them to what is kept under that name. `forget: true` takes out what `of` names, and without `of` it deletes all of it. With nothing in it a call lists all there are                                                                                                                                                                                            |
| `make_reel`    | `of` (needed): named as in `measure_audio`. `only`: a list of codes of its report to ask about, each with a part or a section after it or with none, and all but what they have answered unless given. With a section it is asked about in there alone, also where they have: `low_thirds A`. `seconds`: how long the file is, about, 25 unless given. `blind`: whether one place in it is spoilt on purpose, which every fourth has unless given                                                                        |
| `keep_verdict` | `of`: what they heard. `said`: their own words. `liked`, `wrong` and `fine`: what they liked, what was wrong and what was not, each a list. `yes`, `no` and `unsure`: the places of a reel by their numbers, the last for those they cannot tell. `reject`: sounds that no search is to offer again, with `whole` for all of a `series`, a `folder` or an `instrument`, and `allow` to take that back. With `of` alone a call tells all that was said of that one, and with nothing in it how often the report was right |

Sounds are chosen like this:

```sh
live-mix try-sounds sounds='["felt-piano","tine-piano: Soft suitcase","organ"]' as=chords
```

It writes one file, in which each of the three plays the same four bars, equally loud,
after as many ticks as its number. What the person says of them goes back by those
numbers, and what was heard third is offered by no search again:

```sh
live-mix keep-verdict of=trial-of-chords@1 said="the second, and never that organ" liked='["2"]' reject='["3"]'
```

On another day the name of something with no version in it tells all that they said of
each of its versions, and of a piece first what they called wrong and stand by:

```sh
live-mix keep-verdict of=rainy-window
```

### The five for a person's own sounds

[sound-library.md](./sound-library.md) has the five in full.

| Tool              | Its input                                                                                                                                                                                                                                                                                                     |
| ----------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sound_folders`   | `in`: a folder or a pack, or nothing for all of them                                                                                                                                                                                                                                                          |
| `add_sounds`      | `folder` (needed), and `forget: true` to take it out of the library again                                                                                                                                                                                                                                     |
| `fetch_sounds`    | `link` and `name` (both needed), `library: true` for an archive, `page` and `credit` for those whose makers want to be named. `stop: true` ends one that goes on                                                                                                                                              |
| `label_sound`     | `sound` (needed), and any of `name`, `family`, `loop`, `tempo`, `beats`, `key`, `note`, `tags`, `untag` and `rejected`, which says why a sound is not to be used again. With `person: true` where a person said it                                                                                            |
| `make_instrument` | One of `drums`, `notes`, `of` and `from`, with a `name` for a new one. `stops` says which drums end which, `loop: false` has no held note go round, `change` says what is different from the one in `from`, and `check: true` keeps nothing. [What each of them takes](./sound-library.md#made-with-one-call) |

## What is kept, and where

A command keeps what it makes in `live-mix` in the folder it was typed in, and a
server in `~/live-mix`. `--out` names another folder.

```
live-mix/
  first-light/
    first-light@1.wav     the sound, 24 bit
    first-light@1.png     its picture
    first-light@1.mid     its notes, for a program that music is written with
    first-light@1.json    what it was made from, and what was measured
    first-light@2.wav
    …
  deep-snow/
    deep-snow@1-1.wav     a sound effect of three variations
    deep-snow@1-2.wav
    deep-snow@1-3.wav
    deep-snow@1.png       the picture and the report are of the first
    deep-snow@1.json
  reel-of-first-light/    the seconds in doubt of a piece, from make_reel
    reel-of-first-light@1.wav
    …
  trial-of-chords/        sounds side by side, from try_sounds
    …
  mountain-hut/           the sound of a game, from rehearse_game_audio
    mountain-hut@1.wav
    …
  game_audio/             what a game ships, from bake_game_audio
    mountain-hut/
      bank.json
      how-to-play.md        the code that plays it
      …
  .drafts/
    first-light@draft.json    what was sent last: wrong, only checked, or to be made
  Notes read/             MIDI files of recordings, from read_notes
    …
  Fetched sounds/         what fetch_sounds got
  Fetched libraries/
```

- **A name** is the title in small letters, with dashes: "First light" is
  `first-light`. It holds 48 letters at most. The title of a piece and of a sound
  effect can be the same: the later one of them is called `first-light-2`.
- **A version** is a number after `@`. `first-light@2` is the second,
  `first-light` alone the newest, `first-light@draft` the draft, and
  `deep-snow@1-3` one variation. There is one draft to a name. One that was never made
  stays as it is while a change to a version is made. Where it is a change to the newest
  version, the answer to `first-light` alone names it.
- **Nothing is written over.** Each version gets a number that nobody has, also
  when several programs write into one folder at once. No link is followed, and a
  folder that came from somewhere else is left alone. Only what a game ships has one
  folder for each title, in which a bake writes over the files that a bake made.
- **The same is not made twice.** Where a document is that of the newest version,
  the answer says so and gives its report. It is made again all the same once
  live-mix is another build, or a recording in it is another or was put right
  as something else.
- **The same document gives the same file**, to the byte, with one thread or
  many. All chance is drawn from the `seed` in the document.
- **To throw something away**, delete its files. While the JSON file is there the
  version is there, and a change to it makes its sound anew. A piece from before there
  were MIDI files gets one in `Notes read` when its notes are read. A sound effect whose WAV
  file is gone is made again from its document wherever a sound, a piece or a game plays it,
  and that is told. A piece is not: what plays one is refused until its file is back.

The instruments that `make_instrument` makes do not lie here but
[beside the library](./sound-library.md#where-it-is-kept-and-how-to-throw-it-away), so that a
piece finds them wherever it is made.

The JSON file holds `format` (1), `liveMix` (the version and the build that made it), `kind`
(`piece`, `sound`, `rehearsal`, `reel` or `trial`), `name`, `from` (what it was changed from),
`made` (when), `title`, `variations`, `recordings` (what tells each recording in it
from any other), `document` and `report`. It can be 64 MB at most. A draft that is all new and
was sent beside the name of a version has that name in `against`.

What a person said and what was measured of their recordings are **records**. They are
kept beside the library in `~/.live-mix`, or in the folder that `LIVE_MIX_HOME` names, and
not in the output folder, since that can be one that others read:

| Folder       | What it has                                                                                                         |
| ------------ | ------------------------------------------------------------------------------------------------------------------- |
| `profiles`   | The figures of the recordings that a piece is read beside ([what of them](./report.md#what-is-kept-of-a-recording)) |
| `beside`     | Which of them each piece goes by                                                                                    |
| `verdicts`   | What was said of what was made, beside what its report said ([more](./report.md#where-it-is-kept))                  |
| `rejections` | What is not to be offered again, and why ([more](./report.md#where-a-rejection-is-kept))                            |
| `reels`      | What each place of a reel is, which a blind one does not tell                                                       |

Each record is a JSON file of its own, which can be read, carried to another computer or
deleted. What was said is carried to a home that has none of it yet: two homes are not put
together, since each counts for itself which word came after which. A folder is there from
the first record in it on. Several programs can keep something there at once. While one of
them keeps what was said, or changes a profile or a rejection, it holds the file
`records.lock` beside these folders, and the others wait. One that was ended meanwhile
keeps nobody waiting for longer than a minute. Computers that share a home need clocks that
agree to within a minute, or one can take what another still holds for left.

A record that cannot be read does not count, and nothing stops for it. A piece is made, a
sound is found and a report is told all the same. The answer says in one line how much of
what was kept does not count, where the first of it lies, why it cannot be read and what to
do, as it does where all of a folder cannot be read. Only a call that asks for that very
record, that would have to write over one it may not, or that would keep or take back
something where nothing can be read, does not do what it was asked, and says why. What a
newer live-mix wrote is neither written over nor deleted by this one. What the system does
not let the program open is not written over either, since nobody could say what is lost with
it. What was cut off is written over by what is kept there next. What else lies in these
folders is passed over, such as what an editor left there or a copy under another name.

What a person says or takes back while a record cannot be read is still their last word once
it can be. Where that does not come about by itself, an answer says what to send again.

That was tried on Linux, with files that were cut off, changed or of a later form, with
files and folders that the system does not let the program open, and with a file where a
folder should be. Not tried: other systems.

A picture shows, from the top, the sections with their bars, the notes of every
part (darker is harder), with a grey line under them where its pedal is down, the
wave and the spectrum over time. A kit has a row for each of its drums, and a cut
recording one for each of its pieces. Where there is no room for so many, those played
most have a name, and every other one has a thin row under them, with how many those
are: `12 more`.

## The report

What it rests on, how far it can be believed and how often it misses something is on
[a page of its own](./report.md). These are its lines:

| Line                              | What it says                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `whole`                           | Loudness in LUFS, of a sound, a take and a game its loudest moment too, over 50 ms and over 400 ms, the highest peak between the samples in dBTP, how far peaks were held down to get there or `none`, how far the soft stretches lie under the loud ones (range), and how strong the sides are beside the middle                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `lift`                            | How much less the loudest two seconds of a piece stand over the rest of it since its peaks were held down, `liftLost` in the report, where that is [1.5 dB and more](./report.md#what-being-loud-takes-from-a-big-section), and what gives it back                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `mix`                             | What the whole goes through: a [ready chain](./pieces.md#a-chain-by-name) by its name, or the effects one by one, and each setting that is turned in them, over the whole or by sections, with an `into` that is not that of the chain. Where that is nothing there is no such line                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `balance`                         | How far each band lies over or under an even mix that is as loud. An even one falls 4.5 dB with each octave. The bands begin at 20, 60, 250, 500, 2,000, 4,000 and 10,000 Hz                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `between the strokes`             | How far what lies from 250 to 2,500 Hz falls there, section by section ([more](./report.md#how-much-is-left-between-the-strokes)). It is there where chords with a figure lie over drums that go round                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `kick over`                       | How far the kick stands over what the others play between its strokes, from 30 to 120 Hz, before the effects of the groups and of the mix ([more](./report.md#the-kick-over-the-bass-and-what-a-small-speaker-leaves))                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `on a small speaker`              | What one such as that of a phone loses nearly all of: a section, or a bass whose line nobody plays higher                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| sections                          | How many bars each has, where it begins, how loud it is, how many notes are struck in a bar, and who plays. Where one time is more than 1.5 dB louder than another, as when something moves over the whole piece, it is told of the two times that are furthest apart, in their order: `-22.0 to -14.5`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| parts                             | What plays each and what it is in the mix, how loud it is there, by how much [its ticks peak over the rest](./report.md#what-a-tick-is-told-by), and whether it is `clear`, `behind`, `faint` or `not` heard beside what plays with it. Then how many notes it plays, or how many pieces of a recording and [how many of those begin inside a phrase](./report.md#pieces-that-begin-inside-a-phrase), from which to which (`what`), and in how many bars, and how many of those are different, in whatever order they come (`bars`). Under one that uses the sustain pedal stands on which beats that comes up, counted from 0: `pedal: up on beats 0, 4 and 6 in A`. Under a kit whose kick a move takes to another note stands [what it rings on](./report.md#what-the-kick-rings-on): `kick rings on: F1 in A, G1 in B` |
| parts by section                  | How loud each part is in each section, in dB beside the whole of it. Where that is another one each time, it is told in the same way: `-12 to -3`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `notes heard`                     | How often each of the twelve notes sounds, in percent of the time, from C up, and which of them lie outside the key. It is heard in the finished sound and not read in the document. A drum counts only where it rings on one low note. A note that sounds for less than 1 percent of the time is left out                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `over time`                       | For a sound of 2 s or more that is no piece: how loud it is in each of twelve stretches, or in one for each whole second where it is shorter than 12 s                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `since`                           | What is different from the version it was changed from                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `to be said wherever it is heard` | The credits of the recordings in it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |

An instrument is named with the preset it plays, as in `ladder-bass: Sequence bass`, also
where that is the one it comes with: by that name [a person's no](./report.md#left-out-of-every-search)
turns down that one alone, and by `ladder-bass` all of its presets.

How loud a part is has a second figure where it is heard [through its spaces
alone](./report.md#when-it-is-heard): `-57.6, -33.9 with its spaces`.

`bars` of a part ends with `2-bar figure` where its rhythm goes round, whatever its notes
are ([what counts as one](./report.md#whether-the-chords-go-round)).

`since` names whatever is another in what was written: the parts that have another sound or
play something else, a pedal, a range and a move, and every other field by its key. It tells
each figure that moved by more than a little, and the problems and remarks that came or went.
Of a part that moved because another came into the place of its role, or left it, it says so.
Of a note it tells where it is heard for more or less of the time, and of a problem between
notes that is still there how much of it is left. It ends with `no other figure moved by much`
([from how much on each is told](./report.md#what-is-different-since-the-version-before)).

A problem has a code, what was measured, [when it is heard](./report.md#when-it-is-heard),
and where there is one a change that answers it:

| Code              | What is wrong                                                                         |
| ----------------- | ------------------------------------------------------------------------------------- |
| `silent`          | Nothing is heard in it at all                                                         |
| `silent_part`     | A part plays and is not heard: with its spaces it lies over 35 dB under the whole     |
| `hidden_part`     | A part is covered by others that play in its place at the same time                   |
| `far_part`        | Moves or stepping back take 15 dB or more from a part most of the time                |
| `crowded_low_end` | A part is as strong as the bass, down where the bass is                               |
| `empty_section`   | One silence of more than 3 s takes up more than half of a section                     |
| `loudness_missed` | It is more than 1 dB from the loudness that was asked for                             |
| `clipped`         | A sound is cut off flat at full scale                                                 |
| `cut_ending`      | A sound stops while it is still loud                                                  |
| `one_sided`       | One of its two sides lies 6 dB or more under the other                                |
| `clash`           | Notes of two parts are a half step apart, and the music has no reason for it          |
| `clash_in_part`   | Two low notes of one part are a half step apart                                       |
| `chord_rings_on`  | A low note of the chord before is still louder than the new note beside it            |
| `overtone_clash`  | An overtone of a low note is as loud as a note of another part, a half step beside it |
| `out_of_tune`     | A part, or one of its notes, lies 15 cents or more beside the others                  |
| `tone_outside`    | A note is held for a beat or longer that neither the chord nor the scale has          |
| `unwritten_notes` | An instrument sounds other notes than are written, or a second note with each         |
| `gone_in_mono`    | Half of what a part plays, or all of the sound, is 6 dB softer out of one speaker     |

The last eight are of a piece, and of a sound that `try_sounds` plays in one, and
`gone_in_mono` is of [any other sound](./report.md#what-lies-on-one-side) as well. Of a piece they
are told [before it is rendered and after](./report.md#whether-the-notes-go-together). They
name the two notes, the bar and the beat, and what would answer it.

A remark is no problem, since it can be meant: `wrong_notes` (outside the chord and the
key), `rubbing_notes`, `low_thirds`, `drum_off_key` (a drum that [rings at notes of its
own](./report.md#a-drum-that-rings-at-notes-of-its-own) does so outside the key),
`muddy_pedal` (notes under C3 that a pedal lets ring on into another harmony), `close_tones`
(two notes a half step apart that are likely meant so, with the reason), `struck_at_once`
and `one_touch` (what shows that [no hand plays it](./report.md#whether-a-hand-plays-it)),
`no_figure` (over drums that go round [the chords never
do](./report.md#whether-the-chords-go-round)), `bare` (over such drums [hardly anybody joins
them](./report.md#whether-anybody-joins-them)), `low_note_stops` (the last chord [loses its low
note](./report.md#whether-the-last-chord-keeps-its-low-note) before the rest of it),
`limited` (peaks held down by more than 6 dB), `too_peaky` (only beside recordings: its peaks
are too high to be as dense as they are), `lopsided`, `dark` (not said of one kind of sound by
itself, such as a piano alone), `dry` (no room and no delay anywhere), `wet` (its rooms [ring on
into what comes next](./report.md#whether-the-rooms-ring-on-into-what-comes-next)), `clean`
(nothing roughens it or holds it together), `narrow`, `one_loudness`,
`all_play`, `same_again`, `one_bar` (of drums only where nothing changes in any of them),
`silence_before`, `silence_inside`, `sudden_end` (from 20 to 40 dB under the whole takes it
less than half a second, as it also does at the end of a fade in a straight line that is
shorter than five seconds) and `over_full_scale`. Five more are of what is [heard at
once](./report.md#what-is-heard-at-once): `ringing_stroke` (a tick at one pitch),
`held_noise` (rain or a hiss that never stops), `off_the_beat` (a take that stumbles over
the beat of a drum, or [two parts](./report.md#two-parts-that-do-not-come-together) that do
not come together), `hollow` (between the strokes of a groove [the middle falls
away](./report.md#how-much-is-left-between-the-strokes)) and `bare_tone` (a tune from C5 up
[with next to no overtones](./report.md#whether-a-tune-has-overtones)). A report that has no
problem and one of these, `no_figure` or `bare` says so in its first line, and asks for an
answer to it in its last. The codes of those that are told stand in the line over them, so
that a person's answer can name them.

Three problems and three remarks are told in full, and eight remarks of a game: of the
remarks one of each code before a second one of any. The others are only named. All of
them stand under `report` in the `.json` beside the file, and where any are only named the
text says so.

An empty list of problems means that nothing this looks for was found. It does
not mean that the piece is good. What nothing looked at is in `unseen` of the
report, and the text of a first version names it in one sentence
([what that can be](./report.md#what-was-not-looked-at)). Faults that were planted on
purpose show [how often it stays silent](./report.md#how-often-it-stays-silent).

Five more codes are [of a rehearsal](./game-audio.md#bake-and-rehearse) alone.

## How it renders

- **An offline context of its own.** The engine makes the nodes it would make in
  a page. Here they belong to `HeadlessContext`, which is written in TypeScript
  and works through the graph 128 frames at a time. The devices are the same
  WebAssembly modules that a page loads. What measures a render and listens to its
  notes puts its busiest loops together as WebAssembly with SIMD where it runs. A page
  that uses this engine needs a browser that has that (Safari 16.4 or later), and has to
  allow WebAssembly.
- **Threads.** Each part of a piece is rendered by itself, on one worker thread for
  each core. The mix is made on the thread that called. `--threads 1` or no `Pool`
  gives the same samples.
- **Only what changed.** A stretch of a part is held by what its sound depends
  on. A server, or a program that hands in the same `HeldRenders`, renders the
  part that was changed and mixes again. The things of a game are held there too, each
  as a whole ([a second round](./game-audio.md#a-second-round)). A command starts
  afresh each time.
- **48,000 Hz and 24 bit**, with dither. From code any rate can be asked for, and
  16, 24 or 32 bit.
- **-14 LUFS with peaks under -1 dBTP**, unless `mix.loudness` and `mix.peak` ask
  for something else. Where the peaks allow it that is one gain over all of it.
  Where they do not, a limiter holds them down, by 12 dB at most. It turns the piece
  down for about a tenth of a second at each of them and cuts off the little that is
  still over, so [a big section](./report.md#what-being-loud-takes-from-a-big-section)
  stays big. What comes out is mostly within half a dB of what was asked. When it is
  more than 1 dB away, the report has `loudness_missed`. A
  [ready chain](./pieces.md#a-chain-by-name) leaves the limiter less to do: in
  "First light" it holds nothing down with the one that is named there, and 6.5 dB
  with no effects on the mix.
- **Tails.** What still rings at the end is let ring out, and a piece that goes
  round has it laid over its start.

## Beside a browser

`browser-tests/specs/headless.spec.ts` renders small graphs and a score in
Chromium and here, and takes one from the other. These are the limits it holds
the difference to, and not what was measured: how far it has to lie under the
sound itself.

| What is rendered                                                                                                                                                                        | At least |
| --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Gains and pans that move, channels split and joined, delays that stand still, sounds that start between two samples or go round, a curve, a worklet                                     | 100 dB   |
| The eight kinds of filter, convolved rooms, a delay that moves, a sound played faster or slower                                                                                         | 80 dB    |
| A filter at 20 Hz, where Chromium rounds what a filter feeds back                                                                                                                       | 70 dB    |
| A curve at two or four times the rate, an oscillator, a compressor                                                                                                                      | 40 dB    |
| A score with clips, fades, sends, returns, lanes, every device that is made of a browser's own nodes and three WebAssembly devices: `plate-reverb`, `auto-filter` and `ambient-limiter` | 80 dB    |

No reason is known why a delay that moves is held to less than one that stands still.

A page also differs in two ways that no such figure shows:

- A lane on a control of a WebAssembly device moves it all along here. In a
  browser's offline render the control stays where the last message put it.
- Chromium drops what a filter of two channels still has to say once its source
  has ended. Here it rings until nothing is left.

One more shows in a graph of your own on `HeadlessContext`. Once what goes into it has
ended, a panner, a delay or a convolver of two channels still counts as two here, and as
one in Chromium. A sound of one channel that goes into a panner beside it is then 3 dB
louder here.

## Speed and memory

Measured, each on the machine that is named:

| What                                                 | Time                                     | Memory at most                     | Where                                                    |
| ---------------------------------------------------- | ---------------------------------------- | ---------------------------------- | -------------------------------------------------------- |
| An install from GitHub, with the build in it         | 92 s                                     | not measured                       | GitHub's own Linux machine, Node 22                      |
| An install from git, with the build in it            | 90 s from a copy on the same disk        | 1.9 GB, and 1.5 GB for the build   | A Linux container, 4 processors, Node 22, npm 12         |
| "First light": 30 s, 4 parts                         | 4.3 to 4.6 s, with 7 s of processor time | 698 MB, and 385 MB with one thread | The same, while other work kept it busy seven times over |
| A piece of 3 minutes with 8 parts                    | 22 to 23 s, with 41 s of processor time  | 1.5 GB                             | The same, as busy                                        |
| A piece of 2:24 with 14 parts out of real recordings | one to three minutes                     | not measured                       | The same                                                 |
| A sound effect that goes round for 120 s             | not measured                             | 584 MB                             | The same                                                 |

The piece of 3 minutes is the one in `scripts/measure-headless.mjs`, played by the
instruments that come with the package. Three runs on 18 December 2026 rendered it in 18.1
to 18.4 s and wrote its report in 4.1 to 4.4 s more, on four threads. `make_music` also reads
and checks the notes before it renders, draws the picture and writes the files, and took 25
to 26 s for the same piece on the command line.

Each part is held in two channels, also where both are the same, so a bass of one channel
takes as much as a piano of two.

What it takes to listen to whether the notes of a piece go together is
[in the report's page](./report.md#how-far-it-can-be-believed). It is about four tenths of
what "First light" takes. The piece of 2:24 was timed before anything listened to that.

## What it cannot do

- A piece lasts ten minutes at most and has 32 parts at most. The other limits are
  on the pages of [pieces](./pieces.md#limits) and of
  [sound recipes](./sound-recipes.md#limits).
- It measures and does not listen. It cannot tell whether a tune is a good one.
- It writes WAV files. For anything else another program converts them.
- It hosts no VST or AU plug-in. That needs the [native host](./native.md).

## What was checked, and where

Ran while this page was written, on a Linux container with 4 processors and Node
22.23: every command on this page and every example. The commands and the examples
ran on a program bundled from the sources. The install ran apart from them, with
npm 12 and no more memory than Node takes by itself, and what it had installed
found sounds, made a piece and made a sound effect over `live-mix mcp`. It ran once
more where 2 GB of memory were all that it could have. The WAV files of the command
line and of `first-piece.ts` are the same to the byte, and so are those of one
thread and of four.

Ran again on the same machine once a piece was listened to for whether its notes go
together: every command here that makes "First light", changes it or reads its
notes, and `first-piece.ts`. What stands under those commands is what they answered.
The sound, the MIDI file and the picture of the two are the same to the byte, and so
is the sound of one thread and of four. The commands that find, describe and try
sounds did not run again.

Held by tests: the examples are checked by the compiler, `first-light.json` is
read with nothing wrong in it, and every tool on this page has the inputs named
here (`src/__tests__/headless-docs.test.ts`).

The comparison with a browser ran with Chromium 141 and 158, the later one on a
build of this version, and met every limit [above](#beside-a-browser). What the
two renders of the score differ by lies 107 dB under it. Both bring in time what is
sent through a device that is late, as a bounce does. With only one of them doing
so, it lay 42.6 dB under it.

The whole of `pnpm check`, the browser suite and an install from the repository also ran on
GitHub's own machines, and passed on 20 December 2026 at commit `88aa87a9`. Before each
push the added lines, the names of files and the messages of commits were held against a
list of words that is kept outside the repository, so that nothing private gets into it:
last on 20 December 2026, and nothing private was in them.

Also run on an Apple M4 with 32 GB and Node 26. The package was installed from a registry
as well, from one on the same Linux machine and not from npm. Not tried: Windows, a
computer with less than 14 GB of memory. Nobody has listened to the pieces on this page.
