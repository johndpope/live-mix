# Sound logos

Two to five notes that are known again after one listen.

## The idea first

Ask what the thing does, what one hears where it is used, and how one should feel after it. Then write ten ideas, a sentence each, no two with the same rhythm or the same first step: a sound of the thing itself and a chord that answers; its name said aloud and played as notes; three notes up, of which the last one rings; a deep hit with a bright tail. Tap each of them. What cannot be tapped is not known again.

So few notes may be a song already, and no tool knows. Name what begins with these steps in this rhythm. If something comes to mind, change them, and tell the person that nobody has searched.

## Make it

One and a half to four seconds:

```json piece
{
  "title": "Key turns",
  "tempo": 120,
  "key": "D major",
  "parts": {
    "piano": {
      "sound": "Upright piano",
      "role": "lead",
      "pedal": "down",
      "send": { "room": -10 }
    },
    "glass": { "sound": "Wine glass", "role": "lead", "level": -3, "send": { "room": -10 } },
    "low": { "sound": "sub-bass", "level": -8, "params": { "decay": 3 } }
  },
  "feel": { "loose": 0, "shape": 0 },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "A": {
      "bars": 1,
      "play": { "piano": "A4:.75 D4:.25 D5:3", "glass": "r:1 D6:3", "low": "r:1 D2:3" }
    }
  },
  "form": "A",
  "mix": {
    "loudness": -14,
    "peak": -2,
    "fadeOut": 1,
    "effects": [
      {
        "device": "ambient-eq",
        "params": { "lowCut": 30, "low": 2, "body": -3, "presence": -1.5, "air": 4, "clear": 0 }
      },
      {
        "device": "compressor",
        "params": { "threshold": -18, "ratio": 1.5, "attack": 0.03, "release": 0.15, "knee": 10 }
      },
      {
        "device": "tape",
        "preset": "Mastering deck",
        "params": { "drive": 0.2, "hiss": 0, "tone": 0.65 }
      },
      { "device": "saturator", "params": { "curve": "Hard", "driveDb": 8.7, "outputDb": -8.7 } }
    ]
  }
}
```

- It begins at once and is known by its rhythm, then by one leap, then by its colour: here something that bites and something that rings, struck as one.
- Its body lies between 400 Hz and 3 kHz. The low note is only an extra, and at the same loudness it takes from the rest: with `low` at -4 the stroke was 1 dB softer on a phone, without it 1 dB louder.
- Write the last note two beats long or more: a single beat was gone after half a second. With the pedal down ([pedal](pedal.md)) the notes before it ring along, and its second half came 2 to 4 dB louder. Without its `decay` the low note hums on and then breaks off.
- A knock or a hit has a pitch too. Give it a note of the chord: one that `make_sound` makes takes a `pitch` in its layer, a recorded one is moved with `semitones` ([lining-up](lining-up.md)).

Wrong: a whole tune, a bell that never dies away and so becomes an organ, a whoosh whose top comes before the hit.

## Let the person choose

Make six to ten, all with the same `mix`. They are heard on a phone in a noisy room: make the copy for a phone of each ([checking](checking.md)), and set those side by side by their loudest moment, which `measure_audio` tells of the file itself.

At the end of a commercial it is the last bar: in the same key and tempo, its stroke where the last hit falls, its notes out of the hook, so that the rest of the piece has taught it ([short-forms](short-forms.md)).
