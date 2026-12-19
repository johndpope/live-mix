# Families of sound effects

Steps, weather, machines, magic, risers and buttons, with a recipe for each.

How a door is made is in [make-sound-effects](../SKILL.md), and what worked for animals, wings and locks in [sound-craft](sound-craft.md).

## Steps

A layer that is `walking` draws every step anew. For a game make one step many times over:

```json make_sound
{
  "from": "footstep-gravel",
  "change": { "title": "Steps on gravel", "variations": 12, "vary": 0.6 }
}
```

For a film make the walk, with its `seconds` and a `pace`: 70 steps a minute for somebody careful, 96 to 110 for a walk, 180 to 220 for a run, in which the foot lands flatter.

```json make_sound
{
  "from": "footstep-gravel",
  "change": {
    "title": "Walk on gravel",
    "layers": { "step": { "seconds": 12, "pace": 96 } },
    "variations": 1
  }
}
```

Each ground has its own, such as `footstep-snow`. `shoe` and `weight` say who walks.

## Rain, wind and other beds

A bed goes round: `"loop": true` and the `seconds` of one round. The seam is closed for you. What gives it away is one thing that stands out and comes back, so make it 20 seconds or longer, and the thunder a sound of its own. Others to begin from are `wind-howling`, `sea-calm`, `fire-crackle` and `room-tone`.

Rain is two or three layers: what falls far away, dull and even, the drops on what is near, and now and then something else. Two numbers in `every` are the shortest and the longest wait:

```json make_sound
{
  "from": "rain-on-roof",
  "change": {
    "title": "Rain on a tin roof",
    "seconds": 20,
    "layers": {
      "tin": {
        "kind": "scattered",
        "material": "water",
        "size": 0.25,
        "density": 0.8,
        "on": "metal",
        "ring": 0.3,
        "level": -10
      },
      "gutter": {
        "kind": "poured",
        "amount": 0.15,
        "size": 0.5,
        "seconds": 0.3,
        "repeat": { "every": [0.6, 2.2] },
        "level": -10,
        "pan": 0.6
      }
    }
  }
}
```

## Machines

What turns is `humming`, and its `pitch` is how fast it turns. A list of eight or ten values tells the story: it starts, stalls, catches and settles. Give it two or three such layers that move alike, the second an octave higher, and teeth that are only bright.

```json make_sound
{
  "from": "engine-start",
  "change": {
    "title": "Old pump starts",
    "seconds": 8,
    "layers": {
      "starter": { "repeat": { "times": 5, "every": 0.24, "vary": 0.4 } },
      "gears": { "repeat": { "times": 5, "every": 0.24, "vary": 0.4 } },
      "exhaust": {
        "at": 1.3,
        "pitch": [14, 40, 18, 12, 34, 44, 30, 24, 22, 22],
        "roughness": 0.7,
        "level": -6
      },
      "block": {
        "at": 1.3,
        "pitch": [28, 80, 36, 24, 68, 88, 60, 48, 44, 44],
        "roughness": 0.5
      },
      "teeth": {
        "kind": "humming",
        "pitch": [12, 23, 14, 23, 34, 30, 28],
        "strokes": 1,
        "brightness": 0.7,
        "body": 0.85,
        "lowCut": 2100,
        "at": 1.3,
        "level": -6
      }
    },
    "space": "workshop"
  }
}
```

What runs on and on begins from `motor-small`, `fan` or `engine-idle`.

## Magic, and what nobody has ever heard

Make it of things that everybody knows, in an order that they never have: air is drawn in, stone moves, something large lands, and small bells fall after it. One layer is low, one is high, and the middle belongs to a voice. Smaller ones are `magic-cast`, `portal-open` and `curse`.

```json sound
{
  "title": "The old gate wakes",
  "layers": {
    "breath": { "kind": "blown", "speed": [0.1, 0.4, 0.9], "seconds": 1.6, "level": [-30, -6] },
    "stone": { "kind": "rubbed", "material": "stone", "size": 0.9, "seconds": 1.8, "level": -6 },
    "boom": { "kind": "burst", "size": 0.9, "hardness": 0.2, "rumble": 0.8, "at": 1.6 },
    "choir": {
      "kind": "voiced",
      "many": 0.8,
      "pitch": ["D3", "A3"],
      "vowel": ["m", "o", "a"],
      "seconds": 3.5,
      "at": 1.4,
      "level": -10,
      "fade": [0.8, 1.5]
    },
    "bells": {
      "kind": "struck",
      "material": "metal",
      "pitch": "D6",
      "at": 1.7,
      "level": -18,
      "repeat": { "times": 9, "every": [0.1, 0.5], "fall": 1.5, "spread": 1 }
    }
  },
  "space": { "name": "cathedral", "wet": 0.3 }
}
```

## Risers and hits

A riser ends where the next section begins, so it lasts as long as the bars before that: two bars at 96 BPM are 5 seconds.

```json make_sound
{
  "from": "riser",
  "change": {
    "title": "Two bars up",
    "layers": { "tone": { "seconds": 5 }, "noise": { "seconds": 5 }, "beat": { "seconds": 5 } }
  }
}
```

```json piece
{
  "title": "Into the drop",
  "tempo": 96,
  "parts": {
    "rise": { "sound": "two-bars-up@1" },
    "hit": { "sound": "impact-heavy" },
    "bass": { "sound": "sub-bass" }
  },
  "sections": {
    "up": { "bars": 2, "play": { "rise": { "steps": "x.", "step": 4 } } },
    "drop": { "bars": 1, "play": { "hit": { "steps": "x", "step": 4 }, "bass": "D2:4" } }
  },
  "form": "up drop"
}
```

`reverse-swell` rises in 1.6 seconds, `cymbal-swell` in 3, and `whoosh` passes by in 1.35. `swell` is a chord, A major: give its layers the notes of your key.

## Buttons

Make a set, never one: the same material, the same touch and the same loudness for all, under 0.3 seconds. Up means yes, and down means no. Begin from `ui-click`, `ui-confirm` and `ui-error`.

```json sound
{
  "title": "Tap",
  "layers": {
    "touch": { "kind": "struck", "material": "wood", "pitch": "A5", "hardness": 0.5 },
    "click": { "kind": "struck", "material": "plastic", "size": 0.12, "ring": 0, "level": -8 }
  },
  "level": -8,
  "variations": 3
}
```

```json change
{
  "title": "Done",
  "layers": { "touch": { "repeat": { "times": 2, "every": 0.09, "climb": 7, "vary": 0 } } }
}
```

```json change
{
  "title": "Not possible",
  "level": -6,
  "layers": { "touch": { "pitch": "E5", "repeat": { "every": 0.12, "climb": -1 } } }
}
```
