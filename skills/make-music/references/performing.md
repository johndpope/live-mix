# Performing

Written notes are exact and no player is: `performing` has a hand play them, by figures measured of real players.

Write the notes alone, and set it on the piece, or on each part that a hand plays:

```json piece
{
  "title": "Two hands",
  "tempo": 63,
  "performing": true,
  "parts": { "keys": { "sound": "tines-over-felt" } },
  "sections": {
    "A": {
      "bars": 5,
      "play": {
        "keys": [
          "r:.5 F#4:.5 A4:1 D5:1.5 C#5:.5 | B4:1 A4:.5 B4:.5 F#4:1 r | r:.5 G4:.5 B4:1 E5:1.5 D5:.5 | C#5:1 B4:.5 A4:.5 D5:2~ | D5:4",
          "[D3 A3 C#4 E4]:4 | [B2 F#3 A3 D4]:4 | [E3 G3 B3 D4]:4 | [A2 G3 C#4]:2 [D3 A3 F#4]:2~ | [D3 A3 F#4]:4"
        ]
      }
    }
  },
  "form": "A"
}
```

That sound is a clean electric piano that opens up where it is struck harder, with a
felt piano quietly under it. Any other sound that answers to a hand will do.

Both hands of one player are one part, as two texts of its list: so it is known which
note is the tune. A left hand in a part of its own is another player. Give that one a
lower `level` and `"feel": { "late": 18 }`.

Whose hand it is comes from the sound: from its instrument, or for a recording from
what it was heard to be, its name and its tags. `"performing": "piano"` names one
(`keys`, `strings`, `winds`, `guitar`, `plucked`, `drums`), and `false` leaves a part
exactly as written.

## How hard it strikes

- **The line** is the highest note of a stroke for as long as it is held, and in a bass
  the lowest. It is struck harder as it climbs, by 1.7 of 127 for each semitone, and
  fuller in the middle of its phrase. A quick leap counts for less.
- **What is under it** is struck 14 softer, and a little more the lower it lies.
- **Each step is heard.** Most instruments here answer a harder strike with half of what
  a piano does. Under a hand each unit is 0.4 dB on nearly all of them.

So a phrase with no strength written goes about 10 dB from its softest note to its
fullest and home again, where its tune climbs to the note it is going to. A tune that
stays where it is goes nowhere. What you do write is where the hand sets out from, and a
phrase that you write from soft to loud stays as it is.

## When it strikes

The line comes first, by 1.12 ms for each unit that it is struck harder. The rest is
rolled from low to high: 16 ms for two notes, 29 for three, 39 for five. A note is held
into the next one, and the last of a phrase is let go early.

One clock is bent for all parts. The tune leads, and where it rests for more than a bar
whoever plays on. The tempo pulls forward to the fullest note, the last beat of a phrase
takes a third longer, and the next phrase is in tempo at once. Over the last six beats
the piece slows down to 0.43 of its tempo, unless its own `tempo` falls there.

Where a drum plays, a loop, or a part that nobody performs, the beat stays even for
everybody. For an exact length, a recorded take beside it, or an end that fades out,
write `"bend": 0, "close": 0`: a slow piece comes out seconds longer than written.

## Asking for less, or for more

Each thing is a share of what was measured, from 0 to 2:

```json change
{ "parts": { "keys": { "performing": { "bend": 0.4, "length": 0 } } } }
```

|           |                                                                                                |
| --------- | ---------------------------------------------------------------------------------------------- |
| `amount`  | all of it at once: every share below is multiplied by this                                     |
| `contour` | how much harder the line is struck as it goes up                                               |
| `voice`   | how far the line stands over what is under it                                                  |
| `depth`   | how much louder a harder strike is, and how even the keys are. 0 leaves both to the instrument |
| `lead`    | how far ahead of its chord the line is struck                                                  |
| `spread`  | how far apart the notes of one chord lie                                                       |
| `length`  | how far a note is held over the next, or let go early                                          |
| `bend`    | how far a phrase bends in time                                                                 |
| `close`   | how far the piece slows at its end                                                             |

How far a phrase grows by itself is `"feel": { "shape": 0.5 }`, up to 1.

## What you still write

Leave out how hard each note is struck, `late` and `roll`: they come out twice. Write:

- **Rests.** Phrases are found by them.
- **Holes.** Eighths that run on evenly are a machine whoever plays them. Leave out two
  or three of eight, and not the same ones in the next bar.
- **A note held on purpose**, past the next chord, and the last chord until it has died
  away.
- **An accent or an echo**, with `@` on that note. Keep every other step small: from note
  to note of a tune pianists move by 4 of 127, and nine times in ten by less than 13.
  Only a pattern may jump, in the same place of every bar.
- **Where a section goes**: `"keys.dynamics": ["p", "ff"]`.
- **What is different when a tune comes back.** The same notes are played the same way.

The report says `one_touch` of a part whose notes are all heard about as loud, and with
a hand on it that is a tune that goes nowhere.

It writes no music and no pedal, and it is not chance: everything it does has a reason
that can be named.
