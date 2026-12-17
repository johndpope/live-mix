---
name: make-instruments-from-samples
description: Turns recordings into an instrument that is played by notes, such as a folder of piano, guitar, voice or glass recordings, one single sound laid over the keys, or drum strokes put together as a kit. Use it when someone wants their own samples in a sampler, a melody or chords played with a sound of theirs, a drum kit out of single hits, an .sfz file written, or their own piano recorded and made playable.
license: MIT
compatibility: Needs the tools of Live Mix, as an MCP server or as the command live-mix, which runs on Node 22 or newer.
---

# Make instruments from samples

How recordings become an instrument that you play by notes.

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

Every block of JSON here can be sent as it is. A `piece` is an argument of `make_music`, and the name of a tool stands over all that is sent to it.

## What you have decides

Ask first what they want: music that you make with it, or an instrument for keys of their own. These tools make files, and play nothing live. For keys of their own they need an `.sfz`, which many samplers open, so write one in any case.

Then add the folder that it all lies in, or one above it:

```json add_sounds
{ "folder": "~/Sounds" }
```

`find_sounds` with `{"in": "Bowls", "limit": 40}` lists what lies in one of its folders, and what was heard in each file. That decides how you go on:

- **"An instrument of 8 recordings":** it is there, and you can play it. This comes of notes in the names of the files, or of the file of a sampler (`.sfz`, `.dspreset`, `.exs`, `.adg`, `.adv`).
- **"One-shot at D3", under any name:** a short text file, an `.sfz`, says which keys play it.
- **One long recording of many notes:** an `.sfz` says where each of them begins.
- **Single strokes of drums:** an `.sfz` makes a kit of them, and no name does. Two or three you can also play without one, each as a part of its own: `"kick": {"sound": "Kick"}`, with steps.
- **One sound with a pitch:** play it by notes as it is.
- **An instrument that only another program opens:** if its licence allows it, the person plays its notes there into one WAV file, and you go on as with a long recording.

How an `.sfz` is written for each of these is in [instrument-file](references/instrument-file.md). If they have nothing yet, an evening and a phone are enough: [record-an-instrument](references/record-an-instrument.md).

## Notes in the names

The files are called `Upright piano C3 p 1.wav`, `Upright piano C3 f 1.wav` and so on: the instrument, the note, how loud, and which take.

- The note is a letter with its octave: `C3`, `F#3`, `Bb3`. The number of a key, such as 48, is not read.
- How loud is `p`, `mf`, `f`, or `v1`, `v2`, `v3`, and the take stands apart from it: `f1` is read as the note F1. With the words "soft" and "loud" you get two instruments.
- Takes are played in turn, so no two strokes are the same.
- All else is the same in every name, and all lie in one folder. It takes three different notes or more.
- The name says what it is. "Upright piano" is a piano, and "Upright" is only guessed at. This decides how a note ends when it is let go, so where the answer says "perhaps", put it right with `label_sound` and its `family`.

Never rename files that somebody bought or uses in another program: it looks for the old names. Write an `.sfz` instead.

## Look before you play

```json describe_sounds
{ "sounds": ["Upright piano"] }
```

It tells the range, the layers from soft to loud, the takes, how long a note can last, and what was "put right or left out". A recording that is heard at another note than its name says is left out. Find out which is right, and say it with `label_sound` and its `note`.

Then give every recorded note a section, and one of them a soft and a hard one too, at -24, where no limiter evens them out:

```json piece
{
  "title": "Every note",
  "tempo": 120,
  "parts": { "it": { "sound": "Upright piano" } },
  "sections": {
    "C3": { "bars": 1, "play": { "it": "C3:3 r:1" } },
    "F3": { "bars": 1, "play": { "it": "F3:3 r:1" } },
    "Bb3": { "bars": 1, "play": { "it": "Bb3:3 r:1" } },
    "Eb4": { "bars": 1, "play": { "it": "Eb4:3 r:1" } },
    "soft": { "bars": 1, "play": { "it": "F3:3@40 r:1" } },
    "hard": { "bars": 1, "play": { "it": "F3:3@110 r:1" } }
  },
  "form": "C3 F3 Bb3 Eb4 soft hard",
  "mix": { "loudness": -24 }
}
```

The table of sections says how loud each is. Notes beside each other are within 3 dB, and the hard one is 12 to 15 over the soft one. A wrong note, a noise or a buzz is in no table, but the person hears it at once: give them this file before you write with it.

## One sound by notes

```json piece
{
  "title": "Glass alone",
  "tempo": 80,
  "parts": { "glass": { "sound": "Wine glass" } },
  "sections": { "A": { "bars": 2, "play": { "glass": "A4:1 C5:1 E5:2 | D5:1 C5:1 A4:2" } } },
  "form": "A"
}
```

It is played faster for a higher note and slower for a lower one, so it gets shorter or longer too: an octave up it lasts half as long. As a rule it stays what it is for so many semitones each way:

- a piano or a voice: 2
- what is plucked, bowed or blown: 4
- a bell, a glass or a pad: 12

Further away it is a new sound, which may be what you want. More than two octaves are refused.

## When you write with it

- Stay where it was recorded. A note outside is refused, and at its edges each recording is moved the furthest.
- What is struck or plucked rings on where its recording stops. A bow, a breath or a voice ends there: play it again, or have it recorded longer.
- A piano, a harp or a guitar gets a foot, `"pedal": "chords"` on its part, or each note stops as its key goes up: [pedal](../make-music/references/pedal.md).
- A note with no number is struck at 91 of 127: the loudest of two or three layers. Write some as `C3:1@60` and some as `C3:1@30`, or nobody hears the others.
- Where keys die too soon, another piano lies under them: a part with the same row and `role`, `felt-piano` with its preset "Bare", `"level": -6`, and `"loose": 0` in the `feel` of both. One had up to 7 dB more of a note after a second. But two strings of one note can eat each other: D5 of a grand began 8 dB softer, and 3 dB louder with a `late` of 1 ms, which another key did not want. So play each key alone again, and give the second only those that need it.
- `"params": {"attack": 0.4, "release": 3}` on the part makes a pad of a piano. `describe_sounds` with `zone-sampler` has the rest.
- Finish the instrument first. Each change of its file, or of the `note` of a recording in it, gives it another id, and a piece with the old one no longer finds it. `find_sounds` with `"kind": "instrument"` tells the new one.
