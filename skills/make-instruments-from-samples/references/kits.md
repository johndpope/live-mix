# Kits

A drum kit out of single strokes, and a groove.

## Which drums

A groove needs a kick, a snare or a clap, a closed hat and an open one. A crash begins and ends a section. Shaker, rim, toms, congas and cowbell are spice: one or two of them.

`find_sounds` with `{"in": "Old machine", "limit": 40}` lists what lies in a folder. 40 are the most: of a larger one name the folder of one drum. Old machines name their drums by letters, which are right where the label is not:

- BD kick, SD snare, CP clap, RS rim, CH or HH closed hat, OH open hat, CY cymbal
- LT, MT, HT toms, LC, MC, HC congas, CB cowbell, CL claves, MA maracas

A row of numbers behind them is mostly how the knobs stood: other sounds, and not takes of one. Take one kick, by the note and length that the list tells. One of half a second was down 42 dB half a beat later, where the bass comes in. One of three seconds was down 5, and is a bass by itself. Of several alike take the one with the most up to 2 kHz, which a phone plays too: `describe_sounds` tells it of six at once. Take an open hat of half a second or more: the closed one makes it as short as it has to be.

## One call

```json make_instrument
{
  "name": "attic machine",
  "drums": {
    "kick": { "sound": "BD 04", "tune": 2 },
    "snare": ["SD 1", "SD 2"],
    "clap": "CP 1",
    "closed hat": ["CH 1", "CH 2", "CH 3"],
    "open hat": "OH 1",
    "crash": "CY 1"
  }
}
```

The recordings stay in their two folders.

- **A list** is played in turn, so three closed hats never come twice in a row. If there is only one, give it three times, a little apart: `{"sound": "CH", "tune": -0.3}`, `"CH"`, `{"sound": "CH", "tune": 0.3}`. Takes of one drum that are 6 dB apart become its soft and its hard strokes.
- **The kick goes to the bass.** `describe_sounds` heard G1 in this one. The piece is in A minor, so two half steps up make it A1, which the bass plays as well. The answer then says how near it came. Over three make another drum of it: then take another kick, or write the piece in its key.
- **The closed hat ends the open one**, and so does a pedal hat. `"stops": {"ride": ["open hat"]}` adds one, `"stops": {}` leaves all to ring.

## Its levels

The answer tells how loud each is: "Beside the kick, as loud as the ear has them: snare -3.5 dB, clap -5.3 dB, closed hat -14.9 dB, open hat -5.3 dB, crash 0.5 dB." Begin with snare and clap at -2, a crash at -5, shaker, rim, toms and congas at -8, hats at -10. The first `level` is what you want less what you were told, for the clap -2 + 5.3. A second number behind an open hat is how loud it is where the closed one ends it: go by that.

```json make_instrument
{
  "from": "attic machine",
  "change": {
    "drums": {
      "snare": { "level": 1.5 },
      "clap": { "level": 3.3 },
      "closed hat": { "level": 4.9, "pan": 0.2 },
      "open hat": { "level": -4.7, "pan": 0.2 },
      "crash": { "level": -6 }
    }
  }
}
```

Now it says -2 and -10. Look here for a kit of one machine too: on seven of eight the open hat was louder than the kick. `pan` goes from -1 to 1: hats and shakers stand a little aside, kick, snare and bass in the middle.

What it calls `weak`, one recording for all strokes of a drum, is as it should be on an old machine. Only a hat is better given three times.

## A groove

```json piece
{
  "title": "Attic floor",
  "tempo": 122,
  "key": "A minor",
  "feel": { "swing": 0.58, "grid": 0.25, "loose": 0 },
  "parts": {
    "kit": { "sound": "attic machine" },
    "bass": { "sound": "sub-bass", "params": { "release": 0.05 } },
    "organ": "organ"
  },
  "sections": {
    "A": {
      "bars": 4,
      "play": {
        "kit": {
          "steps": {
            "kick": "X...X...X...X... | X...X...X..oX...",
            "clap": "....x.......x...",
            "closed hat": "x..xo..xo..xo..x",
            "open hat": "..x...x...x...x."
          }
        },
        "bass": "r:.5 A1:.25 r:.75 A1:.5 r:.5 A1:.25 C2:.25 r:.5 G1:.25 r:.25"
      }
    },
    "end": {
      "bars": 4,
      "play": {
        "kit": { "steps": { "kick": "X...", "crash": "x..." }, "step": 4 },
        "bass": "A1:16",
        "organ": "[A3 C4 E4 G4]:16"
      },
      "moves": { "mix.level": [0, -40] }
    }
  },
  "form": "A A end"
}
```

- **The swing** is in the second of two sixteenths: it comes 20 ms late here. A row that has none, as `x.x.x.x.`, does not swing, so the closed hat strikes there.
- **The open hat** sounds until the next closed one: here a sixteenth, 0.14 s. With the closed one an eighth later it breathes for 0.25 s. Both on one step sound together, and nothing is ended.
- **The bass** waits for the kick and answers it.
- **The end** is one stroke, and what is held after it, for a kit is over in a second. All falls in a straight line, 5 dB a second. The chord is for phones, which play no deep note. With `"step": 4` a sign is a bar: a row that is shorter than its section comes again, and so would the stroke.
- **A minute** is 32 bars. Every four of them change: hats alone, then the kick, the clap, the bass. Two bars without the kick, and all of it comes back. In a section that is `like` another write every row of the kit again: those you leave out are silent, and the answer names them. What else a style needs is in [styles](../../make-music/references/styles.md).

## A drum for itself

For a room on the clap alone it becomes a part of its own, with the same kit. The hats end each other over parts too. Give each such part a `role`: `snare` for a clap, `hats`, `percussion`. That says how loud it is. Its `level` in the kit no longer counts, so write one on the part.

```json change
{
  "parts": {
    "clap": { "sound": "attic machine", "role": "snare", "send": "room" }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "A": {
      "play": {
        "kit": { "steps": { "clap": null } },
        "clap": { "steps": { "clap": "....x.......x..." } }
      }
    }
  }
}
```
