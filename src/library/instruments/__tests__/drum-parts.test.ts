// Which drum a part of a recording is, asked of the part by itself. Each part
// is laid out of drums that are known, and told as this drum or that, as the
// strokes of a whole loop are: rightly, or with the name of another.

import { describe, expect, it } from 'vitest'

import {
  dullNoise,
  dying,
  laid,
  noise,
  RATE,
  shaped,
  thump,
  tick,
  tone,
} from '../../__tests__/fixtures/made-audio'
import { type DrumHeard } from '../../playing'
import { isDrum, KIT_DRUMS, partOf } from '../drum-parts'
import { clap, hat, kick, muffled, open, snare, sticks, tom } from './made-drums'

/** Where the part begins in every sound here, in seconds, and how long it is. */
const [AT, LONG] = [0.5, 0.25]

type Laid = readonly [atSec: number, sound: Float32Array, gain?: number]

/** The drums that a part of a sound can be, told as what is struck in it. */
const drumsIn = (told: readonly DrumHeard[], ...sounds: readonly Laid[]): readonly string[] =>
  drumsFor(LONG, told, ...sounds)

/** The same of a part that is so long, in seconds. */
function drumsFor(sec: number, told: readonly DrumHeard[], ...sounds: readonly Laid[]) {
  const mix = laid(1.5, sounds)
  const part = partOf({ mix, sampleRate: RATE }, { drums: told, atSec: AT, endSec: AT + sec })
  return KIT_DRUMS.filter((drum) => isDrum(drum, part))
}

