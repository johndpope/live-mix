# Mixing

Who leads, one low end, one room, and how dirty is dirty.

## A plain version and a mixed one

This plays all that it should, and no more:

```json piece
{
  "title": "Night shift",
  "tempo": 84,
  "key": "D minor",
  "parts": {
    "break": { "sound": "Dusty break 84bpm", "group": "drums" },
    "kick": { "sound": "Kick", "group": "drums" },
    "bass": { "sound": "sub-bass" },
    "keys": { "sound": "Felt chords 84bpm Dm" },
    "tune": { "sound": "Upright piano", "role": "lead" }
  },
  "groups": { "drums": {} },
  "sections": {
    "A": {
      "bars": 4,
      "play": {
        "break": { "cut": "0-16" },
        "kick": { "steps": "X.........X....." },
        "bass": "D2:4 | Bb1:4 | F1:4 | C2:4",
        "keys": { "cut": "0-16" },
        "tune": "A4:.5 A4:.5 r:.5 A4:.5 F4:2 | r:1 D5:1.5 C5:.5 A4:1 | G4:.5 G4:.5 r:.5 G4:.5 A4:2 | E4:1.5 D4:.5 C4:2"
      }
    }
  },
  "form": "A"
}
```

```json change
{
  "parts": {
    "break": {
      "effects": [{ "device": "parametric-eq", "params": { "lowCut": 90 } }],
      "send": { "room": -14 }
    },
    "kick": { "feel": { "loose": 0, "touch": 0, "shape": 0 } },
    "bass": { "params": { "release": 0.05 }, "feel": { "loose": 0, "touch": 0, "shape": 0 } },
    "keys": { "level": -3, "send": { "room": -12 } },
    "tune": {
      "effects": [{ "device": "saturator", "preset": "Tube preamp" }],
      "send": { "room": -14 }
    }
  },
  "groups": {
    "drums": {
      "effects": [
        { "device": "saturator", "preset": "Drum bus crunch" },
        {
          "device": "compressor",
          "params": { "threshold": -24, "knee": 6, "ratio": 4, "attack": 0.025, "release": 0.1 }
        }
      ]
    }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "A": {
      "play": {
        "bass": "D2:2.25 r:.25 D2:1.25 r:.25 | Bb1:2.25 r:.25 Bb1:1.25 r:.25 | F1:2.25 r:.25 F1:1.25 r:.25 | C2:2.25 r:.25 C2:1.25 r:.25"
      },
      "moves": { "tune.level": [0, 2, 0, 2, 0] }
    }
  }
}
```

## Who leads

The last table of the report, "each part in each section, in dB beside the whole of it", is your mix. In 75 sections of finished pieces the loudest part lay 1 dB under the whole, the second 6, the third 8, all others 10 and deeper. Where the first three lie within 2 dB, nobody leads: turn two of them down. What lies under 20 goes out until there is room for it.

Rain, vinyl, breath or a room that runs under everything is heard as noise once the mix is loud. It opens a scene and goes, or it lies 30 dB under.

Can the tune be hummed? Make a version without it (`"tune": null` in `play`). The mids of the balance have to fall by 3 dB or more. If they hardly move, it was covered.

## One low end

Under 120 Hz one thing sounds at a time, in the middle. In the plain version the strokes of kick and bass come out up to 4.2 dB apart, though all are written alike, and rise by 11 dB. In the mixed one it is 1.8 and 20:

- A rest of a quarter beat before each kick lets it rise. With `release` at 0.05 the bass is gone by then.
- `feel` at 0 makes the strokes alike. The usual hand moves both by some milliseconds, so they add up in one bar and cancel in the next.
- The break gives up all under 90 Hz to the kick.

A `duck` in place of the rests changed neither number: it is for what is held, a pad, a loop, a room. On `crowded_low_end` send the cut that the report offers. Of a kick against a bass it says nothing.

## One room

Everything stands in one short room: 0.4 to 1 second in a dense piece, up to 1.6 in a quiet one, cut under 280 Hz and over 7 kHz. `expanse` does that: its `decay` is in seconds, and it cuts over 7 kHz by itself. `plate-reverb` as it comes rings for 4 seconds. Between two chords the room has to fall by 20 dB, or the old chord sounds in the new one. A long tail is an event, with a space of its own. A move like `"hall.level": -60` shuts it in every other section.

## Dirt

No report says how dirty a sound is. Measured on one mix, the dirt lies so many dB under the sound:

- `tape`: "Mastering deck" 23, "Cassette four-track" 22 (air 21 dB down, plain `tape` 8)
- `saturator`: "Drum bus crunch" 23 and "Tube preamp" 18 (highs up by 3 dB)
- `analog-drive`: "Console" 15 (highs up by 2), "Worn tape" 10 (highs 12 dB down, air 43)

At 40 it is not there, at 20 it is worn, at 15 dirty. What takes the top away goes on one part, or in with `"mix": 0.4`, where even "Worn tape" takes only 4 dB of the air. Leave the `mix` of `tape` at 1: its two copies drift against each other. On a deep bass a strong one writes a note of its own ([lining-up](lining-up.md)).

The compressor on the drums lets the stroke through for 25 ms and lifts by 2 dB what rings between. Always write its `knee`: as it comes it is 30 dB wide, and this one would take nothing.

## Room for the tune

Turn up last. First let the other part rest while the tune plays, then move it an octave, then cut 3 dB out of it where the tune lies (`parametric-eq`, on its group). That is also the way out when the report says `hidden_part`.

A filter that shuts makes a part duller and not softer: move its `level` as well.

## Width

Kick, bass and tune stand in the middle. A sampled piano can have its keys against each other on left and right: `{ "device": "utility", "preset": "Mono" }` gave one 3.8 dB more on a phone. Two parts that answer each other stand at `"pan": -0.5` and 0.5, and none is made wide by a delay. The big section opens by seats: moves of `pan` to -0.8 and 0.8 cost 0.5 dB in one channel.

## The hand on the fader

A recording can play one note 10 dB louder than the next. Points in `tune.level` even it out and lift the top of a phrase. A knock or a switch in a quiet piece is over in 3 ms, and no LUFS shows it: read its peak with `measure_audio`, `from` and `to`. -12 dB is enough. Then go on with [mastering](mastering.md).
