# By ear

How the person judges what you cannot hear: music that they like, sounds side by side, and the seconds in doubt.

The report measures, and a person hears. Where the two do not agree, the person is right. So ask for little at a time, and send what they say to `keep_verdict` at once, word for word. It is kept beside what the report said of that very version, so that it comes out how often the report was right.

## Music that they like

What they gave for an earlier piece is kept, and `make_profile` with `{}` lists it by name. If one is of the kind of music that they want, send that name as `profile`, as below, and ask for nothing. Otherwise ask for three to ten recordings of that kind. `make_profile` keeps twelve numbers of each, and nothing of its sound:

```json make_profile
{
  "name": "quiet records",
  "of": [
    "~/Sounds/Quiet records/One.wav",
    "~/Sounds/Quiet records/Two.wav",
    "~/Sounds/Quiet records/Three.wav"
  ]
}
```

- Send `"profile": "quiet records"` with a piece once. It and every version of it are then read beside those recordings, and no longer beside an even mix.
- The line that begins with "beside" tells how far the piece lies from the nearest of them, in what, and what brings it nearer. What it neither names nor counts needs nothing.
- It knows nothing of whether a piece is good. What the person likes stays, also where it lies outside.

## Which sound it is to be

Do not describe sounds to them, let them hear them. Take two to six that would do. An instrument and a single sound play one and the same passage, as a hand plays it and from soft to full. A loop plays itself, fitted to `tempo` and `key`. They come one after another in one file, all equally loud, each after as many ticks as its number:

```json try_sounds
{
  "sounds": ["Felt chords 84bpm Dm", "felt-piano", "tine-piano: Soft suitcase"],
  "as": "chords",
  "tempo": 84,
  "key": "D minor"
}
```

Give them the file and the names by number. Ask which they like, and which they never want to hear again:

```json keep_verdict
{
  "of": "trial-of-chords@1",
  "said": "the first one is alive, the last one is a toy",
  "liked": ["1"],
  "reject": ["3"]
}
```

- `as` says what they are heard as. Without it that is what the first one is.
- What is rejected is offered by no search again. A piece that names it still plays it, and its answer says so.
- "Okay, but too bright" goes to `liked`, as `"2: but too bright"`.
- "Not this one" rejects nothing: it goes to `wrong`, as `"2: a funeral"`, and a piece that plays it as the same is told so. Only "never again" rejects, and `whole` only where they said it of the whole folder, series or instrument. `allow` takes it back.

## The seconds in doubt

Two notes that rub are a problem: you mend them, and ask nobody ([checking](checking.md)). This tune has an F# over D minor that rubs with nothing. No number knows whether that is a mistake or the best note of all:

```json make_music
{
  "profile": "quiet records",
  "piece": {
    "title": "Back porch",
    "tempo": 84,
    "key": "D minor",
    "parts": {
      "keys": { "sound": "Felt chords 84bpm Dm", "pan": -0.4, "send": "room" },
      "tune": { "sound": "felt-piano", "role": "lead", "pan": 0.3, "send": "room" },
      "bow": { "sound": "Porch cello 84bpm Dm", "send": "room" }
    },
    "spaces": {
      "room": { "device": "expanse", "params": { "size": 0.15, "decay": 0.8, "lowCut": 280 } }
    },
    "sections": {
      "A": {
        "bars": 4,
        "chords": "Dm7 | Bbmaj7 | F6 | C",
        "play": {
          "keys": { "hold": true },
          "tune": "A4:1 D4:1 F#4:.5 D4:1.5 | F4:1 E4:1 D4:2 | C5:2 A4:2 | G4:4"
        }
      },
      "B": { "like": "A", "play": { "bow": { "hold": true } } }
    },
    "form": "A B",
    "mix": { "preset": "Quiet acoustic" }
  }
}
```

Before you mend what may be meant, have those seconds cut out:

```json make_reel
{ "of": "back-porch@1" }
```

It has a question for each place. Give the person the file with the questions, and ask for yes, no or cannot tell by number:

```json keep_verdict
{ "of": "reel-of-back-porch@1", "yes": [2], "no": [1], "unsure": [3] }
```

- Mend what they hear. No reel asks about that again until it is better by over 3 dB. What they do not hear stays as it is, also where the report goes on naming it. It then says behind it that this is fine by them, or at which of its times, or in which band, and no reel asks about that, unless it got worse by as much. An answer is on what the question named and on nothing else: the same thing in another section is asked about in its turn.
- `only` asks about one thing: `"only": ["hidden_part"]`. With a section it asks in there alone, also where they have answered it: `"only": ["low_thirds A"]`. Use that once you changed what has no figure in dB, such as `low_thirds` or `one_bar`.
- Every fourth reel is a blind one: one place in it was spoilt on purpose, and in one nothing was found. Tell them so, and not which place you think it is. It stays closed until every place has an answer, and then `keep_verdict` says which it was. A no at a place that the report speaks of counts only where they heard the spoilt one. Where they did not, or can have meant something else there, the report goes on asking for a change, and the next reel asks about it by its name.

## What they say of a piece

All that they say of it goes there too. `wrong` takes a code of the report or a few words:

```json keep_verdict
{
  "of": "back-porch@1",
  "said": "lovely, but the end comes out of nowhere",
  "liked": ["the cello"],
  "wrong": ["sudden_end"]
}
```

Before the next piece, `keep_verdict` with `{}` tells what came of all they said: how often each code was right, what they heard that no report said, what they liked, and what they never want to hear again. A code that was wrong more often than right is no reason to change anything. It also says how what they said stands as lessons, which the next piece is held to: [learned](learned.md).
