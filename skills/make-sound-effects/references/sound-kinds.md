# What a layer takes, from struck to poured

What a layer takes that is struck, rubbed, scattered, burst, blown or poured.

## Every layer

A sound has 16 layers at most.

- `kind`, needed: one of those six, or of the seven in [more-sound-kinds](more-sound-kinds.md).
- `at` (0): the second at which it begins.
- `seconds`: how long it lasts. Left out, a kind that goes on lasts as long as the sound. In a `repeat`, and where the sound has no `seconds` either, it is one or two seconds, for a tone a third of one, and for a recording all of it.
- `level` (0): in dB. Layers at 0 are equally loud, whatever their kind and their cuts.
- `pan` (0): from -1, left, to 1, right. `width`: from 0, a point, to 1, all around.
- `fade`: the seconds it takes to come in and to go out, as in `[0.2, 1]`. At the top of the recipe it is that of the whole, its place with it.
- `lowCut` and `highCut`: in Hz. Nothing under the one is heard, and nothing over the other.
- `reverse`: `true` plays it backwards.
- `effects`: six at most, each its id, or `{"device": "tape", "preset": "Seasick"}`. `find_sounds` with `"kind": "effect"` has them, and ready chains, such as `empty-stairwell`, which take no settings. For tone take `ambient-eq`: `parametric-eq`, `eq3`, `filter`, `compressor`, `delay` and `utility` are for a piece alone.
- `repeat`: again and again, `every` so many seconds, from 0.005 on. A ball that comes to rest, each bounce sooner and softer:

```json sound
{
  "title": "A ball comes to rest",
  "layers": {
    "ball": {
      "kind": "struck",
      "material": "skin",
      "size": 0.4,
      "hollow": 0.8,
      "repeat": { "times": 9, "every": 0.6, "quicken": 0.75, "fall": 2 }
    }
  }
}
```

Two numbers in `every` are the shortest and the longest wait. Without `times` it goes on until the sound ends. `climb` raises each by so many semitones, `vary` (0.3) says how unlike they are, and `spread` (0) how far apart they stand from left to right. A list runs anew in every stroke, that of `level` and of the cuts too: only `pan` moves once over all of them, and `fall` makes each softer than the last. For any other move over them all make the row by itself, and play it as `recorded`. Two layers that strike together need the same `every`, `quicken`, `vary` and `spread`.

## How to read a kind

A line is a name, what it takes, in brackets what it is when you leave it out, and what its two ends mean. What moves also takes a list of up to 64 values, as in `[0.1, 0.9, 0.3]`, and goes through it while the layer lasts. So do `level`, `pan`, `lowCut` and `highCut`.

<!-- kinds: struck, rubbed, scattered, burst, blown, poured -->

## struck

One thing hits another, and rings: a knock, a clang, a click, a drum, a bell. It ends by itself.

- material, "wood", "metal", "glass", "stone", "skin", "plastic", "ceramic" or "ice" (wood): what is struck
- size, 0 to 1 (0.4): from a pin to a gate
- pitch, a note or 20 to 12000 Hz (its own): its lowest note, in place of the one its size gives
- hardness, 0 to 1 (0.6): of what hits it, from a hand to a hammer
- ring, 0 to 1 (0.5): from held still to free to ring
- hollow, 0 to 1 (0.2): from solid to a box or a barrel
- rattle, 0 to 1 (0): loose parts after the hit, from none to many
- bend, 0 to 1 (0): how far its pitch falls after the hit, from not at all to two octaves

## rubbed

Two things in contact that move: a scrape, a brush, a creak, a squeak, a saw. It goes on for its `seconds`.

- material, "wood", "metal", "glass", "stone", "skin", "plastic", "ceramic" or "ice" (wood): what it is made of
- size, 0 to 1 (0.5): from a pin to a gate
- speed, 0 to 1 (0.4), moves: from a creep to a swipe, and at 0 it stands still
- pressure, 0 to 1 (0.5), moves: from a touch to a lean
- roughness, 0 to 1 (0.5): from smooth to coarse
- stick, 0 to 1 (0.2), moves: from sliding to sticking and slipping, as a hinge does
- ring, 0 to 1 (0.4): from held still to free to ring

## scattered

Many small things: pebbles, coins, shards, drops, crackles, leaves. It goes on for its `seconds`.

- material, "wood", "metal", "glass", "stone", "skin", "plastic", "ceramic", "ice", "paper", "cloth", "leaves", "water" or "embers" (stone): what they are made of
- size, 0 to 1 (0.3): from dust to a fist
- density, 0 to 1 (0.5), moves: from one now and then to too many to count: some 10 a second at 0.3, 45 at 0.5
- on, "nothing", "wood", "metal", "glass", "stone", "skin", "plastic", "ceramic", "ice", "paper", "cloth", "leaves", "water" or "embers" (nothing): what they land on
- hardness, 0 to 1 (0.6): from a soft landing to a hard one
- ring, 0 to 1 (0.4): from held still to free to ring
- clumps, 0 to 1 (0.3): from evenly spread to all in bunches

## burst

Air is pushed at once: a pop, a clap, a shot, an explosion, thunder. It ends by itself.

- size, 0 to 1 (0.5): from a cap to a building
- hardness, 0 to 1 (0.6): from a thud to a crack
- rumble, 0 to 1 (0.3): what rolls on after it, from nothing to a long roll
- crackle, 0 to 1 (0.2): torn air and flying parts, from none to many
- distance, 0 to 1 (0.1): from here to far away

## blown

Air that moves: wind, a breath, a hiss, steam, a whoosh. It goes on for its `seconds`.

- speed, 0 to 1 (0.5), moves: from a breath of air to a storm
- pitch, a note or 30 to 12000 Hz (300), moves: of what it whistles in or blows past
- whistle, 0 to 1 (0.2), moves: from none to a howl
- brightness, 0 to 1 (0.5), moves: from dull to bright
- gust, 0 to 1 (0.4), moves: from steady to coming and going
- rush, 0 to 1 (0.3), moves: from a soft stream to a torn one

## poured

Water: a drip, a stream, a pour, bubbles, rain on a floor, surf. It goes on for its `seconds`.

- amount, 0 to 1 (0.4), moves: from a drip to a waterfall
- size, 0 to 1 (0.4), moves: of its bubbles, from fizz to a glug
- depth, 0 to 1 (0.5): from onto a hard floor to into deep water
- vessel, 0 to 1 (0), moves: from none to a bottle, and a move is one that fills
- splash, 0 to 1 (0.3), moves: from a smooth flow to one that breaks
- foam, 0 to 1 (0.2), moves: from clear water to foam

<!-- /kinds -->
