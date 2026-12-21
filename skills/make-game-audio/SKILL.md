---
name: make-game-audio
description: Makes all the sound of a game, which is music that changes with what happens, ambience, sound effects, stings and spoken lines. It plays that through before there is a game, and bakes it into files from which a game in a web page plays by name. Use it when someone makes a game and wants its music, its sounds or its atmosphere, wants music that follows danger, a place or the time of day, or has pieces and sounds already that are to work together in a game.
license: MIT
compatibility: Needs the tools of Live Mix, as an MCP server or as the command live-mix, which runs on Node 22 or newer.
---

# Make the sound of a game

All the sound of a game in one document, its bank, which the game plays by name.

<!-- getting the tools -->

## Get the tools

Look for `music_guide` among your tools. Its name can have more in front of it. If it is there, so are all the others, and you go on below.

If it is not, try the command. It has every tool by its name, and prints what the tool answers, or with `help` what it takes:

```sh
live-mix --version
live-mix find-sounds text="rain on a roof"
live-mix help make-music
```

What is too long for a line goes into a file as JSON: `live-mix make-music piece.json`, where the file holds `{"piece": {…}}`.

A long piece or a whole game takes minutes to make, so give such a command ten of them, or let it run in the background. Where it is ended before it is done, nothing that you wrote is lost: `live-mix make-music from=first-light@draft` goes on from a piece called "First light", and the same bake sent again makes only the rest.

If neither is there, ask the person whether you may install it, and where. It runs on their computer and needs Node 22. The second line builds it from its repository, which takes a minute or two and 2 GB of memory. Give it a folder of its own, outside of any project:

```sh install
mkdir live-mix-program && cd live-mix-program && npm init -y
npm install --allow-git=root github:kieranklaassen/live-mix
./node_modules/.bin/live-mix --version
```

If npm says that a script of it was blocked, leave that so: it has run by then. From then on type the command with its place, as in the last line, and not `npx live-mix`, which asks npm for a name that is not this program's. If they would rather not, say that you cannot make any sound without it, and stop there.

<!-- /getting the tools -->

## What a bank has

- **Sounds** answer the player: a step, a door, a button. Nothing is heard as often, so they are soft and have variations.
- **Music** is a piece for each state that lasts, such as waiting or danger, and the game asks for each by its name. All come out equally loud, so beside a danger the calm one gets `"level": -6`. A dial never changes the piece: it brings its layers in and out.
- **Ambience** is the place: beds that go round under everything, and a sound of its own now and then.
- **Stings** are a few seconds of music for what matters: found, won, lost.
- **Lines** are recordings of somebody who speaks.
- **Rooms** are heard around what stands in the world.
- **Dials** are numbers from 0 to 1 that the game turns, such as danger or rain. Layers and beds go by them.

## How to work

1. **Ask** what the player does most, which states the game has, how long people play at a stretch, what it runs in, how much it may fetch, and where their recordings are. A bank plays in a web page. Without the package two loops may do: `game-code`. Any other engine gets the files alone, baked with `"format": "wav"`, and its programmer builds layers, rooms and rules.
2. **Agree on the names** with whoever writes the game: one for each thing that happens, place and dial. The code has only these names, so all but a name can change later.
3. **Make each piece of music by itself** until it is right: [game-music](references/game-music.md).
4. **Write the bank**: [game-bank](references/game-bank.md). Begin with one piece, one place and the three sounds heard most.
5. **Rehearse it** with a script of what a player does in a minute: [game-script](references/game-script.md). Put right what it finds in three rounds at most. Through a server of tools a second one takes seconds.
6. **Let the person listen** to it, and ask about one second.
7. **Bake it**, and put it into the game: [game-code](references/game-code.md).

## What makes it good

No problem found only means that nothing is broken. Beyond that:

