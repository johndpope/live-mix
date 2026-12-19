# Grooves

Over a drum machine chords and bass keep one rhythm each from the first bar to the last, and other things change.

That is for people who dance or nod. Under a story chords and bass are players: [variation](variation.md).

## The figure

- **Two bars**, five to nine strokes on the sixteenths, three or more off the beat, and the first on beat 1, with the kick and no softer than the next, or the foot guesses where a bar begins. In a hole of half a bar somebody answers, in every round.
- **One stroke is long** and 5 dB louder than the rest.
- **On top it has a face**: the same tones at the same strokes each round, moving at one place, here D to F. The tune one hums is another voice in the holes, some 2 dB over the keys in the report's last table, there within 15 s.
- **Two or four chords** with thirds go round, and any may begin. Their lowest tone comes from the bass.
- **The bass is a second figure**, as long, in the holes of the first: held notes, never away for two beats, the last one leading to the next chord. Two-step has another: [styles](styles.md).

Write three for the keys, lay each beside the others, keep the one with room:

- `k...c...k...c...|k...c...k...c...` kick, with the clap at c
- `x.....x..x....x.|x........x...xx.` bass
- `x..x......X.....|x..x..x...X.....` keys
- `......xxx.......|............x...` lead

None of the keys lies on the sixteenth behind a clap: there one was 5 dB under its tail.

```json piece
{
  "title": "Two bars round",
  "tempo": 116,
  "key": "G minor",
  "feel": { "swing": 0.54, "grid": 0.25, "loose": 0, "touch": 0, "shape": 0 },
  "parts": {
    "drums": { "sound": "club-kit" },
    "hats": { "sound": "club-kit" },
    "keys": {
      "sound": "tine-piano",
      "params": { "tone": 0.9 },
      "feel": { "late": 4, "roll": 14 },
      "send": { "room": -8 },
      "level": 2
    },
    "lead": { "sound": "organ", "send": "room", "pan": 0.3 },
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
        "drums": { "steps": { "kick": "o..." } },
        "hats": "(F4:.75@112 F4:.25@30 F4:.5@100 F4@24)*2",
        "keys": [
          "D5:.5@68 r:.25 D5:.5@74 r:1.25 D5:1.5@112 | D5:.5@68 r:.25 D5:.5@74 r:.25 D5:.5@66 r:.5 F5:1.5@112",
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
      "play": { "drums": "C4:1 r:15", "hats": "off", "bass": "Eb2:4@70 | D2 | C2 | G1" },
      "moves": { "keys.tone": 0.1, "keys.release": 2 }
    },
    "floor": {
      "like": "door",
      "play": {
        "drums": { "steps": { "kick": "X...", "clap": "....X.......x...", "open hat": "..o." } },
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

Chords, sounds and form are one choice of many: a guitar, a stab or the bass carries a figure too. A bass that does strikes beat 1 in every second bar, and a hand still strikes two or three short chords in its holes: a held pad is no hand. From `@84` to `@116` `string-bass` gets 4 dB louder, `ladder-bass` not at all.

## The drums

- **The kick** strikes beat 1 of every bar, in a break only the first. That of `club-kit` is a G: for a bass in another key `tune` moves it by half steps, 2 to an A, -5 to a D.
- **Hats have two strengths**, 8 to 12 dB apart, the loud ones on the beat or the half beat. In `steps` an `o` lies only 7 under an `X`, so notes here: `@30` is 9 dB under `@112`, but `@66` only 3 under `@92`. A roll or a build keeps both, and the swing. The closed one is 20 dB down after 16 ms, a tick: `"length": 3` makes that 49.
- **The clap** on four is 3 dB softer than on two. As notes (`G#4:1@106`) bars differ too, by 1 dB.
- **A ride** is a part of its own, `ride-cymbal`: that of `club-kit` rings at D7, A7, E8 and G8 in every key.
- **An arrival** takes `crash-cymbal`, `cymbal-swell` 3 s before.

## Locked

Each stroke of the figure has its own lateness, 0 to 15 ms, and strength, the same each round: in the last column of `"check": true` the keys have `20, 4 different, 2-bar figure`. Here `late` lays the keys 4 ms behind the drums, `swing` holds back every second sixteenth by 10, at 0.58 by 20: a choice. For a crooked one each part leans by its own `swing`, `grid` and `late`, in its `feel`.

- `loose`, `touch` and `shape` are 0. As they come a stroke moved by up to 10 ms and 3 dB.
- `performing` is not there: it rolled each chord over more than 30 ms. Nor is `pedal`: with `"chords"` a short stroke rings on like the long one.
- A `phaser` turns once in two bars: `rate` tempo / 480.

## What changes

Every four or eight bars one of these, in the order of [arranging](arranging.md):

- **What is open**: one filter over 8 or 16 bars ([movement](movement.md)).
- **The ground**: the same strokes over another bass.
- **Who fills it**, who is gone: [layers](layers.md).
- **The end of a section**: three strokes of the snare, or one tone of the last chord turned.
