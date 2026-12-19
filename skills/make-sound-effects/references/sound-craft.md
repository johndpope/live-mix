# What works for what

Which settings make rain, a lock, a cat or a bee.

Each line was made and measured, and nobody has listened. A name with a number is what a network that names sounds took it for, and how sure it was, from 0 to 1, mostly the mean of six takes. That is a hint and no judge.

## Begin from the bank

Most of what is hard to build is there, and `find_sounds` with `"kind": "recipe"` finds it, up to 40 at once with a `limit`. `crow-caw`, `frog`, `bees`, `crickets`, `heartbeat`, `rain-on-roof` and `cat-meow` were taken for what they are at 0.95 and more, `breathing` at 0.74 and `boil` at 0.59. Change one of them before you build your own.

## Water, fire and thunder

- **Rain is `poured`**, in small drops: `amount` 0.6, `size` 0.2, `depth` 0.15, `splash` 0.6 (rain 0.65). With a duller layer of it far away, and water `scattered` on leaves 8 dB softer, it was 0.90.
- **Water that is only `scattered` is no rain.** Sparse it was hands (0.71), denser it was crumpled paper (0.58).
- **One drop** is `poured` with `amount` 0 and less than 0.8 seconds.
- **Fire is `scattered` embers** at a `density` of 0.5, with `clumps` at 0.7 (crackle 0.49). At 0.7 they were fireworks (0.66).
- **Thunder is more than one `burst`.** One alone was an explosion (0.73).

## Steps, doors and metal

- **A run** is `walking` with a `pace` of 180 or more. The foot rolls from heel to toe in 0.07 s at 180, and lands flat at 250. In a step of your own the ball of the foot comes 9 dB softer than the heel (footsteps 0.22, and 0.15 at 3 dB).
- **Steps behind a door** have a hard sole: on wood, with a `highCut` from 1000 to 2100 as they come nearer (knock 0.93). With a soft one they were music (0.99).
- **A knock** is wood of `size` 0.78 with `hollow` at 0.65. Each is the same door: a `pitch` within 4 %, another `hardness`, `hollow` and `level` (0.98). The crack of the knuckles lies 14 dB under it (0.84). At 3 dB it was half a knock (0.48) and half something that bounces (0.41).
- **A door that shuts is wood and air** (knock 0.68). Metal that rings in it made a bell of it (0.61).
- **A bolt does not sing.** Metal parts `scattered` on metal for 0.03 s, with `ring` 0.1 and cuts at 1900 and 4300 Hz, over wood under 700 Hz, are gone in 0.03 s. Struck with a `pitch` it rang for 0.27 s and was glass (0.78).
- **What spins and comes to rest** keeps its note: `quicken` under 1 and `climb` 0. A coin with 0.2 was a frog (0.68). Its last stroke sits on the end of the whirr.
- **A place can hide it.** `door-knock` was a knock in a `small room` (0.87), and in a `corridor` music or a drum machine.

## Throats, wings and whistling

- **A call falls at its end.** A `voiced` one of `size` 0.17 and 0.7 seconds, with the `vowel` `["i", "e", "a", "o"]`, the `pitch` `[420, 560, 590, 570, 500]` and the `level` `[-14, 0, -1, -8]`, was a cat (0.80). Where it only rose it was less of one (0.45), and with "i" and "o" alone hardly one (0.22).
- **A roll in a call** is its `pitch` up and down by 4 % and its `level` by 8 dB, 25 times a second, in lists of 61 values. In the first half of 0.6 seconds it took a cat from 0.65 to 0.88.
- **Wings are one tone, uneven and bright**, as below (insect 0.98). With `strokes` at 0.8 they were a synthesizer (0.80), and with `air` at 0.5 an engine or nothing.
- **Breath is `voiced`** with `breath` 1, and with `roughness` and `wobble` at 0, as in `breathing`. With 0.1 of both it was less so (0.52 in place of 0.74), and air that is `blown` was no breath at all.
- **A whistled tune** is a sine between 1200 and 1800 Hz that glides from note to note, with its `level` 5 dB down between two (whistling 0.69). With `steps` it was a beep (0.69). Air `blown` around each note, its cuts 6 % beside it and 19 dB softer, and some over 2000 Hz made it 0.87.
- **Steam lies 12 dB under the whistle** of a kettle (whistle 0.82). At 2 dB it was fireworks first (0.86).
- **What creaks goes slowly**, with stalls in it: `iron-hinge` and `door-creak` have the numbers. Wood at a `speed` of 0.05 to 0.2 without a stall was a tool or a gear.
- **What trembles evenly is a machine.** Give `wobbleRate` and `flutterRate` a list, such as `[5, 7, 6]`.

## A stroke that stays too soft, or too dull

- Its peak comes long before it is loud. `{ "device": "saturator", "params": { "driveDb": 12, "toneDb": -5 } }` in its `effects` made `match-strike` 10 dB louder at the same peak, `finger-snap` 6 and `wood-knock` 5. `toneDb` keeps it from getting sharp.
- For grit add a layer: `scattered` stone of `size` 0.05 for 0.06 s, 12 dB softer, gave `door-knock` 10 dB more over 5000 Hz. No drive did.

## Take the best of six

The six of `iron-hinge` were a creak at 0.19 to 0.60, and those of `metal-clang` a clang at 0.09 to 0.75. So ask for six `variations` of what matters, and let the person choose. The first has the times that you wrote, and the others are up to 4 % quicker or slower. A `recorded` layer plays one by its name, such as `iron-hinge@1-2`. So what needs more than 16 layers is made of sounds.

Measure a last change beside what it replaces: the newer one is not always the better. And a bed of noise goes on under the small sounds in it, and does not come and go with them.

## A bee at the window

The bank has `bees` and a `fly`, and none that bumps into glass. All of six takes were an insect (0.99):

```json sound
{
  "title": "A bee at the window",
  "layers": {
    "wings": {
      "kind": "humming",
      "pitch": [225, 238, 220, 232],
      "strokes": 0,
      "roughness": 0.6,
      "brightness": 0.95,
      "air": 0,
      "wobble": 0.8,
      "body": 0,
      "lowCut": 300,
      "seconds": 4,
      "level": [-14, -3, -8, 0, -5, -2, -18],
      "pan": [-0.5, 0.3, 0, 0.4]
    },
    "glass": {
      "kind": "struck",
      "material": "glass",
      "hardness": 0.3,
      "ring": 0.1,
      "at": 1,
      "level": -14,
      "repeat": { "times": 4, "every": [0.3, 0.8] }
    }
  },
  "variations": 6
}
```
