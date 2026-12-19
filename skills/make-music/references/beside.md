# Beside what they like

How a piece is read beside music that the person likes, and what brings it nearer to that.

What they gave for an earlier piece is kept, and `make_profile` with `{}` lists it by name. If one is of the kind of music that they want, send that name as `profile`, as below, and ask for nothing. Otherwise ask for three to ten recordings of that kind. `make_profile` keeps twelve numbers of each, and nothing of its sound:

```json make_profile
{
  "name": "quiet records",
  "of": [
    "~/Sounds/Quiet records/One.wav",
    "~/Sounds/Quiet records/Two.wav",
    "~/Sounds/Quiet records/Three.wav"
  ]
}
```

If its answer says that one lies outside the others, ask whether it belongs to them.

Send that name with a piece once. It and every version of it are then read beside those and not beside an even mix:

```json make_music
{
  "profile": "quiet records",
  "piece": {
    "title": "Porch light",
    "tempo": 84,
    "key": "D minor",
    "parts": {
      "keys": { "sound": "Felt chords 84bpm Dm", "pan": -0.3, "send": "room" },
      "bow": { "sound": "Porch cello 84bpm Dm", "pan": 0.2, "send": "room" }
    },
    "spaces": {
      "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
    },
    "sections": {
      "A": { "bars": 4, "play": { "keys": { "hold": true }, "bow": { "hold": true } } }
    },
    "form": "A",
    "mix": { "preset": "Quiet acoustic" }
  }
}
```

- A line of the report tells how far the piece lies from the nearest, in what, and what brings it nearer. What it only counts, `measure_audio` names. What it neither names nor counts needs nothing.
- "In three rounds at most" is three in all, from the first report that says it.
- It knows nothing of whether a piece is good. What the person likes stays, also where it lies outside.
