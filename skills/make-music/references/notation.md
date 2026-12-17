# Notation

Notes, chords and drums as text, and how a hand plays them.

## First, each key alone

Before an instrument gets a line, play every key of it for one second, all alike:

```json piece
{
  "title": "Keys alone",
  "tempo": 60,
  "feel": { "loose": 0, "touch": 0, "shape": 0 },
  "parts": { "piano": { "sound": "Upright piano" } },
  "sections": {
    "A": { "bars": 3, "play": { "piano": "G3:1 G#3 A3 A#3 | B3 C4 C#4 D4 | D#4:1 r:3" } }
  },
  "form": "A"
}
```

```json measure_audio
{ "of": "keys-alone@1", "from": 0, "to": 12 }
```

`over time` gives each key its loudness. These lie within 1.5 dB; in one set of strings C4 lay 7 under C#4. Where it jumps, another recording begins: keep the tune on one side. With `"params": {"tune": -3}` and all notes three half steps higher, the border lies three lower. A key that stays weak gets its own `@`: 3 dB more is `@113` for `@90`.

`read_notes` says which note each key sounds: a bass may sound an octave lower. `describe_sounds` says how long a note lasts and how long it rings once let go. Held for longer than its recording, it stops dead. One that rings into the next needs a `release` in `params`, such as 0.25. More: [make-instruments-from-samples](../../make-instruments-from-samples/SKILL.md).

## A row

```notes
r:.5 D4:.5@mf F4@80 G4 A4:2~ | A4:.5 G4 F4 D4:1.5@p r:1
[D3 A3 F4]:3 r:1 | (D4:.5 F4:.5)*2 A4:1/3 G4:1/3 F4:1/3 D4:1
```

- `D4:1` is one beat long, and C4 is middle C. A length holds until another is written. A loudness, `@80` of 127 or `@p`, is for its one note.
- `r` is a rest. `~` holds a note over the bar line, and not into the next section. `[ ]` is a chord. `( )*2` comes twice.
- A bar that is too full is refused, a short one ends in a rest, and a short row comes again.

## A piece

```json piece
{
  "title": "Light left on",
  "tempo": 76,
  "key": "G major",
  "parts": {
    "right": { "sound": "Upright piano", "role": "lead", "send": "room" },
    "left": { "sound": "Upright piano", "role": "chords", "feel": { "late": 20 }, "send": "room" },
    "bow": { "sound": "chamber-strings", "role": "lead", "feel": { "late": -60 }, "send": "room" }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 1.2, "lowCut": 280 } }
  },
  "motifs": { "call": "r:1 B3:.55 B3:.45 E4:1.5 D4:.5 | B3:1 G3:1.25@50 r:1.75" },
  "sections": {
    "A": {
      "bars": 4,
      "chords": "Em9 | Cmaj7 | G/B | Am7",
      "play": {
        "right": ["call", { "motif": "call", "up": 2, "at": 8 }],
        "left": [
          "E2:4 | C2:4 | B2:4 | A2:4",
          "r:1 B2:3 | r:1.5 G2:2.5 | r:1 D3:3 | r:1.5 E3:2.5",
          "r:2.5 F#3:1.5 | r:2 E3:2 | r:2.5 G3:1.5 | r:2 C4:2"
        ]
      },
      "moves": { "left.dynamics": "p" }
    },
    "B": {
      "like": "A",
      "play": {
        "bow": {
          "notes": "r:1 B4:.55@110 B4:.45 E5:1.5 D5:.5 | B4:1 G4:3 | r:1 D5:.55 D5:.45 G5:1.5 F#5:.5 | D5:1 B4:3@60",
          "hold": 1.02
        },
        "right": "r:4 | r:1.5 D4:.5 E4:.5 G4:1.5 | F#4:1@50 r:3 | r:1.5 G4:.5 E4:.5 C4:1.5@45"
      },
      "moves": { "right.level": -4, "left.dynamics": ["mp", "f"] }
    }
  },
  "form": "A B",
  "mix": { "loudness": -14 }
}
```

## What a hand does

With `"performing": true` the program does most of this by itself, and then both hands are one part, and you leave out `roll` and how hard each note is struck: [performing](performing.md). By hand it goes like this:

- **A phrase.** The program finds it by its rests and lets it grow to its highest note and fall: the call came out as 77 91 110 95 102 48. So write rests, after two bars at the latest, and few strengths. Its first note is 5 dB under the top: `@110` where a big section begins on it.
- **Holes.** Eighths that run on are a machine, whatever `feel` says. Two or three of eight fall out, others in the next bar.
- **Time.** In `B3:.55 B3:.45` the second comes 40 ms late. The last note before a new chord waits, the chord is on time. Where no loop plays, a section slows: `"tempo": [76, 60]`.
- **Two hands** are two parts. The left is softer and 20 ms behind (`late`), and moves where the tune holds.
- **Pedal.** Write a note for as long as the pedal would hold it: three rows that ring into each other. `felt-piano` has one: `"moves": {"piano.sustain": [[0, 1], [4, 1], [4, 0], [4.2, 0], [4.2, 1]]}` changes it on beat 4.
- **A bow or a breath**: `hold` stands in `play` beside the notes and joins them until the next rest. `late`, `roll` and `swing` stand in the `feel` of the part.
- **Exactly**: `{"notes": [[0.95, 6, "E4", 96]]}` is beat, length, note, strength. It rings over the end of its section.
- **On the dot** are kick and sub, with the `feel` of the keys above.

## Motifs, chords, drums

- `{"motif": "call", "up": 3, "stretch": 0.5, "at": [8, 12]}`: `up` goes by steps of the key, `semitones` by half steps, `back` from the end, `flip` upside down. Then read it over its chords.
- `chords` stands on the section, a chord to a bar. `Am7:2 D7:2 |` is one bar with two, `%` the same again, `C/E` has E in the bass. `{"follow": "chords", "range": ["E3", "E4"]}` makes a part of them, exact and even: for what stands behind.
- `{"steps": {"kick": "X... ..x. X... ...o", "snare": ".... X..o .... X..."}}` is a kit: a sign is a sixteenth, strong, plain or soft. Change every second bar. `"swing": 0.56` with `"grid": 0.25` holds back every second one.
