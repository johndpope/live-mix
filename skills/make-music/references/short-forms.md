# Short forms

Music for a commercial or a video, exactly as long as asked.

## As long as asked

Beats are seconds x tempo / 60. So 30 seconds are 12 bars of four at 96, 13 at 104, 15 at 120 or 16 at 128, and 15 seconds are 5 bars at 80, 6 at 96 or 7 at 112. An upbeat is a section of its own in `"meter": "1/4"`, and the last bar takes what is left: 1, 48 and 5 beats at 108 are 30 seconds. With a `fadeOut`, be it half a beat, the file ends with its last bar. Without one it ends with its sound, sooner or later. `"performing": true` keeps the time of a section in which a loop plays. Written notes by themselves take their time under it: without its two loops the piece below came out more than a second longer, and `{"bend": 0, "close": 0}` keeps it at 15. If there are pictures, ask in which second each scene begins, and take the tempo that puts most of them on a beat.

This is 15.000 seconds long:

```json piece
{
  "title": "First coffee",
  "tempo": 80,
  "key": "F major",
  "parts": {
    "tune": {
      "sound": "Upright piano",
      "role": "lead",
      "pedal": { "change": "bars", "depth": 0.5 },
      "effects": [{ "device": "utility", "preset": "Mono" }],
      "send": "room"
    },
    "glass": {
      "sound": "Wine glass",
      "role": "pluck",
      "level": 3,
      "pan": 0.6,
      "send": { "room": -10 }
    },
    "keys": { "sound": "Felt chords 84bpm Dm", "pan": -0.6, "send": "room" },
    "drums": { "sound": "Dusty break 84bpm" },
    "bass": { "sound": "sub-bass", "params": { "decay": 5 } }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "hook": { "bars": 1, "play": { "tune": "C4:.5 F4:.5 C5:1.5 A4:.5 G4:1" } },
    "lift": {
      "bars": 1,
      "play": {
        "tune": "D4:.5 F4:.5 D5:1.5 C5:.5 A4:1",
        "keys": { "cut": "4-8" },
        "drums": { "cut": "0-2 r:2" }
      }
    },
    "full": {
      "bars": 2,
      "play": {
        "tune": "D4:.5 A4:.5 D5:1.5 C5:.5 A4:1 | G4:.5 C5:.5 D5:1 G4:.5 D5:.5 r:1",
        "glass": "D5:.5 A5:.5 D6:1.5 C6:.5 A5:1 | G5:.5 C6:.5 D6:1 G5:.5 D6:.5 r:1",
        "keys": { "cut": "0-4 | 12-15 r:1" },
        "drums": { "cut": "0-4 | 12-15 r:1" },
        "bass": "D2:1.75 r:.25 D2:1.5 r:.5 | C2:2.75 r:1.25"
      },
      "moves": { "tune.level": 2 }
    },
    "end": {
      "bars": 1,
      "play": {
        "tune": "[F4 C5]:4",
        "glass": "A5:4",
        "keys": { "cut": "8-12" },
        "drums": { "cut": "0-.5 r:3.5" },
        "bass": "r:.25 F1:3.75"
      }
    }
  },
  "form": "hook lift full end",
  "mix": {
    "loudness": -14,
    "peak": -3,
    "fadeOut": 0.5,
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
      { "device": "saturator", "params": { "curve": "Hard", "driveDb": 9.7, "outputDb": -9.7 } }
    ]
  }
}
```

- The hook sounds from the first moment, alone, and in one channel, so that a phone loses nothing of it. Then it lifts, with no bass yet, and is full from 6 seconds on. The glass doubles the tune an octave higher there, which a phone hears.
- The full part is 7 dB louder than the hook, and 5 on a phone. The tune goes up by 2 there, to lie over the drums. Make the copy for a phone of the first version already, or nobody may hear the hook: the list in [checking](checking.md) says how far it may lie under the rest.
- Before the last hit comes what nobody expects: the tune stops on a note that wants to go on, and one beat is empty but for the room. One is enough.
- The last hit falls at 12 seconds: the kick, then the deep note, and both die away until the end. A `decay` of 5 seconds takes 12 dB a second. In 30 seconds it falls at 27.
- The chain is _Bright and short_ of [mastering](mastering.md). Without it the limiter held 9 dB down, and of the 7 dB 2 were left.

Wrong: a slow start before the hook, a full part that brings only bass and drums, a full part as narrow as what was before it, the same clap twenty times, a low note that hums on after the last chord.

Shorter ones come out of the same piece. This is 6.000 seconds:

```json change
{
  "title": "First coffee in six",
  "sections": { "lift": null, "full": null },
  "form": "hook end"
}
```

30 seconds are ten of these bars: `hook lift full lift new end`, where `new` is four bars like `full` and has what that had not. For one to speak over, take out the tune and what doubles it (`"tune": null` in each `play`) and leave the middle empty from 1 to 4 kHz: what is bright goes to the sides.

Ask where it will run: television wants -23 LUFS in Europe and -24 in America. The `peak` of -3 leaves room for packing it ([mastering](mastering.md)).

## Loops for a video

`"loop": true` beside the tempo makes a file that goes round: it is as long as its bars, and the end rings into the beginning. Leave out what stands out, for it comes back each time.

A sting between two scenes is the last hit of the piece with its tail, or the first four notes of the hook. Take it out of the piece by its `form`, like the six seconds above.
