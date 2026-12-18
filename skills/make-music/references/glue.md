# Glue

How a played take, a loop and a drum machine become one record.

## 1. Is it a part for this beat?

What was played to no beat is no part for a machine, however well it is cut:

- **Does it keep a beat?** `hits` in `describe_sounds` are its strokes, and `(seconds - first) * tempo / 30` counts eighths. Take thirty and try tempos from 60 to 140 in steps of 0.1: in whole ones a steady hand looks lost. At its best a steady take had every stroke within 30 ms of an eighth, one that wandered half. In sixteenths, by `/ 15`, the steady one had all, the other three quarters: still a no.
- **Do its chords change where bars begin? Could one sing its line?** `read_notes` shows both: read it before you write a note to it. Before a render `"check": true` tells what rubs ([lining-up](lining-up.md)).

If not, take another, or it stands alone, or drums come and go around it, or an instrument plays its best four bars. Three steady takes needed 18 cuts for 89 strokes, three that wandered 78: a record that skips.

This take is steady:

```json piece
{
  "title": "Back room",
  "tempo": 84,
  "key": "D minor",
  "feel": { "loose": 0, "touch": 0, "shape": 0 },
  "parts": {
    "take": {
      "sound": "Sunday take",
      "role": "lead",
      "level": 3,
      "feel": { "late": -44 },
      "send": { "room": -8 }
    },
    "top": {
      "sound": "Dusty break 84bpm",
      "level": -6,
      "effects": [{ "device": "auto-filter", "params": { "type": "Highpass", "cutoffHz": 2500 } }],
      "pan": -0.6,
      "send": "room"
    },
    "kick": { "sound": "Kick", "send": { "room": -26 } },
    "clap": { "sound": "Snare 1", "send": "room" },
    "hat": { "sound": "Closed Hat", "pan": 0.6, "send": "room" },
    "bass": { "sound": "Porch bass 84bpm Dm" }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "in": {
      "bars": 4,
      "play": {
        "take": { "cut": "1s-2.44s:2 2.39s-6.74s:6 6.69s-8.87s:3 8.82s-12.43s:5" },
        "top": { "hold": true }
      },
      "moves": { "mix.level": [-3, -3, -3, 0] }
    },
    "groove": {
      "bars": 4,
      "play": {
        "take": { "cut": "12.38s-16.7s:6 16.65s-19.21s:3.5 19.16s-23.15s:5.5 23.1s-23.86s:1" },
        "top": { "hold": true },
        "kick": { "steps": "X.....o...x....o" },
        "clap": { "cut": "r:1 0s-0.05s:2 0s-0.05s:1" },
        "hat": { "steps": "o.x.o.X.o.x.oxX." },
        "bass": { "hold": true }
      }
    },
    "end": {
      "bars": 2,
      "play": { "take": { "cut": "23.81s-27.6s:8" }, "bass": { "cut": "0-1.5 r:6.5" } }
    }
  },
  "form": "in groove end",
  "mix": { "preset": "Breaks with strings" }
}
```

## 2. Lay it on the beat

What a stroke is over or under a whole eighth, times `30000 / tempo`, is its lean in ms. A hand leans slowly: what stands 30 ms off those around it is no stroke, and where it only grows, the tempo is a little off. `hits` ends at 48 and misses soft strokes. Ten seconds of the take, through `sift`, "Only the strikes", and added with `add_sounds`, have more.

**Cut where the lean has changed by 10 ms since the last cut**, best after a rest. After the colon stand the beats up to the next one.

- Each piece begins 0.05 s before its stroke, or one that has to wait is struck twice, and ends 0.05 s after the next begins. `late` -44 lays all of it 6 ms behind the kick. Only the very first begins at its stroke.
- A chord is one stroke, and its spread stays as played.
- Where every second sixteenth is late alike, that is swing. Give the piece `"swing": 0.58` and `"grid": 0.25`, and count from there. Laid straight, one take got 21 cuts, not 3, and lost its swing.

## 3. Somebody under the machine

A machine's strokes are alike, so from bar one a hand plays under it: a hand drum, a shaker, the top of a break. If none is recorded, write it: a strength for each stroke, two or three holes a bar, never the same ones, but always one before each stroke of a figure in the keys ([layers](layers.md)). Some styles want none. Chords and bass go round with the machine: [grooves](grooves.md). Accents go by their place in the bar: `x` is only 2.5 dB under `X`, `o` 7. A clap cut to `0s-0.05s` lasts a tenth of a second.

## 4. One room, one width, one bus

- All go into one small room, the kick hardly.
- `measure_audio` tells how far the sides of the take lie under its middle. Beside drums in one channel 8 dB is right: `utility` with `width` 0.6 takes 4 off them, 0.4 takes 8.
- One chain on the whole holds takes and machine together: a ready one of [mastering](mastering.md), here _Breaks with strings_, with nothing of your own in front of it. A machine's strokes stand high: the limiter still held 0.6 dB here. `groove` came out 4 dB over `in`. With a compressor, a tape and a soft clip written by hand in place of the chain it held 3.5, and 2 were left between the two.
- For the kick a take of chords steps back: `"duck": { "by": "kick", "down": 3 }`. A tune stays, or its first notes go.
- In a copy without the take the mids fall by 3 dB or more, or the glue has buried it.

## 5. The one sharp stroke

What is harsh may be 10 ms long, and no balance shows it. Look first where little else plays: over keys alone a hat stood out until it lay 12 dB under them.

Play each drum part alone at -30 through a `filter`, `"type": "High pass", "frequency": 5000`. In the picture a ring is a thin line in the `waveform`, and in the `spectrum` a dash and no column. A dip goes there: `parametric-eq`, `band4Gain` -12, `band4Q` 4, and `band4Freq` where the `loudest moment` of that tenth of a second is lowest. It took 11 dB, 8 percent beside it 7. Or play that sixteenth softer: `0-2.75 2.75-3@40 3-4`.

## 6. Ride

From scene to scene 3 to 4 dB, over two to four beats, more for an arrival or a hole. Then look at the sections behind the chain: its compressor takes up to 1 dB of a step, and its tone lifts what has bass. Here 4.3 came out as 4.1. Write what is missing into `mix.level`.
