# The code of a game

What the code of a game calls, and a page that tries a baked folder.

Put the folder `game_audio` where the page is served from. The game needs the package too. Ask before you install it:

```sh install
npm install --allow-git=root github:kieranklaassen/live-mix
```

The names in this code are those of the small station in [make-game-audio](../SKILL.md):

```js
import { createGameAudio } from '@kieranklaassen/live-mix/game'

const base = '/game_audio/small-station/'
const bank = await (await fetch(`${base}bank.json`)).json()
const audio = createGameAudio({ bank, base })
// A browser lets nothing sound before a press.
for (const press of ['pointerdown', 'keydown']) addEventListener(press, () => audio.wake())

// How things are. Say it as often as you like, with null for none, and a dial from 0 to 1.
audio.music('waiting')
audio.ambience('platform')
audio.room('platform')
audio.dial('late', 0)
await audio.prepare()
// A door falls shut, and all of that turns at once, or in so many seconds.
audio.ambience(null, { over: 0 })
audio.music(null, { over: 0.5 })

// What goes on. Say it with every picture: 1.6 seconds after the last word of it, it ends.
// A `level` is in dB over what the bank has, and from -40 on it comes up out of nothing.
audio.hold('train', 'last train', { x: 0.9, distance: 40, level: -12 })
audio.letGo('train', 'last train')
// What happens once.
audio.play('step', { id: 'player', x: -0.4, distance: 2, strength: 0.7 })
audio.sting('arrived')
audio.say('late', { urgent: true, x: 0.5, distance: 6, behind: true })
// Ends what is spoken and what waits.
audio.hush()
// What the player does to the game itself.
audio.volume('music', 0.5)
audio.mute(false)
audio.pause()
audio.resume()
// For a game that begins again: it lets go what is held as well.
audio.reset()
```

## What is loaded when

- **Before the first press** the music, the ambience, the room and the dials are kept, and begin with it. A sound, a sting or a line is dropped, mostly in that press as well.
- `prepare()` takes five seconds at most. It fetches the music and the ambience that are asked for, and the first sounds and stings of the bank, up to 24 MB. The rest is fetched when asked for: music begins late, a line waits up to 2.5 seconds, and a sound is not heard until the next time.
- So before a level name what it needs, by the bank's kinds: `audio.prepare({ music: ['waiting'], sounds: ['step'] })`.
- A game holds 96 MB of decoded sound, or `budgetBytes` beside `base`, and lets go what it used longest ago, never what plays.

## When something is silent

- `audio.state().missing` names what the bank lacks and what did not load, and `dropped` why a sound was not heard.
- The next bake keeps the files' names: serve each version of the game from its own address, or a browser plays what it kept.
- Only Chromium was tried, and no phone. For a browser that cannot read the files: `"format": "mp3"`.
- A page with no build step takes this code as one module, made by `esbuild --bundle --format=esm`. Beside it go the folders `wasm` and `worklets` of the package's `dist`, or live music is silent.

## Without the package

Two loops may do. Make each state a piece of its own in one key, tempo and length, with `"loop": true`, and bake both as sounds with `"held": true`. Each is then one file. Loop it from `start / sampleRate` to `(start + frames) / sampleRate` seconds, by its numbers in `bank.json`: the whole file is 0.2 longer. The page starts both in one moment, one of them silent, and fades between them.

## A page to try it

A button for each name and a slider for each dial. Save it as `try.js` beside `game_audio`, with an `index.html` that says `<script type="module" src="try-page.js"></script>`. Then `npx --yes esbuild try.js --bundle --format=esm --outfile=try-page.js --servedir=.` serves both, and says where. The first press only wakes the sound.

```js
import { createGameAudio } from '@kieranklaassen/live-mix/game'

const base = '/game_audio/small-station/'
const bank = await (await fetch(`${base}bank.json`)).json()
const audio = createGameAudio({ bank, base })
addEventListener('pointerdown', () => audio.wake())
const add = (tag, its) => document.body.append(Object.assign(document.createElement(tag), its))
const button = (call, name) =>
  add('button', { textContent: `${call} ${name}`, onclick: () => audio[call](name) })
const calls = { sounds: 'play', stings: 'sting', lines: 'say', rooms: 'room' }
for (const [kind, call] of Object.entries({ ...calls, music: 'music', ambience: 'ambience' })) {
  for (const name of Object.keys(bank[kind] ?? {})) button(call, name)
}
button('music', null)
for (const [name, value] of Object.entries(bank.dials ?? {})) {
  const oninput = ({ target }) => audio.dial(name, target.valueAsNumber)
  add('p', { textContent: name })
  add('input', { type: 'range', max: 1, step: 0.01, value, oninput })
}
await audio.prepare()
```

## Music that is played live

```json bank
{
  "dials": { "late": 0 },
  "music": {
    "hurry": {
      "live": true,
      "piece": {
        "title": "Signal at red",
        "tempo": 116,
        "loop": true,
        "parts": { "bass": { "sound": "ladder-bass" } },
        "sections": { "A": { "bars": 1, "play": { "bass": "D2:.5 r D2 D2 r F2 D2 C2" } } },
        "form": "A"
      },
      "parts": {
        "bass": { "turns": [{ "dial": "late", "param": "cutoff", "from": 250, "to": 2500 }] }
      }
    }
  }
}
```

One bar goes round in 2 s: write sections for a minute. The game plays the notes itself, so a dial can turn a control within a bar. Every part is an instrument of Live Mix: `describe_sounds` names its controls, and `"device": 1` turns one of its first effect. A part here also takes `level`, `pan`, a `layer`, and `room`: what goes into the room, in dB. The page hands in the instruments, as the answer of the bake says.

Where the game's code makes the music, `player` takes the place of `piece`, with its name there. A rehearsal is silent then.
