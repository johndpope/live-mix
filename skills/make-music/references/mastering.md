# Mastering

Six chains for the whole mix, and how to set one.

It is the last tenth. An arrival is written ([composing](composing.md)), and a band that is off by more than 5 dB is mended in the parts ([mixing](mixing.md)).

## What happens to the mix

It meets its chain at about -20 LUFS, however loud the parts are. Behind the chain it is turned up to `loudness`, and a limiter keeps the tips under `peak`. "peaks held down" says how far the highest stood over it. A lower `peak` is no softer, but denser: -1 is open, -3 dense, and -4 the lowest to use. This piece has no chain, and the limiter has 4.3 dB to hold:

```json piece
{
  "title": "Harbour lights",
  "tempo": 92,
  "key": "E minor",
  "parts": {
    "bow": { "sound": "Porch cello 84bpm Dm", "role": "lead", "send": "room" },
    "keys": { "sound": "Felt chords 84bpm Dm", "pan": -0.5, "send": "room" },
    "break": { "sound": "Dusty break 84bpm", "level": -3 },
    "bass": { "sound": "Porch bass 84bpm Dm" }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "quay": { "bars": 4, "play": { "bow": { "cut": "0-8 | r:8" }, "keys": { "hold": true } } },
    "out": {
      "like": "quay",
      "play": { "bow": { "cut": "0-16" }, "break": { "hold": true }, "bass": { "hold": true } }
    }
  },
  "form": "quay out",
  "mix": { "loudness": -14 }
}
```

## The chains

This is _Breaks with strings_, and with it the limiter holds 0.6. A glued piece takes of it the `ambient-eq` alone ([glue](glue.md)):

```json change
{
  "mix": {
    "peak": -1,
    "effects": [
      {
        "device": "ambient-eq",
        "params": { "lowCut": 28, "low": 2, "body": -2.5, "presence": -3, "air": 1, "clear": 0 }
      },
      {
        "device": "compressor",
        "params": { "threshold": -18, "ratio": 1.5, "attack": 0.03, "release": 0.15, "knee": 10 }
      },
      {
        "device": "tape",
        "preset": "Mastering deck",
        "params": { "drive": 0.2, "hiss": 0, "tone": 0.65 }
      },
      { "device": "saturator", "params": { "curve": "Hard", "driveDb": 7.7, "outputDb": -7.7 } }
    ]
  }
}
```

The others differ in these, and `outputDb` is always `driveDb` with a minus:

| kind             | peak | lowCut | low | body | presence | air | driveDb |
| ---------------- | ---- | ------ | --- | ---- | -------- | --- | ------- |
| Quiet acoustic   | -1   | 26     | 1.5 | -3   | -1       | 1   | no clip |
| Slow and wide    | -1   | 28     | 3.5 | -4   | -4       | 2   | 7.7     |
| House and garage | -3   | 28     | 2   | -3.5 | -1       | 2.5 | 9.7     |
| Bright and short | -3   | 30     | 2   | -3   | -1.5     | 4   | 9.7     |
| A sound logo     | -2   | 30     | 2   | -3   | -1.5     | 4   | 8.7     |

_Quiet acoustic_ is `ambient-eq` and `tape` alone: no compressor, and no clip.

- `compressor` holds it together. Without a `knee` it does nothing.
- `tape` rounds the tips.
- `saturator` clips the tips, so that the limiter need not pump. The price is dirt: a clean voice or pad shows it first and gets 1 dB less.

## Three takes

1. **Tone.** Bring the balance in the report within 2 dB of where eight finished mixes made here lie: sub 0, bass +1, low mids -2, mids -1, upper mids -3.5, highs -1, air -2. The band of the tune may stay 3 dB over: this chain put 250 to 1200 Hz 4 dB further under the kick, with `low` 3, `body` -4 and a cut at 1000 Hz it was 6. Quiet music may be up to 7 dB darker in highs and air. One piano alone has no sub, highs at -14 to -28 and air under -30: leave it so. With a `profile`, go by its line instead. First turn what is furthest off. Then ask the biggest scene alone, with `from` and `to`: it may lack low mids that the whole has. `low` +2 gives 1.2 of sub and 0.4 of bass. `body` -2 takes 1.2 of low mids, `presence` -2 takes 1.6 of upper mids and 0.7 of highs. `air` +2 gives 1.6 of air, and hiss as much.
2. **Clip.** At most 1 dB held down is right. What is more goes to `driveDb`, or a glued piece goes to -16 unless they asked for -14. If the peak lies over 1 dB under `peak`, go back by that. In quiet music up to 3 dB is right. Over that `mix.level` goes down by 2 in the phrase that peaks. `measure_audio` with `from` and `to` finds it in a version at `"loudness": -24`: what peaks over -11 there is what the limiter held.
3. **Density.** If the loudest section lies more than 4 dB over the whole, turn it down by 1 or 2. `peak` is at least that difference less 5: where it is 3, -2 or more.

One or two bands are often left. Stop there.

## When something is off

- Dull: first the part that leads ([notation](notation.md)), then `air` +2. Where a recording ends at 5 kHz an EQ finds nothing to lift. On a bow or a voice `analog-drive`, preset "Sheen" with `"mix": 0.3`, writes new highs. A keyboard loses touch by it.
- Boomy: `body` -2, and for too much bass a `parametric-eq` with `band1Freq` 110, `band1Gain` -4 and `band1Q` 0.7.
- Harsh: one stroke of one part ([glue](glue.md)), then `presence` -2, then the clip 1 dB less.
- The bass is wide: `spread`, preset "Firm bass". What you add stands before the clip.
- Narrow, the sides over 15 dB under the middle: pan the parts first, then a `stereo-widener` with `width` 0.56.
- It pumps: take 2 again, then no compressor.
- The big section is small: 1.5 dB more in that section give 1 to 1.4 behind the chain.

## Before it goes out

- **One channel.** A copy with `{"device": "utility", "preset": "Mono"}` as the last effect: over 500 Hz no band falls by more than 2 dB. If one does, `width` 0.38.
- **Packed**, a clipped mix rises, from -1 to +0.1 as an mp3 of 192 kbit. Hand over the WAV, or ask for a `peak` of -2 with 1 dB more `driveDb`.
- **Beside a mix that they love**: `measure_audio` with your piece as `of` and its file as `against` names each band that is off, the width and the range. Beside three or more of them: [by-ear](by-ear.md).
- **How loud**: online players bring all of it to about -14. A club wants it louder, a film softer.
