# A script, and how its report is read

What a cue can say, and how to read the report of a rehearsal.

`mix` is for the voice in `lines`: leave it out where nobody speaks.

```json rehearse_game_audio
{
  "bank": {
    "title": "Station in the rain",
    "dials": { "rain": 0, "late": 0 },
    "sounds": {
      "step": { "sound": "footstep-gravel", "variations": 6, "level": -12, "placed": true },
      "door": { "sound": "door-open", "level": -6, "placed": true },
      "horn": { "sound": "train-horn", "priority": 9, "level": -4, "placed": true },
      "train": { "sound": "engine-idle", "held": true, "level": -4, "placed": true }
    },
    "music": {
      "waiting": {
        "piece": {
          "tempo": 84,
          "loop": true,
          "parts": {
            "chords": { "sound": "Felt chords 84bpm Dm" },
            "cello": { "sound": "Porch cello 84bpm Dm" },
            "drums": { "sound": "Dusty break 84bpm" }
          },
          "sections": {
            "A": { "bars": 2, "play": { "chords": { "hold": true }, "drums": { "hold": true } } },
            "B": { "bars": 2, "play": { "chords": { "cut": "8-16" }, "drums": { "cut": "8-16" } } },
            "C": { "like": "A", "play": { "chords": "off", "cello": { "hold": true } } },
            "D": { "like": "B", "play": { "cello": { "cut": "8-16" } } }
          },
          "form": "A B C B C D A B C D C D"
        },
        "layers": { "beat": { "parts": ["drums"], "when": { "late": 0.5 } } }
      }
    },
    "stings": { "arrived": { "sound": "Wine glass", "level": -6 } },
    "ambience": {
      "platform": { "beds": { "rain": { "sound": "rain-steady", "dial": "rain", "level": -10 } } },
      "waiting room": { "beds": { "clock": { "sound": "clock-tick", "level": -8 } } }
    },
    "rooms": {
      "platform": { "space": "outdoors", "wet": -6 },
      "waiting room": { "space": "small room", "muffle": 0.6 }
    },
    "lines": {
      "late": { "file": "~/Sounds/Announcer/The last train is late.wav" },
      "edge": { "file": "~/Sounds/Announcer/Stand back from the edge.wav" }
    },
    "mix": { "music": -12 }
  },
  "script": [
    { "at": 0, "music": "waiting", "ambience": "platform", "room": "platform" },
    { "at": 0, "dial": { "rain": 0.7 } },
    { "at": 1, "play": "step", "id": "player", "every": 0.5, "until": 10, "x": [-1, 0] },
    { "at": 3, "play": "step", "id": "guard", "every": 0.4, "until": 7, "x": 1, "strength": 0.7 },
    { "at": 5, "dial": { "late": 1 } },
    { "at": 10, "play": "door", "x": 0.3, "ambience": "waiting room", "room": "waiting room" },
    { "at": 12, "say": "late" },
    { "at": 14, "play": "horn", "x": 1, "distance": 40, "behind": true },
    { "at": 15, "hold": "train", "id": "last", "until": 26, "x": [1, 0], "distance": [60, 4] },
    { "at": 18, "say": "edge", "urgent": true, "x": 0.5, "distance": 6 },
    { "at": 21, "sting": "arrived", "music": null }
  ]
}
```

Play what a player does, and its worst moment: somebody speaks while the music is full, it rains and two walk. Leave silence too.

- `at` is the second. One cue can ask for several.
- **How things are** holds until the next cue on it: `music`, `ambience` and `room` by name, or `null` for none, and each `dial` from 0 to 1.
- **`over`**, from 0 to 30, is in how many seconds those three change. A door falls shut: `{ "at": 9, "room": "hut", "ambience": null, "over": 0 }`. With `"music": null` music stops dead.
- **What happens** comes once: `play`, `sting` and `say`. With `every` and `until` a sound comes again.
- **What goes on** is a `hold`, up to `until`. The next one with its `id` takes it on from there.
- **Where**: `x` is -1 at the left edge of the picture, 1 at the right, more is out of sight. `distance` is in metres, and twice as far is 3.5 dB softer. `behind` is a wall between. Two numbers in a list are a move.
- **How loud**: `strength` goes from 0 to 1. At 0.5 it is 4 dB softer, near 0 10.5. `level` takes a sound from its level in the bank by -60 to 24 dB: with `[-40, 0]` a `hold` comes up out of nothing.
- `id` says whose it is. Two who walk need one each, or the steps of one count for the other's `gap`.
- An `urgent` line goes before all that wait, and can cut the one spoken.

What a player sets is a cue too: `{ "at": 4, "volume": { "music": 0.5 } }` is 12 dB softer, for a group or for `all`. `pause`, `resume`, `hush`, `reset` and `mute` stand with `true`, and `mute` with `false` when it is over.

## What the report says

- **`asked at` and `ended`** of the music: over eight seconds apart, write shorter sections.
- **`layers that were in`**, with how loud the music was then: [game-music](game-music.md).
- **`never came in`**, of a layer. Its dial was not up when a section began: leave it up longer, or lower `when`.
- **`dropped`**, with why. `too soon after the one before`: a `gap` that is too long, or two that share an `id`. `as many of it as may sound at once`: more `voices`, or a shorter sound. `too much sounded that matters more`: a higher `priority`, or fewer sounds.
- **`the rest under it`**, for each line. From 10 dB on a voice is clear.
- **`each group`**, in LUFS. Here the voice is at -21, effects -27, music -30, ambience -44.
- **`loudest`**: three moments with who made them. `fire at 3.9 of its 12 s` is the place in that recipe.
- **`held_down`** by over 6 dB: so much was loud at once. Give what is named a lower `level`.
- **`never asked for`** and **`not called by the ambience`**: nobody heard it. Let the next script play it.
- **`missing`**: a file or a sound that is not there.

## The next round

Send what is different: `{"from": "station-in-the-rain@1", "change": {"sounds": {"step": {"level": -15}}}}`. Another `script` goes beside it, whole. Through a server of tools only that is made, in seconds. The command makes all anew. `"stretch": [14, 18]` beside a change has only those seconds heard, as in the whole, until `[0]` has all again. The answer says what moved `since` a round of the same seconds.
