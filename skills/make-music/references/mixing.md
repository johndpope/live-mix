# Mixing

Who leads, one low end, one room, and how dirty is dirty.

## A plain version and a mixed one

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
      "send": { "room": -8 }
    },
    "kick": { "feel": { "loose": 0, "touch": 0, "shape": 0 } },
    "bass": { "params": { "release": 0.05 }, "feel": { "loose": 0, "touch": 0, "shape": 0 } },
    "keys": { "level": -3, "pan": -0.6, "send": { "room": -8 } },
    "tune": { "send": { "room": -8 } }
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

The last table of the report, "each part in each section", is your mix. In 75 sections of finished pieces the loudest part lay 1 dB under the whole, the second 6, the third 8, all others 10 and deeper. Where the first three lie within 2 dB, nobody leads: turn two of them down. What lies under 20 goes out until there is room for it.

Rain, vinyl, breath or a room under everything is heard as noise once the mix is loud. It opens a scene and goes, or it lies 30 dB under, as a `texture` at `level` -12 does here. A knock is over in 3 ms, and no LUFS shows it: one second around it peaks at -12 dB or lower.

Can the tune be hummed? Make a version without it (`"tune": null` in `play`). The mids of the balance have to fall by 3 dB or more, or the low mids for a tune under 500 Hz. If they hardly move, it was covered. A recording can play one note 10 dB louder than the next: points in `tune.level` even it out.

## One low end

Under 120 Hz one thing sounds at a time, in the middle. In the plain version the strokes of kick and bass come out up to 4.2 dB apart and rise by 11 dB. In the mixed one it is 1.8 and 20:

- A rest of a quarter beat before each kick lets it rise. With `release` at 0.05 the bass is gone by then.
- `feel` at 0 makes the strokes alike. The usual hand moves both by some milliseconds, so they add up in one bar and cancel in the next.
- The break gives up all under 90 Hz to the kick.

A `duck` in place of the rests changed neither number: it is for what is held, a pad, a loop, a room.

Of a kick against a bass the report says nothing. Make a copy at `"loudness": -30` with a `filter` on the `mix`, `"type": "Low pass", "frequency": 150`, and let `measure_audio` give the `peak` of 0.2 s of a stroke and of the bass behind it. Here the stroke lies 4 to 10 dB over. Under 4 the drums are polite: turn up the kick.

## One room

Everything stands in one short room: 0.4 to 1 second in a dense piece, up to 1.6 in a quiet one and 2.2 for an orchestra, cut under 200 to 280 Hz. `expanse` has its `decay` in seconds, `plate-reverb` from 0 to 1: 0.3 rings for 1.2 s, the usual 0.7 for 3.8. Between two chords the room has to fall by 20 dB, or the old chord sounds in the new one. A long tail is an event, with a space of its own: `"moves": {"level": -60}` on that space keeps it shut, and `"hall.level": 0` opens it in the one section that has it. Under one piano alone it can lie all through, far down: [story-for-piano](../../make-music-from-a-story/references/story-for-piano.md).

## Dirt

It belongs on drums, a bass, a voice, the whole mix. It wakes no soft keyboard, recorded or not: `analog-drive` as a "Triode" at 0.6 took 4 of its 12 dB from soft to hard ([notation](notation.md)). Measured on one mix, the dirt lies so many dB under the sound:

- `tape`: "Mastering deck" 23, "Cassette four-track" 22 (air 21 dB down)
- `saturator`: "Drum bus crunch" 23 and "Tube preamp" 18 (highs up by 3 dB)
- `analog-drive`: "Console" 15 (highs up by 2), "Worn tape" 10 (highs 12 dB down, air 43)

At 40 it is not there, at 20 it is worn, at 15 dirty. What takes the top away goes on one part, or in with `"mix": 0.4`, where even "Worn tape" takes only 4 dB of the air. Leave the `mix` of `tape` at 1: its two copies drift against each other.

The compressor on the drums lets the stroke through for 25 ms and lifts by 2 dB what rings between. Write its `knee`: as it comes it is 30 dB wide and would take nothing here. It evens out the scenes too: a move of the group's `level` gives them back.

## Room for the tune

Turn up last. First the other part rests while the tune plays, or moves an octave, or loses 3 dB where the tune lies (`parametric-eq`).

## Width

Kick and bass stand in the middle, the tune at most 0.4 beside it, the sides of the whole 10 to 15 dB under it. Two parts that answer each other stand at `"pan": -0.5` and 0.5, and none is made wide by a delay. A piano whose sides lie within 3 dB of its middle loses 2 dB on a phone. A take that is wide by itself, a bass too, is a record of its own over drums in one channel: [glue](glue.md).
