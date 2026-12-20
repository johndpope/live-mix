// Which stroke of a loop is surely its snare. A clap, a wood block or a hand drum
// can have the figures of one, so what tells it is the rest of the loop.

import { describe, expect, it } from 'vitest'

import { dying, laid, RATE, shaped, tick, tone } from '../../__tests__/fixtures/made-audio'
import { type DrumHeard, type Playing } from '../../playing/types'
import { drumsAlone, type FoundDrum } from '../drums-heard'
import { type Beat } from '../sure-snare'
import { clap, hat, kick, snare, tom } from './made-drums'

/** A sixteenth at 120 beats a minute, in seconds. */
const STEP = 0.125
const AT_120: Beat = { tempo: 120 }

/** So many decibels softer. */
const softer = (sound: Float32Array, byDb: number): Float32Array =>
  sound.map((value) => value * 10 ** (-byDb / 20))

/** What is struck on a step of a loop: what it is told as there, and how it sounds. */
type Hit = readonly [step: number, told: DrumHeard, sound: Float32Array]

const kicksOn = (...steps: readonly number[]): Hit[] => steps.map((step) => [step, 'kick', kick()])
const hatsOn = (...steps: readonly number[]): Hit[] => steps.map((step) => [step, 'hat', hat()])
const snaresOn = (steps: readonly number[], byDb = 0): Hit[] =>
  steps.map((step) => [step, 'snare', softer(snare(), byDb)])

/** From which step a note is told to sound, and until which. */
type Sounding = readonly [from: number, until: number]

/** The kit that comes of a loop of so many bars. */
function kitOf(
  bars: number,
  hits: readonly Hit[],
  beat?: Beat,
  notes: readonly Sounding[] = [],
): readonly FoundDrum[] {
  const seconds = 16 * STEP * bars
  const inOrder = [...hits].sort(([a], [b]) => a - b)
  const mix = laid(
    seconds,
    inOrder.map(([step, , sound]) => [step * STEP, sound] as const),
  )
  const strokes = inOrder.map(([step, told], i) => ({
    ...{ atSec: step * STEP, endSec: (inOrder[i + 1]?.[0] ?? 16 * bars) * STEP },
    ...{ drums: [told], drumsDb: [0], levelDb: 0, sure: 0.9 },
  }))
  const playing: Playing = {
    ...{ version: 1, kind: notes.length > 0 ? 'line' : 'strokes', sure: 0.9, key: null },
    ...{ chords: [], phrases: [], strokes },
    notes: notes.map(([from, until]) => ({
      ...{ atSec: from * STEP, endSec: until * STEP, note: 40, levelDb: 0, sure: 0.9 },
    })),
  }
  return drumsAlone(playing, { mix, sampleRate: RATE }, beat)
}

/** Where its snare is struck, in steps. Undefined where it has none. */
function snareOf(...loop: Parameters<typeof kitOf>): number | undefined {
  const its = kitOf(...loop).find(({ drum }) => drum === 'snare')
  return its && Math.round(its.fromSec / STEP)
}

