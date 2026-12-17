# Layers

A groove of one figure, a bass and a machine is bare: who fills it, where each one lies, and how all of them make room.

## Is it bare?

Ask of each eight bars:

- **Who holds** a tone for two beats or longer?
- **Who moves in sixteenths**, beside the hats of the machine?
- **Who answers**, in the hole of the figure?
- **Who goes on for four bars or more**, while the others go round?

With two or fewer it is bare, unless one holds and the other moves: `"check": true` counts that and says `bare`. No level mends it. The first three are in within half a minute.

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
      "sound": "string-machine",
      "preset": "Slow wide ensemble",
      "effects": [{ "device": "filter", "params": { "type": "Low pass", "frequency": 900 } }],
      "duck": { "by": "keys", "down": 10, "back": 2 },
      "send": { "room": -14 },
      "level": -3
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
        "pluck": "r:4 | r:2.5 D5:.5@74 r:.25 Bb4:.5@60 r:.25 | r:4 | r:2.5 Eb5:.5@74 r:.25 C5:.5@60 r:.25 | r:16"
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

- **Strings hold** two tones of each chord, under its top, on both sides and dark: 12 dB under the keys. In two finished grooves it lay 9 to 13 under.
- **A shaker moves**, left, in three strengths: 11 dB under.
- **A plucked string answers**, right, twice in eight bars, at the same place: 13 dB under.
- **Flutes go on**, in a line that falls over the other four bars: 12 dB under.

These distances are in the table "each part in each section". `bare` and `narrow` are gone, and the drums lie 1.8 dB lower beside the rest.

## They make room

The figure stays in front. Filled for the first time, two grooves lost theirs: most of its strokes rose 3 dB or less out of what lay before them, where they had risen 4 to 18.

To see it, make a copy with a `filter` on the `mix`, `"type": "Band pass", "frequency": 1300`. There `measure_audio` gives the `peak` of the tenth of a second before a stroke and of the one from it on. Here they lie 5 to 22 dB apart, in the bare one 10 to 28. So:

- **What is held is dark**, or has a dip of 4 dB around 1300 Hz. Left bright, these strings took up to 3 dB from a stroke.
- **It bows to the hand** that plays the figure, not to the kick alone: `duck` by the keys, or by `["keys", "drums.kick"]`, 8 to 12 dB, 5 for a line, and a `back` nearly as long as the hole, here 2 beats. So it swells where nobody strikes. With 0.4 it took up to 5 dB from the next stroke.
- **The sixteenth before a stroke is empty**, in the shaker and in hand drums. Over 800 Hz a shaker on every sixteenth took up to 9 dB.
- **One voice in a hole.** Hook, answer and long line all like the octave over C5. Here the answer has the first half of eight bars, the line the second. It takes most, up to 7 dB: four bars are enough.
- **A mallet doubles an octave higher.** On the very notes of an electric piano one took 10 dB off the first of them. It went up, and 8 dB softer.
- **Short tails.** A bright room on the clap lay over two strokes of the figure, until its `send` went down by 9 dB.

No kick is left out to make room: the bass moves instead.

## Not all at once

Each eight bars one of them comes or goes. All four together are for one place, eight or sixteen bars long, late in the piece. The break keeps the figure and who holds, and there the strings may be 4 dB louder. At the end they leave one by one, within four bars.

Recordings of the person go first: strings and horns that hold, a flute, a loop of a shaker or congas at the tempo ([recordings](recordings.md)). See that a held one is in tune before it gets the bed ([lining-up](lining-up.md)).
