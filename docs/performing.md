# Performing a written part

A document says what notes a part plays. A player decides when each of them
lands and how hard. `src/headless/music/performing/` is that decision, as a
pure step between the notes a document wrote and the notes the engine strikes.
After it `src/headless/piece/depth.ts` hears how each key of its instrument
answers to a harder strike, and sees to it that what the player does is heard.
Together they are what `performing` in a piece asks for.

Nothing here is random. Every figure in it was measured from recorded
performances, taken from a published model of one, or chosen, and the tables
below say which.

## What a machine gives away

1. **Every note of a chord begins at the same instant.** No hand does that.
2. **Every note is as loud as every other.** A player leans on the note that
   carries the line, strikes it harder as the line climbs and softer as it
   comes home, and keeps what lies under it down.
3. **The tempo never moves.** A player leans into a phrase, holds its last
   beat, and slows a great deal at the end of a piece.
4. **Every note is held exactly as written.** A player holds some into the
   next note and lets most of them go early.
5. **A harder strike is hardly louder, and one key is louder than the next.**
   Those are the instrument's, and they hide the second: what a player means has
   to be heard.

The step does something about those five and nothing else. It never writes a
note that was not written, never drops one, never changes a pitch, and gives
the notes back in the order it was handed them.

## How a document asks

```json
{ "performing": true }
```

That is every part played by the hand its own sound says it is: a piano by a
pianist's two, a flute by one breath, a kit by nobody. A part can ask for its
own, and a name or a share can be set:

```json
{ "parts": { "keys": { "sound": "tines-over-felt", "performing": { "bend": 0.5 } } } }
```

