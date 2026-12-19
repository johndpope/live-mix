// The drums of a recording as plain data: which there are, how often each is
// struck, and which stroke of each a kit can be made of.

import { describe, expect, it } from 'vitest'

import { dullNoise, dying, laid, RATE, shaped, tone } from '../../__tests__/fixtures/made-audio'
import { type DrumHeard, type Playing, type StrokeHeard } from '../../playing/types'
import { drumsAlone, drumsCounted } from '../drums-heard'
import { hat, kick, snare } from './made-drums'

const stroke = (
  atSec: number,
  drums: readonly DrumHeard[],
  { rings = 0.2, sure = 0.9 } = {},
): StrokeHeard => ({
  ...{ atSec, endSec: atSec + rings, drums, sure },
  ...{ levelDb: 0, drumsDb: drums.map(() => 0) },
})

const playing = (over: Partial<Playing>): Playing => ({
  ...{ version: 1, kind: 'strokes', sure: 0.9, key: null },
  ...{ notes: [], chords: [], strokes: [], phrases: [], ...over },
})

const note = (atSec: number, endSec: number) => ({ atSec, endSec, note: 40, levelDb: 0, sure: 0.9 })

describe('the drums that are heard in a recording', () => {
  it('are counted by their kinds, the commonest first, with those that are struck together', () => {
    const strokes = [
      stroke(0, ['kick', 'hat']),
      stroke(0.5, ['hat']),
      stroke(1, ['snare', 'hat']),
      stroke(1.5, ['snare']),
      stroke(2, ['hat']),
    ]
    expect(drumsCounted(playing({ strokes }))).toEqual([
      { drum: 'hat', times: 4 },
      { drum: 'snare', times: 2 },
      { drum: 'kick', times: 1 },
    ])
    expect(drumsCounted(playing({}))).toEqual([])
  })

  it('are none where a bow bites into the string, and those that are struck beside the notes are', () => {
    const notes = [note(0, 9.6), note(10, 34), note(35, 42), note(43, 49)]
    const bites = notes.map(({ atSec }) => stroke(atSec + 0.02, ['kick', 'cymbal']))
    // It scratches now and then as well, while the note is held.
    const scratches = [1.9, 3.3, 7.4, 9.1].map((atSec) => stroke(atSec, ['hat']))
    const bowed = playing({ kind: 'line', notes, strokes: [...bites, ...scratches] })
    expect(drumsCounted(bowed)).toEqual([])
    // Short strokes of the bow bite as often as somebody plays a drum.
    const short = Array.from({ length: 16 }, (_, i) => note(1.5 * i, 1.5 * i + 1.4))
    const biting = short.map(({ atSec }) => stroke(atSec + 0.02, ['kick']))
    expect(drumsCounted(playing({ kind: 'line', notes: short, strokes: biting }))).toEqual([])
    const hats = Array.from({ length: 49 }, (_, i) => stroke(i + 0.5, ['hat']))
    const band = playing({ kind: 'line', notes, strokes: [...bites, ...hats] })
    expect(drumsCounted(band)).toEqual([
      { drum: 'hat', times: 49 },
      { drum: 'kick', times: 4 },
      { drum: 'cymbal', times: 4 },
    ])
  })
})

