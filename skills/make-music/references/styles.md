# Styles

Felt piano with strings, house, dark and driving, two-step, fast breaks, dusty beats, big, no beat: strokes, form, how each goes wrong.

The forms are one way of many. What a person played carries the tune or the beat: look for that first ([recordings](recordings.md)). Over a drum machine go by [grooves](grooves.md), [layers](layers.md) and [arranging](arranging.md), and beside it somebody plays: [glue](glue.md). The room is short: [mixing](mixing.md).

## Where the strokes lie

```json piece
{
  "title": "Four floors",
  "tempo": 122,
  "feel": { "swing": 0.58, "grid": 0.25, "loose": 0 },
  "parts": {
    "kick": { "sound": "Kick" },
    "snare": { "sound": "Snare 1" },
    "hat": { "sound": "Closed Hat" },
    "open": { "sound": "Open Hat" },
    "break": { "sound": "Dusty break 84bpm" },
    "bass": { "sound": "sub-bass", "params": { "release": 0.05 } }
  },
  "sections": {
    "house": {
      "bars": 2,
      "play": {
        "kick": { "steps": "X...X...X...X..." },
        "snare": { "steps": "....x.......x..." },
        "open": { "steps": "..x...x...x...x." },
        "hat": { "steps": "o..oo..oo..oo..o" },
        "bass": "r:.5 D2:.25 r:.75 D2:.5 r:.5 D2:.25 F2:.25 r:.5 C2:.5"
      }
    },
    "two-step": {
      "bars": 2,
      "tempo": 132,
      "play": {
        "kick": { "steps": "X.........X..... | X......o..X....." },
        "snare": { "steps": "....X..o....X..o | ....X.o.....X.oo" },
        "hat": { "steps": "o.xoo.xoo.xoo.xo" },
        "bass": "r:.25 D2:.5 r:.75 D2:.25 A2:.25 D3:.25 r:.5 C2:.75 r:.5 | r:4"
      }
    },
    "fast": {
      "bars": 2,
      "tempo": 172,
      "play": {
        "kick": { "steps": "X.X.......XX...." },
        "snare": { "steps": "....X..o.o..X..o" },
        "bass": "r:.5 D2:3 r:.5 | r:2 F2:2"
      }
    },
    "dusty": {
      "bars": 2,
      "tempo": 84,
      "play": {
        "break": { "cut": "0-4 | 4-6 2-2.5 2-3.5" },
        "bass": "r:.25 D2:1 r:.25 D2:.25 r:.25 F2:1.75 r:.25 | r:4"
      }
    }
  },
  "form": "house two-step fast dusty"
}
```

`swing` moves only the sixteenths between. In a kit the closed hat ends the open one: [kits](../../make-instruments-from-samples/references/kits.md).

## Felt piano with strings, about 62

A tune in one hand, alone for 8 bars, then over a figure in eighths with holes. Its hand is in [notation](notation.md), its foot in [pedal](pedal.md): dry at first, then it rings. The bass goes by step, and one chord comes from outside, once. Strings begin in mid-phrase, each voice a part of its own, 20 dB behind the piano and 10 at the top. Before the top all stops but one note. Wrong: block chords on beat 1, strings as a carpet from the first bar.

## Deep and organic house, 119 to 122

A chord that a hand played, off the beat in one figure, and hand drums with a line of their own ([lining-up](lining-up.md)), another every 4 bars. The bass lies between the kicks. A voice says three words into an echo of three sixteenths (`tape-echo`, its `time` 45000 / tempo) and is silent for 4 bars. The groove is in by bar 8, one by one, in mid-phrase. After 24 to 40 bars the kick is out for 8 under the tune, then a beat of nothing, then something new. Wrong: all in from bar 1, a riser before each section.

## Dark and driving, 124 to 132

The kick on all four, and the bass has the figure. A hand strikes dark chords off the beat, two or three in two bars, and somebody holds one low. The tune is short, asks by 15 s and is whole by 30. One filter opens over 16 bars, the break lasts 8, and after it all are back at once, with the tune. Wrong: a pad for the hand, half a minute of bits of a tune, a last chord of 15 s.

## Chopped, funky house, 122 to 126

Two bars of one session are the hook, cut into pieces of a sixteenth to a beat, question and answer, first behind a door, then open. A played bass over a quiet sub. All but the drums take `"duck": { "by": "kick", "down": 6, "back": 0.4 }`. Horns or a guitar wait for the second half. Same form. Wrong: the two bars run on as they were, a piece begins inside a note.

## Swung two-step, 130 to 133

The kick on 1 and on one "and", never on all four. The bass talks: short notes, a leap of an octave, a bar of nothing. One chord in two or three positions, struck short in one figure. A voice cut into syllables, moved by 2 to 5 semitones, answers. 8 bars of chords, 16 full, 8 without kick, one at half speed, 24 with new bass notes. Wrong: straight hats, a bass that never stops.

## Fast breaks, 172 to 178

Bass, chords and tune live at half that speed. One recorded break carries kick and snare, your snare under it on 2 and 4, and a second gives only its top. New order every 2 to 4 bars: two whole, one half, a stop. The tune comes once whole over the drums before it is chopped. 16 bars of tune, 16 with the break behind a door, 24 full, 16 without drums, 24 with something new, 8 out. Wrong: the break as it was recorded, a bass as fast as the drums.

## Slow dusty beats, 78 to 90

One break with its own swing, or a kit with the snare 12 ms late, swung, its fills too. Two bars of recorded chords in four pieces, in another order each time. They open it and ring. A noise under them is never alone in a rest, and goes when the drums come. 4 bars of the phrase, 16 with drums, 4 without, 16 in a new order, and the last chord rings. Wrong: four bars go round, crackle over everything.

## Big, 140 felt as 70

Three acts, three landings, each with something new, and a tail. The first act has no drums and no bass. One low note is held until the last landing, which alone has the lowest of all. Drums at half speed, the snare on 3, once for 4 bars at full. Glass, bows and a crash bring the top. Wrong: landings of one size, a climax that is the first act with more on it.

## Quiet, with no beat

Write the chords with the seconds each lasts, 6 to 12, then tempo and bars to fit. One long tone leads, and every 8 seconds something happens: a note, a breath, a chord that turns. The noise of a place opens it and goes. Wrong: a pad that stands still, a hall over everything, no last note.
