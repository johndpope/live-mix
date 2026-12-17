---
name: make-music
description: Makes and mixes a finished piece of music as a WAV file, out of the person's own recordings, loops and instruments and the sounds that come with Live Mix. Use it when someone asks for music, a song, a track, a beat, a loop, a theme or a soundtrack, or wants a piece that was made here changed, arranged, mixed or made louder.
license: MIT
compatibility: Needs the tools of Live Mix, as an MCP server or as the command live-mix, which runs on Node 22 or newer.
---

# Make music

You write a piece as a JSON document, and `make_music` plays it, mixes it and measures what came out.

<!-- getting the tools -->

## Get the tools

Look for `music_guide` among your tools. Its name can have more in front of it. If it is there, so are all the others, and you go on below.

If it is not, try the command. It has every tool by its name, and prints what the tool answers:

```sh
live-mix --version
live-mix find-sounds text="rain on a roof"
```

What is too long for a line goes into a file as JSON: `live-mix make-music piece.json`, where the file holds `{"piece": {…}}`.

If neither is there, ask the person whether you may install it, and where. It runs on their computer and needs Node 22. Today it is built from its repository, which takes a minute or two and 2 GB of memory, in a folder of its own, outside of any project:

```sh install
mkdir live-mix-program && cd live-mix-program && npm init -y
npm install --allow-git=root github:kieranklaassen/live-mix
./node_modules/.bin/live-mix --version
```

If npm says that a script of it was blocked, leave that so: it has run by then. From then on type the command with its place, as in the last line, and not `npx live-mix`, which is another package. If they would rather not, say that you cannot make any sound without it, and stop there.

<!-- /getting the tools -->

## How to work

1. **Ask** what it is for, how long, how it should feel, where their sounds are, and what they said of earlier pieces: a `taste.md` may lie beside their music, and no tool finds it. Some music has a page of its own: [short-forms](references/short-forms.md) for a commercial or video, [sound-logos](references/sound-logos.md), [orchestra](references/orchestra.md), [styles](references/styles.md).
2. **Write what happens**: one sentence, then a short film in words, scene by scene, and a tune that one can hum: [composing](references/composing.md).
3. **Find what leads**: a recording in which somebody plays, or one instrument of theirs, whichever is more alive. Then others from beside it: [recordings](references/recordings.md). `sound_folders` tells what the library holds; if it is empty, ask for a folder, which `add_sounds` takes in and changes nothing of. What comes with Live Mix is computed: good for a deep bass or a pad behind. With no recordings, say so and begin.
4. **Know what each of them plays** before two sound together. `read_notes` says it of a recording, where your version has it: [lining-up](references/lining-up.md). Of an instrument you learn it key by key: [notation](references/notation.md).
5. **Write** four bars of two or three parts and send them with `"check": true`, which only tells what is wrong: [document](references/document.md). Then a hand plays them with `"performing": true`: [performing](references/performing.md).
6. **Make it**, and read [checking](references/checking.md) beside the report. "No problem found" only says that nothing broke.
7. **Mix** when the notes are right: [mixing](references/mixing.md). Then the chain on the whole, [mastering](references/mastering.md), and before the last render the list in _checking_.
8. **Let the person listen.** You cannot hear it, and no number says it is good. Send its path and one question about one place: [by-ear](references/by-ear.md), and hold it to what they said before: [learned](references/learned.md). Change what they name and leave the rest.
9. **Pass on word for word** what the report wants "to be said wherever it is heard". Whether music made of bought recordings may be shared, their licence says.

## A small whole piece

One of four parts is written out in [a-piece](references/a-piece.md): a loop held and cut, chords, a bass on their roots, and an end at half speed.

In these pages a block `piece` or `change` goes to `make_music`, any other to the tool it names. Their recordings stand for those you find. A door, rain or a click has [a guide of its own](../make-sound-effects/SKILL.md), and so has [the sound of a game](../make-game-audio/SKILL.md).
