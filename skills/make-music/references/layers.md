# Layers

A groove of one figure, a bass and a machine is bare: who fills it, where each one lies, and how all of them make room.

## Is it bare?

Ask of each eight bars:

- **Who holds** a tone for two beats or longer?
- **Who moves in sixteenths**, beside the hats?
- **Who answers**, in the hole of the figure?
- **Who goes on for four bars or more**, while the others go round?

With two or fewer it is bare, unless one holds and the other moves: `"check": true` counts that and says `bare`. The first three are in within half a minute.

That counts notes. The report measures the hole `between the strokes of the chords`, in dB: `one 35, two 40`. Filled as below it is 7 and 7. From 10 on, for sixteen bars in four-four, `bare` or `hollow` says where it lies and what fills it: who has to come up and to which `level`, or a left hand that holds the two lowest notes of each chord to the next stroke, 4 dB under the chords, with a `duck` under the kick.

## Four who fill

Bare: a figure in the keys ([grooves](grooves.md)), its bass and three drums.

```json piece
{
  "title": "Bare and filled",
  "tempo": 118,
  "key": "C minor",
  "feel": { "swing": 0.54, "grid": 0.25, "loose": 0, "touch": 0, "shape": 0 },
  "parts": {
    "drums": { "sound": "club-kit" },
    "keys": {
      "sound": "tine-piano",
      "params": { "tone": 0.9, "bark": 0.6 },
      "feel": { "roll": 14 },
      "send": { "room": -10 },
      "level": 2
    },
    "bass": { "sound": "sub-bass", "params": { "harmonics": 0.5, "release": 0.05 } }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "one": {
      "bars": 8,
      "chords": "Cm7 | Ebmaj7 | Fm9 | Abmaj7",
      "play": {
        "drums": { "steps": { "kick": "X...", "clap": "....x...", "open hat": "..x." } },
        "keys": {
          "follow": "chords",
          "rhythm": "..x...X..x...... | ..x...X.........",
          "range": "G3-C5",
          "voices": 4,
          "hold": 0.4,
          "velocity": 0.6
        },
        "bass": "C2:.75@110 r:2 C2:.25@84 r G1@76 r:.5 | Eb2:1@110 r Eb2:.5@84 r:.25 Bb1@76 r:1 | F1:.75@110 r:2 F1:.25@84 r C2@76 r:.5 | Ab1:1@110 r Ab1:.5@84 r:.25 Eb2@76 r:1"
      }
    },
    "two": { "like": "one" },
    "end": {
      "like": "one",
      "bars": 2,
      "chords": "Cm7 | Cm7",
      "play": { "drums": "off", "bass": "C2:1@110 r:3" },
      "moves": { "keys.release": 2.5, "bass.release": 1.5 }
    }
  },
  "form": "one two end",
  "mix": { "loudness": -24 }
}
```

Filled:

```json change
{
  "parts": {
    "bed": {
      "sound": "choir",
      "preset": "Humming",
      "effects": [{ "device": "filter", "params": { "type": "Low pass", "frequency": 600 } }],
      "duck": { "by": "keys", "down": 8, "back": 1 },
      "send": { "room": -14 },
      "level": 2
    },
    "hands": { "sound": "club-kit", "pan": -0.5, "send": { "room": -14 }, "level": -11 },
    "pluck": {
      "sound": "guitar",
      "preset": "Muted pattern",
      "pan": 0.5,
      "send": { "room": -8 },
      "level": -10
    },
    "line": {
      "sound": "tape-orchestra",
      "preset": "Still flutes",
      "pan": -0.35,
      "duck": { "by": "keys", "down": 5, "back": 2 },
      "send": { "room": -10 },
      "level": -4
    }
  },
  "sections": {
    "one": {
      "play": {
        "bed": { "follow": "chords", "range": "G3-Eb4", "voices": 2, "velocity": 0.6 },
        "pluck": "r:4 | r:2.5 D4:.5@74 r:.25 Bb3:.5@60 r:.25 | r:4 | r:2.5 Eb4:.5@74 r:.25 C4:.5@60 r:.25 | r:16"
      }
    },
    "two": {
      "play": {
        "hands": { "steps": { "shaker": "x.xox.xX.xoxoxXo|x.xox.xXoxoXoxXo" } },
        "line": "r:16 G5:6@70 F5:2@62 Eb5:6@72 C5:2@58"
      }
    },
    "end": { "play": { "pluck": "off" } }
  }
}
```

- **A hum holds**, or soft flutes, two tones of each chord, under its top, cut at 600 Hz: 5 to 6 dB under the keys in the report's last table.
- **A shaker moves**, left, in three strengths: 10 dB under.
- **A plucked string answers**, right, twice in eight bars, at the same place: 13 dB under.
- **Flutes go on**, in a line that falls over the other four bars: 12 dB under.

## They make room

The figure stays in front. Filled for the first time, two grooves lost theirs: most strokes rose 3 dB or less out of what lay before them, not 4 to 18.

To see it, measure a copy with two `filter`s on the `mix`, each `"type": "Band pass", "frequency": 1300, "q": 2`: the tenth of a second before a stroke and the one from it on. Here they lie 9 to 17 dB apart, in the bare one 11 to 38. So:

- **What is held is dark**, or has a dip of 4 dB around 1300 Hz. Over an organ in the hum's place the strokes rose by 2 to 11.
- **It bows to the hand** that plays the figure, not to the kick alone: `duck` by the keys, or by `["keys", "drums.kick"]`, 8 dB with a `back` of half the hole, here a beat. The line: 5 dB, 2 beats.
- **The sixteenth before a stroke is empty**, in the shaker and in hand drums. Over 800 Hz a shaker on every sixteenth took up to 9 dB.
- **One voice in a hole**, and one over C5. Tune, answer, echo and long line all like that octave, and two grooves had a crowd there and nobody in the one below. Here the answer lies below. Over the line the strokes rise by 2 to 10: four bars are enough.
- **Short tails.** A bright room on the clap lay over two strokes of the figure, until its `send` went down by 9 dB.

No kick is left out for them: the bass moves.

## Not all at once

Each eight bars one of them comes or goes. Where a tune or an answer goes, somebody else has its hole from the same bar on, or it stands open. All four together are for one place late in the piece, 8 or 16 bars. The break keeps the figure, who holds and a low note. At the end they leave one by one, within four bars.

Recordings of the person go first: strings and horns that hold, a flute, a loop of a shaker or congas at the tempo ([recordings](recordings.md)). See that a held one is in tune ([lining-up](lining-up.md)).
