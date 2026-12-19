# Mastering

A ready chain for the whole mix by its name, which one for which music, and how to set it.

It is the last tenth: an arrival is written ([composing](composing.md)), a balance made in the parts ([mixing](mixing.md)).

## One name

`preset` stands for all that a mix needs:

```json piece
{
  "title": "Harbour lights",
  "tempo": 92,
  "key": "E minor",
  "parts": {
    "bow": { "sound": "Porch cello 84bpm Dm", "role": "lead", "pan": 0.3, "send": "room" },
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
  "mix": { "preset": "Breaks with strings" }
}
```

It comes out at -14 LUFS, and the limiter holds nothing down. With no chain it held 3.4.

| `preset`              | for                                                 | held down here |
| --------------------- | --------------------------------------------------- | -------------- |
| `Quiet acoustic`      | a piano, a guitar, a few players, and no drums      | 3.6 dB         |
| `Slow and wide`       | slow scenes, pads, strings, long rooms              | 0              |
| `Breaks with strings` | broken beats under strings, a small band with drums | 0              |
| `House and garage`    | music to dance to: dense, with its `peak` at -4     | 0.2 dB         |
| `Bright and short`    | a spot, a jingle, a sound logo: its `peak` is -3    | 0.2 dB         |

`ambient-eq` sets the tone, `compressor` holds it together, `tape` rounds the tips, `stereo-widener` takes 3 dB off the sides of the bass, and `saturator` cuts tips off, so the limiter has less to do. The price is dirt, the most with the last two chains: not for one piano alone. `Quiet acoustic` has no clip, and with drums the limiter then held up to 8 dB. All of it comes out up to 4 dB narrower. A mix meets the chain at -20 LUFS (`into`), whatever its levels, moves and rooms do.

## One knob

```json change
{ "mix": { "moves": { "ambient-eq.body": -4.5, "ambient-eq.presence": -1 } } }
```

A value under `moves` is where the knob stands from start to end, and not how far it turns. The first answer has all: `body` stood at -2.5, `presence` at -3. This took low mids from +2.7 to +1.5, upper mids from -8.5 to -6.2. The line `mix:` of each answer says what is on, and `null` puts a knob back. For an effect more send `effects` whole, yours before the `saturator`. Another `preset` takes the place of it all, your knobs too.

## How loud

Online players bring all to about -14. What that costs, the answer has as "peaks held down", in dB or as "none":

- **With a beat** 3 dB at most, or kicks lose their edge: the second take.
- **Quiet**, a piano alone or a scene, 3 dB at most. Where it is more, `"loudness": -16` goes beside the `preset`, or -18. What is asked 2 dB softer has about 2 dB less to hold.

## Three takes

1. **Tone.** Bring the balance within 2 dB of eight finished mixes made here: sub 0, bass +1, low mids -2, mids -1, upper mids -3.5, highs -1, air -2. The band of the tune may stay 3 dB over: the chain puts low mids 3 dB further under the bass. Slow music with no beat may have up to 11 dB less sub and 6 more mids, and quiet music up to 7 less highs and air. The groove of [arranging](arranging.md) has bass +3, highs -6 and air -8. One piano alone keeps its own balance. With a `profile`, go by its line instead. What is off by more than 5 belongs to the parts, and so do mids. Of the rest first turn what is furthest off: 2 dB of `low` give 1.2 of sub, of `body` 1 of low mids, of `presence` 1.6 of upper mids, of a `parametric-eq` at 6500 Hz 1.4 of highs, and of `air` 1.5, and hiss as much. The chain itself takes up to 6 dB of upper mids: a mix that had few gets `presence` 0. Then measure the biggest section (`measure_audio`, `from`, `to`): it may lack low mids.
2. **Clip.** Where too much is held down, turn `saturator.driveDb` up by 1. If the peak lies over 1 dB under `peak`, turn it back by that. A `peak` 1 dB lower asks for 1 more.
3. **Density.** If the loudest section lies more than 4 dB over the whole, its `moves` get `"mix.level": -1`, or -2.

One or two bands are often left: stop.

## When something is off

- Dull: first the part that leads ([notation](notation.md)), then `air`, but over drums it makes the hats sharp. Where a recording ends at 5 kHz an EQ finds nothing to lift: on that part `analog-drive`, preset "Sheen" with `"mix": 0.3`, writes new highs.
- Boomy: `body` 2 lower, and for too much bass a `parametric-eq` with `band1Freq` 110, `band1Gain` -4 and `band1Q` 0.7.
- Harsh: one stroke of one part ([glue](glue.md)), then `presence` 2 lower, then the clip 1 dB less.
- Narrow, the sides over 16 dB under the middle: pan the parts first, then `stereo-widener.width` 0.56.
- It pumps, or a line `lift:` is there: the second take again, then `compressor.ratio` 1.
- The big section is small, or two came close: the tone takes low mids and gives bass, and once left 0.3 dB of 2.1. `"mix.level": 1.5` in one gave 1.4 dB.

## Before it goes out

- **One channel.** A copy whose `effects` are those of the chain, as the answer printed them, and `{"device": "utility", "preset": "Mono"}` behind them: over 500 Hz no band falls by more than 2 dB. If one does, `stereo-widener.width` 0.38.
- **Packed** as an mp3 of 128 kbit the peaks rose by up to 2 dB, once to 1 over 0. Hand over the WAV, or lower the `peak` by 1 (second take).
- **Beside a mix that they love**: `measure_audio` with your piece as `of` and its file as `against` names each band that is off. Beside three or more: [beside](beside.md).