describe('the snare of a kit that comes of a loop', () => {
  const bar = [...kicksOn(0, 8), ...hatsOn(2, 6, 10, 14)]

  it('is one of its loudest strokes, and comes again half a bar further on', () => {
    expect(snareOf(1, [...bar, ...snaresOn([4, 12])], AT_120)).toBe(4)
    // As soft as a shaker is, or a hand drum under the others, it can be anything that rattles.
    expect(snareOf(1, [...bar, ...snaresOn([4, 12], 14)], AT_120)).toBeUndefined()
    // What sounds like it once in the loop can be anything as well.
    expect(snareOf(1, [...bar, ...snaresOn([4])], AT_120)).toBeUndefined()
  })

  it('can be struck dry, so that its skin is over while its wires go on, and has to come again all the same', () => {
    const dry = laid(0.4, [
      [0, shaped(tone(0.25, 190, [[1, 0.5]]), dying(0.12))],
      [0, tick(0.4, 0.12, 7)],
    ])
    const dryOn = (...steps: readonly number[]): Hit[] => steps.map((step) => [step, 'snare', dry])
    expect(snareOf(1, [...bar, ...dryOn(4, 12)], AT_120)).toBe(4)
    expect(snareOf(1, [...bar, ...dryOn(4)], AT_120)).toBeUndefined()
  })

  it('is not held to that in a recording that is no loop, where each drum can be struck once', () => {
    expect(snareOf(1, [...bar, ...snaresOn([4])])).toBe(4)
    expect(snareOf(1, [...bar, ...snaresOn([4], 14)])).toBe(4)
  })

  it('is not held to that where one drum is struck after another, however evenly, since nobody plays a beat there', () => {
    // Each once, and each a few times with a single snare. A name can give such a take a tempo.
    const once = [...kicksOn(2), ...snaresOn([8]), ...hatsOn(16)]
    const few = [...kicksOn(0, 4, 8), ...snaresOn([12]), ...hatsOn(16, 20, 24)]
    for (const beat of [{}, AT_120]) {
      expect(snareOf(2, once, beat)).toBe(8)
      expect(snareOf(2, few, beat)).toBe(12)
      // Far softer than the kick it is the snare of the set all the same.
      expect(snareOf(2, [...kicksOn(2), ...snaresOn([8], 12), ...hatsOn(16)], beat)).toBe(8)
      // A shut hat and an open one begin alike, and are two drums.
      const hats: Hit[] = [...hatsOn(12), [16, 'tom', tom(0.3)], [20, 'open hat', hat()]]
      expect(snareOf(2, [...kicksOn(2), ...snaresOn([8]), ...hats], beat)).toBe(8)
      // So are a kick and a low tom that is told as one.
      const low: Hit = [24, 'kick', softer(kick(), 6)]
      expect(snareOf(2, [...once, low], beat)).toBe(8)
      // Where the kick comes back after it, somebody plays.
      expect(snareOf(2, [...once, ...kicksOn(24)], beat)).toBeUndefined()
    }
  })

  it('is not held to that where somebody goes round the drums of a set more than once', () => {
    const [lower, higher]: Hit[] = [
      [12, 'tom', tom(0.3)],
      [12, 'hat', hat()],
    ]
    /** The same drums once more, so many steps apart, each a little softer in every round. */
    const roundsOf = (apart: number, rounds: number, ...drums: readonly Hit[]): Hit[] =>
      Array.from({ length: rounds }, (_, round) =>
        drums.map(([, told, sound], i): Hit => {
          const step = (round * drums.length + i) * apart
          return [step, told, softer(sound, 2 * round)]
        }),
      ).flat()
    const set = [...kicksOn(0), ...snaresOn([4], 9), lower, higher]
    for (const beat of [{}, AT_120]) {
      expect(snareOf(2, roundsOf(4, 2, ...set), beat)).toBe(4)
      expect(snareOf(3, roundsOf(4, 3, ...set), beat)).toBe(4)
      // It is the same drum again by what it is told as, however softly it is struck, or by its sound.
      const others: Hit[] = [
        [20, 'snare', softer(snare(), 22)],
        [20, 'percussion', softer(snare(), 9)],
      ]
      for (const other of others) {
        const its = roundsOf(4, 2, ...set).map((hit) => (hit[0] === 20 ? other : hit))
        expect(snareOf(2, its, beat)).toBe(4)
      }
      // One round and a part of the next can be a beat.
      expect(snareOf(2, roundsOf(4, 2, ...set).slice(0, 7), beat)).toBeUndefined()
      // With an eighth of a second to each of them, somebody plays.
      expect(snareOf(1, roundsOf(1, 2, ...set), beat)).toBeUndefined()
      // So somebody does where two drums go to and fro,
      expect(snareOf(2, roundsOf(4, 4, ...set.slice(0, 2)), beat)).toBeUndefined()
      // where one of them comes twice in a round,
      expect(snareOf(3, roundsOf(4, 2, ...set, ...kicksOn(0)), beat)).toBeUndefined()
      // and where the second round goes another way.
      const back = roundsOf(4, 2, ...set)
      const [a, b] = [back[5], back[6]]
      const turned: Hit[] = [...back.slice(0, 5), [a[0], b[1], b[2]], [b[0], a[1], a[2]], back[7]]
      expect(snareOf(2, turned, beat)).toBeUndefined()
    }
  })

  it('can stand anywhere in the bar, since some loops do not begin on the one', () => {
    const late = [...kicksOn(3, 11), ...hatsOn(1, 5, 9, 13)]
    expect(snareOf(1, [...late, ...snaresOn([7, 15])], AT_120)).toBe(7)
    // Played half as fast as it is counted it comes once a bar.
    const slow = [...kicksOn(0, 16), ...hatsOn(4, 12, 20, 28)]
    expect(snareOf(2, [...slow, ...snaresOn([8, 24])], AT_120)).toBe(8)
  })

  it('comes again at a quarter of the places half a bar apart at least', () => {
    const four = [0, 16, 32, 48].flatMap((from) => [
      ...kicksOn(from, from + 8),
      ...hatsOn(from + 2, from + 14),
    ])
    // Seven more places are half a bar apart in four bars.
    expect(snareOf(4, [...four, ...snaresOn([4, 12])], AT_120)).toBeUndefined()
    expect(snareOf(4, [...four, ...snaresOn([4, 12, 36])], AT_120)).toBe(4)
    // Once in two bars is a quarter of the bars, and not of these places.
    expect(snareOf(4, [...four, ...snaresOn([4, 36])], AT_120)).toBeUndefined()
    // Where it comes between them it does not count.
    expect(snareOf(4, [...four, ...snaresOn([4, 27, 37, 58])], AT_120)).toBeUndefined()
  })

  it('comes again where a hand is a little late, and not a sixteenth later or half of one', () => {
    // A step is an eighth of a second, so this is 30 ms, and that is 60 ms.
    expect(snareOf(1, [...bar, ...snaresOn([4, 12.24])], AT_120)).toBe(4)
    expect(snareOf(1, [...bar, ...snaresOn([4, 12.48])], AT_120)).toBeUndefined()
  })

  it('comes again where a kick is struck with it, and not where another drum is', () => {
    const both = laid(0.3, [
      [0, kick()],
      [0, snare()],
    ])
    expect(snareOf(1, [...bar, ...snaresOn([4]), [12, 'snare', both]], AT_120)).toBe(4)
    // Hands that are as loud as it.
    const hands = softer(clap(), -6)
    expect(
      snareOf(1, [...bar, ...snaresOn([4]), [12, 'percussion', hands]], AT_120),
    ).toBeUndefined()
  })

  it('comes again a bar further on in any metre, since a loop that is halved ends in bars', () => {
    /** Four bars of so many steps, with a snare on one of them. The length is in bars of sixteen. */
    const fourOf = (steps: number, on: number, { byDb = 0, bars = [0, 1, 2, 3] } = {}) =>
      snareOf(
        (4 * steps) / 16,
        [
          ...[0, 1, 2, 3].flatMap((bar) => [
            ...kicksOn(bar * steps),
            ...hatsOn(bar * steps + 2, bar * steps + 6),
          ]),
          ...snaresOn(
            bars.map((bar) => bar * steps + on),
            byDb,
          ),
        ],
        AT_120,
      )
    // Three quarters, five quarters and seven eighths.
    expect(fourOf(12, 8)).toBe(8)
    expect(fourOf(20, 12)).toBe(12)
    expect(fourOf(14, 8)).toBe(8)
    // A softer one comes at half of the places at least where it comes in each bar of three or seven.
    expect(fourOf(12, 8, { byDb: 2.5 })).toBe(8)
    expect(fourOf(14, 8, { byDb: 2.5 })).toBe(8)
    expect(fourOf(12, 8, { bars: [0] })).toBeUndefined()
  })

  it('comes again where the tempo is a little off, or where something rings on after the last bar', () => {
    const bars = [0, 16, 32, 48, 64, 80, 96, 112]
    const eight = bars.flatMap((from) => [
      ...kicksOn(from, from + 8),
      ...hatsOn(from + 2, from + 14),
      ...snaresOn([from + 4, from + 12], 2.5),
    ])
    expect(snareOf(8, eight, AT_120)).toBeDefined()
    // From here on a place by the tempo is further off after four seconds than a stroke may be.
    expect(snareOf(8, eight, { tempo: 121.2 })).toBeDefined()
    expect(snareOf(8.3, eight, AT_120)).toBeDefined()
    expect(snareOf(1.15, [...bar, ...snaresOn([4, 12])], AT_120)).toBe(4)
    // A bar that is counted half as fast as it is played has its two snares all the same.
    expect(snareOf(1, [...bar, ...snaresOn([4, 12])], { tempo: 60 })).toBe(4)
  })

  it('comes again at half of them where it is a little softer', () => {
    const two = [...bar, ...kicksOn(16, 24), ...hatsOn(18, 22, 26, 30)]
    // It is 4.5 dB under the kick as it is, and three more places are half a bar apart in two bars.
    expect(snareOf(2, [...two, ...snaresOn([4, 12])], AT_120)).toBe(4)
    expect(snareOf(2, [...two, ...snaresOn([4, 12], 2.5)], AT_120)).toBeUndefined()
    expect(snareOf(2, [...two, ...snaresOn([4, 12, 20], 2.5)], AT_120)).toBe(4)
    expect(snareOf(2, [...two, ...snaresOn([4, 12, 20, 28], 4.5)], AT_120)).toBeUndefined()
    // Of three places its own is none, and it stands at one of the two that are left.
    expect(snareOf(1.5, [...bar, ...snaresOn([4, 12], 2.5)], AT_120)).toBe(4)
  })

  it('comes again as loud as it was, and not as a ghost of it', () => {
    const ghosts = [...bar, ...snaresOn([4]), ...snaresOn([12], 12)]
    expect(snareOf(1, ghosts, AT_120)).toBeUndefined()
    const alike = [...bar, ...snaresOn([4]), ...snaresOn([12], 5)]
    expect(snareOf(1, alike, AT_120)).toBe(4)
  })

  it('comes again anywhere where nobody knows how fast the loop is', () => {
    expect(snareOf(1, [...bar, ...snaresOn([4, 13])], {})).toBe(4)
    expect(snareOf(1, [...bar, ...snaresOn([4])], {})).toBeUndefined()
    expect(snareOf(1, [...bar, ...snaresOn([4, 13], 14)], {})).toBeUndefined()
  })

  it('comes again under a note as well, where no stroke is taken from', () => {
    const loop = [...bar, ...snaresOn([4, 12])]
    expect(snareOf(1, loop, AT_120, [[11, 13]])).toBe(4)
    expect(snareOf(1, loop, AT_120, [[3, 13]])).toBeUndefined()
  })

  it('leaves the other drums of the kit as they are', () => {
    const drumsOf = (...loop: Parameters<typeof kitOf>) => kitOf(...loop).map(({ drum }) => drum)
    expect(drumsOf(1, [...bar, ...snaresOn([4])])).toEqual(['kick', 'snare', 'hat'])
    expect(drumsOf(1, [...bar, ...snaresOn([4])], AT_120)).toEqual(['kick', 'hat'])
  })
})