- **The music says how things stand.** When danger comes, something leaves it, and something denser and louder takes its place. A drum laid over the calm is not enough.
- **Most of it is quiet**: steps, beds and calm music. So a horn, a sting and a voice stand out.
- **One tune comes back** in every piece, slower, lower or in another instrument, so that all places belong to one game. The sting for what is won can be its first notes.
- **What is heard a hundred times has variations**, and music that has played for minutes stops.

## A small game

The word behind `json` says where a block goes: a `piece` to `make_music`, a `bank` to `rehearse_game_audio`, any other to the tool of its name. The recordings stand for those you find.

Somebody waits for the last train. The music first, in sections of two bars, 5.7 s each, 69 s in all. Its recordings have four bars, so `B` and `D` play their other half:

```json piece
{
  "title": "Platform at night",
  "tempo": 84,
  "loop": true,
  "parts": {
    "chords": { "sound": "Felt chords 84bpm Dm" },
    "cello": { "sound": "Porch cello 84bpm Dm", "role": "lead" },
    "drums": { "sound": "Dusty break 84bpm" }
  },
  "sections": {
    "A": { "bars": 2, "play": { "chords": { "hold": true }, "drums": { "hold": true } } },
    "B": { "bars": 2, "play": { "chords": { "cut": "8-16" }, "drums": { "cut": "8-16" } } },
    "C": { "like": "A", "play": { "chords": "off", "cello": { "hold": true } } },
    "D": { "like": "B", "play": { "cello": { "cut": "8-16" } } }
  },
  "form": "A B C B C D A B C D C D"
}
```

Then the bank, with half a minute of the game. The `mix` at its end makes room for the voice in `lines`: where nobody speaks, leave it out.

```json rehearse_game_audio
{
  "bank": {
    "title": "Small station",
    "dials": { "late": 0 },
    "sounds": {
      "step": { "sound": "footstep-gravel", "variations": 6, "level": -8, "placed": true },
      "train": { "sound": "engine-idle", "held": true, "level": -4, "placed": true }
    },
    "music": {
      "waiting": {
        "piece": "platform-at-night",
        "layers": { "beat": { "parts": ["drums"], "when": { "late": 0.5 } } }
      }
    },
    "stings": { "arrived": { "sound": "Wine glass", "level": -6 } },
    "ambience": { "platform": { "beds": { "night": { "sound": "crickets", "level": -18 } } } },
    "rooms": { "platform": { "space": "outdoors", "wet": -6 } },
    "lines": { "late": { "file": "~/Sounds/Announcer/The last train is late.wav" } },
    "mix": { "music": -10 }
  },
  "script": [
    { "at": 0, "music": "waiting", "ambience": "platform", "room": "platform" },
    { "at": 2, "play": "step", "every": 0.5, "until": 8, "x": [-0.8, 0.2], "distance": 2 },
    { "at": 6, "dial": { "late": 1 } },
    { "at": 12, "say": "late" },
    { "at": 14, "hold": "train", "until": 24, "x": [1, 0], "distance": [40, 3] },
    { "at": 18, "sting": "arrived", "music": null }
  ]
}
```

The answer tells what happened: `late` was turned at 6 s, and the drums came at 11.6, where a section begins. The music was let go at 18, and ended with its section at 23.

A change goes into the next call: `{"from": "small-station@1", "change": {"sounds": {"step": {"level": -12}}}}`. When the person likes it, bake it by its name:

```json bake_game_audio
{ "from": "small-station" }
```

The folder in the answer is all the game needs. The answer says how much a player fetches, and which files of earlier bakes nothing plays: `"tidy": true` takes them away.

## Whose recordings they are

A game hands its files to all who play it, and a sound or a layer that is one bought recording is that recording. Many licences allow it in music, as in a layer of several parts, not by itself. The answer of the bake names each recording from elsewhere but the lines: tell the person which, and pass its words of credit on as they stand. Where nobody knows the terms of one, ask, or put a sound of Live Mix in its place.
