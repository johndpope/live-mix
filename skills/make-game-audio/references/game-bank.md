# The bank of a game

What a bank says of sounds, places, rooms, lines and levels.

```json bank
{
  "title": "Small station",
  "dials": { "rain": 0 },
  "sounds": {
    "step": {
      "sound": "footstep-gravel",
      "variations": 8,
      "gap": 0.2,
      "priority": 3,
      "level": -8,
      "placed": true
    },
    "door": {
      "sound": { "from": "door-open", "space": null, "layers": { "slab": { "size": 0.4 } } },
      "variations": 4,
      "level": -6,
      "placed": true
    },
    "chime": { "sound": "Wine glass", "level": -14 },
    "horn": { "sound": "train-horn", "voices": 1, "priority": 9, "level": -4, "placed": true },
    "train": { "sound": "engine-idle", "held": true, "priority": 8, "level": -4, "placed": true },
    "owl": { "sound": "owl", "variations": 3, "level": -12, "placed": true }
  },
  "ambience": {
    "platform": {
      "beds": {
        "night": { "sound": { "from": "crickets", "seconds": 24 }, "level": -18 },
        "rain": { "sound": { "from": "rain-steady", "seconds": 20 }, "dial": "rain", "level": -10 }
      },
      "now_and_then": { "owl": { "every": [15, 60], "when": { "rain": [0, 0.3] } } }
    },
    "waiting room": { "beds": { "clock": { "sound": "clock-tick", "level": -8 } } }
  },
  "rooms": {
    "platform": { "space": "outdoors", "wet": -6 },
    "waiting room": { "space": "small room", "muffle": 0.6 }
  },
  "lines": {
    "late": {
      "file": "~/Sounds/Announcer/The last train is late.wav",
      "who": "announcer",
      "text": "The last train is late."
    }
  },
  "mix": { "music": -10 }
}
```

What `music` and `stings` can say is in [game-music](game-music.md). A finished recording is a piece of one part that has `"hold": true` in each section. It runs on through them, so give the piece its tempo and the sections the length of its own. One laid by `cut` ends with its section.

## Sounds

- `sound` is a recipe that comes with Live Mix, a sound that you made or one of the library, by the name that `find_sounds` tells. Or it is a recipe written out, as in [make-sound-effects](../../make-sound-effects/SKILL.md).
- What is heard often needs `variations`: 6 to 12 for a step, 4 for a door. One is drawn each time, and never one of the last two. Up to 5 seconds long they are WAV files, so 8 of these steps are 1.2 MB to fetch.
- Every ground is a sound of its own, such as `step gravel` and `step wood`.
- `gap` is the least time to the next one, in seconds, and what comes sooner is dropped, never played late. `voices` is how many of it sound at once, and of more than that the softest makes way. Without them it is 0.05 and 4.
- `priority` goes from 0 to 10, and is 5 if you say nothing. More than 32 sounds at once are too many, and then the lowest goes first. So steps are low, and what the player has to hear is high.
- `placed` stands in the world, with a side, a distance and a room around it. Leave it out for a button, a message and what the player holds.
- `held` goes on for as long as the game holds it, such as a fire or a tap, and is gone 0.3 seconds after it is let go. So what a hand turns off is held, and never a bed. Nothing changes its pitch: an engine that speeds up is two of them, slow and fast, and the game gives each its `level`.

## Places

- One ambience is on at a time, and goes over into the next in four seconds. Places with the same weather share one, and what only one of them has, such as surf, is a bed with a dial of that place, `sea`.
- A bed with a `dial` is silent at 0 and whole at 1. At 0.5 it is 12 dB softer.
- `now_and_then` plays a sound of the bank by itself, here every 15 to 60 seconds, and each time from another side if it is `placed`. Keep it rare: every ten seconds is soon known by heart. `when` asks here for a dial between 0 and 0.3. A single number is the least it has to be.
- Beds and what is `held` have to go round. A recipe does with `"loop": true` and `"seconds"`, and where one does not, the answer says what to write. Most that come with Live Mix last 12 seconds. Make a bed 20 or longer, and no two that sound together equally long.
- A room is heard around what is `placed`. Its `space` has a name, such as `corridor`, `hall`, `street` or `forest`: all are in [more-sound-kinds](../../make-sound-effects/references/more-sound-kinds.md). Or it has measures, as in `{ "decaySec": 2.5 }`. `wet` is how much of it, in dB. `muffle`, from 0 to 1, is what its walls keep out: at 0.5 the ambience is 6 dB softer, and dull.
- Many recipes have a place of their own, and would be heard in two. `{ "from": "door-open", "space": null }` takes it away.

## Lines

- Ask for one file for each line, spoken near and in a dry room. Its path begins with `~/`, or goes on from the `folder` that you name beside the bank.
- One that nobody has recorded yet stands there with the file it will have. It is told as missing, and all else plays.
- All are brought to one loudness, and silence at their ends is left out.
- One is spoken at a time, and the others wait. Two of one `who` follow closer. `text` is for people only.
- Under a voice music and stings step back by 9 dB and the ambience by 6. Effects do not.

## How loud

A `level` is in dB, over or under what the thing was made at, and `mix` moves all of `music`, `ambience`, `effects` or `voice` on top of that: a piece made at -24 LUFS, with a `level` of -6 and -10 in `mix`, came to -41, 10 dB under the effects.

Begin with the numbers of this page, and with steps at -12 if people walk while somebody speaks. The -10 for the music is for a voice, which was 12 to 18 dB over it, and only 2 to 8 with nothing in `mix`. Then let a rehearsal decide.

## Names and dials

A name has 48 characters at most: letters, digits, spaces and `- _ . ' & +`. Begin and end it with a letter or a digit. A dial is something that the game knows, from 0 to 1, such as `rain`, `danger` or `late`, and never `drums`. Then one dial brings the drums, a bed and the wind, and can be changed without the programmer. In `dials` stands where each begins. It glides, and is there after about three seconds.
