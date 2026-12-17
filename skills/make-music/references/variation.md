# Variation

A tune that comes back is told differently each time, and a glitch has a reason.

One phrase five times over one ground is a loop, and so is one half of it four times in a row: count halves. Over a drum machine the figure under it stays: [grooves](grooves.md).

## On the lead sheet

For each hearing one line: what is new, and why in the story. The first is plain, and so is the biggest. Where another line stays empty, cut or change that hearing. Somebody calls a dog at dusk:

- door: the cello, plain.
- hedge: he doubts. Other chords and a bass under the same notes, and the last note is missing.
- water: only the question. Somebody answers from the other side, to the same last notes.
- dog: there it is. The whole tune, plain, with all of them, under it its beginning, half as fast and an octave lower.
- home: only its second half, over chords it never had. The piano has the last word.

```json piece
{
  "title": "Calling the dog",
  "tempo": 84,
  "key": "D minor",
  "parts": {
    "bow": { "sound": "Porch cello 84bpm Dm", "role": "lead", "send": "room" },
    "ground": { "sound": "Porch cello 84bpm Dm", "role": "bass" },
    "far": { "sound": "Upright piano", "role": "lead", "pan": 0.6, "send": "room" },
    "hands": {
      "sound": "felt-piano",
      "performing": true,
      "pan": -0.5,
      "pedal": "chords",
      "send": "room"
    },
    "bass": { "sound": "string-bass" },
    "drums": { "sound": "Dusty break 84bpm", "send": "room" }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.4, "decay": 1.4, "lowCut": 200 } }
  },
  "sections": {
    "door": {
      "bars": 4,
      "chords": "Dm7 | Bbmaj7 | F6 | C",
      "play": { "bow": { "cut": "0-16" }, "hands": { "follow": "chords", "range": "C3-G4" } }
    },
    "hedge": {
      "like": "door",
      "chords": "Fmaj7 | Gm7 | F/A | Ebmaj7",
      "play": { "bow": { "cut": "0-13 r:3" }, "bass": "F2:3 E2:1 | G2:3 D2:1 | A2:2 A1 | Eb2 r" }
    },
    "water": {
      "like": "door",
      "play": {
        "bow": { "cut": "0-8 r:8" },
        "far": "r:8 | F4:1.5 G4:.5 A4:1 C5 | A4 G4:3",
        "bass": "D2:4 | Bb1 | F2 | C2"
      }
    },
    "dog": {
      "like": "door",
      "chords": "F/A | Dm/A:2 Dm7/C:2 | Dm7 | Gm7/D",
      "play": {
        "ground": { "cut": "0-16", "speed": 0.5 },
        "hands": { "follow": "chords", "range": "C3-A4", "every": 1 },
        "drums": { "cut": "0-16" },
        "bass": "F1:4 | D2:2 C2 | D2:4 | G1"
      },
      "moves": { "bow.level": 3 }
    },
    "home": {
      "like": "door",
      "chords": "Bbmaj7 | Gm7 | Dm | %",
      "play": { "bow": { "cut": "8-16 r:8" }, "far": "r:8 | F4:8", "bass": "Bb1:4 | G1 | D1:8" }
    }
  },
  "form": "door hedge water dog home",
  "mix": { "loudness": -24 }
}
```

## Other ways

The story chooses, not this list. Another begins at its top, or ends there ([a-piece](a-piece.md)).

- **Another ground**: other chords with their bass. The first A here is the fifth of a minor chord at the door, the third of a major one at the hedge. F6 for Dm7 changes nothing. A new sub alone is not heard on a phone.
- **Another phrase of the same player** answers, whole, and comes to the same last notes ([lining-up](lining-up.md)).
- **Behind itself**: the same cut in a second part, `"at": 4`, panned to the other side. Each long note then lies over the next chord.
- **Another key**: `"key": "E minor"` on the section moves every loop in it. Written notes you move.
- **Another place**, behind a door ([movement](movement.md)), if somebody goes there.
- **A written tune** is a motif ([notation](notation.md)): `"stretch": 2, "semitones": -12` makes that ground. `up`, `flip` and `back` rubbed on the chords it had: give them others. After `back` hardly anybody knows it.

## How you see it

Louder, wider or with one more shaker it is the same hearing again. No balance tells: a shaker moved the highs by 28 dB, and other chords under one tune only the sub. So read the lead sheet, and in the report the last column of the parts: their bars, and how many differ. Here `bow` has `16, 5 different`, and `hands`, which brings what is new, `19, 16 different`. "Same again" in the report sees one section three times in the `form`, and no copy under another name.

## Glitches

Something slips, somebody hesitates. It lies in time, at the end of a phrase or in the door to the next scene, on hands, a drum or a tail, never over the first bar of the tune. Where a person asks for them: about one in fifteen seconds, no two alike.

```json change
{
  "mix": { "effects": [{ "device": "half-speed", "preset": "Tape slip", "params": { "mix": 0 } }] },
  "sections": {
    "hedge": { "play": { "bow": [{ "cut": "0-13 r:3" }, { "cut": "13-12", "at": 15 }] } },
    "water": {
      "moves": {
        "mix.half-speed.mix": [
          [14, 0],
          [14, 1]
        ]
      }
    },
    "dog": { "play": { "drums": { "cut": "0-15 15-15.25@90 15-15.25@65 15-15.25@45 r:.25" } } }
  }
}
```

He draws breath: his last beat, backwards. All of it drops by a fourth before the dog is there. The break stumbles.

- **A stutter** needs strokes that die away before the next, or one held note is heard: a drum, a pluck, a written note with gaps, `C4:.1@90 r:.15 C4:.1@60`.
- **Half speed** takes a row of its own, whose beats count double: `{"cut": "28-29", "speed": 0.5, "at": 14}` lets beat 14 sink by an octave.
- **An effect** stays shut with `"mix": 0` until a jump opens it. The section's end shuts it.
- `micro-looper` repeats what came just before. Let its `state` jump right after a stroke, or a tail hums: `[[14, "Listen"], [14, "Hold"]]`. `length` is in seconds: a quarter of a beat with `"smear": 0` stutters, one beat with `"speed": "Reverse"` runs backwards.
- `sustainer` with "Frozen moment", its `hold` jumping from "Off" to "On", holds a chord, or the last note of a recording.

Then ask `measure_audio`, with `from` and `to`, for that beat `against` the version before. The beat behind it must be as it was.
