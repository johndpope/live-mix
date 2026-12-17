# Grooves

Over a drum machine chords and bass keep one rhythm each from the first bar to the last, and other things change.

This is the taste of music that goes round and round, for people who dance or nod to it. A beat under a story, or under somebody who plays, needs no such figure: there [variation](variation.md) holds.

## The figure

- **Two bars**, five to nine strokes on the sixteenths, at least three of them off the beat, and one rest in which one could clap. After four bars a dancer knows where the next stroke comes.
- **On top a tune** of three or four tones, which stays nearly the same while the chords move under it.
- **Four chords** with thirds go round, or one in two or three positions. Their lowest tone comes from the bass.
- **The bass is a second figure**, as long, in the holes of the first.

Write three for the keys, lay each beside the drums and the bass, and keep the one with the best holes:

- `x...x...x...x...|x...x...x...x...` kick
- `....x.......x...|....x.......x...` clap
- `x.........xx..x.|x............xx.` bass
- `..x..x.x........|..x..x.x..x.....` keys

Three strokes, the same three a bar later, and then a fourth, the highest of all. None falls on the kick, the clap or the bass, and in the ten empty sixteenths behind the first three the bass answers. Two others met the bass two and three times.

```json piece
{
  "title": "Two bars round",
  "tempo": 116,
  "key": "G minor",
  "feel": { "swing": 0.54, "grid": 0.25, "loose": 0, "touch": 0, "shape": 0 },
  "parts": {
    "drums": { "sound": "club-kit" },
    "keys": {
      "sound": "tine-piano",
      "params": { "tone": 0.9 },
      "feel": { "late": 4, "roll": 14 },
      "send": { "room": -8 },
      "level": 2
    },
    "high": {
      "sound": "modal-bells",
      "preset": "Vibraphone",
      "send": "room",
      "pan": 0.4,
      "level": -2
    },
    "bass": { "sound": "sub-bass", "params": { "harmonics": 0.5, "release": 0.05 } }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "door": {
      "bars": 8,
      "chords": "Gm9 | Ebmaj9 | Cm9 | Dm7",
      "play": {
        "drums": { "steps": { "kick": "o...", "closed hat": "x..o" } },
        "keys": [
          "r:.5 D5:.5@92 r:.25 F5:.25@106 r D5:1@70 r:1.25 | r:.5 D5:.5@92 r:.25 F5:.25@106 r D5:.5@70 r:.25 G5:1@112 r:.5",
          {
            "follow": "chords",
            "rhythm": "..x..X.o........ | ..x..X.o..X.....",
            "range": "F3-Bb4",
            "voices": 3,
            "hold": 0.4,
            "velocity": 0.5
          }
        ]
      },
      "moves": { "keys.tone": [0, 0.9] }
    },
    "gone": {
      "like": "door",
      "bars": 4,
      "play": { "drums": "off" },
      "moves": { "keys.tone": 0.1, "keys.release": 2 }
    },
    "floor": {
      "like": "door",
      "play": {
        "drums": [
          {
            "steps": {
              "kick": "X...",
              "clap": "....x...",
              "closed hat": "x..o",
              "open hat": "..x."
            }
          },
          "r:31.25 D4:.25@60 D4@80 D4@110"
        ],
        "high": "r:.5 D6:.5@92 r:.25 F6:.25@106 r D6:1@70 r:1.25 | r:.5 D6:.5@92 r:.25 F6:.25@106 r D6:.5@70 r:.25 G6:1@112 r:.5",
        "bass": "G1:.75@110 r:1.75 G1:.25@92 G2@80 r:.5 D2:.25@72 r | Eb2:1.5@110 r:1.75 D2:.25@72 C2@84 r | C2:.75@110 r:1.75 C2:.25@92 C3@80 r:.5 Eb2:.25@72 r | D2:1.5@110 r:1.75 A1:.25@72 F1@84 r"
      },
      "moves": { "keys.tone": 0.9 }
    },
    "end": {
      "like": "gone",
      "chords": "Gm9 | Ebmaj9 | Cm9 | Gm9",
      "play": { "bass": "r:14.5 G1:1.5" },
      "pedal": { "keys": [14.5] },
      "moves": { "bass.release": 3 }
    }
  },
  "form": "door gone floor end",
  "mix": { "loudness": -24 }
}
```

`floor` is 4 dB louder than `door`, 3 on a phone. Where the person has a recorded electric piano, it goes in for `keys`, and the rows stay.

Write a figure once: a short row and a `rhythm` come again by themselves, and `like` takes them along.

A kick has a tone, and beside a bass in another key it rubs on every beat. That of `club-kit` is a G. `tune` moves the kit by half steps: 2 makes it an A, -5 a D.

## Locked

Each place of the figure has its own lateness, 0 to 15 ms, and its own strength, and has both again each time round. Here `late` lays the keys 4 ms behind the drums, `swing` holds back every second sixteenth of all by 10, and the rows say how hard each stroke is.

- `loose`, `touch` and `shape` are 0. As they come they moved one stroke by up to 10 ms and 3 dB from one time to the next.
- `performing` is not there. It rolled each chord over more than 30 ms, and slowed the last bar down. If the piece needs it, `{"bend": 0, "close": 0}`.
- `pedal` is not there either: with `"chords"` the holes lay 5 to 11 dB under these strokes, without it 45 and more.

## What changes

Never the rhythm of the figure. Every eight bars one of these:

- **What is open**: one filter over 8 or 16 bars, here the `tone` of the keys ([movement](movement.md)).
- **Who doubles it**: an octave above, as `high` does, or a felt piano under it.
- **Who fills it**: strings, a shaker, an answer, a line ([layers](layers.md)).
- **What is gone**: the kick for eight bars, or all strokes for one beat, in the hole of the figure, as before `floor`.
- **A hook** of two bars at most, said twice before it changes.
- **A turn-round** in the last bar of 8 or 16: here three strokes of the snare.

In the break the figure goes on, darker and alone, and a longer `release` lets it ring into its hole. The end is a stroke of it that rings out: `pedal` catches it.

## Count it

With `"check": true` the report counts it before anything is made. In the last column of the parts the keys have `24, 5 different, 2-bar figure`: five kinds of bars, one rhythm. The bass has `2-bar figure 4 of 5`, for its last note stands alone. `no_figure`, by taste, says that the drums go round and the chords never settle on a rhythm.