`hand` names the hand: `piano`, `keys`, `strings`, `winds`, `guitar`, `plucked`
or `drums`. `solo` says whether one player plays the part or several do
([one voice](#one-voice-pieceone-voicets)). Everything else is a share from 0 to 2, where 1 is the
figure on this page, 0 is off and 2 is twice as far:

| Share     | Of what                                                                                                                                                 |
| --------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `amount`  | all the others at once                                                                                                                                  |
| `contour` | how much harder the line is struck as it goes up, and softer as it goes down                                                                            |
| `voice`   | how far it stands over what lies under it                                                                                                               |
| `depth`   | how much louder a harder strike is, and how even the keys are. 0 leaves both to the instrument, and over 1 it goes as much deeper as the instrument can |
| `lead`    | how far ahead of its chord the line is struck                                                                                                           |
| `spread`  | how far apart the notes of one chord lie                                                                                                                |
| `length`  | how far a note is held over the next, or let go early                                                                                                   |
| `bend`    | how far a phrase bends in time                                                                                                                          |
| `close`   | how far the piece slows at its end                                                                                                                      |

How far a phrase grows by itself is `shape` in the [feel](./pieces.md#feel) of
the part, as it is for a part that nobody performs. A part with a
[`range`](./pieces.md#range) says with that how much louder harder is, and its
`depth` is not used.

`"performing": false`, or nothing at all, leaves a part to its
[feel](./pieces.md#feel). That moves its notes a little in time and in strength
and lets a phrase grow, unless the document says otherwise. A part that a
machine is to play has `loose`, `touch` and `shape` at 0 in its `feel` as well:
then every note falls on its beat, as hard as it is written.

Where a part that nobody performs plays, the beat is even for everybody, unless
the role of that part is `drone`, `effect` or `texture`: nobody keeps time by
those.

Both hands of one player are one part, as two texts of its list. Only then is
it known which note is the tune while the other hand moves under it. A left
hand in a part of its own is another player with a line of its own.

## Whose hand plays

The `hand` of the document comes first: the one a part names, and else the one
the piece does. What a piece names plays all of it but the drums, so a kit, and a
part whose role is a drum, are played as if it named none. Where the document
names no hand, the sound says it:

1. **An instrument of the package**, by what it is, whatever its preset calls
   itself. The flutes of an organ are played from its keys. The list is
   `PLAYED_BY` in `src/headless/piece/whose-hand.ts`.
2. **A sound of a person's own**, by the family it was heard to be or was
   corrected to: a piano, an organ, strings, winds, brass, a voice, a guitar,
   what is plucked, a mallet, a bell. Strings whose name or tags say `pizzicato`
   or `harp` are plucked. A kit out of recordings is a kit whatever it is called.
3. **By whole words in its name and its tags**, where that leaves it open:
   `grand`, `bowed`, `cello`, `ukulele`, `vibraphone`.
4. What rings by itself once it is struck, by its role, is plucked. Everything
   else falls to `keys`, which does least.

A part whose role is a drum is a kit where its sound has no hand of its own. A
handpan has one, so as `percussion` it is plucked all the same, and the beat
bends with it. So has a recording that was heard to be a piano or is called one.
An instrument of the package that is not in that list has none, and is a kit
then whatever its preset is called.

What is asked for is multiplied by what that hand does, so `{"bend": 0.5}` is
half of what it bends, and a wind spreads no chord however much is asked for:

<!-- table: hands -->

| Hand      | `contour` | `voice` | `depth` | `lead` | `spread` | `length` | `bend` | `close` |
| --------- | --------- | ------- | ------- | ------ | -------- | -------- | ------ | ------- |
| `piano`   | 1         | 1       | 1       | 1      | 1        | 1        | 1      | 1       |
| `keys`    | 0.6       | 0.7     | 0.6     | 0.6    | 0.5      | 0.5      | 0.5    | 0.7     |
| `strings` | 0.5       | 1       | 0.6     | 1.2    | 1.6      | 1.4      | 1.2    | 1.2     |
| `winds`   | 0.8       | 0       | 0.6     | 0      | 0        | 1.2      | 1.3    | 1.2     |
| `guitar`  | 0.6       | 0.8     | 0.8     | 0.5    | 2        | 0.8      | 0.6    | 0.8     |
| `plucked` | 0.7       | 0.9     | 0.8     | 0.8    | 1.2      | 0.3      | 0.5    | 0.8     |
| `drums`   | 0         | 0       | 0       | 0      | 0        | 0        | 0      | 0       |

Only pianists were measured. **What every other hand takes of each is chosen**,
from how its instrument is played.

## What each number is, and where it comes from

The two sources of the figures are the Vienna 4x22 Piano Corpus (22 pianists,
four pieces, 88 performances, CC BY 4.0), which was measured here over 12,301
strokes, and published models.

### Which note carries

The highest note of a stroke carries the part, and in a bass the lowest, for as
long as it is written to be held. What is struck under it until then is no line
of its own. The corpus marks which notes of its four pieces are the melody, 515
of them. This rule finds 507 and takes four notes of the accompaniment for the
tune. The highest note of every stroke, whether another is held over it or not,
takes 139.

Chords of what is bowed, blown or sung
[go over into each other](./pieces.md#following-the-chords): what is left of one
is held on under the next, for longer than it is written. So the highest note of
each chord carries it, also where the line falls, and a voice that keeps its note
through two of them carries both. Nobody has listened to that yet.

### Touch (`touch.ts`)

Everything here is counted in units, 127 of them to a full strike, because that
is what a document writes a note's strength in and what the corpus was measured
in. 25 of them are a doubling of the speed of a piano's hammer
([Goebl and Bresin, 2003](https://iwk.mdw.ac.at/goebl/papers/Goebl-Bresin_JASA2003_reproAccuracy.pdf)).

| What                                       | Figure                                                                                                                           | Where from                                                                                                                                                             |
| ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The line is struck harder as it climbs     | 1.7 units a semitone, over two octaves at most                                                                                   | Vienna, fitted to the melodies, each time without one of the four. The one left out was followed at a correlation of 0.79, 0.77, 0.48 and 0.42                         |
| The same for a bass                        | 0.28 units a semitone                                                                                                            | Vienna: the notes under a melody are struck nearly as hard high up as low down                                                                                         |
| A quick leap                               | counts for 0.6 of itself, and for four semitones at most                                                                         | Vienna: the nearest of those tried. What counts whole is where the line is over a quarter of a bar to each side                                                        |
| What lies under the line                   | 14 units softer, and 0.28 more for each semitone further down                                                                    | Vienna                                                                                                                                                                 |
| It goes with the line                      | with what that is over a quarter of a bar to each side                                                                           | **Chosen.** Half a bar comes nearer to the corpus, by a tenth of a unit at a `shape` of 0.5 and by 0.7 at 1, but leaves the fullest note of a phrase without its chord |
| A phrase grows to its fullest and falls    | 8 units each way at a `shape` of 0.5, which a part has by itself, and 16 at 1                                                    | **Chosen.** Beside the climb the corpus asks for 3 to 5. It is more here, since a line that stays where it is has only this                                            |
| The first beat of a bar                    | nothing                                                                                                                          | Vienna: in the melodies it was half a unit softer than the other notes                                                                                                 |
| The line strays less than the rest         | 0.6 of what `touch` in the `feel` asks for                                                                                       | Vienna: a pianist who plays a piece again differs by 3 units in the melody, and by 4.5 over all notes                                                                  |
| A phrase that is written from soft to loud | has less of all this the further it goes, from 3 units on, and nothing where it goes 3 units further than all this would take it | **Chosen**                                                                                                                                                             |

What a document writes for a note is what the hand sets out from. What is added
to the line comes to nothing over the whole of a section, so the line is as loud
as it is written, but for what it takes to go on
[over the end of one](#over-the-end-of-a-section-onwardts). What lies under it
is struck softer, and nothing makes up for that. An accent that comes back in
every bar stays as it is, since it leads nowhere. Near a full strike and near
none less and less is added, so nothing runs into either.

A phrase that is written to grow or to fall is played as it is written only
where it goes further than the hand would take it, and that depends on its line.
In four bars it was from 16 of 127 on, from its first note to its last, for a
line that stays on one note, from 26 for one that goes over a fifth, from 36 for
one that goes over an octave, from 50 for the tune in the
[guide](../skills/make-music/references/performing.md) and from 60 for one that
climbs two octaves. One that goes less far has the hand's own on top of it.
Written to grow by 20, a line that falls by an octave has 10 between its softest
note and its fullest, and one that climbs two octaves has 57. Who wants it
otherwise writes more, or sets `contour` to 0. Then it was from 16 to 19 on for
each of these, and from 35 for the tune. What a move of `dynamics` says is laid
over what the hand does, however far it goes.

Struck by these rules from their notes alone, the four pieces lie this far from
a pianist, in units, each performance taken from its own middle and all four
pieces in the mean:

|                                             | All notes | The melody | What lies under it |
| ------------------------------------------- | --------- | ---------- | ------------------ |
| Every note alike                            | 14.1      | 9.8        | 12.1               |
| The hand, with a `shape` of 0.5 as it comes | 10.7      | 8.8        | 11.1               |
| The hand, with a `shape` of 1               | 12.5      | 11.2       | 12.8               |
| Another pianist                             | 10.1      | 7.4        | 10.7               |

The figures were fitted to these same four pieces, all of them for one piano.
How near the hand comes in a fifth was not measured.

### Depth (`piece/depth.ts`)

How much louder a harder strike is, is the instrument's business, and most of
those made here answer with little. Struck 54 units harder, 38 instruments and
presets of the package got between 1.5 and 13.4 dB louder, 6.6 in the middle.
The hammer of a piano gives 13 dB for that by its speed alone, and its felt gets
harder with it. So a phrase that a hand strikes from soft to full came out
nearly level.

And one key is louder than the next. Sixteen notes of the felt piano "Soft thud"
from A2 to A5, all struck alike, came out up to 12.6 dB apart, the low ones
loudest. Each gets softer in its own way too: struck 31 units softer, the D4
lost 4.9 dB and the E4 beside it 11.3. There a tune stands over its chord on one
note and sinks into it on the next. The felt piano is an uneven one: thirteen
keys over five octaves came out 12.9 dB apart in the middle of its presets. In
the middle of all 561 instruments and presets that answer to a strike it was
5.3.

A part that is performed is therefore heard first, without its effects: every
note that it plays or holds, once softly and once hard. Each is held for as long
as the notes of that part usually sound, which under a
[pedal](./pieces.md#the-sustain-pedal) is longer than their keys are held, and
for 0.8 seconds at most, since of two keys that are as loud in quick notes the
one that rings on is the louder where both are held. Where they all get softer
by the same, the one in the middle is struck ten times, from next to nothing to
full, and speaks for the others, each as much louder or softer as it was heard
to be. Where they do not, each is struck ten times. From that follows how hard a
note has to be struck to be as loud as its player means it, whatever its key
gives by itself. A pianist who knows the piano does the same.

| What                                                                        | Figure                                                                                                               | Where from                                                                                                                                        |
| --------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| A unit, where the whole line goes there                                     | 0.5 dB                                                                                                               | **Chosen**, so that one phrase goes as deep, and in steps as small, as the take of it that was liked best. The speed of a hammer alone gives 0.24 |
| A unit from one note to the next, and between the line and what is under it | 0.3 dB                                                                                                               | **Chosen**, with that one                                                                                                                         |
| Where the line is                                                           | what its notes come to over half a bar to each side                                                                  | **Chosen**                                                                                                                                        |
| A note that stands off the line                                             | counts in it for 12 units at most                                                                                    | Vienna: 98 of 100 notes of a melody lie within that of the notes around them                                                                      |
| The place where a line is fullest                                           | the middle of its notes, each counted for less the further it lies under the fullest, for a third as much at 8 units | **Chosen**                                                                                                                                        |
| A section that stays where another of its part goes up and down             | is counted from as far over its middle as that one, 1.35 times its middle at most                                    | Vienna: the fullest note of eight bars is within that in nine cases of ten                                                                        |
| The softest strike                                                          | 12, or a third of what the note is meant at where that is less                                                       | **Chosen**                                                                                                                                        |
| A bass                                                                      | half of the way                                                                                                      | **Chosen**: everything else stands on it                                                                                                          |
| An instrument with little between soft and full                             | is through all it has where a phrase goes down by 30 units                                                           | **Chosen**                                                                                                                                        |
| An instrument with less than 6 dB, such as an organ                         | is left as it answers                                                                                                | **Chosen**: it does not answer to how it is struck                                                                                                |
| Notes that get softer by the same                                           | to within 2 dB, from 127 to 38                                                                                       | **Chosen**                                                                                                                                        |

Each section is counted from where its line is fullest. There it is about as
loud as a usual note of that instrument that is struck as hard as it is meant,
and the other notes are as much softer as they are meant to be. So the fullest
note of a soft section is as soft as the instrument makes it, and the tune goes
as deep as that leaves room for: 10.4 dB from its softest note to its fullest on
the electric piano where nothing is marked, 9.1 at `mf`, 5.6 at `p` and 3.8 at
`pp`. By itself that instrument gives 2.9, 2.7, 2.2 and 1.6. No note under the
fullest is louder than a usual one that is struck as hard as it is meant, so an
instrument that goes deeper by itself keeps what it has.

A line that goes up and down comes out softer, all in all, than one that stays
where it is, though the two may be meant alike. That is why a section that stays
is counted from as far over its middle as another of its part that goes, and the
two are about as loud as each other. An accent is louder itself, and costs the
rest of its section half a dB. A pickup counts with the section it leads into.

`depth` is how far a part goes of the way there from what its instrument does by
itself, and that is also how far its keys are made even. More than 1 goes on
past it, as far as the instrument has it: the tune on that electric piano goes
10.4 dB at 1, 12.7 at 1.5 and 13.5 at 2.

This is what comes of it in the tune of a phrase of four bars for two hands,
which has no strength written. It is the one that `piece-depth.test.ts` plays.
Every note of it was heard by itself for 0.8 seconds, and each figure is the
middle of eight takes, each with a `seed` of its own:

|                                         | From its softest note to its fullest | Its largest step | Over the loudest note struck with it |
| --------------------------------------- | ------------------------------------ | ---------------- | ------------------------------------ |
| `tine-piano`, `"depth": 0`              | 2.9 dB                               | 1.1 dB           | 1.9 dB                               |
| The same, by a hand                     | 10.4 dB                              | 3.2 dB           | 4.0 dB                               |
| `felt-piano`, "Soft thud", `"depth": 0` | 6.5 dB                               | 3.8 dB           | 8.3 dB under                         |
| The same, by a hand                     | 10.7 dB                              | 3.4 dB           | 3.0 dB                               |
| `tines-over-felt`, `"depth": 0`         | 4.4 dB                               | 2.2 dB           | 0.9 dB                               |
| The same, by a hand                     | 10.1 dB                              | 3.1 dB           | 3.6 dB                               |

Those sixteen notes come out up to 5.0 dB apart then, and 4.2 where they are
soft. What is left lies in keys that have no more to give: a high one that is
struck as hard as it goes, and a low one that gets no softer.

What it does not do:

- A section that is marked `p` comes out softer than one with no mark by about
  two thirds of what the instrument makes of it by itself: 3.7 dB on that
  electric piano, and not 5.7. Its line goes deeper than the instrument's own,
  and starts from as high up.
- Where a felt piano plays both hands and dies away, little of it is heard. Its
  low keys are 10 dB and more louder than its high ones and hardly get softer.
  From `p` to `ppp` over eight bars, the second four were 5 to 10 dB softer than
  the first where the tune was alone, and 1 to 3 dB with the left hand under it.
- A note is heard within its line and not by itself: it has 0.3 dB of each unit
  of its own, and 0.2 of each that the line has around it. So of two strokes on
  one key, the one that is meant a little harder can come out a little softer,
  where the line lies lower there. In a plain phrase that came to half a dB.
- It does nothing for a kit, for a recording that is played as it is, for what
  grows while it is held (a pad, a bow), for a part that strikes all of its
  notes exactly alike, whatever its keys are, and for a part that nobody
  performs.

What a report and a picture tell is how hard the player strikes, and not what
the instrument is given for it.

### Over the end of a section (`onward.ts`)

A phrase ends with its section. Its line may go on, and then so does how hard it
is struck and how loud that is to be.

Each section has a place of its own that both are counted from: how hard a note
is struck, from what is asked of the line in the middle of the section, and how
loud it is to be, from where the line is fullest. Two sections that follow each
other have two such places. With nothing else, a line that goes on from the one
into the other would jump where they meet, though nothing in it does, and a part
that is written to grow through both would fall back and grow again.

So what a line is counted from steps over that bar line by no more than the line
itself does there, and never the other way. The rest of what lies between the
two places goes evenly, from the one to the other. Where the line itself steps
as far as that, each section is as if it stood alone. Nothing goes on over a
section in which the part does nothing. Where a piece goes round, its last
section meets its first. A pickup is played with the section it leads into, each
time that comes: how hard it is struck, how far its line is ahead and how long it
is held. What it is written over is played as it is without one. All of this is
**chosen**.

This is how much louder the first bar of a section came out than the last bar
before it, for a tune in quarters that stays about where it is and is written to
grow from 45 to 110, or to fall as far. Every note was heard by itself:

| Sections of           | `tine-piano`, each alone | As it is                  | `felt-piano`, each alone | As it is            |
| --------------------- | ------------------------ | ------------------------- | ------------------------ | ------------------- |
| 4 and 4 bars          | 6.6 dB under             | 0.5 dB over               | 3.4 dB under             | 3.0 dB over         |
| 4 and 12 bars         | 4.5 dB under             | 0.3 dB under              | 4.7 dB under             | 1.2 dB over         |
| 12 and 4 bars         | 4.6 dB under             | 0.5 dB under              | 3.1 dB under             | 0.1 dB over         |
| 4, 4 and 4 bars       | 5.7 and 3.7 dB under     | 0.3 dB under, 0.4 dB over | 0.9 and 2.3 dB under     | 2.1 and 1.2 dB over |
| 4 and 4 bars, falling | 6.6 dB over              | 0.3 dB under              | 3.3 dB over              | 2.8 dB under        |

And this is how far the hand lies from a pianist where the same four pieces are
cut into sections of four bars, in units, with a `shape` of 0.5. A cut is a bar
line between two of them:

|                         | All notes | The melody | Its step over a cut | From the bar before a cut to the bar after it |
| ----------------------- | --------- | ---------- | ------------------- | --------------------------------------------- |
| Not cut                 | 10.7      | 8.8        |                     |                                               |
| Cut, each section alone | 11.0      | 9.0        | 8.0                 | 7.8                                           |
| Cut, as it is           | 10.9      | 8.9        | 7.1                 | 6.8                                           |

What it costs is that a section is not quite as loud any more as it is written.
In those pieces, cut every two, four or eight bars, that came to 1.5 units at
most. No note is made louder by it than its instrument makes it for how hard it
is meant.

### Timing (`timing.ts`)

| What                       | Figure                                                                                                                                        | Where from                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| -------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The line comes first       | 1.12 ms per unit it stands over the rest, +1.3 ms, up to 36 units                                                                             | Vienna, fitted over the 12,301 strokes: `lead_ms = 1.12 × units + 1.3` (r² 0.23); median lead 20.8 ms. Past 35 units it grows no more                                                                                                                                                                                                                                                                                                                                     |
| A chord is spread          | 16, 29, 35, 39 ms for 2, 3, 4, 5+ notes, the line among them                                                                                  | Vienna, by the count of notes in the stroke. It is what a stroke aims at: what the line is ahead is taken off it                                                                                                                                                                                                                                                                                                                                                          |
| No note is moved further   | than four tenths of the way to the next stroke of its part, in whichever section that is                                                      | **Chosen**, so that no stroke reaches into the next one                                                                                                                                                                                                                                                                                                                                                                                                                   |
| A chord is struck          | within six tenths of what its instrument takes for one, where that has an end: 60 ms on `bent-blade`, 50 on `pedal-steel`, 30 on `chord-harp` | The time is the instrument's own. Six tenths of it is **chosen**                                                                                                                                                                                                                                                                                                                                                                                                          |
| Held into the next note    | 50 ms, and nothing where its `hold` is under 1, its instrument joins held keys, or there is [one voice](#one-voice-pieceone-voicets)          | Vienna: 35% of abutting melody notes held on, median +53 ms                                                                                                                                                                                                                                                                                                                                                                                                               |
| Let go early               | to 0.55 of what was written where a foot holds the note, to 0.82 where none does                                                              | Vienna measured 0.5–0.6 over whole performances, which is the pedal doing it: the hand leaves the key and the string rings on. So 0.55 is that figure. The 0.82 where no foot holds the note is **chosen**: the releases that were counted are of notes played with a pedal in use, and were not told apart by whether the dampers were down, so nothing is measured of this one. Shortening as far with nothing to hold the sound leaves holes, so there it is kept mild |
| And no sooner              | than half a second before the end that is written                                                                                             | Vienna: the key went up a median 0.42 s before the end of a note written to sound 0.7 to 1.2 s, and 0.46 s before that of one of 1.2 to 2 s and of one of 2 to 3 s alike. In three quarters of them it was 0.53, 0.65 and 0.65 s at most. Longer notes were too few to go by, 236 of 43,083                                                                                                                                                                               |
| A foot holds a note        | where the pedal is nine tenths of the way down or more, from when the key goes up until 30 ms before the end that is written                  | **Chosen**                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| The last stroke of a piece | as long as it is written                                                                                                                      | Vienna: with the pedal it sounded for 0.94 to 3.17 times what is written, in the middle of the 22 performances of each piece                                                                                                                                                                                                                                                                                                                                              |

How early the last note of a phrase is let go goes with the `length` of the
hand, and so does the half second. A bow, at 1.4, keeps three quarters of what is
written, and of a chord of sixteen seconds all but 0.7. `"length": 0` holds the
note to its end, and every other one as long as it is written. A quarter of it is
left however much is asked for, which is **chosen** too, so that a note stays one.
No share goes under 0, so notes that are to be shorter than they are written take a `hold`
under 1 where they are played, as in `{"notes": "C4 E4", "hold": 0.5}`. A hand holds
none of those into the next one, however soon that comes: it lets go of each a
little before its end, as of the last of a phrase.

A few instruments make something else of their keys than one strike for each.
`src/headless/piece/voices.ts` says which. On three of them a key that comes too
late for a chord is no part of it: `pedal-steel` picks no string for it and bends
one that is held, `bent-blade` slides to it from another note of the chord, and
`chord-harp` sweeps the whole chord again.

Some take a key that is still held together with the next one. The basses of one
voice, `acid-bass`, `fm-bass`, `ladder-bass` and `sub-bass`, slide from the one
to the other. So do `pedal-steel` where its `range` is over 0, `hand-horn` where
its `play` is Solo and `ember` where its `voiceMode` is Legato, and not all of
them strike anything then. `chord-harp` plucks the strings of both. On these a
hand ends each note as the next one begins, so that each is struck by itself.
What the document holds over others, such as a chord under a tune or a string of
a strum, goes on over them as it is written. It ends just before what is struck
where it is written to end, so no key of a chord is still down as the next chord
begins. A `hold` is not struck by a hand. It ends with its section, and what
comes next can be struck a few milliseconds before that.

A key that is written twice in one stroke, for the tune and for the chord under
it, goes down once: with the line where that is its note, and else with the first
of the two.

What comes of the spread, on a felt piano with nothing that strays: two, three,
four and five notes alone lie over 18, 24, 30 and 34 ms. Under a tune that is
struck with them they lie over 3, 9, 13 and 14 ms, and the whole stroke with its
tune over 26, 31, 35 and 35 ms.

### One voice (`piece/one-voice.ts`)

A reed, a horn, a singer and one bow sound one note at a time. Recordings of them do
not by themselves: each rings on for as long as its instrument takes to let go, and
the hand holds it a little into the next. So where the hand `winds` or `strings` is
one player and what it plays was recorded, a note ends where the next one is struck.
Each takes its own time to go from there, until it is 60 dB down:

- **0.15 seconds**, where the recording that comes next comes up soon.
- **0.7 seconds**, where that comes up slowly: where it needs more than 0.24 seconds from
  where it is heard until it is at its full level. A recording that is heard soon after it
  begins and swells from there on does not come up slowly. It is as long as that also where
  the instrument itself lets go sooner.
- **0.15 seconds and five times the gap**, for one that is let go before the next is
  struck. It is hidden under the next one as soon as one is that ends there.
- **As long as its instrument has it**, for one that is gone by then anyway, before a
  rest and at the end.

Where the piece itself says how long the notes of the part ring on, with a `release` in
its `params` or in `moves`, that stands for all of them. They still end where the next
one is struck. Where the file of an instrument says that some of its notes end others,
those go as it says.

One instrument plays all that is struck, so recordings that are taken in turn go round
there as they do where several play. Its `release` is moved for that: right before a note
ends it is set to what that note takes, and once that is gone it is set back
(`piece/letting-go.ts`). Such a move takes along all that rings. So a chord that still
rings while a note after it is let go is played by an instrument beside that one, as a note
under a line is, and recordings that are taken in turn are counted by themselves in it. A
note of it that is tied to the next one goes over into that as it does elsewhere.

They are counted by themselves as well in what plays a note that is tied to the one before
it, and one that is so short that it is begun where its recording is under way. That is so
where several play too, but here more notes are that short, since each ends sooner. So
with two or three recordings in turn, one of them comes twice in a row more often among
short notes. In a line of 13 with grace notes, on an instrument with two recordings of each
key, 10 come to a key that was played before. 4 of them have the same recording as that
time, and 1 with several players.

Who is one player:

- **The hand `winds`** is, a voice among them, but for a choir and for a recording
  whose name or tags say that several play in it: `section`, `ensemble`, `quartet`. A
  name that is of several says so too: `Horns`, `Woodwinds`, `Orchestra`.
- **The hand `strings`** is where they say `solo`. A cello and a section of cellos can
  have the same name, so where nothing is said they are several.
- **What the document says comes first**: `"solo": true` or `"solo": false` in the
  `performing` of the part. With any other hand it does nothing.

A take of a piece can be kept from when several played such a part: an earlier version made
it, or the recording did not say `solo` yet. The piece is then made again, once. Every
other piece is still answered with the take that is there (`knownBy` in
`tools/make-music.ts`). A bank of a game that has such a piece is told it as well
(`contentOf` in `game/piece-source.ts`).

These are left as they are:

- Notes that are struck on one beat, and the strings of a strum, which are one stroke.
- A note that is written to be held for more than one and a half times as long as it takes
  for the next of its line to come.
- A note of a part that plays two lines at once, for as long as it is written to last,
  whatever the other line begins meanwhile. A tune over a held note does not end it.
- A part that a foot has ring on, and one that plays the chords of its section.
- The instruments of the package, of which each has its own way with keys that come one
  after another.

This was measured on a line of 17 notes at 84 beats a minute, for each of its joins:
for how long both notes are heard, each within 12 dB of what it is by itself, how far the
sound goes over the louder of the two, and how far under the softer. The first figure is
the middle one of the 16, the second the furthest.

| Recordings of | Several players                                        | One player                                           |
| ------------- | ------------------------------------------------------ | ---------------------------------------------------- |
| a clarinet    | 213 and 235 ms, 2.2 and 4.8 dB over, 0.8 and 4.4 under | 35 and 50 ms, 0.5 and 1.7 dB over, 2.6 and 6.3 under |
| a flute       | 215 and 255 ms, 3.8 and 6.1 dB over, 3.1 and 4.1 under | 53 and 65 ms, 1.3 and 4.5 dB over, 3.4 and 6.1 under |
| a horn        | 203 and 220 ms, 2.6 and 5.8 dB over, 0.3 and 1.6 under | 35 and 40 ms, 0.9 and 3.2 dB over, 2.5 and 4.3 under |
| a violin      | 248 and 270 ms, 4.0 and 8.7 dB over, 0.5 and 3.2 under | 40 and 65 ms, 2.3 and 8.0 dB over, 2.8 and 4.5 under |

The 0.15 seconds are **chosen** from that: with less the sound dips further between two
notes, and with a quarter of a second both are heard for up to 80 ms. The flute and the
violin were recorded with a vibrato of several dB, which is in their figures. The deepest
dips are between notes a step or half a step apart, whose tones meet out of phase.

What comes up slowly was measured on tones that were made for it and take half a second to
come up evenly, on the same line, and on the soft recordings of the violin, on 8 notes at
60 beats a minute:

| What comes up slowly | Several players                                        | One player                                             |
| -------------------- | ------------------------------------------------------ | ------------------------------------------------------ |
| those tones          | 173 and 200 ms, 1.0 and 4.4 dB over, 4.0 and 8.0 under | 178 and 230 ms, 0.6 and 4.0 dB over, 4.0 and 8.0 under |
| the soft violin      | 275 and 355 ms, 2.9 and 6.6 dB over, 1.2 and 4.4 under | 200 and 265 ms, 1.4 and 6.6 dB over, 2.0 and 5.0 under |

A shallow dip and a short time together cannot both be had there: a tone that rises evenly
for half a second is itself between 12 and 3 dB under its level for 0.23 seconds. So the
0.7 seconds are **chosen** for a dip about as deep as with several players. With 0.15
seconds the dips of those tones would be 7.2 and 9.5 dB and with half a second 4.9 and
9.0, and with 0.8 both would be heard for 195 and 250 ms. On the 8 notes the deepest dip
of those tones is 9.1 dB, and 7.2 with several players.

The 0.24 seconds are **chosen** between the clarinet's slowest recording on that line, with
0.23, which is within 3 dB of its level 40 ms after it is heard, and the quickest of those
tones. A library does not know how a recording rises between its start and its full level,
so this is not always right. Of 81 recordings of a clarinet, a flute, a horn, a violin and
a section of cellos 13 count as slow. Of these 9 are still more than 3 dB under their level
75 ms after they are heard, and of the 68 others 6 are. A tone that rises evenly for a
quarter of a second does not count as slow, and leaves dips of 6.2 and 10.4 dB.

### The clock (`bend.ts`)

The tempo is bent by points the piece's timeline draws straight lines between,
so the notes, the moves, the recordings and the picture's bars all follow one
clock. There is one for the whole piece, since parts that each bend time by
themselves drift apart.

**Who leads.** The voice or the lead. Where it rests for more than a bar, those
who go with it, then a pad, and a bass at last. A drone, an effect and a texture
never lead. A part whose `bend` is 0 leads nobody and goes with the others.

**Who keeps time.** A kit, and a part that nobody performs, from one of its
strokes to the next wherever these lie no more than a bar apart. With the role
`drone`, `effect` or `texture` neither of them does: a crackle bends with
everybody else. A loop keeps time in the whole of its section, whatever its role
is. Nothing is bent there for anybody, because a band does not slow down over
its drummer.

| What                                  | Figure                                                                                                                  | Where from                                                                                                                                          |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| A phrase pulls forward to its fullest | ±6%, from nothing in a phrase of one bar to all of it in one of four                                                    | Vienna: ±12% over a fixed four-bar window, halved because listeners prefer about 40% of the measured amount                                         |
| The beat a phrase ends on             | down to 1/1.326 of the tempo at its very end, from nothing in a phrase of one bar to all of it in one of two and a half | Vienna, at rests (n=68), where the whole of that beat was 32.6% longer. At the end of two bars it was held two thirds as long as at the end of four |
| The next phrase                       | in tempo at once                                                                                                        | Vienna: in two of the four pieces its first half beat was already 7% quicker than usual. The other two say less                                     |
| The end of a piece                    | to 0.43 of the tempo over six beats, and three eighths of the piece at most                                             | Friberg & Sundberg's final ritardando, `v(x) = [1 + (vEnd^q − 1)x]^(1/q)`, q = 2.8–3 (r² 0.98)                                                      |
| Where it stops                        | half a beat after the last note is struck. What is held after that is held in tempo                                     | **Chosen**                                                                                                                                          |
| The rails                             | never under 0.4, never over 1.45 of the written tempo                                                                   | **Chosen**, so that a bend cannot make a piece unplayable                                                                                           |

The tempo falls in a straight line over that last beat, so the beat comes to
less than what was measured of it. It takes about 1.22 times as long as it is
written after a phrase of four bars, 1.20 after three and 1.12 after two, and
after one bar it is not held at all. A `bend` of 0.5 makes it 1.11 after four
bars, and one of 2 makes it 1.43.

A piece does not slow at its end where somebody keeps time there, where it goes
round, or where its own `tempo` falls there. In that case nothing is taken off
what is written. The music of a game goes round, also where its piece has no
`"loop"`, so nobody slows down for its end. A [sting](./game-audio.md#stings) is
played once, and slows down as its piece does.

Set beside the same 88 performances, each half beat is this far from as long as
a pianist makes it, in percent, in the mean of the four pieces. In the quickest
of them it is each beat:

|                 | The whole piece | Without its last two bars |
| --------------- | --------------- | ------------------------- |
| An even beat    | 19.9            | 17.3                      |
| This clock      | 17.7            | 16.2                      |
| Another pianist | 13.1            | 12.7                      |

So it goes a third of the way from an even beat to a pianist, and a quarter of
it where the end of the piece is left out. Pianists agree with each other on
much that no rule here knows.

## What it does not do

- It does not touch the strokes of a kit. What a drummer's hands do is already
  in `feel`.
- It writes no pedal, no filter and no automation. Those are the piece's. It
  does ask where the foot is, because a hand that knows a foot will hold the
  sound lets a key go sooner.
- It plays the same notes in the same way each time they come, but for what the
  `feel` lets them stray and for how a line goes on from the section before them
  and into the one after. What is different when a tune returns is for whoever
  writes it.
- It knows nothing of harmony. A note that rubs is struck like one that does
  not.
- It does not know which part of a piece has the tune. Each part has a line of
  its own, so broken chords that accompany a tune in another part are struck
  harder as they climb, as a tune is: on a felt piano the highest of eight came
  out 5 dB louder than the lowest. A `contour` of 0 takes that away from such a
  part. It strikes them nearly alike then: the document says which stand out.
- Where both hands stand in one part, the highest note is taken for the tune,
  also where the left hand has it. A tune down there leads once it is written
  much harder than what lies over it, or has a part of its own.
- In 6/8, which is counted as three beats, pianists make every third eighth 15
  to 25% longer. It does not.
- A chord that the left hand strikes while the tune of the same part rests
  counts as the tune, and each string of a strum that is written out is a stroke
  of its own.

## What has been checked, and where

- In Node under Vitest: `music-performing.test.ts` holds the timing, the hands,
  whose table on this page it compares with the code, and what is read of a
  document, `music-performing-timing.test.ts` the timing over the end of a
  section and on an instrument with ways of its own,
  `music-performing-touch.test.ts` the touch,
  `music-performing-onward.test.ts` what goes on over the end of a section,
  `music-performing-bend.test.ts` the clock, `piece-depth.test.ts` the depth and
  `piece-whose-hand.test.ts` whose hand plays. `piece-performing.test.ts` and
  the three beside it, `-timing`, `-touch` and `-clock`, hold them in whole
  pieces. `piece-one-voice.test.ts` holds who has one voice and where its notes
  end, and `piece-one-voice-render.test.ts` how long two of them are heard at once.
- `piece-performing-heard.test.ts` renders a chord by the hand of each instrument
  of the package that has one, as it comes and with a `spread` of 2, and finds
  every note of it, none more than 12 dB softer than where all are struck at one
  instant. On each instrument that joins what is held it finds every note of a
  line struck as it is where no two of them touch.
- The figures were measured with scripts over the Vienna corpus on one machine,
  and so were both tables of how near it comes. The corpus is not in this
  repository and neither are the scripts: a performance recording does not
  belong in a package.
- How deep a part goes was set beside one phrase of six bars for an electric
  piano, in the take of it that was liked best of eight. **Nobody has listened
  yet to what the code makes of that phrase, to the clock on this page, to the
  hand of any instrument without keys, or to a whole piece.**
