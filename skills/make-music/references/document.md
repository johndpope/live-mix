# The document

What a piece is written in, by one example.

Send it as `piece` to `make_music`, first with `"check": true`. That makes nothing, and tells in a moment what is wrong, where, and what could stand there instead. So you need no list of fields.

```json piece
{
  "title": "Slow ferry",
  "about": "The boat comes after all.",
  "tempo": 84,
  "key": "D minor",
  "parts": {
    "keys": { "sound": "Felt chords 84bpm Dm", "group": "band", "send": { "room": -14 } },
    "bow": {
      "sound": "Porch cello 84bpm Dm",
      "role": "lead",
      "group": "band",
      "pan": 0.2,
      "send": { "room": -12 }
    },
    "bass": { "sound": "Porch bass 84bpm Dm" },
    "drums": {
      "sound": "Dusty break 84bpm",
      "effects": [{ "device": "analog-drive", "params": { "mix": 0.5 } }],
      "send": "room"
    },
    "last": { "sound": "felt-piano", "send": { "room": -8 } }
  },
  "groups": {
    "band": { "effects": [{ "device": "parametric-eq", "params": { "lowCut": 120 } }] }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "Intro": {
      "bars": 4,
      "play": { "keys": { "hold": true } },
      "moves": { "keys.level": [-9, 0] }
    },
    "A": {
      "bars": 4,
      "pickup": 1,
      "play": {
        "keys": { "hold": true },
        "drums": { "cut": "0-16" },
        "bow": { "cut": "3-4 0-16", "at": -1 }
      }
    },
    "B": {
      "like": "A",
      "play": {
        "bow": "off",
        "bass": { "cut": "0-15 r:1" },
        "drums": { "cut": "0-15 r:1" }
      },
      "moves": {
        "keys.level": [
          [15, 0],
          [15, -80]
        ]
      }
    },
    "End": {
      "bars": 4,
      "tempo": [84, 60],
      "play": { "last": "[D2 A2 F3]:16@50" },
      "moves": { "mix.level": [0, 0, -45] }
    }
  },
  "form": "Intro A B A End",
  "mix": { "loudness": -14 }
}
```

## A change

It says only what is different:

```json change
{
  "parts": { "bow": { "pan": null, "level": -1 } },
  "sections": {
    "A2": { "like": "A", "play": { "bass": { "hold": true } } },
    "B": { "play": { "bass": null }, "moves": null }
  },
  "form": "Intro A B A2 End"
}
```

- `null` takes away what was said, and what is usual holds again. A part that goes has to go from the sections that play it, too.
- For silence write `"off"`. `"bow": null` in B would take only the `"off"` away, and the bow of A would play.
- A list is replaced as a whole: the effects, a move.
- Every version stays. To go back, change the older one: `"from": "slow-ferry@1"`.

## Where a part stands

Every sound is first brought to one loudness. Then its role puts it in its place, so many LU under the mix: `voice` 5, `lead` 6, all drums together 6 (with the hats 10 under the kick), `bass` 8, `chords` 10, `pluck` 11, `bell` 12, `pad` and `effect` 13, `drone` 14, `texture` 20. `"level": 2` is 2 dB over that place.

A part with the name of a role has it, and so have `keys`, `sub` or `break`. For any other name the kind of the sound decides: a cello would lie far back here, if it did not say that it is the `lead`.

## The way through

The effects of the part, then its level and its pan. There a share leaves for the room. Then come the effects of the group, `mix.level`, the effects of the mix, and last the loudness.

- What the EQ of a group cuts out still sounds in the room, so the room here has its own `lowCut`. A room can have `effects` too, which come after it.
- An effect makes nothing louder. What it changes of the loudness is taken back, and only `level` counts.

## Moves

- `[-9, 0]` goes evenly from the start of the section to its end, and `[0, 0, -45]` stays for its first half. `[[15, 0], [15, -80]]` names the beats: two values on one beat are a jump.
- 0 is the level that the part has, and -80 is silence.
- What moves: `level`, `pan` and `dynamics` of a part, the `level` of a group, of a room and of the `mix`, and each control of an instrument or an effect, as `last.sustain` and `drums.analog-drive.mix`. A send does not: move `room.level`.
- A move ends with its section. The next one begins with what the part itself says, and what still rings jumps there, by 15 dB in one piece. So say the level again in the next section, even if the part rests in it.
- `mix.level` at -80 silences the room too. For a stop that rings on, end the parts, as in B.

## Sections

- `like` takes over what A plays and moves. It is read again each time, so a change in A is one in B.
- `pickup` lets A begin early: the bow comes in alone, in the beat that B leaves empty. Notes have their upbeat in a short first bar, as in `C4:1 | D4:4`.
- In a section whose tempo moves no loop can play, only notes and what has no beat.
- A beat is a quarter in every meter: a bar of 6/8 holds three.
- A section can have a `tempo`, a `meter` and a `key` of its own. `A*2` in the form plays A twice.

## What the example leaves out

- `play` takes a row of notes or a list of rows, `steps` for drums, `hold` or `cut` for a loop or a long recording, and `follow` for chords. A single stroke moves to the note that is written: `"kick": "(D2:1)*4"` tunes a kick to D.
- `chords` on a section, and `feel` on a part or on the piece, which is a hand written by hand: [notation](notation.md). `performing` plays as one by itself: [performing](performing.md).
- `"duck": "kick"` on a part that gives way to each written stroke of the kick: 6 dB down, and back in half a beat. `{ "by": "kick", "down": 3, "back": 1 }` says it otherwise.
- `"loop": true` in the mix, for music that goes round.

Where nothing is said it is 100 BPM, 4/4, -16 LUFS with peaks at -1 dB, a send of -12 dB, and no fade. Without a `key` no loop is moved to another. The most are 32 parts, 8 things at once in one of them, 16 groups, 8 rooms, 64 sections and ten minutes, 7 `semitones` up or down, and 60 ms of `late`.
