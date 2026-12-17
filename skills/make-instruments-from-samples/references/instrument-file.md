# An instrument as a text file

How to write an `.sfz`, which says what sounds on which key.

Each `<region>` is one recording and the keys that play it. The file names its recordings by their paths from where it lies itself, and all of them have to be in the folder that was given to `add_sounds`. So ask the person whether you may put a file there, and keep yours in a folder of their own, such as `My instruments`. If you have no tool that writes files, give the person the text to save there. Then send `add_sounds` again. No recording is copied or changed.

## Recordings under any names

Ask which note was heard in each:

```json find_sounds
{ "in": "Bowls", "limit": 40 }
```

The answer says "one-shot at D3". Write it down with the keys around it:

```sfz My instruments/Kitchen bowls.sfz
<control> default_path=../Bowls/
<region> sample=Bowl 1.wav pitch_keycenter=D3 lokey=D2 hikey=E3
<region> sample=Bowl 2.wav pitch_keycenter=G3 lokey=F3 hikey=A#3
<region> sample=Bowl 3.wav pitch_keycenter=D4 lokey=B3 hikey=F#4
<region> sample=Bowl 4.wav pitch_keycenter=A4 lokey=G4 hikey=A5
```

- `pitch_keycenter` is the note that was recorded. C4 is middle C. Where all of them are off by the same, the instrument is put right, and `describe_sounds` tells you. Where one is wrong among right ones, nothing does. So play every note once when you are done.
- Each reaches halfway to the next. The lowest `lokey` and the highest `hikey` are the range of the instrument. A key that you forget in between is played by the nearest recording.
- Where one is louder than the rest or a little out of tune, that is put right when it is played. `volume` does nothing here. In a take that a piece lays by `cut` nothing is put right: there a stroke that is out of tune gets a cut of its own, moved by a part of a half step, `{"cut": "4s-5.8s", "at": 4, "semitones": 0.3}`.

## A drum kit

```sfz My instruments/Attic kit.sfz
<control> default_path=../Attic drums/
<region> sample=Kick soft.wav key=36 hivel=63
<region> sample=Kick.wav key=36 lovel=64
<region> sample=Snare 1.wav key=38 seq_length=2 seq_position=1
<region> sample=Snare 2.wav key=38 seq_length=2 seq_position=2
<region> sample=Closed Hat.wav key=42 volume=-4
<region> sample=Open Hat.wav key=46 volume=-4
```

- `hivel` and `lovel`: the first is played up to this strength, the second from this one on. It goes from 0 to 127.
- `seq_position`: whose turn it is among the `seq_length` on this key.
- A kit stays as loud as it was recorded, so here `volume` counts, in dB.

In a piece a drum is called by what its file is: kick, snare, closed hat. Where those names say nothing, such as `Frying pan.wav`, the keys do, as on a drum machine: 36 is the kick, 38 the snare, 42 the closed hat and 46 the open one. But then give the `.sfz` a name with the word "drums" in it, such as `Kitchen drums.sfz`: by its keys alone it is no kit. `describe_sounds` lists the drums.

An `o` is a soft stroke, which plays the soft kick. Drums alone have high peaks, so this piece is quieter than others:

```json piece
{
  "title": "The attic kit",
  "tempo": 96,
  "mix": { "loudness": -22 },
  "parts": { "drums": { "sound": "Attic kit" } },
  "sections": {
    "A": {
      "bars": 2,
      "play": {
        "drums": {
          "steps": {
            "kick": "x... ..o. x... .... | x... ..o. .... x...",
            "snare": ".... x... .... x... | .... x... .... x..o",
            "closed hat": "x.o. x.o. x.o. x... | x.o. x.o. x.o. x...",
            "open hat": ".... .... .... ..x. | .... .... .... ..x."
          }
        }
      }
    }
  },
  "form": "A"
}
```

## One sound over all keys

```sfz My instruments/Evening glass.sfz
<region> sample=../Kitchen/Wine glass.wav pitch_keycenter=A4 lokey=C2 hikey=C7 ampeg_release=4
```

By itself the glass stops when its note is over. Here it rings on for 4 seconds, and has more keys. Where a file says nothing of it, its name decides: a piano is damped, and a bell rings.

## One long recording

Ask where its notes begin:

```json describe_sounds
{ "sounds": ["Evening take"] }
```

"hits, after: 1s 3s 5s": each of them is a region. If it tells beats and a tempo instead, the take was held for a loop: say `"loop": false` with `label_sound`, and ask again.

Ask the person which note each of them is. If nobody knows, cut the take: `make_sound` with one `recorded` layer, its `start` and its `seconds` makes a file of one note. Put these into a folder of your own and add that, and the note of each is heard.

`offset` and `end` count samples, so multiply the seconds by the rate that the answer gives, here 44100. Begin 0.02 s before the hit, and end 0.1 s before the next:

```sfz My instruments/Evening piano.sfz
<global> sample=../Old upright/Evening take.wav
<region> offset=43218 end=127890 pitch_keycenter=C3 lokey=C2 hikey=C#3 hivel=63
<region> offset=131418 end=216090 pitch_keycenter=D#3 lokey=D3 hikey=E3 hivel=63
<region> offset=219618 end=304290 pitch_keycenter=F#3 lokey=F3 hikey=F#4 hivel=63
<region> offset=307818 end=392490 pitch_keycenter=C3 lokey=C2 hikey=C#3 lovel=64
<region> offset=396018 end=480690 pitch_keycenter=D#3 lokey=D3 hikey=E3 lovel=64
<region> offset=484218 pitch_keycenter=F#3 lokey=F3 hikey=F#4 lovel=64
```

Count the hits first. A cough is one as well, and no more than 48 are told of one file.

## Notes that are held

An organ or a synthesizer can go round in the middle of its recording. The way round has to be a whole number of waves, about 1.5 s long: 196 waves of C3, at 130.81 Hz, are 66076 samples. `loop_end` names the last of them.

```sfz
<global> loop_mode=loop_continuous loop_crossfade=0.1
<region> sample=Reed C3.wav pitch_keycenter=C3 lokey=C2 hikey=E3 loop_start=44100 loop_end=110175
```

A voice or a bow changes all the time, so going round is heard. Have those recorded longer.

## What is not read

Filters, vibrato, and a closed hat that silences the open one. A filter or a vibrato goes on the part, in the piece: [movement](../../make-music/references/movement.md).
