---
'@kieranklaassen/live-mix': minor
---

Sounds that are made from a recipe hold their note, and come nearer to what their words say. Every handle takes what it took, but many sounds come out otherwise, so a piece or a game that is rendered again can sound otherwise too. **Breaking:** a layer of the kind `recorded` that names what is not there, such as `lab-hooves`, is refused, where the nearest to the words in that name was played. Write the name of a sound that is there, or plain words such as `hooves on gravel`.

- `rubbed`: metal, glass and ceramic squeal. With a `stick` of 0.85 or more and a `roughness` of 0.15 or less they hold one of their own tones, which more `speed` pulls up a little until it leaps to the next. Before, every speed gave a row of pulses over one tone that stood still. Slowly moved they creak. Wood from a `size` of 0.5 on creaks as slowly, and with tones as close, as the floor, the chair or the door that it is a part of: at a middling `speed` a board of 0.5 that sticks lets go some 80 times a second, where it did so some 170 times.
- `walking`: each step has a thump of its own, in pitch, length and weight, and lands on another place of the ground. Heel and sole each land in five touches over some 8 ms, and no longer in one needle: the peak of a hard shoe on stone stood 19 dB over its loudest 50 ms, and stands 15 dB over it now. A `wet` ground is a duller step and the water after it, where it cracked. From 180 steps a minute on the foot comes down flatter the faster it goes, so that a run is less of a gallop.
- `blown`: `pitch` is what it whistles on in the wind that is asked for, whatever its `speed`. Before, a `pitch` of 1000 Hz whistled at 571 to 2155 Hz, by its speed.
- `tone`: a few `voices`, up to about 0.45, are one tone that wavers slowly, and from about 800 Hz on by 5 dB at most. Before, those of a high tone beat 10 to 15 times a second, up to 18 dB deep.
- `struck`: from a `size` of 0.6 on the loose parts of `rattle` are more, and of unlike sizes, where they rang on one tone. With a `ring` of 0 they only tick.
- `humming`: what lasts less than three seconds sways about its own `pitch`, where a short one could be up to three semitones beside another.
- `poured`: with an `amount` of 0 a layer of less than 0.8 s is one drop, with no click of a second one and with little under 60 Hz.
- A layer that repeats sooner and sooner (`quicken` under 1) is as loud with 5 `times` as with 40. Before, each stroke of 40 came up to 8 dB softer. One that grows as well, with a `fall` under 0, is at its `level` when it comes for the last time, as it was.
- Two recipes are new: `iron-hinge` and `breathing`.

62 of the 234 recipes that were there come out otherwise: those of steps, wind, whistles, creaks and hurrying strokes. `applause` was set anew and is as loud, claps and hall, as it was. The voices of `kettle-whistle` were a tremble, and it wavers now by itself. The key and the bolt of `lock-turn` ring for a moment, or their loose parts would no longer be heard.

What is done with a sound, and what `make_sound` answers, is nearer to what was meant too:

- An effect that hisses, hums or crackles by itself, such as `tape`, `vinyl`, `noise-floor` and `radio`, lets go of that as soon as the sound is over. Before, a sound of 0.16 s went on for up to 31 s through one of them. A sound that names its `seconds` ends without the hiss as well, and a loop keeps it.
- A layer of the kind `recorded` that names what is not there, such as `lab-hooves`, is refused, with the names that are spelled most like it, and kept as a draft. Before, the nearest to the words in that name was played in its place. Words still find a sound.
- A layer of the kind `played` takes a sound of the factory bank, such as `short-wood-marimba`. It is written into the recipe as its instrument with its settings and effects. What is no instrument is told what it is, and what plays it.
- `space` takes a `decaySec`, with a name or without one, as a room of a game does. A `wet` under 0 is read as dB, and one of 0 beside a place is told. In the types a `SoundSpace` no longer needs its `name`.
- A recipe takes a `fade` for the whole sound, its effects and its place with it: with `"seconds": 6` and `"fade": [0, 2]` it is six seconds long and dies away in the last two of them. Before, only a layer had one, and a place that was cut off by the `seconds` was let go of in at most 0.15 s.
- A sound whose `seconds` end it while it still rings in its space is told so, with the `fade` that lets it die away by then, and with how long it would be without `seconds`, or with the layer that goes on to the end and leaves the space no time.
- The `effects` of a sound take a ready chain of the factory bank, such as `empty-stairwell`, as those of a piece do. It stands for the effects in it, which count among the six. Before, the answer said that there is no such effect, although `find_sounds` and `describe_sounds` said how to use it.
- The answer says how loud each variation is and where its peak lies. Where two layers play one recording, each cut to a part of it, it says at which `level` the two are as they were.
- What was made is made again from its recipe where its WAV file is gone, when a sound, a piece or a game plays it. That is said.
- The guide has a new page, `sound-craft`: which settings made rain, a lock, a run, a cat, a whistle or a bee come out as one, with how sure a network that names sounds was of each, and what to do with a stroke that stays too soft. The pages on kinds of layers, on families and on games tell the limits, what a layer can play, and what is new here.
- A list with too many points is kept as a draft, as every other mistake is. A field that is `null` gets no false answer of its own where something else is wrong. A call that lacks an argument and has one with another name is told of the one it lacks.
