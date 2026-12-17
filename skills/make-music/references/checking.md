# Checking

What the report says, and the list before the last render.

"No problem found" says that nothing broke. It is said of a piece with no arrival, no tune and no end.

## The report, in this order

1. **Problems.** Mend them all first. Each says what helps. A `hidden_part` is not too soft: something else fills its range ([mixing](mixing.md)).
2. **The sections, in LUFS.** This is the form as it is heard.
3. **Each part in each section.** The highest number leads there. If that is not the part you meant, this is the round. Two parts with one tune count together.
4. **The last column of the parts.** `8, all alike` only went round.
5. **Worth a look** is taste. Answer one line of it, or none. Where somebody is meant to play, how notes are struck comes first, but not in a bass ([performing](performing.md)).

In the picture look for a lane that never rests, a bar line where every part begins at once, and at its right end a sound that is cut off.

## A round

```json piece
{
  "title": "Second bridge",
  "tempo": 84,
  "key": "D minor",
  "parts": {
    "bow": { "sound": "Porch cello 84bpm Dm", "role": "lead", "send": "room" },
    "keys": { "sound": "Felt chords 84bpm Dm", "send": "room" },
    "drums": { "sound": "Dusty break 84bpm" },
    "bass": { "sound": "Porch bass 84bpm Dm" }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "A": {
      "bars": 4,
      "play": { "bow": { "hold": true }, "keys": { "cut": "0-16" }, "drums": { "hold": true } }
    },
    "B": { "like": "A", "play": { "bass": { "hold": true } } }
  },
  "form": "A B",
  "mix": { "loudness": -14 }
}
```

No problem is found, and B stands 0.3 dB over A. More level in B is no help, since the whole is brought to one loudness. So A gives something away, and B opens to the sides:

```json change
{
  "sections": {
    "A": {
      "play": { "drums": null, "keys": { "cut": "0-4 | r:4 | 8-12 | r:4" } },
      "moves": { "bow.level": -4 }
    },
    "B": {
      "play": { "drums": { "hold": true }, "keys": { "cut": "0-16" } },
      "moves": { "bow.level": 0, "keys.pan": -0.8, "bow.pan": 0.4 }
    }
  }
}
```

Now it is 5 dB. A copy tells what a phone plays of it, at -20, so that no limiter evens it out. There it is 7.5:

```json change
{
  "mix": {
    "loudness": -20,
    "effects": [
      { "device": "filter", "params": { "type": "High pass", "frequency": 250 } },
      { "device": "utility", "preset": "Mono" }
    ]
  }
}
```

The line `since second-bridge@1` tells what moved. What was meant to move and did not is no mend. What moved and was not meant to is the next round.

## Before the last render

Go through all of it at the final loudness. Mend every line that fails in one new version, and begin at 1 again.

1. The biggest section stands 3 dB or more over the one before it, in the table and in the copy for a phone.
2. In that copy the opening lies at most 8 dB under it, or nobody hears that it began.
3. It is wider. `measure_audio` with `from` and `to` says how far the sides lie under the middle: here 14.6 dB in A and 10.4 in B.
4. It does not enter small. `over time` of it: the first second is no softer than the next one. After a stop the first note needs a strength of its own ([notation](notation.md)).
5. `over time` over the longest stretch between two changes: it moves by 3 dB, or nothing happens there. But for dance music, the loudest scene is less than a third of the piece.
6. "peaks held down" is 1 dB at most, in quiet music 3, and with a `profile` what its line says. Here it is 9, since the chain is missing. With _Breaks with strings_ in two takes it is 0, and the step grows ([mastering](mastering.md)).
7. A knock, a click or a switch: one second around it peaks at -12 dB or lower.
8. A rest: once the room is quiet, one second of it lies 30 dB under the whole. If not, a noise goes on under everything.
9. The last ten seconds fall evenly, 5 to 6 dB in each, in the copy for a phone too. Where one of them falls by 10, the piece ends for the ear. With only a deep note left the report showed an even end, and the phone fell by 40 dB in a second: somebody has to hold a tone there ([composing](composing.md)).
10. The notes once more, in the finished file: [lining-up](lining-up.md).

## Then the person

After three rounds send the path of the file, one sentence on what it is, what was measured, and one question about one place. If nobody answers, stop when the list names nothing more.

> Second bridge, 0:23, is in …/second-bridge@4.wav. Your cello carries it, and the beat comes in at 0:11. It measures -14 LUFS. I cannot hear it. Is the cello still far enough forward when the bass comes in?

What you doubt can be cut out for them, with a question for each place: [by-ear](by-ear.md).

Send what they say to `keep_verdict`. Keep it in `taste.md` beside the music too, in their own words, with what changed because of it and what they liked. Read it before the next piece.

> second-bridge@4: "a bit too much reverb". Decay from 1.6 to 0.8 s. Liked: the empty bars before the beat.

## From their words to the first change

- **Mechanical, stiff, no dynamics**: a recording of somebody playing in the place of written notes, or a hand that plays them ([performing](performing.md)).
- **Boring, says nothing**: the story ([composing](composing.md)), then the last column.
- **Cheap**: the sound that has the tune. **Too clean**: dirt on the drums ([mixing](mixing.md)), and no rain or crackle.
- **Too much noise**: what lies under everything goes, or sinks 30 dB under it.
- **Not big enough**: the bars before it. **The end is too abrupt**: [composing](composing.md).
- **The tune is lost, muddy, too busy**: who leads, and what lies in its place ([mixing](mixing.md)).
- **Too much reverb**: a shorter decay before a smaller send.
- **Dull, harsh, too soft**: the chain ([mastering](mastering.md)).
- **Another style than they meant**: its tempo, strokes and form ([styles](styles.md)).
- **Out of tune, or just wrong**: [lining-up](lining-up.md).
