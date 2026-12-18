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
  "mix": { "loudness": -30 }
}
```

```json measure_audio
{ "of": "keys-alone@1", "from": 0, "to": 9 }
```

`over time` gives each key its loudness, twelve at most. `felt-piano` has E4 11 dB over D4, its preset "Bare" only 4. Where it jumps, another recording begins: keep the tune on one side, or give a weak key its own `@`: `@113` for `@90` gives this piano 3 dB. Soft strokes lie further apart, 23 dB in one octave at `@40`, 12 with `"range": 24` on the part.

Then hold each for three beats. One piano lost 9 dB in a second at A#3 and 21 at B3: the long notes of a tune go on keys that sing.

**Then strike one `@30`, `@75` and `@120`**, and measure each. Where it gets louder and its balance stands still, no strengths make a line live. `tine-piano` "Dark felt" came 12 dB louder at E4, its upper mids moved by 7. Open it: `"hardness": 1, "bark": 0.6, "tone": 0.5, "drive": 0` moved them by 22.

**Then its overtones**, for a tune over C5, or it whistles. From G5 to D6 the upper mids of `tine-piano` lay at -24 dB, "Bell tines" -29, "Vibraphone" -28, the choir's "Soloist" -15, `felt-piano` -7, `clarinet` -1, `organ` +1. Under -12 another leads.

What is bowed or blown ends with its recording unless it goes round: see `describe_sounds`. A note that rings into the next needs a `release` in `params`, such as 0.25.

## A row

```notes
r:.5 D4:.5@mf F4@80 G4 A4:2~ | A4:.5 G4 F4 D4:1.5@p r:1
[D3 A3 F4]:3 r:1 | (D4:.5 F4:.5)*2 A4:1/3 G4:1/3 F4:1/3 D4:1
```

- `D4:1` is one beat long, and C4 is middle C. A length holds until another is written. A loudness, `@80` of 127 or `@p`, is for its one note or chord.
- `r` is a rest. `~` holds a note over the bar line, not into the next section. `[ ]` is a chord. `( )*2` comes twice.
- A bar that is too full is refused, a short one ends in a rest, a short row comes again.

## A piece

```json piece
{
  "title": "Light left on",
  "tempo": 76,
  "key": "G major",
  "performing": true,
  "parts": {
    "right": {
      "sound": "felt-piano",
      "preset": "Bare",
      "role": "lead",
      "pedal": { "change": "chords", "depth": 0.5 },
      "send": "room"
    },
    "left": {
      "sound": "felt-piano",
      "preset": "Bare",
      "pedal": "chords",
      "feel": { "late": 20 },
      "send": "room"
    }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 1.2, "lowCut": 280 } }
  },
  "motifs": { "call": "r:1 B3:.5 B3 E4:1.5 D4:.5 | B3:1 G3:1.25 r:1.75" },
  "sections": {
    "A": {
      "bars": 4,
      "chords": "Em9 | Cmaj7 | G/B | Am7",
      "play": {
        "right": ["call", { "motif": "call", "up": 2, "at": 8 }],
        "left": "E2:.5 r B2 F#3:1 r:1.5 | C2:.5 r:1 G2:.5 E3:1 r | B2:.5 r D3 G3:1 r:1.5 | A2:.5 r:1 E3:.5 C4:1 r"
      },
      "moves": { "right.dynamics": ["pp", "mp"], "left.dynamics": ["pp", "mp"] }
    },
    "B": {
      "like": "A",
      "play": {
        "right": [
          { "motif": "call", "up": 7 },
          { "motif": "call", "up": 9, "at": 8 },
          "r:2 [E4 B4]:1.5@50 r:.5 | r:1 [C4 E4]:2@45 r:1"
        ]
      },
      "moves": { "right.dynamics": ["mp", "f", "p"], "left.dynamics": ["mp", "f", "p"] }
    }
  },
  "form": "A B",
  "mix": { "loudness": -24 }
}
```

## What a hand does

`"performing": true` strikes, joins and times the notes as one does: [performing](performing.md). The rest is yours:

- **A phrase.** The program finds it by its rests and lets it grow to its highest note and fall. So write rests, after two bars at the latest. Its first note comes softer than its top: `@110` where a big section begins on it.
- **Touch** is one long line, up to the fullest note and home, some 12 dB from softest to fullest. In a phrase the hand draws it, by pitch and place, over a section `dynamics` does, as here. Where nothing is said all lies round `f`. The `feel` strays on top, `loose` in time, `touch` in strength. A jump has a reason: a short note falls away under the long one it leaves, an upbeat too, and the one a phrase walks to may stand up. At the biggest place `level` lifts the tune, not `@127` on every note.
- **Two hands** in two parts have a foot each ([pedal](pedal.md)), `level` sets one against the other, and only `late` brings the tune first. In two rows of one part it comes first by itself, and strengths count, in a hand that accompanies too: [story-for-piano](../../make-music-from-a-story/references/story-for-piano.md).
- **Two notes alike** of a sampled bow or breath melt into one. `"release": 0.05` in its `params` and `{"notes": "G4:1 G4:1", "hold": 0.9}` part them.
- **Exactly**: `{"notes": [[0.95, 6, "E4", 96]]}` is beat, length, note, strength, and rings over the end of its section. `performing` takes it as a row.

## Motifs, chords, drums

- `{"motif": "call", "up": 3, "stretch": 0.5, "at": [8, 12]}`: `up` goes by steps of the key, `semitones` by half steps, `back` from the end, `flip` upside down. It takes no `velocity`: a row with a strength of its own is written as `notes`.
- `chords` stands on the section, a chord to a bar, and the report checks every note against it. `Am7:2 D7:2 |` is one bar with two, `%` the same again, `C/E` has E in the bass. `{"follow": "chords", "range": ["E3", "E4"]}` makes a part of them.
- `{"steps": {"kick": "X... ..x. X... ...o", "snare": ".... X..o .... X..."}}` is a kit: a sign is a sixteenth, strong, plain or soft. `"swing": 0.56` with `"grid": 0.25` holds back every second one. As keys the drums take a strength each, from C4 up in the order of `describe_sounds`: `F4:.5@40` is the closed hat of `club-kit`. A kit of their own strokes: [kits](../../make-instruments-from-samples/references/kits.md).
