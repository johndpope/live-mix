# An orchestra

Many players at once: who leads, how they climb, how they end.

What one hears in front is played by the person's own recorded instruments, each tried key by key first ([notation](notation.md)). What comes with Live Mix is computed and fills up behind them. Here all of it is computed, so that you can try it:

```json piece
{
  "title": "Over the pass",
  "tempo": 76,
  "key": "D major",
  "parts": {
    "violins": {
      "sound": "chamber-strings",
      "params": { "attack": 0.12, "release": 0.5 },
      "feel": { "late": -50 },
      "role": "lead",
      "pan": -0.5,
      "send": { "hall": -4 }
    },
    "violas": {
      "sound": "chamber-strings",
      "params": { "attack": 0.08, "release": 0.4 },
      "feel": { "late": -50 },
      "pan": 0.2,
      "send": { "hall": -4 }
    },
    "cellos": {
      "sound": "chamber-strings",
      "params": { "attack": 0.12, "release": 0.5 },
      "feel": { "late": -50 },
      "role": "lead",
      "pan": 0.5,
      "send": { "hall": -4 }
    },
    "horns": {
      "sound": "horns",
      "params": { "attack": 0.12, "release": 0.6 },
      "feel": { "late": -50 },
      "role": "lead",
      "pan": -0.2,
      "send": "hall"
    },
    "drum": { "sound": "night-drum", "level": -9, "send": "hall" },
    "crash": { "sound": "club-hard-hit", "level": -6, "send": "hall" },
    "low": { "sound": "sub-bass", "level": -8 }
  },
  "spaces": {
    "hall": { "device": "expanse", "params": { "size": 0.4, "decay": 2.2, "lowCut": 200 } }
  },
  "sections": {
    "fog": {
      "bars": 4,
      "chords": "D | Bm | G | A",
      "play": {
        "cellos": "A2:1.5 B2:.5 C#3:1 E3:1 | D3:3 r:1 | B2:1.5 C#3:.5 D3:1 F#3:1 | E3:3 r:1"
      },
      "moves": { "mix.level": 2 }
    },
    "climb": {
      "bars": 8,
      "chords": "Bm | Em | F#m | G | Em | A | G | A",
      "play": {
        "violins": "B3:1.5 C#4:.5 D4:1 F#4:1 | E4:3 r:1 | C#4:1.5 D4:.5 E4:1 A4:1 | G4:3 r:1 | E4:1.5 F#4:.5 G4:1 B4:1 | A4:3 r:1 | G4:1.5 A4:.5 B4:1 D5:1 | C#5:3 r:1",
        "cellos": "B2:4 | E3:4 | F#3:4 | G3:4 | E3:2 G3:2 | A3:2 G3:2 | G3:2 B3:2 | A3:3 r:1",
        "violas": "r:4 | r:4 | ([A3 C#4]:.5)*8 | ([B3 D4]:.5)*8 | ([B3 E4]:.5)*8 | ([C#4 E4]:.5)*8 | ([D4 G4]:.5)*8 | ([C#4 E4]:.5)*6 r:1",
        "horns": "r:4 | r:4 | r:4 | r:4 | B3:3.75 r:.25 | C#4:3.75 r:.25 | D4:3.75 r:.25 | E4:3 r:1",
        "drum": "r:4 | r:4 | r:4 | r:4 | r:4 | r:4 | A1:4~ | A1:3 r:1"
      },
      "moves": { "mix.level": [-6, -4] }
    },
    "top": {
      "bars": 4,
      "chords": "D | Bm | G | A",
      "play": {
        "violins": "[A4 A5]:1.5@120 [B4 B5]:.5 [C#5 C#6]:1 [E5 E6]:1 | [D5 D6]:3 r:1 | [B4 B5]:1.5 [C#5 C#6]:.5 [D5 D6]:1 [F#5 F#6]:1 | [E5 E6]:4",
        "horns": "A3:1.5@120 B3:.5 C#4:1 E4:1 | D4:3 r:1 | B3:1.5 C#4:.5 D4:1 F#4:1 | E4:4",
        "violas": "([F#4 A4]:.5)*8 | ([F#4 B4]:.5)*8 | ([G4 B4]:.5)*8 | ([A4 C#5]:.5)*8",
        "cellos": "D3:2 A3:2 | B2:2 F#3:2 | G2:2 D3:2 | A2:4",
        "low": "D1:4 | B0:4 | G1:4 | A1:4",
        "drum": "D2:1 r:3 | B1:1 r:3 | G1:1 r:3 | A1:4",
        "crash": {
          "steps": {
            "crash": "X............... | ................ | ................ | ................"
          }
        }
      }
    },
    "gone": {
      "bars": 4,
      "play": { "horns": "D4:16", "cellos": "[D2 A2 F#3]:16", "low": "D1:16" },
      "moves": { "mix.level": [0, -60] }
    }
  },
  "form": "fog climb top gone",
  "mix": { "loudness": -24 }
}
```

- **One tune.** In `fog` it is low and alone. `climb` has only its first bar, each time higher and never home. In `top` it is whole, in the home key.
- **A climb** is made of players and height: a new one every two bars, the light ones first, then horns, then drums. Long notes become eighths. It grows by 5 dB and still lies 4 under what comes, and a beat of rest at its end lets the hall ring. So `top` is 5 dB louder than the bars before it, on a phone too. With the climb at its full level it was 1.
- **Hold back** what makes the top: the lowest note, the crash, the tune in two octaves. The second octave gave 1 dB of the step on a phone.
- **A light low end.** With `low` and `drum` at their own level the top was 1 dB softer on a phone, and at -14 half as much again had to be held.
- **A tune that several play has one leader.** The others take another octave and stay behind. At the same pitch and as loud they only thicken it. The report counts parts and not voices: it may call each of them hidden while the tune is clear.
- **Bows and horns speak late**, by half a second and more as they come. A short `attack` lets them play a line, and `"late": -50` sends them ahead: the first stroke of the top came out 2 dB louder on a phone. It has a strength of its own too, `@120`.
- **Seats** stay where they are: high strings on the left, low ones on the right, horns behind. One hall of two seconds holds them all, and who sits further back sends more into it.
- **The end.** When all stopped at once, the hall was empty after a second and a half. So the horns hold on, which a phone plays too, and all falls together.

One climb that lands is what everybody writes. Let the first one break off into one soft voice and only the second land, or begin at the top.

## Writing for them

- Chords lie wide below ([composing](composing.md)) and close in the middle.
- Who blows breathes after about eight seconds: the phrase ends a quarter of a beat early. Bows turn: a tone of more than two bars is struck again. Only the last tone is held on.
- One loud trumpet or trombone weighs as much as two horns.
- A player who was recorded softly stays soft at any level. `analog-drive` with `"circuit": "Triode", "drive": 0.8` gave a softly blown horn as much from 2 to 5 kHz as blowing hard does.

The mix is bare. Last comes `{"mix": {"preset": "Slow and wide"}}` ([mastering](mastering.md)): at -14 nothing is held down.

Wrong: all enter at once and stay, one tune in three parts at one pitch, a hall for each group, a climb by `mix.level` alone.
