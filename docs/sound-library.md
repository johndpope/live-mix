# A person's own sounds

The recordings, loops and instruments that a person owns, read from the folders
they lie in. Each file is listened to once, so that a piece can ask for a sound in
plain words and play it in its own tempo and key.

The folders are only read. Nothing in them is moved, renamed or changed, and no sound
is copied into the library. What is known of them is kept in one folder of the library's
own, and the program sends none of it anywhere. A client of [the server](./mcp.md) is another matter: it
gives each answer, with the names of the files in it, to the model it works with.

How `live-mix` is installed is on [headless.md](./headless.md#install-it). Every
command here is a tool of the server as well, under the same name with
underscores.

## From a folder to a piece

Name a folder, look for something in it, and play it:

```sh
live-mix add-sounds folder=~/Music/Samples
```

```text
"/home/you/Music/Samples" is in the library, with 1 instrument and 14 sounds, 3 loops among them. What they are: pluck 6, bass 2, ambience 1, hat 1, snare 1 and 3 more kinds.
14 files were read now, and none of them was known in this folder before. It took 4 s.
Passed over, so they are not in the library:
- 1 file, "Dusty Room/Old strings.nki". These are files of Kontakt, and only Kontakt opens them. Recordings that lie beside them as WAV, AIFF, FLAC or CAF files are read all the same.
- 1 file, "Dusty Room/Read me.txt". These are neither sounds nor instruments of a kind that is read here.
The folder was only read. Nothing in it was written, moved or copied.
sound_folders with {"in":"/home/you/Music/Samples"} tells what it has for a piece, by tempo, key and kind. find_sounds looks for one sound by what it is.
```

```sh
live-mix find-sounds text="dusty break" tempo=88 key="A minor"
```

```text
In the library:
- lib:vcd4gxtzuroc "Dusty break 92 bpm": beat, loop of 8 beats at 92 BPM, 5.2 s, fits the piece 4% slower, in "Dusty Room/Loops"

What comes with Live Mix:
- glitch-kit with the preset "Broken stream": instrument (drums), click, double, pop, crackle, pip, cut and 6 more
…
```

A piece names a sound by its id, `lib:` and twelve letters and digits, or by its
name. This one plays two sounds of the folder above. In the place of `Upright` put an
instrument of your own, or any sound of yours with a pitch, and in that of `Dusty break 92
bpm` a loop with a beat. Then save it as `window.json`:

<!-- example: examples/library/window.json -->

```json
{
  "piece": {
    "title": "By the window",
    "tempo": 88,
    "key": "A minor",
    "parts": {
      "piano": { "sound": "Upright", "role": "lead" },
      "break": { "sound": "Dusty break 92 bpm" },
      "bass": { "sound": "string-bass" }
    },
    "sections": {
      "A": {
        "bars": 4,
        "chords": "Am9 | Fmaj7 | Dm9 | E7sus4",
        "play": {
          "piano": "r:1 E4:.5 G4:.5 B4:2 | A4:1.5 G4:.5 E4:2 | r:1 F4:.5 A4:.5 E5:2 | D5:3 r:1",
          "break": { "hold": true },
          "bass": { "follow": "bass" }
        }
      },
      "B": { "like": "A", "play": { "break": { "cut": "0-4 4-6 0-2" } } }
    },
    "form": "A B"
  }
}
```

```sh
live-mix make-music window.json
```

```text
by-the-window@1 is made.
file: /home/you/songs/live-mix/by-the-window/by-the-window@1.wav
midi: /home/you/songs/live-mix/by-the-window/by-the-window@1.mid
picture: /home/you/songs/live-mix/by-the-window/by-the-window@1.png

filled in or mended:
- sections.A.play.break and sections.B.play.break: "Dusty break 92 bpm" is a loop: it holds 8 beats at 92 BPM and is cut at its hits to play at 88
…
```

The piano is eight files of single notes that were put together by their names. The
loop goes round at the tempo of the piece in the first section, and is cut into
pieces by its beats in the second. [Pieces](./pieces.md#a-cut) has all that can be
done with either.

The folder in these examples was made for this page, out of sounds that the program
had rendered, so your answers have other names in them. What is shown was printed by the
commands beside it. The paths are shortened, and `…` stands for lines that are left out.

## Adding a folder

| Input of `add_sounds` | What it is                                                                                                                                            |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `folder`              | Needed. The path of a folder, from the top of a disk or from the home folder (`~/Music/Samples`). Any other counts from where the program was started |
| `forget`              | `true` takes the folder out of the library. Its files stay as they are                                                                                |

- **Name the folder that all the packs lie in.** Each pack in it can still be looked
  at and searched by its own name.
- **It takes a while the first time.** 20,863 sounds took about five minutes on an
  Apple M4. A command waits for all of it. A call to the server answers within 40
  seconds and the reading goes on: the same call again waits for the rest. What was
  read by then can be found and played.
- **It can be broken off.** What was read is kept, and the same command goes on from
  there.
- **It is not watched.** Name the folder again when there is something new in it. A
  file whose size and time are the same is not opened again, and nor is one that a folder
  above or below this one has brought already. One that was changed is read again, and the
  answer counts it as changed and not as new. An instrument whose own file is as it was is
  read again where a file that it is made of is another one, is gone or is there now, and is
  counted by itself.
- **A new version can read it once more.** Where it hears sounds or reads instruments in
  another way than the one before, it opens those files again when their folder is named the
  next time, and every `credit.txt` with them. That takes as long as at first, and the answer
  says how many files it was. What was said of a sound stays. `sound_folders` says how many
  files of a folder an older version has read, and about how long it takes to read them again.
  `find_sounds` says it in one line, and so does `make_music` where a part plays a sound of such
  a folder, each folder once for as long as the program runs. Nothing is read again before you
  name the folder.
- **A disk that is not connected takes nothing with it.** Its sounds stay in the
  library and are played again once it is back. Until then they come last in an answer,
  and so does an instrument that has one of its recordings there.
- **A folder that was moved** is recognized when it is named at its new place, where 90
  percent of its files are the same and its old place is gone. A copy is another folder.
- **`forget` keeps what was said.** Names, corrections and rejections stand again when
  the folder is added again, or the folder over it or one in it in its place. A folder
  that was moved or got another name meanwhile is known again by what is in it
  ([how](./report.md#where-a-rejection-is-kept)).
- **`forget` takes out a folder that was named**, and none that lies in it. For a pack in
  there the answer gives the call of `keep_verdict` after which nothing of it is
  [offered any more](./report.md#left-out-of-every-search).

`sound_folders` tells what there is. With `in`, a folder or a pack by its path or its
name alone, it lists the loops by tempo and key, the single sounds by kind and the
instruments:

```sh
live-mix sound-folders in="Dusty Room"
```

```text
"/home/you/Music/Samples/Dusty Room" has 14 sounds, 3 loops among them, 1 instrument: pluck 6, bass 2, hat 1, beat 1, ambience 1 and 3 more.

Loops, by their tempo and key:
- 92 BPM in A minor (1): "Soft keys 92 bpm Am"
- 92 BPM, drums (1): "Dusty break 92 bpm"

What goes on, with no beat that is known:
- ambience (1): "Rain on the roof"

Single sounds:
- bass (2): "Upright C3 f" and "Upright C3 p"
- hat (1): "Closed hat"
…
```

A folder is found by its name whatever its capitals, its accents and its signs are. Where
several are called so, in one folder that was added or in two of them, all of those are looked
through, and `sound_folders` says which they are. A sign can be all that tells two folders apart,
as the sharp of a `C#` beside a `C`. Then the one is meant that is written as it was asked for.

### Folders that are looked for by themselves

`sound_folders` also names those of the folders below that are on the computer and in
no folder that was added. All that is looked at is whether they are there. Nothing in
them is read before somebody names one.

| On a Mac                                    | Where                                                                    |
| ------------------------------------------- | ------------------------------------------------------------------------ |
| Splice                                      | `~/Splice`                                                               |
| The User Library and the packs of Live      | `~/Music/Ableton/User Library`, `~/Music/Ableton/Factory Packs`          |
| The Core Library of each Live               | `Contents/App-Resources/Core Library` in each Live under `/Applications` |
| Logic                                       | `~/Music/Logic Pro Library.bundle`, `/Library/Application Support/Logic` |
| GarageBand                                  | `/Library/Application Support/GarageBand`                                |
| Apple's loops, and those of your own        | `/Library/Audio/Apple Loops/Apple`, `~/Library/Audio/Apple Loops`        |
| Instruments of your own for Logic's sampler | `~/Music/Audio Music Apps/Sampler Instruments`                           |

| On Windows                             | Where                                                                            |
| -------------------------------------- | -------------------------------------------------------------------------------- |
| Splice                                 | `Documents\Splice` in the home folder                                            |
| The User Library and the packs of Live | `Documents\Ableton\User Library`, `Documents\Ableton\Factory Packs`              |
| The Core Library of each Live          | `Resources\Core Library` in each folder of a Live under `C:\ProgramData\Ableton` |

On Linux none are known.

### Folders that are refused

A whole disk, a whole home folder and whatever holds one, the folders of the system, and
those that the library and its instruments are kept in. Where programs keep their files,
such as in `/Library`, `~/Library`, `/Applications`, `/opt`, `/tmp`, `C:\Program Files` and
`AppData`, all of it is refused and a folder in it is taken.

```text
"/home/you" is a whole home folder. Name the folder your samples are in, such as ~/Music/Samples.
```

In a folder that is taken, a link is followed only where it stays inside. Nothing that lies
outside the folders you named is ever opened.

## What is read

| Kind          | Endings                                                                                | What it needs                                                                                            |
| ------------- | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| Sounds        | `.wav`, `.wave`, `.bwf`, `.aif`, `.aiff`, `.aifc`, `.flac`, `.caf`                     | Nothing                                                                                                  |
| Packed sounds | `.mp3`, `.m4a`, `.aac`, `.ogg`, `.oga`, `.opus`, and a `.caf` whose samples are packed | ffmpeg. On a Mac without it `afconvert`, which every Mac has, unpacks all but `.ogg`, `.oga` and `.opus` |
| Instruments   | `.sfz`, `.dspreset`, `.exs`, `.adg`, `.adv`                                            | The recordings that they name, [in a folder that was added](#the-file-of-a-sampler)                      |

- In WAV and AIFF files, whole numbers of 8 to 32 bits and floats of 32 or 64 are read.
  In WAV files A-law and mu-law are too, and RF64 and BW64 count as WAV.
- A sound has up to 32 channels and a rate from 1,000 to 1,048,575 Hz, and lasts ten
  minutes at most. One with many channels or a high rate has to be shorter: 466 seconds in
  six channels at 48,000 Hz, 349 in eight, and 349 in stereo at 192,000 Hz. A file takes
  500 MB at most, and that of an instrument 5 MB.
- What a file says of itself is read too: root notes, loop points, tempo, beats, key,
  and the texts beside them. [Instrument file formats](./instrument-formats.md) has the
  details.
- ffmpeg is looked for among the programs that a terminal finds, and in
  `/opt/homebrew/bin`, `/usr/local/bin` and `/opt/local/bin`. It is handed a copy of the
  file in a temporary folder, which is thrown away, and so is `afconvert` where that takes
  its place. No other program is started.

### What is passed over

The answer counts the files for each reason, names the first two and says what can be done.
To hear of others, name the folder that they lie in: it gets an answer of its own.

| What it is                                                                   | What is said                                                                                                                                                                                                                            |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A sample that Live has locked                                                | Only Live opens these samples, since it packed them in a way of its own. Export from Live what you want to use here, as WAV files.                                                                                                      |
| A pack of Live that is not installed (`.alp`)                                | These are packs of Live that are not installed. Open each of them in Live, which installs it, then look through the folder that it was installed in.                                                                                    |
| `.nki`, `.nkm`, `.nkb`, `.nkx`, `.ncw` and the like                          | These are files of Kontakt, and only Kontakt opens them. Recordings that lie beside them as WAV, AIFF, FLAC or CAF files are read all the same.                                                                                         |
| `.rx2`, `.rex`, `.rcy`                                                       | These are REX loops, which are not read here. Export them as WAV files from a program that plays them.                                                                                                                                  |
| `.sf2`, `.sf3`                                                               | These are SoundFonts, which are not read here yet.                                                                                                                                                                                      |
| A preset with no recordings in it                                            | These are presets with no recordings in them, such as those of a synthesizer or of plug-ins of other makers. There is nothing in them that can be played here.                                                                          |
| A packed sound, where nothing unpacks it                                     | Only ffmpeg reads files of this kind, and none was found on this computer. Install it, then look through the folder again.                                                                                                              |
| A file that lies only in a cloud                                             | These are only in a cloud, and to open them would fetch them. Have them kept on this computer, then look through the folder again.                                                                                                      |
| A sound of more than ten minutes                                             | These are longer than ten minutes, which is the most for one sound.                                                                                                                                                                     |
| A file over the size above                                                   | These are too large: the most is 500 MB for a sound and 5 MB for an instrument.                                                                                                                                                         |
| A link that leads out, or an `.sfz` or `.dspreset` that names a file outside | These lead out of the folder, or are SFZ or DSPRESET files that name a file outside it or by its whole path, and none of that is opened. Name a folder that holds both, and have such a file name its sounds from where it lies itself. |
| An `.sfz` or `.dspreset` with some of its sounds in the folder, others not   | These name a file outside the folder, or one by its whole path, and none of that is opened. Name a folder that holds both, and have such a file name its sounds from where it lies itself.                                              |
| A file that is damaged or cut off, or an instrument with nothing to play     | These could not be read. Each has its own reason beside it.                                                                                                                                                                             |
| A file or a folder whose name is not in UTF-8                                | Its name is not in UTF-8, as older programs leave one, so it cannot be opened here. Give it another name.                                                                                                                               |
| A file that went away meanwhile                                              | These went away or were changed while the folder was looked through. Look through it again.                                                                                                                                             |
| A name that begins with a dot                                                | These are hidden: their names begin with a dot, or a Mac has packed them beside the others.                                                                                                                                             |
| Anything else                                                                | These are neither sounds nor instruments of a kind that is read here.                                                                                                                                                                   |

An instrument that has only some of its sounds outside is in the library all the same. It is
told after what was passed over, under "In the library, but without what lies outside of the
folder:".

Two files are not spoken of: the one that Live keeps beside each sample (`.asd`), with the
picture of it, and a [`credit.txt`](#from-a-link).

## What is worked out about a sound

```sh
live-mix describe-sounds sounds='["Dusty break 92 bpm","Upright"]' tempo=88 key="A minor"
```

```text
lib:vcd4gxtzuroc "Dusty break 92 bpm", in the library:
- kind: beat, by its name
- plays: as a loop, by its name
- beats: 8, by its name
- tempo: 92 BPM, by its name
- length: 5.2 s (stereo, 48 kHz, 24 bit, wav)
- level: -16.8 LUFS, -6.3 dB where it is loudest, peaks at -1.0 dB
- spectrum: centred on 329 Hz, with 87% under 150 Hz, 9.7% up to 2 kHz, 1.7% up to 8 kHz and 1.3% over that
- hits, on these of its 8 beats: 0 0.5 0.75 1 1.5 1.75 2 2.5 2.75 3 3.5 3.75 4 4.5 4.75 5 5.5 5.75 6 6.25 6.5 6.75 7 7.5 7.75
- goes: straight
- in a piece at 88 BPM in A minor: it holds 8 beats at 92 BPM and is cut at its hits to play at 88
- to play it: a part with {"sound":"lib:vcd4gxtzuroc"}, and in a section {"hold":true} to let it run, or {"cut":"0-4 0-4 4-8"} for pieces of it by its beats
- words: dusty, break, room
- lies in: "/home/you/Music/Samples/Dusty Room/Loops/Dusty break 92 bpm.wav"
…
```

One call describes one to six sounds. With the `tempo` and the `key` of a piece it
tells what has to be done to each. With a `tempo` one more line says how the hits of a
recording lie against the beat, as this one of a take that somebody played:

```text
- beside the beat at 100 BPM: its 31 hits are 31 ms behind the sixteenths on the whole, with 64 ms between the early ones and the late ones, which stumbles beside a drum unless some of them are an echo
```

What a take has in common at one place of the beat is taken off before the second of the
two figures, so a hand that swings has a small one. From more than 40 ms on, and with
twelve hits or more, the line says that it stumbles, and a report says of a take beside
a drum that it [strays](./report.md#a-take-that-strays-from-the-beat). An echo that was
recorded with a take counts as one of its hits here, and a report lets it be. A take
that has another tempo than it is taken for goes further from the beat with each bar,
and of that the line says how far:

```text
- beside the beat at 100 BPM: its 16 hits go from 0 ms behind the beat at its start to 90 ms behind it at its end, so it is 2% slower than it is taken for
```

Of a recording that is no loop one line says whether it keeps a beat of its own, as this one
of a take that somebody played:

```text
- keeps a beat of its own: 84.1 BPM, nine of ten of its 32 hits within 12 ms
```

Tempos from 56 to 184 are tried on it. A piece at the tempo it keeps plays it as it is, and
`"tight": 1` beside a cut lays it on the beat of any other ([a cut](./pieces.md#a-cut)). Where
its tempo gives, the line says between which two it goes, and where it keeps none, how near it
comes to one at the best. With fewer than eight hits there is no such line.

| Fact            | What it is                                                                                                                                                                                                                                                         |
| --------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| kind            | Its family, one of those below                                                                                                                                                                                                                                     |
| plays           | Once, as a loop, or as a note that can be held, where its file has a loop in it. An ambience, a texture or a noise of 4 s or more goes on for as long as it is wanted, with no beat                                                                                |
| beats, tempo    | How many beats are in a loop, and how many go into a minute. What is played once, such as a line that is sung, has a tempo if its name or somebody says one, and beats if somebody says them                                                                       |
| key             | A root, and major or minor: of a sound with several notes, and of a loop that is named for one. Where nobody knows whether it is major or minor, it says so: `C, major or minor not heard`. Drums have a key only where their file or their name writes it in full |
| note            | Of a sound with one pitch. C4 is the middle C, the MIDI note 60                                                                                                                                                                                                    |
| length          | In seconds, with the channels, the rate, the bits and the format. Of a single sound also when it is loudest, and when it is gone (40 dB down)                                                                                                                      |
| level           | Loudness in LUFS, the loudest 50 ms and the highest peak                                                                                                                                                                                                           |
| spectrum        | Where the middle of its energy lies, in Hz, which is how bright it is, and how the energy is shared out                                                                                                                                                            |
| hits            | Where something is struck in it, counted in its beats                                                                                                                                                                                                              |
| goes            | Of a loop with four strokes or more off the beat: straight, in triplets, or swung, with the `swing` for what is written beside it                                                                                                                                  |
| beside the beat | With a `tempo`, of what is struck eight times or more: how far its hits lie behind the sixteenths or the triplets on the whole, and how far the late ones lie behind the early ones, or from where to where they go                                                |
| words           | From its name, its folders and its file, with the tags that somebody put on                                                                                                                                                                                        |
| in doubt        | What can hardly be true of it as it is labelled, such as a kick of nine seconds                                                                                                                                                                                    |
| lies in         | Every place that it lies in. A copy under another name is the same sound, and each of its names finds it                                                                                                                                                           |

The families are:

- **drums**: kick, snare, clap, rim, hat, cymbal, tom, shaker, percussion, beat (several
  drums together in one recording), kit (an instrument with a drum on each key)
- **tuned**: bass, piano, keys, organ, guitar, strings, brass, winds, mallet, bell, pad,
  lead, pluck, stab (a chord hit once), synth
- **voice**: voice, choir
- **effects**: riser, fall, whoosh, impact, noise, texture, ambience, foley (things
  handled: steps, doors, cloth), effect
- **unknown**

### How sure it is

Behind each fact stands who says so:

| It says          | Where it comes from                                          |
| ---------------- | ------------------------------------------------------------ |
| as a person said | [A correction](#putting-it-right). It stands over all others |
| as a model said  | A correction too. Only a person's word stands over it        |
| as its file says | What its maker wrote into the file                           |
| by its name      | Its name and the names of its folders                        |
| by its sound     | What was heard in it                                         |

`perhaps` stands before what is less than 0.6 sure on a scale to 1. How sure a key is that was
only heard, is how often such a one has the right seven notes. Where two of them do not agree,
both are told: `keys, by its name (synth by its sound)`.

None of them is read alone. The length of a sound is held against what its name and its file
say, since a loop is as long as whole bars:

- **A number** in a name is its tempo where `bpm` stands by it. Without that it is one where the
  sound comes to whole bars at it: `Soft keys 92` of 10.4 s holds 16 beats at 92, and
  `Soft keys 97` of the same length is told by what is heard in it.
- **A letter** alone is the root of the key of a loop: `Soft keys 92 bpm A`. The notes that are heard
  tell whether that is minor or major. Where they go as well with the one as with the other nothing
  is guessed, and it says `in A, major or minor not heard`. A search for either of the two keys finds
  it, after those that are surely in it. In a name of drums a letter is no key. In that of a sound
  that is struck once it is the note, where that note is heard in it.
- **A long recording** is no loop by its length alone, and nor is one note that dies away. One of
  more than 64 seconds goes round only where its name or its file says so. So does one of more than
  ten that dies away, unless it was cut to 4, 8, 16 or 32 bars of a tempo that was heard surely.
- **A single stroke** is over within ten seconds. What is called a kick, a snare, a clap, a hat or a
  stab, lasts longer and does not go round is what the other words of its path say. Where those say
  no more than that it is of drums, it is `beat` from four strokes on and `impact` below that. It
  carries a doubt, and what it was called is told beside it.
- **Single sounds in a row** can have the length of whole bars. Four or more, evenly laid and a
  second and a half apart or farther, that go round by their length alone carry a doubt that says
  what to do: `say that it is no loop where each of them is to be played by itself`. So does a loop
  that at the tempo a person gave holds 21 beats: `say how many beats it holds`.
- **What is only heard** takes nothing away from what is read. A mix of all that plays is heard as a
  `beat`, and so is a hook. Where it has a tone and is in a key, by its file, its folder or the ear,
  its family is `unknown` instead, and it keeps that key.

A name is read as a whole, with its folders. What both of them say outweighs one word or one code
that says something else: `Brass rise` in a folder `Brass` is `brass`, and `Clap MC 07` in a folder
of claps is no conga. The title of a pack that has folders of its own does not count for that:
`Slow Brass Kick 3` in `Slow Brass/Hits` is a kick.

- **What is not in it** stands behind `no`, `without`, `minus` or `less`: `Room tops 92 no kick`
  is no kick.
- **One drum** that goes round stays that drum: a loop of claps is `clap`, and `beat` is for
  several drums together.
- **What it is for** counts before what it is made of, where a name has both: `String riser` is
  `riser`. In a folder of effects `rise`, `fall` or `sweep` is enough for that. Elsewhere the sound
  has to last a bar as well, which is two seconds where its name has no tempo. Where its folder names
  what plays it, it is that, unless it is called a rise and is heard to rise.
- **A voice and an instrument** in one name are the instrument in a folder of what plays notes:
  `Synth loops/Vox synth` is `synth`, and in a folder of voices it is `voice`. A choir is one
  wherever it lies.
- **The number of a drum machine** alone is the bass that it plays: `808 long C` is `bass`. With the
  letters of the machine before it, or in a folder of its kit or of its one-shots, it is drums, and
  short names there are read as its drums: `CL` is its claves.
- **A word for a kind of file** is no style: beside `WAV`, `REX` or `AIFF` in the name of a folder,
  "acid" says how the loops were cut.
- **A 7 or a 9** behind a letter is a chord and no octave where the name or a folder speaks of
  chords, or where a sign follows as in `E7#9`. It is the note all the same where that is heard.
- **Loops of chords** in a pack of house or techno are tagged `stab`, so that "stabs" finds them.
  They stay `synth` where nobody says what plays them.
- **What it is like** is not what it is: `Synth robot` is `synth`. A `triangle` is a wave in a
  folder of synths, or where it has a note such as `C3` and no drums are named beside it.
  `Organ creek` in a folder of field recordings is `ambience`, unless a tone is heard in it or its
  name has a key or a note.
- **An upright** is a bass or a piano by the notes that it reaches. Where they could be of either,
  both are told.

### How often it is right

**A blind check** is the fairest measure of it, and three were made. All 20,868 sounds of one person's
library were labelled. 200 of them were drawn at random, later 200 others, and later 200 more. A
language model that was shown nothing of these but their length and their path said what each one is.
Nobody listened to them. The labels agree with the model for:

| Label               | The first 200        | The second 200       | The third 200       |
| ------------------- | -------------------- | -------------------- | ------------------- |
| Family              | 96.5 percent of 200  | 88.5 percent of 200  | 96.5 percent of 200 |
| Loop or played once | 96.0 percent of 200  | 95.0 percent of 200  | 95.5 percent of 200 |
| Tempo               | 100.0 percent of 177 | 100.0 percent of 178 | 97.9 percent of 189 |
| Key                 | 89.4 percent of 170  | 83.7 percent of 172  | 91.8 percent of 170 |

**The third is the fairest figure.** What was wrong among the first 400 had been looked at and mended
by then, so the first two columns tell how well the rules fit names that they were mended with.
Nobody had looked at the third 200. In a library that the rules have never met they can be right less
often still: they were made with the names of some 4,300 sounds of this one, a fifth of it, so about
40 of each 200 can be among those.

Of the third 200, seven families differ. Four of these are loops of a whole band, which have no family
here, and three are fair either way. Of the 14 keys that differ, 12 are of single notes, where the note
is told here and no key. The four tempos are of a loop whose name says one and whose length another,
and of three sounds played once whose names carry one.

**Kept aside** while the rules were made were 434 sounds of that library. A language model settled
what is right of each, from its name, its folders, its length and what its file says, and from what
the program had heard in it where those left it open. What it could not settle is not counted.
Nobody listened to them. The first time they were judged 96.7 percent of all these labels were
right, and most of what was wrong has been mended since, so the figures of now are no longer those
of sounds that nobody had looked at:

| Label               | Right        | Of  |
| ------------------- | ------------ | --- |
| Family              | 99.1 percent | 430 |
| Loop or played once | 99.0 percent | 403 |
| Tempo               | 99.3 percent | 431 |
| Key                 | 98.6 percent | 419 |

**By its name and its folders alone**, among 3,028 of the names that the rules were made with, the
family was right for 2,790 of the 2,886 that say one. Of the other 96, 53 are loops of a single drum,
which were still held to be `beat` when it was settled what is right. A tempo that was at least 0.8
sure was right for all 1,816.

**The blind checks were counted before the last mend of the rules**, which came of names that were
made up to try them. It changed no label of the 434 sounds or of the 3,028 names, and the checks were
not made again.

**By its sound alone** a file tells much less. 247 sounds that this package renders were written
as files with a number for a name, read as any folder is, and held to what had been played:

| Label                                                                    | Right         | Of  |
| ------------------------------------------------------------------------ | ------------- | --- |
| Loop or played once                                                      | 100.0 percent | 247 |
| Note of a pitched sound that is played once, within 50 cents             | 96.6 percent  | 116 |
| Tempo of a drum loop, within 2 percent, half and double counted as right | 100.0 percent | 53  |
| Tempo of a loop with notes, the same way                                 | 92.3 percent  | 13  |
| Key of a loop with several notes                                         | 77.8 percent  | 18  |
| Family                                                                   | 44.9 percent  | 247 |
| Family, where it is told without `perhaps`                               | 80.0 percent  | 15  |

In a checkout of the repository `node scripts/measure-library.mjs` prints this table again, in
about a minute.

**The key of real loops** was counted over 2,171 of a person's own, whose names or files give the
root and the mode. With that hidden a key was heard in 1,386 of them. One that is told without
`perhaps` had the right seven notes 72 times in a hundred and the right key 63 times, and one with
`perhaps` 44 and 36 times. At a root that is known, as from a letter in a name, major or minor was
right for 86 in a hundred, and for one loop in five the two were too near each other to tell. Nobody
listened to them.

**Listen before you rely on** these:

- whatever is told with `perhaps`;
- a key that is told `by its sound`: also without `perhaps` three in ten have other notes;
- whether a key is minor or major where its name has the letter alone: one in seven is the other;
- a loop in five or in seven whose name has a number without `bpm`. Meters in names are not read;
- a loop of five, seven, ten or fourteen beats whose name says nothing of it. By its sound alone it
  is held for something that is played once. `label_sound` with `"loop": true` and its `beats`
  puts that right;
- which of texture, noise, ambience, foley and effect a recorded sound is;
- whether a sung verse in a folder of loops goes round.

On the disks of old samplers several shortened words often stand in one name without a space.
Such a name says nothing here, and the sound alone decides.

## Putting it right

```sh
live-mix label-sound sound=Upright family=piano name="Upright by the window" person=true
```

```text
It is kept as the word of the person, and this is different now:
- family: piano (before: bass, by its name)
- name: "Upright by the window" (before: "Upright"). No file is renamed
In the library it is now lib:frhzxzkxszvk "Upright by the window": piano, an instrument of 8 recordings, C2 to G5, in "Dusty Room/Upright"
```

| Input of `label_sound` | What it is                                                                                                                                          |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sound`                | Needed. One sound or instrument of the library, by its id, its name or its path                                                                     |
| `name`                 | What it is to be called here, 120 letters at most. The file keeps its own name                                                                      |
| `family`               | One of the families above. One recording is never a `kit`                                                                                           |
| `loop`                 | `true` where it goes round, `false` where it is played once                                                                                         |
| `tempo`, `beats`       | 20 to 300 beats a minute, and 1 or more of them. One of the two gives the other out of the length. Where it rings on after its last beat, send both |
| `key`                  | `G minor`, `Bb`, `F# dorian`. It is kept as the major or minor key with the same notes, and said                                                    |
| `note`                 | The note it was recorded at: `A2`, `F#3`                                                                                                            |
| `tags`, `untag`        | Lists of words to find it by, and of words to take off. 40 letters each at most                                                                     |
| `rejected`             | Why it is not to be used again, 200 letters at most. No search offers it from then on                                                               |
| `person`               | `true` where a person said it. Without it, it is kept as the word of a model, and the answer says how it becomes theirs                             |

What is left out stays as it is. `tempo`, `key`, `note` and `rejected` can be `null`,
which says that there is none, or that the sound can be used again. In a terminal
`note=null` says it, and so does a file ([arguments](./mcp.md#arguments)). This is
`no-note.json`:

<!-- example: examples/library/no-note.json -->

```json
{ "sound": "Soft kick", "note": null }
```

```sh
live-mix label-sound no-note.json
```

```text
It is kept as your word, and this is different now:
- note: none (before: G1, by its sound)
In the library it is now lib:zhr4xnfhqxxi "Soft kick": kick, one-shot, 0.9 s, in "Dusty Room/Drums"
```

A sound that was turned down is left out by `find_sounds` from then on, which says so, whose
word that was, and what takes it back:

```text
1 was left out, because it was rejected: lib:susvjpndrhmw "Closed hat" (a model said "it is cut off too soon"). label_sound {"sound":"lib:susvjpndrhmw","rejected":null} offers it again.
```

With `"person": true` it is the word of the person. Their reason stands there without "a model
said", and `keep_verdict` with `allow` is the call that takes it back.

`describe_sounds` goes on telling of it, and says that it is not to be used and why. For
one folder `sound_folders` tells it apart from what is offered there. A piece that names it
plays it, and its answer says the same. `keep_verdict`
turns down more than one sound at a time, such as a folder with all that is in it, and what
comes with the package too ([left out of every search](./report.md#left-out-of-every-search)).
`label_sound` answers `rejected` for one of those with that call. `allow` takes back what was
said here. What `keep_verdict` was told is always the word of a person, so here
`"rejected": null` takes that back with `"person": true`. Where the folder of the sound was
turned down, or its instrument, `"rejected": null` does not bring the sound back. The answer
says that it is still left out, with what, and how it is offered again. Where the person
asked for one sound out of such a folder with `allow`, it stays on offer with all that it
plays, whatever a model says against that or against an instrument that plays the same, until
they turn it down themselves.

- **What is said belongs to the sound** and not to its file: it holds after the file was
  moved or renamed, and in every copy.
- **Of an instrument** only `name`, `family`, `tags`, `untag` and `rejected` can be said.
  The rest is said of each recording.
- **Another `note`** for one recording of an instrument that was put together by names makes
  another instrument of it, with another id, as the answer says, and so does one more file in
  its folder. The id before leads to it: a piece that names that one plays what took its
  place and says so, and what was said of the old one, its name, its family and its tags,
  holds for the new one, as does that it was turned down. The id leads nowhere once the library's
  [`index.json`](#where-it-is-kept-and-how-to-throw-it-away) is lost.
- **A change in the file** of an instrument that has its own makes another one too. There the
  id before leads to nothing, and of what was said of the old one only that it was turned
  down holds for the new one.

## Search in plain words

`find_sounds` looks through the library first, then through what was made and what ships
with the package. All that it takes is [in one table](./headless.md#find_sounds): `in`, `like`
and `from=library` keep it to a person's own sounds, and `tempo` and `key` are those of the
piece that a sound is for. What it reads in `text`:

- **What it is**: a family or a word for one (kick, choir, rain), and any word of its
  name, its folders or its tags.
- **How it sounds**: warm, dark, bright, deep, dusty, punchy, dry, soft and gritty are
  measured against others of its kind. "Slow" is what takes long to begin, and of a loop one at a
  low tempo, as "fast" is one at a high tempo. What was only measured is told as what was measured,
  as in `darker than most of its kind`.
- **How long, how loud, how bright and how fast** it is: for `long`, `short`, `ringing`, `loud`,
  `quiet`, `bright`, `dark`, `soft`, `fast` and `slow` what was measured counts first. A hat that is
  called long and is over in a quarter of a second comes after one that rings for a second. The name
  counts where nothing was measured, or where there are fewer than four of a kind to hold it against.
- **How it is played, or in what room**: `plucked`, `muted`, `staccato`, `brushed`, `with a room`.
  That counts for more than a mood does.
- **In other words**: `plucked violin` finds one that is called `pizz`, `violin` a fiddle, and
  `street` what is called `traffic`. What has the word itself comes first, then what says the same,
  and then what is only near to it or measures so. A word that is written as one with another, or
  with a common slip, is found as well. A word for all of a kind finds each of it, as `drum machine`
  finds an `808`. But a `samba` is no salsa, and the one is only near to the other.
- **A style and a way of playing** that are asked for in words count for more than what only measures
  as a mood does: for a `dusty house clap` one of a house pack comes before the dustiest of all.
- **A mood** is found only where somebody wrote it, or another word for it, into a name or a
  tag: `sad` brings `Melancholy keys` as well.
- **What is not to be in it**: `drum loop, no kick`, `kickless drum loop`, `without vocals`,
  `apart from strings`, `keys other than a piano` or `noise-free`. What says that it has it is left
  out, and what says that it has none comes first.
- **Its own name**: its whole name, or three words of it or more, bring that very sound first. A
  name that has every word that was asked for comes before what is only more surely of that kind.
- **The thing first**: what stands before `with`, `for`, `of` or `like` is what is asked for. A
  `snare with a short room` is a snare, and no short one.
- **A single stroke**: a kick, a snare, an `808` or a sub is meant to be struck once, and a loop of one
  comes after that, unless `loop`, `roll`, `build`, `fill` or a tempo is said.
- **A whole loop** comes before its parts, such as its top, its fill or its hats alone, unless one
  of those is asked for, or no kick is wanted, which a top has none of.
- **What goes on** without a beat is found with `kind=loop` too: an ambience, a texture or a noise
  of four seconds or more.
- **Of two words for a kind** the one that fewer are called by tells more, unless it is for what any
  of that kind can do. Any voice can sing or be chopped up, so for `female vocal chop` the voice of a
  woman comes first. A folder says it nearly as well as a name.
- **One thing at a time**: a drum loop in one call and a bass in the next.

A tempo and a key that fit the piece count for more than a mood, and the instrument for more than
the way it is played. What can be brought to the key, a loop or an instrument, comes before what is
played once in another, and the less it has to be moved the sooner it comes.

A note that is asked for, as in `sub in F`, counts for more than a word that few of a kind say of
themselves, so a bass at F comes before a sub at G. It makes no other instrument of a sound: for
`trombone in F` a trombone at another note comes before a horn at that one, and for an acoustic guitar
no electric one does. Another note or key counts against a sound, and one that has none that is known
stands between the two.

A part of a piece is played at any note. So a key or a note in the words of a part says only which
comes first of two that are alike.

Without `text` it is a list: what a person has of a `kind` or in a folder, or what ships of
that kind where they have none. The answer says which.

**Of takes** that differ only in a number, a letter or a key at the end of their name, two at most
stand among the first five where something else fits as well. Nothing takes the place of a third that
fits less: no loop where one stroke was asked for, nothing in another key, and nothing short where
something long was. The line says how many more there are and what brings them, as in `3 more takes
with a higher "limit"`, or `6 more takes with a higher "limit", and 21 with this folder as "in" too`
where not all come with the highest. Where a `kind`, a folder or a length leaves out what is asked
for, and fewer come than `limit` allows, the answer says that too: `"kind" leaves out 4 more that
fit.` So many more come when the same is asked without that field.

**How many there are** is told where not all of them are: `In the library, 5 of 16:` tells of five,
and sixteen have every word that these five have. With a higher `limit` others are told of as well,
which have fewer of the words, so the second number can grow with it.

**The first line says what is not there.** It names a word only where nothing in the library is
called by it, nor by another that says the same, whatever a field of the call leaves out:

- `There is no "harp" in the library. The nearest in it:` Nothing is one, or is called one.
- `No "piano" in the library is called "felt" or anything like it. The nearest in it:` There are
  pianos. What comes first can measure so, which its line says.
- `No "shaker" in the library is a loop. The nearest in it:` There are single ones.
- `None of these is called "picking" or anything like it. In the library:` Another is, which comes
  later or was left out.
- `Nothing has to do with "swing". In the library:` No sound of any kind is called so.
- `Nothing in the library is called "french horn", and what is called "horn" does not tell which one it is.`
  The nearest are told after it, and one of those may be it.
- `There is no "door" in the library. Nothing in the library comes near to it.` No nearest are told.
  Where something else is only called so, as a song is after a train, it stands under a line of its
  own, `Only called so in the library:`.

Each word stands there as it was typed. Where neither a name nor what was heard tells the kind of
one sound in ten or more, the line says that too: `There is no "piano" in the library as far as is
known: nothing tells what 44 of its 79 sounds are.` While a folder is still being read, it speaks of
`what was read of the library so far`, since what is missing may come yet. And a word is not called missing where its letters stand in a longer one
that the program does not know: a folder called "aldergrandpiano" may well hold a grand.

Where the first line says nothing of that kind, each word of the request is met by something that is
told of. Of what nothing is really that, only the nearest are told:

```sh
live-mix find-sounds text="church organ" from=library
```

```text
There is no "organ" in the library.

The nearest in the library:
- lib:frhzxzkxszvk "Upright by the window": piano, an instrument of 8 recordings, C2 to G5, in "Dusty Room/Upright"
- lib:5zvuemg43n66 "Soft keys 92 bpm Am": keys, loop of 16 beats at 92 BPM in A minor, 10.4 s, in "Dusty Room/Loops"
- lib:tytojabmjgre "Upright C3 f": bass, one-shot at C3, 3.6 s, plays C1 to C5, a recording of the instrument Upright by the window, in "Dusty Room/Upright"

Nothing has to do with "church".
…
```

How well words find something was counted over what ships with the package. For 81 requests that
nobody had tuned it for, something of the kind that was meant came first in 79 percent and stood
among the first three in 93. A test keeps it among the first eight in 90 percent of them. By the
words of what ships alone, without the lists of what people say for them, it came first in 49
percent and stood among the first eight in 79.

How well they find a person's own sounds hangs on how those are named. It was counted for sixty
requests, such as "snare with a short room" or "solo flute", with five answers to each. For every
request it is written down which sounds are what was asked for, which are only near to it and which
are neither, by their names, their folders and what was heard in them. Nobody listened to them:

| Library                         | What was asked for | Near | Neither | First is it | Among five |
| ------------------------------- | ------------------ | ---- | ------- | ----------- | ---------- |
| 672 entries, made up for a test | 240                | 53   | 4       | 58 of 60    | 58 of 60   |
| 1,674 entries of a person       | 152                | 123  | 8       | 38 of 60    | 45 of 60   |

For the other places there was no answer. In the library of that person 15 of the sixty have nothing
that is it among five. A test keeps the first row.

## Instruments out of recordings

An instrument is played by notes, and a kit by the names of its drums, as those that ship
are. Three things make one: a call of `make_instrument`, names with notes in them, and the
file of a sampler. Its `params` in a piece are those of
[`zone-sampler`](./zone-sampler.md#parameters).

### Made with one call

`make_instrument` makes a kit, or an instrument with notes, out of recordings of the library,
whatever they are called and wherever they lie. They stay there. What is made is a file that
names each of them by its id. This is `kit.json`, with drums out of two folders:

<!-- example: examples/library/kit.json -->

```json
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

```sh
live-mix make-instrument kit.json
```

```text
"attic machine" is made: a kit of 6 drums out of 9 recordings, which stay where they are (attic machine@1, lib:hhlstqvdqnne).
- kick: "BD 04" (tune 2)
- snare: "SD 1" and "SD 2" in turn
- clap: "CP 1"
- closed hat: "CH 1", "CH 2" and "CH 3" in turn. It stops the open hat
- open hat: "OH 1"
- crash: "CY 1"
- weak: kick, clap, open hat and crash have one recording each, so every stroke of them is the same. A list of recordings is taken in turn.
- levels: Beside the kick, as loud as the ear has them: snare -3.5 dB, clap -5.3 dB, closed hat -14.9 dB, open hat -5.3 dB, crash 0.5 dB.
- note: The kick is heard as A1, 9 cents over it: "tune": 1.91 puts it there.
- to play it: a part with {"sound":"attic machine"}, and in a section {"steps":{"kick":"x... x...","snare":".... x..."}}
- its file: "/home/you/.live-mix/instruments/attic machine@1.sfz"
- a change to it: {"from":"attic machine","change":{"drums":{"snare":{"level":-2}}}}, which makes the snare 2 dB softer
```

| Input of `make_instrument` | What it is                                                                                                                                       |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| `name`                     | Needed for a new one: what a piece calls it by, 60 signs at most. The name of something that ships, or of a sound that was made here, is refused |
| `drums`                    | A kit: each drum with a recording, or with a list of them                                                                                        |
| `notes`                    | An instrument with notes: each key (`E2`, `F#3`, `Bb4`) with a recording or a list of them. Or a list of recordings alone, whose notes are heard |
| `of`                       | One recording in which somebody plays single notes, by its id or its name                                                                        |
| `stops`                    | Which drums of a kit end which: `{"ride": ["open hat"]}`. Left out, a closed hat and a pedal hat end the open one. `{}` is for none              |
| `loop`                     | `false` has no held note go round. Left out, what is bowed, blown or sung by its name does, and with `true` whatever was held as well            |
| `from`                     | One that was made like this, by its name, by that of a version (`attic machine@1`) or by its id. Alone, it is told of                            |
| `change`                   | What is to be different from the one in `from`: `drums`, `notes`, `stops` or `loop`, and in them only what changes                               |
| `check`                    | `true` tells what would come of it and keeps nothing. Beside `from` alone, what it names is checked anew by what the program knows today         |

One of `drums`, `notes`, `of` and `from` is needed, and only one. A recording stands there with
its id or its name, or with more that is said of it:

| Of a recording | What it is                                                                                                                                                   |
| -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `sound`        | Needed. Its id or its name                                                                                                                                   |
| `from`, `to`   | The part of it that is played, in seconds                                                                                                                    |
| `strength`     | The strokes that it is for, as a list of the softest and the hardest: `[90, 127]`. They go from 1 to 127                                                     |
| `tune`         | -24 to 24 half steps. `0.1` is 10 cents                                                                                                                      |
| `level`        | -48 to 24 dB, beside what it is put right by                                                                                                                 |
| `pan`          | -1 to 1, from left to right                                                                                                                                  |
| `loop`         | Of a note: `false` where it is to end with its recording, `true` where a place for it to go round in is looked for. It counts before the `loop` of the whole |

- **The names of drums** are those of [a pattern](./pieces.md#the-drums-of-a-kit), with all the
  other words for them. Any other name is a drum of its own, such as `door`, and a pattern has
  it by that. One that is a letter off a drum that is known is refused, with that drum. A word that
  stands for a drum in the names of files, such as `kik`, is taken, and a pattern writes that one.
  A key such as `C2` or `36` is no name of a drum.
- **Several recordings of one drum or key** are played in turn. Where some are 6 dB softer than
  others, or more, those are for softer strokes, in as many steps as lie so far apart. Fourteen
  recordings of one bass drum, two at each of seven strengths, came out in four steps. With
  `"strength": [1, 127]` on each they are played in turn all the same, and brought to one level.
- **A key** plays up to the middle between it and the next one, and the first and the last go an
  octave further.

What is put right is told. A note that is heard 1 to 60 cents off its key is tuned. Where other
strings, bars or tongues ring along with the one that was struck, it is tuned by its own line: that
one is there at once, and what rings along comes up after it. Where a recording leaves open which of
two lines is its note, the other recordings of the same key tell it. Notes are
brought to one loudness, or to a line that rises or falls by a quarter of a dB for each half step
at most, and none is turned up by more than 24 dB. The drums of a kit stay as loud beside each
other as they were recorded, and only what is played in turn is brought to one level. Silence
before a stroke is cut away. An end that still sounds is faded over 20 ms. Where the left and
the right side cancel each other, one of them is turned over.

Of a kit is told how loud each drum is beside the kick, and which note the kick is heard as. A
drum that another one ends is hardly ever heard whole. So it is told twice where that makes a
difference. With `"stops": {"closed hat": ["open hat", "crash"]}` the kit above has
`crash 0.5 dB (-1.5 dB where it is ended after 0.15 s)`.

What only another recording mends is told as `weak`: one recording for all the strokes of a
drum, a note that cannot be told, one that rings far shorter than those beside it, one that stops
dead, keys that lie more than nine half steps apart, and a recording that was turned up so far that
its noise comes up with it. Of keys that lie so far apart it says which notes are played five half
steps or more away from the nearest recording, and on which key one more recording helps the most. Of
keys out of one recording it says which ones another note still sounds in and how far under them, and
which ones slide into their note and from how many cents away.

Two keys beside each other can lean so differently to the sides that a tune jumps between them. Where
a quarter of the keys or more lean by 9 dB or more, and one of them lies beside a key that stands as
far from it, it is told which keys lean, to which side and by how much, with what puts all of it in
the middle: `{"device": "utility", "params": {"width": 0}}` among the `effects` of the part. A key
with several recordings leans by their mean. Where every key leans the same way by 9 dB or more, that
is told as well. A few of many keys lean as far in a good recording of a piano with two microphones,
since a room takes some tones away from one of them. Nothing is said of those, nor of a piano that
goes across the room from its lowest key to its highest, of a kit, of a recording with one channel or
of a key that was given a `pan`.

A piano, a guitar, a bell and whatever else is struck or plucked rings on from where its recording
was cut, if the name of the instrument says that it is one, or the names of its recordings do. Where
none of them does, it rings on only if it is 6 dB softer by then than at its loudest. If it is not, a
note that is held for longer ends there at once.

A finger that comes off a key or a string ends a note as well: it rang, and is 18 dB softer or more
within a quarter of a second. That is told with the change that mends it, such as
`{"E2":{"to":1.3}}`. The recording then ends right before that, and the note rings on from there.
Nothing is said of what is bowed or blown, which nobody can let ring on. Of one that was held for
less than 0.4 s nobody can tell how it would have gone on. Of 307 recordings of struck and plucked
notes, most of which had rung out, three were taken for notes that were let go.

#### Out of one recording

`of` finds the strokes in a recording in which somebody plays single notes. If you record one for
this, let each note ring out before the next. Of 25 takes that nobody had played for it 22 gave an
instrument, with 85 keys: 78 of them sound the note that they are named after, and 39 are also long
enough and have nothing else in them.

```sh
live-mix make-instrument name="evening piano" of="Evening take"
```

```text
"evening piano" is made: an instrument of 3 keys out of 6 strokes of one recording, "Evening take", which stays as it is (evening piano@1, lib:dfp5ycgx43ln).
- keys: C3 (soft and hard), Eb3 (soft and hard), F#3 (soft and hard). It is played from C2 to F#4
- put right: On C3, Eb3 and F#3 the softer recordings are for soft strokes and the harder ones for hard strokes, 10 dB apart as they were played. With "strength":[1,127] on each they are played in turn.
- to play it: a part with {"sound":"evening piano"}, and in a section {"notes":"C3:1 Eb3:1"}
- a note lasts as long as its recording: 2 s. One that stops while it sounds rings on from there
- from pp to ff: 10 dB by its recordings. A part plays it so with "range":10
…
```

It takes strokes that last 0.22 s or longer and have a note that can be told, up to four for each
key. One that is cut before it is 6 dB softer has to last 0.4 s.

- **Which ones.** What lies 15 dB or more under a stroke in its first half second is the room that
  it was played in, and such a stroke is as good as alone. Of those the longest are taken. One that
  slides into its note gives way to one that does not, and one with more of the room in it to one
  with less, as long as that lasts nearly as long. Where no stroke of a key is alone, the one with
  the least beside its note is taken, and no other.
- **Where it begins and ends.** A note that is plucked begins with its own pluck, also where a finger
  makes it sound up to 0.2 s before that. Where the same note is struck again it ends, and the next
  stroke begins. One that comes back more than 6 dB softer, or while the first is still as loud, can
  stay in it, and the answer does not tell you. Where each stroke of a key is struck again, as in a
  roll, the longest is taken as a whole, and the answer names the key.
- **When a key goes.** A key that was played is left to another one only where that serves it
  better: up to four half steps away where what rang before is no more than 8 dB under the note in
  each of its strokes, up to three where each of them slides into its note, and up to two where each
  of them is over at once. The other key has to be alone, to last nearly as long and to be no more
  than 10 dB softer. Else the key stays, and the answer names it with what is wrong with it.
- **A note that was stopped while it rang,** by a hand or by the next note, is played up to there,
  and rings on.
- **A note that a bow, a breath or a voice kept going** begins where its tones come up. Where it
  slides, it begins where it has come to its pitch, if that takes no longer than a tenth of a second.
  It goes round in its steady part. Where it does not, it is over where nothing but the room is left
  of it, or where it turns over into its octave. However deep its vibrato is, it is one stroke. Where
  a bow turns in it another one begins, and where it is struck again and again each of them is one.
  The longest are taken. Where some of a key go round, those that end are left out, and where some
  begin with their note, those that begin in the middle of it.

What it leaves out it tells, with the times and the reason. A note that was struck there more than
once, and that lies five half steps or more away from every key, is named: that one is missing. What
is as loud before the first note, as the rumble of a room is, is none. What lies far under all the
notes and is far softer, as a step or a hand after the last one is, is taken for a noise, and so is
what has next to nothing of a note in it. It is told with its second and with the call that takes it
in all the same. Where what lies so low has a note of its own and rings on, it is kept: a low string
that is played softly. Among notes that are held, one bare tone so far down is a noise however long
it is heard.

A recording that has several notes at once is refused, and told as that before anything else. So is
a drum loop, with the drums that are heard in it, with what the library has it for, and with the
call that makes a kit of those that are struck by themselves. Each stroke is asked by itself what it
is once it is cut out, whatever it is told as beside the others. A clap, a wood block or a hand drum
can have the figures of a snare by itself. So the snare of a loop has to be one of its loudest
strokes, and something that sounds like it has to come again half a bar further on, or a bar or
more. A loop whose snare is struck only once gives a kit with none. That is not asked where somebody
strikes the drums of a set one by one to have each by itself: each once, each a few times in a row,
or all of them and then all of them again in the same order. A drum that no stroke surely is by
itself is left out of the kit, as a tom always is, and the answer says which. A clap, a hand drum, a
tom or a stick on the rim that is as loud as the snare would be and comes again can still be taken
for one, and so can a low knock with a shaker or a tambourine on top of it. A soft hat that is
struck with the snare each time can be in it. So listen to a kit before you use it. Where none of
them is struck by itself, the answer says that no kit comes of it. What is called a bass or a guitar
is taken for one, though a thumb on its strings can be told as a kick. So is a bass that plays
alone, whatever it is called, where it has two notes or more and they begin on their pitch and stay
there. One whose notes last 0.2 s can still be taken for drums. Where no stroke is heard the sound
is even from its start to its end, or silent.

#### Notes that are held

What a bow, a breath or a voice kept going lasts for as long as a piece holds it. In each new
recording of such a note a stretch is looked for that it can go round in: after it has spoken and
before it is let go, 1 to 10 seconds long, out of its first 16 seconds. At both ends the note does
the same: as loud, with the same overtones, its pitch as high and on its way up or down alike. The
end runs over into what leads up to the start, for 0.06 to 2 seconds, and what comes of that is
held against what the note does by itself. Where each stretch would stand out the note ends with its
recording, and the answer says so:

```text
"old viola" is made: an instrument of 5 keys out of 5 recordings, which stay where they are (old viola@1, lib:23jq447o7v7y).
…
- C3, G3 and E5 go round in their recordings, so a note of them lasts for as long as it is held. A4 is over after 5.2 s and D4 after 6.6 s: a recording of each that is held more steadily can go round
```

How alike the two ends of a stretch are was measured in another way once they were found: for as long
as one runs over into the other, 1 is the same wave twice. These are instruments of four to seven
notes each, out of free recordings and out of ones that were computed:

| Kind of recording                          | Notes that go round | Alike, the middle one | The least |
| ------------------------------------------ | ------------------- | --------------------- | --------- |
| A flute, note by note                      | 5 of 5              | 0.97                  | 0.82      |
| A flute with a vibrato, in one take        | 6 of 6              | 0.91                  | 0.87      |
| A clarinet, note by note                   | 3 of 5              | 0.99                  | 0.97      |
| A trombone, note by note                   | 5 of 5              | 0.94                  | 0.80      |
| A bowed cello, note by note                | 6 of 6              | 0.88                  | 0.85      |
| A singer who slides, in one take           | 3 of 5              | 0.91                  | 0.87      |
| An organ, note by note                     | 4 of 4              | 0.74                  | 0.63      |
| Computed bows, breaths, a horn and a voice | 28 of 33            | 0.98                  | 0.91      |

The nine that do not go round were held for less than 4 seconds, or came nowhere back to what they
had been. The pipes of an organ sound a few cents apart from each other, so no two of its seconds are
the same wave.

- Whether a note was held is known by the name of the instrument or by those of its recordings and
  their folders. What is struck or plucked is not looked at. Where no name says it, the answer tells
  that `"loop": true` in a change looks at it all the same.
- `"loop": false` has none of the notes go round, or not the one of a key that has it. In a change
  `null` takes that back.
- An instrument that was made before notes went round stays as it is, until `"loop": true` in a
  change looks at it.
- A key that is let go goes on round while it fades, as any other does.
- A piece whose note is held for longer than its recording lasts is told so, with the note, its
  second and how much of it is missing.
- A long note of what is bowed, blown or sung grows to its middle and falls again by itself, whatever
  its recording does. A steady tone that was held for twelve seconds rose by 7 dB and fell by 9 at the
  usual [`shape`](./pieces.md#feel) of 0.5. With `"feel": {"shape": 0}` on its part it stayed level.

#### Versions

A change makes the next version, and nothing is written over:

```sh
live-mix make-instrument from="attic machine" change='{"drums":{"clap":{"level":3.3},"crash":null}}'
```

```text
"attic machine" is changed: a kit of 5 drums out of 8 recordings, which stay where they are (attic machine@2, lib:idn7bbbi6ytl). What was made with attic machine@1 plays that as before.
- changed: clap has {"level":3.3}, crash is taken away
…
```

- `null` takes away a drum, a key or something that was said of a recording. A `level` or a
  `tune` is what it is to be from then on, and no step from what it was: a clap that has 3.3 and
  is to be 2 dB softer gets 1.3.
- `null` for a `loop` has a place to go round in looked for again.
- The name means the newest version, and `attic machine@1` the first. A piece keeps the version
  that it was made with, and gets the newest by a change that names the instrument again.
- With another `name` beside `from`, it is a new instrument, and the old one stays.

#### What it refuses, and what it needs

- A loop, a recording with six strokes or more, and one that is longer than 20 s for a drum or
  60 s for a note are refused, with a stretch of it that would do. With `from` or `to` it is
  taken as it stands.
- 128 drums or keys are the most, with 32 recordings on each, and 512 in a list without keys.
- An instrument has none of its sound in it. Where a recording went away, a piece that plays the
  instrument is refused, with the name of that recording and where it lay. It plays again once
  that is back.

### Files that are named by note

Files in one folder whose names are the same but for the note, how loud it is and which
take it is:

```text
Upright C3 p.wav   Upright C3 f.wav   Upright G3 p.wav   Upright G3 f.wav   …
Glass bowl A4 v1 1.wav   Glass bowl A4 v1 2.wav   Glass bowl A4 v2 1.wav   …
```

- The note is a letter with its octave: `C3`, `F#3`, `Bb3`. The number of a key, such as
  48, is not read. Three different notes are needed at the least.
- How loud is `p`, `mf`, `f`, or `v1`, `v2`, `v3`. The layers share the velocities evenly.
- Takes of one note are played in turn.
- Each recording plays the keys up to the middle between its note and the next, and an
  octave past the last one.
- Programs count octaves in two ways. Which one a set uses is settled by the root notes in
  its files, or by what is heard in them, and it is said when it was not the usual one.
- A recording that is heard at another note than its name says is left out, and named.

### The file of a sampler

| File                           | What is taken from it                                                                               | More                                                                                                     |
| ------------------------------ | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `.sfz`                         | Regions with their keys, velocities, tuning, level, loops and takes, and the attack and the release | [SFZ](./instrument-formats.md#sfz)                                                                       |
| `.dspreset`                    | The same                                                                                            | [Decent Sampler](./instrument-formats.md#decent-sampler)                                                 |
| `.adg`, `.adv` of Live         | The recordings of its samplers and drum pads, their keys, layers, tuning and envelope               | [Racks and presets of Live](./instrument-formats.md#racks-and-presets-of-live)                           |
| `.exs` of Logic and GarageBand | Zones and groups with their keys, velocities, tuning and level                                      | [Instruments of the sampler](./instrument-formats.md#instruments-of-the-sampler-in-logic-and-garageband) |

An `.sfz`, an `.adg` and an `.exs` can say which of their drums end which, as a closed hat ends
the open one, and [a piece](./pieces.md#the-drums-of-a-kit) does as they say.

What such a file asks for beyond that is left out: filters, effects, what a wheel or a
pedal moves, and the devices that stand beside a sampler in a rack. `describe_sounds`
says what was left out.

An `.sfz` is a text file, which a person can write and other samplers open. This one,
`Upright.sfz`, lies in the folder `Dusty Room`:

```text
<control> default_path=Upright/
<global> ampeg_release=0.6

<group> hivel=79
<region> sample=Upright C3 p.wav pitch_keycenter=c3 lokey=c2 hikey=e3
<region> sample=Upright G3 p.wav pitch_keycenter=g3 lokey=f3 hikey=a3
<region> sample=Upright C4 p.wav pitch_keycenter=c4 lokey=a#3 hikey=c5

<group> lovel=80
<region> sample=Upright C3 f.wav pitch_keycenter=c3 lokey=c2 hikey=e3
<region> sample=Upright G3 f.wav pitch_keycenter=g3 lokey=f3 hikey=a3
<region> sample=Upright C4 f.wav pitch_keycenter=c4 lokey=a#3 hikey=c5
```

```sh
live-mix add-sounds folder=~/Music/Samples
live-mix describe-sounds sounds='["Upright"]'
```

```text
lib:tugonfso36zd "Upright", in the library:
- kind: perhaps bass or piano, by its name
- made of: 6 recordings from C3 to C4, put together by its .sfz file, 2 layers from soft to loud
- notes: C2 to C5
- a note lasts as long as its recording: 3.6 s. One that stops while it sounds rings on from there, where it is 6 dB softer by then
- from pp to ff: 28 dB by its recordings and its file. A part plays it so with "range":28
- dies away over 0.6 s once let go
- to play it: a part with {"sound":"lib:tugonfso36zd"}, and in a section notes: "C4:2". Its "params" are those of zone-sampler
…
```

- An `.sfz` and a `.dspreset` name their recordings from where they lie themselves, and
  only inside the folder that was added. A rack and an `.exs` have whole paths in them,
  which are followed where they lead into any folder that was added. Where nothing lies
  there, the recordings are looked for beside the file, in the pack that it names, and by
  their names ([in this order](./instrument-formats.md#where-its-sounds-are-looked-for)).
- An `.sfz` can have the id of a sound in place of a path, and that sound can lie in any
  folder ([how it is written](./instrument-formats.md#a-sound-by-its-id-and-files-that-are-made-here)).
- What is not found is said, and with a rack of Live also which pack to add:

  ```text
  12 of its 14 sounds were not found. They belong to the pack "Tin Roof", which is in none of the folders you named that are there now.
  ```

  The instrument has the two that are there. Where nothing is found there is no instrument.

- A file that plays every recording of a set that was put together by names takes the place
  of that set.
- When the file is changed so that something else plays, it is another instrument with
  another id, as after [another `note`](#putting-it-right), but there the id before leads to
  nothing.
- An instrument is moved to the notes that are heard where its file has it an octave off
  ([when, and when not](./instrument-formats.md#the-note-that-is-written-is-the-note-that-is-heard)).

### What is done to the recordings

An instrument is evened out as it is loaded, whether names or a file put it together. One
that was [made with one call](#made-with-one-call) has its levels, its tuning and the starts of
its recordings in its file, and these are taken as they stand. All else here goes for it as
well. The recordings on the disk stay as they are:

- The notes are brought to one loudness. None is turned up by more than 24 dB. Where they
  become louder or softer from low to high they stay so, up to 0.25 dB a semitone. One that
  is struck twice as hard is 9 dB louder.
- What is heard 4 to 60 cents off its note is tuned.
- Silence before a note is cut away. One that takes a while to speak is begun earlier, so
  that it speaks on its beat.
- Where notes are short and have fewer than four takes, those of their neighbours within five
  semitones are played in turn with their own. In one that was made with one call, a key does so
  that has a single recording and no `level` and no `tune` of its own.
- What is struck or plucked rings on where its recording stops while it still sounds, and a
  short hole in a recording is closed
  ([how](./instrument-formats.md#recordings-that-stop-while-they-sound)). What is bowed, blown
  or sung ends with its recording, unless its file has it go round, as `make_instrument` writes it.
- What is bowed, blown or sung swells as the piece asks it to, and its notes can be slurred.
- A note dies away over 0.12 s for an organ, 0.35 s for a piano, 0.7 s for strings, 3 s for
  a mallet and 8 s for a bell, and over half a second where its family was only guessed at.
  Short notes ring out, for 4 s. What the file of a sampler says of that counts before it, and
  `"params": {"release": 2}` on the part before both.

Drums, and whatever does not follow the keys, are played as they were recorded. So are the
levels and the tuning of an instrument that plays several recordings for one note, or whose
notes are parts of one recording.

### One sound by its notes

Any single sound with a pitch is played by notes too: `"glass": "A4:1 C5:1 E5:2"`. It runs
faster for a higher note and slower for a lower one, so an octave up it lasts half as long
([how far it goes, and what steps do](./pieces.md#what-a-part-can-play)).

## A loop in a piece

A loop is held (`{"hold": true}`) or cut up (`{"cut": "0-4 4-6 0-2"}`), and comes to the
tempo of the piece either way:

- **Its tempo** may come to between 80 and 133 percent of its own, so one of 92 beats a
  minute goes from 74 to 122. Its length is then 1.25 to 0.75 of what it was. Half and
  double count as the same tempo where that is nearer. Within half a percent it is played
  as it is.
- **How**: what is struck is cut at its hits. They are moved, and each goes on from there as it did,
  frame for frame, so a drum falls and a string dies away as before. Made shorter it breaks off
  right before the next hit. Made longer it goes back once, by as much as is missing, so that its
  last 60 ms lead up to the next hit as they did in the loop. Where hits are less than 240 ms apart
  that is the last quarter. What dies away was louder there, so it is laid as loud as what it
  follows and comes back to its own level on the way to the next hit. Where it is softer there it is
  brought up by 6 dB at most. The one joint takes 12 ms, or one and a half waves of a low tone, up
  to 30 ms, and has no hole where a tone stands against itself. A held note that is let go before
  the next hit is let go at its place in the beat, and a short one stays as long as it was. What
  swells or slides all the way to the next hit is made longer or shorter evenly. A soft hit that was
  not heard as one is moved as well where it stands out, and so is a note that begins and gets no
  louder, as a bound note or an inner voice does, where its tone is new. If it leads up to the next
  hit, as a grace note does, it stays as long before that as it was. What is bowed, blown, sung or
  held is stretched whole.
- **Its key** is brought to that of the piece the shortest way, by six semitones at most.
  A minor and C major have the same notes and count as one. Drums stay as they are. Where
  the key of a loop is not known, or was only heard and is told with `perhaps`, its pitch is
  left, and that is said. Where its root is known, and not whether it is major or minor, it is
  taken in the mode of the piece and goes from root to root. The answer says that too, and
  `label_sound` with its key settles it. A piece in D dorian counts as one in C major, which has
  the same notes, for a loop whose key is known. One of which only the root is known goes to D in
  it.
- **Without a tempo** it is taken to hold as many beats as fit the piece best, and that is
  said.

Hits land within 0.02 ms of where they belong between 0.8 and 1.25 of a loop's own tempo,
measured on 60 made loops, 20 of them drums, percussion and noise and 40 of notes and chords.
They are made by formula or put together out of single recordings.

What follows a hit was held against the loop on the same 60, each moved in three or four ways. After
half of the hits it is the loop, frame for frame, for 76 percent of the way to the next one or more,
and after nine in ten for 63 percent or more. From 60 ms after a hit to 60 ms before the next one
its level was measured below 120 Hz, from there to 400 Hz and above that, wherever it is less than
30 dB under its loudest. All three stay within 3 dB of the loop at the same time after the hit in 94
cases of 100 where nothing swells or is let go before the next hit: 92 of 100 with drums, percussion
and noise, and 96 with notes and chords. Of all that are further off two in five are of one drum
set. A loop that is moved up is played faster for it, so what follows a hit falls faster too: in
three quarters of the time at five semitones up.

Between two hits nine notes in ten lie within 4.3 cents of the same notes played in the new key,
measured on 25 made loops of plucked strings, keys, guitar, bass and mallets whose hits were told,
and 12 in 100 are more than 3 cents off. It is the joint that puts them off: in the last of three
stretches between two hits, where it lies, nine in ten are within 20 cents, and in the two before it
within 1.6. With their hits as they are heard 12 of the 25 are cut, and nine notes in ten of those
lie within 7.4 cents. The other 13 are stretched whole, and theirs lie within 4. Of 13 chords with
19 to 31 Hz from note to note, each moved in four ways, 27 of the 52 stayed within 22 cents all the
way. The others were further off for the moment of the joint, 13 of them by more than 100 cents and
3 by more than 200.

Recorded loops are harder, since in them something nearly always rings on over the next hit. 142 of
them, out of one person's own library, were each moved in up to ten ways. From a hit to 60 ms before
the next one half of the strokes lie within 1.8 cents of the loop and nine in ten within 33, and in
the last 60 ms within 1 and within 25. What rings on falls as it did in the loop, within 2.9 dB
after nine in ten. Of 65 kicks, each moved to nine tenths and to eleven tenths of its tempo and up
by three semitones, 11 to 16 had more than 3 dB more or less body than in the loop.

Some things are not held:

- Where a loop goes back its waves do not go on as they were. A tone turns round in its wave there,
  and is off its pitch for as long as the joint takes. The notes of a chord do so each by another
  part of a wave, so one of them may be softer for that moment. So may a low tone that sounds under
  soft noise. A plucked bass of 41 to 62 Hz with a hit every 125 ms, made a quarter longer, was 200
  cents or more off for a moment there after 12 of its 16 hits.
- What is softer for a moment just where a loop goes back, and soon after as loud as before, is up to
  4 dB louder there than in the loop for some 30 ms, measured on two tones made by formula.
- In a recorded loop the joint can leave a short hole or a bump right before the next hit. In the 142
  loops above there were 3,661 holes of more than 6 dB and bumps of more than 4 dB in the six ways in
  which a loop is made longer, and 1,275 in the four in which it is made shorter. Two in three of
  them are in loops of notes.
- A note that trembles or glides is at another place in that where it goes back.
- Under a swell that goes up to the next hit everything is made longer or shorter evenly, so a
  drum that sounds with it falls more slowly or faster than it did.
- A soft hit that does not stand out, such as an open hat in the tail of another, is not moved
  as one. Of 120 soft hats between the hits of five drum sets, each moved to two other tempos,
  one in ten came 25 ms or more off its place, and none more than 50.
- A note that begins and gets no louder is not always heard. Of 155 soft notes that were not heard
  as hits, in 19 phrases made by formula or put together out of single recordings, 115 were found,
  but of the inner voices of a piano 12 of 36. Each was moved in four ways. Of those 620 notes 590
  were there once and 30 were missing, half of them within 1 ms of their place in the beat and nine
  in ten within 39 ms.
- One that is not heard comes too early or too late, by more the longer it is to the next hit. Of
  twelve soft notes over chords a second apart, put together out of single recordings of keys, none
  was heard. Each was moved in five ways. Half of them came 45 ms or more beside their place and
  one in ten 118 ms or more.
- A filter that whistles makes one overtone after another louder, and some of them are taken for
  notes, so the loop has a joint there that it does not need. In six minutes of basses made by
  formula, with 180 settings of such a filter, that was so 64 times.
- A soft note right before a hit may be cut off where the loop is made shorter, and be there twice
  where it is made longer. Of 100 such notes, 10 dB softer than the note that rings under them and
  25 to 90 ms before a hit, each moved in four ways, 235 of the 400 were there as often as in the
  loop, 120 more often and 45 less often.

What cannot go round is refused with the tempos that would fit, and with a way to play it
all the same. No other loop is named: `find_sounds` with the `tempo` of the piece has
those that fit before the others. This is the loop of 92 beats a minute in a piece at 140:

```text
- sections.A.play.break: "Dusty break 92 bpm" does not fit: read as 8 beats at 92 BPM; even as 16 beats it is at 184 BPM and would have to slow by 24 percent for 140; one from 105 to 175 BPM would fit. {"cut": "0-16", "speed": 0.76} plays it
```

## From a link

`fetch_sounds` gets one sound, or an archive with a whole library in it, and adds it:

| Input of `fetch_sounds` | What it is                                                                                                 |
| ----------------------- | ---------------------------------------------------------------------------------------------------------- |
| `link`                  | Needed. It begins with `https://`. It is kept and told nowhere, since such a link can be a key to the file |
| `name`                  | Needed. What it is called from then on. A tempo and a key in it are read: `Felt chords 84bpm Dm`           |
| `library`               | `true` for an archive: `.zip`, `.7z`, `.tar`, `.tar.gz` or `.tar.xz`                                       |
| `page`                  | The page where its makers publish it                                                                       |
| `credit`                | What they ask to be said, 500 letters at most. Every report of something that is made with it repeats that |
| `stop`                  | `true` ends the download that is going on under this `name`. The rest is sent as it was                    |

- **Where it goes**: into `Fetched sounds` or `Fetched libraries/<name>` in the output
  folder ([what is kept, and where](./headless.md#what-is-kept-and-where)). Those are folders
  of the library like any other. Nothing there is written over.
- **How much**: 100 MB and ten minutes for a sound, or
  [less where it has many channels or a high rate](#what-is-read). 4 GB for an archive, with
  100,000 files at most. Unpacked it can be ten times as large as it is, and 1 GB in any case.
  A server that sends less than 60,000 bytes in a minute is not waited for.
- **Only the public internet.** A link that leads to this computer or its network is
  refused. It may be sent on five times. No proxy is used, so behind one it reaches nothing.
- **A page that needs a sign-in** is no such link. Save the file with a browser, and add the
  folder that it is in.
- **`credit.txt`** beside the files has the page and the words. One that is written by hand
  counts as well, for all that lies in its folder and under it:

  ```text
  Kettle Choir is from https://example.org/kettle-choir
  Wherever it is heard, say: Kettle Choir by its makers, CC BY 4.0
  ```

  What is to be said stands on one line that begins with `Wherever it is heard, say: `, word
  for word. A file without such a line asks for nothing, and no answer tells of that.

Through the server it goes on after 40 seconds, as reading a folder does. The same call with
`"stop": true` ends it.

## Sounds from Splice

Splice has a server of its own for agents, `https://mcp.splice.com/mcp`. Each person adds
it to their client and signs in there with their own account. Live Mix has no part in
that: it never asks for a password and has none of the credits.

1. **What a person has already** lies in `~/Splice` on a Mac and in `Documents\Splice` on
   Windows, and is paid for. Add that folder first.
2. **To search costs nothing**: `describe_a_sound` takes plain words, `find_similar_sounds`
   and `find_compatible_sounds` go on from one that was found.
3. **To download costs one credit** the first time and nothing after that, and needs a paid
   membership. `download_asset` gives a link that works for a short time.
4. **`fetch_sounds`** takes that link at once. Keep the tempo and the key in the `name`.

By its terms, sounds may be used in music, films and games, also after the membership has
ended. They may not be handed on alone, and no model may be trained on them. The terms are
Splice's, and can change. So can its server, which is new and which Splice calls a trial.

## Where it is kept, and how to throw it away

In `~/.live-mix/library`, or in `library` under what `LIVE_MIX_HOME` names:

| File               | What is in it                                                                 | Without it                                  |
| ------------------ | ----------------------------------------------------------------------------- | ------------------------------------------- |
| `index.json`       | Every sound with its place and what was heard in it. No sound                 | Name the folders again, and it is made anew |
| `folders.json`     | The folders that were named, with what the `credit.txt` files in them ask for | Name the folders again                      |
| `corrections.json` | What people and models said                                                   | It is gone. Nothing can make it again       |

To throw it all away, delete the folder `library`. No sound is in it, and none is touched.

Beside it is the folder `instruments`, with one file for each version of an instrument that was
[made with one call](#made-with-one-call): `attic machine@1.sfz`. There is no sound in these
either, and nothing can make them again. They stay when `library` is deleted, and are played
again once the folders of their recordings are added again. A person can open one and change
it: a copy with the next number in its name is the next version.

What cannot be read of a damaged file in it counts as not there, and no answer says so.
Before a new file is written in its place the old one is set aside, as
`index.unread-1.json` for the first. So where corrections seem to be gone, look for
`corrections.unread-1.json`. A file that a newer version wrote is refused with a sentence,
and left as it is.

Several programs can have one library open. One of them reads folders at a time, and the
others are told so.

## From code

Save this as `own-sounds.ts` in the folder [the package is installed in](./headless.md#install-it),
and run it there with `node own-sounds.ts ~/Music/Samples`, which takes Node 22.18 or later:

<!-- example: examples/headless/own-sounds.ts -->

```ts
// A person's own sounds from a program: a folder is read, searched for a loop,
// and the loop opened as samples.
//
//   node own-sounds.ts ~/Music/Samples

import { DiskLibrary } from '@kieranklaassen/live-mix/node'

const [, , folder = '~/Music/Samples'] = process.argv

const library = await DiskLibrary.open()
try {
  // Files that have not changed since the last time are not opened again.
  const { sounds, instruments, read, passed } = await library.add(folder)
  console.log(`${sounds} sounds and ${instruments} instruments, ${read} files read`)
  for (const { count, said } of passed) console.log(`${count} passed over: ${said}`)

  // The best first. `meets` says how well one is what was asked for: under 0.5 it hardly is.
  const { hits } = await library.search({ text: 'dusty break', piece: { bpm: 88 }, limit: 5 })
  const [best] = hits.filter(({ meets }) => meets >= 0.5)
  if (best?.entry.type === 'sound') {
    const { id, name, tempo, beats } = best.entry
    console.log(id, name, best.why.join(', '))
    // What is known says where it is from, and how sure it is from 0 to 1.
    if (tempo) console.log(`${tempo.value} BPM, from the ${tempo.from}, sure to ${tempo.sure}`)
    if (beats) console.log(`${beats.value} beats`)
    const { channels, sampleRate } = await library.audio(id)
    console.log(`${channels.length} channels of ${channels[0].length} samples at ${sampleRate} Hz`)
  }
} finally {
  await library.close()
}
```

### In Node

`DiskLibrary` of `@kieranklaassen/live-mix/node` is what the tools stand on:

| Method                                 | What it takes and gives                                                                                                                                                                                                                                                       |
| -------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DiskLibrary.open(options?)`           | Opens the library of this computer, or begins it. `home` is where it is kept, `workers` who reads the files, `ffmpeg` its whole path, or `null` to start no other program                                                                                                     |
| `add(folder, { onProgress, signal }?)` | Reads a folder. Gives a `ScanReport`: `folder`, `sounds`, `loops`, `families`, `instruments`, `away`, `known`, `read`, `again`, `changed`, `anew`, `passed`, `seconds`                                                                                                        |
| `folders()`                            | Each folder with how much is in it, whether it is `there`, and how many files are `waiting` to be read                                                                                                                                                                        |
| `roots()`                              | The same folders by where they are and how far they were read: `id`, `path`, `name`, `lookedMs`, `scanning`, `waiting`, and `there` as it was at the last look. It looks at nothing on the disk, and counts nothing                                                           |
| `forget(folder)`                       | Takes one out                                                                                                                                                                                                                                                                 |
| `refresh()`                            | Takes in what another program wrote meanwhile                                                                                                                                                                                                                                 |
| `search(query)`                        | `{ hits, unused, asked, lacks, scan }`. `scan` is there while something is still to be read                                                                                                                                                                                   |
| `get(id)`                              | A sound or an instrument, or `undefined`                                                                                                                                                                                                                                      |
| `rejected()`                           | What is not to be used again, as somebody said. A search has it too                                                                                                                                                                                                           |
| `allowed()`                            | What a person said can be used, mostly of something that had been turned down                                                                                                                                                                                                 |
| `known(place)`                         | The id of the sound at one of an entry's `places`, as long as the file there is the one that was read                                                                                                                                                                         |
| `missing(id)`                          | Why it cannot be played now, in a sentence, with others like it. `null` when it can                                                                                                                                                                                           |
| `audio(id)`                            | The samples of a sound, as they were recorded                                                                                                                                                                                                                                 |
| `credit(id)`                           | What its makers ask to be said                                                                                                                                                                                                                                                |
| `correct(id, correction)`              | Says what it is: `by`, which is `'person'` or `'model'`, and any of `name`, `family`, `loop`, `note` (a MIDI note), `key` (`{ root, mode }`), `tempo`, `beats`, `tag` and `untag` (two lists) and `rejected`. `null` says that there is none                                  |
| `instruments`                          | The instruments that were made here: `folder` is where their files are, `named(name)` is the newest version of a name or the one that it ends with, `byId(id)` the one that an entry is. `text(version)` gives the text of a file, and `keep(name, text)` writes the next one |
| `close()`                              | Ends what goes on and lets go of the files                                                                                                                                                                                                                                    |

What is known of an entry stands in it with its source, as `{ value, from, sure }`: its
`family`, `loop`, `note`, `key`, `tempo`, `beats` and, for one that was turned down,
`rejected`, which has the reason in `value`. `also` beside them is what another source said
and was not believed. A `tempo` can stand on a sound whose `loop` is `false`, so ask for both
where you want a loop. Where the root of a key is known and its mode is not, `key` is `null` and
`keyRoot` has the root, 0 for C.

A `query` has any of these. The first two are wished for, the last three say how to look, and all the
others have to hold:

| Field                    | What it is                                                                                                                                                     |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `text`                   | Plain words                                                                                                                                                    |
| `piece`                  | `{ bpm, key }` of the piece it is for. A key is `{ root, mode }`: 9 and `'minor'` for A minor                                                                  |
| `named`                  | What it is called, however that is written: `dusty-kick-01` is "Dusty Kick 01"                                                                                 |
| `type`, `family`, `loop` | `'sound'` or `'instrument'`, a family, `true` or `false`                                                                                                       |
| `key`                    | A key. Its relative, the keys next to it and what has its root and no mode that is known come after it                                                         |
| `tempo`                  | A tempo, also at half or double, or a list of the least and the most, where half and double count for drums alone                                              |
| `seconds`, `brightness`  | A list of the least and the most, in seconds and in Hz                                                                                                         |
| `like`                   | The id of an entry                                                                                                                                             |
| `within`                 | `{ folder, path, whole }`: a folder that was added, by its id, and words in the path. With `whole: true` they are whole names of folders, and not parts of one |
| `anyNote`                | `true` where it is played at any note, as in a part of a piece. A key or a note in the words then only says which of two that are alike comes first            |
| `limit`                  | 10 unless given                                                                                                                                                |
| `least`                  | How much a hit has to be the thing, as `meets` below has it. Where none is, all that has to do with it are hits, and where none has, the few that come first   |

Since the words are only wished for, a hit can have little to do with them. Its `meets`
says how much, from 0 to 1, and from 0.5 on the tools say that it is what was asked for.
`told` is the same by what is said of it, and less where it only does not say that it is another, as
a voice of which nobody says that it is spoken. `score` is the share of all that was wished for, and
`why` says what of it was met. `isNamed` is `true` where the words are its whole name.

What a sound is called is told apart from what was measured of it. `asked` in the result has
the words of the request that a sound can be called by: `thing` for what is asked for, and
`words` for what is said of that. `called` of a hit has those of them that it is called by, or
by others like them, and `says` those that it is called by, or by others that say the same.
`isOfFamily` is `true` where it is of the family that was asked for. `met` has one bit for each
thing that was wished for and that it meets, and `goes` those of them that no word names: its tempo,
its key, and that it is a loop or is struck once. Two hits can be held against each other by them.

`lacks` has what nothing in the library is or is called, whatever a field leaves out: `thing` where
there is none at all, `which` in its place where something is called by the last word of its name
alone, as a horn is for a french horn, `words` with `of`, which is what they are said of, and
`going`, which is `'loop'` or `'one-shot'` where none of them is that. `unused` has the words that
nothing meets, by a name or by a measure.

From code a person's sounds reach a piece through the tool `make_music`
([the tools as functions](./headless.md#the-tools-as-functions)). `checkPiece` alone knows
only what ships, unless it is handed a `finder`.

### In a page

`@kieranklaassen/live-mix/library` works on bytes, with no disk. Of Safari it needs 16.4 or later.
A page hands in the files that somebody dropped on it:

| Function                                                   | What it does                                                                                                                                    |
| ---------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `decodeSound(bytes, { maxSeconds }?)`                      | Reads a WAV, AIFF, FLAC or open CAF file: its samples and what it says of itself. Throws a `SoundFileError` with a sentence                     |
| `readSoundHeader(bytes, fileSize?)`                        | The same without the samples, from the start of a file                                                                                          |
| `sniffSound(bytes)`                                        | Which of these formats it is, by its first bytes                                                                                                |
| `hearSound(audio, sampleRate)`                             | What is heard in it: level, spectrum, hits, pitch, key, tempo, loop and family, the last five with how sure, and the shares of the twelve notes |
| `soundId(audio, sampleRate)`                               | Its id                                                                                                                                          |
| `planFit(loop, { bpm, key })`                              | What has to be done to a loop for a piece: `{ beats, ratio, semitones, how, said }`, or `{ refused }` with the reason                           |
| `fitLoop(audio, sampleRate, plan, { seconds }, onsetsSec)` | Does it, for the length that those beats take in the piece                                                                                      |
| `readInstrumentFile(…)`                                    | [An instrument out of a file](./instrument-formats.md#in-the-sound-library)                                                                     |
| `new SoundLibrary()`                                       | The library itself, in memory: `put`, `search`, `correct`, and `index()` and `corrections()` to keep it as JSON                                 |

## What was checked, and what was not tried

- **This page.** Every command on it ran on Linux with Node 22 in an empty folder, with an
  empty library, and printed what is shown. The same folder was then taken away, moved,
  forgotten and added again, and files of the library were damaged, with what is told above.
  Not run: `fetch_sounds` with a link that works, and anything of Splice.
- **Instruments made with one call.** These commands ran in the same way over a folder of nine
  drums and one take, which were computed for this page. Beside that the tool was tried on free
  recordings, which are not in the repository.

  In tune: 3,505 single notes out of 75 folders were read, and measured once more in another way.
  They are bowed, plucked and blown notes, voices, pianos, an organ, harps, bars, bells, kettledrums
  and tongues on a box. For 3,244 of them there is a note in both. Half of these lie within 2.2 cents
  of their first partial. 419 lie more than 5 cents off both that and the partials over it, and 101
  more than 10. Of the 419, 380 are plucked, short or shaken notes, or those of a whole section,
  whose pitch is another one at each moment.

  Takes: 60 were put together out of such notes, six in each, with a step, a chair, a breath, wind or
  the hum of a room between them, and with one note in six played far softer. Of the 360 notes 278
  got their key, 67 were left out and told with the reason, 14 were not found and one came to another
  key. 25 keys came that nobody played: 12 out of a hum that swelled between two notes, 6 out of a
  step, and 7 beside a note. In 27 instruments out of other recordings, 13 of them free and
  14 computed, 147 of 149 keys were there and none was too many. One was missing that was slid on to
  from another, and one of an organ, of which no note was sure.

  These counts are of an earlier state of what reads a take. The state that is here was measured on
  74 other takes with 841 different notes in them. They were put together out of single notes of
  free recordings and of computed strings: pianos, guitars, a harp, basses, flutes, reeds, bows and
  voices. 24 of them lie in a room that leaves what was before about 8 to 20 dB under the next note.
  Of the 652 keys that came 494 have nothing wrong with them: they are in tune within 15 cents,
  nothing else is within 15 dB of the note in its first half second, and they are whole and long
  enough. Of the other 158 the answer names all but 48 with what is wrong. With the version before
  this one it was 423 of 665, and 138 were not named. In one take there is one key fewer with
  nothing wrong than there was before.

  Counted with the version before, and not again: all 838 recordings with a note in their name, out
  of 18 folders, came to that key, in 15 of them to the one an octave over the name, for the names
  there count octaves another way. Of 69 notes of a piano whose names did not say it, 52 were placed,
  all of them right. An octave struck at once was kept as one note in 44 of 96 tries.

  A take of ten minutes took 55 s of processor time on a Linux container that had much else to do, and
  1.2 GB of memory. The version before took 47 s for the same one. It was not tried on a Mac.

- **Kits out of drum loops.** 44 loops of one person's library were given to `make_instrument` on an
  Apple M4. For 24 of them the single parts are there as well, so it is known what is struck where. In
  the other 20 each stroke was judged by how loud it is in each band. The kick was right in 22 kits,
  wrong in 6, and in 2 it had something else in it. The snare was right in 12 and wrong in none. The
  hat was right in 18, wrong in 6, and in 9 it had something else in it. In the rest the drum is left
  out and the answer says so. That is most often the snare: 32 of the 44 loops give none. In 336
  beats that were played by the kits of this package 166 snares were found, and one drum that is no
  snare was taken for one.
- **A real library.** 20,863 sounds were read on an Apple M4 with 32 GB, in about five minutes
  with three threads at low priority and 2,685 MB of memory at most. 129 instruments were made
  of them: 63 from `.exs`, 8 from `.adg`, 8 from `.adv` and 50 from names of notes. What was
  wrong in some was mended since, and
  [the mended readers have not run over them again](./instrument-formats.md#where-this-was-learned-and-what-has-not-been-tried).
- **The labels.** All of that library, 20,868 sounds by then, was labelled again before the rules were
  mended for the last time, and this version has not run over it. It has judged the 434 sounds above.
  Both went by what had been kept of each sound: its path, its length, what its file says and what was
  heard in it. The files have not been read again since, and this version hears keys, notes and hits in
  another way. Judging 20,000 sounds took 1.3 s of processor time on a Linux container, once for each
  time that a folder is read.
- **A library of the version before.** That version had read 43 files that were made for this, and kept
  two instruments that were made with one call and what was said of seven entries. This one read all 43
  files once more and none of them after that, and all that had been said still held.
- **Unpacking.** ffmpeg 8.1 and `afconvert` were held to each other on a Mac over ten real
  files: three `.mp3`, one `.m4a` and six `.caf`. They gave the same number of frames. The `.m4a`
  was the same in both, eight lay 62 to 137 dB apart, and one `.caf` came out a frame later and
  34 dB apart. No `.aac` file was tried.
- **Not tried**: Windows, disks in FAT or exFAT, network drives, a real folder in a cloud, and
  libraries much larger than that one.
- **Nobody has listened** to what comes out of an instrument beside the program that made its
  file, nor to one that was made with one call.
