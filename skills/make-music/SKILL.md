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

1. **Ask** what it is for, how long, how it should feel and where their sounds are. See what `make_profile` with `{}` lists: the recordings they gave before. If some are of the kind they want, send their name as `profile` with the piece. If none are, ask for three or more of that kind ([beside](references/beside.md)). What they said of earlier pieces `keep_verdict` with `{}` tells ([learned](references/learned.md), [said-before](references/said-before.md)), and a `taste.md` beside their music, which no tool finds. If it should tell a story or go somewhere, follow the steps of [make-music-from-a-story](../make-music-from-a-story/SKILL.md) in place of these: it names those here that it needs. Other kinds: [short-forms](references/short-forms.md) for a commercial or a video, [sound-logos](references/sound-logos.md), [orchestra](references/orchestra.md), [styles](references/styles.md).
2. **Write what happens**: one sentence, then a short film in words, scene by scene, and a tune one can hum: [composing](references/composing.md). If a recording is to have the tune, do step 3 first, and the film comes out of what it plays. The tune comes back, told differently each time, glitches too: [variation](references/variation.md). Where a drum machine goes round, chords and bass stay one figure each to the end, without `performing`: [grooves](references/grooves.md). Who fills them: [layers](references/layers.md), what comes when: [arranging](references/arranging.md). Where a chord is held or a synth plays, each scene says what opens and what stops: [movement](references/movement.md).
3. **Find what leads**: a recording in which somebody plays, first of all one that they made themselves, or one instrument of theirs, whichever is more alive. How to ask for their folders and search them: [use-sound-libraries](../use-sound-libraries/SKILL.md). Then others from beside it: [recordings](references/recordings.md). Single notes they recorded become an instrument: [make-instruments-from-samples](../make-instruments-from-samples/SKILL.md). What comes with Live Mix is computed: it is for a deep bass or a pad behind them. In music for synths the one with the tune leads. With no recordings, or none in which somebody plays, say so and begin, with an instrument that was recorded key by key if they have one. If a computed one must have the tune: over C5 `tine-piano` has hardly an overtone, and whistles ([notation](references/notation.md)).
4. **Know what each of them plays** before two sound together. `read_notes` says it of a recording: [lining-up](references/lining-up.md). Of an instrument you learn it key by key: [notation](references/notation.md). Whether a take fits a machine or a loop, and how it is laid on the beat: [glue](references/glue.md).
5. **Write** four bars with two or three parts and send them with `"check": true`, which only tells what is wrong and which notes rub: [document](references/document.md). A piano, and all that is struck and should ring, has a foot: [pedal](references/pedal.md), before its notes. Then a hand plays them with `"performing": true`: [performing](references/performing.md). Beside a drum machine it goes on each part that a hand plays, the bass too, not on the machine, nor on a figure of bass or chords that goes round with it. Where bass and kick strike together, the bass rests for a quarter beat before: [mixing](references/mixing.md).
6. **Make it**, and read [checking](references/checking.md) beside the report. Stay at `"loudness": -24` until step 7, or a limiter evens out what you compare. Then read the pages of steps 2 to 5 again: much of it was passed over.
7. **Mix** when the notes are right: [mixing](references/mixing.md). What comes from several recordings is still several records: [glue](references/glue.md) makes one of them. Then a ready chain on the whole, by its name: `{"mix": {"preset": "Breaks with strings"}}` takes the place of the -24 too, and the piece comes out at -14. Which one for which music, and how to set it: [mastering](references/mastering.md). Before the last render: the list in [checking](references/checking.md).
8. **Let the person listen**, and before them somebody who does not know its story ([checking](references/checking.md)). You cannot hear it, and no number says it is good. Send its path and one question about one place, or the seconds that you doubt, cut out: [by-ear](references/by-ear.md). Who writes music gets its notes too: [lining-up](references/lining-up.md). Change what they name and leave the rest.
9. **Pass on word for word** what the report wants "to be said wherever it is heard". Whether music made of bought recordings may be shared, their licence says.

## Small whole pieces

Two are in [a-piece](references/a-piece.md): one of loops, one of written notes.

In these pages a block `piece` or `change` goes to `make_music`, any other to the tool it names. Their recordings stand for those you find. A door or rain has [a guide of its own](../make-sound-effects/SKILL.md), and so has [the sound of a game](../make-game-audio/SKILL.md).
