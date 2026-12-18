# Grooves

Over a drum machine chords and bass keep one rhythm each from the first bar to the last, and other things change.

That is for people who dance or nod. Under a story, or under somebody who plays, chords and bass are players too: there [variation](variation.md) holds.

## The figure

- **Two bars**, five to nine strokes on the sixteenths, at least three of them off the beat, and one on beat 1, with the kick, or the foot guesses where the bar begins.
- **One stroke is long** and 5 dB louder than the rest. Short and alike they only tap.
- **On top** three or four tones stay nearly the same while the chords move. The tune one hums is another voice, no louder than the figure, in its holes, there from the first bars.
- **Two or four chords** with thirds go round, and any of them may begin. Their lowest tone comes from the bass.
- **The bass is a second figure**, as long, in the holes of the first, never away for two beats.

Write three for the keys, lay each beside the others, and keep the one that leaves them room:

- `k...c...k...c...|k...c...k...c...` kick, with the clap at c
- `x.....x..x....x.|x........x...xx.` bass
- `x..x......X.....|x..x..x...X.....` keys
- `......xxx.......|............x...` lead

Short, short, long, and in the second bar one short stroke more. Only the first falls on the kick, and none on the sixteenth behind a clap: one that did lay 5 dB under its tail.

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
    "lead": { "sound": "organ", "send": "room", "pan": 0.3, "level": -5 },
    "bass": { "sound": "sub-bass", "params": { "harmonics": 0.5, "release": 0.05 } }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "door": {
      "bars": 4,
      "chords": "Ebmaj9 | Dm7 | Cm9 | Gm9",
      "play": {
        "drums": { "steps": { "kick": "o...", "closed hat": "x..ox.o.X..ox.oo" } },
        "keys": [
          "D5:.5@68 r:.25 F5:.5@74 r:1.25 D5:1.5@112 | D5:.5@68 r:.25 F5:.5@74 r:.25 D5:.5@66 r:.5 G5:1.5@112",
          {
            "follow": "chords",
            "rhythm": "x..x............ | x..x..x.........",
            "hold": 0.4,
            "velocity": 0.4
          },
          { "follow": "chords", "rhythm": "..........x.....", "hold": 0.35, "velocity": 0.75 }
        ],
        "lead": "r:1.5 G5:.25@72 A5@84 Bb5@104 r:1.75 | r:3 A5:.75@88 r:.25 | r:1.5 G5:.25@72 A5@84 Bb5@104 r:1.75 | r:3 D6:.75@112 r:.25"
      },
      "moves": { "keys.tone": [0, 0.9] }
    },
    "gone": {
      "like": "door",
      "play": { "drums": "off", "bass": "Eb2:4@70 | D2 | C2 | G1" },
      "moves": { "keys.tone": 0.1, "keys.release": 2 }
    },
    "floor": {
      "like": "door",
      "play": {
        "drums": {
          "steps": {
            "kick": "X...",
            "clap": "....x...",
            "closed hat": "x..ox.o.X..ox.oo",
            "open hat": "..x."
          }
        },
        "bass": "Eb2:1@110 r:.5 Eb2:.5@84 r:.25 Bb2:.25@92 r:1 D2:.5@76 | D2:1.25@110 r:1 A2:.5@92 r:.5 A1:.25@72 C2:.5@80 | C2:1@110 r:.5 C2:.5@84 r:.25 G2:.25@92 r:1 A1:.5@76 | G1:1.25@110 r:1 D2:.5@92 r:.5 F1:.25@72 D2:.5@80"
      },
      "moves": { "keys.tone": 0.9 }
    },
    "end": {
      "like": "gone",
      "play": { "lead": "off", "bass": "r:14.5 G1:1.5" },
      "pedal": { "keys": [14.5], "bass": [14.5] },
      "moves": { "bass.release": 3 }
    }
  },
  "form": "door gone floor floor end",
  "mix": { "loudness": -24 }
}
```

Chords, sounds and form are one choice of many: an electric piano that the person has, a guitar, an organ or a stab carries a figure too.

A kick has a tone, and beside a bass in another key it rubs on every beat. That of `club-kit` is a G. `tune` moves the kit by half steps: 2 makes it an A, -5 a D. Its `ride` has three, D7, A7 and E8, 30 dB and more out of what lies around them: on every beat, over other chords, a toy bell.

## Locked

Each stroke of the figure has its own lateness, 0 to 15 ms, and its own strength, the same each time round. Here `late` lays the keys 4 ms behind the drums, and `swing` holds back every second sixteenth by 10, at 0.58 by 20: a choice.

- `loose`, `touch` and `shape` are 0. As they come they moved one stroke by up to 10 ms and 3 dB from one time to the next.
- `performing` is not there: it rolled each chord over more than 30 ms, and slowed the last bar down.
- `pedal` is not there either: with `"chords"` a short stroke rings on like the long one.
- A `phaser` turns with the bars, two at a `rate` of tempo / 480. At its own, a stroke's mids moved by up to 7 dB.

## What changes

Never the rhythm of the figure. Every four or eight bars one of these:

- **What is open**: one filter over 8 or 16 bars ([movement](movement.md)). Here the `tone` of the keys gives 14 dB over 900 Hz from 0 to 0.8, and nothing from there to 1.
- **The ground**: the same strokes over another bass.
- **Who doubles or fills it**: an octave above, a hum, a shaker, an answer ([layers](layers.md)).
- **What is gone**: the kick for eight bars, or all strokes for one beat before the return. Where the tune goes, another voice has its hole from the same bar on.
- **A turn-round** in bar 8 or 16: three strokes of the snare.

If it has to be full from bar one, keep two of these back for later.

In the break, eight bars at most, the figure goes on, darker and with a longer `release`, and so do the tune and a soft long bass. The end is the long stroke, and `pedal` holds the bass as long as the chord.

## Count it

With `"check": true` the last column of the parts counts it: the keys have `20, 4 different, 2-bar figure`, four kinds of bars and one rhythm.
