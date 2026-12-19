# Lining up

Which notes go together, and what to do where they rub.

**Read every recording with a pitch** before you write a note to it or lay it over another:

```json read_notes
{ "of": "Porch bass 84bpm Dm" }
```

## What it says

- `notes: D2:1.5 D2:0.5 A2:0.5 …` is the line of the bass. Under `60 percent sure` a reading is a hint, and a cello that is read as drums, or as nothing, was not read: take another, or ask the person. A bass whose strings ring into each other comes back as chords, with notes that nobody played: then its row `low:` is the line. Trust the `notes:` of a voice or a bow and the chord names of a piano.
- `Its notes fit F major and D minor best.` Where one of them lies outside the key in its name, believe the notes and tell `label_sound`, or a piece moves it wrongly: `{"sound": "…", "key": "C# minor"}`. A key that the person gave stays: ask them.
- `It is tuned 31 cents low`: a third of a half step. `"semitones": 0.31` puts it right. It goes with a `cut`, and not with `hold`.

## Choose the key

Take the key of the recording that the piece is about, if the others come to it within two half steps. If not, meet in between: E minor and G minor in F minor.

The report says how far a loop was moved. One in D minor goes down three half steps in a piece in D major: `"semitones": 3` beside its `cut` takes that back. Two loops in D minor can play Dm and C in the same bar: compare chord with chord.

**Before a bass goes under a take**, count the thirds in its chords, by half bars. Where they are missing and one low note is held, it leads nowhere, though no note is wrong: there the bass moves, or the tune sings the third.

## Put them together, and have it checked

Send it with `"check": true` before it is made. That reads the recordings, strikes the keys of the instruments and holds all that sounds together against each other, under a pedal too:

```json make_music
{
  "check": true,
  "piece": {
    "title": "Three on a porch",
    "tempo": 84,
    "key": "D minor",
    "parts": {
      "keys": { "sound": "Felt chords 84bpm Dm" },
      "bass": { "sound": "Porch bass 84bpm Dm" },
      "harp": { "sound": "Old harp 84bpm Dm" },
      "voice": { "sound": "Sung lines", "role": "lead" },
      "sub": { "sound": "sub-bass" }
    },
    "sections": {
      "A": {
        "bars": 4,
        "chords": "Dm7 | Bbmaj7 | F6 | C",
        "play": {
          "keys": { "hold": true },
          "bass": { "hold": true },
          "harp": { "cut": "0-16", "semitones": 0.31 },
          "voice": { "cut": "4.1s-6.5s", "at": [0, 8] },
          "sub": "D1:2 r:2 | Bb0:2 r:2 | F1:2 r:2 | C1:2 r:2"
        }
      }
    }
  }
}
```

- With the first line of the voice, `0.6s-3.1s`, it answered `"voice" rubs with "keys", "harp" and 2 more: Eb4 beside the D4 of "harp", a half step apart, for 0.46 beats in A, bar 1, beat 1`, and `Leave out 0.6 s to 1 s of its recording, or take another one`. So its second line sings here.
- `chords` is what `read_notes` gave for the keys. It says what is meant: a note of the chord that lies close to another is no rub, except down low.
- The sub rests where the recorded bass walks. Two basses are one voice: the same note, or silence.

`{"from": "three-on-a-porch@draft"}` makes it. After every change of notes, check again.

## Mend it, the cheapest first

Each problem brings the change to send, or says in words what would fit. All of them are mended. Where its answer costs you the tune:

1. Another whole phrase of the recording, or the same one over a chord that it fits. Hold it against the one it replaces: its chords, their thirds, its lowest note.
2. A shorter note, which ends before the chord changes.
3. Of a written part, another note of the chord, or the same one an octave away.
4. This one piece moved: `{"cut": "0.6s-1s", "semitones": 2}`. Another note that rings in it moves along.
5. The part out for a beat.
6. Another recording. A layer that needs three mends in four bars does not belong here.

A pad or a chord that you write yourself never holds the note a half step beside the tune, and it ends before the chord changes.

## What only the render tells

- A rub that lay just under what the check tells of. Make the piece and read its report, even after `Nothing is wrong with it.`
- What rings over a change of the chord once its key is up, and what the room gives back: `chord_rings_on`. End those notes sooner, or send less to the room.
- The overtones of a recorded bass, and what a drive adds to them: C#2 rings a G#3 along, which rubs with a held G3 (`overtone_clash`).
- What a drum rings on, in a kit or alone. Of a hit, knock or chair in a piece `read_notes` says `It rings on G2`: strike it at another note, move it with `semitones`, or keep its first 150 ms: `{"cut": "0s-0.15s", "at": [2, 6]}`.
- **A hand drum is a voice.** Write it a line in tones of the chords: a recorded stroke takes notes. In `club-kit` the congas ring on G3 and D4, the kick on G1, in the kit "Deep" on F1. A move of its `kit` or `tune`, a tenth of a beat before the stroke, takes them elsewhere: `kick rings on` says where by section.

## What stays

What one player played in one take stays, with every rub in it: somebody meant it, and nothing here holds a recording against itself. So do blue notes, and a seventh or a ninth high up. But one fourth, seventh or ninth over the bass is a choice, and nine in a tune are not. And where everybody listens, at the start and after a stop, a crushed note is over in 0.08 s or lies 8 dB under the next.

## The notes for the person

Beside the sound of each version lies the same as notes: `three-on-a-porch@1.mid`, a track for each part, with the tempo and the pedal. `read_notes` writes one of a recording too, and says where. Send the path to somebody who writes music: their program opens it, laid under the sound it fits beat by beat, and any part can be played anew by another instrument. What was read of a recording can be wrong, so say which parts were.
