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

That sound is a clean electric piano that opens up where it is struck harder, with a felt piano quietly under it. Any other that answers to a hand will do.

Both hands of one player are one part, as two texts of its list: so it is known which note is the tune. A left hand in a part of its own is another player. Give that one a lower `level` and `"feel": { "late": 18 }`. A sound in unison is a second part with the same text and hand, at a lower `level`, and with `loose` and `touch` at 0 in both.

Whose hand it is comes from the sound: its instrument, or for a recording what it was heard to be, its name and its tags. `"performing": "piano"` names one for all but the drums (`keys`, `strings`, `winds`, `guitar`, `plucked`, `drums`), and `false` leaves a part to its `feel`, which still strays and lets a phrase grow. A machine needs `loose`, `touch` and `shape` at 0 there as well.

## How hard it strikes

- **The line** is the highest note of a stroke for as long as it is held, and in a bass the lowest. It is struck harder as it climbs, by 1.7 of 127 for each semitone, and fuller in the middle of its phrase. A quick leap counts for less.
- **What is under it** is struck 14 softer, and a little more the lower it lies.
- **Each step is heard**: one of 127 is a third of a dB on a piano and a quarter on most others, about twice what they give by themselves.

So a tune that climbs to the note it is going to, with no strength written, goes about 10 dB from its softest note to its fullest on a piano, 6 to 8 on most others and 2 to 3 in a bass. One that stays where it is goes about two thirds as far.

What you do write is where the hand sets out from. A phrase that you write to grow by 50 of 127 stays as it is. One that grows by less can be levelled by what the hand adds: write more, or set `contour` to 0.

## When it strikes

The line comes first, by 1.12 ms for each unit it is struck harder. The rest follows within 18 to 35 ms, rolled low to high. A note is held into the next, but not where held keys slide, and the last of a phrase is let go up to half a second early (by a bow 0.7): after three quarters by a bow, four fifths by a hand, and just over half where a full `pedal` holds it. `"length": 0` holds both as written.

One clock is bent for all parts. The tune leads, and where it rests for more than a bar whoever plays on. The tempo pulls forward to the fullest note, the last beat of a phrase takes a fifth longer, and the next phrase is in tempo at once. Over the last six beats the piece slows down to 0.43 of its tempo, unless its own `tempo` falls there.

A loop keeps the beat even for everybody. So does a drum, or a part that nobody performs, but for a `drone`, an `effect` and a `texture`. For an exact length, a recorded take beside it, or an end that fades out, write `"bend": 0, "close": 0`: a slow piece comes out seconds longer than written.

## Asking for less, or for more

Each thing is a share of what was measured, from 0 to 2:

```json change
{ "parts": { "keys": { "performing": { "bend": 0.4, "length": 0 } } } }
```

|           |                                                               |
| --------- | ------------------------------------------------------------- |
| `amount`  | all of it at once: every share below is multiplied by this    |
| `contour` | how much harder the line is struck as it goes up              |
| `voice`   | how far the line stands over what is under it                 |
| `depth`   | how much louder a harder strike is, and how even the keys are |
| `lead`    | how far ahead of its chord the line is struck                 |
| `spread`  | how far apart the notes of one chord lie                      |
| `length`  | how far a note is held over the next, or let go early         |
| `bend`    | how far a phrase bends in time                                |
| `close`   | how far the piece slows at its end                            |

With `depth` at 0 both are as the instrument has them, and so they are where a part has a `range`. How far a phrase grows by itself is `"feel": { "shape": 0.5 }`, up to 1.

## What you still write

Leave out `roll` and how hard each note is struck: the hand adds its own. Write:

- **Rests.** Phrases are found by them.
- **Holes.** Eighths that run on evenly are a machine whoever plays them. Leave out two or three of eight, and not the same ones in the next bar. Over a drum machine it is the other way round: one figure of one or two bars repeats to the end ([grooves](grooves.md)), and what changes is the layers ([layers](layers.md)), the filter and the hook.
- **A note held on purpose**, past the next chord, and the last chord until it has died away.
- **An accent or an echo**, with `@` on that note. Keep every other step small: from note to note of a tune pianists move by 4 of 127, and nine times in ten by less than 13. Only a pattern may jump, in the same place of every bar.
- **Where a section goes**: `"keys.dynamics": ["p", "ff"]`.
- **What is different when a tune comes back.** The same notes are played nearly the same way.

The report says `one_touch` of a part that strikes all of its notes about as hard. With a hand on it that is a tune that stays where it is, and never a bass.

It writes no music and no [pedal](pedal.md), and nothing that it does is left to chance.
