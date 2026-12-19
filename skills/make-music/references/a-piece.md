# Small whole pieces

Two whole pieces, written out: one of loops that builds up, and one of written notes that begins at its top. Take from them how a thing is written. The order comes out of your own story ([composing](composing.md)).

```json piece
{
  "title": "Low tide",
  "tempo": 84,
  "key": "D minor",
  "parts": {
    "keys": { "sound": "Felt chords 84bpm Dm", "pan": -0.6, "send": "room" },
    "bow": {
      "sound": "Porch cello 84bpm Dm",
      "role": "lead",
      "pan": 0.25,
      "send": "room"
    },
    "drums": { "sound": "Dusty break 84bpm", "send": "room" },
    "bass": { "sound": "sub-bass" }
  },
  "spaces": {
    "room": {
      "device": "expanse",
      "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 }
    }
  },
  "sections": {
    "A": {
      "bars": 4,
      "chords": "Dm7 | Bbmaj7 | F6 | C",
      "play": { "keys": { "hold": true }, "bow": { "cut": "r:8 8-16" } }
    },
    "B": {
      "like": "A",
      "play": {
        "bow": { "hold": true },
        "drums": { "cut": "0-4 | 4-6 0-2 | 8-12 | 4-6 14-16" },
        "bass": "D2:3 r:1 | Bb1:3 r:1 | F1:3 r:1 | C2:3 r:1"
      },
      "moves": { "bow.level": 3 }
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
  "mix": { "loudness": -24 }
}
```

- `"hold": true` lets a loop run, fitted to tempo and key. `"cut"` plays pieces of it by their beats, in any order: `0-4` is its first bar.
- `D2:3` is a note of three beats, `r:1` a rest. The bass has the root of each chord in the keys, under the beat. A piece with no beat, such as one for piano and strings, needs none. What has the tune gets `"role": "lead"`. A part called `keys` is chords without it, and 4 dB softer.
- B is A and what it adds. Beat and bass wait for it, so it arrives: 6 dB louder, and 5 on a phone. The tune goes up with them, or it lies as deep as the drums.
- The end is the first bar at half speed, falling in one line over its two bars. There one second of a take fills two, and its hiss and clicks lie an octave lower: a filter at 5000 that hid them goes to 2500, by `"keys.filter.frequency": 2500` in the `moves` of `End`. A longer end stands first, and falls in its last two bars alone: `"mix.level": [[0, 0], [16, 0], [24, -36]]` in one of six bars.
- The `mix` is bare while you write. Last comes `{"mix": {"preset": "Breaks with strings"}}`, a ready chain ([mastering](mastering.md)): it comes out at -14, and the limiter holds nothing down.

## The other way round

Somebody runs for the last bus, and it waits:

```json piece
{
  "title": "Last bus",
  "tempo": 112,
  "key": "F# minor",
  "parts": {
    "bow": {
      "sound": "close-solo-strings",
      "role": "lead",
      "performing": { "length": 0 },
      "send": "room"
    },
    "right": {
      "sound": "felt-piano",
      "preset": "Bare",
      "role": "lead",
      "performing": true,
      "pedal": { "change": "chords", "depth": 0.5 },
      "send": "room"
    },
    "left": {
      "sound": "felt-piano",
      "preset": "Bare",
      "performing": true,
      "pedal": "chords",
      "pan": -0.3,
      "send": "room"
    },
    "bass": { "sound": "string-bass", "performing": true },
    "kit": { "sound": "drum-kit", "level": -2, "send": "room" }
  },
  "spaces": { "room": { "device": "plate-reverb", "preset": "Tight room" } },
  "sections": {
    "run": {
      "bars": 3,
      "chords": "F#m | Bm7 | Dmaj7:2 E7:2",
      "play": {
        "bow": "F#4:.5 A4 C#5:1.5 B4:.5 A4:1 | B4:1.5 A4:.5 F#4:2 | F#4:.5 A4 C#5:1 E5 D5",
        "left": "[F#3 A3 C#4]:1.5 [F#3 A3 C#4]:2.5 | [F#3 A3 D4]:1.5 [F#3 A3 D4]:2.5 | [F#3 A3 C#4]:2 [G#3 B3 D4]:2",
        "bass": "F#1:1.5 F#1:1 C#2:1.5 | B1:1.5 B1:1 F#1:1.5 | D2:2 E2:2",
        "kit": {
          "steps": {
            "kick": "X..x..x...x.x...",
            "snare": "....X..o....X..o",
            "closed hat": "x.xox.xox.xox.xo"
          }
        }
      },
      "moves": { "bow.level": 4 }
    },
    "stop": {
      "bars": 3,
      "chords": "F#m | % | A",
      "play": {
        "bow": "C#5:12",
        "left": "[F#3 A3 C#4]:3 r:1 | r:4 | [E3 A3 C#4]:4",
        "bass": "F#1:3 r:1 | r:4 | A1:4",
        "kit": "[C4 E4]:1@120 r:11"
      }
    },
    "home": {
      "bars": 5,
      "chords": "A | D | Bm7:2 E7:2 | A | %",
      "play": {
        "bow": "C#4:4 | D4 | D4:2 E4 | E4:8",
        "right": "F#4:.5 A4 C#5:1.5 B4:.5 A4:1 | B4:1.5 A4:.5 F#4:2 | F#4:.5 A4 C#5:1 E5 D5 | C#5:8",
        "left": "r:1 [E3 A3 C#4]:3 | r:1 [F#3 A3 D4]:3 | [F#3 A3 D4]:2 [G#3 B3 D4]:2 | [A2 E3 A3]:8",
        "bass": "A1:4 | D2 | B1:2 E2 | A1:8"
      },
      "moves": {
        "right.dynamics": ["pp", "mp", "pp"],
        "left.dynamics": "p",
        "bow.level": -8,
        "bass.level": -5
      }
    }
  },
  "form": "run stop home",
  "mix": { "loudness": -24 }
}
```

- All play from the first beat. Then one note is held, and then they are home: `run` is 5 dB louder than `stop` and `home`, on a phone 4.
- The held note is the fifth of F# minor, then alone, then the third of A major. On major chords the tune comes back, softly, and somebody else has it.
- The chords have one habit in each scene: in `run` on 1 and on the half after 2, in `home` a beat behind the bass. Only the bar that leads on has two of them, on 1 and on 3.
- `performing` stands on the four that hands play, and not on the kit. It lets the last note of a phrase go early, a bow by up to 0.7 s: `"length": 0` holds it.
- The last chord is struck, and rings until it is gone. `low_note_stops` says where its low note is let go before the rest.
