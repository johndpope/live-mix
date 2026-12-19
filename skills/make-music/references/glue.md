# Glue

How a played take, a loop and a drum machine become one record.

## 1. Is it a part for this beat?

What was played to no beat is no part for a machine, however well it is cut:

- **Does it keep a beat?** `describe_sounds` says it of a take: `keeps a beat of its own: 84.1 BPM, nine of ten of its 32 hits within 12 ms`, or `keeps no beat of its own`. Give the piece that tempo, or one near it.
- **Do its chords change where bars begin? Could one sing its line?** `read_notes` shows both: read it before you write a note to it. Before a render `"check": true` tells what rubs ([lining-up](lining-up.md)).

If not, take another, or it stands alone, or drums come and go around it, or an instrument plays its best four bars.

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
      "feel": { "late": 6 },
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
        "take": { "cut": "1s-12.43s", "tight": 1 },
        "top": { "hold": true }
      },
      "moves": { "mix.level": [-3, -3, -3, 0] }
    },
    "groove": {
      "bars": 4,
      "play": {
        "take": { "cut": "12.43s-23.86s", "tight": 1 },
        "top": { "hold": true },
        "kick": { "steps": "X.....o...x....o" },
        "clap": { "cut": "r:1 0s-0.05s:2 0s-0.05s:1" },
        "hat": { "steps": "o.x.o.X.o.x.oxX." },
        "bass": { "hold": true }
      }
    },
    "end": {
      "bars": 2,
      "play": { "take": { "cut": "23.86s-27.6s" }, "bass": { "cut": "0-1.5 r:6.5" } }
    }
  },
  "form": "in groove end",
  "mix": { "preset": "Breaks with strings" }
}
```

## 2. Lay it on the beat

**`"tight": 1` beside a cut** lays each stroke on the nearest sixteenth, or triplet, of the beat that the take keeps. What rings after it goes along, up to the next, so nothing falls silent. The check says how many were moved, and how far: here 14 of the 16 in `in`, the furthest by 14 ms. Begin each cut on a stroke. `late` 6 lays all of it 6 ms behind the kick.

- `"tight": 15` moves only what is more than 15 ms off, and 0.5 goes half of the way. Both leave more of the hand.
- A chord is one stroke, and its spread stays as played.
- Where every second sixteenth is late alike, that is swing, and 1 takes it away, unless the part has that `swing` and `grid` in its `feel`: then its strokes go to the places that swing. `describe_sounds` says of a loop whether it `goes` straight, in triplets or swung, with the `swing` for what you write beside it.
- By hand, a length after each piece says its beats: `1s-2.44s:2`. One that is over before the next begins leaves a hole, and one cut just before a stroke that was heard already plays it twice. The check tells both.
- The report names a take that still strays, and two parts that strike the same beat apart each time, with what brings them together.

## 3. Somebody under the machine

A machine's strokes are alike, so from bar one a hand plays under it: a hand drum, a shaker, the top of a break. If none is recorded, write it: a strength for each stroke, two or three holes a bar, never the same ones, but always one before each stroke of a figure in the keys ([layers](layers.md)). Some styles want none. Chords and bass go round with the machine: [grooves](grooves.md). Accents go by their place in the bar: `x` is only 2.5 dB under `X`, `o` 7. A clap cut to `0s-0.05s` lasts a tenth of a second.

## 4. One room, one width, one bus

- All go into one small room, the kick hardly.
- `measure_audio` tells how far the sides of the take lie under its middle. Beside drums in one channel 8 dB is right: `utility` with `width` 0.6 takes 4 off them, 0.4 takes 8.
- One chain on the whole holds takes and machine together: a ready one of [mastering](mastering.md), here _Breaks with strings_, with nothing of your own in front of it. A machine's strokes stand high: the limiter still held 0.6 dB here. `groove` came out 4 dB over `in`. With a compressor, a tape and a soft clip written by hand in place of the chain it held 4.9, and 1.3 were left between the two.
- For the kick a take of chords steps back: `"duck": { "by": "kick", "down": 3 }`. A tune stays, or its first notes go.
- In a copy without the take the mids fall by 3 dB or more, or the glue has buried it.

## 5. The one sharp stroke

What is harsh may be 10 ms long, and no balance shows it. Look first where little else plays: over keys alone a hat stood out until it lay 12 dB under them.

Play each drum part alone at -30 through a `filter`, `"type": "High pass", "frequency": 5000`. In the picture a ring is a thin line in the `waveform`, and in the `spectrum` a dash and no column. A dip goes there: `parametric-eq`, `band4Gain` -12, `band4Q` 4, and `band4Freq` where the `loudest moment` of that tenth of a second is lowest. It took 11 dB, 8 percent beside it 7. Or play that sixteenth softer: `0-2.75 2.75-3@40 3-4`.

## 6. Ride

From scene to scene 3 to 4 dB, over two to four beats, more for an arrival or a hole. Then look at the sections behind the chain: its compressor takes up to 1 dB of a step, and its tone lifts what has bass. Here 4.3 came out as 4. Write what is missing into `mix.level`.
