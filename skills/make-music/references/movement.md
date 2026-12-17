# What moves

Filters that open, wobbles and swells, and what stops when they arrive.

What the notes leave still, the sound moves: a held chord, a row that comes again. For each section write one line: what moves, from where to where, and what stops when it is there. One thing leads and two at most go with it.

Write a part as it stands once it is open. Then only the section that waits moves it.

## A synth that opens, and arrives

```json piece
{
  "title": "Sixteen bars",
  "tempo": 124,
  "parts": {
    "synth": {
      "sound": "ember",
      "role": "lead",
      "params": { "unisonVoices": 3, "unisonSpread": 0.8, "cutoff": 8000, "resonance": 0.4 },
      "feel": { "shape": 0 }
    },
    "drums": { "sound": "club-kit" },
    "bass": { "sound": "sub-bass" }
  },
  "sections": {
    "wait": {
      "bars": 16,
      "chords": "Am | % | F | % | C | % | E | % | Am | % | F | % | C | % | E | E:2 r:2",
      "play": { "synth": { "follow": "chords", "every": 0.75, "range": "G3-F4", "hold": 0.6 } },
      "moves": {
        "synth.cutoff": [700, 8000],
        "synth.ampRelease": [0.05, 0.6],
        "synth.unisonSpread": 0,
        "synth.level": -2
      }
    },
    "open": {
      "bars": 8,
      "chords": "Am | F | C | G",
      "play": {
        "synth": { "follow": "chords", "every": 0.75, "range": "G3-F5", "voices": 6, "hold": 0.6 },
        "drums": { "steps": { "kick": "X...X...X...X...", "open hat": "..x...x...x...x." } },
        "bass": { "follow": "bass", "rhythm": "..x...x...x...x." }
      }
    }
  },
  "form": "wait open",
  "mix": { "loudness": -24 }
}
```

It gets brighter in every bar. Then it is wide and 9 LU louder, 7 in the copy for a phone ([checking](checking.md)).

- **Begin** an octave over the highest note, here F4, and never under 500 Hz. Lower down the filter is only a fader: from 200 Hz bar 1 came 18 dB softer on a phone.
- **No `curve`.** A frequency moves in octaves. With ease-in the first four bars stood still, with ease-out the last four.
- **`"shape": 0`.** Else every four bars swell and fall by 5 dB, and the bar before the arrival is the softest.
- **The notes move too.** The release lets them grow together. The chords change every second bar, after the arrival in each. The last one wants to go home, and half a bar stays empty: a room that grows along rang 11 dB louder in it.
- **What is bright or wide waits**, for the last step is the arrival's. With an open hat bar 1 was as bright as bar 16. A kick all through halved the step. Without its low end it did not: a `filter` with `"type": "High pass"`, and `"drums.filter.frequency": [20, 500]`.

A loop, or a sound with no `cutoff`, gets an `auto-filter`. It opens only what is there: a loop with nothing over 2 kHz in its `spectrum` stays dark.

## A band behind a door

```json change
{
  "parts": {
    "synth": { "group": "band" },
    "drums": { "group": "band" },
    "bass": { "group": "band" }
  },
  "groups": {
    "band": { "effects": [{ "device": "auto-filter", "params": { "cutoffHz": 18000 } }] }
  },
  "sections": {
    "shut": { "like": "open", "moves": { "band.auto-filter.cutoffHz": 500, "band.level": -5 } }
  },
  "form": "wait open shut open"
}
```

Open is 5 LU louder than shut, on a phone 8. Without the level it was none: what the effects of a group take comes back, up to 6 dB.

- **Over a minute**, 32 bars here, it is one long move on the group, `"moves": {"auto-filter.cutoffHz": [[0, 500], [128, 18000]]}`, with the beat behind it too: beside the door its click is as bright in bar 1 as in the last.
- What goes to a room goes past the door: move `room.level` too. The report's table of parts hears them before the door.

## A chord that lives

```json piece
{
  "title": "One chord",
  "tempo": 60,
  "parts": {
    "pad": {
      "sound": "string-machine",
      "feel": { "shape": 0 },
      "moves": {
        "tone": { "lfo": "sine", "every": 28, "from": [300, 1200], "to": [1200, 6000] },
        "pan": { "lfo": "sine", "every": 12, "from": -0.4, "to": 0.4 }
      }
    }
  },
  "sections": {
    "A": { "bars": 15, "play": { "pad": ["[A2 E3 C4]:60", "G4:20 | F#4:16 | G4:12 | B4"] } }
  },
  "form": "A"
}
```

It gets twice as bright, and dark again. On a part a wave runs on through all sections, in a section it begins anew.

## A bass that wobbles

```json piece
{
  "title": "Wobble",
  "tempo": 140,
  "parts": {
    "wobble": { "sound": "ember", "role": "bass", "params": { "resonance": 0.4 } },
    "sub": { "sound": "sub-bass" }
  },
  "sections": {
    "slow": {
      "bars": 4,
      "play": { "wobble": "E2:8 | G2:4 | D2", "sub": "E1:8 | G1:4 | D1" },
      "moves": { "wobble.cutoff": { "lfo": "sine", "every": 1, "from": 120, "to": [600, 1500] } }
    },
    "fast": {
      "like": "slow",
      "moves": { "wobble.cutoff": { "lfo": "sine", "every": 0.5, "from": 120, "to": [1500, 6000] } }
    }
  },
  "form": "slow fast"
}
```

The low end moves by 2 dB: the sub stands still. A wave has one speed in a section.

## Smaller moves

- **A late vibrato**: the effect `late-vibrato`, on a recording too. Each long note begins straight and sways by 22 cents after a second. The `vibrato` of `clarinet`, `flute` and `choir` comes late by itself.
- **Nearer**: the effect `distance`, `level` at 0, with `"lead.distance.distance": [0.9, 0]`: a piano came 12 dB louder, and brighter.
- **It stands still**: `expanse` holds what rings to the end of the section: `"pad.expanse.freeze": [[2, "Off"], [2, "On"]]`.
- **A mouth**: the `vowel` of `choir`, from Ah at 0 to Oo at 1.
- **A swell**: `"lead.dynamics": ["p", "f", "p"]` is 8 dB on a synth, and no brighter. Open a filter with it.
- **A chop**: `{"lfo": "square", "every": 0.5, "from": [0, -40], "to": 0, "phase": 0.5}` on a `level` cuts deeper in each bar.

## Then compare

`measure_audio` with `from` and `to` in seconds, four bars at a time. Here `highs` went -55, -34, -15, -6 at nearly one loudness, then -3 with the arrival. Where a step is missing, nothing opens.
