# Pieces

A piece is one JSON document: what plays, what each of them plays, and in which
order. The engine turns it into a finished mix.

This page has every field of that document, every sign of the text that notes
are written in, and what a wrong value is told. How the program is installed,
run in a terminal and called from code is on [headless.md](./headless.md).

## The shortest thing that works

Two bars of drums. Save this as `two-dusty-bars.json`:

<!-- example: examples/pieces/two-dusty-bars.json -->

```json
{
  "title": "Two dusty bars",
  "tempo": 94,
  "loop": true,
  "feel": { "swing": 0.56, "grid": 0.25 },
  "parts": { "drums": { "sound": "club-kit", "preset": "Worn tape" } },
  "sections": {
    "A": {
      "bars": 2,
      "play": {
        "drums": {
          "steps": {
            "kick": "x.....x...x..... | x..x......x..x..",
            "snare": "....X..o....X... | ....X....o..X.o.",
            "closed hat": "x.x.x.x.x.x.x.xo | x.x.x.x.x.x.x...",
            "open hat": "................ | ..............x."
          }
        }
      }
    }
  }
}
```

```sh
live-mix make-music piece=two-dusty-bars.json
```

`piece=` takes a file that holds the piece alone. A file that is named by itself holds
the whole call, `{"piece": {…}}` ([how arguments are written](./mcp.md#arguments)). Where it
holds a piece and no call, that is read as the piece, and the answer says so.

The answer names a WAV file of 5.1 s that goes round, a MIDI file of what plays in it
and a picture, and reports what was measured
([what is kept](./headless.md#what-is-kept-and-where)).

One part plays here, a kit of drums. Each row says when one of its drums is
struck: `x` is a stroke, `X` a hard one, `o` a soft one and `.` a rest. Each sign
takes a quarter of a beat, so a bar of four beats has sixteen.

## A whole one

A tune, a piano, a bass and drums in a small room, 47 s of them:

<!-- example: examples/pieces/kettle-on-the-stove.json -->

```json
{
  "title": "Kettle on the stove",
  "about": "A slow tune for a clarinet in the kitchen: a call, an answer that stays open, and one that closes.",
  "tempo": 88,
  "key": "Bb major",
  "feel": { "swing": 0.62, "loose": 0.3 },
  "parts": {
    "tune": { "sound": "clarinet", "preset": "Warm clarinet", "send": { "room": -14 } },
    "keys": { "sound": "felt-piano", "pan": -0.25, "send": { "room": -18 } },
    "bass": { "sound": "string-bass", "preset": "Round upright" },
    "drums": { "sound": "drum-kit", "preset": "Brushed", "pan": 0.15 }
  },
  "spaces": {
    "room": { "device": "hall-reverb", "preset": "Room" }
  },
  "motifs": {
    "call": "F4:.5 G4 D5:1.5 C5:.5 A4:1 F4 Ab4:1.5 G4:.5 F4:2",
    "open": "Eb4:.5 G4 Bb4 D5:1.5 C5:1 | A4:2 r",
    "closed": "Eb5:1 D5:.5 C5 A4:1 G4 | Bb4:3 r:1"
  },
  "sections": {
    "A": {
      "bars": 4,
      "pickup": 1,
      "chords": "Bbmaj9 | G7b9 | Cm9 | F13",
      "play": {
        "tune": [
          { "motif": "call", "at": -1 },
          { "motif": "open", "at": 8 }
        ],
        "keys": {
          "follow": "chords",
          "range": ["C3", "A4"],
          "rhythm": "x..x.... | x..x.... | x..x.... | x..x..x.",
          "step": 0.5
        },
        "bass": { "follow": "bass", "line": "fifths", "every": 2 }
      }
    },
    "A2": {
      "like": "A",
      "chords": "Bbmaj9 | G7b9 | Cm9 F13 | Bb6/9",
      "play": {
        "tune": [
          { "motif": "call", "at": -1 },
          { "motif": "closed", "at": 8 }
        ],
        "keys": {
          "follow": "chords",
          "range": ["C3", "A4"],
          "rhythm": "x..x.... | x..x..x. | x...x... | x..x....",
          "step": 0.5
        },
        "drums": {
          "step": 0.5,
          "steps": {
            "brush": "x.xxx.xx | x.xxx.xx | x.xxx.xx | x.xxxxxo",
            "closed hat": "..o...o. | ..o...o. | ..o...o. | ..o...o.",
            "kick": "o...o... | o...o... | o...o... | o..o...."
          }
        }
      }
    },
    "B": {
      "like": "A2",
      "pickup": 0,
      "chords": "Ebmaj9 | Edim7 | Bb/F | F13b9",
      "play": {
        "tune": "r:.5 G4 Bb4 D5 F5:2 | E5:1.5 Db5:.5 Bb4:1 G4 | F4:1 Bb4:.5 D5:1.5 C5:.5 Bb4 | A4:1 Gb4 F4 r",
        "bass": { "follow": "bass", "line": "walk" }
      },
      "moves": { "tune.dynamics": ["mf", "f", "mp"] }
    }
  },
  "form": "A A2 B A2",
  "mix": { "effects": [{ "device": "tape", "preset": "Quarter inch" }], "loudness": -18 }
}
```

```sh
live-mix make-music piece=kettle-on-the-stove.json
```

From the top:

- `parts` says what plays. The names are your own. One that says what a part is,
  such as `bass`, also puts it where a bass lies in a mix ([roles](#roles)).
- `spaces` has one room in it, and `send` says how much of a part goes there.
- `motifs` has three short tunes, which the sections play by name.
- `sections` has three sections. `A2` is `like` `A` and says only what is
  different in it. `B` is like `A2`.
- `form` puts them in order. `A2` comes twice.
- `mix` runs all of it through a tape and says how loud the whole is to be.

Both pieces, and the two further down, are files of the repository:
[two-dusty-bars.json](../examples/pieces/two-dusty-bars.json),
[kettle-on-the-stove.json](../examples/pieces/kettle-on-the-stove.json),
[kettle-late-at-night.json](../examples/pieces/kettle-late-at-night.json) and
[dusty-bars-cut-up.json](../examples/pieces/dusty-bars-cut-up.json). None of them
needs a sound of your own, so they render anywhere.

## How a document is read

All of it is read at once, and all there is to say of it comes in one answer,
each thing with its place in the document. What stands beside a name that nothing
has, such as the `params` of an effect that does not exist, can be read only once that
name is put right, so a mistake there is told a round later. There are two kinds:

- **Wrong** stops it. Nothing is rendered until it is put right.
- **Mended** had one sensible reading, which was taken. It is told, and the piece
  is made.

These hold everywhere:

- **A beat is a quarter note** in every meter. A bar of 4/4 has four, one of 3/4
  or 6/8 has three, and one of 7/8 has three and a half. Lengths are in beats,
  and places are counted from the start of the section, which is beat 0.
- **A number outside its range** is either _brought in_, which means brought to
  the nearer end and told, or _refused_, which means wrong. The tables say which.
- **A field takes a decimal**, so a third is 0.3333. Only in the text of notes, chords and
  cuts can a length or a place be a fraction: `C4:1/3`.
- **A number, `true` or `false` in quotes** is read as if it had none. A percent is not:
  `"pan": 30` is 0.3, and `"pan": "30"` is 1.
- **A control from 0 to 1 that has no unit** takes percent as well, in `params` and in a
  move: over 2 and up to 100 it is divided by 100, so 60 is 0.6. What lies over 1 and up to
  2 is brought to 1, and that is told: 1.2 percent is written 0.012.
- **One thing alone** is read as a list of it where a list is meant:
  `"effects": "tape"`.
- **The engine's own words**, which are its devices, presets, controls and roles,
  are read whatever their capitals, spaces and signs. The names you give yourself
  are read as you wrote them, except in `form`, where capitals do not count, and in
  [a change](#changing-a-piece), as is said there.
- **A name** of a part, a group, a space, a motif or a section holds letters, digits,
  spaces and `- _ . ' & +`. It starts with a letter or a digit, and ends with one of
  them or with `_`, `'` or `+`. Parts, groups and spaces cannot share a name, and none
  of them can be called `mix`.
- **`null`** is read as left out. Where a section says what a part plays, it is
  read as `"off"`.
- **The keys** `__proto__`, `constructor` and `prototype` are refused at any depth.
- **What is written and not heard** is told: a section that the form does not name, a
  part that no section plays, a motif that no part plays, a group with no part in it, a
  space that nothing is sent to.
- **What is left out** is as the tables say. That there is no title, no tempo or, with
  several sections, no form is told.

How large each thing can be, and how much is told at once, is under [limits](#limits).

The document that is kept beside the sound is yours with what was chosen written
in: the seed, the id of each sound, the preset as the engine spells it. A value that was
brought in stays there as you wrote it, so each later version tells it again.

## The document

<!-- fields: piece -->

| Field        | Takes                                                            | Left out                                         | Out of range | What it is                                                                                                                                            |
| ------------ | ---------------------------------------------------------------- | ------------------------------------------------ | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`      | text, up to 120 characters                                       | `"Untitled"`                                     | refused      | What it is called. Its files are named after it                                                                                                       |
| `about`      | text, up to 4,000 characters                                     | nothing                                          | refused      | A note for whoever reads the document. The engine does nothing with it                                                                                |
| `tempo`      | 20 to 300                                                        | `100`                                            | refused      | Quarter notes a minute. A section can have its own                                                                                                    |
| `meter`      | text: `"4/4"`, `"3/4"`, `"7/8"`                                  | `"4/4"`                                          | refused      | The second number is 1, 2, 4, 8 or 16, and a bar lasts 0.5 to 16 beats                                                                                |
| `key`        | text: `"D minor"`, `"Bb"` ([keys](#keys))                        | none                                             | refused      | What `up` and `flip` of a motif move in, which note `"hold": true` holds, and what a loop is brought to. No written note or chord is changed by it    |
| `feel`       | fields of its own ([feel](#feel))                                | the values there                                 |              | How every part is played that does not say otherwise                                                                                                  |
| `performing` | `true`, a hand, or fields of its own ([performing](#performing)) | nobody: each part keeps to its [feel](#feel)     |              | Who plays it, and how far ([performing](./performing.md))                                                                                             |
| `parts`      | names, up to 32                                                  | needed                                           | refused      | What plays ([parts](#parts))                                                                                                                          |
| `groups`     | names, up to 16                                                  | none                                             | refused      | What several parts go through together ([groups](#groups))                                                                                            |
| `spaces`     | names, up to 8                                                   | none                                             | refused      | Rooms and echoes that parts are sent to ([spaces](#spaces))                                                                                           |
| `motifs`     | names, up to 64                                                  | none                                             | refused      | Short tunes that sections play by name ([motifs](#motifs))                                                                                            |
| `sections`   | names, up to 64                                                  | needed                                           | refused      | What is played ([sections](#sections))                                                                                                                |
| `form`       | text, or a list, up to 400                                       | each once: numbers first, then others as written | refused      | The order of the sections ([form](#form))                                                                                                             |
| `loop`       | `true` or `false`                                                | `false`                                          | refused      | Whether it goes round. What still rings at its end is then heard over its start, a pickup before its start over its end, and fades are left out       |
| `mix`        | fields of its own ([the mix](#the-mix))                          | the values there                                 |              | How loud the whole is, what it goes through and how it fades                                                                                          |
| `seed`       | a whole number, 0 to 4,294,967,295                               | `1`                                              | refused      | Where chance is drawn from: the small shifts of `feel`, an arpeggio in random order, the walk of a bass. The same document sounds the same every time |
| `format`     | `1`                                                              | `1`                                              | refused      | The version of the format                                                                                                                             |

## Parts

A part that is a text is its sound and nothing else: `"bass": "string-bass"` is
`"bass": {"sound": "string-bass"}`.

<!-- fields: part -->

| Field        | Takes                                                                                                         | Left out                            | Out of range | What it is                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------- | ----------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| `sound`      | text, up to 400 characters                                                                                    | needed                              | refused      | What plays it ([below](#what-a-part-can-play))                                                                                  |
| `preset`     | text                                                                                                          | the instrument as it comes          | refused      | A preset of the instrument, by its name                                                                                         |
| `params`     | controls of the instrument, by name                                                                           | as the preset has them              | brought in   | What is set apart from the preset. A control is named by its key or as its panel prints it, and one with named settings by word |
| `role`       | a word ([roles](#roles))                                                                                      | what its name says, or its sound is | refused      | What it is in the mix                                                                                                           |
| `level`      | -40 to 12                                                                                                     | `0`                                 | brought in   | In dB from where its role puts it                                                                                               |
| `pan`        | -1 to 1                                                                                                       | `0`                                 | brought in   | From left to right. Past 2, up to 100 to either side, it is read as percent, and from 1 to 2 it is all the way to that side     |
| `effects`    | a list, up to 16 ([effects](#effects))                                                                        | none                                | refused      | What it goes through, after the effects its preset has                                                                          |
| `send`       | -80 to 12 for each space, as in `{"room": -14}`                                                               | none                                | brought in   | How much of it goes to a space, in dB ([spaces](#spaces)). A name alone or a list of names is sent at -12                       |
| `duck`       | the name of a part, a list of names, or fields of its own ([duck](#duck))                                     | none                                | refused      | What it steps back for                                                                                                          |
| `feel`       | fields of its own ([feel](#feel))                                                                             | as the piece has it, field by field |              | How it is played                                                                                                                |
| `range`      | 3 to 40                                                                                                       | as what plays it has it             | brought in   | How many dB louder it is at `ff` than at `pp` ([range](#range))                                                                 |
| `pedal`      | a word, a number of beats from 0.5 to 32, a list of beats, or fields of its own ([pedal](#the-sustain-pedal)) | none                                | refused      | How it uses the sustain pedal                                                                                                   |
| `moves`      | what changes over the whole piece, by the name of the control ([moves](#over-the-whole-piece))                | none                                | refused      | A filter that opens from the first bar to the last, a sound that goes from side to side                                         |
| `performing` | the same as the piece's ([performing](#performing))                                                           | as the piece has it                 |              | Who plays this part, where another hand plays it than its sound says, or nobody (`false`)                                       |
| `group`      | the name of a group ([groups](#groups))                                                                       | none                                | refused      | What it goes through together with others                                                                                       |

### What a part can play

`sound` is looked for in this order:

1. **An instrument that ships**, by its id or its name: `felt-piano`. These take a
   `preset` and `params`. [devices.md](./devices.md) lists them all.
2. **A preset of the factory bank**, by its id or its name: `ember-tine-keys`. It brings an
   instrument and effects with it, and has no presets of its own
   ([factory.md](./factory.md)).
3. **What the tools find**: a file, something that was made, a
   [sound recipe](./sound-recipes.md) that ships, an instrument that was
   [made of your recordings](./sound-library.md#made-with-one-call), a sound of your own
   library, or plain words ([the order](./headless.md#make_music-and-make_sound)).

`checkPiece` in code knows the first two and nothing else, unless it is handed a
`finder`.

Two commands find what to write here. The first looks through both kinds by words. The
second prints the presets of an instrument and its controls, each with its range:

```sh
live-mix find-sounds text="warm slow pad" kind=instrument
live-mix describe-sounds sounds='["felt-piano"]'
```

An instrument that ships plays any note. The second command says between which ones it is
at home, and one far outside them is played all the same, with nothing said of it.

An instrument of your own library has no presets, and its `params` are those of
[`zone-sampler`](./zone-sampler.md#parameters). A note of a bow, a breath or a voice that is held for
longer than its recording lasts is told, with its second and with how much of it is missing.

What is not an instrument is a **recording**, and has no `preset` and no `params`.
With `"hold": true` it runs from the start of the section:

- **A loop with a beat** goes round, brought to the tempo and the key of the section.
- **A bed with no beat**, such as rain, goes round for as long as it is held.
- **Anything else** runs once. Single notes that somebody played with rests between them come
  where they came in the recording, and not by the beat of the piece. The answer says so once,
  with the call that [makes an instrument of them](./sound-library.md#out-of-one-recording) for
  a tune of your own.

Notes and steps strike a recording: each starts it again from its beginning. A loop then
plays at its own tempo, which is hardly ever what is meant.

A step plays it as it was recorded, and a [cymbal](#cymbals) as one that was struck
about as hard. A note moves it up or down, as a tape would, where the recording has a
note of its own, or a key, which counts as its root nearest to C4. It goes two octaves
each way, and a note beyond is refused:
`C4 is outside what "Glasses clink" has, G4 to G8`. A recording with neither, such as a
door, sounds the same for every note. A single note whose file says where it goes round
is an instrument here, and lasts for as long as it is written.

A loop comes to the tempo of a piece when that lies between 80 and 133 percent of
its own, counted at half or double where that is nearer: one of 100 BPM fits from
80 to 133 ([what is done to it](./sound-library.md#a-loop-in-a-piece)). All of them can
also be cut into pieces ([a cut](#a-cut)).

### Roles

Each part lies at a certain depth in the mix before anything is said of its
`level`: a tune in front, a pad behind it. Which depth is up to its role. That is
`role` where it is written. Else it is what the name of the part says, with a
number after it or without, so `pad 2` is a pad. A number alone says nothing, except
the one that a deep bass drum with a long tail goes by, which is a bass. Else it is
what its sound usually is. A kit stays with the drums whatever its part is called. One that is
called after a single drum of it, such as `closed hat` or `crash`, is as loud as a whole kit
unless it says its `role` or its `level`, which is told.

A recording goes by its [family](./sound-library.md#what-is-worked-out-about-a-sound), which
its name, its folders and what is heard in it tell. A sound recipe that ships is judged the
same way. A door can come out as a `texture` then, which lies far back in the mix. Write the
`role` of one that has to be heard.

<!-- table: roles -->

| Role         | Under the mix, in LU | Other words for it                                  |
| ------------ | -------------------- | --------------------------------------------------- |
| `lead`       | 6                    | melody, tune, solo, theme, topline, hook            |
| `voice`      | 5                    | vocal, vocals, vox, singer, speech                  |
| `bass`       | 8                    | bassline, sub, sub bass, low end                    |
| `drums`      | 6                    | drum, drum kit, kit, beat, groove, break            |
| `kick`       | 6                    | kick drum, bass drum, bd                            |
| `snare`      | 6, 2 under the kick  | clap, snare drum, backbeat                          |
| `hats`       | 6, 10 under the kick | hat, hihat, hihats, hi hats, ride, cymbals          |
| `percussion` | 6, 8 under the kick  | perc, shaker, congas, bongos, toms, tambourine      |
| `chords`     | 10                   | keys, piano, guitar, organ, harmony, rhythm, stabs  |
| `pluck`      | 11                   | arp, arpeggio, plucks, harp, mallets, sequence      |
| `bell`       | 12                   | bells, chimes, glass                                |
| `pad`        | 13                   | pads, strings, choir, warmth, bed                   |
| `drone`      | 14                   |                                                     |
| `effect`     | 13                   | effects, fx, sfx, riser, impact, sweep, transition  |
| `texture`    | 20                   | textures, ambience, atmosphere, noise, foley, field |

These depths are choices of this package and no standard. Parts of one role share
one: two pads lie where one pad would, and are as loud as each other. The five
kinds of drums share one as well, so `kick`, `snare` and `hats` as three parts lie
together where one kit does.

Each part is measured by itself first, over the whole piece and where it sounds.
So what a preset puts out, how hard it is played and what its effects do to it
change nothing about its depth. Only `level` does.

A sound that is all peak has next to no loudness: the tick of a clock, a click, a snap
of the fingers. By its loudness alone it would be brought up until it stands far over
everything else. So no part is brought further up than its peaks allow. They come to 12
dB over the mix at most for `percussion`, `hats` and an `effect`, and to 16 dB for
everything else, counted from where the depths in the table are counted from. That holds
wherever the part is panned to. The `level` of such a part counts from where it has come
to. A groove is left as its kit has it: where two drums of a kit or more are struck, in
one part or in several, none of them is held back. A tick that is only meant to be in
the room is still played like a drum there, and takes a lower `level`.

### Feel

What a hand adds to what is written. A part takes over each field it leaves out
from the `feel` of the piece.

<!-- fields: feel -->

| Field   | Takes       | Left out | Out of range | What it is                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ------- | ----------- | -------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `swing` | 0.5 to 0.75 | `0.5`    | refused      | The share of a pair of notes that the first of them takes. 0.5 is straight, 0.56 a light swing, and triplets are 0.67. 50 to 75 is read as percent                                                                                                                                                                                                                                                                                                                                                      |
| `grid`  | 1/16 to 2   | `0.5`    | refused      | The beats of one half of a pair: 0.5 swings eighths, 0.25 sixteenths                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `loose` | 0 to 1      | `0.2`    | brought in   | How far notes stray in time: at 1 by up to 30 ms, and never by more than a quarter of the way to the next                                                                                                                                                                                                                                                                                                                                                                                               |
| `touch` | 0 to 1      | `0.2`    | brought in   | How far they stray in how hard they are played: at 1 by up to 0.4 of full                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `shape` | 0 to 1      | `0.5`    | brought in   | How far phrases grow and fall. They end at rests, or after four bars. At 1 one is up to 42 percent harder at its highest note and as much softer at its end, and the first beat of a bar up to 16 percent harder. A long note of a pad, a drone, a lead, a voice or a texture swells with it: at 0.5 one of twelve seconds rises by 7 dB to its middle and falls by 9, and at 0 it stays level. Not for a kit. Where a hand [performs](#performing) the part, it is how far the hand lets a phrase grow |
| `late`  | -60 to 60   | `0`      | brought in   | Milliseconds behind the beat, and before it under 0. What is held does not move                                                                                                                                                                                                                                                                                                                                                                                                                         |
| `roll`  | 0 to 400    | `0`      | brought in   | Milliseconds from the lowest note of a chord to its highest, and half of its time at most                                                                                                                                                                                                                                                                                                                                                                                                               |

The pairs of a swing are counted from the start of the section and not of each bar. In a
bar of 7/8 with a `grid` of 0.5 every second bar then begins inside a pair, and its first
beat comes late. Whatever lies inside a pair moves with it, triplets as well.

A cut follows `swing`, `grid` and `late`, and none of the others.

### Range

How much louder a part is where it is played hard than where it is played softly. Every
instrument has that in a way of its own: one of your library goes 16 dB from `pp` to `ff`, and
most of those that ship from 4 to 16. With `"range": 24` it is 24 dB, whatever plays the part,
and the other marks lie in between.

- It moves the loudness and not the tone: each note plays what it played before.
- How a phrase grows, and how far notes stray by `touch`, goes as much further. Where 28 dB are
  asked for, half the `touch` leaves notes of one mark about as even as they were.
- A hand that [performs](#performing) the part goes by it, and its own `depth` is not used. Nor
  does it make up then for keys that are louder than others, as some of the `felt-piano` are by
  13 to 24 dB. `describe_sounds` says so of an instrument of which it is true, and the check of a
  piece says it where a part leads on one and nothing makes up for its keys.
- A kit has none. How hard each drum is struck is said in its steps.
- `describe_sounds` tells how far the recordings of an instrument went from soft to hard before
  each was brought to one level, and what to write for that.
- What other programs call it is understood: a `dynamicRange` in dB, and an `amp_veltrack` or a
  `velocitySensitivity` in percent.

### A stroke of the felt piano

`felt-piano` is worked out and not recorded. By its preset and by the key a note of it comes at
once or swells up. Thirteen keys from C4 to C6 were struck alone at five strengths from 25 to
100, and each was timed until 10 ms of it were within 3 dB of its loudest 10 ms:

| Preset                                                 | The key in the middle | The slowest key                 |
| ------------------------------------------------------ | --------------------- | ------------------------------- |
| "Close and creaky", "Worn mono", "Old upright", "Lean" | 10 ms                 | 25 ms                           |
| "Intimate"                                             | 10 ms                 | 40 ms                           |
| "Felt", "Driven grand", "Hall"                         | 10 to 12 ms           | 196 to 222 ms, E4 played softly |
| "Half pedal", "Pedal down"                             | 10 to 37 ms           | 91 and 218 ms, E4 played softly |
| "Bare"                                                 | 20 to 22 ms           | 34 ms                           |
| "Glass upright"                                        | 18 to 21 ms           | 219 ms, E4 played softly        |
| "Still strings"                                        | 26 to 36 ms           | 44 ms                           |

Two of its `params` give a stroke where one is meant. They were tried on "Felt" and "Bare":

- **`"thump": 1`** is all of the knock of the hammer. No key of "Felt" took longer than 12 ms
  with it, and none of "Bare" longer than 20.
- **`"reverbMix": 0`** takes away the room of the piano itself, which swells under a soft note:
  E4 of "Felt" took 14 ms with it in place of 199. A `send` to a space of the piece gives the
  part a room again.

How much lies over the first partial of a note is up to `felt` and `hardness`. In "Bare" with
0.15 and 0.35 the octave over C5 was 37 dB under it at a strength of 40, which leaves little
more than a pure tone. With 0.06 and 0.55 it was 14 dB under it, and the note as loud. From key
to key that octave jumps, whatever is set: in "Bare" at the same strength it was 6 dB over D4
and 17 dB under E4.

### The sustain pedal

A note ends with its key. With a `pedal` it rings on for as long as that is down, or until the
same key is struck again. A change brings the pedal up with the stroke it stands on. It goes down
again 70 ms later, as players do it, and has the dampers off the strings 0.15 s after the stroke:
what is struck there rings on, and what rang before is damped. What is struck last rings to the
end of the bars, or for 8 seconds where that is longer. `"pedal": "chords"` is enough.

<!-- fields: pedal -->

| Field    | Takes                                                                             | Left out   | Out of range | What it is                                                                                                                               |
| -------- | --------------------------------------------------------------------------------- | ---------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `change` | `"chords"`, `"bars"`, `"beats"`, `"down"`, `"off"`, 0.5 to 32, or a list of beats | `"chords"` | refused      | When it is changed: with the harmony, once a bar, once a beat, every so many beats, or on the beats of the list. `"down"` never comes up |
| `depth`  | 0 to 1                                                                            | `1`        | brought in   | How far down it goes. Half of the way, low strings ring on and high ones die soon. From 2 up to 100 it is read as percent                |

The beats of a list count from the start of the section, and each is a change. One can say how
far down the pedal is from there on, as in `[[0, 1], [3, 0]]`: down from the first beat, up from
beat 3. It is up until the first of them where that one puts it down. With the harmony it is
changed at each of the `chords` of the section. Where it has none, it is changed where the part
plays another chord: at a new bass, where most of the tones are new, or on a bar line at any new
tone. Written chords are surer, since two broken chords in one bar with two tones in common are
taken for one. While something is struck it is changed at least once in two bars, and never twice
within half a second.

A kit has no pedal, and neither has a recording that is held or cut, which is told. An instrument
that rings by itself, such as `mallets`, sounds the same with one. One that sounds for as long as
its key is held, such as `organ`, goes on under it at full level, and ends with the last bar.

### Performing

`feel` is what a hand adds to what is written; `performing` is the hand itself.
With `"performing": true` on the piece, each part is played by the hand its own
sound says it is:

- **How hard.** The note that carries the line is struck harder as it climbs and
  softer as it comes home, and what lies under it is struck softer.
- **How loud that is.** An instrument is heard before it plays, so a phrase
  struck from soft to full is heard to go that way on nearly every one of them.
- **When.** The line comes first, a chord is spread under the hand, and notes are
  held into the next one or let go early.
- **The beat.** One clock is bent for all parts. The tempo leans into a phrase of
  whoever leads, is held on its last beat and slows a long way at the end of the
  piece. Where a kit, a loop or a part that nobody performs keeps time, it is
  even for everybody. With the role `drone`, `effect` or `texture` a kit and
  such a part keep none.

A wind, a singer and a lone string player sound one note at a time, also where what
plays them is a recording: a note ends where the next one takes over from it, and only
what is written together, or held under the notes that follow, is heard together. How
long each takes to go then is told by what comes next, unless the piece says it with a
`release` in the part's `params` or in `moves`. Strings are taken for one player where
the name or the tags of the recording say `solo`, or where the part does:
`"performing": { "hand": "strings", "solo": true }`. With `"solo": false` there are
several, and their notes go over into each other
([one voice](./performing.md#one-voice-pieceone-voicets)).

A part can name another hand (`"strings"`, `"winds"`, `"guitar"`, `"plucked"`,
`"keys"`, `"piano"`, `"drums"`), ask for a share of each thing, or say `false`
and be left to its [feel](#feel). For one that plays like a machine, set
`loose`, `touch` and `shape` to 0 there as well. A hand that the piece names
plays all of it but its drums. What each share is, whose hand plays which sound,
and where each figure comes from, is on the page of
[performing](./performing.md).

With `performing` on, leave the hand out of the notes themselves: a `roll`, and
a loudness written on each note, are added to what the performing does. Both
hands of one player are one part, as two texts of its list. A left hand in a
part of its own is another player. Give that one a `late`, which is as late
under a hand as without one.

No share goes under 0. Notes that are to be shorter than they are written take a `hold`
under 1 where they are played, with a hand or without one: `{"notes": "C4 E4", "hold": 0.5}`.

A piece whose beat gives and takes comes out longer than it is written, by
seconds where it is slow. For an exact length, or beside a recorded take that
nothing stretches, write `"bend": 0` and `"close": 0`.

### Duck

A part can step back each time another one strikes, as a bass does for a kick.
`"duck": "kick"` is enough. A drum of a kit is named after its part, as in
`"drums.snare"`, or alone where only one kit of the piece has it. A kit named
alone means its kick. Each note, stroke and piece of a cut counts. A loop that is held
never strikes, which is told. A part that plays for this alone, and that nobody is to hear,
has a `level` of -30 or less, with that of its group added: the report calls it neither silent
nor hidden. A kit that strikes other drums too plays for more than this.

Several stand in a list, at most eight: with `"duck": ["keys", "kick"]` held strings
make room for the hand that plays the figure and for the kick, as far for one as for
the other. Where two strike close together, it goes down again from where it has come to.

<!-- fields: duck -->

| Field   | Takes                                                  | Left out                                            | Out of range | What it is                                                          |
| ------- | ------------------------------------------------------ | --------------------------------------------------- | ------------ | ------------------------------------------------------------------- |
| `by`    | the name of a part, a drum as above, or a list of them | needed                                              | refused      | What it steps back for                                              |
| `voice` | the name of a drum                                     | the kick of a kit, and every note of any other part | refused      | Which drum of `by` counts. In a list a drum is named after its part |
| `down`  | -40 to 40                                              | `6`                                                 | brought in   | How far, in dB. It goes down whichever sign it has                  |
| `back`  | 1/16 to 16                                             | `0.5`                                               | brought in   | The beats it takes to come back                                     |

### The drums of a kit

The keys of a kit are drums and not pitches, so a pattern names them. Three kits
ship, each with twelve:

<!-- table: drums -->

| Key | `drum-kit` | `club-kit` | `glitch-kit` |
| --- | ---------- | ---------- | ------------ |
| C4  | kick       | kick       | click        |
| C#4 | sub        | crash      | double       |
| D4  | snare      | snare      | pop          |
| D#4 | brush      | ride       | crackle      |
| E4  | rim        | rim        | pip          |
| F4  | closed hat | closed hat | cut          |
| F#4 | shaker     | shaker     | static       |
| G4  | open hat   | open hat   | buzz         |
| G#4 | clap       | clap       | zap          |
| A4  | low tom    | low conga  | chirp        |
| A#4 | tick       | cowbell    | stutter      |
| B4  | high tom   | high conga | bit          |

Other words for them are read as well:

<!-- table: drum words -->

| Drum       | Also                                                                                                  |
| ---------- | ----------------------------------------------------------------------------------------------------- |
| kick       | bd, bass drum, kick drum                                                                              |
| snare      | sd, sn, snare drum                                                                                    |
| rim        | rs, rimshot, side stick, cross stick                                                                  |
| closed hat | hh, ch, chh, hat, hats, hi-hat, hi-hats, closed hats, closed hi-hat, hat closed, hh closed, pedal hat |
| open hat   | oh, ohh, open hats, open hi-hat, hat open, hh open                                                    |
| clap       | cp, claps, hand clap                                                                                  |
| shaker     | shakers, maracas                                                                                      |
| low tom    | tom, floor tom, mid tom, lo tom                                                                       |
| high tom   | hi tom                                                                                                |
| low conga  | conga, conga low                                                                                      |
| high conga | conga high                                                                                            |
| crash      | crash cymbal, cymbal                                                                                  |
| ride       | ride cymbal                                                                                           |

A drum is not let go. It rings until it is struck again, for 8 s at most. Notes play a kit
too: the key says which drum, and the octave tunes it, so `C3` is the kick of `C4` an octave
down.

Some drums end another one. The closed hat of `drum-kit` and of `club-kit` ends the open hat
of the same part, and so does the shaker of `drum-kit`. In a kit out of recordings the file
says it ([what ends what](./instrument-formats.md#what-ends-what)), and in one that is
[made with one call](./sound-library.md#made-with-one-call) the hats do it unless it was told
otherwise. For such a kit this holds:

- It goes over all parts that play the kit, so that the hats can have a part of their own.
- What is written for the same moment sounds together, and nothing is ended.
- A drum that others end rings for all of its recording where none of them comes, also when it
  is struck again.

### Cymbals

Seven of the [sound recipes](./sound-recipes.md#cymbal) that ship are cymbals: `ride-cymbal`,
`ride-bell`, `flat-ride`, `crash-cymbal`, `crash-choke`, `splash-cymbal` and `cymbal-swell`. A
part plays one as it plays any recording, beside a kit or without one. It is written
`"ride": {"sound": "ride-cymbal"}`, and in a section `"ride": {"steps": "x.o.x.o."}`.

In a part the words `crash` and `splash` lead to them as well
([in plain words](./headless.md#make_music-and-make_sound)), and not to a car or to water.

None of them has a note, so they stand in every key. The `ride` of `club-kit` rings at four,
D7, A7, E8 and G8, which only the `tune` of the kit moves. Where the strongest of them lie
outside the key, [the report says so](./report.md#a-drum-that-rings-at-notes-of-its-own).

- **How hard a step is says what is struck**, and not only how loud it is. An `o` is a soft
  stroke, and darker. An `x` is struck as the recipe says, and an `X` is a full stroke, the
  brightest. What lies between goes to the nearest of the three. Each is there in four takes,
  which are played in turn, and no two of the twelve are one stroke turned up or down.
- **It rings on** when it is struck again, until it has rung out. So does a sound that was made
  here with a layer `cymbal`, which has only the stroke that it was made with. A note with a
  length, as in `C4:1`, is stopped by a hand after that.
- **It lies as deep as [`hats`](#roles)** do, unless the part has another `role`.
- **`cymbal-swell` is full 3 s after it begins**: two mallets roll on it from nothing. So it
  begins that long before what it leads to, which is 6 beats at 120. One that is shorter is
  [made from it](./sound-recipes.md#starting-from-another-recipe) with another `roll`.

## Effects

An entry of `effects` is one of these. The sound goes through them in the order of
the list.

<!-- try: effects -->

| Written                                        | What it is                                                                                                                            |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `"tape"`                                       | An effect as it comes, by its id                                                                                                      |
| `{"device": "tape", "preset": "Quarter inch"}` | One of its presets                                                                                                                    |
| `{"device": "tape", "params": {"drive": 0.6}}` | One with controls set                                                                                                                 |
| `"Long plate"`                                 | A chain of the factory bank, by its name or its id, `long-plate`. It stands for the effects in it and takes no preset and no controls |

<!-- fields: effect -->

| Field    | Takes                              | Left out               | Out of range | What it is                        |
| -------- | ---------------------------------- | ---------------------- | ------------ | --------------------------------- |
| `device` | the id of an effect, or of a chain | needed                 | refused      | Which one                         |
| `preset` | text                               | the effect as it comes | refused      | One of its presets, by name       |
| `params` | controls of the effect, by name    | as the preset has them | brought in   | What is set apart from the preset |

An instrument is no effect, and an effect is no instrument: either in the other's place is
refused. A few effects, such as `swell`, share their name with something that sounds, and as a
`sound` that is played. [devices.md](./devices.md) lists the effects, but for nine that are
made of a browser's own nodes: `compressor`, `gate`, `ducker`, `filter`, `eq3`,
`parametric-eq`, `delay`, `convolver-reverb` and `utility`. These find an effect or a chain by
words, and print the presets and the controls of an effect:

```sh
live-mix find-sounds text="warm old tape" kind=effect
live-mix describe-sounds sounds='["tape","compressor"]'
```

## Spaces

A space is a room or an echo that several parts share. Each is sent there by its
`send`. Only what the space makes comes back: the sound itself is heard already.

<!-- fields: space -->

| Field     | Takes                                                                    | Left out               | Out of range | What it is                                                                                                               |
| --------- | ------------------------------------------------------------------------ | ---------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `device`  | the id of an effect, or of a chain                                       | needed                 | refused      | The room or the echo. A text in place of all the fields is this alone: `"spaces": {"room": "hall-reverb"}`               |
| `preset`  | text                                                                     | the device as it comes | refused      | One of its presets                                                                                                       |
| `params`  | controls of the device, by name                                          | as the preset has them | brought in   | Set `mix` only to let the sound through as well: left out, the last reverb or delay of the space gives back nothing else |
| `effects` | a list, up to 16                                                         | none                   | refused      | What comes after it                                                                                                      |
| `level`   | -60 to 12                                                                | `0`                    | brought in   | How loud it comes back, in dB from where the sends put it                                                                |
| `moves`   | what changes over the whole piece, [as of a part](#over-the-whole-piece) | none                   | refused      | A room that gets longer                                                                                                  |

A `send` says what is heard and not what goes in. Each part is tried in each of
its spaces first, on the 12 s that have the most in them, and turned up or down
there by up to 24 dB. A part sent at -12 dB then has its room 12 dB under itself,
whichever room it is.

**A room** is a reverb: `expanse`, `plate-reverb`, `hall-reverb`, `spring-reverb`. No two have
the same controls, and `describe-sounds` prints those of each, [as of any effect](#effects). The
hall has no `decay` and rings for as long as its `lowDecay` and its `midDecay` say, 1 s at
the least, and it begins at least 20 ms after the sound (`preDelay`). For a small room take
another one, such as the plate with its preset `Tight room`. A word such as "reverb", "echo",
"EQ" or "distortion" names no effect: it is answered with some that there are, each with two
words on what it is.

**An echo** is a delay: `delay`, `tape-echo`. None follows the tempo of the piece. Its time is
written in the unit of the control, `timeSec` of the one in seconds and `time` of the other in
milliseconds: 60 divided by the tempo is a beat in seconds. Three quarters of a beat at 88 BPM
are 0.51 s:
`"spaces": {"echo": {"device": "delay", "params": {"timeSec": 0.51, "feedback": 0.4}}}`.

## Groups

A group is what several parts go through together: the drums through one
compressor, or a band through one tape. A part names its group. The group does not
list its parts.

<!-- fields: group -->

| Field     | Takes                                                                    | Left out | Out of range | What it is                                                    |
| --------- | ------------------------------------------------------------------------ | -------- | ------------ | ------------------------------------------------------------- |
| `effects` | a list, up to 16                                                         | none     | refused      | What its parts go through together                            |
| `level`   | -40 to 12                                                                | `0`      | brought in   | All of them up or down, in dB from where their roles put them |
| `moves`   | what changes over the whole piece, [as of a part](#over-the-whole-piece) | none     | refused      | One filter that opens over all of them                        |

## The way through the mix

1. An instrument plays, through the effects its preset has.
2. The effects of the part. They always meet it at -20 LUFS.
3. `duck`.
4. The level: what the role says, with the `level` of the part and that of its
   group added.
5. `pan`.
6. From there to each space, by `send`, and to the group or straight into the mix.
7. The effects of the group, which meet its parts together at -20 LUFS. How much
   louder or softer they make them is measured and taken back.
8. The effects of the mix. The parts together meet them at -20 LUFS, and what the spaces
   give back is added to that. The levels count there as they are written. Where
   [moves](#moves) take that of a part, of a group or of the `mix` up or down, in a section or
   [over the whole piece](#over-the-whole-piece), the effects are met by as much more or less.
   With `into` in [the mix](#the-mix) the moves and the spaces count too, and all of it comes
   there as loud as that says. A [ready chain](#a-chain-by-name) says it.
9. The loudness of the whole, and its ceiling.

Three things follow from that order:

- An effect changes how a part sounds, and not how loud it is. A compressor works
  as hard on a soft part as on a loud one, and only `level` moves a part. One with no
  `knee` written has one of 30 dB and comes in so slowly that a gentle one takes next to
  nothing: with a `threshold` of -18 and a `ratio` of 1.5 it takes 0.2 dB off a peak at -6 dB,
  and 3 dB with `"knee": 6`. Where that is so, the check tells it.
- What a group's effects cut is still heard in the spaces, since a part is sent
  there before it comes to its group.
- Where the effects of a group hold it back more than usual, as when a filter shuts,
  no more than 6 dB is made up. A group that is meant to vanish does.

## Motifs

A motif is a short tune under a name, written in [the text of
notes](#the-text-of-notes). A section plays it by that name, as it is or
[turned](#a-motif). It is as long as it is written, and its bar
lines are those of the meter of the piece, also in a section with another one.

A motif that begins before the bar is written without bar lines, as `call` is in the
kettle, and played with an `at` under 0 in a section that has a `pickup`. With a bar line
after the upbeat, that is a bar with too few beats: it gets a rest at its end, and the
tune has a hole.

## Sections

<!-- fields: section -->

| Field    | Takes                                                                                                  | Left out                     | Out of range | What it is                                                                                                                        |
| -------- | ------------------------------------------------------------------------------------------------------ | ---------------------------- | ------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `bars`   | a whole number, 1 to 512                                                                               | as many as its `chords` have | refused      | How long it is                                                                                                                    |
| `chords` | text, or a list with the text of each bar                                                              | none                         | refused      | What parts that [follow](#following-the-chords) play ([chords](#chords))                                                          |
| `play`   | what each part plays, by the name of the part                                                          | every part rests             | refused      | See [below](#what-a-part-plays)                                                                                                   |
| `moves`  | what changes on the way, by name ([moves](#moves))                                                     | none                         | refused      | A part that comes up, a filter that opens                                                                                         |
| `pedal`  | how each part uses it, by the name of the part, as in `{"keys": "bars"}` ([pedal](#the-sustain-pedal)) | as the part has it           | refused      | The sustain pedal, for those that use it otherwise in this section                                                                |
| `like`   | the name of a section                                                                                  | none                         | refused      | Takes over all that this one does not say, and of `play`, `moves` and `pedal` each entry by itself. The other may be further down |
| `pickup` | 0 to the beats of one bar                                                                              | `0`                          | refused      | Beats before its first bar in which it begins already. They are played over the end of the section before it                      |
| `tempo`  | 20 to 300, or a list of two                                                                            | as the piece has it          | refused      | With two it goes evenly from the one to the other, from its first beat to its last                                                |
| `meter`  | text: `"3/4"`                                                                                          | as the piece has it          | refused      | As that of the piece                                                                                                              |
| `key`    | text: `"F major"`                                                                                      | as the piece has it          | refused      | As that of the piece                                                                                                              |

A part that a section says nothing of rests in it. In a section that is `like`
another, `"off"` makes one rest that plays in the other. What is written for a kit there
takes the place of all its rows, and those that fall silent are told. A move that it takes over is
stopped by another value for it, such as 0 for a level: `null` leaves it as it is.

A piece whose first section has a pickup begins that much earlier. A tempo that
changes and a loop do not go together: a part that holds or cuts a loop needs one
tempo from the start of the section to its end.

### Form

The order of the sections, by name. Spaces, commas and bar lines set them apart,
and `*` or `x` with a number repeats one. A name with a space in it is read whole. A
list of names is the same.

<!-- try: forms -->

| Written               | What it is                                            |
| --------------------- | ----------------------------------------------------- |
| `"A A2 B A2"`         | Four sections, one of them twice                      |
| `"A*2 B A2 x2"`       | Repeats. A space may stand on either side of the sign |
| `"A, A2 \| B, A2"`    | The same as the first                                 |
| `["A", "A2 B", "A2"]` | A list, in which each entry can hold several          |

Letters without spaces, `"AABA"`, are read as sections where each of them names
one. There are no brackets: A and B played twice are `"A B A B"`. A section that the form
does not name is not heard.

## What a part plays

An entry of `play` is a text or an object, or a list of those, which sound
together. An object says one thing: it has `notes`, `steps`, `follow`, `motif`,
`hold` or `cut`, and only one of them.

<!-- try: plays -->

| Who plays  | Written                                                   | What it does                                                                          |
| ---------- | --------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| instrument | `"C4:2 E4 \| G4:4"`                                       | [Notes](#the-text-of-notes)                                                           |
| instrument | `{"notes": "C4:2 E4 \| G4:4", "hold": 0.5}`               | Notes with more said of them                                                          |
| instrument | `{"notes": [[0, 1.5, "C4"], [1.5, 0.5, "E4", 90]]}`       | Notes as a [list](#notes-as-a-list)                                                   |
| kit        | `{"steps": {"kick": "x..x", "snare": "..x."}, "step": 1}` | A [row of steps](#steps) for each drum                                                |
| instrument | `{"follow": "chords"}`                                    | [Follows](#following-the-chords) the chords of the section. `"chords"` alone does too |
| instrument | `"call"`                                                  | The motif of that name                                                                |
| instrument | `{"motif": "call", "up": 2, "at": [0, 4]}`                | A motif, [turned](#a-motif) and at its places                                         |
| instrument | `{"hold": "C3"}`                                          | One note from the start of the section to its end ([held](#held))                     |
| recording  | `{"hold": true}`                                          | The recording itself, from the start of the section                                   |
| recording  | `"x... x..."`                                             | A row of steps: the recording is struck at each                                       |
| loop       | `"0-2 2-4 \| 4-0"`                                        | Pieces of a loop, [cut](#a-cut)                                                       |
| anything   | `"off"`                                                   | Rests. Capitals do not count                                                          |
| instrument | `["C4:2 E4 \| G4:4", {"follow": "bass"}]`                 | Several things at once                                                                |

A text is read as the first of these that it fits: `off`, the name of a motif, a way
to follow the chords, `hold`, a row of steps, pieces of a recording, notes. So a
motif that is misspelled is read as notes, and what is told is that its name is no
note.

## The text of notes

Notes stand one after another with spaces between them. What is said of a note
stands right after it, with no space.

<!-- try: notes -->

| Written                          | What it says                                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `C4` `g3`                        | A note: a letter from A to G and its octave. `C4` is middle C, MIDI 60. They go from `C-1` to `G9`                                                |
| `F#3` `Bb2` `F##3` `Bbb2` `Fx3`  | One or two sharps or flats between the two, and `x` for a double sharp. The printed signs ♯ and ♭ are read as well                                |
| `60`                             | The same as a number, 0 to 127. One under 12, or one behind a length and a comma, is told, since it was likelier meant for a length               |
| `C4:1.5` `C4:.5` `C4:1/3`        | A length in beats. It holds for every note, chord and rest after it, until another is written. Before the first it is 1                           |
| `C4@80` `C4@mf`                  | How hard, for this note alone: a whole number from 1 to 127, or a mark                                                                            |
| `C4:2@80` `C4@80:2`              | Both, in either order                                                                                                                             |
| `[C4 E4 G4]:2@80`                | Notes struck together. What is said of them stands after the bracket                                                                              |
| `[C4@50 E4 G4@100]:2@80`         | One of them can say for itself how hard it is struck. How long they are is said of all. A number by itself in a chord is a note, 60 for C4        |
| `r` `r:2`                        | A rest                                                                                                                                            |
| `C4:4 \| D4:2 E4`                | A bar line. It holds each bar to its beats: one with too few gets a rest at its end and is told, and one with too many is refused                 |
| `C4:4~ \| C4:1 D4 E4 F4`         | `~` ties a note to the same one after it, over a bar line and not into the next section. It stands last. In a chord it ties what the next has too |
| `C4:8 \| D4:4`                   | A note, a chord or a rest that stands alone in its bar may last several bars. These are three                                                     |
| `(C4:1 D4)*2` `(C4:4 \| D4:4)*2` | A group, and how often it is played. Groups can stand in each other                                                                               |
| `C4:1, D4, E4`                   | Commas and new lines are read as spaces                                                                                                           |

The marks, and the numbers they stand for:

<!-- table: marks -->

| `ppp` | `pp` | `p` | `mp` | `mf` | `f` | `ff` | `fff` |
| ----- | ---- | --- | ---- | ---- | --- | ---- | ----- |
| 16    | 33   | 49  | 64   | 80   | 96  | 112  | 127   |

A note of which nothing is said is played at 0.72 of full, which is 91.

How a text goes into its section:

- **One that is too short comes again** until the section is full, and that is told.
  One that is too long is refused.
- **Without a bar line** a text is one run. A rest fills the last bar it reaches.
- **An empty bar**, with nothing between two lines, is a rest. Where the section has no
  room for one, it is taken for a bar that the note before it fills: in three bars
  `C4:8 | | D4:4` is `C4:8 | D4:4`.
- **In a section with a pickup** a first bar that is no longer than the pickup is
  played in it, before beat 0, and does not come again with the rest.

There is no sign for a pedal in a text. A part has its [`pedal`](#the-sustain-pedal)
for that, and without one a chord is written as long as it is to sound.

<!-- fields: notes -->

| Field      | Takes           | Left out | Out of range | What it is                                                                                                                                 |
| ---------- | --------------- | -------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------ |
| `notes`    | text, or a list | needed   | refused      | The notes. A text alone in place of the object is this field                                                                               |
| `velocity` | 0.01 to 127     | `0.72`   | brought in   | How hard the notes are played that say nothing of it. Up to 1 it is a share of full, and over 1 it counts to 127. Of a list it is not used |
| `hold`     | 0.05 to 1.5     | `1`      | brought in   | The share of its time that each note lasts: 0.5 is short, and over 1 runs into the next                                                    |

Two scales meet here. In the text `@1` is the softest there is, and beside it
`"velocity": 1` is the hardest.

### Notes as a list

Each entry is `[at, beats, note, velocity]`, or an object with those names. `at` is
the beat of the section, and `velocity` can be left out: `[1.5, 0.5, "E4", 90]`.

A list is exact. It is played once and never repeated, bars are not counted, and a
note may ring on past the end of the section. The velocities go from 1 to 127. When
one of them lies between 0 and 1, each that is not over 1 is read as a share of full, and
that is told: `1` is then the hardest and `90` is still 90. Where none does, `1` is the softest
there is, and that is told as well: full is 127.

## Steps

One row for each drum, or for each note of an instrument. The row of a recording
needs no name.

<!-- table: steps -->

| Sign | What it is     | How hard |
| ---- | -------------- | -------- |
| `x`  | A stroke       | 0.72     |
| `X`  | A hard one     | 0.96     |
| `o`  | A soft one     | 0.42     |
| `.`  | A rest         | 0        |
| `-`  | A rest as well | 0        |

Spaces in a row do not count, and bar lines hold each bar to its steps as they do in
notes. Without them a row that goes evenly into a bar repeats in it: `x...` strikes on
every beat. One or several whole bars come again until the section is full, which is told.
So is a row that falls short of a bar, and is filled with rests. A group is written as in notes
too, with how often it is played behind it: `(x...)*4` is `x... x... x... x...`, in a `rhythm`
as well.

<!-- fields: steps -->

| Field   | Takes                                    | Left out | Out of range | What it is                                                                                                |
| ------- | ---------------------------------------- | -------- | ------------ | --------------------------------------------------------------------------------------------------------- |
| `steps` | rows, by the name of a drum or of a note | needed   | refused      | `{"kick": "x...", "snare": "..x."}`, or `{"C3": "x..x..x."}` for an instrument                            |
| `step`  | 1/32 to 4                                | `0.25`   | refused      | The beats of one sign. It has to go evenly into a bar: 0.5 for eighths, 0.3333 for the thirds of triplets |
| `hold`  | 0.05 to 1.5                              | `1`      | brought in   | The share of a step that a note of an instrument lasts. A drum and a recording ring out all the same      |

## Following the chords

The part works out its own notes from the `chords` of the section.

<!-- table: styles -->

| `follow` | Plays between | Also written                         | What it does                                                                               |
| -------- | ------------- | ------------------------------------ | ------------------------------------------------------------------------------------------ |
| `chords` | D3 to D5      | chord, pad, pads, block, comp, stabs | Strikes each chord as one                                                                  |
| `strum`  | E2 to E5      | strummed, strumming                  | The same string by string. Of the strokes on one chord every second goes from the top down |
| `arp`    | G3 to C6      | arpeggio, arpeggiated                | One note at a time                                                                         |
| `bass`   | E1 to D3      | bassline, roots                      | The lowest note of its range that the chord stands on: its root, or the note after a slash |

Each chord is set out so that as little as possible moves from the one before it, in
the same section or in the section before. Notes under C3 stand at least three
semitones apart. Where two low notes of a chord would lie a half step apart, an octave and a
half step, or lower still a major seventh, it is set out in the nearest way in which none do,
if its range has one ([what is low](./report.md#what-has-a-reason)). With fewer notes than
the chord has, a plain fifth goes first, then the root, then what lies over the octave, and
the third stays the longest. With more, the root comes twice, and then the fifth.

`chords` of what is bowed, blown or sung go over into each other: those of
`chamber-strings`, `bowed-string`, `flute`, `clarinet`, `horns`, `hand-horn` and
`choir`. A voice that keeps its note goes on for as long as the chords of the section
have it. What is left is held under the next chord until that has come up, which is
three quarters of the `attack` of the instrument, and a quarter of that chord at most.
So little falls away between two chords: `chamber-strings` with a new chord every 3 s
fell by 1 to 7 dB from one to the next, and by 8 to 14 dB with each of them struck
anew. What is held on so is no note of the next chord. Nothing is told of it where it rubs
with one, and `read_notes` and the MIDI file have it end where that chord begins. A hand
that [performs](#performing) the part still lets go at the end of a phrase. With a
`rhythm`, an `every` or a `hold` each chord is struck anew, and `"hold": 1` alone has it so.
Every other instrument strikes each chord anew. Where its notes take long to
come up, it is softer for a moment at every change: a shorter `attack` or a longer
`release` in its `params` helps, and so does what stays the same as one long note in a
list of its own.

<!-- fields: follow -->

| Field      | Takes                                  | Left out                                                     | Out of range | What it is                                                                                                                                                 |
| ---------- | -------------------------------------- | ------------------------------------------------------------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `follow`   | `chords`, `strum`, `arp` or `bass`     | needed                                                       | refused      | The style                                                                                                                                                  |
| `range`    | two notes: `["C3", "A4"]`, `"C3-A4"`   | as in the table above, or what of it the sound has           | refused      | The lowest and the highest note. Where a sound has less than an octave of the usual ones, the part plays in the two octaves of it that lie nearest to them |
| `voices`   | a whole number, 1 to 8                 | `4`                                                          | brought in   | How many notes a chord has. Not for `bass`                                                                                                                 |
| `rhythm`   | text, up to 4,000 characters           | none                                                         | refused      | A row of [steps](#steps) to play the chords in, such as `"x..x..x."`. A chord under which no stroke falls is not heard, and nothing says so                |
| `step`     | 1/32 to 4                              | `0.25`                                                       | brought in   | The beats of one sign of `rhythm`                                                                                                                          |
| `every`    | 1/16 to 64                             | 0.5 for `arp`, 1 for a bass that moves, else once each chord | brought in   | The beats from one stroke to the next, counted from where a chord begins. A `rhythm` is taken before it                                                    |
| `hold`     | 0.05 to 1.5                            | `1`                                                          | brought in   | The share of the time to the next stroke that a note lasts. Written, it has every chord struck anew                                                        |
| `order`    | `up`, `down`, `up-down` or `random`    | `"up"`                                                       | refused      | The order of an `arp`                                                                                                                                      |
| `spread`   | 0 to 1                                 | `0.04`                                                       | brought in   | The beats from one string of a `strum` to the next, and half of its time for all of them at most                                                           |
| `line`     | `roots`, `octaves`, `fifths` or `walk` | `"roots"`                                                    | refused      | What a `bass` plays: one note, that note and its octave or its fifth in turn, or a walk that arrives at the next chord                                     |
| `velocity` | 0.01 to 127                            | `0.72`                                                       | brought in   | How hard an `x` is. `X` and `o` are harder and softer than it by as much as they are in the table of steps                                                 |

A field that belongs to another style does nothing, and is not told: an `order` for a
`bass`, or a `step` with no `rhythm`.

## A motif

<!-- fields: motif -->

| Field       | Takes                                       | Left out | Out of range | What it is                                                                                                                                                                    |
| ----------- | ------------------------------------------- | -------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `motif`     | the name of a motif                         | needed   | refused      | Which one                                                                                                                                                                     |
| `at`        | a beat of the section, or a list, up to 256 | `0`      | refused      | Where it begins, each time. In a section with a pickup it can lie under 0. Notes that would begin past the end are left out, which is told. One that began before it rings on |
| `up`        | a whole number, -28 to 28                   | `0`      | refused      | Steps of the key to move it by, so that it stays in the key. In a piece with none they are semitones                                                                          |
| `semitones` | a whole number, -48 to 48                   | `0`      | refused      | Semitones to move it by                                                                                                                                                       |
| `flip`      | `true` or `false`                           | `false`  | refused      | Upside down around its first note, in steps of the key. In a piece with none they are semitones                                                                               |
| `back`      | `true` or `false`                           | `false`  | refused      | From its end to its start                                                                                                                                                     |
| `stretch`   | 1/16 to 16                                  | `1`      | refused      | How many times as long it is: 2 is half as fast                                                                                                                               |
| `hold`      | 0.05 to 1.5                                 | `1`      | brought in   | The share of its time that each note lasts                                                                                                                                    |

They are done in this order: `flip`, `back`, `stretch`, `up`, `semitones`. A motif is
played once at each place and does not repeat to fill the section. Where nothing says when
it begins, and it is all that the part plays, the bars that it leaves empty are told, with the
places that fill them. How hard it is played stands in its own notes.

## Held

<!-- fields: hold -->

| Field  | Takes                               | Left out | Out of range | What it is                                           |
| ------ | ----------------------------------- | -------- | ------------ | ---------------------------------------------------- |
| `hold` | a note, a list, up to 12, or `true` | needed   | refused      | What sounds from the start of the section to its end |

- What is held in one section and the next goes on through both. It is not struck
  again.
- `true` is for a recording, which then plays as it was recorded. For an instrument it
  holds the first note of the key, and in a piece with no key it is refused.
- A note moves a held recording as it does [one that is struck](#what-a-part-can-play). A
  loop follows the key and no note, so a note beside one is left out.
- A number under 12 is no note. It is the share of its time that a note lasts, and
  stands beside `notes`, `steps`, `follow` or `motif`.

A sound that dies away by itself dies away when it is held too. Hold what goes on: a
pad, a drone, a choir, a bed.

## A cut

A recording can be cut into pieces, which are played in any order. This piece takes
the two bars from the top of the page, holds them for four bars and then cuts them
up. Make `two-dusty-bars` first, since its `break` is that:

<!-- example: examples/pieces/dusty-bars-cut-up.json -->

```json
{
  "title": "Dusty bars, cut up",
  "tempo": 94,
  "key": "F minor",
  "parts": {
    "break": "two-dusty-bars@1",
    "keys": { "sound": "tine-piano", "preset": "Bell tines", "pan": -0.3, "send": { "room": -12 } },
    "bass": { "sound": "ladder-bass", "preset": "Felt bass" }
  },
  "spaces": { "room": { "device": "hall-reverb", "preset": "Tight chamber" } },
  "sections": {
    "runs": {
      "bars": 4,
      "chords": "Fm9 | Dbmaj7 | Bbm9 | C7#9",
      "play": {
        "break": { "hold": true },
        "keys": { "follow": "chords", "range": ["C3", "G4"] },
        "bass": "F1:.75 r:1.25 Ab1:.5 C2 Eb2 F2 | Db2:1.5 r:.5 C2 Ab1:1.5 | Bb1:.75 r:1.25 Db2:.5 F2 Ab2 F2 | C2:1 r Bb1:.5 G1 E1:1"
      }
    },
    "cut": {
      "like": "runs",
      "play": {
        "break": "0-4 | 4-6 2-4 | (0-.5)*2 1-4 | 4-6 4-3 (3-3.25)*4",
        "keys": {
          "follow": "chords",
          "range": ["C3", "G4"],
          "rhythm": "x..x..x...x..... | x..x..x...x..... | x..x..x...x..... | x..x..x...x.x.x."
        }
      }
    }
  },
  "form": "runs cut"
}
```

```sh
live-mix make-music piece=dusty-bars-cut-up.json
```

A piece is written from where it begins to where it ends. Bars, groups, rests and
levels are written as in notes. Chords and ties are not there.

<!-- try: cuts -->

| What is cut | Written                | What is played                                                                                                              |
| ----------- | ---------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| loop        | `0-4`                  | From beat 0 of the loop up to beat 4                                                                                        |
| loop        | `4-0`                  | The same backwards                                                                                                          |
| loop        | `0-.5 1/2-1.25 r:2.75` | Places can be fractions                                                                                                     |
| loop        | `2:3 r:1`              | From beat 2, for three beats. A place alone lasts one beat                                                                  |
| loop        | `0-4:2 2-4`            | Two beats of the first, which is let go there                                                                               |
| loop        | `0-2:4`                | Two beats, and silence for two                                                                                              |
| loop        | `(0-.5)*4 2-4@110`     | A group, and a level for one piece                                                                                          |
| loop        | `0-4 \| 6-10`          | Past the end of the loop it goes round. That is told                                                                        |
| recording   | `0s-1.5s`              | From its start to 1.5 seconds. A recording with no beat is cut in seconds, and `s` is needed. A loop can be cut in them too |
| recording   | `3s-1s`                | Backwards                                                                                                                   |

A piece of a loop takes as many beats as it holds. One of any other recording lasts
as long as it does and takes up the whole beats it needs. In both, a length after it
says otherwise. A text that is too short for the section comes again, as notes do.
Pieces that go on from each other, as `0-4 4-8`, are played as the one piece that they
make.

<!-- fields: cut -->

| Field       | Takes                                       | Left out                                 | Out of range | What it is                                                                                                                         |
| ----------- | ------------------------------------------- | ---------------------------------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------------- |
| `cut`       | text                                        | needed                                   | refused      | The pieces. A text alone in place of the object is this field                                                                      |
| `speed`     | 0.25 to 4                                   | `1`                                      | refused      | How fast the recording runs, as a tape would: at 0.5 it is an octave lower                                                         |
| `semitones` | -7 to 7                                     | `0`                                      | refused      | How far it is moved in pitch beside that. A loop is brought to the key of the piece as well, and with that it is 7 at most         |
| `at`        | a beat of the section, or a list, up to 256 | `0`, and again until the section is full | refused      | Where the whole row begins, each time. With it the row does not repeat, and its last piece may ring on past the end of the section |
| `velocity`  | 0.01 to 127                                 | `0.72`                                   | brought in   | How hard the pieces are played that say nothing of it                                                                              |
| `tight`     | 0 to 100                                    | `0`                                      | refused      | How near each stroke goes to the beat: at 1 all the way, at 0.5 half of it, and over 1 it may stay that many ms away               |

**The beats of a cut are beats of the piece**, as the loop sounds in it. A loop of
eight beats at the tempo of the piece holds eight. At `"speed": 0.5` it holds sixteen,
and `0-4` is then half as much of it. A loop that is counted at half or double its own
tempo to fit the piece is counted that way here too.

A loop is cut at its hits: where a piece begins or ends within 25 ms of one, the cut
moves there. What a hit lets ring goes on for up to 30 ms after a cut, and up to 150 ms in
a recording with no beat, so that nothing clicks. It stops where the recording's next hit
begins. So a piece that is shorter than its place leaves silence there, unless it is written
to end more than 25 ms after the next one begins.

**What a row of cuts leaves silent is told**, once for each part: how many of its pieces
end before the next one begins, for how long nothing is heard after the longest of them,
and where that is. Nothing is said of less than 10 ms, of a silence as long as a beat, or of
a rest that is written, as in `2.1s-3s:1.5 r:.5`. Nor is it said of a piece that fills less
than half of its place, which is a hit, of a piece of a loop that is a half, a third or a
quarter of a beat too short, of one after which the row goes back in the recording, or where
another row of the part plays on. What begins 25 to 60 ms before a stroke that the piece
before it has played already is told as well: that stroke is heard twice, the second time late.

**A take that keeps a beat of its own is laid on the beat with `"tight": 1`.** Each of its
strokes goes to the nearest sixteenth of the beat it keeps, or to the nearest triplet where
it goes in those, and what rings after a stroke goes with it up to the next one. Where the
next one comes later than it was played, the last of what rings is heard once more, so
nothing falls silent. In a part with `swing` in its `feel` the strokes go to the places that
swing, and at each place in `at` the row is laid anew. At 0.5 a stroke goes half of the way.
Over 1 the number is how many ms it may stay away: `"tight": 15` moves only what is further
off. The answer says how many strokes were moved, how far the furthest went, and which one
that is. A loop is laid by the beats it has, and any other recording by the beat that
[`describe_sounds`](./sound-library.md#what-is-worked-out-about-a-sound) tells of it: with fewer
than eight strokes, or with no beat of its own, that one is refused. A piece that is played
backwards is left as it is.

**A loop is brought to the tempo and the key of the piece**, and no field of a cut turns that
off. `label_sound` with `"loop": false` plays it as it was recorded, and it is then cut in
seconds. A take that is to go further than seven `semitones` goes there with its `speed`, an
octave higher at 2 and twice as fast. Where `label_sound` has been told which `note` the
recording plays, notes in place of the cut go up to 24 each way, and each of them starts the
whole recording.

**Notes over a loop, or over a recording of three strokes or more, start all of it each time.**
The answer says so once for each part, with what plays it otherwise: `"hold": true`, a cut,
`make_instrument`, which makes an instrument of its strokes, or `label_sound` with
`"loop": false`, which says that it is one note. Nothing is said where the loop has gone round
before the next note, or where the last stroke of a recording that goes on for more than two
seconds has.

## Chords

One bar after another, set apart by bar lines: `"Dm9 | Bbmaj7 G7:1 | % | N.C."`. A list
with the text of each bar is the same.

- Two chords in a bar share it evenly. A length in beats after one says otherwise:
  `G7:1`.
- `%` alone in a bar lets the chord before it go on. An empty bar does too, and is told.
- `N.C.`, `NC`, `-` and `r` are no chord: what follows the chords rests.
- Without any bar line each chord gets a bar of its own.
- Fewer bars than the section has come again until it is full, and that is told. More are
  refused.

A chord is a root in a capital, what kind of chord it is, and after a slash the note it
stands on: `F#m7b5`, `A/C#`. These are the kinds, on C:

<!-- table: chord kinds -->

| Written after the root | Its notes on C |
| ---------------------- | -------------- |
| nothing, maj, M, ma    | C E G          |
| m, min, mi, -          | C Eb G         |
| 5                      | C G            |
| dim, o, °              | C Eb Gb        |
| aug, +                 | C E Ab         |
| sus4, sus              | C F G          |
| sus2                   | C D G          |
| 6                      | C E G A        |
| m6                     | C Eb G A       |
| 6/9, 69                | C E G A D      |
| m6/9, m69              | C Eb G A D     |
| 7, dom7, dom           | C E G Bb       |
| maj7, M7, ma7, Δ, Δ7   | C E G B        |
| m7, min7, mi7, -7      | C Eb G Bb      |
| mMaj7, mM7, m(maj7)    | C Eb G B       |
| dim7, o7, °7           | C Eb Gb A      |
| m7b5, ø, ø7            | C Eb Gb Bb     |
| 7sus4, 7sus            | C F G Bb       |
| 9                      | C E G Bb D     |
| maj9, M9, Δ9           | C E G B D      |
| m9                     | C Eb G Bb D    |
| 9sus4, 9sus            | C F G Bb D     |
| 11                     | C G Bb D F     |
| maj11                  | C G B D F      |
| m11                    | C Eb G Bb D F  |
| 13                     | C E G Bb D A   |
| maj13                  | C E G B D A    |
| m13                    | C Eb G Bb D A  |
| 13sus4, 13sus          | C F G Bb D A   |
| alt, 7alt              | C E Ab Bb Eb   |

An eleventh leaves out a major third, and a thirteenth its eleventh, since that is how
they are played.

After any of these can stand what is changed or added, in any order, also in brackets or
with commas between: `C7(b9,#11)`.

<!-- table: chord changes -->

| Written                              | What it does                                             | For example | Its notes on C |
| ------------------------------------ | -------------------------------------------------------- | ----------- | -------------- |
| b5, #5, b9, #9, #11, b13             | Moves that note. `-5` and `+5` are the same as b5 and #5 | 7b9         | C E G Bb Db    |
| add2, add4, add6, add9, add11, add13 | Adds that note, also with b or # before the number       | add9        | C E G D        |
| sus2, sus4                           | Puts that note in the place of the third                 | maj7sus2    | C D G B        |
| no3, no5, omit3, omit5               | Leaves that note out                                     | 7no3        | C G Bb         |

## Keys

A key is a first note and a scale: `D minor`, `Dm`, `Bb`, `F# dorian`. Nothing after the
note is major.

<!-- table: scales -->

| Scale            | Its notes on C     | Also written                   |
| ---------------- | ------------------ | ------------------------------ |
| major            | C D E F G A B      | maj, ionian                    |
| minor            | C D Eb F G Ab Bb   | min, m, aeolian, natural minor |
| dorian           | C D Eb F G A Bb    |                                |
| phrygian         | C Db Eb F G Ab Bb  |                                |
| lydian           | C D E Gb G A B     |                                |
| mixolydian       | C D E F G A Bb     |                                |
| locrian          | C Db Eb F Gb Ab Bb |                                |
| harmonic minor   | C D Eb F G Ab B    |                                |
| melodic minor    | C D Eb F G A B     |                                |
| major pentatonic | C D E G A          |                                |
| minor pentatonic | C Eb F G Bb        |                                |
| blues            | C Eb F Gb G Bb     |                                |

## Moves

A move takes something from one value to another while a section plays, or [over the whole
piece](#over-the-whole-piece). In a section it is named by whose it is and what moves:
`"tune.level"`, `"mix.tape.drive"`. The names in this table are those of
[the kettle](#a-whole-one).

<!-- fields: moves -->

| Name             | Takes                       | Left out         | Out of range | What moves                                                                                                                   |
| ---------------- | --------------------------- | ---------------- | ------------ | ---------------------------------------------------------------------------------------------------------------------------- |
| `tune.level`     | -80 to 12                   | as it stands     | brought in   | How loud a part, a group, a space or `mix` is, in dB from where it is with no move. -80 is as good as silent                 |
| `tune.pan`       | -1 to 1                     | where it stands  | brought in   | Where a part stands. Percent is not read here                                                                                |
| `tune.dynamics`  | 1 to 127, or `ppp` to `fff` | as it is written | brought in   | How hard a part plays, over what its notes say. A held note swells with it. Where no number is over 1 all are shares of full |
| `tune.breath`    | 0 to 1                      | as it is set     | brought in   | A control of the instrument, by its key, in its own unit and range                                                           |
| `mix.tape.drive` | 0 to 1                      | as it is set     | brought in   | A control of an effect of a part, a group, a space or `mix`                                                                  |

Twice as hard makes a recording 6 dB louder where notes strike it. Where it is held or cut it is
9 dB, and 13 in the highs.

A second effect of one kind has a number after its id: `"keys.auto-filter 2.cutoffHz"`.
The effect can be left out, as in `mix.drive`. What is meant is then the first device that is
there, which for a part is its instrument, and where that has no such control, the only effect
that has one. Name the effect wherever more than one has the control: the first device would be
taken, and nothing said. Where a section moves one control under both of its names, the first
one written stands, and that is told.

A send does not move. The `level` of its space does. It counts from the `level` that the space
has, so a space that a move is to open has its own at 0, which it has where none is written.
Where a control of a part has the name of a space, as Room of `felt-piano` has where a space is
called `room`, `"keys.room"` is the control, and that is told. A value under 0 is meant for the
send there, and is refused.

What it goes through is one of these:

<!-- try: moves -->

| Written                                            | What it does                                                                                                 |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `-6`                                               | Stays there for the whole section                                                                            |
| `[-20, 0]`                                         | Goes evenly from the first to the last, from the start of the section to its end. There can be more than two |
| `[[0, -20], [8, 0], [12, -3]]`                     | A beat of the section with each value. It waits at the first until its beat, and stays at the last           |
| `[[0, 0], [8, 0], [8, -12]]`                       | The same beat twice is a jump, which takes 5 ms                                                              |
| `{"values": [-20, 0], "curve": "ease-in"}`         | By a [curve](#curves). `values` can be any of those above                                                    |
| `[[0, -20, "ease-in"], [8, 0], [12, -3]]`          | A curve behind a value is for the way from it to the next                                                    |
| `{"lfo": "sine", "every": 2, "from": -9, "to": 0}` | [To and fro](#to-and-fro), once in two beats                                                                 |

A setting that is a choice between names changes halfway from one to the next, and the check
says on which beat. So write the beat twice where it is to change, `[[8, "Play"], [8, "Stop"]]`,
or let each name stand until the beat of the next:
`{"values": [[0, "Play"], [8, "Stop"]], "curve": "steps"}`. No wave and no bent curve goes from
one name to another. The type of the plain `filter` is one from the start of a render to its
end, the one that it comes to last. The type of `auto-filter` changes on its beat.

A drum that is struck on the very beat of such a jump can still sound as it was before: nobody
strikes to the thousandth of a second. So write the change of a kit, as in `drums.club-kit.tune`,
a tenth of a beat earlier: `[[0, 0], [7.9, 0], [7.9, 5]]`.

A move in a section holds for that section. In the next one, what moved is back where it
stood, or where [its move over the whole piece](#over-the-whole-piece) is by then, unless
that section moves it too. Where a part plays on over the bar line and its level is back there
at once by more than 6 dB, the check says at which bar, from what to what, and what carries it
over.

### Curves

<!-- table: curves -->

| Curve      | How it gets from one value to the next                                                                         |
| ---------- | -------------------------------------------------------------------------------------------------------------- |
| `straight` | Evenly, as it does with no curve                                                                               |
| `ease-in`  | Slowly at first, then fast: after half of the time it is a quarter of the way there                            |
| `ease-out` | Fast at first, then slowly                                                                                     |
| `ease`     | Slowly at both ends                                                                                            |
| `steps`    | It does not: each value stands until the next one. Spread evenly, four of them have a quarter of the time each |

A curve bends in what is heard, which is octaves for a frequency and dB for a level. So
halfway from 300 to 5000 Hz is 1225 Hz, and with `ease-in` it is at 606 Hz by then.

### To and fro

`{"lfo": "sine", "every": 8, "from": 400, "to": 1600}` goes from the one to the other and
back, once in every 8 beats. On a `level` that is a tremolo, on `pan` it goes from side to
side, and on the fine tuning of an instrument it is a vibrato.

<!-- fields: lfo -->

| Field   | Takes                             | Left out   | Out of range | What it is                                                                                                                                   |
| ------- | --------------------------------- | ---------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `lfo`   | a [wave](#waves)                  | `sine`     | refused      | How it goes there and back                                                                                                                   |
| `every` | beats                             | needed     | brought in   | How long one round takes. An eighth is 0.5, and a bar of 4/4 is 4. It can be 4,096 beats at most, and so few that 30 rounds go into a second |
| `hz`    | 0.001 to 30                       | needed     | brought in   | How many rounds go into a second, whatever the tempo is. It stands in place of `every`                                                       |
| `from`  | what the control takes, or a list | needed     | brought in   | The end at which a round begins                                                                                                              |
| `to`    | what the control takes, or a list | needed     | brought in   | The other end                                                                                                                                |
| `phase` | 0 to 1                            | `0`        | refused      | Where in a round it begins: 0 is at `from`, and a half at `to`                                                                               |
| `fade`  | 0 to 4,096                        | `0`        | refused      | The beats in which it grows from standing in the middle to its full width                                                                    |
| `curve` | a [curve](#curves)                | `straight` | refused      | How `from` and `to` get from each of their values to the next, where they have several                                                       |

Where `from` or `to` is a list, that end goes somewhere itself, as a move does. This is a
filter that opens while it wobbles:
`{"lfo": "triangle", "every": 0.5, "from": [200, 900], "to": [700, 7000]}`.

What other programs call these is read as well, and told: `"rate": "1/8"` is `"every": 0.5`,
`"sawtooth"` is `up`, and `min` and `max` are the two ends. Only how wide it goes, as a
`depth`, has to be said by the two ends.

### Waves

<!-- table: waves -->

| Wave       | How it goes                                                              |
| ---------- | ------------------------------------------------------------------------ |
| `sine`     | Softly, there and back                                                   |
| `triangle` | Evenly, there and back                                                   |
| `up`       | Evenly from `from` to `to`, and at once back                             |
| `down`     | At `to` first, evenly to `from`, and at once back                        |
| `square`   | Half of the time at `from`, and half of it at `to`                       |
| `random`   | Somewhere else between the two in each round, and it stands there        |
| `drift`    | Somewhere else in each round as well, and it glides from one to the next |

What is by chance comes from the `seed` of the piece and is the same every time. All that is
at once takes 5 ms and arrives on its beat.

### Over the whole piece

`moves` can stand on a part, a group, a space and on `mix` too. It goes from the first beat
of the piece to its last then, and is named by the control alone:
`"keys": {"sound": "felt-piano", "moves": {"pan": {"lfo": "sine", "every": 16, "from": -0.4, "to": 0.4}}}`.

In a section that moves the same control, what the section says stands instead. After it the
long one goes on where it would have been by then, and not where it left off: a filter is as
far open as if nothing had come between, and an LFO keeps its phase. A control with named
settings, such as the shape of a wave, goes from name to name there as it does in a section.

In a piece that goes round, an LFO begins again at the seam where its round does not go into
the length of the piece. A `drift` comes back to where it began by itself. An effect with a
round of its own, such as `tremolo`, begins it again there too: in a piece of four seconds one
with a `rate` of 2.5 and a `drift` of 0 comes out even, and at 2.6 it jumps. A game plays every
piece round and round, and there [the same is so of all that moves](./game-audio.md#bake-and-rehearse).

## The mix

<!-- fields: mix -->

| Field      | Takes                                                                     | Left out              | Out of range | What it is                                                                                                                                                                                                           |
| ---------- | ------------------------------------------------------------------------- | --------------------- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `preset`   | the name of a [ready chain](#a-chain-by-name), as in `"House and garage"` | none                  | refused      | The loudness, the peak, the effects and `into` at once, chosen for a kind of music                                                                                                                                   |
| `loudness` | -40 to -6                                                                 | `-14`                 | brought in   | How loud the whole is, in LUFS                                                                                                                                                                                       |
| `peak`     | -12 to 0                                                                  | `-1`                  | brought in   | What no peak goes over, in dBTP                                                                                                                                                                                      |
| `effects`  | a list, up to 16                                                          | none                  | refused      | What everything goes through together. It does not go beside a `preset`                                                                                                                                              |
| `into`     | -40 to -6                                                                 | as the levels have it | brought in   | How loud all of it comes to those effects, in LUFS, with its spaces and with what moves its levels. Left out, the parts together are at -20 as their levels are written, and spaces and moves make that more or less |
| `fadeIn`   | 0 to 128                                                                  | `0`                   | brought in   | The beats it takes to come in, counted from the first thing that is heard, a pickup among it                                                                                                                         |
| `fadeOut`  | 0 to 128                                                                  | `0`                   | brought in   | The beats it takes to go out, up to the end of the last bar. What still rings there is cut off                                                                                                                       |
| `moves`    | what changes over the whole piece, [as of a part](#over-the-whole-piece)  | none                  | refused      | Everything through a filter that opens, or one setting of an effect made another                                                                                                                                     |

The whole is turned up or down to its loudness once it is mixed. Where peaks would then
go over the ceiling a limiter holds them down, by up to 12 dB. The whole piece is there before
it begins, so it turns the piece down for about a tenth of a second at each of them, and cuts off
the little that is still over. A big section then still stands over a soft one. Music with sharp
peaks may come out softer than it was asked to be: the report says what was asked and what it came
to, and [what a big section lost](./report.md#what-being-loud-takes-from-a-big-section) where that
is 1.5 dB and more.

With no fade a piece ends where it has died away to 60 dB under its loudest, be that after
its last bar or before it: bars of rest at the end are not in the file. A piece that goes
round has all of its bars.

### A chain by name

`preset` puts a ready chain on the mix. It stands for all that a mix says but its fades and its
moves: the loudness, the peak, the effects, and `into`, which is how loud everything comes to
them. This is all there is to write: `"mix": {"preset": "Breaks with strings", "fadeOut": 8}`.

<!-- table: chains -->

| Chain                 | What it is for                                                                                                                                               | `peak` | `low` | `body` | `presence` | `air` | `ratio` | `drive` | `driveDb` |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------ | ----- | ------ | ---------- | ----- | ------- | ------- | --------- |
| `Quiet acoustic`      | For a piano, a guitar or a few players with no drums: hardly compressed and with no clip, so where more than 3 dB are held down it takes a lower `loudness`. | -1     | 1.5   | -3     | -2         | 4     | 1.2     | 0.2     | none      |
| `Slow and wide`       | For slow scenes of pads, strings and long rooms: open, with peaks up to 13 dB over the loudness.                                                             | -1     | 2     | -3.5   | -4         | 2.5   | 2       | 0.35    | 10        |
| `Breaks with strings` | For broken beats under strings and other long sounds, and for a small band with drums: lively, with peaks up to 13 dB over the loudness.                     | -1     | 2     | -2.5   | -3         | 1.5   | 2       | 0.3     | 9         |
| `House and garage`    | For house, garage and other music to dance to: dense, with peaks up to 10 dB over the loudness.                                                              | -4     | 2     | -2.5   | -1         | 1     | 2       | 0.25    | 12        |
| `Bright and short`    | For a spot, a jingle or a sound logo: bright, with peaks up to 11 dB over the loudness.                                                                      | -3     | 1.5   | -2.5   | -1.5       | 2.5   | 2       | 0.2     | 11        |

All five are at -14 LUFS and are built alike. `ambient-eq` cuts what lies under 28 or 30 Hz and
sets four broad tone controls, in dB: `low`, `body`, `presence` and `air`. In `Quiet acoustic` it
cuts nothing there, since that raised the peaks of a piano. `compressor` holds the
whole together by its `ratio`, and `tape` colours it by its `drive`, with no hiss.
`stereo-widener` takes the sides of the bass down by 3 dB and leaves those over 1 kHz as they
are. With that and the tone the sides of a whole come to lie further under its middle: by up to
4 dB in the pieces they were tried on. Last, but for `Quiet acoustic`, a `saturator` with its hard
curve is turned up by `driveDb` and down again by as much: what stands over full scale in between
is cut off, so the limiter has less to hold down. `make-music` prints a chain with every number in
it when a piece names one, and `describe-sounds` when it is asked for one by its name. From code
all five are in `MIX_PRESETS`.

The numbers of a chain are set for one level, and `into` has a piece come to it at that level,
-20 LUFS, however its parts come in and go out and however loud its spaces are. For that the mix is
made without the chain first, measured, and then put through it. Without `into`, moves that take
the levels down take the piece down on its way to the chain as well: the compressor and the
`saturator` find less to do there, and what they leave the limiter has to hold down. In a slow piece
of three minutes whose parts all come in from nothing and go out again that was 8 dB, and the
limiter held 2.9 dB down where it has nothing to hold now. And spaces that give back a lot take it
up: another slow piece came to its chain 3 dB louder, with a range of 17.4 LU there, and 18.8 now.

A `loudness`, a `peak` or an `into` beside the name stands in place of that of the chain. `into`
goes with effects of your own as well, and with none it does nothing, which is told. What the last
effect cuts off belongs to the peak: for each dB that `peak` is lowered, `driveDb` goes up by one.
`outputDb` can stay as it is, since the whole is brought to its loudness behind it.

The document that is kept has the chain written out as what it stands for, and its name no
more. So a piece keeps the numbers it was made with, also under a later version of the engine
in which a chain has others. The answers name it all the same, since a chain is known by its
effects. Their line
`mix: the chain "House and garage", with ambient-eq.air at 3 (1 in the chain)` says which one is
on, what was set in it to another value, and what the chain has there by itself. An `into` that
is not that of the chain stands there as well, and so does what a section turns for itself, since
a setting over the whole piece is not heard in that section. Effects that are no ready chain are
named there one by one, and with none there is no such line.
[A change](#changing-a-piece) can do four things with a chain:

- **Turn one of its settings** by a move of one value over the whole piece:
  `{"mix": {"moves": {"ambient-eq.air": 3}}}`. That is the same, sample for sample, as the
  number written in `effects`, and `null` in its place puts back that of the chain.
- **Put in an effect or take one out**: that takes `effects` whole, with every effect that is
  to stay. One of your own stands before the `saturator`, or it raises peaks that were cut. With
  the `saturator` taken out, the low `peak` of the last two chains is left to the limiter alone.
  It stays, which is told, and `null` puts it back at -1.
- **Name another chain.** The loudness, the peak, `into` and the effects of the one before go
  then, with what was set in them by moves of one value. So does every other move of `mix`, in a
  section as well, whose effect or control is not in the new chain. The fades stay, and so does
  what moves `level`.
- **Take it off**: `{"mix": {"loudness": null, "peak": null, "effects": null}}`. Its `into` goes
  with the effects.

What else goes because of it is told each time.

## Changing a piece

`make_music` takes a change to a piece that was made, in place of a whole one. This is
the kettle an hour before midnight: slower, without drums, the tune on another
instrument, the bass at half its pace and one section less. `kettle-on-the-stove` has to
be made first.

<!-- example: examples/pieces/kettle-late-at-night.json -->

```json
{
  "from": "kettle-on-the-stove@1",
  "change": {
    "tempo": 66,
    "feel": { "loose": 0.5 },
    "parts": {
      "tune": { "sound": "tine-piano", "preset": "Bell tines" },
      "drums": null
    },
    "sections": {
      "A2": { "play": { "drums": null } },
      "B": { "play": { "bass": { "line": null, "every": 2 } } }
    },
    "form": "A B A2",
    "mix": { "loudness": -20 }
  }
}
```

```sh
live-mix make-music kettle-late-at-night.json
```

It becomes `kettle-on-the-stove@2`, and the first stays as it was. With another `title`
in the change it becomes the first version of a piece of its own.

- **An object is gone into** by its names, and what the change does not name stays. So it is
  where the piece has it as a text, a number or a list: `{"hold": 0.5}` for a part that plays
  `"D4:1 F4:3"` makes `{"notes": "D4:1 F4:3", "hold": 0.5}`. An effect that stands alone in its
  list keeps its preset and all its other knobs where a change turns one of them:
  `{"effects": {"device": "tape", "params": {"drive": 0.4}}}`. Another device takes both with
  it, and a slip in the name of the same one takes nothing. Of several effects in a list, or
  several things that sound together, nobody can tell which is meant, and that is refused.
  An object that says all of what it is, such as one with a `device`, takes the place of
  such a list, which is told: a list is written whole, with each of them in it.
- **A text, a number and a list are replaced whole:** a title, a level, a list of effects.
  An effect that stood there and is in the new list too loses its preset and each knob that
  the new list does not name again. The answer names up to four of these and counts the rest,
  and where one effect stands alone it has the object that would have kept them. An effect
  that is given another preset there begins anew with it, and nothing is said of its knobs.
  Nor is anything said of a knob that a move over the whole piece holds, or of the `mix` of an
  echo that its space makes wet by itself: where they stood, nobody heard them.
- **A text where an object can stand is one field of it,** and what else was said there
  stays. `"tune": "flute"` is `"tune": {"sound": "flute"}`, and the part keeps its level,
  its sends and its effects. A space or an effect by its name alone is its `device`, and the
  same holds for the `by` of a `duck`, the `change` of a `pedal` and the `hand` of `performing`,
  also where a list of parts or a number of beats says it. What a part plays is read so too, as long
  as it plays in the same way as before: `"D4:1 F4:3"` is `{"notes": "D4:1 F4:3"}`. The spaces
  in a `send` that is a text or a list are all that the part is sent to.
- **`null` takes away** what is under that name. For a part in a section it takes back
  what the section said of it. Where the section said nothing itself, and only the one it
  is `like` does, the part rests. All else that only that one says goes on, such as a move, a
  pedal or a tempo, and that is told: write what is meant, for a move one value. A part that is
  taken out goes with all that the sections play, pedal and move of it, which is told. What
  another part needs of it, because it follows it or makes room for it, is refused.
- **Another `sound`, another `device` or another way to play** drops what belonged to the
  one before: the `preset`, the `params` and the moves of its controls, in the sections too, or
  the fields of the way before. That is told.
- **Another chain on the mix** drops what the one before stood for
  ([a chain by name](#a-chain-by-name)). Other `effects` on the mix, a part, a group or a space, or
  `null` for all of the mix, drop the moves of what is no longer there, in the sections too. That
  is told as well.
- **What [moves over the whole piece](#over-the-whole-piece)** is where its move has it, whatever
  a change sets it to: a knob in the `effects`, one of the `params`, a `pan`. That is told of each
  that the change turns, with what takes the move away. A `level` is heard in any case, since what
  moves it counts from there.
- **A part that is taken out** has to leave every section as well, as the drums do here.
- **A name that differs from one that is there** in capitals, accents, spaces or hyphens alone is
  that one, and that is told: `Tune` is `tune`. So it is for parts, groups, spaces, motifs and
  sections, for the parts and the moves that a section names, and for the sections in the `form`.
  Where more than one could be meant, it is taken for none. Any other sign tells two apart, so
  `A'` and `keys+` are new beside `A` and `keys`. So is a section `a` that is `like` `A`.
- **Any other name is of something new.** Where that lacks what it cannot do without, the
  `sound` of a part, the `device` of a space, the bars of a section or what it is like, it is
  refused with the names that are there, and is not in the draft that is kept.

From code `changePiece(document, change)` gives the changed `document`, and in `issues` what
went because of the change.

## What a wrong value is told

A place in the document, the bar where one is known, what is wrong, and what is near to
it. These are changes to the kettle, and what comes back:

<!-- told: piece -->

| Written                                                                                                             | Told                                                                                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{"tempo": 400}`                                                                                                    | `tempo: is 400, and a tempo in beats per minute goes from 20 to 300`                                                                                                                          |
| `{"tempo": "fast"}`                                                                                                 | `tempo: is "fast", where a tempo in beats per minute is meant, from 20 to 300`                                                                                                                |
| `{"seed": 1.5}`                                                                                                     | `seed: is 1.5, where a seed for what is left to chance is meant, a whole number`                                                                                                              |
| `{"loop": "yes"}`                                                                                                   | `loop: is "yes", where true or false is meant`                                                                                                                                                |
| `{"parts": {"keys": {"level": 40}}}`                                                                                | `parts.keys.level: a level in dB goes from -40 to 12: 40 was brought to 12`                                                                                                                   |
| `{"parts": {"keys": {"pan": 30}}}`                                                                                  | `parts.keys.pan: a pan goes from -1 to 1: 30 was read as 30 percent`                                                                                                                          |
| `{"parts": {"Tune": {"level": -3}}}`                                                                                | `parts.Tune: was read as tune, as the part is called`                                                                                                                                         |
| `{"parts": {"flute": {"level": -3}}}`                                                                               | `parts.flute: is not in it, and names no sound, which a new part needs. It has tune, keys, bass and drums.`                                                                                   |
| `{"parts": {"keys": {"sound": "felt-pino"}}}`                                                                       | `parts.keys.sound: there is no instrument and no preset "felt-pino". Nearest: felt-piano, Close felt piano, Felt magnet piano.`                                                               |
| `{"parts": {"keys": {"preset": "Loud"}}}`                                                                           | `parts.keys.preset: felt-piano has no preset "Loud". Nearest: Soft thud, Lean, Pedal down.`                                                                                                   |
| `{"parts": {"keys": {"send": {"hall": -12}}}}`                                                                      | `parts.keys.send.hall: there is no space "hall". Nearest: room.`                                                                                                                              |
| `{"mix": {"volume": 0}}`                                                                                            | `mix.volume: there is no "volume" here, where preset, loudness, peak, effects, into, fadeIn, fadeOut and moves can stand`                                                                     |
| `{"mix": {"preset": "Techno"}}`                                                                                     | `mix.preset: "Techno" is not a chain for the mix, which is one of Quiet acoustic, Slow and wide, Breaks with strings, House and garage or Bright and short`                                   |
| `{"sections": {"B": {"play": {"tune": {"motif": "cal"}}}}}`                                                         | `sections.B.play.tune.motif: there is no motif "cal". Nearest: call.`                                                                                                                         |
| `{"sections": {"A": {"play": {"tune": "x..x"}}}}`                                                                   | `sections.A.play.tune: "x..x" says when and not what: name the note, as in {"steps": {"C3": "x..x"}}`                                                                                         |
| `{"sections": {"A": {"play": {"drums": {"steps": {"cowbell": "x..."}, "step": 4}}}}}`                               | `sections.A.play.drums.steps.cowbell: "Drum Kit" has no "cowbell". It has kick, sub, snare, brush, rim, closed hat, shaker, open hat, clap, low tom, tick and high tom, and club-kit has one` |
| `{"sections": {"B": {"moves": {"keys.level": [[8, 0], [4, -3]]}}}}`                                                 | `sections.B.moves.keys.level[1]: stands on beat 4, and the value before it on 8: they go on in time`                                                                                          |
| `{"form": "A C B"}`                                                                                                 | `form: there is no section "C"`                                                                                                                                                               |
| `{"form": "A B"}`                                                                                                   | `form: does not name "A2", so that is not heard`                                                                                                                                              |
| `{"sections": {"B": {"play": {"tune": "call"}}}}`                                                                   | `sections.B.play.tune: "call" has 9 beats and is played once, so bar 4 is empty. {"motif": "call", "at": [0, 12]} plays it to the end`                                                        |
| `{"sections": {"B": {"play": {"drums": {"steps": {"rim": "x..."}, "step": 4}}}}}`                                   | `sections.B.play.drums: takes the place of all that "drums" does in A2, so brush, closed hat and kick are silent here`                                                                        |
| `{"parts": {"crash": "club-kit"}, "sections": {"A": {"play": {"crash": {"steps": {"crash": "x..."}, "step": 4}}}}}` | `parts.crash: is as loud as a whole kit, as its name says no role. "role": "hats" puts it 10 dB under the kick`                                                                               |

And these are texts for one bar of 4/4:

<!-- told: notes -->

| Notes          | Told                                                                                                                   |
| -------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `D4:3 F4:2`    | `holds 5 beats, which is 2 bars where the section has 1`                                                               |
| `D4:1 F4:2`    | `holds 3 beats, so a rest of 1 was added to fill 1 bar`                                                                |
| `D4:4 \| F4:4` | `holds 2 bars where the section has 1`                                                                                 |
| `D:4`          | `bar 1: "D" needs its octave, as in D4. Nearest: D4.`                                                                  |
| `D4 :2`        | `bar 1: ":2" stands alone, and belongs right after a note, as in C4:2`                                                 |
| `D4:2~@92 D4`  | `bar 1: "D4:2~@92" was read as D4:2@92~: the ~ of a tie is written last, behind the length and how hard it is`         |
| `D4:1*4`       | `bar 1: "D4:1*4" says how often it is played, and only a group can, as in (C4:1 D4:1)*2. Nearest: (D4:1)*4.`           |
| `D4:4@MF`      | `bar 1: "D4:4@MF" has a level that is no whole number from 1 to 127 and no mark from ppp to fff, as in C4@80 or C4@mf` |
| `D4@0.5 r:3`   | `bar 1: the level in "D4@0.5" was read as a share of full, @64: levels go from 1 to 127`                               |
| `[D4 F4 A4`    | `bar 1: "[D4 F4 A4" is not closed with a ]`                                                                            |

<!-- told: chords -->

| Chords      | Told                                                                                                                                                           |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Hm7`       | `bar 1: "Hm7" is no chord that can be read: one is written as in Dm9, F#m7b5 or A/C#, its length in beats as in Dm9:2, and none as N.C. Nearest: Bm7, Bm, B7.` |
| `Dm9:2`     | `bar 1: the chords take 2 beats where the bar has 4, so "Dm9" lasts 2 longer`                                                                                  |
| `Dm9 \| G7` | `2 bars of chords stand where the section has 1`                                                                                                               |

In a tool's answer the wrong ones come first, and the others under "filled in or mended". What is
the same of several parts or bars is one line there, and so are the texts that are repeated to
fill their section, which stand last since nearly every piece has some.
`checkPiece` gives both as `issues`, and `issueLine` prints one as above.

The two answer differently to a `sound` that has no such name. `checkPiece`, which knows
what ships, refuses it, as above. `make_music` looks further and takes the sound whose name
is nearest: `felt-pino` becomes `felt-piano`, and `nope` becomes `ui-error`. It says so under
"filled in or mended", which is the place to look when a part sounds like another one. A name
with a dash that is no slip in another, such as `own-kick-c2` from another machine, it refuses as
well, unless each of its words says something of a sound, as in `warm-pad`, or what it would lead
to has each of them.

## Limits

What a table above gives no limit for:

<!-- table: limits -->

| What                                                                 | At most |
| -------------------------------------------------------------------- | ------- |
| Minutes of a piece                                                   | 10      |
| Minutes of all its parts added up                                    | 90      |
| Characters in a name                                                 | 48      |
| Characters in the text of a motif                                    | 20,000  |
| Notes, strokes or chords of one text, with its rests and its repeats | 20,000  |
| Times a group is played                                              | 64      |
| Groups in each other                                                 | 8       |
| Things a part plays at once                                          | 8       |
| Values of a move                                                     | 64      |
| Things told of each kind                                             | 60      |
| Things told of one text of notes, steps or chords                    | 20      |

A part counts while it sounds, with 12 s for what rings after it, and not where it rests for
longer than that. Where there is more to tell, a last line says how much more. A tool's
answer has room for fewer of them ([how many](./headless.md#make_music-and-make_sound)).

- A send belongs to a part. A single drum of a kit has none: give it a part of its own,
  with the same kit, and a `role` such as `snare` or `hats`. How loud it is beside the others is
  up to that role and to the `level` of the part, and no longer to how loud the kit has it.
- A section that nobody plays in is not silent: what was struck before it rings on, and so
  do the spaces. `"moves": {"mix.level": -80}` in that section takes them away. What an
  effect of the mix makes by itself, such as the hiss of a tape, stays.
- A recording lasts ten minutes at most ([what is read](./sound-library.md#what-is-read)). Of
  a longer file, cut out what is needed.
- The report measures and does not listen. That it found no problem means that nothing it
  looks for was there.

## The notes of a finished piece

Beside the WAV file of every piece lies a MIDI file of the same name, for a person to open
in the program they write music with. The answer says where it is, after `midi:`. It has a
track for each part: for one that follows the chords with the notes it makes of them, and
for one that plays a recording with those that were heard in it
([what is in it, and what is not](./headless.md#read_notes)).

`read_notes` tells the same in words, one part under the other, in the notation of this
page:

```sh
live-mix read-notes of=kettle-on-the-stove@1 section=A part=bass
```

```
This is kettle-on-the-stove@1 ("Kettle on the stove"), a piece that was made here.
midi: /home/you/songs/live-mix/kettle-on-the-stove/kettle-on-the-stove@1.mid

"Kettle on the stove" is 0:44 long: 16 bars at 88 BPM in Bb major.

bass (String Bass): made of the chords, 40 notes, E1 to G2.

Keys of which nothing is said sound their own note alone, struck once.

A, bars 1 to 4
chords as written: Bbmaj9 | G7b9 | Cm9 | F13
bass: Bb1:2 F2:2 | G1:2 D2:2 | C2:2 G2:2 | F1:2 C2:2
```

The place of the file is shortened here.

Whether the notes of all parts go together is looked at twice. `make_music` with
`"check": true` tells it before the piece is rendered, and the report tells it of the
finished sound. Both name the two notes with their bar and beat, and say what would answer
it ([what is told, and what has a reason](./report.md#whether-the-notes-go-together)).
Where a section has no `chords`, they are heard in what the parts play. Written ones are
surer.

## What was checked, and what was not

`src/headless/__tests__/docs-examples.test.ts` reads this page and holds its tables to the
code. Each field is tried with a value past each of its ends, each default against leaving
the field out, each word and sign against what it is read as, each limit with as many and
with one more, and each line under "Told" against what the reader says. It reads the four
pieces with nothing wrong in them and renders the first.

Three things it does not hold. What a [recording](#what-a-part-can-play) does with `hold` and
with notes was tried by hand. The other words for roles and drums are each read as they
stand here, and whether one is missing is not looked at. The figures between the tables, such
as how far a level is turned up on its way through the mix, were read in the code.

All four were rendered whole in Node 22 on a Linux container with 4 processors. `two-dusty-bars`
came to 5.1 s and -14.4 LUFS, with its peaks held down by 3.6 dB, `kettle-on-the-stove` to 47.2 s
and -18.0 LUFS, its change to 47.4 s and -20.0 LUFS, and `dusty-bars-cut-up` to 21.0 s and -14.4
LUFS, with 4.4 dB held down. The report found no problem in any of them. The first and the last
say nothing of a mix: with the [chain](#a-chain-by-name) `Breaks with strings` on theirs, nothing
was held down in either. What the engine does with a document is held by the `piece-*` and
`music-*` tests in `src/headless/__tests__`.

Nobody has listened to these pieces. The depths of the roles, the feel and the chords were
chosen and measured, and no listening test was made of them.
