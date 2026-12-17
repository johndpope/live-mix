# Performing a written part

A document says what notes a part plays. A player decides when each of them
lands and how hard. `src/headless/music/performing/` is that decision, as a
pure step between the notes a document wrote and the notes the engine strikes.
It is what `performing` in a piece asks for.

Nothing here is random. Every figure in it was measured from recorded
performances or taken from a published model of one, and each is named below
with where it comes from. A number nobody has measured is marked as such.

## What a machine gives away

Four things, in the order they are audible:

1. **Every note of a chord begins at the same instant.** No hand does that.
2. **Every note of a chord is as loud as every other.** A player leans on the
   note that carries the line and holds the rest under it.
3. **The tempo never moves.** A player leans into a phrase, slows at its end
   and slows a great deal at the end of a piece.
4. **Every note is held exactly as written.** A player holds some into the
   next note and lets most of them go early.

The step below does those four, and nothing else. It never writes a note that
was not written, never drops one, never changes a pitch, and gives the notes
back in the order it was handed them.

## How a document asks

```json
{ "performing": true }
```

That is every part played by the hand its own sound says it is: a piano sound
by a piano's two hands, a flute by one breath, a kit by nobody, though the
clock bends for the kit as well. A part can ask for its own, and a name or a
share can be set:

```json
{ "parts": { "keys": { "sound": "felt-piano", "performing": { "bend": 0.5 } } } }
```

The eight shares are `amount` (all of it), `lead`, `spread`, `voice`, `bend`,
`close`, `length` and `contour`. Each is a share of what was measured: 1 is
the measured figure, 0 is off, 2 is twice as far as any player went. `hand`
names the hand (`piano`, `keys`, `strings`, `winds`, `guitar`, `plucked`,
`drums`); where none is named, the part's sound says which. A share is
multiplied by what that hand does, so `{"bend": 0.5}` is half of what that
hand bends, and a wind spreads no chord however much is asked for
(`hands.ts`).

`"performing": false`, or nothing at all, leaves a part exactly as written.

## What each number is, and where it comes from

The two sources of the figures are the Vienna 4x22 Piano Corpus (22 pianists,
four pieces, 88 performances, CC BY 4.0), which was measured here over 12,301
strokes, and published models. Nothing was heard: every figure below was read
off the data or off the paper.

### Touch (`touch.ts`)

Everything here is counted in velocity units, 127 of them to a full strike,
because that is what a document writes a note's `gain` in and what the corpus
was measured in. How many decibels a unit is worth is the instrument's
business: one made from recordings of a real piano is struck with
`(velocity / 127)` to the power 1.5, so 16.7 units over the middle of its
range is about 3 dB of it, and on a real grand the same difference was 5.8 dB.

| What                    | Figure                                                    | Where from                                                                                          |
| ----------------------- | --------------------------------------------------------- | --------------------------------------------------------------------------------------------------- |
| The line over the rest  | up to 16.7 units, by how full the phrase                  | Vienna: the melody stood +16.7 velocity units over the rest on average; middle half 10.5–22.5       |
| The line under the rest | −2 units at its quietest                                  | Vienna: 2–16% of chords have the melody _quieter_ than the rest                                     |
| The note next to it     | −4 units                                                  | **Not measured.** Chosen so the voice under the line is not the loudest of what is left             |
| A line carried low      | ×0.794 of the velocity to the octave, two octaves at most | The KTH rule "High Loud", 3 dB to the octave, over the line across strokes and not within one chord |

Every term is a cut. Nothing is ever struck harder than the document wrote it,
so a chord already written at the top of the range leans exactly as far as the
same chord written low, and nothing is pushed into the ceiling.

### Timing (`timing.ts`)

| What                    | Figure                                                                         | Where from                                                                                                                                                                                                                          |
| ----------------------- | ------------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The line comes first    | 1.12 ms per unit it stands over the rest, +1.3 ms                              | Vienna, fitted over the 12,301 strokes: `lead_ms = 1.12 × velocity advantage + 1.3` (r² 0.23); median lead 20.8 ms                                                                                                                  |
| A chord is spread       | 16, 29, 35, 39 ms for 2, 3, 4, 5+ notes                                        | Vienna, by the count of notes in the stroke                                                                                                                                                                                         |
| Held into the next note | 50 ms                                                                          | Vienna: 35% of abutting melody notes held on, median +53 ms                                                                                                                                                                         |
| Let go early            | to 0.55 of what was written where the part has a pedal, 0.82 where it has none | Vienna measured 0.5–0.6 over whole performances, which is the pedal doing it: the hand leaves the key and the string rings on. With nothing to hold the sound, shortening that far leaves holes, so a part with no pedal stays mild |

### The clock (`bend.ts`)

The tempo is bent by points the piece's timeline draws straight lines between,
so the notes, the moves, the recordings and the picture's bars all follow one
clock.

| What                      | Figure                                                | Where from                                                                                                  |
| ------------------------- | ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| The arch of a phrase      | ±6%                                                   | Vienna: ±12% over a fixed four-bar window, halved because listeners prefer about 40% of the measured amount |
| The beat a phrase ends on | +32.6%                                                | Vienna, at rests (n=68)                                                                                     |
| The end of a piece        | to 0.43 of tempo over about six beats                 | Friberg & Sundberg's final ritardando, `v(x) = [1 + (vEnd^q − 1)x]^(1/q)`, q = 2.8–3 (r² 0.98)              |
| The rails                 | never under 0.4, never over 1.45 of the written tempo | So a bend cannot make a piece unplayable                                                                    |

A section marked `steady`, where a loop keeps time, is not bent at all: its
factor is held at 1.

## What it does not do

- It does not touch the strokes of a kit. What a drummer's hands do is already
  in `feel`.
- It writes no pedal, no filter and no automation. Those are the piece's. It
  does ask whether the part has a pedal, because a hand that knows a foot will
  hold the sound lets a key go sooner.
- It does not know how anything sounds. It reads notes and answers notes.

## What has been checked, and where

- `src/headless/__tests__/music-performing.test.ts`: 29 tests, in Node under
  Vitest. They hold each figure above, that no note is struck harder than it
  was written, that a steady section is left alone, that the clock stays
  inside its rails, and four pieces end to end through `checkPiece`,
  `perform` and the timeline. `piece-performing.test.ts` holds the seam
  between a piece and this step: 15 tests more.
- The figures were measured with scripts over the Vienna corpus on this
  machine. The corpus is not in this repository and neither are the scripts:
  a performance recording does not belong in a package.
- **Nobody has listened to any of it.** A before and after of the same written
  notes was rendered and measured; it has not been heard. The sampler the
  engine ships with spans about 8 dB from the softest written note to the
  loudest at its default setting, against 30–40 dB on a real grand, so most of
  what the touch above does is below what that sampler can show. That is the
  sampler's law, not this step's, and it is being widened separately.
