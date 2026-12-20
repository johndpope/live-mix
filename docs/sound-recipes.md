# Sound recipes

A sound recipe is one JSON document that says what happens: a door is struck,
water is poured, air is blown. The engine makes the sound from it, and no recording
is needed.

This page has every field of that document, every kind of layer, the 236 recipes that
ship, and what was measured of them. How the program is installed, run in a terminal
and called from code is on [headless.md](./headless.md).

## The shortest thing that works

Three knocks at a door, heard down a corridor. Save this as `three-knocks.json`:

<!-- example: examples/sounds/three-knocks.json -->

```json
{
  "title": "Three knocks",
  "layers": {
    "knock": {
      "kind": "struck",
      "material": "wood",
      "size": 0.5,
      "hollow": 0.6,
      "repeat": { "times": 3, "every": 0.3 }
    }
  },
  "space": "corridor"
}
```

```sh
live-mix make-sound sound=three-knocks.json
```

The answer names a WAV file of 1.7 s and a picture of it, and reports what was
measured ([what is kept](./headless.md#what-is-kept-and-where)).

Most sounds are best begun from one that ships ([all of them](#the-recipes-that-ship)). This
makes one of those as it is:

```sh
live-mix make-sound from=door-close
```

It is kept under its title, which is "Door closes": `door-closes@1`.

## A whole one

An iron gate swings on a dry hinge and falls into its latch, four times over:

<!-- example: examples/sounds/garden-gate.json -->

```json
{
  "title": "Garden gate",
  "about": "An iron gate swings on a dry hinge and falls into its latch.",
  "tags": ["gate", "iron", "hinge", "garden"],
  "layers": {
    "hinge": {
      "kind": "rubbed",
      "material": "metal",
      "size": 0.35,
      "seconds": 1.4,
      "speed": [0.15, 0.4, 0.25],
      "stick": [0.9, 0.7, 0.85],
      "fade": [0.2, 0.1],
      "level": -8
    },
    "bars": {
      "kind": "struck",
      "material": "metal",
      "size": 0.6,
      "ring": 0.45,
      "rattle": 0.4,
      "at": 1.42
    },
    "latch": {
      "kind": "struck",
      "material": "metal",
      "size": 0.22,
      "hardness": 0.9,
      "ring": 0.1,
      "at": 1.5,
      "level": -6,
      "repeat": { "times": 2, "every": 0.09, "fall": 8 }
    }
  },
  "space": "outdoors",
  "variations": 4
}
```

```sh
live-mix make-sound sound=garden-gate.json
```

- `layers` has the three things that happen. The names are your own. Each layer is of
  one [kind](#the-kinds-of-layer), and what stands beside that says what the thing is
  like: what it is made of, how large it is, how hard it is hit.
- The hinge is `rubbed` for 1.4 s. A list of numbers is a [move](#moves): its speed goes
  up and comes down again.
- The bars are `struck` when that is over, and the latch right after them, twice.
- `space` puts all of it outdoors.
- `variations` asks for four. Each is a file of its own, no two are alike, and the loudest
  moment of each is as loud as that of the first.

All four recipes on this page are files of the repository:
[three-knocks.json](../examples/sounds/three-knocks.json),
[garden-gate.json](../examples/sounds/garden-gate.json),
[pan-on-the-boil.json](../examples/sounds/pan-on-the-boil.json) and
[cellar-door.json](../examples/sounds/cellar-door.json).

## How a document is read

As that of a piece is ([how](./pieces.md#how-a-document-is-read)): all at once, with
what is wrong told apart from what was mended, and a number outside its range either
brought in or refused. What is different:

- **A sound counts in seconds**, where a piece counts in beats.
- **`null`** or `"off"` for a layer takes it out of the recipe that this one
  [begins from](#starting-from-another-recipe).
- **What was brought into range** is kept as it was read: 0, where `level` was 3. A piece
  keeps the number you wrote.
- **A document of more than 20,000 values or 150,000 characters** is refused whole. No
  recipe comes near that.

## The document

<!-- fields: recipe -->

| Field        | Takes                                                  | Left out                          | Out of range | What it is                                                                                                                                        |
| ------------ | ------------------------------------------------------ | --------------------------------- | ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `title`      | text, up to 200 characters                             | needed                            | refused      | What it is called. Its files are named after it                                                                                                   |
| `about`      | text, up to 300 characters                             | nothing                           | refused      | One line for whoever looks for it                                                                                                                 |
| `tags`       | a list, up to 40                                       | none                              | refused      | Words it can be found by                                                                                                                          |
| `from`       | the id of a recipe that ships                          | nothing                           | refused      | What it [begins from](#starting-from-another-recipe)                                                                                              |
| `seconds`    | 0.01 to 60                                             | until it has rung out, 60 at most | refused      | How long it is. One that goes round has to say, and can be up to 120 long                                                                         |
| `loop`       | `true` or `false`                                      | `false`                           | refused      | Whether it goes round with no seam ([loops](#loops))                                                                                              |
| `layers`     | names, up to 16                                        | needed                            | refused      | What happens ([layers](#layers))                                                                                                                  |
| `effects`    | a list, up to 6                                        | none                              | refused      | What all of it goes through ([effects](#effects))                                                                                                 |
| `space`      | the name of a place, or `{"name": "hall", "wet": 0.5}` | none                              | refused      | Where it is heard ([places](#places))                                                                                                             |
| `fade`       | two numbers, 0 to 120                                  | none                              | brought in   | The seconds in which all of it comes in and goes out, its effects and its place with it: `[0, 1]`. A sound that goes round has none               |
| `level`      | -60 to 0                                               | `-1`                              | brought in   | The peak of the file, in dBTP. Those of the later [variations](#variations) can lie under it                                                      |
| `variations` | a whole number, 1 to 32                                | `1`                               | brought in   | How many different ones are made ([variations](#variations))                                                                                      |
| `vary`       | 0 to 1                                                 | `0.3`                             | brought in   | How unlike each other those are                                                                                                                   |
| `seed`       | a whole number, 0 to 4,294,967,295                     | `1`                               | refused      | Where chance is drawn from. The same recipe with the same seed gives the same samples every time, and another seed the same sound in another draw |
| `format`     | `1`                                                    | `1`                               | refused      | The version of the format                                                                                                                         |

## Layers

What every layer has, whatever its kind. The handles of its kind stand beside these.

<!-- fields: layer -->

| Field     | Takes                                                   | Left out    | Out of range | What it is                                                                        |
| --------- | ------------------------------------------------------- | ----------- | ------------ | --------------------------------------------------------------------------------- |
| `kind`    | one of the [thirteen kinds](#the-kinds-of-layer)        | needed      | refused      | What happens                                                                      |
| `at`      | 0 to 60                                                 | `0`         | refused      | The second in which it begins, before the sound is over. In a loop up to 120      |
| `seconds` | 0.005 to 60                                             | by its kind | refused      | How long it lasts. In a loop up to 120. What rings out by itself is cut off there |
| `level`   | -96 to 24, or a move                                    | `0`         | brought in   | In dB. Layers at 0 are equally loud, whatever their kind                          |
| `pan`     | -1 to 1, or a move                                      | `0`         | brought in   | From left to right. Percent is not read here                                      |
| `width`   | 0 to 1                                                  | by its kind | brought in   | From a point to all around                                                        |
| `fade`    | two numbers, 0 to 120                                   | none        | brought in   | The seconds to come in and the seconds to go out: `[0.2, 0.1]`                    |
| `lowCut`  | 5 to 24,000, or a move                                  | none        | brought in   | Takes away what lies under so many hertz, by 24 dB an octave                      |
| `highCut` | 5 to 24,000, or a move                                  | none        | brought in   | Takes away what lies over so many hertz, as steeply                               |
| `reverse` | `true` or `false`                                       | `false`     | refused      | Played backwards                                                                  |
| `repeat`  | fields of its own ([again and again](#again-and-again)) | once        |              | Again and again                                                                   |
| `effects` | a list, up to 6                                         | none        | refused      | What it goes through ([effects](#effects))                                        |

### Moves

Where a table says "or a move", a list of values can stand in place of one. The layer
goes through them evenly while it lasts: `"speed": [0.15, 0.4, 0.25]`. In a loop it
comes back to the first of them by itself. A pitch glides evenly in semitones, and a
`vowel` moves through words.

Every value is reached, however many there are, and is held for no time: from one to the
next it goes in a straight line. A single dip among 60 values over three seconds is over in a
tenth of a second, so a meter that looks at 50 ms at a time shows less of it. To hold a
value, write it twice or more.

### Again and again

<!-- fields: repeat -->

| Field     | Takes                          | Left out             | Out of range | What it is                                                                                                                                                              |
| --------- | ------------------------------ | -------------------- | ------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `every`   | 0.005 to 120, or a list of two | needed               | refused      | The seconds from one to the next. Between two numbers it is drawn anew each time                                                                                        |
| `times`   | a whole number, 1 to 200       | until the sound ends | brought in   | How often in all, unless the sound is over before that, which is told. Left out, the sound has to say how many `seconds` it lasts, and it still comes 200 times at most |
| `quicken` | 0.1 to 4                       | `1`                  | refused      | Each wait is so many times the one before it: 0.7 for a ball that comes to rest                                                                                         |
| `fall`    | -24 to 60                      | `0`                  | brought in   | Each is so many dB under the one before it                                                                                                                              |
| `climb`   | -24 to 24                      | `0`                  | brought in   | Each is so many semitones over the one before it                                                                                                                        |
| `vary`    | 0 to 1                         | `0.3`                | brought in   | How unlike each other they are. At 1 a wait is up to 15 percent off and a level up to 3 dB                                                                              |
| `spread`  | 0 to 1                         | `0`                  | brought in   | How far from side to side they stand                                                                                                                                    |

While a layer repeats, its `pan` moves once over all the times it comes. Its `level`, its
cuts and the handles of its kind move once in each. So a `level` of three values swells in
every stroke, and what makes the strokes softer one by one is `fall`.

Where a layer hurries, with a `quicken` under 1, how many `times` it comes does not change
how loud each of them is. It is measured while its waits are still at least 0.8 of the first,
and the crowd at its end is louder than that. One that grows as it hurries, with a `fall`
under 0, is at its `level` when it comes for the last time.

**Layers that are to come together** need the same `every`, `quicken`, `vary` and
`spread`: the ball and the floor it meets. In a loop all of them say how many `times`, or
none does. Their waits and their sides are then drawn as one. For the same reason two
things that have nothing to do with each other need an `every` that is not the same, or
they call in step and from one side.

## The kinds of layer

<!-- table: kinds -->

| Kind                      | What happens                                                                       | With no `seconds`     | Width      | Room |
| ------------------------- | ---------------------------------------------------------------------------------- | --------------------- | ---------- | ---- |
| [`struck`](#struck)       | One thing hits another, and rings: a knock, a clang, a click, a drum, a bell.      | until it has rung out | 0.3        | 0.25 |
| [`cymbal`](#cymbal)       | A cymbal is struck: a ping over a wash, a crash that opens up, a roll that swells. | until it has rung out | 0.6        | 0.2  |
| [`rubbed`](#rubbed)       | Two things in contact that move: a scrape, a brush, a creak, a squeak, a saw.      | 1 s                   | 0.3        | 0.2  |
| [`scattered`](#scattered) | Many small things: pebbles, coins, shards, drops, crackles, leaves.                | 1 s                   | 0.6        | 0.2  |
| [`burst`](#burst)         | Air is pushed at once: a pop, a clap, a shot, an explosion, thunder.               | until it has rung out | 0.6        | 0.2  |
| [`blown`](#blown)         | Air that moves: wind, a breath, a hiss, steam, a whoosh.                           | 2 s                   | 0.7        | 0.1  |
| [`poured`](#poured)       | Water: a drip, a stream, a pour, bubbles, rain on a floor, surf.                   | 2 s                   | 0.6        | 0.15 |
| [`humming`](#humming)     | What turns or beats without end: an engine, wings, a fan, a current.               | 2 s                   | 0.4        | 0.15 |
| [`walking`](#walking)     | Steps on a ground: one, or as many as its seconds hold.                            | one step              | 0.2        | 0.25 |
| [`voiced`](#voiced)       | A throat: a call, a growl, a roar, a song, a crowd.                                | 1 s                   | 0.1        | 0.2  |
| [`tone`](#tone)           | An electronic tone: for interfaces, alarms, lasers, magic, risers.                 | 0.3 s                 | 0          | none |
| [`played`](#played)       | Notes on an instrument of the package.                                             | until it has rung out | as it came | none |
| [`recorded`](#recorded)   | A sound of the person's library, or a file.                                        | 60 s at most          | as it came | none |

- **With no `seconds`** a layer lasts as long as this column says. In a sound that says
  itself how long it is, what goes on goes on to its end, unless it repeats.
- **Width** is what `width` is when it is left out, here with all other handles left out
  too. A larger thing that is struck or bursts is wider, and so are many voices.
- **Room** is how much is heard of the few metres around it, a floor and a wall. It is
  not a place. Nothing real is recorded with none of it, and what is electronic has none.

In the tables below a number outside its range is brought in, and a word that is not
listed is refused.

### Struck

One thing hits another, and rings: a knock, a clang, a click, a drum, a bell.

<!-- kind: struck -->

| Handle     | Takes                                                                  | Left out | What it is                                                            |
| ---------- | ---------------------------------------------------------------------- | -------- | --------------------------------------------------------------------- |
| `material` | `wood`, `metal`, `glass`, `stone`, `skin`, `plastic`, `ceramic`, `ice` | `wood`   | What is struck                                                        |
| `size`     | 0 to 1                                                                 | `0.4`    | From a pin to a gate                                                  |
| `pitch`    | a note, or 20 to 12,000 Hz                                             | none     | Its lowest note, in place of the one its size gives                   |
| `hardness` | 0 to 1                                                                 | `0.6`    | Of what hits it, from a hand to a hammer                              |
| `ring`     | 0 to 1                                                                 | `0.5`    | From held still to free to ring                                       |
| `hollow`   | 0 to 1                                                                 | `0.2`    | From solid to a box or a barrel                                       |
| `rattle`   | 0 to 1                                                                 | `0`      | Loose parts after the hit, from none to many                          |
| `bend`     | 0 to 1                                                                 | `0`      | How far its pitch falls after the hit, from not at all to two octaves |

A larger thing rings lower. With a `pitch` it rings on that note whatever its size. With a
`ring` of 0 its loose parts only tick. From a `size` of 0.6 on they are more, and of unlike
sizes.

### Cymbal

A cymbal is struck: a ping over a wash, a crash that opens up, a roll that swells.

<!-- kind: cymbal -->

| Handle     | Takes                 | Left out | What it is                                                             |
| ---------- | --------------------- | -------- | ---------------------------------------------------------------------- |
| `where`    | `bow`, `bell`, `edge` | `bow`    | Where it is struck                                                     |
| `size`     | 0 to 1                | `0.7`    | From a splash to a large ride                                          |
| `strength` | 0 to 1                | `0.7`    | How hard it is struck. A soft stroke is darker                         |
| `hardness` | 0 to 1                | `1`      | Of what strikes it, from a felt mallet to a stick                      |
| `ring`     | 0 to 1                | `0.5`    | From held still to free to ring                                        |
| `wash`     | 0 to 1                | `0.5`    | How much goes on under the click, from little to much                  |
| `roll`     | 0 to 30 seconds       | `0`      | How long two mallets roll on it, from nothing to full. 0 is one stroke |
| `choke`    | 0 to 30 seconds       | `0`      | How long until a hand stops it. 0 is never                             |

It has no `pitch`, because it has no note: it rings in several hundred tones at once, and none
of them stands far enough over those around it to be taken for one. So it is in no key, and in
none it is wrong. Which tones those are, how long each of them rings and how strongly it
answers come from the `seed` of the recipe, the name of the layer and `size`, and stay the same
in every variation. Another `seed` is another cymbal. Two layers or two recipes that share all
three strike one cymbal at two places, as `ride-cymbal` and `ride-bell` do. No two strokes land
on one spot, so each has another share of every tone.

Struck on its `edge` it is loudest about a tenth of a second after the stroke, and the harder
the brighter. A layer is brought to one loudness whatever its `strength` is, so write a soft
stroke with a lower `level` as well. In a piece both follow from
[how hard a step is](./pieces.md#cymbals).

### Rubbed

Two things in contact that move: a scrape, a brush, a creak, a squeak, a saw.

<!-- kind: rubbed -->

| Handle      | Takes                                                                  | Left out | What it is                                             |
| ----------- | ---------------------------------------------------------------------- | -------- | ------------------------------------------------------ |
| `material`  | `wood`, `metal`, `glass`, `stone`, `skin`, `plastic`, `ceramic`, `ice` | `wood`   | What it is made of                                     |
| `size`      | 0 to 1                                                                 | `0.5`    | From a pin to a gate                                   |
| `speed`     | 0 to 1, or a move                                                      | `0.4`    | From a creep to a swipe, and at 0 it stands still      |
| `pressure`  | 0 to 1, or a move                                                      | `0.5`    | From a touch to a lean                                 |
| `roughness` | 0 to 1                                                                 | `0.5`    | From smooth to coarse                                  |
| `stick`     | 0 to 1, or a move                                                      | `0.2`    | From sliding to sticking and slipping, as a hinge does |
| `ring`      | 0 to 1                                                                 | `0.4`    | From held still to free to ring                        |

What sticks holds on, slips and holds on again. How often it slips goes up with the `speed`
and down with the `pressure`, and a larger thing slips less often:

- **A creak** is slow slips that are heard one by one. Move the `speed` between about 0.02
  and 0.2, up and down again.
- **A squeal** is one tone. Metal, glass and ceramic do it with a `stick` of 0.85 or more, a
  `roughness` of 0.15 or less and a `speed` of about 0.3 to 0.9. The tone is one of the thing
  itself. More speed pulls it up a little, and then it leaps to the next.
- **Wood** never squeals like that. From a `size` of 0.5 on it creaks as slowly as the floor,
  the chair or the door that it is a part of, and with tones as close. A peg squeaks by itself.

### Scattered

Many small things: pebbles, coins, shards, drops, crackles, leaves.

<!-- kind: scattered -->

| Handle     | Takes                                                                                                                            | Left out  | What it is                                                                     |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------- | --------- | ------------------------------------------------------------------------------ |
| `material` | `wood`, `metal`, `glass`, `stone`, `skin`, `plastic`, `ceramic`, `ice`, `paper`, `cloth`, `leaves`, `water`, `embers`            | `stone`   | What they are made of                                                          |
| `size`     | 0 to 1                                                                                                                           | `0.3`     | From dust to a fist                                                            |
| `density`  | 0 to 1, or a move                                                                                                                | `0.5`     | From one now and then to too many to count: some 10 a second at 0.3, 45 at 0.5 |
| `on`       | `nothing`, `wood`, `metal`, `glass`, `stone`, `skin`, `plastic`, `ceramic`, `ice`, `paper`, `cloth`, `leaves`, `water`, `embers` | `nothing` | What they land on                                                              |
| `hardness` | 0 to 1                                                                                                                           | `0.6`     | From a soft landing to a hard one                                              |
| `ring`     | 0 to 1                                                                                                                           | `0.4`     | From held still to free to ring                                                |
| `clumps`   | 0 to 1                                                                                                                           | `0.3`     | From evenly spread to all in bunches                                           |

### Burst

Air is pushed at once: a pop, a clap, a shot, an explosion, thunder.

<!-- kind: burst -->

| Handle     | Takes  | Left out | What it is                                          |
| ---------- | ------ | -------- | --------------------------------------------------- |
| `size`     | 0 to 1 | `0.5`    | From a cap to a building                            |
| `hardness` | 0 to 1 | `0.6`    | From a thud to a crack                              |
| `rumble`   | 0 to 1 | `0.3`    | What rolls on after it, from nothing to a long roll |
| `crackle`  | 0 to 1 | `0.2`    | Torn air and flying parts, from none to many        |
| `distance` | 0 to 1 | `0.1`    | From here to far away                               |

### Blown

Air that moves: wind, a breath, a hiss, steam, a whoosh.

<!-- kind: blown -->

| Handle       | Takes                                 | Left out | What it is                           |
| ------------ | ------------------------------------- | -------- | ------------------------------------ |
| `speed`      | 0 to 1, or a move                     | `0.5`    | From a breath of air to a storm      |
| `pitch`      | a note, or 30 to 12,000 Hz, or a move | `300`    | Of what it whistles in or blows past |
| `whistle`    | 0 to 1, or a move                     | `0.2`    | From none to a howl                  |
| `brightness` | 0 to 1, or a move                     | `0.5`    | From dull to bright                  |
| `gust`       | 0 to 1, or a move                     | `0.4`    | From steady to coming and going      |
| `rush`       | 0 to 1, or a move                     | `0.3`    | From a soft stream to a torn one     |

`pitch` is what it whistles on in the wind that is asked for, whatever its `speed`. A gust
lifts the whistle, a lull lets it sink, and so does a `speed` that moves.

### Poured

Water: a drip, a stream, a pour, bubbles, rain on a floor, surf.

<!-- kind: poured -->

| Handle   | Takes             | Left out | What it is                                          |
| -------- | ----------------- | -------- | --------------------------------------------------- |
| `amount` | 0 to 1, or a move | `0.4`    | From a drip to a waterfall                          |
| `size`   | 0 to 1, or a move | `0.4`    | Of its bubbles, from fizz to a glug                 |
| `depth`  | 0 to 1            | `0.5`    | From onto a hard floor to into deep water           |
| `vessel` | 0 to 1, or a move | `0`      | From none to a bottle, and a move is one that fills |
| `splash` | 0 to 1, or a move | `0.3`    | From a smooth flow to one that breaks               |
| `foam`   | 0 to 1, or a move | `0.2`    | From clear water to foam                            |

With an `amount` of 0 it drips a little more than once a second, and a layer of less than
0.8 s is one drop.

### Humming

What turns or beats without end: an engine, wings, a fan, a current.

<!-- kind: humming -->

| Handle       | Takes                               | Left out | What it is                                          |
| ------------ | ----------------------------------- | -------- | --------------------------------------------------- |
| `pitch`      | a note, or 4 to 4,000 Hz, or a move | `60`     | Its lowest note, or how often it strokes            |
| `strokes`    | 0 to 1, or a move                   | `0.3`    | From one steady tone to strokes that can be counted |
| `roughness`  | 0 to 1, or a move                   | `0.3`    | From even to uneven                                 |
| `brightness` | 0 to 1, or a move                   | `0.4`    | From dull to bright                                 |
| `air`        | 0 to 1, or a move                   | `0.2`    | How much of it is air that moves                    |
| `wobble`     | 0 to 1, or a move                   | `0.1`    | From steady to wavering                             |
| `body`       | 0 to 1                              | `0.4`    | From bare to in a housing that rings                |

What hums for less than three seconds sways about its own `pitch`, so a short one is no
semitone beside it.

### Walking

Steps on a ground: one, or as many as its seconds hold.

<!-- kind: walking -->

| Handle   | Takes                                                                                           | Left out | What it is                                                      |
| -------- | ----------------------------------------------------------------------------------------------- | -------- | --------------------------------------------------------------- |
| `ground` | `gravel`, `wood`, `stone`, `grass`, `snow`, `mud`, `water`, `metal`, `leaves`, `sand`, `carpet` | `stone`  | What is walked on                                               |
| `weight` | 0 to 1                                                                                          | `0.5`    | From a child on its toes to a giant                             |
| `shoe`   | `bare`, `soft`, `hard`, `boot`, `heel`                                                          | `hard`   | What is on the foot                                             |
| `pace`   | 20 to 300 steps a minute                                                                        | `110`    | How many steps there are in a minute, and how fast a foot rolls |
| `wet`    | 0 to 1                                                                                          | `0`      | From dry to soaked                                              |
| `scuff`  | 0 to 1                                                                                          | `0.2`    | From a clean step to one that drags                             |

With no `seconds` it is one step. With them it goes on at its `pace`. Each step has a thump
of its own: its pitch, its length and how much of it there is. From 180 steps a minute on the
foot comes down flatter the faster it goes, for one who runs has no time to roll from heel to
toe. What is `wet` is heard as a duller step and the water that flies up after it.

### Voiced

A throat: a call, a growl, a roar, a song, a crowd.

<!-- kind: voiced -->

| Handle      | Takes                                   | Left out | What it is                                     |
| ----------- | --------------------------------------- | -------- | ---------------------------------------------- |
| `pitch`     | a note, or 10 to 8,000 Hz, or a move    | `130`    | Of the voice                                   |
| `size`      | 0 to 1                                  | `0.5`    | From a mouse to a giant                        |
| `vowel`     | `a`, `e`, `i`, `o`, `u`, `m`, or a move | `a`      | How the mouth stands, or what it moves through |
| `roughness` | 0 to 1, or a move                       | `0.2`    | From clear to a growl                          |
| `breath`    | 0 to 1, or a move                       | `0.2`    | From all voice to all breath                   |
| `wobble`    | 0 to 1, or a move                       | `0.2`    | From steady to shaking                         |
| `many`      | 0 to 1                                  | `0`      | From one to a crowd                            |

### Tone

An electronic tone: for interfaces, alarms, lasers, magic, risers.

<!-- kind: tone -->

| Handle        | Takes                                                 | Left out | What it is                                                                            |
| ------------- | ----------------------------------------------------- | -------- | ------------------------------------------------------------------------------------- |
| `wave`        | `sine`, `triangle`, `square`, `saw`, `pulse`, `noise` | `sine`   | What it is made of                                                                    |
| `pitch`       | a note, or 10 to 16,000 Hz, or a move                 | `A4`     | Its pitch, or several it glides through                                               |
| `steps`       | `true` or `false`                                     | `false`  | Several pitches are jumped to one by one, and not glided through                      |
| `brightness`  | 0 to 1, or a move                                     | `0.6`    | From dull to bright; a sine is plain up to 0.6 and richer above                       |
| `wobble`      | 0 to 1, or a move                                     | `0`      | How far its pitch sways, from not at all to an octave each way, and a semitone at 0.3 |
| `wobbleRate`  | 0.05 to 200 Hz, or a move                             | `6`      | How fast it sways                                                                     |
| `flutter`     | 0 to 1, or a move                                     | `0`      | How far its level sways, from not at all to silence                                   |
| `flutterRate` | 0.05 to 200 Hz, or a move                             | `8`      | How fast its level sways                                                              |
| `metal`       | 0 to 1, or a move                                     | `0`      | From a plain tone to a bell-like mixture                                              |
| `voices`      | 0 to 1                                                | `0`      | From one to many a little out of tune                                                 |
| `pluck`       | 0 to 1                                                | `0`      | From held to dying away at once                                                       |

With a `pluck` and no `seconds` it lasts as long as it takes to die away: 3.6 s at the
least pluck, and 0.07 s at 1.

Many `voices` are a choir. A few of them, up to about 0.45, are one tone that wavers slowly
and unevenly. That is so for a high tone too, where voices a little out of tune would beat
fast and evenly.

### Played

Notes on an instrument of the package.

<!-- kind: played -->

| Handle   | Takes                        | Left out | What it is                                                  |
| -------- | ---------------------------- | -------- | ----------------------------------------------------------- |
| `sound`  | text, up to 200 characters   | needed   | The id of the instrument, or of a sound of the bank         |
| `preset` | text, up to 200 characters   | none     | One of its presets                                          |
| `params` | controls by name             | none     | Its controls by name                                        |
| `notes`  | text, up to 4,000 characters | needed   | What it plays, where :1 is one second: C5:0.1 E5:0.1 G5:0.4 |

`notes` is [the text of notes](./pieces.md#the-text-of-notes) of a piece, but `:1` is one
second and bar lines mean nothing. The ids of the instruments are in
[devices.md](./devices.md), and `live-mix find-sounds text="music box" kind=instrument` finds
one by words. An instrument that plays sounds it is handed, such as `zone-sampler`, cannot be
used here.

A sound of the [factory bank](./factory.md), such as `short-wood-marimba`, is an instrument with
settings and effects of its own. These are written into the layer in its place, before any
`effects` that the layer has, and that is told. What one of them makes of the notes, as an
arpeggio, is left out.

### Recorded

A sound of the person's library, or a file.

<!-- kind: recorded -->

| Handle  | Takes                          | Left out | What it is                                                                                         |
| ------- | ------------------------------ | -------- | -------------------------------------------------------------------------------------------------- |
| `sound` | text, up to 500 characters     | needed   | Its name in the library, the path of a file, a recipe that ships, or what you made, as in bell@1-2 |
| `pitch` | -48 to 48 semitones, or a move | `0`      | How far it is moved, its speed with it                                                             |
| `start` | 0 to 3,600 seconds             | `0`      | Where in it to begin                                                                               |

`sound` is looked for as in [a part of a piece](./pieces.md#what-a-part-can-play), and
only a recording will do. From code, `renderSound` has to be handed what it names, in
`sounds`. Two things are different from a piece:

- **A name is a name.** `lab-hooves` is written as names are, with a dash, a dot or an underscore
  in it. Where nothing is called so it is refused, also where a sound has each of its words, which
  a part of a piece would take. The names that are spelled most like it are told, and what its
  words would find. Words such as `hooves on gravel` find the nearest recording, which is told too.
- **One recording in two layers**, each cut to a part of it, does not come back as it was, for
  each layer is brought to one loudness after its cuts. In `door-close` what lies over 3,000 Hz is
  15.8 dB softer than the rest. The answer of `make_sound` says so, with the `level` that puts the
  two together again.

What was made here is made again from its recipe where its file is gone, and that is told. So it
is in a piece and in a game.

## Effects

An entry of `effects` is written as [in a piece](./pieces.md#effects): the id of an effect, or
an object with a preset or controls of it. Up to six stand in one place. This sends a layer, or
the whole sound, through a tape and then into echoes 240 ms apart:
`"effects": ["tape", {"device": "analog-delay", "params": {"time": 240}}]`.

`live-mix describe-sounds sounds='["analog-delay"]'` prints the presets and the controls of one.

A ready chain of the factory bank, such as `empty-stairwell`, stands for the effects in it. They
count among the six, and it takes no preset and no controls. Two things are different from a
piece:

- **Some effects are of a piece alone**: those that are made of a browser's own nodes, which are
  `delay`, `compressor` and [seven more](./pieces.md#effects), and the six that clean a voice,
  such as `de-noise`. The answer says so, and for seven of the nine it names what does nearly
  the same in a sound: `analog-delay` and `tape-echo` for `delay`, `ambient-eq` for
  `parametric-eq`.
- **An effect can make a layer louder or softer.** Layers are brought to one loudness
  before their effects, and not again after them. In a piece they are.

**What an effect hisses, hums or crackles by itself** goes with the sound: when that has rung
out it falls by 60 dB in 0.15 s. In a loop it is there all around. An echo, a reverb and whatever
else an effect makes of the sound goes on for as long as it takes.

**An effect with a drive makes new highs**, and a short sound shows them. A knock on wood that is
brought back to its loudness had 7.3 dB more between 5 and 12 kHz after a `saturator` with a
`driveDb` of 18, and 0.5 dB less with a `toneDb` of -5 beside that. `tape` as it comes gave it
9.5 dB there, most of it hiss: with a `hiss` of 0 it was 2.2 dB.

## Places

`"space": "stone cellar"` puts the whole sound in a place. The [rooms of a
game](./game-audio.md#rooms) are made of the same places, so a sound made in one and a game
whose player stands in it ring alike.

<!-- table: places -->

| Place          | How much of it is heard |
| -------------- | ----------------------- |
| `box`          | 0.36                    |
| `car`          | 0.32                    |
| `closet`       | 0.28                    |
| `small room`   | 0.26                    |
| `living room`  | 0.24                    |
| `tiled room`   | 0.3                     |
| `corridor`     | 0.3                     |
| `workshop`     | 0.26                    |
| `wooden barn`  | 0.28                    |
| `garage`       | 0.3                     |
| `stone cellar` | 0.32                    |
| `hall`         | 0.3                     |
| `church`       | 0.32                    |
| `cathedral`    | 0.34                    |
| `tunnel`       | 0.36                    |
| `cave`         | 0.36                    |
| `sewer`        | 0.36                    |
| `street`       | 0.4                     |
| `forest`       | 0.4                     |
| `outdoors`     | 0.4                     |
| `canyon`       | 0.46                    |

A sound with no `seconds` is as much longer as the place rings. One that says how long it is ends
there, and the place with it. With `"fade": [0, 2]` beside its `seconds`, what still rings dies
away in the last two of them. Where no `fade` lets it go, and half a second of its ring or more
is taken away, the answer of `make_sound` says so: about how long it would be without `seconds`,
or which layer goes on to the end and leaves the place no time.

An object says itself how much of the place is heard, as in `{"name": "hall", "wet": 0.5}`, and
how long it rings:

<!-- fields: place -->

| Field      | Takes               | Left out                                    | Out of range | What it is                                                                                  |
| ---------- | ------------------- | ------------------------------------------- | ------------ | ------------------------------------------------------------------------------------------- |
| `name`     | the name of a place | a room with none, by its `decaySec`         | refused      | Where it is heard. A text in place of the object is this field                              |
| `decaySec` | 0.1 to 30           | as long as the place rings by itself        | brought in   | The seconds in which what it gives back falls by 60 dB                                      |
| `wet`      | 0 to 1              | as in the table above, and 0.3 with no name | brought in   | How much of it is heard. At 0 nothing is heard of the place, and at 1 nothing but the place |

A room of a game says in dB how much of it is heard, so a `wet` under 0 is read as that here too,
which is told: at -12 the place lies 12 dB under the sound itself, which is a `wet` of 0.157.

## Variations

A walk should not be one step over and over. With `"variations": 8` a recipe is made
eight times:

- **The first is the recipe as it is written.** The others differ from it in pitch, in
  level, in how hard and how large things are, and in pace.
- **The pace is one for all layers**, so what happens at one moment still does. A sound
  that says its `seconds` only becomes quicker, or its end would be lost, and so does one
  whose last layer begins just before 60 s, where every sound is over. A loop keeps its times.
- **`vary` says how far.** At 1 the pace is up to 15 percent off and a level up to 3 dB. The
  pitch is up to two semitones off. For `humming` and what is `recorded` it is one, and half
  of one for a `tone`, for what is `played` and for what is `struck` with a `pitch`.
- **The loudest moment of each is as loud as that of the first**, and no peak passes `level`.
  So the peaks are not one: the answer of `make_sound` tells both for each. As a whole one can
  still be softer or louder: the four of the garden gate measured -16.1 to -17.6 LUFS.
- **Another `seed`** is brought to the same peak and not to the same loudness, so it can come out
  louder or softer.
- **A `recorded` layer** whose sound has several takes plays the next one in each. Of a
  recipe that is a cymbal these are takes of the one stroke that the recipe says. Where one
  would be so much higher that its sound was over before the loop is, it is as much lower.

A part of a piece plays them in turn: four to eight of a recipe that ships, four for each of
[the three strokes of a cymbal](./pieces.md#cymbals), or one where it is a loop, and of a
sound that was made here as many as were made. A name such as `garden-gate@1-3` is the third
of them alone.

## Loops

Water that boils in a pan with a loose lid:

<!-- example: examples/sounds/pan-on-the-boil.json -->

```json
{
  "title": "Pan on the boil",
  "about": "Water boils in a pan whose lid is loose. It goes round without a seam.",
  "seconds": 8,
  "loop": true,
  "layers": {
    "water": {
      "kind": "poured",
      "amount": 0.35,
      "size": [0.5, 0.7, 0.5],
      "depth": 0.8,
      "splash": 0.1
    },
    "steam": { "kind": "blown", "speed": 0.2, "pitch": 1800, "whistle": 0, "level": -14 },
    "lid": {
      "kind": "struck",
      "material": "metal",
      "size": 0.3,
      "hardness": 0.7,
      "ring": 0.15,
      "level": -10,
      "repeat": { "every": [0.25, 0.9], "vary": 0.6 }
    }
  },
  "space": "small room"
}
```

```sh
live-mix make-sound sound=pan-on-the-boil.json
```

- A loop has to say its `seconds`, up to 120.
- What goes on fills all of it, and its end meets its start. It has no `fade`: one that is
  written is left out, which is told.
- A `recorded` layer fills it where the recording is longer than the loop, best by a quarter
  of a second, which is folded over the start. One that is as long to the sample goes round
  where its own end meets its start, as that of a loop does. Any other is let go of at its
  end, and heard once in each round.
- What still rings at the end is heard over the start, that of the place as well.
- Where a repeat has no `times`, its waits are stretched a little so that they come out
  even at the join.

## Starting from another recipe

`from` names one that ships. What stands beside it is only what is different:

<!-- example: examples/sounds/cellar-door.json -->

```json
{
  "from": "door-close",
  "title": "Cellar door",
  "about": "A heavier door than the one it begins from, with a bolt where its latch was.",
  "layers": {
    "slab": { "size": 0.85, "hollow": 0.3 },
    "latch": "off",
    "bolt": {
      "kind": "rubbed",
      "material": "metal",
      "size": 0.3,
      "seconds": 0.25,
      "speed": [0.3, 0.8],
      "at": 0.9,
      "level": -8
    },
    "stop": {
      "kind": "struck",
      "material": "metal",
      "size": 0.35,
      "ring": 0.2,
      "at": 1.15,
      "level": -5
    }
  },
  "space": "stone cellar"
}
```

```sh
live-mix make-sound sound=cellar-door.json
```

`door-close` has a slab, the air it pushes, the frame and a latch. Here the slab is
larger, the latch is gone, and a bolt and its stop are new. The rest is as it was, and
what is kept is whole: it names no other recipe.

- A layer is changed field by field. `"off"` or `null` takes it out.
- A layer that becomes another `kind` loses the handles it had, which is told.
- A list, such as that of a move, is replaced whole. An effect that stands alone in its list is
  gone into by its name: `"effects": {"device": "tape", "params": {"drive": 0.4}}` leaves its
  preset and its other knobs, and another `device` takes both with it, which is told.

A sound that was made here is changed as [a piece is](./pieces.md#changing-a-piece):
`{"from": "garden-gate@1", "change": {"layers": {"latch": {"at": 1.6}}}}` makes
`garden-gate@2`.

In code, `readRecipe(document)` of `@kieranklaassen/live-mix/headless` answers with `value`, the
recipe as it is read, `document`, what is kept of it, and `issues`.
`renderSound(value, { variation: 0 })` makes the first of its variations, and the fourth has the
number 3 ([a whole program](./headless.md#the-same-from-code)).

## How a sound is made

1. Each layer is made by itself, as often as it comes: what its kind makes, then `width`,
   `reverse` and the two cuts. That is brought to one loudness, its loudest 50 ms at -18 dB,
   and `level` and `fade` come after it. So a cut takes nothing from how loud a layer is.
   A layer that is `burst`, `played`, `poured`, `recorded`, `scattered`, `struck`, `tone` or
   `walking` comes in within a millisecond, and a `cymbal` takes half of one. One that is
   `blown`, `humming` or `rubbed` takes four, and a `voiced` one six, so that nothing clicks.
   A `tone` with a small `pluck` takes up to four as well. `fade` makes that longer.
2. All the times it comes are laid out, and go through its `pan` and its `effects`.
3. The layers are added up, with a little of the room close around them.
4. All of it goes through the `effects` of the recipe and then into its `space`.
5. It is cut to its `seconds`. With none it ends where it has fallen 60 dB under its loudest,
   and after 60 s at the latest. The `fade` of the recipe comes over that.
6. It is brought to its peak, `level`. A later variation is brought to the loudest moment of the
   first instead, and what would pass that peak is held under it.

Nothing in this looks from one layer at another. A layer sounds the same whatever stands
beside it, and how loud it is in the whole is up to its `level`. The whole is brought to one
peak, so a lower `level` on the loudest layer turns the others up: with a knock at -6 in place of
0, a wind beside it came out 6 dB louder, and the knock as loud as before.

The loudest moment that an answer tells is over 50 ms, and what a loudness meter calls momentary
is over 400. So it is the higher one of the two, and most so for what is short. In 20 recipes
that were measured it lay over the other by 1.4 dB, for `heal`, to 9.0 dB, for `switch-flick`. That
one lasts 0.2 s, and of what is shorter than 400 ms an answer tells the first alone.

A few effects go on for long after a short sound: with no `seconds` a tone of half a second lasted
15 s through `constellation`, which has echoes, and 11 s through `weather`. Say how long it is
where that is too much.

## The recipes that ship

236 recipes ship in 12 families. Each can be made as it is, begun from, or read whole:

```sh
live-mix describe-sounds sounds='["door-close"]'
```

<!-- table: bank -->

| Family      | How many | Go round | Their ids                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| ----------- | -------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| interface   | 30       | 1        | `ui-click`, `ui-tick`, `ui-hover`, `ui-confirm`, `ui-cancel`, `ui-error`, `ui-open`, `ui-close`, `notification`, `message-sent`, `typing-key`, `coin`, `pickup`, `power-up`, `power-down`, `level-up`, `game-over`, `laser`, `jump`, `pause`, `countdown-beep`, `alarm-beep`, `phone-ring`, `timer-done`, `elevator-ding`, `scanner-beep`, `cash-register`, `low-battery`, `sonar-ping`, `modem-handshake`                                               |
| objects     | 32       | 1        | `door-close`, `door-open`, `door-creak`, `iron-hinge`, `door-knock`, `drawer`, `switch-flick`, `lock-turn`, `keys-jingle`, `zipper`, `glass-clink`, `glass-break`, `plate-set-down`, `page-turn`, `paper-rustle`, `paper-tear`, `cork-pop`, `can-open`, `coin-drop`, `dice-roll`, `bell-small`, `box-drop`, `wood-knock`, `metal-clang`, `chain-rattle`, `wind-chimes`, `sleigh-bells`, `ball-bounce`, `saw`, `hammer-nail`, `sandpaper`, `ship-timbers` |
| people      | 23       | 2        | `footstep-gravel`, `footstep-wood`, `footstep-stone`, `footstep-grass`, `footstep-snow`, `footstep-mud`, `footstep-metal`, `footstep-leaves`, `footstep-water`, `cloth-rustle`, `hand-clap`, `applause`, `finger-snap`, `heartbeat`, `punch`, `slap`, `body-fall`, `bone-crack`, `bite`, `chew-crisps`, `breathing`, `swallow`, `march`                                                                                                                  |
| creatures   | 26       | 4        | `frog`, `cat-purr`, `dog-bark`, `horse-gallop`, `snake-hiss`, `cat-meow`, `wolf-howl`, `cow-moo`, `pig-grunt`, `whale-song`, `crickets`, `bees`, `fly`, `mosquito`, `bird-chirp`, `birdsong`, `owl`, `crow-caw`, `duck-quack`, `seagull`, `rooster`, `monster-growl`, `monster-roar`, `ghost`, `zombie-groan`, `dragon-breath`                                                                                                                           |
| weather     | 13       | 10       | `wind-soft`, `wind-howling`, `wind-leaves`, `rain-light`, `rain-steady`, `rain-heavy`, `rain-on-roof`, `thunder-close`, `thunder-distant`, `hail`, `snowstorm`, `sandstorm`, `ice-lake`                                                                                                                                                                                                                                                                  |
| water       | 18       | 10       | `sea-calm`, `sea-rough`, `stream`, `river`, `waterfall`, `drip`, `splash-small`, `splash-big`, `bubbles`, `underwater`, `lava`, `pour-glass`, `boil`, `sink-drain`, `bottle-glug`, `soda-fizz`, `tap-running`, `toilet-flush`                                                                                                                                                                                                                            |
| fire        | 7        | 4        | `fire-crackle`, `fire-large`, `match-strike`, `torch`, `sizzle`, `fuse`, `firework`                                                                                                                                                                                                                                                                                                                                                                      |
| machines    | 28       | 14       | `motor-small`, `fan`, `hum-electric`, `clock-tick`, `gears`, `steam-hiss`, `server-room`, `spaceship-hum`, `computer-bleeps`, `radio-static`, `drill`, `chainsaw`, `vacuum-cleaner`, `sewing-machine`, `kettle-whistle`, `film-projector`, `geiger-counter`, `electric-arc`, `engine-idle`, `engine-start`, `car-pass`, `helicopter`, `train-pass`, `propeller-plane`, `motorbike-pass`, `train-horn`, `foghorn`, `siren`                                |
| impacts     | 11       | 0        | `impact-heavy`, `impact-metal`, `impact-wood`, `stone-fall`, `debris`, `car-skid`, `car-crash`, `ice-crack`, `sword-clash`, `arrow-hit`, `whip-crack`                                                                                                                                                                                                                                                                                                    |
| transitions | 22       | 0        | `whoosh`, `whoosh-fast`, `riser`, `downer`, `swell`, `reverse-swell`, `glitch`, `sub-drop`, `boom`, `explosion`, `explosion-distant`, `gunshot`, `cannon`, `sparkle`, `magic-cast`, `teleport`, `freeze`, `shield-up`, `portal-open`, `heal`, `time-stop`, `curse`                                                                                                                                                                                       |
| places      | 19       | 19       | `city-distant`, `crowd-murmur`, `harbour`, `stadium`, `battlefield-distant`, `farm-morning`, `room-tone`, `cellar`, `haunted-house`, `factory`, `airplane-cabin`, `submarine`, `forest-day`, `night`, `cave-drips`, `jungle`, `beach`, `swamp`, `volcano`                                                                                                                                                                                                |
| drums       | 7        | 0        | `ride-cymbal`, `ride-bell`, `crash-cymbal`, `crash-choke`, `cymbal-swell`, `flat-ride`, `splash-cymbal`                                                                                                                                                                                                                                                                                                                                                  |

A part of a piece plays any of them too: `"sound": "rain-steady"`. Those of `drums` are
[struck softly, or as they are written, or fully](./pieces.md#cymbals).

### Finding one

```sh
live-mix find-sounds text="a heavy wooden door in a cellar" kind=recipe
```

A search reads ordinary words, of what a thing is, what it does and where. `kind` keeps
it to these recipes: without it everything that ships is searched, and a person's own
sounds with it. `seconds` takes the least and the most it may last. What ships counts as
over there once it is 40 dB under its loudest, so its file can be longer. `kind=recipe` alone
lists every id ([all it takes](./headless.md#find_sounds)).

A search brings what is nearest, and that can be another thing than the one asked for. There
is no doorbell among the recipes: `text=doorbell` brings the bell of an elevator and that of a
counter. So read the line beside each before you take it.

In code `searchCatalogue(catalogueEntries(), { text, kind: 'recipe' })` of
`@kieranklaassen/live-mix/headless` answers with the hits, each with why it was found and with
`meets`, the share of what was asked for that it meets. The tools show nothing under 0.5. What is
over it can still be only near: that bell of an elevator has 0.88.

How well it finds was measured over all that ships, instruments and effects among it. Of 556
requests, each written down before it was asked, the right one was among the first three
in 79 percent and among the first eight in 85. Whoever wrote them also judged them.

## What the measuring found

Nobody has listened to these recipes. What is known of them was measured:

- **Do they sound like what they are?** A network that names everyday sounds, trained on
  recordings in 521 classes, was asked about each recipe six times: three variations, each
  as it is and over a faint noise. Which classes would be right was written down before.
  213 of the 227 that shipped then have such a class. 195 were taken for what they are in at
  least half of the askings, and 208 for that or something close to it.
- **Which were not.** `typing-key`, `motor-small`, `footstep-grass`, `footstep-leaves` and
  `ui-click` were taken for something else. `ice-lake` was taken for something close in half
  of the askings, and for ice in none. The network has no class for `downer`,
  `electric-arc`, `film-projector`, `fuse`, `geiger-counter`, `glitch`, `heal`,
  `match-strike`, `portal-open`, `riser`, `room-tone`, `shield-up`, `stone-fall` and `swell`.
- **What changed after that.** Some 30 recipes were mended, and so was the pace of the later
  variations, by which 68 recipes come out otherwise than when they were asked about. Twelve
  were asked about again, and each was taken for what it is every time. The whole bank was not.
- **What changed when the kinds were mended.** What is rubbed, walks, is blown, hums, is
  poured or holds a tone is made otherwise since, and so are strokes that hurry. 62 of those
  227 come out otherwise. The network was asked about the first variation of each before and
  after. Of the 57 that have a class, five are named less surely for what they are: `march` by
  0.24 on a scale from 0 to 1, `power-up` by 0.18, `train-horn` and `footstep-snow`, each by
  0.17, and `teleport` by 0.11. Five are named more surely: `kettle-whistle`, `steam-hiss`,
  `can-open`, `bite` and `footstep-metal`. The other 47 moved by less than 0.1. In two of five
  variations of `footstep-metal` it named glass before the clang.
- **The two that came later.** Of five variations each, `iron-hinge` was named a creak in all
  five, and `breathing` was named breathing in four.
- **Level and joins.** The 227 that shipped then were rendered at 44.1, 48 and 96 kHz. Every
  peak was within 0.001 dB of where it should be, and no loop had a step at its join that
  was larger than those beside it. The loudest moments of three later variations of each
  were within 0.28 dB of that of the first, and no two were alike but those of
  `countdown-beep`, whose `vary` is 0. In the first variation after the one as written, the
  join of `harbour` was 3.3 dB louder than the sound around it, and that of `farm-morning`
  3.2 dB softer.
- **The seven cymbals** are later than all of that, and were asked about in a way of their own:
  one stroke, softly, as it is written and fully, each begun at twelve moments a twentieth of
  a second apart. In the mean of those, `Music` and `Silence` came first, which say nothing of
  what a sound is, and after them `Cymbal` for every stroke of the ride, its bell, the flat
  ride, the crash and the splash, with 0.30 to 0.65. For the swell `Tools` had 0.58 and
  `Cymbal` 0.56. For the choked crash, which is over after 0.7 s, nothing but `Music` reached
  more than 0.10. In the first second, from 800 Hz up, the clearest tone in any of them stood
  at most 19 dB over the mean of what lies within a sixth of an octave around it. In plain
  noise that is 7 to 12 dB, and for four pure tones over a wash 30 to 40 dB. At 44.1, 48 and
  96 kHz their peaks were within 0.001 dB of where they should be, and at 48 kHz the loudest
  moments of three later variations of each were within 0.09 dB of that of the first.

A network that takes a sound for a door is a sign and no proof. Listen before you use one.

## What it costs

One second of a sound of four layers took 28 to 540 ms to make on a Linux container with 4
processors, by its kinds and by its place: a cathedral took longest. Two cases stand out: a
crowd (`voiced` with many voices) that is repeated 200 times took 96 s, and a loop of 120 s with
four layers in a cathedral needed 584 MB of memory. The first variation is made
by itself, and then the others side by side, on one thread for each processor.

A stroke of `ride-cymbal`, which rings for 4.3 s, took 200 ms. A piece that plays one has
twelve of them made, four each of the soft, the written and the full one.

## What a wrong value is told

These are changes to the garden gate, and what comes back:

<!-- told: sound -->

| Written                                               | Told                                                                                                                                                                          |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `{"seconds": 90}`                                     | `seconds: is 90, and the length of a sound in seconds goes from 0.01 to 60`                                                                                                   |
| `{"loop": true}`                                      | `seconds: is missing: a sound that goes round in a loop has to say how long it is`                                                                                            |
| `{"level": 3}`                                        | `level: the peak in dBTP goes from -60 to 0: 3 was brought to 0`                                                                                                              |
| `{"space": {"wet": 0.4}}`                             | `space: names no place, as in {"name": "hall"}`                                                                                                                               |
| `{"space": {"name": "cave", "wet": -12}}`             | `space.wet: how much of it is the place goes from 0 to 1: -12 was read as the place 12 dB under the sound itself, which is 0.157`                                             |
| `{"effects": "felt-piano"}`                           | `effects.device: felt-piano is an instrument and no effect`                                                                                                                   |
| `{"effects": ["compressor"]}`                         | `effects[0].device: compressor is an effect that a piece can have and a sound effect cannot. Nearest: ambient-comp, fet-limiter.`                                             |
| `{"width": 1}`                                        | `width: is said of a layer, as in {"layers": {"hinge": {"width": …}}}`                                                                                                        |
| `{"chain": {"kind": "scattered"}}`                    | `chain: is a layer, and layers stand in "layers", as in {"layers": {"chain": {…}}}`                                                                                           |
| `{"layers": {"bars": {"kind": "hit"}}}`               | `layers.bars.kind: "hit" is not a kind of layer, which is one of struck, cymbal, rubbed, scattered, burst, blown, poured, humming, walking, voiced, tone, played or recorded` |
| `{"layers": {"bars": {"size": 60}}}`                  | `layers.bars.size: size (from a pin to a gate) goes from 0 to 1: 60 was brought to 1`                                                                                         |
| `{"layers": {"bars": {"size": [0.2, 0.6]}}}`          | `layers.bars.size: is a list of 2, and size (from a pin to a gate) does not move: one number is meant, from 0 to 1`                                                           |
| `{"layers": {"bars": {"pitch": "H2"}}}`               | `layers.bars.pitch: "H2" is no pitch: a note such as "A4" is meant, or a number of hertz. Nearest: B2.`                                                                       |
| `{"layers": {"bars": {"at": 70}}}`                    | `layers.bars.at: is 70, and when it begins, in seconds, goes from 0 to 60`                                                                                                    |
| `{"layers": {"bars": {"fade": 0.2}}}`                 | `layers.bars.fade: is 0.2, where two numbers are meant: the seconds to come in and to go out`                                                                                 |
| `{"layers": {"latch": {"repeat": {"times": null}}}}`  | `` layers.latch.repeat: has no end: it needs how many `times`, or the whole sound how many `seconds` ``                                                                       |
| `{"layers": {"latch": {"repeat": {"every": 0.001}}}}` | `layers.latch.repeat.every: is 0.001, and the seconds from one to the next goes from 0.005 to 120`                                                                            |
| `{"layers": {"latch": {"repeat": {"gap": 1}}}}`       | `layers.latch.repeat.gap: there is no "gap" here, where times, every, quicken, fall, climb, vary and spread can stand`                                                        |
| `{"from": "door-shut"}`                               | `from: there is no recipe "door-shut". Nearest: door-open, door-close, door-creak.`                                                                                           |

A recipe with something wrong is not made. Everything is told at once, and it is kept as a
draft ([how to put it right](./headless.md#make_music-and-make_sound)).

## Limits

What a table above gives no limit for:

<!-- table: limits -->

| What                              | At most |
| --------------------------------- | ------- |
| Values of a move                  | 64      |
| Characters in the name of a layer | 48      |
| Characters in a tag               | 60      |

- No kind speaks: `voiced` has a throat and vowels, and no words.
- A `recorded` layer cannot be stretched: its pitch and its speed move together.
- A sound of 60 s, or a loop of 120, is the longest there is. A longer bed is a part of a
  piece that holds a loop.
- Of one layer at most 300 s are made over all the times it comes. One that rings for long
  and comes often is cut shorter each time, under those that come after it.

## What was checked, and what was not

`src/headless/__tests__/docs-examples.test.ts` reads this page. It holds every table to the
code: each field is tried with a value past each of its ends, each default against leaving
the field out, each handle, place and id against what the code has, each limit with as many
and with one more, and each line under "Told" against what the reader says. It reads the
four recipes with nothing wrong in them.

All four were rendered in Node 22 on a Linux container with 4 processors, by the commands
above. `three-knocks` came to 1.7 s, `garden-gate` to 3.7 s in four variations,
`pan-on-the-boil` to 8.0 s and `cellar-door` to 2.6 s, and the report found no problem in any
of them. What each kind and each family does is held by the `sound-*` tests in
`src/headless/__tests__`.

The same samples on every run were seen in Node on that one machine. Another machine, and a
browser, were not compared.
