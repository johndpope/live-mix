# Layers

A groove of one figure, a bass and a machine is bare: who fills it, where each one lies, and how all of them make room.

## Is it bare?

Ask of each eight bars:

- **Who holds** a tone for two beats or longer?
- **Who moves in sixteenths**, beside the hats?
- **Who answers**, in the hole of the figure?
- **Who goes on for four bars or more**, while the others go round?

With two or fewer it is bare, unless one holds and the other moves: `"check": true` counts that and says `bare`. Who holds comes with the bass, the next two within half a minute.

The check counts notes. The report measures the hole `between the strokes of the chords`, in dB: `one 28, two 31`. Filled as below it is 10 and 8. From 10 on, for 16 bars, `bare` or `hollow` says where it lies and what fills it. Where the drums differ from bar to bar nothing is told: look yourself.

## Four who fill

Bare: a figure in the keys ([grooves](grooves.md)), three drums, and a bass that holds its notes and leads with the last, so that 60 to 130 Hz stands over every band above.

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
        "bass": "C2:2.5@110 r:.25 C2:.25@84 r Bb1:.75@76 | Eb2:2@110 r:.25 Eb2:.5@84 r:.25 G1:1@76 | F1:2.5@110 r:.25 F1:.25@84 r G1:.75@76 | Ab1:2@110 r:.25 Ab1:.5@84 r:.25 G1:1@76"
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
    "left": { "sound": "organ", "role": "chords", "duck": "drums.kick", "level": -1 },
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
        "left": { "follow": "chords", "range": "Eb3-C4", "voices": 2 },
        "pluck": "r:4 | r:2.5 D4:.5@74 r:.25 Bb3:.5@60 r:.25 | r:4 | r:2.5 Eb4:.5@74 r:.25 C4:.5@60 r:.25"
      }
    },
    "two": {
      "play": {
        "hands": { "steps": { "shaker": "x.xox.xX.xoxoxXo|x.xox.xXoxoXoxXo" } },
        "line": "r:16 G5:6@70 F5:2@62 Eb5:6@72 C5:2@58"
      }
    },
    "end": { "play": { "pluck": "off" }, "moves": { "left.release": 2 } }
  }
}
```

- **A left hand holds**, here an organ, two low tones of each chord to the next one, 4 dB under the keys in the report's last table, and steps back under the kick. From 130 to 260 Hz no sixteenth is now 10 dB under the loudest: before it 10 of 32 were.
- **A shaker moves**, left, in three strengths: 8 dB under.
- **A plucked string answers**, right, in the longest hole of the figure and in every round of it: 10 dB under.
- **Flutes go on**, in a line that falls over the other four bars: 9 dB under.

Who they are is a choice: take others.

## They make room

The figure stays in front. With the left hand 7 dB louder its strokes rose by 2 to 7 dB over 800 Hz, not by 4 to 12. So:

- **What is held is dark**, or has a dip of 4 dB around 1300 Hz.
- **What lies in the octave of the figure bows to it**, as the line does: `duck` by the keys, or by `["keys", "drums.kick"]`, 5 to 8 dB with a `back` of a beat or two.
- **The sixteenth before a stroke is empty**, in the shaker and in hand drums. Over 800 Hz a shaker on every sixteenth took up to 9 dB.
- **One voice in a hole**, and one over C5. Tune, answer, echo and long line all like that octave: here the answer lies below. A tone held there is alone in every rest of the tune: it rests too, or lies 12 dB under.

## Over them the tune

- **One voice, one sound** to the end: others join or answer. Its octave lies 6 to 10 dB under the note and its twelfth 10 to 16, as in `close-alto-reed`, `ember` or the "Trombone" of `horns`. In "Flugel breath" the octave of A4 is 3 under: a second voice.
- **A hand plays it**, over a machine too: `performing` on this part, and `late-vibrato` with `wait` 250 and `grow` 400. After half a second a held note sways by 25 cents, as it comes by 8 and at one level.
- **Its long note** begins in a gap of the figure. Struck with the chords it is only their top.
- **It rests** for eight bars after 16 at most, no longer, the break counted, and another answers in every second one. While it plays, half a bar in four is the figure's own.

## Not all at once

Every eight bars one of them comes or goes ([arranging](arranging.md)). All four together are for one place late in the piece. In the break the figure, who holds and a low note stay, so that 90 to 250 Hz loses only 2 dB.

Recordings of the person go first ([recordings](recordings.md)), those that hold in tune ([lining-up](lining-up.md)).
