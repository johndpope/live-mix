# Lining up

Which notes go together, and what to do where they rub.

Read every recording that has a pitch before it sounds with another:

```json read_notes
{ "of": "Porch bass 84bpm Dm" }
```

It answers in the notation of a piece, and with a MIDI file that has the time of every chord.

**Your version may not have `read_notes` yet.** Then let one recording with a pitch lead, write all but the drums in the key that `describe_sounds` tells, and ask the person which chords it plays.

## What it says

- `notes: D2:1 r:0.5 D2:0.5 A2:0.5 …` is the line of the bass. Under `60 percent sure` a reading is a hint, and a cello that is read as drums, or as nothing, was not read: take another, or ask the person. A bass whose strings ring into each other comes back as chords, with notes that nobody played: then its row `low:` is the line. Trust the `notes:` of a voice or a bow and the chord names of a piano.
- `0.6s-3.0s: Eb4 F4 A4` is a voice with no beat, a phrase to a line.
- `Its notes fit F major and D minor best.` Where one of them lies outside the key in its name, believe the notes and tell `label_sound`, or a piece moves it wrongly: `{"sound": "…", "key": "C# minor"}`. A key that the person gave stays: ask them. Few notes fit many keys: a cello on G, A, C and D reads as G major and is right in D minor.
- `It is tuned 32 cents low`: a third of a half step. `"semitones": 0.32` puts it right. It goes with a `cut`, and not with `hold`.

## Choose the key

Take the key of the recording that the piece is about, if the others come to it within two half steps. If not, meet in between: E minor and G minor in F minor.

The report says how far a loop was moved. One in D minor goes down three half steps in a piece in D major: `"semitones": 3` beside its `cut` takes that back. Two loops in D minor can play Dm and C in the same bar: compare chord with chord.

## Put them together

```json piece
{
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
        "harp": { "cut": "0-16", "semitones": 0.32 },
        "voice": { "cut": "1s-3s", "at": [0.5, 8.5] },
        "sub": "D1:2 r:2 | Bb0:2 r:2 | F1:2 r:2 | C1:2 r:2"
      }
    }
  }
}
```

- The voice begins on an E flat. Cut from `0.6s`, its row read `Eb4:0.5 F4:1 A4:1.75` over the `Dm7` of the keys: for half a beat a half step over their D, every other bar. So it begins at `1s`, half a beat later.
- The sub rests where the recorded bass walks. Two basses are one voice: the same note, or silence.
- `chords` is the row that `read_notes` gave for the keys. With it even a check names each note that you write a half step over them: `B4 over Bbmaj7 ("tune" in A, bar 2, beat 3)`.

Then read what you made, all parts as they sound:

```json read_notes
{ "of": "three-on-a-porch", "section": "A" }
```

Go through it beat by beat: the bass against the chord, then each long note of the tune against both.

- **A rub** is a half step, with or without octaves between, that is not in the chord: the A over the B flat of `Bbmaj7` is none. It is heard where both notes last a sixth of a second or longer, and most where it comes back every round. Side by side under 300 Hz it growls even inside a chord.
- **A passing note** is short and goes on by a step. Held, it is a wrong note.
- **A fourth, a seventh or a ninth over the bass** is a colour: one is a choice, nine in a tune are not.
- **`D2-40`** is one note that lies 40 cents low while the others are right. Cut it out and lift it by 0.4. `?` stands behind what was hard to read.

## Mend it, the cheapest first

1. Another place in the recording: begin after the wrong note, or take the bar that fits.
2. A shorter note, which ends before the chord changes.
3. Of a written part, another note of the chord, or the same one an octave away.
4. This one piece moved: `{"cut": "0.6s-1s", "semitones": 2}`. Not the whole loop.
5. The part out for a beat.
6. Another recording. A layer that needs three mends in four bars does not belong here.

A pad or a chord that you write yourself never holds the note a half step beside the tune, and it ends before the chord changes. A loop can follow your chords: move each piece of it by itself, and leave out those with a note that turns wrong.

## What no row shows

Of what recordings play the report knows nothing: a piece full of rubs has "no problem found". So read every version again after a change of notes, and look for these:

- A low note rings a twelfth higher as well, and two octaves and a third: C#2 brings a G#3 that rubs with a held G3. End one of the two sooner, or low-pass the bass. A driven sub writes a major third: low-pass it at 150 Hz.
- A hit has a pitch, and so have a knock, a chair and a soft drum. Where `read_notes` says `It rings on G2`, move it with `semitones`, or keep its first 150 ms: `{"cut": "0s-0.15s", "at": [2, 6]}`.
- A key of an instrument can sound another note than its own, or two at once: a tune in D minor once had an F sharp under every note. Play its keys alone first ([notation](notation.md)). Where `Its keys sound a note 7 semitones over their own`, write seven half steps lower. The report then still counts what you wrote, and `read_notes` what sounds. Where a second note rings beside each, choose chords that have both. And keep the tune off a key that is `8 dB softer` on one speaker.

## What stays

What one player played in one take stays, with every rub in it: somebody meant it. So do blue notes, grace notes, a seventh or a ninth high up, and an overtone beside another note of the same chord. Mend what two parts hold against each other.
