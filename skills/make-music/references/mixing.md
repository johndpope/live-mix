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
        "tune": "A4:.5 A4 r A4 F4:2 | r:1 D5:1.5 C5:.5 A4:1 | G4:.5 G4 r G4 A4:2 | E4:1.5 D4:.5 C4:2"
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
    "tune": { "pan": 0.4, "send": { "room": -8 } }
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
  },
  "mix": { "preset": "Breaks with strings" }
}
```

Last comes a ready chain on the whole ([mastering](mastering.md)): without it the limiter held 3.5 dB of this, with it nothing.

## Who leads

The last table of the report, "each part in each section", is your mix. In 75 sections of finished pieces the loudest part lay 1 dB under the whole, the second 6, the third 8, all others 10 and deeper. Where the first three lie within 2 dB, nobody leads: turn two of them down. What lies under 20 goes out until there is room for it.

Rain, vinyl, breath or a room under all is heard as noise once the mix is loud. It opens a scene and goes, or it lies 30 dB under, a `texture` at `level` -12. A knock is over in 3 ms, and no LUFS shows it: one second around it peaks at -12 dB or lower.

Can the tune be hummed? In a version without it (`"tune": null` in `play`) the mids of the balance have to fall by 3 dB or more, or the low mids for a tune under 500 Hz. A recording can play one note 10 dB louder than the next: points in `tune.level` even it out.

## One low end

Under 120 Hz one thing sounds at a time, in the middle. Under 150 Hz the strokes of kick and bass came out up to 3.9 dB apart in the plain version, 12 dB over what was just before. In the mixed one it is 1.3 and 35:

- A rest of a quarter beat before each kick lets it rise. With `release` at 0.05 the bass is gone by then.
- `feel` at 0 makes the strokes alike. The usual hand moves both by some ms, so they add up in one bar and cancel in the next.
- The break gives up all under 90 Hz to the kick.

A `duck` in their place changed neither number: it is for what is held, a pad, a loop.

The report has the kick against the bass in one line, where the kick strikes over eight times: `kick over what plays between its strokes`. It is taken before the ready chain, which presses both together: "House and garage" made 4 dB of 9. Twice through, with `"form": "A A"`, this piece has 5.2 dB there, and 9.2 with the kick 4 dB up. Under 4, turn up the kick. `close` names a beat of both that differs by over 4 dB.

## One room

All stands in one short room: 0.4 to 1 second in a dense piece, up to 1.6 in a quiet one and 2.2 for an orchestra, cut under 200 to 280 Hz. `expanse` has its `decay` in seconds, `plate-reverb` from 0 to 1: 0.3 rings for 1.2 s, the usual 0.7 for 3.8. Between two chords it has to fall by 20 dB, or the old one sounds in the new. A long tail has a space of its own: `"moves": {"level": -60}` on that space keeps it shut, and `"hall.level": 0` opens it in the one section that has it.

## Dirt

It belongs on drums, a bass, one voice, the whole mix. A driven chord gets tones that are not in it: a "Pentode" at 0.6 laid them 11 dB under four tones of `tine-piano`, 20 at `"mix": 0.3`, 47 under one tone. It wakes no soft keyboard ([notation](notation.md)). On one mix the dirt lay so many dB under the sound:

- `tape`: "Mastering deck" 23, "Cassette four-track" 22 (air 21 dB down)
- `saturator`: "Drum bus crunch" 23, "Tube preamp" 18 (highs up by 3 dB)
- `analog-drive`: "Console" 15 (highs up by 2), "Worn tape" 10 (highs 12 dB down, air 43)

At 40 it is not there, at 20 it is worn, at 15 dirty. What takes the top away goes on one part, or in with `"mix": 0.4`, where even "Worn tape" takes only 4 dB of the air. Leave the `mix` of `tape` at 1: its two copies drift against each other.

The compressor on the drums lets the stroke through for 25 ms and lifts by 2 dB what rings between. Write its `knee`: as it comes, 30 dB wide, it would take nothing here. It evens out the scenes too: a move of the group's `level` gives them back.

## Room for the tune

Turn up last. First the other part rests while the tune plays, moves an octave, or loses 3 dB where the tune lies (`parametric-eq`).

## Width

Kick and bass stand in the middle, the tune at most 0.4 beside it, the sides of the whole 10 to 16 dB under it. Two parts that answer each other stand at `"pan": -0.5` and 0.5, and none is made wide by a delay. A piano whose sides lie within 3 dB of its middle loses 2 dB on a phone.
