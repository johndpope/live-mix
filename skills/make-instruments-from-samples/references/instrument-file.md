# An instrument as a text file

An `.sfz` by hand: which recording sounds on which key.

`make_instrument` writes such a file itself, and its answer ends with where that lies. Write one by hand when another sampler is to open it, or when you want what the tool has no word for: a loop of your own, a border between two keys, two recordings at once.

Ask the person whether you may put a file into a folder of theirs, and keep yours in one of its own, such as `My instruments`. If you have no tool that writes files, give them the text to save there. Then send `add_sounds` again. A piece plays the instrument by the name of its file.

Finish it first: each change of the file, or of the `note` of a recording in it, gives it another id, and a piece with the old one no longer finds it. `find_sounds` with `"kind": "instrument"` tells the new one.

## Notes in the names

Three files or more of a folder whose names differ in the note alone are an instrument by themselves, such as `Upright piano C3 p 1.wav`.

- The note is a letter with its octave, such as `Bb3`. The number of a key is not read.
- How loud is `p`, `mf`, `f`, or `v1`, `v2`, and the take stands apart from it: `f1` is the note F1. With the words "soft" and "loud" you get two instruments.
- Where `describe_sounds` says "perhaps", as of "Upright" alone, say what it is with `label_sound` and its `family`.
- One that is heard at another note than its name says is left out. Say which is right with `label_sound` and its `note`.

## Notes

Each `<region>` is one recording and the keys that play it:

```sfz My instruments/Kitchen bowls.sfz
<control> default_path=../Bowls/
<region> sample=Bowl 1.wav pitch_keycenter=D3 lokey=D2 hikey=E3
<region> sample=Bowl 2.wav pitch_keycenter=G3 lokey=F3 hikey=A#3
<region> sample=Bowl 3.wav pitch_keycenter=D4 lokey=B3 hikey=F#4
<region> sample=Bowl 4.wav pitch_keycenter=A4 lokey=G4 hikey=A5
```

- `sample` is a path from where the file itself lies, inside the folder that was added.
- `pitch_keycenter` is the note that was recorded, as `find_sounds` tells it. C4 is middle C. Where all are off by the same, that is put right, and `describe_sounds` tells it. Where one is wrong among right ones, nothing does: play every note once when you are done.
- Each reaches halfway to the next. The lowest `lokey` and the highest `hikey` are the range. A key that you forget is played by the nearest recording.
- Levels and tuning are put right when it is played, so `volume` and `tune` do nothing. With `hint_as_written=1` behind `<control>` they count: `volume=-12` was 12 dB softer then, and as loud as the others without. In a take that a piece lays by `cut` nothing is put right: a stroke out of tune gets a cut of its own there, `{"cut": "4s-5.8s", "at": 4, "semitones": 0.3}`.
- A part of a file is `offset=43218 end=127890`. They count samples: seconds times the rate that `describe_sounds` tells.

## By an id

Here a `sample` can be the id of a recording, from `find_sounds`, and then it may lie in any folder of the library. What stands behind `//` is for a reader:

```sfz
<control> hint_as_written=1
<region> sample=lib:pdpzq7jew2im key=36 transpose=2 // BD 04
<region> sample=lib:4zoony6wai7d faded 882 offset=43956 end=131998 key=60 // Evening take at 1 s
```

The files of `make_instrument` are written so. `faded` and `turned` behind an id say what was done to the end of a stretch and to its right side. `tune` in cents and `amplitude` in percent are what was put right, `transpose` in half steps and `volume` in dB are what you asked for. Of a drum's tuning the cents that are left are in `tune`.

- **For another sampler** copy the file, and put a path in the place of each id with the words behind it. It knows no ids, and with them goes the fade at the end of a stretch: a note that is held until there can end with a click. No other sampler has been tried with it.
- **To change it by hand**, copy `attic machine@2.sfz` to `attic machine@3.sfz` in the same folder, and write in the copy. It is the newest from then on. Never write in a version that a piece has played.

## A drum kit

```sfz My instruments/Attic kit.sfz
<control> default_path=../Attic drums/
<region> sample=Kick soft.wav key=36 hivel=63
<region> sample=Kick.wav key=36 lovel=64
<region> sample=Snare 1.wav key=38 seq_length=2 seq_position=1
<region> sample=Snare 2.wav key=38 seq_length=2 seq_position=2
<region> sample=Closed Hat.wav key=42 volume=-4 group=1
<region> sample=Open Hat.wav key=46 volume=-4 off_by=1 off_mode=time off_time=0.012
```

- `hivel` and `lovel`: the first is played up to this strength, the second from this one on. It goes from 0 to 127.
- `seq_position`: whose turn it is among the `seq_length` on this key.
- `group` and `off_by`: a stroke of group 1 ends what still sounds of the open hat, within 12 ms.
- A kit stays as loud as it was recorded, so here `volume` counts.

In a piece a drum is called by what its file is: kick, snare, closed hat. Where those names say nothing, such as `Frying pan.wav`, the keys do, as on a drum machine: 36 is the kick, 38 the snare, 42 the closed hat and 46 the open one. But then give the `.sfz` a name with the word "drums" in it, such as `Kitchen drums.sfz`: by its keys alone it is no kit.

## Notes that are held

An organ or a synthesizer can go round in the middle of its recording. The way round has to be a whole number of waves, about 1.5 s long: 196 waves of C3, at 130.81 Hz, are 66076 samples. `loop_end` names the last of them.

```sfz
<global> loop_mode=loop_continuous loop_crossfade=0.1
<region> sample=Reed C3.wav pitch_keycenter=C3 lokey=C2 hikey=E3 loop_start=44100 loop_end=110175
```

A voice or a bow changes all the time: let `make_instrument` look for the place. It writes the same words.

## What is not read

Filters, vibrato and effects. A filter or a vibrato goes on the part, in the piece: [movement](../../make-music/references/movement.md). Of several ways to play on key switches one is read: `describe_sounds` says which, and what was left out.
