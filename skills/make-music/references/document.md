# The document

What a piece is written in, by one example.

Send it as `piece` to `make_music`, first with `"check": true`: it says what is wrong and what could stand there.

```json piece
{
  "title": "Slow ferry",
  "tempo": 84,
  "key": "D minor",
  "parts": {
    "keys": { "sound": "Felt chords 84bpm Dm", "group": "band", "pan": -0.5, "send": "room" },
    "bow": { "sound": "Porch cello 84bpm Dm", "role": "lead", "group": "band", "send": "room" },
    "bass": { "sound": "Porch bass 84bpm Dm" },
    "drums": { "sound": "Dusty break 84bpm", "effects": ["analog-drive"], "send": "room" },
    "last": { "sound": "felt-piano", "pedal": "down", "send": { "room": -8 } }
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
      "moves": { "keys.level": [4, 0] }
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
        "keys": { "cut": "0-15 r:1" },
        "bass": { "cut": "0-15 r:1" },
        "drums": { "cut": "0-15 r:1" }
      }
    },
    "End": {
      "bars": 4,
      "tempo": [84, 60],
      "play": { "last": "[D2 A2 F3]:2@50 r:14" },
      "moves": { "mix.level": [0, 0, -45] }
    }
  },
  "form": "Intro A B A End",
  "mix": { "loudness": -24 }
}
```

## A change

It says what is different:

```json change
{
  "parts": { "bow": { "group": null, "level": -1 } },
  "sections": {
    "A2": { "like": "A", "play": { "bass": { "hold": true } } },
    "B": { "play": { "bass": null } }
  },
  "form": "Intro A B A2 End"
}
```

- `null` takes away what was said: what is usual holds again.
- For silence write `"off"`. `"bow": null` in B would only take that away, and the bow of A would play.
- A list is replaced whole: effects, a move. One knob of a lone effect: `"effects": {"params": {"drive": 0.4}}`.
- Every version stays. To go back, change the older one: `"from": "slow-ferry@1"`.

## Where a part stands

Every part is first brought to one loudness, by all it plays: strengths compare only in one part. Then its role puts it in its place, so many LU under the mix: `voice` 5, `lead` 6, all drums together 6 (`snare` 2 under the `kick`, `percussion` 8, `hats` 10), `bass` 8, `chords` 10, `pluck` 11, `bell` 12, `pad` and `effect` 13, `drone` 14, `texture` 20. `"level": 2` is 2 dB over that place.

Parts of one role share its place, measured over all they play: a third `lead` turned the other two down by 1 dB. What is all peak, as a tick, comes up only until its peaks are 12 dB over the mix. A shaker with no other drum is 2 to 4 dB under the tune: `level` -6.

A part with the name of a role has it, and so have `keys`, `sub`, `clap` or `ride`. For any other its sound decides, so say it: without `lead` this cello would lie far back, and a `ui-tick` is taken for a snare.

## The way through

The effects of the part, then its level and its pan. There a share leaves for the room, and `send` says how far under the part it comes back, in any room. Then the effects of the group and its level, `mix.level`, the effects of the mix or the chain its `preset` names ([mastering](mastering.md)), and last the loudness.

- What the EQ of a group cuts still sounds in the room: that has its own `lowCut`.
- What an effect does to loudness is taken back: only `level` counts.

## Moves

- `[4, 0]` goes evenly through the section, and `[0, 0, -45]` stays for its first half. `[[15, 0], [15, -80]]` names the beats: two on one beat are a jump. A setting of names, such as "Stop", needs that jump or `"curve": "steps"`, or it changes halfway.
- 0 is the part's own level, -80 silence, 12 the most. A `pan` or a knob stands where you say. `mix.level` at -80 silences the room too: for a stop that rings on, end the parts, as in B.
- What moves: `level`, `pan` and `dynamics` of a part, the `level` of a group, a room and the `mix`, and each control of an instrument or an effect, as `last.felt` and `drums.analog-drive.mix`. A send does not: move `room.level`.
- A move ends with its section. The next begins with what the part itself says, and what still rings jumps there: say the level again, even if the part rests.
- Or say it once, in beats of the whole piece: `"moves": {"level": [[0, 4], [16, 0]]}` on the part, a group, a room or the `mix`. A section's own stands instead. Filters, waves and swells: [movement](movement.md).

## Sections

- `like` takes over what A plays and moves, and its pedals. What B writes for a part replaces all it did. A change in A is one in B. Only another value ends such a move, not `null`.
- `pickup` lets A begin early, as the bow does. Notes have it in a short first bar: `C4:1 | D4:4`.
- In a section whose tempo moves no loop can play, only notes and what has no beat.
- A beat is a quarter in every meter: a bar of 6/8 holds three.
- A section can have its own `tempo`, `meter` and `key`. `A*2` in the form plays A twice.

## What the example leaves out

- `play` takes a row of notes or a list of rows, `steps` for drums, `hold` or `cut` for a loop or a long recording, and `follow` for chords.
- `chords` on a section: [notation](notation.md). `pedal` on one, in place of the part's: [pedal](pedal.md). `performing` plays as a hand does: [performing](performing.md). `range` on a part says how many dB `ff` lies over `pp`.
- `"duck": "kick"`, or a list of parts, on one that gives way to their written strokes by 6 dB, back in half a beat.

Where nothing is said it is 100 BPM, 4/4, -14 LUFS with peaks at -1 dB, and a send of -12 dB. Without a `key` no loop is moved to another. The most are 32 parts, 8 rows in one, ten minutes, 64 values in a move, and 7 `semitones` for a cut.
