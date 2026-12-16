# A small whole piece

A whole piece of four parts, written out: a loop held and cut, chords, a bass on their roots, and an end at half speed.

```json piece
{
  "title": "Low tide",
  "tempo": 84,
  "key": "D minor",
  "parts": {
    "keys": { "sound": "Felt chords 84bpm Dm", "pan": -0.6, "send": "room" },
    "bow": { "sound": "Porch cello 84bpm Dm", "role": "lead", "pan": 0.25, "send": "room" },
    "drums": {
      "sound": "Dusty break 84bpm",
      "effects": [{ "device": "analog-drive", "params": { "mix": 0.5 } }],
      "send": { "room": -16 }
    },
    "bass": { "sound": "sub-bass" }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "A": {
      "bars": 4,
      "chords": "Dm7 | Bbmaj7 | F6 | C",
      "play": { "keys": { "hold": true }, "bow": { "cut": "r:12 12-16" } }
    },
    "B": {
      "like": "A",
      "play": {
        "bow": { "hold": true },
        "drums": { "cut": "0-4 | 4-6 0-2 | 8-12 | 4-6 14-16" },
        "bass": "D2:3 r:1 | Bb1:3 r:1 | F1:3 r:1 | C2:3 r:1"
      }
    },
    "End": {
      "bars": 2,
      "play": {
        "keys": { "cut": "0-8", "speed": 0.5 },
        "bow": { "cut": "8-16", "speed": 0.5 },
        "bass": "D2:8"
      },
      "moves": { "mix.level": [0, -36] }
    }
  },
  "form": "A B End",
  "mix": { "loudness": -14 }
}
```

- `"hold": true` lets a loop run, fitted to tempo and key. `"cut"` plays pieces of it by their beats, in any order: `0-4` is its first bar.
- `D2:3` is a note of three beats, `r:1` a rest. The bass has the root of each chord that `read_notes` found in the keys.
- B is A and what it adds. Beat and bass wait for it, so it arrives: 4 dB louder, on a phone too.
- The end is the first bar at half speed, falling in one line. The `mix` is bare: its chain comes last, _Breaks with strings_ in [mastering](mastering.md).
