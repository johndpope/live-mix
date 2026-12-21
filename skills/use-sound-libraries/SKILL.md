---
name: use-sound-libraries
description: Reads the folders of samples, loops and instruments that a person owns, finds the right sound in them, puts wrong labels right and gets new sounds from a link or from Splice, within their licence. Use it when someone has sample packs, a sound library, sounds of Ableton Live, Logic or Splice, or recordings of their own, and wants them found, looked through or used in music and sound effects.
license: MIT
compatibility: Needs the tools of Live Mix, as an MCP server or as the command live-mix, which runs on Node 22 or newer.
---

# Use the sounds that a person owns

How to find and use the sounds that a person owns.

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

Every block of JSON here can be sent as it is, to the tool whose name stands over it.

## Ask where they are

Their own sounds come first in whatever you make. Look at what is known of them:

```json sound_folders
{}
```

It tells what the library holds. On a Mac and on Windows it also names the folders of Splice and Ableton Live that nobody added yet, and on a Mac those of Logic and GarageBand. So ask the person which of these you may read, and where else they keep sounds: another disk, old projects, their own recordings.

If they do not know where, ask whether you may look for sound files by their names alone. Count the `.wav` and `.aif` files in Music, Downloads and Documents, on the desktop and on every disk, show where the most are, and add what they choose.

If they have none, say that most of what comes with Live Mix is computed and not recorded, and offer to use what they record with a phone.

```json add_sounds
{ "folder": "~/Sounds" }
```

- The folder is only read, and nothing leaves the computer. Say so when you ask.
- Name the folder all packs lie in. Each can still be looked at by its name.
- Every file is listened to once: what it is, whether it goes round, its tempo, key or note, how loud and bright it is. 20,000 sounds take about five minutes. A call answers within a minute and the reading goes on: the same call again waits for the rest, and you can search meanwhile. The command `live-mix` waits for all. Where it is cut off, send it again.
- When something new is in the folder, send the same call: only that is read. After an update `sound_folders` tells what to read again.

## What it cannot open

The answer tells what it passed over, why, and what to do about it. Tell the person.

- Only Kontakt opens its own instruments (`.nki`, `.nkx`, `.ncw`). REX loops (`.rx2`) and SoundFonts (`.sf2`) are not read here either. Have them exported as WAV files into a folder of their own, and add that.
- A pack that was bought and not installed, and a file that lies only in a cloud, has to be fetched first.
- MP3, M4A and OGG are unpacked by `ffmpeg`, which has to be installed. A Mac unpacks MP3 and M4A without it.

## Find the right one

```json find_sounds
{ "text": "felt chords", "kind": "loop", "tempo": 86, "key": "E minor" }
```

- Say the thing, how it is played and how it sounds. Other words for it are found too. "Warm", "dark", "bright", "deep", "dusty", "punchy", "dry", "soft" and "gritty" are measured against others of its kind. "Slow" is what begins late, or a slow loop. A mood is only found where somebody wrote it into a name.
- The first line says what is not there: `No "piano" in the library is called "felt" or anything like it`. Then take the nearest, or what comes with Live Mix, and say so. Where `"kind" leaves out 4 more that fit`, ask without it.
- With the `tempo` and the `key` of your piece, each loop comes with what has to be done to it: "fits the piece 2% faster and 2 semitones up". Take the one that needs the least. Its length is changed by a quarter at most, and a piano or a voice bears less than drums.
- `like` finds more of one that you have, `in` stays within one pack, and `"seconds": [0, 1]` leaves out what is longer.

Then look the whole pack through before you choose. What was recorded together goes together, with one player, one room and one tuning:

```json sound_folders
{ "in": "Felt piano" }
```

Files that share a name and a number are often parts of one take. Take the parts of a piece from one pack or two.

You hear none of them. Let the person hear three to five in one file, with `try_sounds`, and say which one the music is to be about.

## How sure it is

```json describe_sounds
{ "sounds": ["Felt chords 84bpm Dm"], "tempo": 86, "key": "E minor" }
```

Behind every fact stands who says so: by its name, by its sound, as its file says, as a person said. "Perhaps" is a guess. Where name and sound do not agree, both are told: ask the person if it matters.

Put right what is wrong. This glass is "perhaps pluck, by its sound", so nobody who looks for a bell finds it:

```json label_sound
{ "sound": "Wine glass", "family": "bell" }
```

A `note`, a `key`, a `tempo` and whether it is a `loop` are put right in the same way. Say only what you know from the person, the page of its makers or a measurement. `"person": true` is for their own words alone: nothing that you say later changes those. No file is renamed.

`read_notes` tells its notes and its tuning and writes a MIDI file: [lining-up](../make-music/references/lining-up.md).

Several sounds can have one name. So write the id into what you make, such as `lib:cmvz2k5dq7xa`.

## What may be done with them

Music made of sounds that they bought may as a rule be published and sold. The recordings may not be handed on: not as files, not alone, and not so that somebody can take them out of a game or an app. Their licence decides. Where it is not clear, ask the person to look it up.

- Never copy a recording into a project, a repository or a page. A piece only names it.
- A bought recording with a room around it is still that recording, and no sound effect of your own.
- When a report has something "to be said wherever it is heard", pass that on word for word.

## Get one from a link

Ask first, each time. Tell what it is, how large it is, what it costs and what its licence allows.

```json fetch_sounds
{
  "link": "https://example.org/kettle-choir.zip",
  "name": "Kettle Choir",
  "library": true,
  "page": "https://example.org/kettle-choir",
  "credit": "Kettle Choir by its makers, CC BY 4.0"
}
```

`credit` is what its makers ask to be said, and every report repeats it. Without `library` the link leads to one sound. At the command line add `--out ~/live-mix`, or it is kept in the folder you are in.

A member of Splice finds more there: [sounds-from-splice](references/sounds-from-splice.md). One call makes an instrument or a kit of recordings: [make-instruments-from-samples](../make-instruments-from-samples/SKILL.md).
