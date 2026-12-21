---
name: make-sound-effects
description: Makes sound effects as WAV files from what a person describes, such as a heavy door in a stone hall, steps on gravel that never repeat, rain on a tin roof that goes round, an old machine, a spell or the click of a button. Use it when someone asks for a sound effect, foley, sound design, ambience, a riser or a hit for a track, interface sounds, or a sound for a game, a film, a podcast or an app.
license: MIT
compatibility: Needs the tools of Live Mix, as an MCP server or as the command live-mix, which runs on Node 22 or newer.
---

# Make sound effects

How a sound effect is made out of layers. You write a recipe, in which each thing that sounds is a layer, and `make_sound` makes WAV files of it.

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

## How to work

1. Ask where it will be heard, how often, and how long it may be. A sound heard all day is short, soft and plain.
2. Begin from a recipe or a recording. What each family is made of, with a recipe to begin from, is in [sound-families](references/sound-families.md), and which settings worked, from rain to a bee, in [sound-craft](references/sound-craft.md). All that a layer takes is in [sound-kinds](references/sound-kinds.md) and [more-sound-kinds](references/more-sound-kinds.md).
3. Change one or two things at a time. Every version stays.
4. After three rounds stop and ask. Nobody has heard it: give the person the paths of the files, say what was measured, and ask what is wrong with it.

## A door in three calls

Every block of JSON here can be sent as it is. The word behind `json` says where it goes: `sound`, `piece` and `change` are arguments of `make_sound` or `make_music`, and the name of a tool stands over all that is sent to it. A change needs the name of what it changes: `{"from": "heavy-door-in-a-hall@1", "change": {…}}`.

Someone wants a heavy wooden door in a stone hall. Find a recipe to begin with:

```json find_sounds
{ "text": "wooden door", "kind": "recipe" }
```

The thing alone finds all that it does. Where nothing fits, search for what makes the noise: "wood knocks" for a boat that bumps into a jetty. What is special about yours, such as "heavy", "old" or "scary", goes into the next call:

```json make_sound
{
  "from": "door-close",
  "change": {
    "title": "Heavy door in a hall",
    "layers": { "slab": { "size": 0.8 } },
    "effects": [{ "device": "hall-reverb", "preset": "Room", "params": { "mix": 0.5 } }],
    "space": { "name": "hall", "wet": 0.1 },
    "variations": 4
  }
}
```

- All that you do not name stays as it is in the recipe. The slab was 0.68 and is heavier now.
- First the few metres around the door, as an effect, and then a little of the hall behind them. In a hall alone a short sound drowns.
- A recipe that "goes round" stays a loop, however short you make it. For something that happens once send `"loop": false` with your `seconds`, and a `fade` such as `[0.05, 0.3]` for each layer that goes on.

Read what was measured, and look at the picture that the answer names if you can open one. Then send only what is to be different. Here a dry hinge creaks before the door falls shut, so all the rest begins later:

```json change
{
  "layers": {
    "hinge": {
      "kind": "rubbed",
      "material": "wood",
      "size": 0.7,
      "speed": [0.05, 0.2, 0.45, 0.3],
      "stick": 0.8,
      "roughness": 0.1,
      "seconds": 0.9,
      "level": -10
    },
    "slab": { "at": 1.1 },
    "air": { "at": 1.1 },
    "frame": { "at": 1.11 },
    "latch": { "at": 1.16 }
  }
}
```

A layer with a new name is added. A list of numbers is a move: the hinge begins slowly, hurries and slows down. `describe_sounds` with `door-close` shows the whole recipe, the names of its layers and what can be said of each.

## What makes it real

- **Tell what happens, in its order.** Give each thing a layer: what is struck, with what, what it shakes, where it stands. Three to six layers do.
- **Small, late sounds.** The latch after the door, the gravel that settles after the boot: 20 to 100 ms later and 10 to 20 dB softer.
- **No two alike.** Whatever is heard again needs `variations`: 4 for a door, 6 to 12 for a step, a hit or a click. Tell whoever plays them to take them in a random order and none twice in a row.
- **A place.** A short sound takes a `wet` of 0.05 to 0.15 in a large one, and what goes on takes more. What is far away has more of it, and is duller: give its layers a `highCut`. Leave the place out for a button, and for a game that puts its own rooms around sounds. All 21 are in [more-sound-kinds](references/more-sound-kinds.md).
- **Size.** What is large is low, begins a little later, lasts longer and has nothing else around it. A small sound that is turned up is only nearer.

## When a recording is better

Words, food and an engine that somebody knows are better recorded, and you say so. Look with `find_sounds` among the person's own sounds first. If there is none, a phone held close records one in a minute. It is a layer like any other:

```json sound
{
  "title": "Glass on a step",
  "layers": {
    "glass": { "kind": "recorded", "sound": "Wine glass", "pitch": -5 },
    "step": { "kind": "struck", "material": "stone", "size": 0.5, "level": -6 }
  },
  "space": { "name": "stone cellar", "wet": 0.15 },
  "variations": 4
}
```

## Sounds that belong together

For [a game](../make-game-audio/SKILL.md) or a program write the list first: what happens in each, how near it is, how often it comes, and whether it goes round. Then let all of them share:

- two or three materials, such as wood, cloth and water
- one thing that is in several of them: the creak of a hull is in the bump too, softer and shorter
- one key for all that rings, since two can sound at once
- one place, or none where a game puts its own rooms around them

## How loud

Where a recipe says nothing of it, the highest peak of its file is at -1 dB. That is far too loud for a button: `"level": -10` at the top of the recipe brings it to -10 dB.

The ear goes by the loudest moment, over 50 ms, which each answer tells, and this `level` moves that by as many dB. Turn the layer with the highest peak down, and the others come up: the peak of the file stays. In a set, sounds that are equally large and near lie within 3 dB of each other, and what is small, such as a click, is at least 6 dB softer. For a bed read the LUFS of the whole, since its peak is only one drop of the rain: it lies about 15 dB under the others, and about 20 dB under a voice.

In a piece a part plays what you made by its name, such as `heavy-door-in-a-hall@1`, with steps, or with `"hold": true` where it goes round. There its role sets how loud it is, and not the file.