describe('a part of a loop', () => {
  it('is the drum that is told, where that is struck in it by itself', () => {
    expect(drumsIn(['kick'], [AT, kick()])).toEqual(['kick'])
    expect(drumsIn(['snare'], [AT, snare()])).toEqual(['snare'])
    expect(drumsIn(['hat'], [AT, hat()])).toEqual(['hat'])
    expect(drumsIn(['open hat'], [AT, open()])).toEqual(['open hat'])
    expect(drumsIn(['cymbal'], [AT, open()])).toEqual(['cymbal'])
  })

  it('is a kick and no snare where its kick is told as one, and a snare that is told as a kick is one', () => {
    expect(drumsIn(['snare'], [AT, kick()])).toEqual(['kick'])
    expect(drumsIn(['hat'], [AT, kick()])).toEqual(['kick'])
    expect(drumsIn(['kick', 'hat'], [AT, snare()])).toEqual(['snare'])
  })

  it('is no hat where it is the end of a kick, whatever is told of it', () => {
    const ring = shaped(tone(1, 52, [[1, 0.8]]), dying(1.5))
    expect(drumsIn(['hat'], [0.3, ring])).toEqual([])
    // Nor is it one with a soft hat over it, which the ring of the kick is louder than.
    expect(drumsIn(['hat'], [0.3, ring], [AT, hat(), 0.05])).toEqual([])
  })

  it('is none of them where one is as loud in it as another', () => {
    expect(drumsIn(['kick', 'snare'], [AT, kick()], [AT, snare()])).toEqual([])
    expect(drumsIn(['kick', 'hat'], [AT, kick(), 0.5], [AT, hat(), 1.5])).toEqual([])
    expect(drumsIn(['snare'], [AT, kick(), 0.5], [AT, snare()])).toEqual([])
    expect(drumsIn(['snare'], [AT, kick(), 0.1], [AT, snare()])).toEqual(['snare'])
  })

  it('is none of them where it is over at once, or hardly louder than what goes on already', () => {
    expect(drumsFor(0.045, ['kick'], [AT, kick()])).toEqual([])
    expect(drumsFor(0.06, ['kick'], [AT, kick()])).toEqual(['kick'])
    const goesOn = tone(1.5, 700)
    expect(drumsIn(['kick'], [0, goesOn, 0.05], [AT, kick()])).toEqual([])
    expect(drumsIn(['kick'], [0, goesOn, 0.01], [AT, kick()])).toEqual(['kick'])
  })

  it('is no kick where it lies higher than one, though it is told as that', () => {
    const knock = (hz: number) => shaped(tone(0.25, hz, [[1, 0.8]]), dying(0.2))
    expect(drumsIn(['kick'], [AT, knock(140)])).toEqual([])
    expect(drumsIn(['kick'], [AT, knock(180)])).toEqual([])
  })

  it('is no kick where a cymbal that is struck with it rings on, though it is softer than the kick', () => {
    expect(drumsIn(['kick', 'hat'], [AT, kick()], [AT, open(1), 0.3])).toEqual([])
    expect(drumsIn(['kick', 'hat'], [AT, kick()], [AT, open(1), 0.15])).toEqual(['kick'])
  })

  it('is no kick where its lows were there before it, as where a tone goes on under a knock', () => {
    const goesOn = tone(1.5, 55, [[1, 0.5]])
    const knock = shaped(tone(0.25, 320, [[1, 0.6]]), dying(0.12))
    expect(drumsIn(['kick'], [0, goesOn], [AT, knock])).toEqual([])
    expect(drumsIn(['kick'], [0, goesOn, 0.1], [AT, kick()])).toEqual(['kick'])
  })

  it('is a kick over a low tone that goes on a little under a quarter as loud, and none over one that is louder', () => {
    const goesOn = (gain: number): Laid => [0, tone(1.5, 55, [[1, gain]])]
    expect(drumsIn(['kick'], goesOn(0.2), [AT, kick()])).toEqual(['kick'])
    expect(drumsIn(['kick'], goesOn(0.25), [AT, kick()])).toEqual([])
  })

  it('is a kick with the click of its beater, however bright that is, and none with a hat as loud over it', () => {
    expect(drumsIn(['kick', 'hat'], [AT, kick()], [AT, sticks(), 0.3])).toEqual(['kick'])
    expect(drumsIn(['kick', 'hat'], [AT, kick(), 0.5], [AT, hat(), 0.7])).toEqual([])
  })

  it('is no kick under hands that are clapped much louder, and one where they are softer', () => {
    // Under the hands it is told as a snare.
    expect(drumsIn(['snare'], [AT, kick()], [AT, clap(), 4])).toEqual([])
    expect(drumsIn(['kick'], [AT, kick()], [AT, clap(), 0.5])).toEqual(['kick'])
    expect(drumsIn(['snare'], [AT, kick()], [AT, clap(), 0.5])).toEqual(['kick'])
  })

  it('is no kick where a low note begins, and one where a kick rings on for as long', () => {
    const low = tone(1, 55, [
      [1, 0.4],
      [2, 0.15],
      [3, 0.09],
    ])
    expect(drumsIn(['kick'], [AT, shaped(low, dying(4))])).toEqual([])
    expect(drumsIn(['kick'], [AT, kick(2)])).toEqual(['kick'])
  })

  it('is no hat where a cymbal that was struck before is nearly as loud', () => {
    expect(drumsIn(['hat'], [0.3, open(1), 0.1], [AT, hat()])).toEqual([])
    expect(drumsIn(['hat'], [0.3, open(1), 0.03], [AT, hat()])).toEqual(['hat'])
    // Where a snare is told as well it can be the rattle of one, over a cymbal that is softer still.
    expect(drumsIn(['hat', 'snare'], [0.3, open(1), 0.03], [AT, hat()])).toEqual([])
    expect(drumsIn(['hat', 'snare'], [AT, hat()])).toEqual(['hat'])
  })

  it('is no hat where two sticks are struck, which are told as one for how high they are', () => {
    expect(drumsIn(['hat'], [AT, sticks()])).toEqual([])
  })

  it('is no hat where a hiss comes up and nothing is struck, and one where a cymbal blooms a little', () => {
    const backwards = hat(0.25).reverse()
    expect(drumsIn(['hat'], [AT, backwards])).toEqual([])
    expect(drumsIn(['open hat'], [AT, backwards])).toEqual([])
    const blooms = shaped(open(0.25), (at) => Math.min(1, 0.7 + 3 * at))
    expect(drumsIn(['cymbal'], [AT, blooms])).toEqual(['cymbal'])
  })

  it('is a shut hat where it is told as an open one and is over at once', () => {
    expect(drumsIn(['open hat'], [AT, hat()])).toEqual(['hat'])
    expect(drumsIn(['cymbal'], [AT, hat()])).toEqual([])
  })

  it('is a snare whose wires hiss where nothing else is told in it, and else a hat can be over it', () => {
    const skin = shaped(tone(0.25, 190), dying(0.25))
    // A noise with all heights in it is louder over 6 kHz than from 2 kHz up to there.
    const wires = tick(0.25, 0.5, 11)
    expect(drumsIn(['snare'], [AT, skin], [AT, wires])).toEqual(['snare'])
    expect(drumsIn(['snare', 'hat'], [AT, skin], [AT, wires])).toEqual([])
  })

  it('is a kick where a snare is told with it and nothing of one is in it', () => {
    expect(drumsIn(['kick', 'snare'], [AT, kick()])).toEqual(['kick'])
    // Two skins, of which the higher one is the louder, and no rattle over them.
    const skin = shaped(tone(0.25, 190, [[1, 0.75]]), dying(0.25))
    expect(drumsIn(['kick', 'snare'], [AT, thump(150, 52, 0.3, 0.012)], [AT, skin])).toEqual([])
  })

  it('is a kick with no highs of its own, over a soft hiss that goes on through the whole loop', () => {
    const deep = thump(150, 52, 0.3, 0.012)
    expect(drumsIn(['kick'], [0, noise(1.5, 0.005, 21)], [AT, deep])).toEqual(['kick'])
  })

  it('is a snare where most of its highs are taken away', () => {
    const wires = shaped(dullNoise(0.25, 0.6, 0.6, 7), dying(0.25))
    const dark = muffled(
      laid(0.25, [
        [0, shaped(tone(0.25, 190), dying(0.25))],
        [0, wires],
      ]),
    )
    expect(drumsIn(['snare'], [AT, dark, 2])).toEqual(['snare'])
  })

  it('is no snare where a stick is struck on the rim, and one where so high a tone rings on', () => {
    const struck = (rings: number): Float32Array =>
      laid(rings, [
        [
          0,
          shaped(
            tone(rings, 820, [
              [1, 0.3],
              [2.1, 0.15],
            ]),
            dying(rings),
          ),
        ],
        [0, shaped(dullNoise(rings, 0.6, 0.5, 7), dying(rings))],
      ])
    expect(drumsIn(['snare', 'hat'], [AT, struck(0.22)])).toEqual([])
    expect(drumsIn(['snare', 'hat'], [AT, struck(0.6)])).toEqual(['snare'])
  })

  it('is no snare where its rattle is much louder than its skin, or a little where it is told as another drum', () => {
    const wires = shaped(dullNoise(0.25, 0.4, 0.5, 7), dying(0.25))
    const withWires = (told: DrumHeard, gain: number) =>
      drumsIn([told], [AT, snare(), 0.5], [AT, wires, gain])
    expect(withWires('snare', 2)).toEqual([])
    expect(withWires('snare', 0.8)).toEqual(['snare'])
    expect(withWires('kick', 0.8)).toEqual([])
  })

  it('is no snare where a hand drum is struck under a shaker, whose tone is clearer', () => {
    const skin = shaped(
      tone(0.25, 210, [
        [1, 0.6],
        [1.6, 0.1],
      ]),
      dying(0.4),
    )
    const shaker = shaped(dullNoise(0.25, 0.6, 0.6, 7), dying(0.25))
    expect(drumsIn(['snare'], [AT, skin], [AT, shaker, 0.2])).toEqual([])
    expect(drumsIn(['snare'], [AT, skin, 0.3], [AT, shaker])).toEqual(['snare'])
  })

  it('is no snare where all that is over its skin is a click, as when a hand is on it', () => {
    const skin = shaped(tone(0.2, 190), dying(0.2))
    const thud = shaped(dullNoise(0.2, 0.9, 0.3, 9), dying(0.2))
    expect(drumsIn(['snare'], [AT, skin], [AT, thud], [AT, tick(0.02, 0.4, 5)])).toEqual([])
  })

  it('is no snare where a knock is over at once, though something rattles on over it', () => {
    const knock = (rings: number) =>
      shaped(
        tone(0.25, 420, [
          [1, 0.5],
          [1.7, 0.2],
        ]),
        dying(rings),
      )
    const shaker = tick(0.4, 0.12, 7)
    expect(drumsIn(['snare'], [AT, knock(0.11)], [AT, shaker])).toEqual([])
    expect(drumsFor(0.1, ['snare'], [AT, knock(0.06)], [AT, shaker])).toEqual([])
    expect(drumsIn(['snare'], [AT, knock(0.3)], [AT, shaker])).toEqual(['snare'])
  })

  it('is a snare where only its skin is over at once, as one that is struck dry, and its wires go on', () => {
    const skin = (hz: number) => shaped(tone(0.25, hz, [[1, 0.5]]), dying(0.12))
    const wires = tick(0.4, 0.12, 7)
    expect(drumsIn(['snare'], [AT, skin(190)], [AT, wires])).toEqual(['snare'])
    // What lies higher is a knock, and with a hat over it nobody knows whose the rattle is.
    expect(drumsIn(['snare'], [AT, skin(330)], [AT, wires])).toEqual([])
    expect(drumsIn(['snare', 'hat'], [AT, skin(190)], [AT, wires])).toEqual([])
    // It lies under 250 Hz, and what is heard under 150 Hz makes it no lower.
    expect(drumsIn(['snare'], [AT, skin(245)], [AT, wires])).toEqual(['snare'])
    expect(drumsIn(['snare'], [AT, skin(250)], [AT, wires])).toEqual([])
    expect(drumsIn(['snare'], [AT, skin(248)], [AT, skin(120), 0.3], [AT, wires])).toEqual([])
    // Nor is it one where nothing goes on.
    expect(drumsIn(['snare'], [AT, skin(190)], [AT, shaped(wires, dying(0.12))])).toEqual([])
  })

  it('is no snare where so short a skin is a knock, and what goes on over it are no wires', () => {
    const knock = shaped(tone(0.25, 190, [[1, 0.5]]), dying(0.12))
    const wires = tick(0.4, 0.12, 7)
    const goesOn = (...sounds: readonly Laid[]) => drumsIn(['snare'], [AT, knock], ...sounds)
    // A shaker that is far softer than the knock.
    expect(goesOn([AT, wires, 0.35])).toEqual(['snare'])
    expect(goesOn([AT, wires, 0.3])).toEqual([])
    // The noise of a room, which was there before it. Wires that are hardly louder are not told from that.
    expect(goesOn([0, noise(1.5, 0.03, 21)])).toEqual([])
    expect(goesOn([0, noise(1.5, 0.01, 21)], [AT, wires])).toEqual(['snare'])
    expect(goesOn([0, noise(1.5, 0.02, 21)], [AT, wires])).toEqual([])
    /** What rattles around 5 kHz: the nearer its share is to 1, the less of it lies under 2 kHz. */
    const jingles = (share: number): Float32Array => {
      const high = tone(0.4, 5000, [[1, 1]])
      const rattle = dullNoise(0.4, share, 0.2, 7).map((value, i) => value * high[i])
      return shaped(rattle, dying(0.6))
    }
    expect(goesOn([AT, jingles(0.98)])).toEqual(['snare'])
    expect(goesOn([AT, jingles(0.99)])).toEqual([])
    // With a hat told in it as well nobody knows whose they are.
    expect(drumsIn(['snare', 'hat'], [AT, knock], [AT, jingles(0.98)])).toEqual([])
  })

  it('is none of them where a tom is told, whatever is struck in it', () => {
    expect(drumsIn(['tom'], [AT, tom()])).toEqual([])
    expect(drumsIn(['tom'], [AT, kick()])).toEqual([])
    expect(drumsIn(['tom'], [AT, snare()])).toEqual([])
  })

  it('at the very start of a recording has nothing before it', () => {
    const mix = kick()
    const part = partOf({ mix, sampleRate: RATE }, { drums: ['kick'], atSec: 0, endSec: 0.3 })
    expect(KIT_DRUMS.filter((drum) => isDrum(drum, part))).toEqual(['kick'])
  })
})
