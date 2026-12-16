# Recordings

How to find recordings that belong together, and cut them.

The tune, the chords and the beat are people playing, and what is computed stands behind them. `measure_audio` of a recording tells by `over time` whether somebody plays: a hand moves by several dB and leaves gaps of 15 dB and more. What stays within 1 dB for ten seconds is a machine. If all their loops do, and an instrument of theirs answers the hand ([notation](notation.md)), that one leads.

## Look one pack through

Choose the recording that the piece is about, with a figure that comes back and can be hummed. `read_notes` shows a tune as one line, over 80 percent sure. Then look at all that lies beside it, and not at twelve searches. There one word finds more than four.

```json sound_folders
{ "in": "Porch session" }
```

- Names that share a word or a number, at one tempo, are one session, and what was made together goes together. Take the bass, the chords and the tune from there. Two or three packs are enough.
- `describe_sounds` takes six at once. Its `spectrum` says how much lies under 150 Hz, up to 2 kHz, up to 8 kHz and over. A break can be three quarters bass, and a cello has nothing on top: a hat has to bring it. "As a person said" counts most, and "perhaps" is a guess.
- A free voice that is taken for a loop is stretched with the piece. Tell `label_sound`: `{"sound": "…", "loop": false}`.

## What goes over what

Before two of them sound together, read what each plays, since the key in a name says little: [lining-up](lining-up.md).

The piece takes its tempo from the main recording, which is then played as it is. The others follow:

- A loop of 100 BPM fits a piece from 80 to 133. A bow, a voice or a horn blurs sooner: stay within 20 percent of its tempo.
- A move in pitch is a tape that runs faster, and only what is left is stretched. So a loop of 84 BPM in D minor is not stretched at all in a piece of 94 in E minor. Beyond three half steps it is another instrument.
- One break has the kick and the snare. Of a second one keep the top: `{"device": "auto-filter", "params": {"type": "Highpass", "cutoffHz": 2500}}`.
- They count alike. Triplets stumble over straight sixteenths in every bar: `describe_sounds` lists the beats of the hits, and triplets stand on 0.33 and 0.67.
- Two that strike together lie within 12 ms of each other. `"feel": {"late": 13}` moves a part that is cut. One that is held does not move. A bow that is cut speaks 15 to 55 ms late: -25 puts it in time.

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
        "voice": { "cut": "1s-3s", "at": 8 }
      },
      "moves": { "rain.level": [0, -40] }
    },
    "B": {
      "like": "A",
      "play": {
        "rain": "off",
        "bass": { "hold": true },
        "drums": { "cut": "0-4 | 4-6 2-4 | 8-10 8-9 11-12 | 4-6 14-16" },
        "bow": { "cut": "r:4 | 4-8 | r:4 | 12-16" },
        "voice": [
          { "cut": "1s-3s", "at": [0, 8] },
          { "cut": "7.2s-9.5s", "at": 12 }
        ]
      }
    }
  },
  "form": "A B",
  "mix": { "loudness": -14 }
}
```

- What has no beat is cut in seconds and laid on beats with `at`. It follows neither the tempo nor the key.
- The rain opens the piece and goes. Under all of it, it would be heard as noise.
- The bow answers the voice: two that lie in one octave take turns.
- A piece of a break begins on a stroke. `read_notes` shows where kick and snare lie.
- A piece of a tune or of chords brings its chord along. Take it from the same bar, or move it: `{"cut": "0-2", "semitones": -2}`.
- Pieces that follow each other in the recording, as `0-4 4-8`, stay one take.
- Bar lines are for pieces of a bar or less: between two of them stand four beats. With longer pieces leave all of them out: `0-15 r:1 16-32`.

## Before it is a loop

Three rounds of a loop can be alike. The fourth is not: another order, a softer piece, one backwards, a bar without it.

```json change
{
  "sections": {
    "B": {
      "play": { "keys": { "cut": "0-4 | 4-6 4-6@60 | 8-12 | 14-12 14-16" } }
    },
    "End": {
      "bars": 2,
      "play": { "keys": { "cut": "0-8", "speed": 0.5 } }
    }
  },
  "form": "A B End"
}
```

- `@60` plays a piece softer. So a note that jumps out is cut out and given less.
- A cut stops within milliseconds. A held tone needs a way out: `"moves": {"bow.level": [[7, 0], [8, -40]]}`. It often swells for a second first: begin the cut behind that.
- `"speed": 0.5` beside a cut plays it half as fast and an octave lower, and its first bar is then `0-8`: for an end, or for one section in which a break breathes.
- A single stroke takes notes. A loop never does: each note starts the whole loop again, and nothing warns you.

## Behind them

- An instrument gives itself away beside somebody who plays. Give it little: a low note under the first chord, an octave to the last word, in the middle of its range and softer than the recording.
- What is computed is good for a sub, a riser and a room. A kit can be made as well, stroke by stroke, with `make_sound`.
- A stroke with a second one in it stammers: `describe_sounds` lists its hits, as `0s 0.3s`. Keep the first: `{"cut": "0s-0.25s", "at": [0, 4]}`.
