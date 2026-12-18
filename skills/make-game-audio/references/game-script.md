# A script, and how its report is read

What a cue can say, and how to read the report of a rehearsal.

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
          "title": "Rain on the platform",
          "tempo": 84,
          "loop": true,
          "parts": {
            "chords": { "sound": "Felt chords 84bpm Dm" },
            "drums": { "sound": "Dusty break 84bpm" }
          },
          "sections": {
            "A": { "bars": 2, "play": { "chords": { "hold": true }, "drums": { "hold": true } } },
            "B": { "like": "A" }
          },
          "form": "A B"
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
    "mix": { "music": -10 }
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

Play what a player really does, and the worst moment of it: somebody speaks while the music is full, it rains and two people walk. Ask for other music in the middle of a section, and leave some silence.

- `at` is the second. A cue can ask for several things.
- **How things are** holds until a cue says otherwise: `music`, `ambience` and `room` by name, or `null` for none, and each `dial` from 0 to 1.
- **What happens** comes once: `play`, `sting` and `say`. With `every` and `until` a sound is played again and again.
- **What goes on** is a `hold`. It ends at `until`.
- **Where**: `x` is -1 at the left edge of the picture and 1 at the right, and more is out of sight. `distance` is in metres, and twice as far is 3.5 dB softer. `behind` is a wall between. Two numbers in a list are a move.
- `strength` goes from 0 to 1. A step at 0.5 is 4 dB softer.
- `id` says whose it is. Two who walk need one each, or the steps of one count for the `gap` of the other.
- An `urgent` line goes before all that wait, and can cut the one that is spoken.

What a player does to the game is a cue too. `{ "at": 4, "volume": { "music": 0.5 } }` is 12 dB softer, for `music`, `ambience`, `effects`, `voice` or `all`. `pause`, `resume`, `hush`, `reset` and `mute` stand with `true`, and `mute` with `false` when it is over. In a pause a game stands still, and a rehearsal goes on unheard, as it does when it is muted. `hush` ends what is spoken and what waits. `reset` is a new game: it lets go what is held and forgets every wait.

## What the report says

- **`asked at` and `ended`** of the music. If they are more than eight seconds apart, write shorter sections. `left in the middle of a phrase`: that section is longer than 22 seconds.
- **`layers that were in`**, with how long a section lasts and how loud the music was then: [game-music](game-music.md) has how far apart a calm and a danger lie.
- **`never came in`**, of a layer. Its dial was not up when a section began. Leave it up longer, or lower the mark in `when`.
- **`dropped`**, with why. A few steps are no harm. `too soon after the one before`: a `gap` that is too long, or two that share an `id`. `as many of it as may sound at once`: more `voices`, or a shorter sound. `too much sounded that matters more`: a higher `priority`, or fewer sounds.
- **`the rest under it`**, for each line. From 10 dB on a voice is clear. If it is less, the answer has the change that mends it, or names the effects and stings to keep quiet while somebody speaks.
- **`each group`**, in LUFS. In this one, where every line was clear, the voice was at -21, the music and the effects at -28 and the ambience at -44.
- **`never asked for`** and **`not called by the ambience`**: nobody has heard that. Let the next script play it.
- **`missing`**: a file or a sound that is not there. In the game it is silence. So is the first call of one that `prepare` did not load ([game-code](game-code.md)), which no rehearsal tells: it begins with all loaded.

## The next round

Send only what is different: `{"from": "station-in-the-rain@1", "change": {"sounds": {"step": {"level": -15}}}}`. Another `script` goes beside it, whole. A round makes again all that its script asks for, which takes minutes with several pieces of music. After a change to one thing send a script about that alone. The answer says what moved `since` the last round. `"check": true` tells what is wrong and makes nothing.