describe('the stroke of a drum that a kit is made of', () => {
  /** What is struck in a loop: its second, what it is told as there, and the drums that it is. */
  type Laid = readonly [atSec: number, told: readonly DrumHeard[], ...drums: Float32Array[]]

  /** The kit of a loop, where each stroke goes on until the next one. */
  function kitOf(laidOut: readonly Laid[], over: Partial<Playing> = {}, under?: Float32Array) {
    const seconds = (laidOut.at(-1)?.[0] ?? 0) + 0.4
    const mix = laid(seconds, [
      ...laidOut.flatMap(([atSec, , ...drums]) => drums.map((drum) => [atSec, drum] as const)),
      ...(under ? [[0, under] as const] : []),
    ])
    const strokes = laidOut.map(([atSec, told], i) =>
      stroke(atSec, told, { rings: (laidOut[i + 1]?.[0] ?? seconds) - atSec }),
    )
    return drumsAlone(playing({ strokes, ...over }), { mix, sampleRate: RATE })
  }

  it('is one that is that drum by itself, whatever its strokes are told as', () => {
    const kit = kitOf([
      [0.1, ['snare'], kick()],
      [0.5, ['kick', 'hat'], snare()],
      [0.9, ['hat'], kick(), hat()],
      [1.3, ['hat'], hat()],
    ])
    expect(kit).toEqual([
      { drum: 'kick', fromSec: 0.09, toSec: 0.5 },
      { drum: 'snare', fromSec: 0.49, toSec: 0.9 },
      { drum: 'hat', fromSec: 1.29, toSec: 1.7 },
    ])
  })

  it('is left out where a loop only ever strikes a drum with another one', () => {
    const kit = kitOf([
      [0.1, ['kick'], kick()],
      [0.5, ['kick', 'snare'], kick(), snare()],
      [0.9, ['kick'], kick()],
      [1.3, ['snare'], kick(), snare()],
    ])
    expect(kit.map(({ drum }) => drum)).toEqual(['kick'])
  })

  it('is the one that is let ring, the loudest and the clearest of the rest', () => {
    const quiet = kick().map((value) => 0.2 * value)
    const kit = kitOf([
      [0.1, ['kick'], quiet],
      [0.5, ['kick'], kick()],
      [0.6, ['hat'], hat()],
      [0.9, ['kick'], kick()],
      [1.3, ['kick', 'hat'], kick(), hat()],
    ])
    expect(kit.find(({ drum }) => drum === 'kick')?.fromSec).toBe(0.89)
  })

  it('is the one with the least of anything else in it, though another one is as loud or louder', () => {
    const first = (...laidOut: readonly Laid[]) => kitOf(laidOut)[0].fromSec
    const by = (gain: number, sound: Float32Array) => sound.map((value) => gain * value)
    const goesOn = tone(1, 700, [[1, 0.02]])
    // One that a hat is told with, one while a tone goes on, a snare over a kick, and one under a hat.
    expect(first([0.1, ['kick'], kick()], [0.5, ['kick', 'hat'], by(1.3, kick())])).toBe(0.09)
    expect(first([0.1, ['kick'], kick()], [0.5, ['tom'], goesOn], [0.9, ['kick'], kick()])).toBe(
      0.09,
    )
    expect(first([0.1, ['snare'], snare()], [0.5, ['snare'], snare(), by(0.2, kick())])).toBe(0.09)
    expect(first([0.1, ['snare'], snare()], [0.5, ['snare'], snare(), hat()])).toBe(0.09)
  })

  it('is one that nothing else begins in, though nobody told that from it', () => {
    /** A drum, and another one a tenth of a second later that is so loud. */
    const then = (first: Float32Array, second: Float32Array, gain = 1) =>
      laid(0.4, [
        [0, first],
        [0.1, second, gain],
      ])
    const soft = (sound: Float32Array) => sound.map((value) => 0.4 * value)
    const firstOf = (its: DrumHeard, both: Float32Array, alone: Float32Array) =>
      kitOf([
        [0.1, [its], both],
        [0.6, [its], alone],
      ]).map(({ drum, fromSec }) => `${drum} ${fromSec}`)
    // The softer one is taken, which would be the worse one if it were not for that.
    expect(firstOf('snare', then(snare(), kick()), soft(snare()))).toEqual(['snare 0.59'])
    expect(firstOf('hat', then(hat(), snare()), soft(hat()))).toEqual(['hat 0.59'])
    expect(firstOf('kick', then(kick(), hat()), soft(kick()))).toEqual(['kick 0.59'])
    // What is hardly heard beside it does no harm.
    expect(firstOf('kick', then(kick(), hat(), 0.05), soft(kick()))).toEqual(['kick 0.09'])
    // A kit has no such drum at all where there is no other.
    expect(kitOf([[0.1, ['snare'], then(snare(), kick())]])).toEqual([])
  })

  it('is a hat with no ring of a kick under it where there is one, however short that is', () => {
    const kit = kitOf([
      [0.1, ['kick'], kick(1.2)],
      [0.4, ['hat'], hat()],
      [0.9, ['snare'], snare(0.1)],
      [1.3, ['hat'], hat()],
      [1.38, ['kick'], kick(1.2)],
    ])
    expect(kit.find(({ drum }) => drum === 'hat')).toEqual({
      ...{ drum: 'hat', fromSec: 1.29, toSec: 1.38 },
    })
  })

  it('is no other drum of the kit as well, where it could be either', () => {
    // A skin with a short bright rattle, which is told as a snare and as a hat.
    const bright = laid(0.25, [
      [0, shaped(tone(0.25, 190, [[1, 0.2]]), dying(0.25))],
      [0, shaped(dullNoise(0.25, 0.4, 0.5, 7), dying(0.4))],
    ])
    expect(kitOf([[0.1, ['snare', 'hat'], bright]]).map(({ drum }) => drum)).toEqual(['snare'])
  })

  it('has no note in it where notes are played, and the tones of the drums are no notes', () => {
    const laidOut: readonly Laid[] = [
      [0.1, ['kick'], kick()],
      [0.5, ['snare'], snare()],
      [0.9, ['kick'], kick()],
    ]
    const drumsOf = (over: Partial<Playing>) => kitOf(laidOut, over).map(({ fromSec }) => fromSec)
    const notes = [note(0.1, 0.4), note(0.5, 0.9)]
    expect(drumsOf({ kind: 'line', sure: 0.5, notes })).toEqual([0.89])
    expect(drumsOf({ kind: 'line', sure: 0.4, notes })).toHaveLength(2)
    const chords = [{ atSec: 0, endSec: 0.8, symbol: 'Am', sure: 0.8 }]
    expect(drumsOf({ kind: 'chords', sure: 0.3, chords })).toEqual([0.89])
    expect(drumsOf({ kind: 'chords', sure: 0.2, chords })).toHaveLength(2)
  })
})
