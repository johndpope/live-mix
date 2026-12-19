# What a layer takes, from cymbal to recorded

What a layer takes that is a cymbal, hum, step, voice, tone, note or recording.

What every layer takes besides, and how these lines are read, is in [sound-kinds](sound-kinds.md).

## What a layer can play

- `played` takes notes on an instrument, or on a sound of the bank that is one with settings of its own, such as `short-wood-marimba`. For a button take one that is struck: `fm-glass`, `twin-bars`, `handpan` and `mallets` are at their height within 10 ms, and `ice` takes 60.
- `recorded` takes all that is no instrument: a sound of the library by its name, a WAV file by its path, a recipe such as `door-creak` as it comes, and what you made. `bell@1-2` is the second variation of the first `bell`, and is made anew where its file is gone. What was made in another folder is named by the path of its file.
- A name that is not there is refused, with the names that come nearest. Plain words take the nearest recording, and the answer says which.
- In a loop a recording is best a quarter of a second longer than the loop, or a loop of exactly that length. A shorter one is heard once in each round, with a gap before the next, and the answer tells you so.

## Where it is heard

`space` at the top of the recipe puts the whole sound in a place: `box`, `car`, `closet`, `small room`, `living room`, `tiled room`, `corridor`, `workshop`, `wooden barn`, `garage`, `stone cellar`, `hall`, `church`, `cathedral`, `tunnel`, `cave`, `sewer`, `street`, `forest`, `outdoors` or `canyon`.

`{ "name": "hall", "wet": 0.1, "decaySec": 1.5 }` says how much of it is heard, a quarter to a half if you say nothing, and how long it rings. Where the recipe has `seconds` the place ends with them, and the answer says so. For a sound of a length that somebody asked for, let all of it die away by then: `"seconds": 6, "fade": [0, 2]`. For any other give the layers their `seconds`, and the recipe none.

<!-- kinds: cymbal, humming, walking, voiced, tone, played, recorded -->

## cymbal

A cymbal is struck: a ping over a wash, a crash that opens up, a roll that swells. It ends by itself.

- where, "bow", "bell" or "edge" (bow): where it is struck
- size, 0 to 1 (0.7): from a splash to a large ride
- strength, 0 to 1 (0.7): how hard it is struck. A soft stroke is darker
- hardness, 0 to 1 (1): of what strikes it, from a felt mallet to a stick
- ring, 0 to 1 (0.5): from held still to free to ring
- wash, 0 to 1 (0.5): how much goes on under the click, from little to much
- roll, 0 to 30 seconds (0): how long two mallets roll on it, from nothing to full. 0 is one stroke
- choke, 0 to 30 seconds (0): how long until a hand stops it. 0 is never

## humming

What turns or beats without end: an engine, wings, a fan, a current. It goes on for its `seconds`.

- pitch, a note or 4 to 4000 Hz (60), moves: its lowest note, or how often it strokes
- strokes, 0 to 1 (0.3), moves: from one steady tone to strokes that can be counted
- roughness, 0 to 1 (0.3), moves: from even to uneven
- brightness, 0 to 1 (0.4), moves: from dull to bright
- air, 0 to 1 (0.2), moves: how much of it is air that moves
- wobble, 0 to 1 (0.1), moves: from steady to wavering
- body, 0 to 1 (0.4): from bare to in a housing that rings

## walking

Steps on a ground: one, or as many as its seconds hold. It comes once, or again and again for its `seconds`.

- ground, "gravel", "wood", "stone", "grass", "snow", "mud", "water", "metal", "leaves", "sand" or "carpet" (stone): what is walked on
- weight, 0 to 1 (0.5): from a child on its toes to a giant
- shoe, "bare", "soft", "hard", "boot" or "heel" (hard): what is on the foot
- pace, 20 to 300 steps a minute (110): how many steps there are in a minute, and how fast a foot rolls
- wet, 0 to 1 (0): from dry to soaked
- scuff, 0 to 1 (0.2): from a clean step to one that drags

## voiced

A throat: a call, a growl, a roar, a song, a crowd. It goes on for its `seconds`.

- pitch, a note or 10 to 8000 Hz (130), moves: of the voice
- size, 0 to 1 (0.5): from a mouse to a giant
- vowel, "a", "e", "i", "o", "u" or "m" (a), moves: how the mouth stands, or what it moves through
- roughness, 0 to 1 (0.2), moves: from clear to a growl
- breath, 0 to 1 (0.2), moves: from all voice to all breath
- wobble, 0 to 1 (0.2), moves: from steady to shaking
- many, 0 to 1 (0): from one to a crowd

## tone

An electronic tone: for interfaces, alarms, lasers, magic, risers. It goes on for its `seconds`.

- wave, "sine", "triangle", "square", "saw", "pulse" or "noise" (sine): what it is made of
- pitch, a note or 10 to 16000 Hz (A4), moves: its pitch, or several it glides through
- steps, true or false (false): several pitches are jumped to one by one, and not glided through
- brightness, 0 to 1 (0.6), moves: from dull to bright; a sine is plain up to 0.6 and richer above
- wobble, 0 to 1 (0), moves: how far its pitch sways, from not at all to an octave each way, and a semitone at 0.3
- wobbleRate, 0.05 to 200 Hz (6), moves: how fast it sways
- flutter, 0 to 1 (0), moves: how far its level sways, from not at all to silence
- flutterRate, 0.05 to 200 Hz (8), moves: how fast its level sways
- metal, 0 to 1 (0), moves: from a plain tone to a bell-like mixture
- voices, 0 to 1 (0): from one to many a little out of tune
- pluck, 0 to 1 (0): from held to dying away at once

## played

Notes on an instrument of the package. It ends by itself.

- sound, the id of an instrument, needed: the id of the instrument, or of a sound of the bank
- preset, the name of a preset: one of its presets
- params, a map: its controls by name
- notes, a line of notes, needed: what it plays, where :1 is one second: C5:0.1 E5:0.1 G5:0.4

## recorded

A sound of the person's library, or a file. It goes on for its `seconds`.

- sound, the reference of a sound, needed: its name in the library, the path of a file, a recipe that ships, or what you made, as in bell@1-2
- pitch, -48 to 48 semitones (0), moves: how far it is moved, its speed with it
- start, 0 to 3600 seconds (0): where in it to begin

<!-- /kinds -->
