# A story for one piano

Two hands on one piano: who leads, how strong, how fast, and what rings.

## The piano

You have played its keys ([notation](../../make-music/references/notation.md)). It has to pass twice:

- **The `balance` changes with the hand.** From `C4@36` to `C4@124` the upper mids of "Bare" rise by 16 dB. What only gets louder tells nothing, and drive is no help.
- **It sings as long as your tune holds its notes.** From its first second to its second C#5 loses 18 dB here and C#4 11, on _Glass upright_ 13 and 11. If not, the tune lies lower, the other hand moves under it, or you take another piano.

The one of the person comes first, if it passes.

## Three scenes for two hands

The tent of [make-music-from-a-story](../SKILL.md) on the beach, folded once, and under his knee:

```json piece
{
  "title": "On the beach",
  "tempo": 100,
  "meter": "12/8",
  "key": "A major",
  "performing": { "bend": 0.3, "close": 0, "lead": 0.5 },
  "feel": { "loose": 0, "touch": 0, "shape": 0.1 },
  "parts": {
    "piano": {
      "sound": "felt-piano",
      "preset": "Bare",
      "role": "lead",
      "pedal": { "change": "chords", "depth": 0.75 }
    }
  },
  "motifs": {
    "wide": "A3:.5 C#5:2.5 B4:1 A4:.5 F#4:1 E4:.5",
    "home": "F#4:1.5 E4:1 C#4:.5 B3:1.5 A3:1 r:.5"
  },
  "sections": {
    "beach": {
      "bars": 4,
      "chords": "A:3 F#m7:3 | D:3 E:1.5 A:1.5 | A/C#:3 Bm7:3 | E7:4.5 A:1.5",
      "play": {
        "piano": [
          "wide",
          { "motif": "home", "at": 6 },
          { "motif": "wide", "up": 2, "at": 12 },
          { "motif": "home", "up": 2, "at": 18 },
          {
            "notes": "A1:.5 E2 C#3 E3:1 r:.5 F#1:.5 C#2 A2 E3:1 r:.5 | D2:.5 A2 D3 F#3:1 r:.5 E2:.5 B2 G#3 A1 E2 C#3 | C#2:.5 A2 E3 A3:1 r:.5 B1:.5 F#2 D3 F#3:1 r:.5 | E2:.5 B2 G#3 B3:1 r:.5 E2:.5 B2 D3 A1 E2 C#3",
            "velocity": 55
          }
        ]
      },
      "moves": { "piano.dynamics": ["mp", "f", "p"] }
    },
    "fold": {
      "bars": 2,
      "tempo": [96, 80],
      "chords": "A:3 F#m7:3 | D:3 E7:1.5 A:1.5",
      "play": {
        "piano": [
          { "motif": "wide", "up": 2 },
          { "motif": "home", "up": 2, "at": 6 },
          {
            "notes": "A2:.5 C#4:2.5 B3:1 A3:.5 F#3:1 E3:.5 | F#3:1.5 E3:1 C#3:.5 B2:1.5 A2:1 r:.5",
            "velocity": 55
          }
        ]
      },
      "moves": { "piano.dynamics": "p" }
    },
    "knee": {
      "bars": 1,
      "play": { "piano": "[A2 E3 B3 C#4 F#4 A4]:6" },
      "pedal": { "piano": "down" },
      "moves": { "piano.dynamics": "pp" }
    }
  },
  "form": "beach fold knee",
  "mix": { "preset": "Quiet acoustic" }
}
```

- **One piano is one part.** Each part is brought to one loudness by all it plays, so between two of them no strength counts. The tune is a plain row, the other hand a row with a `velocity`: at 55 the tune stands 7 dB over it and comes 21 ms before it, with none 4 dB and 13 ms. Where the left has the tune the right gets the `velocity` and strikes between its notes, for `performing` takes the top note for the tune.
- **One long line through a phrase** ([notation](../../make-music/references/notation.md)): here from 67 of 127 to 106 and home to 46, in steps of 5. `dynamics` draws it over all four bars, and the hand by pitch and by the place in the phrase.
- **No two returns are struck alike**, and `performing` plays the same notes nearly the same way each time. Write what the scene does to them: an `@` on the two or three that carry it, a wait, or the top at another beat, `[[0, "mp"], [17, "f"], [24, "p"]]`.
- **`dynamics` for each scene.** Without it the scenes lay at -13.5, -14.5 and -16.6 LUFS, with it at -13.1, -16.9 and -18.3.
- **A tempo for each scene**, up to 30 from the next, and its own meter where its people move otherwise. Then read `starts` beside your table: a hand takes longer over the last beat of a phrase, and with a `bend` of 0.3 less so. Two values slow a scene from its first beat on. To slow its end alone, make the last bar a section. `close` slows the six beats before the last stroke, and nothing where a `tempo` of yours falls there, as in `fold`.

## While you practise

- **A wait** stands before a step down, on the highest note or before the word that counts, and never because a bar is over. What it takes the next note gives back, as in `E5:2.9 D5:.6`, or the bar becomes a section with a beat more, `"meter": "14/8"`, and its strengths begin anew there.
- **A run is not even.** It hurries into its last note, or slows and dies away: `A3:.3@44 B3:.2@47 C#4:.15@50 E4:.13@54`. Short notes have three lengths: the bass longest, the echo hardly there.
- **The left hand is somebody** or something in the story: here the sea, and then half of the tent. When that changes it plays something else, and not before.
- **Where it only accompanies others**, with a low note and a chord by turns, the piano comes out upside down. Struck alike, a chord of two keys lay 2 to 4 dB over its low note, and more than 4 with `performing`, which plays softer what lies low. So the part gets `"performing": { "contour": 0 }` and two rows: `G2:2@96 D2:2@86`, each held to the next, and over it `r:1 [Bb3 D4]:.5@66 r:1.5 [Bb3 D4]:.5@64 r:.5`. Now the low notes are a line, and the chords lie 5 to 7 dB under them. Now and then leave a chord out. 37 strokes of one length and one strength were heard as an exercise.
- **Read each bar for hands**: a tenth at most in one, none in two places.
- **Each scene has its own foot.** Dry is for talk, work and a blow, the pedal for what sings: [pedal](../../make-music/references/pedal.md).
- **One piano stands in one place.** Near and far are strength and pedal: a `pan` or a room that moves is a fader. Two `hall-reverb`s hold it all through, `midDecay` 1 at a `send` of -16 and 2.6 at -22, each with a `parametric-eq` in its `effects`: `lowCut` 200, `highCut` 7000. On the mix lies _Quiet acoustic_, a ready chain of [mastering](../../make-music/references/mastering.md).
- **-14 LUFS**, as the chain has it, where the limiter held 2.2 dB of the full strokes here. Over 3, `"loudness": -16` goes beside it.
