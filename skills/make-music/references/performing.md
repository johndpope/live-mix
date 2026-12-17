# Performing

Written notes are exact and no player is: `performing` puts back what a hand does, from figures measured of real players.

Set it on the piece and every part gets it. Beside a drum machine it goes on each part that a hand plays, the bass too, and not on the machine:

```json piece
{
  "title": "Two hands",
  "tempo": 60,
  "performing": true,
  "parts": { "keys": { "sound": "felt-piano" } },
  "sections": {
    "A": {
      "bars": 4,
      "play": {
        "keys": "[C3 G3 E4]:2 [C3 G3 G4]:2 | [A2 E3 A4]:2 [A2 E3 G4]:2 | [F2 C3 F4]:2 [F2 C3 E4]:2 | [G2 D3 D4]:3 r:1"
      }
    }
  },
  "form": "A"
}
```

Whose hand it is comes from the sound: a piano is played with two hands and a
pedal, a section of strings with many bows, a wind with one breath, a kit by
somebody keeping time for everyone else. Each does a different amount.

## What it does to a chord

It reads which note of a part carries the line, the top note in a right hand
and the bottom one in a bass, and then:

- **The line goes down first** and the rest follow it. How far behind depends
  on how much harder the line is struck: a melody struck no harder than its
  chord does not lead it at all. Measured over 12,301 chords of 88 recorded
  performances, 1.12 ms for each velocity unit it stands over the rest, which
  comes to about 20 ms where a hand leans fully.
- **The chord is rolled**, wider the more notes it has: 16 ms for two notes,
  29 for three, 35 for four, 39 for five.
- **The hand leans on the line**, by up to 16.7 velocity units of 127, and
  hardest where the phrase is full. At the
  quiet edges of a phrase it hardly leans, and on a few chords the line comes
  out under what is beneath it. That is measured too. A line raised by the same
  amount on every chord is one of the things that gives a machine away.
- **A note is held into the next** inside a phrase, and let go early at the end
  of one: to about four fifths of its written length, and to little over half
  of it where the part has a `pedal`, since the foot then holds what the hand
  lets go.

Nothing is ever struck harder than you wrote it. The line keeps the loudness
the document asked for and the rest stand under it.

## What it does to time

One clock for the whole piece, made of the phrases of every part together, so
the parts stay with each other. Inside a phrase the tempo pulls forward towards
the note the phrase is going to and gives it back at the end; the last beat of
a phrase takes a third longer; and at the very end the piece comes to a stop
over its last six beats, down to 0.43 of its tempo, on the curve that was
fitted to measured ritardandi.

## Asking for less, or for more

Each thing is a share, where 1 is as far as a player goes. Write only what you
want to move:

```json change
{ "parts": { "keys": { "performing": { "bend": 0.4, "length": 0 } } } }
```

|           |                                                            |
| --------- | ---------------------------------------------------------- |
| `amount`  | all of it at once; every share below is multiplied by this |
| `lead`    | how far ahead of its chord the line is struck              |
| `spread`  | how far apart the notes of one chord lie                   |
| `voice`   | how far the line stands over what is under it              |
| `bend`    | how far a phrase bends in time                             |
| `close`   | how far the piece slows at its end                         |
| `length`  | how far a note is held over the next, or let go early      |
| `contour` | how far a line struck low sounds under one struck high     |

`"performing": "piano"` plays a part by hand whatever its sound is, and
`false` leaves it exactly as written. A hand's own shares are the starting
point: `strings` spreads widest and bends most, `winds` has no chord to spread
at all, `drums` is left alone so it can keep time.

## What you no longer write by hand

With `performing` on, do not also write the hand into the notes. Leave out the
left hand's `late`, its `roll`, and the loudness on each note of a chord: they
are added to what the performing does and come out twice. Keep writing:

- **The rests.** Phrases are found by them, and everything here is built on
  where a phrase begins and ends.
- **How hard a phrase is struck**, and a section.
- **The holes.** Eighths that run on evenly are a machine however they are
  performed. Leave two or three of eight out, and not the same ones next bar.
- **A note held on purpose**, past the next chord. Those are left alone.

## How far it grows is yours

A hand lets a phrase rise and fall a little and makes nothing grow. Where no strength
is written, the hardest notes of a part come to about one and a half times its softest,
and the report says `one_touch`. Of 44 performances that were measured the most even had
1.6, the middle one 2 and the widest 2.9. So write one line for each phrase: soft where
it begins, up to the note it is going to, and home.

```json change
{
  "sections": {
    "A": {
      "play": {
        "keys": "[C3 G3 E4]:2@48 [C3 G3 G4]:2@58 | [A2 E3 A4]:2@68 [A2 E3 G4]:2@78 | [F2 C3 F4]:2@88 [F2 C3 E4]:2@80 | [G2 D3 D4]:3@66 r:1"
      }
    }
  }
}
```

Keep its steps small. From one note of a melody to the next those pianists moved by about
4 of 127, and nine times in ten by no more than 13. A line that jumps by 20 at every note
is no hand's. Only a pattern may jump: a short note that falls away under the long one
before it, in the same place of every bar.

A section grows with a move, `"keys.dynamics": ["p", "ff"]`, on top of what its notes say.

## What it will not do

It does not write the music. A piece with nothing happening in it is a piece
with nothing happening in it, played by a hand. It does not touch the pedal: [pedal](pedal.md).
And it is not chance: everything it does happens for a reason that can be named,
because a stray in time is heard as sloppy playing and never as a performance.
