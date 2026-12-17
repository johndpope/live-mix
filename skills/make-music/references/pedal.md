# The sustain pedal

How a piano, a harp or a guitar rings on, and when it is cleared.

Give every piano, electric piano and guitar `"pedal": "chords"`: it changes with the harmony. It needs no `chords` on the section, but with them it is sure. Without a pedal each note stops as its key goes up. No report tells you: without its pedals this piece is silent before bar 3, and gets "no problem found".

```json piece
{
  "title": "A letter not sent",
  "tempo": 72,
  "key": "Bb major",
  "parts": {
    "tune": {
      "sound": "felt-piano",
      "preset": "Bare",
      "role": "lead",
      "pedal": { "change": "chords", "depth": 0.5 }
    },
    "left": { "sound": "felt-piano", "preset": "Bare", "role": "chords", "pedal": "chords" }
  },
  "sections": {
    "A": {
      "bars": 4,
      "chords": "Bbmaj7 | Gm7 | Ebmaj7 | Cm7:2 F7:2",
      "play": {
        "tune": "r:2 F4:.5 C5 D5:1~ | D5:1.5 C5:.5 Bb4:1 r | r:2 G4:.5 Bb4 F5:1~ | F5:.5 Eb5:1 C5:.5 A4:1.5 r:.5",
        "left": "Bb1:.5 F2 D3 A3 r:2 | G1:.5 D2 Bb2 F3 r:2 | Eb2:.5 Bb2 G3 D4 r:2 | C2:.5 G2 Eb3 Bb3 F1 C2 A2 Eb3"
      }
    },
    "End": {
      "bars": 4,
      "chords": "Bb",
      "play": { "tune": "r:1.5 D5:1.5 r:13", "left": "Bb1:.5 F2 D3:1 r:14" },
      "pedal": { "tune": "chords" },
      "moves": { "mix.level": [0, 0, -20] }
    }
  },
  "form": "A End",
  "mix": { "loudness": -24 }
}
```

Send it with `"check": true` first, and read the line under each part: `pedal: up on beats 0, 4, 8, 12 and 14 in A`. The foot comes up with the stroke and is down again 0.15 s later, so write the beat and no more. On each of these beats the left hand must strike a new bass:

- It strikes nothing there: the sound falls into a hole of 25 dB or more. Set marks where the strokes are, less than a beat late: `[0, 4.5, 8]`.
- It strikes a new bass on another beat: the old one rings on under it, such as `F2 under Ebmaj7 (A, bar 3, beat 1)`.
- It still holds a low key 0.15 s after the change: that rings through the next bar. So no `hold` over 1.

Under "worth a look" the report calls the last two a muddy pedal and names the beat. This is no taste. Mend it.

## What the fingers write

- **Short notes and real rests.** The left hand plays four notes and is gone, and the pedal keeps them. So it can reach wide: the bass low, its chord an octave or two above.
- **A tie where the tune crosses a change.** `D5:1~ | D5:1.5` stays under its finger. Let go, the change takes it.
- **One chord between two changes.** All that is struck there sounds together: a bass, its fifth, its tenth. A low third growls broken as well as struck ([composing](composing.md)), and the report names only the struck one.
- **Every part has a foot of its own.** The tune gets half: once its key is up C2 rings on for 6 s, C3 for 1.7 and C4 for 0.5. At 0.75 C3 has 4 s and C4 one, at 0.25 only C2 rings on.

## A pedal for each section

Decide it with the form. Pianists have it down for about 70 % of a piece. Dry is close and small, a pedal that changes sings, one that stays down blurs, and one that is lifted holds its breath:

```json change
{
  "sections": {
    "Dry": { "like": "A", "pedal": { "tune": "off", "left": "off" } },
    "Still": {
      "bars": 4,
      "chords": "Ebmaj7",
      "play": {
        "tune": "r:2 Bb4:.5 D5 G5:1~ | G5:2 r:1 F5:.5 D5 | C5:1 r Bb4:.5 D5 F5:1~ | F5:2 r",
        "left": "Eb2:.5 Bb2 G3 D4 r:2 | r:1 G3:.5 D4 r:2"
      },
      "pedal": { "tune": [0, [15, 0]], "left": [0, [15, 0]] }
    }
  },
  "form": "Dry A Still End"
}
```

`Dry` and `A` have the same notes: with the pedal the chords ring under the tune, 2 dB louder. `Still` has one chord, so all of it may run together. On its beat 15 both feet come up: a beat of silence before the last chord.

## Which pedal

| What is played                          | `pedal`                              |
| --------------------------------------- | ------------------------------------ |
| Chords, broken chords                   | `"chords"`                           |
| A tune in steps, a run                  | `{"change": "chords", "depth": 0.5}` |
| Both hands in one part                  | the same with 0.75                   |
| A low note that stays under new chords  | `[0, [4, 0.3], [4.3, 1]]`            |
| One harmony, its bass struck once       | `"down"`                             |
| One harmony that opens slowly           | `[[0, 0], [4, 0.5], [12, 1]]`        |
| A waltz: up on the third beat           | `[0, [2, 0], 3, [5, 0]]`             |
| A breath before the bass on 8           | `[0, 4, [7, 0], 8]`                  |
| A chord that rings on into this section | `[[0, 1], 4]`                        |
| Repeated notes, a rhythm                | `"off"`                              |

A list does not come again: write it for the whole section. Each value holds until the next, and the last to the end. `[4, 0.3], [4.3, 1]` is half a change: what lies above E flat 3 is cleared, the rest rings on, so strike only the bass down there. With both hands in one part, set one where the tune moves on. Never `"beats"` under a broken chord: it damps the bass, and no remark tells you.

## The last chord

It rings in a section of its own of 12 s or more, the tune with all of the pedal too, the rests written out (a short row comes again), and `"mix.level": [0, 0, -20]`. Without that move a grand is cut off where the section ends, while it still rings. With `performing` on the piece give it `{"close": 0}`, and the section before `"tempo": [72, 60]`: it slows before this chord, not in its ring.

## Instruments

- `felt-piano` clears slowly: a run on it gets `"off"`.
- An electric piano smears a tune the most: half while it moves, never more.
- A recorded piano rings on by itself where its recording ends. Of one that was recorded with and without its pedal take the dry one.
- `harp` rings by itself. With `"params": {"damp": 1}` a pedal clears it.
- Organs, strings and pads get none: they would go on at full level.
