# Recordings

How to find recordings that belong together, and cut them.

The tune, the chords and the beat are people who play. `measure_audio` tells by `over time` whether somebody does. It has twelve values, so ask for ten seconds: a hand moves by several dB, a machine by 1. A name is no proof: `strings, by its name (noise by its sound)` is noise. Where they want a piece out of their own recordings, those have the tune: ask which they made themselves.

**A phrase is played whole**, from the breath before it to the breath after it, with its ring. Cut only where the recording rests or where its own phrase ends. Never build a tune of your own out of single strokes of a recording, and never put half a phrase of one take behind half a phrase of another. Drums and chords can be cut by the beat. When one comes back, tell it differently: [variation](variation.md). Whether a take fits a machine or a loop, and how it is laid on it: [glue](glue.md).

## Look one pack through

Choose the recording that the piece is about, with a figure that comes back and can be hummed. `read_notes`, where your version has it, shows a tune as one line, over 80 percent sure. Then look beside it.

```json sound_folders
{ "in": "Porch session" }
```

- Names that share a word or a number, at one tempo, are one session. Take the bass, the chords and the tune from there.
- `describe_sounds` takes six at once. Its `spectrum` says how much lies under 150 Hz, up to 2 kHz, up to 8 kHz and over. Without a line `hits` a break has no strokes.
- A kick or a clap whose hits are `0s 0.3s` has a second stroke, and stammers on every beat. Keep the first: `{"cut": "0s-0.25s", "at": [0, 4]}`. Look at a cut in a picture before you use it often: a hum can swell in it.

## What goes over what

Before two sound together, read what each plays: [lining-up](lining-up.md).

The main recording gives the tempo and is not stretched. The others follow:

- A loop of 100 BPM fits a piece from 80 to 133, a bow, a voice or a horn from 85 to 125: they blur sooner.
- A move in pitch is a tape that runs faster. A voice or a piano bears two half steps, a bow four.
- One break has the kick and the snare. Of a second one keep the top, from 2.5 kHz on ([glue](glue.md)).
- They count alike: triplets, with hits on 0.33 and 0.67 of a beat, stumble over straight sixteenths.
- Two that strike together lie within 12 ms. `"feel": {"late": 13}` moves what is cut, and so does a swing. What is held does not move. A bow speaks 15 to 55 ms late: -25 puts it in time.

## A piece out of them

```json piece
{
  "title": "Porch in the rain",
  "tempo": 84,
  "key": "D minor",
  "parts": {
    "keys": { "sound": "Felt chords 84bpm Dm", "pan": -0.7, "send": { "room": -14 } },
    "voice": { "sound": "Sung lines", "role": "lead", "send": { "room": -12 } },
    "bow": { "sound": "Porch cello 84bpm Dm", "pan": 0.6, "send": { "room": -14 } },
    "bass": { "sound": "Porch bass 84bpm Dm" },
    "drums": {
      "sound": "Dusty break 84bpm",
      "effects": [{ "device": "analog-drive", "params": { "mix": 0.5 } }]
    },
    "rain": { "sound": "Porch rain", "role": "effect" }
  },
  "spaces": {
    "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
  },
  "sections": {
    "A": {
      "bars": 4,
      "play": {
        "keys": { "hold": true },
        "rain": { "hold": true },
        "voice": { "cut": "4.1s-6.5s", "at": 8 }
      },
      "moves": { "rain.level": [0, -40] }
    },
    "B": {
      "like": "A",
      "play": {
        "rain": "off",
        "bass": { "hold": true },
        "drums": { "cut": "0-4 | 4-6 2-4 | 8-10 8-9 11-12 | 4-6 14-16" },
        "bow": { "cut": "r:8 | 8-16" },
        "voice": [
          { "cut": "4.1s-6.5s", "at": 0 },
          { "cut": "7.2s-9.5s", "at": 4 }
        ]
      },
      "moves": { "voice.level": 3 }
    }
  },
  "form": "A B",
  "mix": { "loudness": -24 }
}
```

- What has no beat is cut in seconds and laid on beats with `at`. It follows neither the tempo nor the key. If the report takes it for a loop, tell `label_sound`: `{"sound": "…", "loop": false}`. In one row each piece takes whole beats, or what stands behind it: `0s-0.25s:.5`.
- A piece of a break begins on a stroke: `hits` tells where.
- A piece brings its chord along. Take it from the same bar, or move it ([lining-up](lining-up.md)).

## Before it is a loop

Three rounds of a loop can be alike. The fourth is not ([variation](variation.md)): another order, a softer piece, one backwards, a bar without it. One of a real hand can stay, if what is over it changes. Chords over a drum machine do: [grooves](grooves.md).

A loop under a tune gives way to it: these chords lose 5 dB at 400 Hz, where it lies too.

```json change
{
  "parts": {
    "keys": { "effects": [{ "device": "parametric-eq", "params": { "band2Gain": -5 } }] }
  },
  "sections": {
    "B": { "play": { "keys": { "cut": "0-4 | 4-6 4-6@60 | 8-12 | 14-12 14-16" } } },
    "End": { "bars": 2, "play": { "keys": { "cut": "0-8", "speed": 0.5 } } }
  },
  "form": "A B End"
}
```

- `@60` plays a piece softer: a note that jumps out gets less. A drive takes up to half of that back, `level` comes after it.
- A loop stops within 30 ms, a free take within 150 or at its next stroke. A held tone needs a way out: `"moves": {"bow.level": [[7, 0], [8, -40]]}`.
- `"speed": 0.5` beside a cut plays it half as fast and an octave lower, and its first bar is then `0-8`: for an end, or where a break breathes.
- A single stroke takes notes. A loop does not: each starts it again, and nothing warns you.

## Behind them

- An instrument gives itself away beside somebody who plays. Give it little, softly, in the middle of its range.
- A sub, a riser, a room may be computed, a drum too by `make_sound`, its `pitch` in the key. One call makes a kit of strokes: [kits](../../make-instruments-from-samples/references/kits.md).
- A piece of your own is a recording too: `"sound": "porch-in-the-rain@1"` in the next one. With `"loop": true` beside its `tempo` it is cut by beats, without it in seconds.
