# The music of a game

Music that follows a game: calm and danger in one piece, and stings.

## How fast it follows

- **At once**: a sting, or a sound: what a player has to know now.
- **As a dial glides**, in about three seconds: a bed with a `dial`.
- **At the end of the section that plays**: a layer, or another piece a second later, or none. What is asked for in its last second waits for the end of the next. A dial has to be past its mark by then.

## A calm and a danger in one piece

The piece, for `make_music`:

```json piece
{
  "title": "Down the tunnel",
  "tempo": 96,
  "key": "D minor",
  "loop": true,
  "parts": {
    "piano": { "sound": "felt-piano", "role": "lead", "send": "hall" },
    "pulse": { "sound": "sub-bass", "preset": "Soft pulse", "role": "bass" },
    "brass": { "sound": "horns", "preset": "Trombone", "role": "lead", "send": "hall" },
    "bows": { "sound": "short-bow-strokes", "role": "chords", "pan": 0.3 },
    "drums": { "sound": "drum-kit", "preset": "Pushed hard" }
  },
  "spaces": { "hall": { "device": "hall-reverb" } },
  "motifs": {
    "call": "D4:1.5 E4:.5 F4:1 A4:1 | G4:1.5 F4:.5 E4:2",
    "home": "D4:1.5 F4:.5 A4:1 G4:1 | E4:2 C#4:2"
  },
  "sections": {
    "A": {
      "bars": 2,
      "play": {
        "piano": ["call", "[D3 A3]:4 | [C3 G3]:4"],
        "pulse": "D2:.5 D2 r:1 D2:.5 D2 r:1 | C2:.5 C2 r:1 C2:.5 C2 r:1",
        "brass": { "motif": "call", "semitones": -12 },
        "bows": "(D5:.25 D5 A5 D5)*4 | (C5 C5 G5 C5)*4",
        "drums": {
          "steps": {
            "kick": "X..x ..x. X..x ..x.",
            "snare": ".... X... .... X..x",
            "low tom": "..x. .x.. ..x. .xxx"
          }
        }
      }
    },
    "B": {
      "like": "A",
      "play": {
        "piano": ["home", "[Bb2 F3]:4 | [A2 E3]:4"],
        "pulse": "Bb1:.5 Bb1 r:1 Bb1:.5 Bb1 r:1 | A1:.5 A1 r:1 A1:.5 A1 r:1",
        "brass": { "motif": "home", "semitones": -12 },
        "bows": "(D5:.25 D5 F5 D5)*4 | (A4 A4 E5 C#5)*4"
      }
    }
  },
  "form": "A B"
}
```

Its layers, in the bank:

```json bank
{
  "dials": { "danger": 0 },
  "music": {
    "tunnel": {
      "piece": "down-the-tunnel",
      "layers": {
        "calm": { "parts": ["piano"], "when": { "danger": [0, 0.5] } },
        "near": { "parts": ["pulse"], "when": { "danger": 0.25 } },
        "chase": { "parts": ["brass", "bows", "drums"], "when": { "danger": 0.5 } }
      }
    }
  }
}
```

`[0, 0.5]` is from 0 to 0.5, one number the least it has to be. Several all have to agree. A part that no layer names is always there. Two layers at most come in at one section. One swells in over 1.5 s. If it begins with a stroke: `"swell": 0`.

## When danger comes, something leaves

Two parts that stay under two that come are only 3 dB softer than all four: one still hears the calm. Here the piano goes and four parts come: 7 dB louder, with 38 notes a bar, not 5.

- **Little is always there**, or nothing.
- **The tune stays, in another voice**: an octave lower in the brass.
- **The danger is denser and brighter**: sixteenths in high bows, and drums, where the calm has long notes.
- **A step comes before it**: the pulse, alone under the calm.

Rehearse it with the dial at 0, 0.3 and 1, three sections each. If the danger is less than 6 dB over the calm, take something from it or let more come.

## A piece of its own

What lasts for minutes, and any other place, is a piece of its own. `make_music` judges it as it will be heard. In a piece with layers it hears all of them at once, which never happens. So make the danger first, with its parts alone, and then put the calm beside it.

All pieces come out equally loud, each with all of its layers, however soft its sections are. This piano was at -22 LUFS as a layer, and -14 alone, like the danger. So give a calm piece a `level` in the bank: `{ "piece": "meadow", "level": -6 }`.

## What each piece needs

- **Sections of 3 to 8 seconds.** Music changes only where one ends, and after 22 seconds of waiting it is cut. One lasts `beats * 60 / tempo` seconds: a bar of 4/4 has four beats, one of 6/8 three.
- **A long round**, with `"loop": true`: a minute or more for what plays for ten. The tune changes from section to section, and rests in one.
- **No beginning, no end**: no intro, no last chord. `performing` bends the time, and sections get longer than written: `{ "bend": 0, "close": 0 }` keeps them even.
- **What moves over the whole piece comes back** with each round: end it where it began ([movement](../../make-music/references/movement.md)).
- **Room for voices** in the middle: move the parts aside with `pan`, and leave rests in the tune.
- **Effects on the parts.** A compressor, tape, drive or limiter on the `mix` is left out once parts come and go. Of a ready chain its tone and width stay.
- **Three layers at most**: a minute of one takes 22 MB, and a game holds 96. What rings on after each section counts too: a recorded piano took 6 with the pedal `"chords"`, 16 with `"down"`.

A layer with `"chance": 0.6` is a visitor in a long wait: it stays for two to four sections, and is away for two or more. After some minutes ask for no music: let the place sound.

## Stings

```json bank
{
  "stings": {
    "arrived": {
      "piece": {
        "title": "The train is in",
        "tempo": 84,
        "parts": { "bells": { "sound": "tine-piano", "preset": "Soft suitcase" } },
        "sections": { "A": { "bars": 1, "play": { "bells": "D5:.25 F5:.25 A5:.5 [D5 A5 D6]:3" } } },
        "form": "A"
      },
      "under": 6
    }
  }
}
```

It begins at once, not on the beat, so it has no pulse of its own. It stays in the key of the music, which steps back `under` it, by 9 dB if you say nothing, until it has rung out. So keep it to three seconds, with no pedal or `"pedal": [0, [4, 0]]`: with `"chords"` this one rang for seven. `sound` in place of `piece` takes a sound effect.

Where all is lost the music goes too, with `null`. It still plays to the end of its section, so give that sting `"under": 24`.
