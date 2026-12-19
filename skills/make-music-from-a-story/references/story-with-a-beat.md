# A story with a beat

A phrase that somebody played, and the machine it lives beside.

A man tries running shoes on the belt in the shop. Its seam knocks once a round. Notch by notch it comes round faster, and he stays where he is. He trips, he runs, he steps off, and it goes on with nobody on it until somebody turns it down. So his phrase stays, and the ground under it sinks a third each time.

```json piece
{
  "title": "On the belt",
  "tempo": 104,
  "key": "D minor",
  "feel": { "loose": 0, "touch": 0, "shape": 0 },
  "parts": {
    "bow": {
      "sound": "Porch cello 84bpm Dm",
      "role": "lead",
      "effects": [
        { "device": "ambient-eq", "params": { "lowCut": 110, "body": -4, "air": 3 } },
        { "device": "tape", "preset": "Mastering deck", "params": { "drive": 0.2, "hiss": 0 } }
      ],
      "send": { "room": -8 }
    },
    "kick": { "sound": "Kick", "group": "belt" },
    "snare": { "sound": "Snare 1", "group": "belt", "send": { "room": -8 } },
    "hand": {
      "sound": "Dusty break 84bpm",
      "group": "belt",
      "level": -4,
      "pan": 0.6,
      "effects": [{ "device": "auto-filter", "params": { "type": "Highpass", "cutoffHz": 400 } }],
      "send": { "room": -6 }
    },
    "bass": {
      "sound": "sub-bass",
      "performing": true,
      "effects": [{ "device": "analog-drive", "preset": "Iron lows", "params": { "mix": 0.5 } }]
    }
  },
  "groups": {
    "belt": {
      "effects": [
        { "device": "tape", "preset": "Mastering deck", "params": { "drive": 0.2, "hiss": 0 } },
        { "device": "saturator", "params": { "curve": "Hard", "driveDb": 9.7, "outputDb": -9.7 } }
      ]
    }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "notches": {
      "bars": 4,
      "play": {
        "bow": { "cut": "0-16" },
        "kick": { "steps": "X............... X.......X....... X...X...X...X... X...X...X...X..." },
        "snare": { "steps": "X............... X.......X....... ....X.......X... ....X.......X..." },
        "bass": "r:4 | r:4 | D2:2.75 r:.25 D2:.75 r:.25 | D2:2.75 r:.25 C2:1"
      }
    },
    "walk": {
      "bars": 4,
      "play": {
        "bow": { "cut": "0-16" },
        "kick": { "steps": "X...X...X...X..." },
        "snare": { "steps": "....X.......X..." },
        "hand": { "hold": true },
        "bass": "Bb1:2.75 r:.25 Bb1:.75 r:.25 | Bb1:2.75 r:.25 F2:1 | Bb1:2.75 r:.25 D2:.75 r:.25 | Bb1:2 C2:1 A1:1"
      }
    },
    "trip": {
      "like": "walk",
      "bars": 1,
      "play": { "bow": { "cut": "2.5-3.5 2.5-3.5 2.5-3 2.5-3 4-3" }, "bass": "Bb1:4" }
    },
    "run": { "bars": 2, "play": { "bow": { "cut": "0-8", "speed": 2 }, "bass": "G1:4 | A1:4" } },
    "alone": {
      "bars": 2,
      "play": {
        "kick": { "steps": "X...X...X...X... X.......X......." },
        "snare": { "steps": "....X.......X... X.......X......." }
      }
    }
  },
  "form": "notches walk trip run alone"
}
```

## The phrase is the tune

- **Whole**, from just before its first stroke to before the next breath ([recordings](../../make-music/references/recordings.md)). A player in small pieces is one more machine. Read its notes before a bass goes under it ([lining-up](../../make-music/references/lining-up.md)).
- **On the beat, most of the way.** A slow line may float once its first stroke lies on a bar. A take with strokes is laid on the beat first, with few cuts, or it stumbles ([glue](../../make-music/references/glue.md)).
- **Few, and again.** Two or three phrases carry three minutes. Each comes where something else starts or stops, and with something new: the ground, who is silent, only half of it. After one that is not the tune its head comes back: a third other one in a row was heard as a hand that looks for something.
- **Whole before 0:50**, and there for half of the time, not much more. A silence is shorter too, under 2 s.
- **Treated and in company.** Take the thick band out of a loop, give it the tape and the room of the others, and a real hand beside it. A keyboard stays plain and is played by a hand: `"performing": true` on its part, not on the piece ([performing](../../make-music/references/performing.md)). Dirt is for drums, bass, recordings and the mix.

## The machine and the players

The machine is exact, beside a loop of a real hand. **Bass and keys are players and no part of it**: under each return they do something new. For people who dance they go round: [grooves](../../make-music/references/grooves.md). Single notes get no time of their own from `performing`: `"feel": { "late": 8 }` lays this bass 8 ms behind the kick. A kick or a bass goes on under four fifths of the piece, in one tempo and meter, or nobody knows what a free phrase is late against.

What goes tells as much as what comes. How much softer the `walk` gets, on speakers and on a phone:

- the machine, and the phrase goes on over its bass: 2 and 1 dB, and all that is bright
- the player with his bass: 5 and 5
- kick and bass: 2 and nothing

## What an effect tells

A control moves because something happens, and ten are plenty. Four ways nearer, and how much softer the first bar of the machine alone is than its `walk`, on both:

- **one by one**: 7 and 8 dB as above, 7 and 4 with the played loop first
- **behind a door**, a low-pass on the group that opens a step a bar ([movement](../../make-music/references/movement.md)): nothing and 6 from 500 Hz, 5 and 11 with `belt.level` from -5 beside it
- **far away**, `belt.level` from -14, `room.level` from 8, a high-pass from 250 Hz: 9 and 6
- **a small speaker**, a high-pass at 600 Hz, a low-pass at 2500, then all at once: 4 and 1

Take one or none.

**A glitch** has a reason too: he trips, the power fails. Where it stands and how it is made: [variation](../../make-music/references/variation.md). A stutter on a bow is cut where the tune moves: on a held note nothing changes.

## One mix

The machine is one group, with one small room and one width: [mixing](../../make-music/references/mixing.md). If it is harsh, look for one sharp stroke a bar: [glue](../../make-music/references/glue.md). Air for a dark phrase goes on it, never on the mix.

Last comes `{"mix": {"preset": "Breaks with strings"}}`: [mastering](../../make-music/references/mastering.md).
