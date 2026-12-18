# Checking

What the report says, and the list before the last render.

"No problem found" says that nothing broke, also of one with no tune or end.

## The report, in this order

1. **Problems.** Mend them all first, and read "filled in or mended": a value past its range is changed. A `hidden_part` is not too soft: something else fills its range ([mixing](mixing.md)).
2. **The sections, in LUFS**: the form as it is heard. One loud chord carries the number of its scene: measure the bars before it.
3. **Each part in each section.** The highest number leads there, by 2 at least. If you meant another, this is the round. `behind` under `heard` says that the others cover most of a part.
4. **The last column of the parts.** If all have `20, 4 different`, the piece only went round ([variation](variation.md)). Over a drum machine chords want `figure` there ([grooves](grooves.md)).
5. **`pedal:` under a piano.** No such line, no pedal. "Muddy pedal" names the beats where a low note rings into the next chord ([pedal](pedal.md)).
6. **Worth a look.** What the first line names, a listener minds at once: mend it too, unless you meant it. Low thirds, notes beside the chord and how a hand strikes ([performing](performing.md)) are more than taste: look at each. Of the rest answer one line, or none.

In the picture look for a lane that never rests, and a straight right edge: a sound cut off.

## A round

```json piece
{
  "title": "Second bridge",
  "tempo": 84,
  "key": "D minor",
  "parts": {
    "bow": { "sound": "Porch cello 84bpm Dm", "role": "lead" },
    "keys": { "sound": "Felt chords 84bpm Dm" },
    "drums": { "sound": "Dusty break 84bpm" },
    "bass": { "sound": "Porch bass 84bpm Dm" }
  },
  "sections": {
    "A": {
      "bars": 4,
      "play": { "bow": { "hold": true }, "keys": { "cut": "0-16" }, "drums": { "hold": true } }
    },
    "B": { "like": "A", "play": { "bass": { "hold": true } } }
  },
  "form": "A B",
  "mix": { "loudness": -24 }
}
```

No problem is found, and B stands 0.9 dB over A. More level in B is no help: the whole is brought to one loudness. So A gives something away, and B opens to the sides:

```json change
{
  "sections": {
    "A": { "play": { "drums": null, "keys": { "cut": "0-4 | r:4 | 8-12 | r:4" } } },
    "B": {
      "play": { "drums": { "hold": true }, "keys": { "cut": "0-16" } },
      "moves": { "bow.level": 2, "keys.pan": -0.8, "bow.pan": 0.4 }
    }
  }
}
```

Now it is 6 dB. What a phone plays tells a copy with a title of its own, and there it is 5:

```json change
{
  "title": "On a phone",
  "mix": {
    "loudness": -24,
    "effects": [
      { "device": "filter", "params": { "type": "High pass", "frequency": 250 } },
      { "device": "utility", "preset": "Mono" }
    ]
  }
}
```

The line `since second-bridge@1` tells what moved. What moved unmeant is the next round.

## Before the last render

Go through it all at the final loudness. Only the copy for a phone stays at -24, its two effects in place of the chain. Mend all that fails in one version, and begin at 1 again.

1. The biggest section stands 3 dB or more over every one before it, in the table and in that copy. An earlier one that is as loud gets less to do, not less `level`.
2. In that copy the opening lies at most 8 dB under it, or nobody hears that it began. A higher octave brings it up.
3. It is wider, except for a piano alone. `measure_audio` with `from` and `to` says how far the sides lie under the middle: here 11 dB in B. Where a kick comes in, ask a copy with the `filter` alone.
4. Where something opens, `highs` rise from section to section ([movement](movement.md)).
5. It does not enter small: in its first ten seconds `over time` begins no softer than it goes on, nor than another scene begins, or its first note gets a strength ([notation](notation.md)).
6. Nobody waits over eight seconds for the tune or a person. Single notes that look for something are neither. Where nobody comes or goes, `over time` moves by 3 dB, or nothing happens there.
7. For a dance floor the kick lies 6 dB over the bass, without the ready chain ([mixing](mixing.md)).
8. In its longest rest something rings on, no half second under -60, yet one second lies 30 dB under the whole, or noise runs under all of it.
9. A player ends it, and the last ten seconds fall evenly, on a phone too ([composing](composing.md)). One last piano chord loses 10 dB in its first second: leave it so.
10. The notes again, row beside row: [lining-up](lining-up.md).

## Then somebody hears it

**First one who does not know the story**, for you hear what you meant. If you can start another agent, give it the sound alone, beside a piece the person liked and one they did not, equally loud, without names: sing me the tune, where are you lost, where would you stop, which would you send? If it ranks those two wrongly, look up its seconds and leave its taste.

**Then the person.** After three rounds send the path, what was measured, and one question about one place ([by-ear](by-ear.md)). If nobody answers, stop when the list is done.

Send their own words to `keep_verdict` and to `taste.md` beside the music.

## From their words to a change

- **The same part again, after a mend**: the idea is wrong, not the detail. Hear the piece without it, and write another.
- **Like a machine**: a hand and its strengths ([performing](performing.md)), a foot ([pedal](pedal.md)), or a recording in place of notes.
- **Boring**: the story ([composing](composing.md)), what opens and what stops ([movement](movement.md)), then the last column.
- **Heard that already**: what is new in each hearing ([variation](variation.md)).
- **It sits apart, is sharp, is late**: stroke by stroke ([glue](glue.md)).
- **Fake**: the sound that has the tune, key by key ([notation](notation.md)). **Too clean**: dirt on the drums, and no rain or crackle. **Noisy**: what lies under everything ([mixing](mixing.md)).
- **Not big enough**: the bars before it. **Empty, thin**: who fills a groove ([layers](layers.md)).
- **The tune is lost, muddy, too busy**: who leads, and what lies in its place ([mixing](mixing.md)).
