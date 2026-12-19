# Arranging

What comes when in a groove that goes round: the opening, the tune and its rest, the break, the return, the last event, the end.

First write the fullest eight bars: the figure ([grooves](grooves.md)), who fills it ([layers](layers.md)), the tune. Then a line for every eight bars, 20 s at 96 BPM and 15 at 128: what comes, what opens, what goes. None stays empty.

```json piece
{
  "title": "Side door",
  "tempo": 108,
  "key": "E minor",
  "feel": { "loose": 0, "touch": 0, "shape": 0, "roll": 12 },
  "parts": {
    "kick": { "sound": "club-kit", "params": { "tune": -3 } },
    "clap": { "sound": "club-kit", "send": "room", "level": -2 },
    "hats": { "sound": "club-kit", "send": "room", "pan": 0.4 },
    "ride": { "sound": "ride-cymbal", "pan": -0.5 },
    "crash": { "sound": "crash-cymbal" },
    "bass": { "sound": "string-bass", "preset": "Quiet deep fretless", "level": 1 },
    "left": { "sound": "organ", "role": "chords", "duck": "kick", "level": -3 },
    "keys": { "sound": "guitar", "effects": ["auto-filter", "chorus"], "send": "room" },
    "lead": { "sound": "close-alto-reed", "send": "room", "level": -3 },
    "answer": { "sound": "clarinet", "role": "lead", "send": "room", "pan": 0.5, "level": -4 }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.25, "decay": 1.2, "lowCut": 280 } }
  },
  "motifs": {
    "tune": "r:.5 E5:1.5 D5:.5 B4:.5 r:1 | r:3 B4:.25 B4 r:.5 | r:.5 F#5:1.5 E5:.5 D5:.5 r:1 | r:3 B4:.25 B4 r:.5"
  },
  "sections": {
    "dark": {
      "bars": 4,
      "chords": "Em7 | A9 | Cmaj7 | Bm7",
      "play": {
        "kick": { "steps": { "kick": "X..o....X.......|X.......X..o...." } },
        "bass": "E2:1.75@110 r:.25 D2:.75 G2:1 r:.25 | A2:1.75@110 r:.25 E2:.75 C#2:1 r:.25 | C2:1.75@110 r:.25 E2:.75 C2:1 r:.25 | B1:1.75@110 r:.25 A1:.75 B1:1 r:.25",
        "left": { "follow": "chords", "range": "C3-B3", "voices": 2 },
        "keys": [
          {
            "follow": "chords",
            "rhythm": "x.....x...X.....|...o..X.........",
            "range": "C#4-B4",
            "hold": 0.5
          },
          "r:2.5 D5:1.25@112 r:4.25"
        ]
      }
    },
    "call": {
      "like": "dark",
      "play": {
        "hats": "(F4:.5@112 F4:.25@30 F4:.25@20)*4",
        "lead": "r:7 B4:.25 B4 r:1 E5:1.5 D5:.5 B4:.5 r:4 B4:.25 B4 r:.5"
      },
      "moves": { "keys.auto-filter.cutoffHz": [1000, 2000] }
    },
    "open": {
      "like": "call",
      "bars": 8,
      "play": {
        "clap": "r:1 G#4:1@114 r:1 G#4:1@98 | r:1 G#4:1@100 r:1 G#4:1@86",
        "lead": { "motif": "tune", "at": [0, 16] },
        "answer": "r:3 B4:.5 A4:.25 G4:1 r:.25 E4:.5 r:5.5 B4:.5 A4:.25 F#4:1 r:3.25"
      },
      "moves": { "keys.auto-filter.cutoffHz": 18000 }
    },
    "rest": {
      "like": "open",
      "chords": "Em7 | A9 | Cmaj7 | Bm7 | Em7 | A9 | Cmaj7 | B7",
      "play": { "lead": "off", "ride": { "steps": "X...o...X...o..." } }
    },
    "break": {
      "like": "dark",
      "bars": 8,
      "chords": "Em7 | A9 | Cmaj7 | Bm7 | Em7 | A9 | Cmaj7 | B7:3 r:1",
      "play": {
        "kick": "C4:1 r:31",
        "bass": "(E2:2)*14 B1:2 B1:1 r:1",
        "hats": "r:16 (F4:.5@70 F4:.5@20)*15 r:1",
        "lead": "r:.5 E5:1.5 D5:.5 B4:.5 r:28 B4:.25 B4 r:.5"
      },
      "moves": { "keys.auto-filter.cutoffHz": [1000, 1500], "left.level": 4 }
    },
    "back": {
      "like": "rest",
      "play": { "crash": "C4:4 r:28", "lead": { "motif": "tune", "at": [0, 16] } }
    },
    "top": {
      "like": "back",
      "bars": 4,
      "chords": "Em7 | A9 | Cmaj7 | B7",
      "play": {
        "crash": "C4:4 r:12",
        "lead": "r:.5 B5:2 A5:.5 F#5:.5 r:.5 | r:3 B4:.25 B4 r:.5 | r:.5 F#5:1.5 E5:.5 D5:.5 r:1 | r:3 B4:.25 B4 r:.5"
      },
      "moves": { "lead.level": 3, "keys.level": 5, "left.level": 5, "hats.level": -2 }
    },
    "away": {
      "like": "call",
      "bars": 8,
      "play": { "hats": "(F4:.5@112 F4:.5@30)*16 r:16" },
      "moves": { "keys.auto-filter.cutoffHz": [18000, 18000, 1000] }
    },
    "end": {
      "like": "dark",
      "bars": 2,
      "chords": "Em9 | %",
      "play": { "kick": "C4:1 r:7", "bass": "E2:8", "keys": "[G4 B4 D5 F#5]:8@112" }
    }
  },
  "form": "dark call open rest break back top away end",
  "mix": { "preset": "House and garage" }
}
```

121 s:

- **0, `dark`**: figure, left hand, bass and kick, the filter of the keys at 1000 Hz. No upbeat before the first kick: the foot counts from it.
- **9, `call`**: hats, at 14 the tune, one bar long.
- **18, `open`**: clap and filter, 14 dB more over 1.2 kHz than at 0. Another sound answers.
- **36, `rest`**: only the tune goes, for eight bars. The answer comes in every second one, and a ride is new. The eighth bar turns one tone.
- **53, `break`**: the kick strikes the first beat and stops. Figure, left hand and a bass on one note stay: 2.6 dB softer. From 62 it builds and gives nothing away: hats in the same swing, 4 dB softer than after it, no clap, the filter at 1500 Hz at most.
- **71, `back`**: the hole is one beat long, _before_ the one, with only the tune's upbeat in it. On the one all strike, a cymbal too, and the tune is there: 10 dB more over 1.2 kHz, and no darker than before the break.
- **89, `top`**: the last third needs one more event, here the highest note. It goes up by 3 dB, keys and left hand under it by 5, the hats down by 2.
- **98, `away`**: clap, ride and answer go, at 107 the hats, at 116 the kick. The end is a stroke of two bars, its low note no louder than before, and no fade.

Chords, sounds, figure and order are a choice. What is dark and drives is darker, not emptier: a hand and a tune are in it too, and one filter opens over 16 bars. What is slow may begin with the tune. A story names these lines and empties none: where nobody answers in it, that is the beat before `back`.

No report says where nothing new comes, or that hats and ride are as loud as the keys, here 4 dB under: read your lines and its last table.
