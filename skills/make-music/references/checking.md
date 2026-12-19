# Checking

What the report says, and the list before the last render.

"No problem found" says that nothing broke, also of one with no tune or end.

## The report, in this order

1. **Problems.** Mend all, and read "filled in or mended": first what is missing or was changed, last what only repeats. A `hidden_part` is not too soft: something else fills its range ([mixing](mixing.md)).
2. **The sections, in LUFS**: the form as it is heard. One loud chord carries the number of its scene: measure the bars before it.
3. **Each part in each section.** The highest number leads there, by 2 at least: over a drum machine, under kick and bass, the tune. If you meant another, this is the round. `behind` under `heard` says that the others cover most of a part.
4. **The last column of the parts.** If all have `20, 4 different`, the piece only went round ([variation](variation.md)). Over a drum machine chords want `figure` there ([grooves](grooves.md)).
5. **`pedal:` under a piano.** No such line, no pedal. "Muddy pedal" names the beats where a low note rings on ([pedal](pedal.md)).
6. **Worth a look.** Mend all `the person heard`. What else the first line names is minded at once: mend it, unless meant. Low thirds, notes beside the chord, `wet` rooms and how a hand strikes ([performing](performing.md)) are more than taste. Of the rest, one line or none.

In the picture look for a lane that never rests and a straight right edge: a sound cut off.

## Where notes rub

`"check": true` tells most of it before a sound is made ([lining-up](lining-up.md)): send it before every render. Mend each:

- `clash`, `clash_in_part`: notes a half step apart, in whichever octave, of two parts or, low down, of one.
- `chord_rings_on`: a low note of the chord before lies over the new one. `overtone_clash`: an overtone rubs.
- `tone_outside`: held for a beat, in neither chord nor scale. `unwritten_notes`: an instrument sounds more than its key.
- `out_of_tune`: a part, or one note of it, beside the others. `gone_in_mono`: a part lost on one speaker.

Two can be meant: a colour of a chord, not told once `chords` has it, unless it lies low, and a recording that is to beat against another. `close_tones` is what a chord or a line explains: beside the tune mend it too.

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

B stands 0.9 dB over A. More level in B is no help: all is brought to one loudness. So A gives something away, and B opens to the sides:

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

Now it is 6 dB, and `since second-bridge@1` names what changed, meant or not. `on a small speaker` names a section or a bass that a phone loses. A copy with its own title tells what it plays, there 5 dB:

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

## Before the last render

Go through it at the final loudness. Only the copy for a phone stays at -24, its two effects in place of the chain. Mend all that fails in one version, and begin at 1 again.

1. The biggest section stands 3 dB or more over every one before it, in the table and in that copy. An earlier one that is as loud gets less to do, not less `level`. That of a groove stands 1 dB over and opens at the top ([arranging](arranging.md)): nothing before it is made smaller.
2. In that copy the opening lies at most 8 dB under it, or nobody hears that it began. A higher octave brings it up.
3. It is wider, except for a piano alone. `measure_audio` with `from` and `to` says how far the sides lie under the middle: 10 to 16 dB.
4. Where something opens, `highs` rise from section to section ([movement](movement.md)).
5. It does not enter small: in its first ten seconds `over time` begins no softer than it goes on, nor than another scene begins, or its first note gets a strength ([notation](notation.md)).
6. Nobody waits over eight seconds for the tune or a person. Single notes that look for something are neither. Where nobody comes or goes, `over time` moves by 3 dB, or nothing happens there.
7. For a dance floor `kick over` in the report is 4 dB or more ([mixing](mixing.md)), and `bass` the highest of its `balance`.
8. In its longest rest something rings on, no half second under -60, yet one second lies 30 dB under the whole, or noise runs under all of it.
9. A player ends it, and the last ten seconds fall evenly, but for one last piano chord, on a phone too ([composing](composing.md)).
10. The notes once more: nothing rubs, and what `notes heard` names outside the key is meant.

## Then somebody hears it

**First one who does not know the story**, for you hear what you meant. If you can start another agent, give it the sound alone, beside a piece the person liked and one they did not, equally loud, without names: sing me the tune, where are you lost, where would you stop, which would you send? If it ranks those two wrongly, look up its seconds and leave its taste.

**Then the person.** After three rounds send the path, what was measured, and one question ([by-ear](by-ear.md)). If nobody answers, stop when the list is done.

What they say goes to `keep_verdict`, word for word, and into `taste.md`: [learned](learned.md).
