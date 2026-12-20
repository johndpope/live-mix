# The sound of a game

A game says what happens in it, and where. `@kieranklaassen/live-mix/game` decides
what of that is heard, when and how loud, out of one document: the bank.

So the code of a game holds names and no sound. A foot comes down:
`audio.play('step')`. The player walks out into a storm:
`audio.ambience('outside')`. Which of five steps that is, how many may sound at
once, how far the music steps back for a win and where it may change is in the bank.
A bank is JSON, and it is changed without touching the game.

The engine runs in a page and plays files that were made ahead. `make_sound` and
`make_music` make them one by one ([the
tools](./headless.md#three-ways-in-one-list-of-tools)), and a bake makes all of a
bank at once ([below](#bake-and-rehearse)). With nothing else of the package it is
395 KB minified and 128 KB gzipped.

## One sound in a page

Install the package in the folder of your game, beside its `package.json`, since a
page finds it only from there ([more on installing it](./headless.md#install-it)).
Then make a door into the folder that your page is served from:

```sh
npm install --allow-git=root github:kieranklaassen/live-mix
export PATH="$PWD/node_modules/.bin:$PATH"
live-mix make-sound from=door-creak --out public
```

The file is `public/door-creaks/door-creaks@1.wav`. A page with one button plays it:

<!-- example: examples/headless/one-sound.ts -->

```ts
// The least a page needs to play a sound by its name: a file, a bank that names
// it, and a press, before which a browser lets nothing sound.

import { createGameAudio } from '@kieranklaassen/live-mix/game'

const door = { url: 'door-creaks/door-creaks@1.wav', start: 0, frames: 480_000, sampleRate: 48_000 }
const bank = { sounds: { door: { files: [door] } } }
const audio = createGameAudio({ bank, base: '/' })

addEventListener('pointerdown', () => audio.wake())
document.querySelector('button')?.addEventListener('click', () => audio.play('door'))
await audio.prepare()
```

The first press lets the sound begin. That takes a moment, so its own click may come
too early and be dropped. From the second press on the door is heard. A browser lets
no page sound before a press, and what is asked for until then is dropped. `frames`
says how much of the file is the sound, and a file that is shorter ends where it
ends.

The mix loads three small files of the package by itself: two worklets and a
WebAssembly module. A bundler that follows `new URL(…, import.meta.url)` takes them
along ([how that is set up](./getting-started.md#2-vite)). One that does not, as
`esbuild` by itself, leaves them where they are: put the folders `wasm` and `worklets`
out of `dist` in the package beside the script that it makes. Where a page cannot have
them, plainer nodes do their work and `state()` says so ([more on
that](#a-page-without-worklets)).

When something is not heard, `audio.state()` says why ([what it
tells](#what-it-tells)).

## A whole game

A game about a hut in the mountains, all of whose sound is called by a name:

<!-- example: examples/headless/in-a-game.ts -->

```ts
// The sound of a game in its page. The bank is a file the game ships, and the
// game says what happens in it by the names in there.

import { createGameAudio } from '@kieranklaassen/live-mix/game'

const folder = '/game_audio/mountain-hut/'
const bank: unknown = await (await fetch(`${folder}bank.json`)).json()
export const audio = createGameAudio({ bank, base: folder })

// While the game loads: what the first minute needs. It settles within five seconds and never fails.
await audio.prepare()

// A browser lets sound begin from a click or a key, so each of them says so.
for (const press of ['pointerdown', 'keydown']) addEventListener(press, () => audio.wake())

/** The player comes out of the hut, into the storm. */
export function goOutside(): void {
  audio.room('open')
  audio.ambience('outside')
  audio.music('evening')
}

/** Called with every picture that is drawn. */
export function everyFrame(storm: number, wolves: number, fire: { x: number; metres: number }) {
  audio.dial('storm', storm)
  audio.dial('danger', wolves > 0 ? 1 : 0)
  audio.hold('fire', 'hut-fire', { x: fire.x, distance: fire.metres })
}

/** A foot comes down. `x` goes from -1 at the left edge of the picture to 1 at the right. */
export const step = (who: string, x: number, metres: number, weight: number): void =>
  audio.play('step', { id: who, x, distance: metres, strength: weight })
```

This is its bank as a person or a model writes it. Save it as `mountain-hut.json`.
It says what each thing is to be made from, with sounds and instruments that come
with the package, so it can be made anywhere.

<!-- example: examples/banks/mountain-hut.json -->

```json
{
  "format": 1,
  "title": "Mountain hut",
  "dials": { "storm": 0.3, "danger": 0 },
  "sounds": {
    "step": {
      "sound": "footstep-snow",
      "variations": 5,
      "gap": 0.22,
      "voices": 3,
      "priority": 3,
      "placed": true
    },
    "plank": {
      "sound": "footstep-wood",
      "variations": 5,
      "gap": 0.22,
      "voices": 3,
      "priority": 3,
      "placed": true
    },
    "door": { "sound": "door-creak", "variations": 2, "level": -6, "placed": true },
    "bell": { "sound": "bell-small", "level": -8, "priority": 8 },
    "fire": { "sound": "fire-crackle", "level": -8, "placed": true, "held": true },
    "owl": { "sound": "owl", "variations": 3, "level": -10, "placed": true }
  },
  "music": {
    "evening": {
      "piece": {
        "title": "Evening at the hut",
        "tempo": 66,
        "key": "A minor",
        "loop": true,
        "parts": {
          "keys": { "sound": "felt-piano", "role": "lead", "send": { "room": -14 } },
          "bass": { "sound": "string-bass" },
          "bells": { "sound": "ember-tine-keys", "role": "bell", "send": { "room": -8 } },
          "drums": { "sound": "drum-kit", "preset": "Brushed" }
        },
        "spaces": { "room": { "device": "hall-reverb" } },
        "sections": {
          "A": {
            "bars": 4,
            "chords": "Am9 | Fmaj7 | Cadd9 | Em7",
            "play": {
              "keys": "r:.5 E4:.5 C5:1 B4:2 | r:.5 C4:.5 A4:1 E4:2 | r:.5 D4:.5 G4:1 E5:2 | B4:1.5 G4:.5 D4:2",
              "bass": { "follow": "bass" },
              "bells": "r:4 | r:2 E5:2 | r:4 | r:1 B5:3",
              "drums": {
                "step": 0.5,
                "steps": {
                  "kick": "x...x... | x...x... | x...x... | x...x.x.",
                  "brush": "..x...x. | ..x...x. | ..x...x. | ..x...xo",
                  "hat": ".x.x.x.x | .x.x.x.x | .x.x.x.x | .x.x.x.x"
                }
              }
            }
          },
          "B": {
            "like": "A",
            "chords": "Dm9 | Am7 | Fmaj7 | E7sus4",
            "play": {
              "keys": "r:.5 F4:.5 A4:1 E5:2 | C5:1.5 A4:.5 G4:2 | r:.5 A4:.5 C5:1 E5:2 | D5:1 B4:1 A4:2"
            }
          },
          "C": {
            "like": "A",
            "play": {
              "keys": "r:.5 A4:.5 E5:1 C5:2 | r:.5 F4:.5 C5:1 A4:2 | r:.5 G4:.5 D5:1 C5:2 | E4:1.5 G4:.5 B4:2"
            }
          },
          "D": {
            "like": "B",
            "play": {
              "keys": "r:.5 A4:.5 D5:1 C5:2 | G4:1.5 C5:.5 E5:2 | r:.5 F4:.5 A4:1 C5:2 | B4:1 A4:1 E4:2"
            }
          }
        },
        "form": "A B C B D",
        "mix": { "loudness": -16 }
      },
      "layers": {
        "drums": { "parts": ["drums"], "when": { "danger": 0.5 } },
        "bells": { "parts": ["bells"], "chance": 0.5 }
      },
      "level": -3
    }
  },
  "stings": { "found": { "sound": "level-up", "level": -4, "under": 12 } },
  "ambience": {
    "outside": {
      "beds": {
        "wind": { "sound": "wind-soft", "level": -9 },
        "storm": { "sound": "snowstorm", "dial": "storm" }
      },
      "now_and_then": { "owl": { "every": [25, 70], "when": { "storm": [0, 0.5] } } }
    }
  },
  "rooms": {
    "open": { "space": "outdoors", "wet": -6 },
    "hut": { "space": "small room", "muffle": 0.6 },
    "cellar": { "space": "stone cellar", "wet": -8, "muffle": 1 }
  },
  "mix": { "ambience": -3 }
}
```

The `bank.json` that the page above fetches is what a [bake](#bake-and-rehearse)
makes of this one. While a bank is still being written, a page can also make all but
the music of it itself ([how](#before-there-are-files)), and one file of `make_music`
can be the music ([how](#phrases)).

What comes of the bank:

- A step is one of five, and never one of the last two that were heard. The same
  walker is heard again after 0.22 s at the earliest, and three steps sound at once
  at most.
- The fire goes round for as long as the game says where it is, and moves with it.
- The drums come in where a phrase of the music begins with `danger` at 0.5 or more.
  The bells come and go by chance.
- `storm` turns the snowstorm up, and over 0.5 the owl keeps still.
- In the hut the ambience is 7.6 dB softer, with a low-pass at 720 Hz, and in the
  cellar 21 dB softer. A door that creaks down there has a stone cellar around it.

## The bank

One format serves twice. As it is written, a thing says what to make it from:
`sound`, `piece` or `file`. A bake makes that and writes the same bank with `files`
in its place, and that is what a game ships. The engine plays what has files, and
what has none only where the page [makes it itself](#before-there-are-files).

<!-- fields: GameBank -->

| Field      | What it holds                                                                                              | At most |
| ---------- | ---------------------------------------------------------------------------------------------------------- | ------- |
| `format`   | `1`. It can be left out                                                                                    |         |
| `title`    | What the game is called. A bake names its folder by it                                                     |         |
| `sounds`   | What the game asks for when something happens ([sounds](#sounds))                                          | 500     |
| `music`    | Pieces that play for as long as they are wished for ([music](#music))                                      | 64      |
| `stings`   | Short pieces laid over the music ([stings](#stings))                                                       | 64      |
| `ambience` | What a place sounds like when nothing happens in it ([ambience](#ambience))                                | 64      |
| `rooms`    | What is heard around what stands in the world ([rooms](#rooms))                                            | 64      |
| `lines`    | Recordings of somebody who speaks ([speech](#speech))                                                      | 2,000   |
| `dials`    | What the game turns while it runs, by name, each with the value from 0 to 1 it begins at ([dials](#dials)) | 64      |
| `mix`      | How loud each of the four groups is, and how high all of it may come ([the mix](#the-mix))                 |         |

Everything but `format`, `title` and `mix` is a map from names to things. The names
are yours, and they are what the game calls. A name starts with a letter or a digit,
ends with one of them or with `_`, `'` or `+`, and holds letters, digits, spaces and
`- _ . ' & +`, 48 characters at most.

A level is in dB, from -60 to 24, and 0 unless given. Only that of a [line](#speech)
is another: a bake measures it.

### What a thing is made from

Sounds, stings and the beds of an ambience have these three:

<!-- fields: SoundSource -->

| Field        | What it is                                                                                                                                                 | Unless given                                |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| `sound`      | The id of a recipe (`"door-creak"`), the name of something that was made (`"old-door@2"`), a sound of the library, or a whole [recipe](./sound-recipes.md) | -                                           |
| `variations` | How many different ones to make of it, 1 to 32                                                                                                             | 1, and in a bake as many as its recipe says |
| `files`      | What a bake made of it: one file for each variation, 32 at most                                                                                            | -                                           |

One of `sound` and `files` is needed. The engine does not look inside `sound`:
whoever makes the files does.

A thing is made softer or louder with its `level` in the bank. The `level` of a layer
inside a recipe only shifts how much there is of that layer beside the others, since a
recipe is brought to one peak as a whole ([how](./sound-recipes.md#how-a-sound-is-made)).

### A file

<!-- fields: BankFile -->

| Field        | What it is                                                                           |
| ------------ | ------------------------------------------------------------------------------------ |
| `url`        | Needed. Its path from the folder the bank is in, such as `sounds/door.wav`           |
| `start`      | Needed. The first frame of the sound. An encoder puts silence before it              |
| `frames`     | Needed. How many frames it has, its tail among them                                  |
| `sampleRate` | Needed. The rate `start` and `frames` are counted at, 3,000 to 768,000               |
| `made`       | A hash of what it was made from. A bake leaves the file alone while that is the same |

A path stays inside the folder of the bank. One that begins with a slash, goes up
with `..`, or holds a backslash, `:`, `?` or `#` is refused, so a bank that came
from a stranger fetches nothing from elsewhere.

### How a bank is read

`createGameAudio` takes a bank as it came out of JSON and reads it with `readBank`,
which a program can call by itself:

<!-- example: examples/headless/read-a-bank.ts -->

```ts
// What is wrong with a bank, all of it at once, and what a game can play of it
// all the same.

import { readBank } from '@kieranklaassen/live-mix/game'
import { issueLine } from '@kieranklaassen/live-mix/headless'

const { value, issues } = readBank({
  sounds: { step: { sond: 'footstep-snow' }, door: { sound: 'door-creak', level: 40 } },
})
for (const issue of issues) console.log(issueLine(issue))
console.log(`left to play: ${Object.keys(value?.sounds ?? {}).join(', ')}`)
```

Every mistake is told at once. An issue has `path`, which is its place, `message`,
`kind` and, where a name is close, `near`. `issueLine` makes a sentence of it:

```
sounds.step.sond: there is no "sond" here. Nearest: sound.
sounds.step: has nothing to play: it needs a "sound", or "files" once it is baked
sounds.door.level: a level in dB goes from -60 to 24: 40 was brought to 24
left to play: door
```

`value` holds what could be read all the same: one mistyped name is no reason for
silence. A thing that could not be read is left out, and so is one that asks for a
dial, a layer or a sound that is not there, since without its condition it would be
heard all the time.

A number out of its range is brought to the nearest end, with the kind `mended`,
where it says how loud or how many: a level, `wet`, `room`, `under`, `voices`,
`priority`, `variations`, and also `pan` and the measures of a place. Everywhere
else it is `wrong` and not taken. A `gap`, a `muffle` or a `chance` is then as if it
had not been given, and a dial begins at 0. A layer or a moment is left out with its
mark in `when`, a moment with its `every`, and a phrase, a file, a note or a turn
with any of its numbers.

`value` is `null` when there is no bank at all, when it has more than 1,000,000
values, is deeper than 32, or has a key over 100 characters or a text over 50,000,
and when a key is `__proto__`, `constructor` or `prototype`.

## Sounds

`sounds` are asked for by `play`, once each, or by `hold`, for as long as a thing
goes on.

<!-- fields: BankSound -->

| Field                          | Range         | Unless given | What it says                                                                                               |
| ------------------------------ | ------------- | ------------ | ---------------------------------------------------------------------------------------------------------- |
| `sound`, `variations`, `files` |               |              | [What it is made from](#what-a-thing-is-made-from)                                                         |
| `level`                        | -60 to 24 dB  | 0            | How much louder it is than it was made                                                                     |
| `gap`                          | 0 to 3,600 s  | 0.05         | The least time from one to the next. Each `id` that the game names waits by itself                         |
| `voices`                       | 1 to 32       | 4            | How many of it may sound at once                                                                           |
| `priority`                     | 0 to 10       | 5            | Who stays when too much sounds at once                                                                     |
| `placed`                       | true or false | false        | It stands somewhere in the world: it has a side, a distance and a room around it                           |
| `held`                         | true or false | false        | It is meant for `hold`, so it has to go round. A bake looks at it. The engine plays it the same either way |

### What is played, and what is dropped

A crowd walks, a shelf of glasses falls: ten cues can come in one frame. Each goes
through three rules, in this order.

1. **The gap.** The same sound of the same `id` came less than `gap` ago: it is
   dropped.
2. **Its own voices.** As many of it sound as may: it takes the place of the
   quietest of them, or is dropped when it would be the quietest itself.
3. **All voices.** 32 sounds are heard at once at most. One more takes the place of
   the quietest among those with the lowest `priority`, or is dropped when that is
   itself.

How loud a sound is counts where it is heard, with its distance and its strength.
What makes way is gone in 0.05 s. What is dropped is not played later: a door that
falls shut two seconds late is worse than one that nobody hears.

### Variations

The last two that were heard are left out of each draw. With three variations the
one that has waited longest comes, with two they take turns. What is often heard,
such as a step, needs five or more. The draws come from the `seed` of
`createGameAudio`: the same seed and the same calls play the same.

### Where a sound is

A sound with `"placed": true` is heard from where the game says it is:

| The game says | What it means                                                                                                                 | Unless given                                           |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------ |
| `x`           | From -1 at the left edge of the picture to 1 at the right. Beyond them it is out of sight                                     | A side worked out from `id`, or the middle without one |
| `distance`    | Metres from whoever listens                                                                                                   | 1                                                      |
| `behind`      | `true`: there is a wall between                                                                                               | false                                                  |
| `strength`    | From 0 to 1, how hard it happens. It counts for sounds that are not placed as well                                            | 1                                                      |
| `level`       | How much louder or softer it is than the bank has it, in dB, from -60 to 24. It counts for sounds that are not placed as well | 0                                                      |

| Distance        | Level    | Low-pass  | Into the room |
| --------------- | -------- | --------- | ------------- |
| 1 m and nearer  | 0 dB     | 16,000 Hz | 1             |
| 2 m             | -3.5 dB  | 12,700 Hz | 1.7 times     |
| 4 m             | -7 dB    | 10,000 Hz | 2.2 times     |
| 8 m             | -10.5 dB | 8,000 Hz  | 2.2 times     |
| 16 m            | -14 dB   | 6,300 Hz  | 2.2 times     |
| 32 m and beyond | -17.5 dB | 5,000 Hz  | 2.2 times     |

A wall takes 3 dB more, and the low-pass is at 3,400 Hz then. Distance and wall
together take 18 dB at most, so nobody misses what happens. The last column is how
much more of a sound the room gets than its level alone would give: what is far away
is heard as room.

A sound at the edge of the picture is panned to 0.6 and one that is out of sight to
0.7. Nothing goes all the way to one side.

A strength of 0.5 takes 3.7 dB and one of 0.1 takes 8.6 dB. No strength takes more than
10.5 dB, and at 0 nothing plays. So what is to come up out of nothing, or to die away, is
said with a `level`, which goes as far down as -60 dB.

### Sounds that go on

`hold('fire', 'hut-fire', { distance: 3 })` starts a sound for one thing, which the
second name calls, or moves it. Say it again at least every second. With every
picture that is drawn is fine.

- It comes in with a time constant of 0.35 s: two thirds of the way are done by
  then. Held again meanwhile at the same level, it goes on with 0.45 s. It gets louder
  with 0.35 s, softer with 0.45 s and to another place with 0.4 s.
- It ends 0.3 s after `letGo('fire', 'hut-fire')`, or when it is said with a
  `strength` of 0.004 or less, or when nothing was said of it for 1.6 s. So a thing
  that left the game without a word is not heard for ever.
- What is said of a thing takes the place of all that was said of it before. A game
  draws how loud it gets over time with the `level` that it says each time, and the sound
  follows with the time constants above. In a [script](#bake-and-rehearse) a `level` of two
  numbers is a line from the one to the other.
- It begins somewhere inside its round, and two things of one sound at different places
  in it, so that they are not in step. What has a beginning of its own, such as a motor
  that starts, is a sound that is played, and the held one comes after it.
- To take the place of another sound of its own `priority` it has to be 3 dB louder.
  One of a lower `priority` makes way for it however loud that is.
- The file goes round as it is. One that is no loop has a seam: a recipe with
  `"loop": true` and `seconds` has none.

## Music

A piece plays for as long as it is wished for: `audio.music('evening')`, and
`audio.music(null)` for silence. A game may say it with every picture.

<!-- fields: BankMusic -->

| Field     | What it is                                                                                                 | At most |
| --------- | ---------------------------------------------------------------------------------------------------------- | ------- |
| `piece`   | What to bake: a whole [piece](./pieces.md), the name of one that was made, or that with a change to it     |         |
| `live`    | `true`: baked to notes, which instruments play while the game runs, and not to files. `false` unless given |         |
| `layers`  | Parts that come and go, by name                                                                            | 16      |
| `level`   | -60 to 24 dB, 0 unless given                                                                               |         |
| `phrases` | What a bake made: the piece in stretches, which are played in this order, round and round                  | 256     |
| `parts`   | For live music: who plays the notes                                                                        | 32      |
| `player`  | The name of a player that the game brings                                                                  |         |

One of `piece`, `phrases` and `player` is needed.

A piece that was made can have a change beside its name, written as
[`make_music` takes one](./pieces.md#changing-a-piece):
`{ "from": "harbour-at-six@2", "change": { "form": "A B A" } }`. A rehearsal keeps all of
that piece in the bank, so the next change there names only what is different in it, with no
`from`. A bank that is baked by itself stays as it was written. What is written beside
`from` and `change` there, such as a `form`, is laid on the piece last.

### Where music changes

Music that did as it was told would stop and start with every step over a threshold.
So a wish counts once it has held for 0.8 s. The music that plays then finishes its
phrase and fades with a time constant of 0.45 s, and 1.2 s after that the next
begins. In the last 2.5 s of a phrase there is no way back. A phrase that is longer
than the wish can wait, 22 s, is left in its middle.

The first music, after silence, begins with the next turn of the engine, which comes ten
times a second. Music that cannot be had is silence, and is tried again after 30 s.

So sections of two to eight bars make a piece that follows a game. In one of a
minute a change comes late, or in the middle.

### At once, or in a time of its own

A door falls shut and the storm is outside, or a light goes out and the music with it.
What turns on a moment like that is said with the seconds that the change is to take,
from 0 up:

```ts
audio.room('hut', { over: 0 })
audio.ambience(null, { over: 0 })
audio.music('dark', { over: 1.5 })
```

- **`0` is as soon as it can be without a click**, which is 10 ms.
- **Music waits for nothing then**, not for the end of its phrase and not for the 0.8 s
  that a wish has to hold. What plays goes to nothing in a straight line in that time, its
  layers with it, and what comes after it begins there, 0.05 s from now at the soonest. Its
  first note is as loud as it is, and does not swell in. Load it
  [ahead](#loading-and-memory): one that is not there yet begins when it is, and what plays
  goes on until then.
- **Said again with `over`**, a wish for music that still waits for the end of a phrase
  waits no longer. For the ambience and the room the same name again changes nothing.
- **What was on its way out already**, from a change before, goes in this time too where it
  would take longer. Only music that has gone down by itself for more than 1.35 s is left to
  that, since it is 26 dB down by then.
- **Music asked for without `over`** does not take back a change that has one and is still
  going on. What was to come begins, and goes where its phrase ends.
- **A room that is left** still rings out with what it was given, also with `0`.

A change without `over` takes the time that it always does.

### Layers

```json
{
  "dials": { "danger": 0, "night": 0 },
  "music": {
    "town": {
      "piece": "market-square",
      "layers": {
        "drums": { "parts": ["kit", "bass"], "when": { "danger": 0.5 } },
        "bells": { "parts": ["bells"], "when": { "night": [0.4, 1] }, "chance": 0.3 }
      }
    }
  }
}
```

<!-- fields: BankLayer -->

| Field    | What it is                                                                                                                                                   |
| -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `parts`  | The parts of the piece that are in it, 32 at most. A part that no layer names is always there                                                                |
| `when`   | A mark for each dial it goes by: the least it has to read, or the least and the most, `[0.2, 0.6]`. All of them have to agree. Left out, it is wanted always |
| `chance` | From 0 to 1, how likely it is to come in at a phrase that wants it. 1 unless given                                                                           |
| `swell`  | How long it takes to come in, in seconds, from 0 to 10. 1.5 unless given                                                                                     |

Layers are asked for once a phrase, about a second before it begins, and take 1.5 s
to go. Two come in at one phrase at most: first those with no chance in them, then
whoever has been away longest.

A layer plays from the first beat of the phrase on, and what it plays in its first 1.5 s
lies under its swell. Only with the first phrase of its music is it there at once. A note
that is struck on the first beat has faded before the swell is over. Its loudest 50 ms were
10 to 14 dB softer for it on a piano, and 36 dB softer for a tick of a clock. So a layer
that begins with a stroke has `"swell": 0`, and is there at once. Or its first bar is a
rest, or an upbeat to the second. Music that is [played from notes](#music-from-notes) has
no swell: each layer begins with its first note.

A layer with a `chance` under 1 is a visitor. It stays for two to four phrases,
leaves by itself, and is away for two at least.

What comes in over parts that are as loud as it is makes the music little louder, and
all that was there is still heard. For another mood something has to go: a calm layer
with `"when": { "danger": [0, 0.5] }`, and one with `"when": { "danger": 0.5 }` that
takes its place. The [skill](#bake-and-rehearse) has such a piece. Its danger is 7 dB
louder than its calm. With two of its parts laid over two others it was 3 dB. A layer has
no level of its own: its parts have theirs in the [piece](./pieces.md).

`main` is what everything outside the layers is called, so no layer has that name.

### Phrases

A phrase is a stretch of music that is played whole. A bake writes them, one for
each section of the piece, and a person can too. This is one file of `make_music`,
of the piece above with the title "Evening", as the whole of the music. A piece with
`"loop": true` is as long as its bars, and what rings on at its end is laid over its
beginning. So it goes round as one phrase:

```json
{
  "music": {
    "evening": {
      "phrases": [
        {
          "section": "all",
          "seconds": 29.0909,
          "files": {
            "main": {
              "url": "evening/evening@1.wav",
              "start": 0,
              "frames": 1396364,
              "sampleRate": 48000
            }
          }
        }
      ]
    }
  }
}
```

<!-- fields: BankPhrase -->

| Field     | What it is                                                                                                                   |
| --------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `section` | Needed. What the stretch is called. `state()` tells it while it plays                                                        |
| `seconds` | Needed, 0.1 to 3,600. From its beginning to the next one's. What still sounds then rings on over it, so a file may be longer |
| `files`   | `main` is always there, and each layer is under its own name. All of them begin together, on one frame                       |
| `notes`   | For live music, under the name of each part: a list of its [notes](#music-from-notes), 10,000 at most                        |

One of `files` and `notes` is needed. A phrase whose files have not come is left
out, and the next one plays.

After the last phrase comes the first, also where the piece has no `"loop"`. It does so
too where that is `false`, and the answers of a bake and of a rehearsal say so then. A piece
that is to end, with its last chord ringing out, gets a section with nothing in it at its
end, as long as that chord rings, and the game asks for no music there. As a
[sting](#stings) a piece is played once. So where
the closed hat of a kit ends the open one ([its drums](./pieces.md#the-drums-of-a-kit)),
one at the start of a piece ends the open one at its end.

### Music from notes

With `"live": true` nothing is fetched but instruments, and a dial can turn a
control of one in the middle of a phrase. Each part says what plays it:

<!-- example: examples/headless/live-music.ts -->

```ts
// Music that a game plays from notes while it runs, and not from files, so that
// a dial can turn a control of an instrument in the middle of a phrase.

import { NODE_DEVICES } from '@kieranklaassen/live-mix'
import { describeStockWasmDevice } from '@kieranklaassen/live-mix/dsp'
import { createGameAudio } from '@kieranklaassen/live-mix/game'

/** The notes of a phrase of four seconds: a low A twice a second, and three keys over it. */
const notes = {
  pulse: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((at) => {
    return { at, seconds: 0.4, note: 33, velocity: at % 1 === 0 ? 0.9 : 0.6 }
  }),
  keys: [
    { at: 0, seconds: 1.8, note: 60, velocity: 0.5 },
    { at: 1, seconds: 1.8, note: 64, velocity: 0.4 },
    { at: 2, seconds: 1.9, note: 67, velocity: 0.5 },
  ],
}

const bank = {
  dials: { danger: 0 },
  rooms: { cave: { space: 'cave' } },
  music: {
    watch: {
      live: true,
      layers: { calm: { parts: ['keys'], when: { danger: [0, 0.5] } } },
      parts: {
        pulse: {
          patch: { instrument: { deviceId: 'ladder-bass' }, effects: [{ deviceId: 'tape' }] },
          level: -6,
          turns: [{ dial: 'danger', param: 'cutoff', from: 200, to: 3000 }],
        },
        keys: { patch: { instrument: { deviceId: 'felt-piano' } }, pan: 0.2, room: -6 },
      },
      phrases: [{ section: 'A', seconds: 4, notes }],
    },
  },
}

const audio = createGameAudio({
  bank,
  device: (id) => describeStockWasmDevice(id) ?? NODE_DEVICES.find((each) => each.id === id),
})
audio.room('cave')
audio.music('watch')

addEventListener('pointerdown', () => audio.wake())
addEventListener('pointermove', ({ clientX }) => audio.dial('danger', clientX / innerWidth))
await audio.prepare()
```

<!-- fields: BankPart -->

| Field of a part | What it is                                                                                                                                                                                                           | Unless given          |
| --------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- |
| `patch`         | Needed, but beside a `piece`: there a bake takes it from the piece. A [patch](./factory.md#a-patch): its `instrument`, and `effects` after it, 32 at most. `id`, `name`, `category` and `description` are for people | -                     |
| `level`         | -60 to 24 dB                                                                                                                                                                                                         | 0                     |
| `pan`           | -1 to 1                                                                                                                                                                                                              | 0                     |
| `room`          | How much of it goes into the room, -60 to 24 dB                                                                                                                                                                      | None does             |
| `layer`         | The layer it is in. It counts before the `parts` of a layer                                                                                                                                                          | The one that names it |
| `turns`         | What the dials turn on it, 32 at most                                                                                                                                                                                | None                  |

A device in a patch has `deviceId`, and `preset`, `params` and `bypass` where they
are wanted. A note maker in the patch, `maker`, is read and not played: the notes go
straight to the instrument, and nothing says so.

<!-- fields: BankTurn -->

| Field of a turn | What it is                                                                                                               |
| --------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `dial`          | Needed. The dial that turns it                                                                                           |
| `param`         | Needed. The control, by its name on the device                                                                           |
| `device`        | Which of the part's devices: 0 its instrument, 1 its first effect. 0 unless given                                        |
| `from`, `to`    | Needed. What the control reads with the dial at 0 and at 1. It moves as the control does, so a frequency goes by octaves |

<!-- fields: BankNote -->

| Field of a note | What it is                                                          |
| --------------- | ------------------------------------------------------------------- |
| `at`            | Needed. When it begins, in seconds from where the phrase begins     |
| `seconds`       | Needed. How long it is held                                         |
| `note`          | Needed. A MIDI note, 0 to 127: 60 is middle C. It need not be whole |
| `velocity`      | Needed. How hard it is played, 0 to 1                               |

A control moves every 20 ms, and a note is sent within 5 ms of its time. One that is
more than 0.15 s late, because the page stood still, is not played. A layer that
leaves is not faded: its notes stop coming, and the last ones ring out.

The game engine has no instruments of its own: they are several times its size. A
game hands in what finds them, as the example does. That brings a page to 1,390 KB
minified, 398 KB gzipped, whether it takes one device out of `/dsp` or all of them,
and each device fetches its WebAssembly when it is first played.

A part whose device cannot be had is left out and said. When none is left, the music
is silence.

A bake takes the notes from the `piece`. Under a [pedal](./pieces.md#the-sustain-pedal)
each is as long as it rings there, or one round of the piece at most. What a game does
not do while it runs is left out, and the answer names it: the effects of a group and of
the mix, the spaces, `duck`, `range`, and what `moves` in a section or over the whole
piece. How hard a note is struck is kept, so `dynamics` are heard but for how a held
note grows and falls. Whatever is left out of a part, it is as loud as its role and its
`level` have it in the piece.

### A player of your own

`"player": "radio"` has the music played by something the game hands in under that
name: `createGameAudio({ bank, players: { radio } })`. It is a function that is
given `engine` (`engine.context` is the audio context), `out` (where its sound
goes), `room` (what goes in there is heard in the room), `name`, `music` and `seed`,
and answers with a player, or with a promise of one:

<!-- fields: MusicPlayer -->

| Method                               | What it does                                                                                                                               |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `begin(at)`                          | Begins at `at`, in the time of the context. Called once                                                                                    |
| `schedule(until, { dials, layers })` | Puts all that sounds before `until` on the timeline. Called often, about a second ahead, and after `end` too, for what is left before that |
| `phraseEnd(time)`                    | Where the phrase that sounds at `time` ends, or `null`. Then it can change after 22 s only                                                 |
| `end(at)`                            | Nothing begins at `at` or later. What sounds then rings out                                                                                |
| `dispose()`                          | It is over                                                                                                                                 |

A player that throws is taken out, and the rest goes on. A [rehearsal](#bake-and-rehearse)
has none of the game's code, so this music is missing there, and the report says why.

## Stings

A short piece over the music, such as a find or a win: `audio.sting('found')`. The
music steps back under it and goes on where it would have been.

<!-- fields: BankSting -->

| Field                          | What it is                                               |
| ------------------------------ | -------------------------------------------------------- |
| `sound`, `variations`, `files` | As for a sound                                           |
| `piece`                        | A piece in place of a sound, as in [music](#music)       |
| `level`                        | -60 to 24 dB, 0 unless given                             |
| `under`                        | How far the music steps back, 0 to 60 dB, 9 unless given |

It begins 0.05 s after the next turn of the engine, which comes ten times a second.
It does not wait for a beat of the music, so a sting that has a pulse of its own
does not sit on it. A short one with no pulse is safest. As a sting a piece is played
once, so a hand that [performs](./performing.md) it slows down for its end. In the music
it does not.

With a `sound` in place of a piece it is a blow that stands alone: the music goes back
by `under` dB for it, which it does for none of the `sounds`.

The music comes back with a time constant of 0.6 s. Of two stings at once both are
heard, and the music stays back for the longer one. It does so for all of a sting,
which goes on until it is 60 dB under its loudest. Under a
[pedal](./pieces.md#the-sustain-pedal) that is long: a chord on a piano in a bar of
three seconds was over after 3.1 s, and with `"pedal": "chords"` after 8.8 s. The answer
of a bake says so then.

## Ambience

One ambience is on at a time: `audio.ambience('outside')`, or `null` for none. From
one to the next takes four seconds, or [a time of its own](#at-once-or-in-a-time-of-its-own).

<!-- fields: BankAmbience -->

| Field          | What it is                                                         | At most |
| -------------- | ------------------------------------------------------------------ | ------- |
| `beds`         | Sounds that go round under everything, by name                     | 16      |
| `now_and_then` | Sounds that come by themselves, by the names they have in `sounds` | 64      |

<!-- fields: BankBed -->

| Field of a bed                 | What it is                                                                                                      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `sound`, `variations`, `files` | As for a sound. Only the first variation is heard. It goes round, so its recipe has to have `"loop": true`      |
| `level`                        | -60 to 24 dB, 0 unless given                                                                                    |
| `dial`                         | The dial that turns it up: nothing at 0, all of it at 1. Its square is what is heard, so half way is 12 dB down |

<!-- fields: BankMoment -->

| Field of a moment | What it is                                                                           |
| ----------------- | ------------------------------------------------------------------------------------ |
| `every`           | Needed. The least and the most time from one to the next, 0.1 to 3,600 s: `[25, 70]` |
| `when`            | When it comes at all, by dials, written as for a layer                               |
| `level`           | dB on top of what the sound has, 0 unless given                                      |

Each draws its own waits, and its clock runs only while it is wanted: an owl that
waits for the night has not used up its wait during the day, and one of a place that
is left goes on with its wait when the place is on again. The first wait is anything
from nothing to the most, so that a place does not begin with silence. A sound that
is `placed` comes from another side each time, one metre away, so its distance is up
to its `level`.

## Rooms

`audio.room('cellar')` puts whoever listens into a room, and `null` into none.

<!-- fields: BankRoom -->

| Field    | What it is                                                               |
| -------- | ------------------------------------------------------------------------ |
| `space`  | A place by its name, or its measures. Without it the room is dry         |
| `wet`    | How much of it is heard, -60 to 24 dB, 0 unless given                    |
| `muffle` | From 0 to 1, how much its walls keep out of the ambience. 0 unless given |

What is heard in it: sounds that are `placed`, the placed moments of the ambience, a
line that is said from somewhere, and the parts of live music with a `room`. Music
from files, stings and beds are not.

From one room to the next takes four seconds, or [a time of its
own](#at-once-or-in-a-time-of-its-own), and what the first one was given rings out in it.
Somebody who turns round in the door is back at once. Where there was no
room before, the new one rings at once, and its walls close in four seconds. Only a
room that is named before the first press, or within 0.2 s of it, has its walls from
the beginning.

A `muffle` of 0.5 takes 6 dB off the ambience and puts a low-pass at 900 Hz on it,
and 1 takes 21 dB, with the low-pass at 300 Hz.

The places, each with the seconds it takes to fall by 60 dB: `box` 0.12, `car` 0.15,
`closet` 0.2, `small room` 0.35, `living room` 0.5, `workshop` 0.8, `tiled room`
1.1, `wooden barn` 1.1, `forest` 1.2, `corridor` 1.3, `outdoors` 1.4, `garage` 1.5,
`street` 1.6, `stone cellar` 1.8, `hall` 2.2, `sewer` 2.6, `tunnel` 3.2, `canyon` 4,
`church` 4.5, `cave` 4.5 and `cathedral` 7.5. A sound effect can be made in the same
ones ([places](./sound-recipes.md#places)), and `SPACES` has all their measures. A
sound that already has a place in its recipe is heard in both.

A place of your own is written with these:

<!-- fields: SpaceOptions -->

| Measure                 | Range              | Unless given | What it is                                                                                           |
| ----------------------- | ------------------ | ------------ | ---------------------------------------------------------------------------------------------------- |
| `decaySec`              | 0.1 to 30          | 5            | How long it takes to fall by 60 dB                                                                   |
| `predelaySec`           | 0 to 0.5           | 0.02         | The silence before it                                                                                |
| `attackSec`             | 0 to 0.5           | 0.04         | How long it takes to swell                                                                           |
| `brightHz`              | 200 to 20,000      | 7,000        | Where its top end starts                                                                             |
| `darkHz`                | 100 to 20,000      | 900          | Where its top end has fallen to at the end. Over `brightHz` it is taken as that, and nothing says so |
| `lowCutHz`              | 0 to 1,000         | 160          | Below this it is thinned out                                                                         |
| `levelDb`               | -24 to 12          | 0            | How loud it comes back                                                                               |
| `grain`                 | 0 to 1             | 0            | From smooth to separate echoes                                                                       |
| `driveDb`               | 0 to 36            | 0            | How hard what goes in is pushed into saturation                                                      |
| `driftCents`, `driftHz` | 0 to 50, 0.05 to 8 | 0, 0.5       | How far its tail wanders in pitch, and how fast                                                      |
| `seed`                  | 0 to 4294967295    | 24301        | Another seed is another room of the same measures                                                    |

## Dials

A dial is a number from 0 to 1 that stands for something in the game: danger, night,
how hard it rains. `audio.dial('storm', 0.8)` turns it. Layers, beds, moments and
the controls of live music go by it.

A game sets it in steps, and it glides there: two thirds of the way in a second.
What is in already leaves only when its dial has gone 0.05 past the mark, so a dial
that trembles on a mark changes nothing. Before the first press it jumps, since
nobody has heard it anywhere else.

A value outside 0 to 1 is brought inside. `state().dials` tells where each of them
is on its way.

## Speech

`audio.say('welcome')` has a line said, in its turn. Two people who speak at once
are not understood, so one line is heard at a time.

<!-- fields: BankLine -->

| Field   | What it is                                                                                              |
| ------- | ------------------------------------------------------------------------------------------------------- |
| `file`  | A recording, by its path from the bank's folder. It needs no `start` and no `frames`                    |
| `files` | What a bake made of it. With several, one of them is said, as with variations                           |
| `who`   | Who says it. Two lines of one speaker follow closer on each other                                       |
| `text`  | What is said, 2,000 characters at most. Only people read it                                             |
| `level` | -60 to 40 dB. A bake measures it. Left out, the engine measures the recording and brings it to -19 LUFS |

One of `file` and `files` is needed.

- **The queue.** Between two lines there is a breath: 0.35 s for one speaker, 0.6 s
  between two. Six wait at most. One waits 30 s for its turn and 2.5 s for its file,
  and is then dropped. A line that is being said or waits already is not asked for
  twice.
- **`urgent: true`** goes ahead of all that wait but other urgent ones. It lets a
  line finish that is over within 2.5 s or is urgent itself, and cuts any other.
- **Silence** at both ends of a recording is not played: it begins 60 ms before the
  first word and ends 150 ms after the last.
- **The rest steps back**: the music by 9 dB and the ambience by 6, through all the
  pauses of a line. They begin to come back about 0.8 s after it. Effects do not
  step back.
- **A place**: with `x`, `distance` or `behind` it is heard from there, and never
  more than 6 dB softer. Without them it is a narrator's.
- **`audio.hush()`** ends what is being said in 0.4 s, and forgets what waits.

## The mix

The four groups are `music` (stings among it), `ambience`, `effects` and `voice`.

`mix` in the bank sets their levels for good. `audio.volume('music', 0.5)` is for
the player's own settings, for a group or for `'all'`, from 0 to 1. It is heard as
its square: 0.5 is 12 dB down. A volume that is set before the first press holds
from the beginning.

Music that is turned down there makes room for a voice, and in a bank with no line nobody speaks.
So a bake and a rehearsal have it among what is [to be put right](#bake-and-rehearse) where the
music is 6 dB or more under the rest and no line is in the bank.

<!-- fields: BankMix -->

| Field                                   | What it is                                                                   |
| --------------------------------------- | ---------------------------------------------------------------------------- |
| `music`, `ambience`, `effects`, `voice` | The level of that group, -60 to 24 dB, 0 unless given                        |
| `ceiling`                               | The true peak over which nothing comes out, -6 to -0.5 dBTP, -1 unless given |

A limiter at the end keeps the whole under the `ceiling`, and one of its own keeps the voice
under -4 dBTP, so that a shout does not turn the music down. Under a `ceiling` lower than
that it does. What comes in over the ceiling is held down with all else that sounds then,
so where a lower one is asked for, turn the groups down as well.

## `createGameAudio`

<!-- fields: GameAudioOptions -->

| Option        | What it is                                                                                                                                                                                                                                                                                         | Unless given            |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------- |
| `bank`        | Needed. The bank, as it came out of JSON                                                                                                                                                                                                                                                           | -                       |
| `base`        | The address of the folder its files are in, with a slash at the end                                                                                                                                                                                                                                | The page's own          |
| `load`        | Fetches a file: gets an address, answers with a promise of an `ArrayBuffer`                                                                                                                                                                                                                        | `fetch`                 |
| `render`      | Makes a sound that has no files: gets the thing out of the bank and the number of the variation, and answers with a promise of `{ channels, sampleRate }`                                                                                                                                          | Such a sound is missing |
| `device`      | Finds an instrument or an effect by its id, for [music from notes](#music-from-notes)                                                                                                                                                                                                              | There are none          |
| `players`     | Players of the game's own, by name                                                                                                                                                                                                                                                                 | None                    |
| `seed`        | What all chance is drawn from                                                                                                                                                                                                                                                                      | 1                       |
| `budgetBytes` | How much decoded sound is kept. What plays is kept beside it, however much that is ([more](#loading-and-memory))                                                                                                                                                                                   | 96 MB                   |
| `onEvent`     | Is told of each thing as it happens                                                                                                                                                                                                                                                                | -                       |
| `meters`      | Makes what measures the mix: gets the audio context, and answers with a node for any of `music`, `ambience`, `effects`, `voice`, `rooms` and `mix`, which hears that group as it is heard. `rooms` is what the rooms give back of all four, and `mix` is all of it as it comes to the last ceiling | Nothing measures        |
| `context`     | Makes the audio context. It is called again when one will not start, and closed at the end                                                                                                                                                                                                         | `new AudioContext()`    |
| `clock`       | `now()` in seconds and `every(seconds, run)`, which answers with what stops it. Where nothing plays aloud a program hands in one that it moves itself ([an example](#without-a-page))                                                                                                              | The context's own time  |

Nothing is loaded or made before `prepare` or `wake`.

### What a game calls

No call throws, whatever goes wrong, and none has to wait for another.

<!-- fields: GameAudio -->

| Call                                                                        | What it does                                                                                                                                                                   |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `prepare(names?)`                                                           | Loads what the first minute needs, or what is named. Settles within five seconds ([more](#loading-and-memory))                                                                 |
| `wake()`                                                                    | Lets the sound run. Call it from every press                                                                                                                                   |
| `play(name, { x, distance, behind, id, strength, level })`                  | Plays a sound once, if it may                                                                                                                                                  |
| `hold(name, id, { x, distance, behind, strength, level })`                  | Keeps a sound going for one thing. Without a place it stays where it was                                                                                                       |
| `letGo(name, id)`                                                           | Ends that                                                                                                                                                                      |
| `music(name, { over })`, `ambience(name, { over })`, `room(name, { over })` | What is wished for from now on, or `null` for none, and in how many seconds where that is said ([more](#at-once-or-in-a-time-of-its-own)). The same wish again changes nothing |
| `sting(name)`                                                               | Lays a short piece over the music                                                                                                                                              |
| `dial(name, value)`                                                         | Turns a dial                                                                                                                                                                   |
| `say(line, { urgent, x, distance, behind })`, `hush()`                      | Has a line said, and ends all speech                                                                                                                                           |
| `volume(group, value)`                                                      | Sets a volume from 0 to 1                                                                                                                                                      |
| `mute(on)`                                                                  | Shuts the sound, which goes on unheard, or lets it out                                                                                                                         |
| `pause()`, `resume()`                                                       | Everything stands still where it is, and goes on from there                                                                                                                    |
| `reset()`                                                                   | Lets go what is held and forgets gaps, waits and lines: for a game that begins again. Music, ambience and room stay                                                            |
| `state()`                                                                   | How it all stands                                                                                                                                                              |
| `dispose()`                                                                 | Fades what sounds and gives everything back. Every call after it does nothing                                                                                                  |

### Before the first press, and out of sight

`wake()` from the first press lets the sound out within 0.35 s. What a game wished
for before that, its music, its ambience and its room, begins then. A `play`, a
`sting` or a `say` before that is dropped, and one in the very press that wakes the
sound mostly comes too early as well.

With `pause()` nothing is heard and no time passes, and what is asked for once is
dropped. A page that nobody looks at is paused by itself, and goes on when it is
seen again. With `mute(true)` time goes on, and what is asked for once is dropped as
well.

A browser can stop the sound of a page and never start it again. A context that does
not run within 1.5 s of being asked gets the next press as well, and is then made
anew, with the music, the ambience, the room, the dials and the volumes as they
were.

### What it tells

`state()` answers with:

<!-- fields: GameAudioState -->

| Field               | What it is                                                                                                                                             |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `running`           | `waiting` (for a press), `running`, `paused`, `unavailable` (there is no audio here) or `over`                                                         |
| `music`             | `playing`, `wished`, `section`, `layers` and `sting`                                                                                                   |
| `ambience`, `room`  | What is wished for                                                                                                                                     |
| `dials`             | Where each of them is on its way                                                                                                                       |
| `saying`, `waiting` | The line that is heard, and those that wait                                                                                                            |
| `played`            | How many of each sound, sting and line were heard                                                                                                      |
| `dropped`           | How many were not, by name and reason: `gap`, `voices`, `priority`, `silent` (nothing is heard just now), `missing` or `late` (a line waited too long) |
| `missing`           | What could not be had, each as a sentence. What was wrong in the bank comes first                                                                      |
| `bytes`             | Decoded sound that is held                                                                                                                             |

A name that the bank does not have is silence, and stands in `missing`:
`The bank has no sound called "stpe".`

`onEvent` is told `{ at, what, name, why }` for each thing: `played`, `dropped`
(with `why`), `held`, `let go`, `music`, `music over`, `layer in`, `layer out`,
`sting`, `ambience`, `room`, `line` and `line over`. With `music over` a piece begins
to fade. Its layers go with it, and are not told of. It is told once, and no more where the
piece is then let go of sooner than that. `at` is when it is heard, which can be a second
from now. It may call the next thing at once.

### Loading and memory

A minute of decoded sound in two channels is 23 MB, so a game cannot hold all it
has. Up to `budgetBytes` are kept, and what was used longest ago goes first. The
next time that is asked for, it is fetched again.

What sounds, the beds that are on, and the music that plays or is wished for never
go. With long music that alone can be more than `budgetBytes`, and a quarter of it
is kept for the rest even then. Lines take a quarter at most, but for those that
wait or are being said.

A sound that is not there yet when it is asked for is dropped as `missing`, and is
loaded for the next time. So load ahead:

- `prepare()` loads the music and the ambience that are wished for, or the first of
  the bank, makes the rooms, and loads sounds and stings in the order of the bank up
  to a quarter of `budgetBytes`.
- `prepare({ sounds, stings, music, lines, ambience, rooms })` loads what is in these
  lists of names, and makes the rooms. Call it again before each level.

A room that was made ahead still holds the page for a moment when somebody steps into
it, since the browser has its own part to do then. For a `cathedral`, the longest,
that was about a third of what the step takes without, in Chromium 158.

A piece begins as soon as its first phrase is there, and the rest comes four files
at a time. A line that is asked for waits 2.5 s for its file.

A file that could not be had is said once, and asked for again after 30 s at the
earliest.

### Before there are files

A bank that is still being written can be heard without a bake. `render` makes a
sound in the page, out of its recipe:

<!-- example: examples/headless/unbaked-bank.ts -->

```ts
// A bank heard in a page before anything of it was baked: the page makes each
// sound out of its recipe. This is for whoever is still writing the bank. A game
// that ships has files, which are there sooner and leave the page alone.

import { createGameAudio, type SoundSource } from '@kieranklaassen/live-mix/game'
import { issueLine, readRecipe, renderSound } from '@kieranklaassen/live-mix/headless'

const bank = {
  sounds: {
    step: { sound: 'footstep-gravel', variations: 4, gap: 0.2 },
    knock: { sound: { from: 'door-knock', space: 'stone cellar' } },
  },
  ambience: { night: { beds: { crickets: { sound: 'crickets', level: -12 } } } },
}

const audio = createGameAudio({
  bank,
  async render({ sound }: SoundSource, variation) {
    const { value, issues } = readRecipe(typeof sound === 'string' ? { from: sound } : sound)
    if (!value) throw new Error(issues.map(issueLine).join(', '))
    return renderSound(value, { variation })
  },
})

addEventListener('pointerdown', () => audio.wake())
addEventListener('keydown', ({ key }) => audio.play(key === 'k' ? 'knock' : 'step'))
audio.ambience('night')
await audio.prepare()
```

It serves sounds, stings with a `sound`, and beds. Music that was not baked is
silence:
`The music "evening" cannot be played: it has no phrases to play, so it was not baked yet.`

It brings the recipes and what makes them into the page, which loads 3.2 MB of code
for it.

### Without a page

A test of a game can ask in Node what is played and what is dropped. What a page has
by itself is handed in: a context, a clock, and what makes the sounds.

<!-- example: examples/headless/game-in-a-test.ts -->

```ts
// What a game plays and what it drops, asked with no page, as a test asks it.
// Nothing sounds: the context is a stand-in, and the time is moved by hand.

import { createGameAudio } from '@kieranklaassen/live-mix/game'
import { asAudioContext, createMockOfflineContext } from '@kieranklaassen/live-mix/testing'

const bank = { sounds: { step: { sound: 'footstep-snow', gap: 0.2 } } }
const context = asAudioContext(createMockOfflineContext({ sampleRate: 48_000, length: 480_000 }))
const second = { channels: [new Float32Array(48_000)], sampleRate: 48_000 }

let now = 0
const turns = new Set<() => void>()

const audio = createGameAudio({
  bank,
  context: () => context,
  render: () => Promise.resolve(second),
  clock: {
    now: () => now,
    every(_, turn) {
      turns.add(turn)
      return () => turns.delete(turn)
    },
  },
})
await audio.prepare()
audio.wake()

for (const at of [0, 0.1, 0.2]) {
  now = at
  for (const turn of turns) turn()
  audio.play('step')
}
// A name that the bank does not have.
audio.play('stpe')

const { played, dropped, missing } = audio.state()
console.log({ played, dropped, missing })
```

`node game-in-a-test.ts` prints this ([what it runs
in](./headless.md#the-same-from-code)):

```
{
  played: { step: 2 },
  dropped: { step: { gap: 1 }, stpe: { missing: 1 } },
  missing: [
    'The mix does without audio worklets: AudioWorkletNode is not defined. Plainer nodes turn the music down under a voice and hold the loud moments, less exactly, and no change to the bank brings them back.',
    'The bank has no sound called "stpe".'
  ]
}
```

It has to be the stand-in for an offline context. The one for a live context,
`createMockContext`, lacks what a game listens for: `prepare` breaks off on it and
has nothing ready, so a sound is `missing` when it is first asked for, and in the
loop above all three times.

To have the sound of it as well, import `@kieranklaassen/live-mix/node`, take a
`HeadlessContext` of `@kieranklaassen/live-mix/headless` for the context, move the
clock in a `suspend` of it every tenth of a second, and render real sounds. What
`startRendering` answers with is what the game would play.

### A page without worklets

Browsers have audio worklets only on a page that came over https or from the machine
itself. On any other, plain nodes turn the music down under a voice and hold the
loud moments, less exactly, and `missing` says so. Instruments of live music that
run in a worklet cannot be had there.

## Bake and rehearse

Two tools make a bank into a game's files, and play it before there is a game. How an
agent goes about it, and what makes the music of a game work, is in the skill
[make-game-audio](https://github.com/kieranklaassen/live-mix/tree/main/skills/make-game-audio).

`bake_game_audio` makes everything in a bank into one folder, which the game ships:

```sh
live-mix bake-game-audio bank=mountain-hut.json --out public
```

````
mountain-hut is baked: 10 things were made.
folder: /home/you/my-game/public/game_audio/mountain-hut
bank: /home/you/my-game/public/game_audio/mountain-hut/bank.json
made: sounds.step, sounds.plank, sounds.door, sounds.bell, sounds.fire, sounds.owl, music.evening, stings.found, ambience.outside.beds.wind and ambience.outside.beds.storm

A player fetches 8.5 MB in 33 files: 4.3 MB of music, 3.7 MB of sounds, 429 KB of beds and 48 KB of stings. The largest: music.evening (4.3 MB), sounds.owl (1.3 MB) and sounds.step (740 KB).
Once it is decoded that is 95.1 MB. The largest: music.evening (74.4 MB), sounds.fire (4.4 MB) and ambience.outside.beds.wind (4.4 MB).

dials: "storm" turns ambience.outside.beds.storm and ambience.outside.now_and_then.owl. "danger" turns music.evening.layers.drums.

The game plays it with createGameAudio({ bank, base }) of @kieranklaassen/live-mix/game, as in the code below, which lies there as how-to-play.md too. What else it can say, what is loaded when, and a page to try the folder are in music_guide under "game-code".

For the person, with the folder: pass this on as it stands. The names in it are those of this bank.
How long the music plays before nothing new comes: "evening" 72.7 s.
How long until the music follows a dial that is turned from one end to the other: "evening" up to 16.4 s, since a layer comes and goes where a section ends.
```sh
npm install --allow-git=root github:kieranklaassen/live-mix
```
```js
import { createGameAudio } from '@kieranklaassen/live-mix/game'

const base = '/game_audio/mountain-hut/'
const bank = await (await fetch(`${base}bank.json`)).json()
const audio = createGameAudio({ bank, base })
// A browser lets nothing sound before a press.
for (const press of ['pointerdown', 'keydown']) addEventListener(press, () => audio.wake())

// How things are. Say it as often as you like, with null for none, and a dial from 0 to 1.
audio.music('evening')
audio.ambience('outside')
audio.room('open') // or 'hut', 'cellar'
audio.dial('storm', 0.3) // or 'danger'
await audio.prepare()

// What goes on. Say it with every picture: 1.6 seconds after the last word of it, it ends.
audio.hold('fire', 'fire')

// What happens once.
audio.play('step') // or 'plank', 'door', 'bell', 'owl'
audio.sting('found')
```
````

| Input of `bake_game_audio` | What it is                                                                                                                     |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `bank`                     | A whole bank. Its `title` names the folder                                                                                     |
| `from`                     | In place of it, the name of a rehearsal (`mountain-hut@2`), or of a bake that goes on                                          |
| `format`                   | `opus` unless given, `mp3` or `wav`: of music, stings, lines, beds and effects over five seconds. Short effects are always WAV |
| `folder`                   | The folder that the files of the lines are in                                                                                  |
| `check`                    | `true` says what is wrong, what a bake would make and what stands there already. Nothing is made and nothing is written        |
| `tidy`                     | `true` takes away the files of earlier bakes that this bank does not name, once it is baked                                    |
| `stop`                     | `true` ends the bake in `from`                                                                                                 |

- **The folder** has `bank.json`, which the game reads, `bake.json`, which the next
  bake reads, `how-to-play.md`, which is the code of the answer for whoever writes the
  game, and `sounds`, `ambience`, `stings`, `lines` and `music`. The code is written again
  when the names in the bank are others. A file of that name that you put there or changed
  stays as it is, and the answer does not name it then. From the first
  bake that was done on, it is the same one at each bake of that title, and no other
  title is baked into it. A file that is made anew keeps its name. A browser that holds
  on to the one before plays that with the new bank, so give each version of a game an
  address of its own, in `base`. All of it can go out with the game: what a recording of
  yours is called, and where it lies, is not in there.
- **A second bake makes only what changed.** A level, a dial or a room costs
  nothing. After an update of live-mix it makes everything anew, once, for another build
  can make a sound otherwise. Nothing that a bake did not make is written over. A bake
  knows its own files by their names alone: one that somebody changed by hand is written
  over when its sound is made anew, and goes with `"tidy"` once nothing uses it. A file
  under a name of its own stays.
- **Files that are not used any more** stay, and are named. With `"tidy": true` they go
  once the bank is baked, and the answer says how many went and what they weighed. Only what
  `bake.json` names as written by a bake goes, and only out of the folder of this title.
  `bank.json`, `bake.json` and `how-to-play.md` never go, and what is a link by now stays and is named.
  Where a bake did not come to its end nothing goes, since the bank from before still plays
  them.
- **By the name of a rehearsal** with no version its newest one is baked, and the
  answer says which that was. While a newer one is being made, wait for that first,
  or bake the one before it by its version.
- **A piece** becomes a phrase for each of its sections, 256 at most, and a file for
  each layer. The layers are added up in the game, so a compressor, a drive, a tape or a
  limiter that parts of several layers share is left out, and named. Of a
  [ready chain](./pieces.md#a-chain-by-name) its EQ and its width are left then, and
  music in one layer keeps all of it. The limiter at the end of a piece is in no file,
  and what it held down stands out again in the game. So the piece above asks for -16
  LUFS: the louder it is asked, the more that limiter holds, and the louder it is in
  the game without it. More than 2 dB of that is told. A section that comes again
  unchanged is one file, played as it was the first time. It is another one where the
  sections around it do something else to it: to a note that is written on into the
  next one, to an open hat that a closed one ends there, or with strokes that a part of
  it has a `duck` for. What only a room, an echo or a slow release has left of it by
  then is moved as it was after the first of them.
  In a piece with `"performing"` most of its returns are takes of their own, each with a
  file. What a hand plays goes as deep there as it does in the piece, and in live music
  the `velocity` of each note has it.
- **A phrase begins with its instruments at rest**, since a game can play it after any
  other. In the piece they run on, and one plays another way where it does something to
  what it still has in it, or where its waves go on by themselves. `turned-time` was up
  to 17 dB louder or softer in a phrase, `climbing-gong` up to 12 dB, `magnet-piano` and
  `ladder-bass` about 5 dB, and three in four of all instruments less than 2 dB. One of
  recordings has nothing of that. The first tenth of a second of a phrase can be a little
  louder as well: `sub-bass` by up to 2.4 dB, `ladder-bass` by up to 5.0 dB. A recording
  of strings or of wind begins up to a quarter of a second before its beat, to be heard
  on it, and the first notes of a phrase are without that.
- **What [moves over the whole piece](./pieces.md#over-the-whole-piece)** goes on from
  phrase to phrase, so a section that comes again is another file in each layer that
  it moves. It is the same one where an LFO is at the same place of its round by then.
  The next round of the piece plays the same files, so there all of it begins again:
  what does not end where it began jumps back at that seam, and the answer names it.
  Let it end where it begins, and give an LFO a round that goes into the beats of the
  piece.
- **What [moves in a section](./pieces.md#to-and-fro) ends with it**, in a game as in the
  piece. A level that was taken down to -9 dB is back at 0 where the next section begins, and
  a note that still sounds there comes up by those 9 dB. The answers name each place of more
  than 6 dB, with what carries it over.
- **What rings on after a phrase** is in its file, once for each layer, so many short
  sections take more memory than a few long ones. Sixteen bars at 84 beats a minute, as
  three layers with a hall, were 66.1 MB decoded as eight sections of two bars, and
  54.2 MB as two of eight with the same notes.
- **Under a [pedal](./pieces.md#the-sustain-pedal)** a phrase rings on over the one
  that follows it in the form, until the pedal comes up there. What a phrase rings on
  with is in its file, and with it what the sections after it do to that: one that
  turns the part down turns down what still rings. So a section that comes again is
  another file where the pedal comes up at another time after it, or where what still
  rings is moved another way there. Two phrases of 8 s, on a piano whose recordings are
  long, were 6.1 MB decoded with `"chords"`. With `"down"` each rang on for 13.7 s, and
  they were 15.8 MB. A piece without `"loop"` goes round in a game too. Its pedal comes
  up where the next round begins, so its last notes do not lie over the first, and a
  hand that [performs](./performing.md) it does not slow down at its end. How loud the
  phrases are is measured beside the piece without that slowing too.
- **ffmpeg** writes Opus in WebM and MP3. Without it all is WAV, which is about nine
  times as much for what would have been packed.
- **What is worth a look** is named: a held sound or a bed that does not go round,
  one that is far louder than the others, a section that is over 1 dB louder or softer
  beside the rest than in its piece, a part that its instrument plays over 1 dB louder or
  softer where a phrase begins with it at rest, a break that a dial leaves in music, a layer
  that is silent, a line that is not there, and every recording that did not come with the
  package, with the credit it asks for.
- **What is to be put right** in the music comes before that, numbered, each with the change
  that does it. That goes into the bank, also where the bank has the piece by its name.
  Where somebody has to write more for it, the line says how many sections that takes and
  where in the bank they go. First comes music with a hole in it: a dial can stand so that
  next to nothing is left of one of its sections (`gap_in_music` below says how little). The
  line says which parts need notes in that section. Where the ranges of two layers do not
  meet, it has the change after which the first one stays in until the next one comes. Then
  come [notes that do not go together](#notes-that-do-not-go-together). To be put right is
  also a danger, by its name, that is less than 3 dB louder than the calm music: all pieces
  come out equally loud, so the calm one gets a `level` 6 dB lower. It is music in which
  nothing new comes after less than half a minute, in whatever order its form has its
  sections, and music whose sections last for less than 20 s when each is counted once,
  however long its form is. Beside other music it is a section of more than 8 s too, since a
  piece is left where one ends. The change writes the same bars in shorter sections, and
  plays what has 20 s or more of its own three times, the second time with one part at rest,
  so no note in it is new. Of what has less, has layers or has no part that can rest, the
  line has the change with an empty place for each section that is still to be written,
  between those that are there. Music of less than 15 s in a bank with longer music may be a
  tune that is heard once, where it is no danger by its name: its line says how it is
  written under `stings` too, and it counts as the calm music only where there is no other.
  It is as well a `mix` that makes room for a voice in a bank with no line: the change
  brings the music up to the rest, or the rest back to 0 dB where it was turned up. And it
  is music with the notes of an example of the guide, which shows only how a piece is
  written. Four of them are told in full. Nothing is refused for them. What a bake says for
  the person who gets the folder has a sentence for each that still stands, and how long the
  music plays before nothing new comes. Where a layer goes by a dial it also has how long the
  music takes at the most to follow one that is turned from 0 to 1 or back: until the dial has
  glided past the mark, a second more, and the longest section. With sections of 4 s and a mark
  at 0.5 that is 5.8 s. Of more than two layers that come at once the others come a section later,
  and one that takes longer than a section to swell in goes only once it has. Both are in the
  figure, and a layer with a `chance` is not. Held against the engine, two of 4,260 made-up banks
  took longer than was told, by 0.4 s at most. Where the dial was turned back within 14 s, 17 of
  1,100 did, by 1.6 s at most.
  Some music is short for a reason, and hears nothing of its round: a piece that is written to
  end, with `"loop": false` or with nothing in its last section, and music that is a menu, an
  intro, an alarm or a win by its name. Nor is music that is a race, a party or an escape by
  its name taken for a calm one.
- **With mistakes** in the bank nothing is written, and all of them are told at
  once.
- `variations` that are left out come from the recipe there, and a part of live
  music beside a `piece` needs no `patch`: the bake takes it from the piece.

`rehearse_game_audio` plays a bank with a script of what happens, and answers with a WAV
file, a picture and a report: when the music changed and why then, which layers came and
went, how soon nothing new comes in the music, how loud it was with each set of them, how
many of each sound were heard and how many were dropped and why, how far the rest was
under each line, and what is missing. Nothing new comes once the last section that was not
there before is over: in the form `A A B A B B` that is the third. What is to be put right in
the bank's music is numbered after what is wrong with the sound, as a bake has it. Of a sound
that an ambience calls `now_and_then` it says when it was heard, since no script does. How loud
the music was is measured from 2 s after anything in it changed, and not under a line or a
sting. A line is covered when all else together is less than 10 dB under it. That is told as a
problem, with the change to the mix that turns the music and the ambience down as far as it
takes. Where effects or stings are less than 13 dB under it, the answer says which to keep quiet
while somebody speaks, or to give a lower `level`: turned down in the mix, they would be softer
all the time.

No peak of a game comes out over the `ceiling` of its [mix](#the-mix), -1 dBTP unless
given: the limiter at its end holds down what would, and everything that sounds at the same
time with it. The answer says how far it held
the three strongest peaks down and when, what was loud then by its names in the bank,
and for how long there were such peaks in all. Up to 6 dB that is a line under the
loudness of the groups. Over that it is a problem, and what is named there takes a
lower `level`, or all four groups are turned down alike.

The three loudest moments are told with who made them: the groups that came near to the
loudest of them just then, and what was heard in each by its names in the bank, what began
last first. Of the beds of an ambience those are named that were loudest. A moment is 400 ms
long here, which is what a meter calls momentary. The `loudest moment` in the line of the
whole is told over 400 ms too, and before that over 50 ms, which is about as long as a tick.
That one lies some dB higher. To ask what is heard at any other second, have a `stretch` of
the script made around it, `[26, 27]`.

What goes round, a bed or a sound that is held, is told with how long one round of it lasts
and when the first whole one began. A bed begins with the start of its file, and a held
sound somewhere inside of it. Of a sound with several variations it says which one went
round. From this a crack that is heard in the rehearsal is found in the recipe: in a bed
whose rounds last 12 s and begin at 0.1 s, what is heard at 30.6 s is 6.5 s into it.

A rehearsal has all that its script asks for loaded before it begins. In a page a
sound or a sting that `prepare()` did not load is not heard the first time, and is
dropped as `missing`. So name in [`prepare({ ... })`](#loading-and-memory) what a level
needs.

Its report has the [codes](./headless.md#the-report) that any sound can have, but for
those on how it ends, since a rehearsal stops when its time is over. Seven more are of a
rehearsal alone. The last of them is a remark, and the others are problems:

| Code           | What it says                                                                                               |
| -------------- | ---------------------------------------------------------------------------------------------------------- |
| `missing`      | Something that the script asks for could not be had, such as a line whose file is not there                |
| `never_heard`  | Something that it asks for was dropped every time, since too much else was heard or it had waited too long |
| `covered_line` | What plays under a spoken line is too near to it                                                           |
| `held_down`    | So much is loud at once that the end holds the peaks down by more than 6 dB, and all else with them        |
| `cut_music`    | Music was left in the middle of a phrase, since none of its phrases ended in time                          |
| `gap_in_music` | Music all but stops: the layers that a dial has in have no notes in some of its sections, or none is in    |
| `as_made`      | Something came out otherwise than the bank or the script has it, such as a bed that does not go round      |

A section of music is such a hole where it lies 7 dB further under the loudest one with the
same layers in than it does by itself. What each dial would leave of the music, turned by itself
to every place where layers come in or go, comes first in what is to be put right: all of it in
the answer of a bake, and in that of a rehearsal what its script did not come to. So does a dial
between the ranges of two layers that do not meet, where none is in and nothing is always there.
What only two dials together leave is told by a rehearsal that turns both.

Two kinds can be meant, so a bake and a rehearsal only name them as worth a look: a break of less
than 15 dB, in which each layer that is in still has a part that plays, and a section that would
be as soft with every layer in. One in which the tune alone rests is not told.

Where a rehearsal is over before music that was asked for has come, or before a layer that a
dial let go has left, such a remark says with how many `seconds` that is heard. Where that
would be more than 600, the most there are, it says to do that earlier in the script.

<!-- example: examples/scripts/steps.json -->

```json
{
  "bank": {
    "title": "Mountain hut",
    "sounds": { "step": { "sound": "footstep-snow", "placed": true } }
  },
  "script": [{ "at": 0, "play": "step", "every": 0.4, "until": 6, "x": [-1, 1], "distance": 3 }]
}
```

With that in `steps.json`:

```sh
live-mix rehearse-game-audio steps.json
```

```
mountain-hut@1 is made.
file: /home/you/my-game/live-mix/mountain-hut/mountain-hut@1.wav
picture: /home/you/my-game/live-mix/mountain-hut/mountain-hut@1.png
script: 1 cue. To change it, send all of it in "script" beside "from".

filled in or mended:
- seconds: is missing, so it is 11, a little after the last cue

Mountain hut: no problem found. 11.0 s, 2 channels, 48 kHz
```

The figures of the sound come after that, and then what happened:

```
sound | played | dropped
step | 15 | -
```

This script asks for everything in the bank of the hut: the player comes through the
snow, goes in to the fire and then down into the cellar. Saved as
`evening-walk.json`:

<!-- example: examples/scripts/mountain-hut.json -->

```json
[
  { "at": 0, "room": "open", "ambience": "outside", "music": "evening" },
  { "at": 1, "play": "step", "every": 0.5, "until": 14, "x": [-0.8, 0.4], "distance": [6, 1] },
  { "at": 4, "play": "owl", "x": 0.7, "distance": 20 },
  { "at": 10, "dial": { "danger": 1, "storm": 0.9 } },
  { "at": 15, "play": "door", "x": 0.4, "distance": 1 },
  { "at": 16, "room": "hut", "hold": "fire", "until": 30, "x": -0.4, "distance": 3 },
  { "at": 17, "play": "plank", "every": 0.5, "until": 20, "x": [0.4, 0], "distance": 1 },
  { "at": 21, "sting": "found" },
  { "at": 25, "music": null },
  { "at": 27, "play": "bell" },
  { "at": 31, "room": "cellar" },
  { "at": 32, "play": "plank", "every": 0.6, "until": 35, "distance": 1 },
  { "at": 36, "ambience": null }
]
```

```sh
live-mix rehearse-game-audio bank=mountain-hut.json script=evening-walk.json
```

Of the 41 s that come of it the report tells this among other things:

```
each group while it is heard, in LUFS: music -20.5, ambience -33.0, effects -22.4, voice silent, rooms -32.6
loudest, each time over 400 ms: -13.4 LUFS at 18.3 s (music: drums of evening and evening), -13.7 LUFS at 15.2 s (effects: door; music: drums of evening and evening), -14.7 LUFS at 25.6 s (music: drums of evening and evening)
held down at the end, since no peak comes out over -1 dBTP: 2.4 dB at 17 s (effects: plank and fire at 2.9 of its 12 s), 0.7 dB at 19.5 s (effects: plank and fire at 5.4 of its 12 s), 0.2 dB at 13.7 s (effects: step). In all there were such peaks for 0.7 s

music | asked at | the one before ended | began | why then
evening | 0 | - | 0.1 | nothing else played
none | 25 | 29.2 | - | what played went on to the end of its phrase
layers: drums of evening from 14.7 to 29.2 (swells in over 1.5 s)
never came in: music.evening.layers.bells. Who comes in is settled shortly before a phrase begins, by where the dials have got to by then: a dial takes some seconds to glide to where it is turned. No more than 2 come in at one phrase, and one with a "chance" only now and then.

music | a section lasts, in s | nothing new comes after, in s (what plays for ten minutes wants a minute or more) | layers that were in | for, in s | how loud with no line or sting over it, in LUFS (a danger wants 6 dB over the calm)
evening | 14.6 | 72.7 | none | 14.5 | -21.3
evening | 14.6 | 72.7 | drums | 14.5 | -19.8

sound | played | dropped
step | 26 | -
plank | 11 | -
door | 1 | -
bell | 1 | -
fire | 1 | -
owl | 1, at 4 | -
found (sting) | 1 | -

goes round | from | to | a round lasts, in s | the first whole one begins at
wind of outside | 0.1 | 36 | 12 | 0.1
storm of outside | 0.1 | 36 | 12 | 0.1
fire | 16 | 30 | 12 | 26.1
```

`danger` was turned to 1 at 10 s, and the drums came in with the next phrase, at
14.7. They made the music 1.5 dB louder ([why so little](#layers)). The bells have a
`chance` of 0.5, and in the two phrases that began they were not drawn.

| Input of `rehearse_game_audio` | What it is                                                                                         |
| ------------------------------ | -------------------------------------------------------------------------------------------------- |
| `bank`                         | A whole bank                                                                                       |
| `script`                       | What the game does, as a list of cues                                                              |
| `seconds`                      | How long it lasts. A little longer than its last cue unless given                                  |
| `stretch`                      | Which of its seconds are heard: `[14, 18]`, or `[14]` for all after that. `[0]` is all of it again |
| `folder`                       | The folder that the files of the lines are in                                                      |
| `from`, `change`               | A rehearsal that was made, and what is different in its bank                                       |
| `check`, `picture`, `stop`     | As for [`make_music`](./headless.md#make_music-and-make_sound)                                     |

A cue says when, in `at`, and one or more things that the game does then:

| Field of a cue                     | What it is                                                                                                                          |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `at`                               | Needed. The second at which it comes, 0 to 600                                                                                      |
| `music`, `ambience`, `room`        | The name of one, or `null` for none                                                                                                 |
| `over`                             | With `music`, `ambience` and `room`: in how many seconds the change comes about, 0 to 30 ([more](#at-once-or-in-a-time-of-its-own)) |
| `sting`, `say`                     | The name of a sting, or of a line                                                                                                   |
| `play`                             | The name of a sound that is not `held` in the bank                                                                                  |
| `hold`                             | The name of a sound that is `held` in the bank                                                                                      |
| `dial`, `volume`                   | Names with values from 0 to 1. The groups are `all`, `music`, `ambience`, `effects` and `voice`                                     |
| `mute`                             | `true` or `false`                                                                                                                   |
| `hush`, `pause`, `resume`, `reset` | `true`. After a `pause` nothing is heard until `resume`, and the rehearsal goes on meanwhile. In a page everything stands still     |
| `every`                            | With `play`: it comes again after this many seconds, 0.05 to 600                                                                    |
| `until`                            | With `hold`, and with `play` that has `every`: when it ends. The end of the rehearsal unless given                                  |
| `x`, `distance`, `behind`          | With `play`, `hold` and `say`: where it is. -10 to 10, 0 to 1,000 metres, and `true` behind a wall                                  |
| `strength`                         | With `play` and `hold`: how hard, 0 to 1                                                                                            |
| `level`                            | With `play` and `hold`: how much louder or softer than the bank has it, -60 to 24 dB                                                |
| `id`                               | With `play` and `hold`: which one it is, where there are several                                                                    |
| `urgent`                           | With `say`: `true` has it go first                                                                                                  |

A list of two at `x`, `distance`, `strength` or `level` is a move from the one to the
other, on the way from `at` to `until`. It goes with `hold`, and with `play` that has
`every`. Cues that hold a thing by one `id`, each from where the last of them ends, make a
line with corners of it. Here a motor runs up, goes on, and dies away:

```json
[
  { "at": 2, "hold": "motor", "id": "lift", "until": 5, "level": [-30, 0] },
  { "at": 5, "hold": "motor", "id": "lift", "until": 9 },
  { "at": 9, "hold": "motor", "id": "lift", "until": 11, "level": [0, -40] }
]
```

A scene that turns on a moment is said with `over`. Here a door falls shut on the storm, and
later the music stops dead. The report says of such a change of music that it was given a
time of its own:

```json
[
  { "at": 16, "play": "door", "room": "hut", "ambience": null, "over": 0 },
  { "at": 25, "music": null, "over": 0 }
]
```

A rehearsal lasts 600 s at most and has at most 1,000 cues, which make at
most 100,000 calls of the game's sound, and what is held is said again ten times a
second. So a `hold` that is not over at a `reset` begins again after it. Without
`seconds` a rehearsal ends 5 s after the last time that a cue names.

A script can be long, and one moment of it wrong. `"stretch": [31, 36]` has those five
seconds heard as they are in the whole: the music, the ambience, what is held, the dials
and the room are where they would be by then. The file begins at 31 s, and all that is
told of it goes by the seconds of the script. `measure_audio` counts from the start of the
file, as with any other, and says so. Whatever was played once and more than 36 s
before the stretch is taken to be over, but for a recording and for what its recipe has go
on for longer. Where a room of the script rings for more than 6 s, those 36 s are as much
longer. Music that other music took the place of by then is over too. Nothing of that is
made, so a stretch is there sooner where there is much of it. Every line that was asked for
before is read, since one may have waited for another. The music that is heard in a stretch
is made whole. A change is heard in the same stretch, until `"stretch": [0]` has all of the
script heard again. What is different since the version before is told where both are of the
same seconds. Where they are not the answer says so, since one moment of a rehearsal is not
meant to be as loud as another, or as all of it.

Each rehearsal is kept as a version of the bank's title, and `bake_game_audio` with
`{"from": "mountain-hut@2"}` bakes what was rehearsed. Both need the same output
folder for that: a rehearsal in `live-mix` is not found with `--out public`.

A `change` names what is different in the bank by the names in there, and `null` takes a
thing away. A piece and a sound that are written in the bank are changed as
[`make_music`](./pieces.md#changing-a-piece) and `make_sound` change theirs: one knob of an
effect that stands alone leaves the others as they are. Where the bank has a piece by its
name, what is sent for `piece` is a change to that one, as in
`{ "music": { "evening": { "piece": { "form": "A B A" } } } }`. It is a piece of its own, and
takes the place of that name, where each of its parts has a sound, each of its sections a
length, and it names nothing that only the other one has. The answer says which of the two
it was read as. A change that names a piece under `from` once more begins at that piece
again: what was changed in the one that stood there is gone, and the answer says so.

### Notes that do not go together

`make_music` holds the notes of a piece against each other before any of it is rendered. A
piece in a bank is held to the same rules, and what is wrong with it is told in the same
words: two parts a half step apart for several beats, a long note that neither the chord nor
the key has, a drum that sounds a second note beside its own. Such a line begins with the
place of the music, as in `music.harbour: "voice" rubs with "keys"`, and has the change with
its place in the bank. Of one piece there are three at the most, the worst first, and the
last one says how many more there are. They come after the holes and before all else that is
to be put right. With `"check": true` a bake and a rehearsal tell them before anything is
made, and a hole only shows once the music is.

Looked at is all music of the bank, live or not, and each sting that is a piece. Where the
bank has a piece by its name, what a person called fine of it stays fine, and the report of
the finished piece counts as well, if this build of live-mix made it. That report has heard
each part as a whole. A second note that a sound has over a few of its keys shows only there,
and what it alone has comes after all that is told without it. Nothing of a report is told of a
piece that is written into the bank or stands there with a change. So once the change of such a
line is in the bank the line is gone, whether or not the fault is. The line says what to do:
send the change to `make_music` first, and put the name of what that makes into the bank. The
report of an older build is not told either, and nothing says so: `make_music` with
`{ "from": "harbour-at-six@1", "change": {} }` makes the piece anew. A bake keeps what it found
in `bake.json`, so for music that stands there no instrument is struck again.

Only what is heard together is held against each other. In music with [layers](#layers) that
is each set of layers that a place of the dials has in at once, with the parts that no layer
names. What comes in by `chance` counts as in, unless that is 0. So a calm and a danger can
each have a harmony of their own where their ranges lie apart. Ranges that touch in one
value, as `[0, 0.5]` and `[0.5, 1]` do, are not apart, and `[0, 0.45]` beside `[0.5, 1]` is
not either: a layer that is in stays until the dial is 0.05 past its mark, so a dial that
comes up to 0.5 and stands there has both in. Where notes rub for no other reason, no note
has to be another one: the change beside the line ends the first range a hair more than that
before the second, `[0, 0.4499]`. While the music plays no hole comes of it, since what is in
stays until the other comes. Music that begins with the dial between the two has neither until
that is turned to where one of them plays.

Not looked at is what a game alone brings together: a layer that fades out while another one
comes in, two pieces of music while one gives way to the other, a sting over the music, and a
sound or a bed with a pitch of its own over it.

### A second round

What was made is held for as long as the program runs. So the next rehearsal makes only what
is different in it, and a bake of what was just rehearsed packs and writes. The answers say
how much that was:

```
Of its 10 things 1 was made, and 9 were there from before.
```

Two calls of `live-mix` on the command line are two programs, and between them nothing is
held: there each rehearsal makes everything anew. A program that stays open is the quick way,
which is [`live-mix mcp`](./mcp.md), or one of your own that hands the same `held` to each
call ([its host](./headless.md#the-same-from-code)).

| Processor time, in s                | The first round | One cue moved | One sound changed | A bake after that |
| ----------------------------------- | --------------- | ------------- | ----------------- | ----------------- |
| The hut, 41 s with 10 things        | 12.5            | 3.6           | 3.6               | 0.3               |
| A fuller scene, 30 s with 32 things | 82.4            | 3.0           | 2.9               | 4.4               |

That was with one thread, and the bakes wrote WAV, so the time of packing comes on top. What
is left in a second round is the playing and the measuring, which take the longer the longer
the script is and the more is heard in it. A change of a piece makes that piece anew, and one
of a sound all of its variations. A `level`, a dial or a room costs nothing. What is held
takes 1 GB at most, together with the pieces of `make_music`, and what was used longest ago
goes first. Of a round that is what its music was made of, which only a change of that piece
asks for again, and then the things themselves. What failed or was ended is not held.

## What it cannot do

- It plays in a page. There is no version of it for a native engine.
- Music changes where a phrase ends, or in the time that it is given, and a sting begins
  where it is asked for. None of them waits for a beat.
- Effects do not step back under speech, and music from files is not heard in the
  room.
- A sound has one place and no movement of its own, and no change of pitch with
  speed. What moves is said again and again with `hold`.
- It is a pan and a low-pass, and not the sound of a head: nothing is heard from
  above or behind.
- One line is said at a time, and one ambience and one room are on.

## What was checked, and what was not tried

Ran while this page was written, on a Linux container with 4 processors, with the
package bundled from the sources of this version and not built as an install builds
it:

- The four examples in TypeScript were each opened as a page in Chromium 158, with
  its rule about the first press left on, and pressed, moved and typed at by a
  program. What came out was measured to be there, and `state()` told what this page
  says: the door dropped as `silent` with the first press and played with the
  second, the drums in with the next phrase, the calm layer gone where the phrase
  ended.
- `mountain-hut.json` was baked in 19 s of processor time, which took 45 s while the
  machine was busy four times over. Baked again with two levels changed it took 1.6 s,
  and the bank alone was written again. The rehearsal of its 41 s took 19 s of
  processor time, which was 52 s then. The example played a folder of the same things
  and the same sizes, which the tool had baked before it was joined to this version.
- The example for a test ran in Node 22.23, and printed what stands under it.
- The two pieces of code in the skill `make-game-audio`, the one of a game and the page
  that tries a folder, were made into one file each and served by esbuild with the flags
  that stand there, without `npx`, over the folder that a bake made of the bank in that
  skill. In Chromium 158 a program pressed every button and turned the dial. Nothing was
  missing, and the music played with its layer. With none of the small files of the
  package beside it, it played as well, and `missing` said so.
- The live music of the same skill played in Chromium 158 with nothing missing, with the
  folders `wasm` and `worklets` beside the page. An earlier page with live music was made
  out of the built package as well. Without those folders it was silent, and `missing`
  named each file that was not there.
- What the tables and the lists of this page say in dB, in Hz and in seconds of a
  distance, a wall, a strength, a side, a change of music, one with a time of its own, a
  sting, a line, a held sound, a dial on a bed, a volume, the walls of a room and the
  ceiling was measured
  in what the engine renders in Node, with tones for sounds.
- The sizes are of the examples as one file each, made with esbuild out of the
  package, which was laid out as an install lays it out. Made from the sources, the
  first is 292 KB and 95 KB gzipped.
- The times of [a second round](#a-second-round) are of one program in Node 22 that called
  the two tools one after another. The hut's rounds were held against ones that made
  everything anew: the samples and the reports were the same, and so were the files of the
  bake, byte for byte. Of the fuller scene that was done for the first two.

Held by tests: the examples are checked by the compiler, every bank on this page is
read with nothing wrong in it, and each table has the fields of its shape in the
code and no other (`src/__tests__/headless-docs.test.ts`). The behavior is held by
the tests in `src/game/__tests__`, most of which render in Node, and what a bake and a
rehearsal do by those in `src/headless/__tests__`. In a browser
`browser-tests/specs/baked-bank.spec.ts` measures a baked bank: a phrase begins where
its WAV begins, a bed goes round with no gap, and the music steps back for a line. What
it plays out of Opus and MP3 files, the first of these among them, runs only on a computer
with `ffmpeg`. The machines of the workflow have none, so those four tests are skipped there.

Measured by whoever built the bake: 30 effects, 3 pieces of two minutes in three
layers and 2 beds took 184 s and at most 1,855 MB, and made 82 files, 25.5 MB to
fetch and 310 MB decoded. In Chromium 158 a phrase in Opus begins on the same frame
as in WAV.

Not tried: Safari and Firefox, a phone, a game with thousands of lines, a page that
runs for hours. Nobody has listened to the examples.
