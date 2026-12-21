---
name: make-instruments-from-samples
description: Makes an instrument or a drum kit out of recordings with one call of make_instrument, and a piece then plays it by its name. The recordings can be single notes, single strokes, or one take in which somebody plays single notes, under any names and in any folders, and none of them is copied or changed. Use it when someone wants their own samples in a sampler, a kit out of single hits or out of the sounds of an old drum machine, a melody or chords with a sound of theirs, a recording made playable, an .sfz file written, or their own piano recorded.
license: MIT
compatibility: Needs the tools of Live Mix, as an MCP server or as the command live-mix, which runs on Node 22 or newer.
---

# Make instruments from samples

Recordings as an instrument or a kit, in one call.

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

Every block of JSON here can be sent as it is. A `piece` is an argument of `make_music`, and the name of a tool stands over all that is sent to it.

## What you have decides

`make_instrument` makes one out of recordings of the library, and a piece plays it by its name from then on. The recordings stay where they are. So never rename, copy or cut a file for it: another program looks for the old name. Add the folder that they lie in, or one above it:

```json add_sounds
{ "folder": "~/Sounds" }
```

`find_sounds` with `{"in": "Bowls", "limit": 40}` lists what lies in a folder, with what was heard in each file. Then:

- **Strokes of drums**, each in a file of its own: a kit, [kits](references/kits.md).
- **Single notes**, each in a file of its own: `notes`, below.
- **One recording in which somebody plays single notes**: `of`, below. If only another program opens an instrument and its licence allows it, the person plays its notes there into one WAV file.
- **"An instrument of 8 recordings"** is one already. That comes of notes in the names of three files or more, as in `Upright piano C3.wav`, or of the file of a sampler: `.sfz`, `.dspreset`, `.exs`, `.adg`, `.adv`.
- **One sound with a pitch** is played by notes as it is, and stops with each of them. `{"name": "glass bells", "notes": {"A4": "Wine glass"}}` lets it ring. A piano or a voice stays what it is for 2 half steps each way, what is plucked, bowed or blown for 4, a bell or a pad for 12.
- **Nothing yet**: an evening and a phone are enough, [record-an-instrument](references/record-an-instrument.md).
- **They want it on keys of their own**: nothing here plays live. Write them an `.sfz`, which other samplers open: [instrument-file](references/instrument-file.md).

## Single notes

```json make_instrument
{ "name": "kitchen bowls", "notes": ["Bowl 1", "Bowl 2", "Bowl 3", "Bowl 4"] }
```

The note of each is heard. Where you know it better, or have several of one note, say so: `"notes": {"D3": ["Bowl 1", "Bowl 5"], "G3": "Bowl 2"}`. Those of one key are played in turn. Where they are 6 dB apart, they are its soft and its hard stroke, unless each has `"strength": [1, 127]`. If two files have one name, write the id that `find_sounds` gives, `lib:…`.

**Name it after what it is.** That decides how it ends, what rings on and whose hand plays it. A note of half a second out of one take was gone after 0.8 s as "evening guitar", and rang for 2.5 s as "evening bells".

## One recording

```json make_instrument
{ "name": "evening piano", "of": "Evening take" }
```

It answers with the keys: "C3 (soft and hard) … It is played from C2 to F#4". It takes the best strokes of each key and tells what it left out, where and why. A key with no whole one is played by one near it that has. Else it stays, and `weak` says what is wrong: write around it, or have it played again.

No name says how many keys a recording has: many give one, some none. Find several with `find_sounds`, by instrument and what it plays, as in "guitar melody": "slower to start" begins late, "slower" is a slow loop. Send each with `"check": true`, which makes nothing, and take the one with most keys. A drum loop is refused with the call for a kit, and most chords as several notes at once.

## Before you write with it

The tuning, the levels, silence before a stroke and an end that was cut are put right by themselves, and told. What is `weak` you mend as it says, a lean to one side by an effect, or your tune stays off that key. Then play every key, softly and hard, at -24, where no limiter evens them out:

```json piece
{
  "title": "Every key",
  "tempo": 60,
  "parts": { "it": { "sound": "evening piano" } },
  "sections": {
    "A": { "bars": 3, "play": { "it": "C3:2@50 C3:2@110 | Eb3:2@50 Eb3@110 | F#3:2@50 F#3@110" } }
  },
  "form": "A",
  "mix": { "loudness": -24 }
}
```

A wrong note, a noise or a buzz is in no number. The person hears it at once, so give them this file first.

## A change

```json make_instrument
{
  "from": "evening piano",
  "change": { "notes": { "F#3": null, "C3": { "level": -2 } } }
}
```

- `null` takes a key away, and those beside it play it. `level` is in dB, `tune` in half steps: `0.1` is 10 cents. A spoiled note gets another recording or another stretch: `{"sound": "Evening take", "from": 1, "to": 2.9}`.
- Each change is a version, `evening piano@2`, and the name means the newest. A piece that is made keeps the one it has. It gets the new one by a change that names it again: `{"parts": {"it": {"sound": "evening piano"}}}`.

## When you write with it

- Stay where it was recorded. A note outside of it is refused, and at its edges each recording is moved the furthest. In the key of the take most notes are played as they were recorded.
- What is struck or plucked rings on where its recording stops. A bow, a breath or a voice goes round in it while its key is held, if it was held steadily for 4 s or longer: [record-an-instrument](references/record-an-instrument.md).
- A piano, a harp or a guitar gets a foot, `"pedal": "chords"` on its part, or each note stops as its key goes up: [pedal](../make-music/references/pedal.md).
- A note with no number is struck at 91 of 127: the loudest of two or three layers. Write some as `C3:1@60` and some as `C3:1@30`, or nobody hears the others. Where a key has a soft and a hard recording, the answer tells how far they lay apart, and with which `range` on the part they do so again.
- Where keys die too soon, another piano lies under them: a part with the same row and `role`, `felt-piano` with its preset "Bare", `"level": -6`, and `"loose": 0` in the `feel` of both. One had up to 7 dB more of a note after a second. But two strings of one note can eat each other: D5 of a grand began 8 dB softer, and 3 dB louder with a `late` of 1 ms, which another key did not want. So play each key alone again, and give the second only those that need it.
- `"params": {"attack": 0.4, "release": 3}` on the part makes a pad of a piano. `describe_sounds` with `zone-sampler` has the rest.
