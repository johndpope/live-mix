// What becomes of the conditions an SFZ file puts on the note itself: chance is
// turned into takes in turn, and a fade between layers of velocities or keys
// into a place where the one ends and the other starts. A zone map has both.

import { describe, expect, it } from 'vitest'

import { parseSfz } from '../sfz'
import { type Zone, type ZoneMap } from '../zone-map'

/** The zones that cover a key at a velocity, takes of every turn among them. */
const covering = ({ zones }: ZoneMap, key: number, velocity: number): Zone[] =>
  zones.filter(
    (zone) =>
      (zone.loKey ?? zone.rootKey) <= key &&
      (zone.hiKey ?? zone.rootKey) >= key &&
      (zone.loVel ?? 0) <= velocity &&
      (zone.hiVel ?? 127) >= velocity,
  )

/**
 * What a key plays each time it is struck, as a device takes the turns of a
 * map: every group counts its own notes, as far as the longest of its zones
 * here asks, and where none of them has the place whose turn it is, the lowest
 * one plays. A zone in no group always plays.
 */
function strikes(map: ZoneMap, key: number, velocity: number, times: number): string[][] {
  const zones = covering(map, key, velocity)
  return Array.from({ length: times }, (_, strike) =>
    zones
      .filter(({ roundRobin: robin }) => {
        if (!robin) return true
        const group = zones.flatMap(({ roundRobin: other }) =>
          other?.group === robin.group ? [other] : [],
        )
        const places = group.map(({ position }) => position)
        const turn = (strike % Math.max(...group.map(({ length }) => length ?? 1))) + 1
        return robin.position === (places.includes(turn) ? turn : Math.min(...places))
      })
      .map(({ sample }) => sample),
  )
}

const LAYERS = [
  ['soft', 'lovel=0 hivel=49'],
  ['medium', 'lovel=50 hivel=99'],
  ['hard', 'lovel=100 hivel=127'],
]
const MICROPHONES = ['close', 'room']

describe('random takes', () => {
  /** A snare: four takes by chance in each of three layers, all of it on two microphones. */
  const snare = [
    '<control> default_path=Snare/',
    '<global> key=38 ampeg_release=0.2 loop_mode=no_loop',
    ...MICROPHONES.flatMap((microphone) => [
      `<master> volume=${microphone === 'room' ? -6 : 0}`,
      ...LAYERS.flatMap(([layer, velocities]) => [
        `<group> ${velocities}`,
        `<region> sample=${layer}_1_${microphone}.wav hirand=0.25`,
        `<region> sample=${layer}_2_${microphone}.wav lorand=0.25 hirand=0.5`,
        `<region> sample=${layer}_3_${microphone}.wav lorand=0.5 hirand=0.75`,
        `<region> sample=${layer}_4_${microphone}.wav lorand=0.75`,
      ]),
    ]),
  ].join('\n')

  it('take turns in the order of their ranges, each with both its microphones', () => {
    const { map, unsupported, warnings } = parseSfz(snare)
    expect(map.zones).toHaveLength(24)
    for (const [layer, velocity] of [
      ['soft', 30],
      ['medium', 50],
      ['hard', 127],
    ] as const) {
      expect(strikes(map, 38, velocity, 5)).toEqual(
        [1, 2, 3, 4, 1].map((take) =>
          MICROPHONES.map((microphone) => `Snare/${layer}_${take}_${microphone}.wav`),
        ),
      )
    }
    expect(unsupported).toEqual([])
    expect(warnings).toEqual([])
  })

  it('take every turn with each place of a sequence, and none of the turns is empty', () => {
    const both = [
      '<control> default_path=Snare/',
      '<global> key=38 seq_length=2',
      ...MICROPHONES.flatMap((microphone) => [
        '<master>',
        ...LAYERS.flatMap(([layer, velocities]) =>
          ['left', 'right'].flatMap((hand, i) => [
            `<group> ${velocities} seq_position=${i + 1}`,
            ...[0, 1, 2, 3].map(
              (take) =>
                `<region> sample=${layer}_${hand}_${take}_${microphone}.wav lorand=${take / 4} hirand=${(take + 1) / 4}`,
            ),
          ]),
        ),
      ]),
    ].join('\n')
    const { map, unsupported, warnings } = parseSfz(both)
    expect(map.zones).toHaveLength(48)
    for (const velocity of [1, 60, 110]) {
      const round = strikes(map, 38, velocity, 8)
      // Each strike is one take of one hand, on both microphones.
      const takes = round.map((played) => {
        expect(played).toHaveLength(2)
        const [close, room] = played
        expect(room).toBe(close.replace('close', 'room'))
        return close
      })
      expect(new Set(takes).size).toBe(8)
      // The hands still go to and fro.
      expect(takes.map((take) => take.split('_')[1])).toEqual(
        Array.from({ length: 8 }, (_, i) => (i % 2 === 0 ? 'left' : 'right')),
      )
      expect(strikes(map, 38, velocity, 16).slice(8)).toEqual(round)
    }
    expect(unsupported).toEqual([])
    expect(warnings).toEqual([])
  })

  it('have as many turns as there are, where the places of a sequence have different takes', () => {
    const { map } = parseSfz(`
      <global> key=40 seq_length=2
      <group> seq_position=1
      <region> sample=a1.wav hirand=0.5
      <region> sample=a2.wav lorand=0.5
      <group> seq_position=2
      <region> sample=b.wav
    `)
    const round = strikes(map, 40, 100, 3)
    expect(round.map((played) => played.length)).toEqual([1, 1, 1])
    expect(round.flat().sort()).toEqual(['a1.wav', 'a2.wav', 'b.wav'])
  })

  it('may be said by controller 135, in either of its units, and by 137 for two in turn', () => {
    const turns = (one: string, other: string) =>
      strikes(
        parseSfz(`
          <global> key=40
          <region> sample=one.wav ${one}
          <region> sample=other.wav ${other}
        `).map,
        40,
        100,
        3,
      )
    const inTurn = [['one.wav'], ['other.wav'], ['one.wav']]
    expect(turns('locc135=0 hicc135=63', 'locc135=64 hicc135=127')).toEqual(inTurn)
    expect(turns('locc135=0 hicc135=0', 'locc135=1')).toEqual(inTurn)
    expect(turns('hihdcc135=0.5', 'lohdcc135=0.5')).toEqual(inTurn)
    expect(turns('hicc137=63', 'locc137=64')).toEqual(inTurn)
  })

  it('take turns within each of two strokes that 137 takes to and fro', () => {
    const { map, unsupported, warnings } = parseSfz(`
      <global> key=40
      <group> hicc137=63
      <region> sample=up1.wav hirand=0.25
      <region> sample=up2.wav lorand=0.25
      <group> locc137=64
      <region> sample=down1.wav hirand=0.25
      <region> sample=down2.wav lorand=0.25
      <group> locc137=1 hicc137=126
      <region> sample=between.wav
    `)
    const round = strikes(map, 40, 100, 4)
    expect(round.map((played) => played.map((name) => name.replace(/\d\.wav/, '')))).toEqual([
      ['up'],
      ['down'],
      ['up'],
      ['down'],
    ])
    expect(new Set(round.flat()).size).toBe(4)
    expect(unsupported).toEqual([])
    expect(warnings).toEqual(['1 region that never plays was left out.'])
  })

  it('go to and fro by 137 at every strike, however long the sequence of each stroke is', () => {
    for (const length of [2, 3]) {
      const places = Array.from({ length }, (_, i) => i + 1)
      const { map } = parseSfz(
        [
          `<global> key=40 seq_length=${length}`,
          '<group> hicc137=63',
          ...places.map((place) => `<region> sample=up${place}.wav seq_position=${place}`),
          '<group> locc137=64',
          ...places.map((place) => `<region> sample=down${place}.wav seq_position=${place}`),
        ].join('\n'),
      )
      const round = strikes(map, 40, 100, 2 * length).flat()
      expect(round.map((name) => name.replace(/\d\.wav/, ''))).toEqual(
        places.flatMap(() => ['up', 'down']),
      )
      expect(new Set(round).size).toBe(2 * length)
    }
  })

  it('go on beside each other where two sequences are of different lengths', () => {
    const { map } = parseSfz(`
      <global> key=40
      <group> seq_length=2
      <region> sample=body1.wav
      <region> sample=body2.wav seq_position=2
      <group> seq_length=3
      <region> sample=noise1.wav
      <region> sample=noise2.wav seq_position=2
      <region> sample=noise3.wav seq_position=3
    `)
    expect(strikes(map, 40, 100, 6)).toEqual(
      Array.from({ length: 6 }, (_, i) => [`body${(i % 2) + 1}.wav`, `noise${(i % 3) + 1}.wav`]),
    )
  })

  it('take turns where their ranges are a little too wide for each other', () => {
    const { map } = parseSfz(`
      <global> key=40
      <region> sample=1.wav lorand=0 hirand=0.34
      <region> sample=2.wav lorand=0.33 hirand=0.67
      <region> sample=3.wav lorand=0.66 hirand=1
    `)
    expect(strikes(map, 40, 100, 4)).toEqual([['1.wav'], ['2.wav'], ['3.wav'], ['1.wav']])
  })

  it('stay with their own layer where the ranges of both are a hundredth too wide or too narrow', () => {
    for (const [slip, strings, breaths] of [
      [0.01, 7, 8],
      [-0.01, 4, 5],
    ]) {
      const layer = (name: string, takes: number) => {
        const change = (take: number) => Math.round((100 * take) / takes) / 100
        return Array.from(
          { length: takes },
          (_, i) =>
            `<region> sample=${name}${i + 1}.wav lorand=${change(i)} hirand=${i + 1 < takes ? change(i + 1) + slip : 1}`,
        )
      }
      const { map } = parseSfz(
        ['<global> key=40', ...layer('string', strings), ...layer('breath', breaths)].join('\n'),
      )
      expect(strikes(map, 40, 100, 56)).toEqual(
        Array.from({ length: 56 }, (_, i) => [
          `string${(i % strings) + 1}.wav`,
          `breath${(i % breaths) + 1}.wav`,
        ]),
      )
    }
  })

  it('stay with their own layer where another has as many, written to more digits', () => {
    const { map } = parseSfz(`
      <global> key=40
      <group>
      <region> sample=body1.wav hirand=0.33
      <region> sample=body2.wav lorand=0.33 hirand=0.67
      <region> sample=body3.wav lorand=0.67
      // A noise that only hard strikes have.
      <group> lovel=100
      <region> sample=noise1.wav hirand=0.333
      <region> sample=noise2.wav lorand=0.333 hirand=0.667
      <region> sample=noise3.wav lorand=0.667
    `)
    expect(strikes(map, 40, 99, 3)).toEqual([['body1.wav'], ['body2.wav'], ['body3.wav']])
    expect(strikes(map, 40, 100, 3)).toEqual([
      ['body1.wav', 'noise1.wav'],
      ['body2.wav', 'noise2.wav'],
      ['body3.wav', 'noise3.wav'],
    ])
  })

  it('have turns of their own where another layer has a different number of takes, or other ranges', () => {
    // Where the takes of two layers change, from 0 to 1.
    for (const [string, breath] of [
      [[0.5], [0.3, 0.6]],
      [[0.6], [0.33, 0.67]],
      [[0.32], [0.33, 0.67]],
      [[0.9], [0.65, 0.91]],
      [
        [0.2, 0.6],
        [0.4, 0.8],
      ],
      [
        [0.1, 0.5],
        [0.25, 0.5, 0.75],
      ],
    ]) {
      const layer = (name: string, changes: readonly number[]) => [
        '<group>',
        ...[0, ...changes].map(
          (low, i) =>
            `<region> sample=${name}${i + 1}.wav lorand=${low} hirand=${changes.at(i) ?? 1}`,
        ),
      ]
      const { map } = parseSfz(
        ['<global> key=40', ...layer('string', string), ...layer('breath', breath)].join('\n'),
      )
      expect(strikes(map, 40, 100, 12)).toEqual(
        Array.from({ length: 12 }, (_, i) => [
          `string${(i % (string.length + 1)) + 1}.wav`,
          `breath${(i % (breath.length + 1)) + 1}.wav`,
        ]),
      )
    }
  })

  it('stay with the takes of their own layer where one of them waits for something', () => {
    // A layer without its first take, beside one that has all of its own.
    const first = parseSfz(`
      <global> key=40
      <group>
      <region> sample=string1.wav hirand=0.333
      <region> sample=string2.wav lorand=0.333 hirand=0.667
      <region> sample=string3.wav lorand=0.667
      <group>
      <region> sample=breath1.wav hirand=0.25 locc64=64
      <region> sample=breath2.wav lorand=0.25 hirand=0.5
      <region> sample=breath3.wav lorand=0.5 hirand=0.75
      <region> sample=breath4.wav lorand=0.75
    `)
    expect(strikes(first.map, 40, 100, 4)).toEqual([
      ['string1.wav', 'breath2.wav'],
      ['string2.wav', 'breath3.wav'],
      ['string3.wav', 'breath4.wav'],
      ['string1.wav', 'breath2.wav'],
    ])
    const { map } = parseSfz(`
      <global> key=40 seq_length=2
      <group> seq_position=1
      <region> sample=body1.wav hirand=0.25
      <region> sample=body2.wav lorand=0.25 hirand=0.5 locc64=64
      <region> sample=body3.wav lorand=0.5 hirand=0.75
      <region> sample=body4.wav lorand=0.75
      <group> seq_position=2
      <region> sample=body5.wav hirand=0.25 locc64=64
      <region> sample=body6.wav lorand=0.25 hirand=0.5
      <region> sample=body7.wav lorand=0.5 hirand=0.75
      <region> sample=body8.wav lorand=0.75
      <group> seq_position=1
      <region> sample=breath1.wav hirand=0.5
      <region> sample=breath2.wav lorand=0.5
      <group> seq_position=2
      <region> sample=breath3.wav hirand=0.5
      <region> sample=breath4.wav lorand=0.5
    `)
    for (const played of strikes(map, 40, 100, 24)) {
      expect(played.map((name) => name.replace(/\d\.wav/, ''))).toEqual(['body', 'breath'])
    }
  })

  it('sound with what always sounds, and with a layer that has its own number of takes', () => {
    const { map } = parseSfz(`
      <global> lokey=40 hikey=60 pitch_keycenter=50
      <group>
      <region> sample=body.wav
      <group>
      <region> sample=string1.wav hirand=0.5
      <region> sample=string2.wav lorand=0.5
      <group>
      <region> sample=breath1.wav hirand=0.25
      <region> sample=breath2.wav lorand=0.25 hirand=0.5
      <region> sample=breath3.wav lorand=0.5 hirand=0.75
      <region> sample=breath4.wav lorand=0.75
    `)
    expect(strikes(map, 50, 100, 4)).toEqual([
      ['body.wav', 'string1.wav', 'breath1.wav'],
      ['body.wav', 'string2.wav', 'breath2.wav'],
      ['body.wav', 'string1.wav', 'breath3.wav'],
      ['body.wav', 'string2.wav', 'breath4.wav'],
    ])
  })

  it('play at every strike where there is no other to take turns with, however small their chance', () => {
    const { map } = parseSfz(`
      <global> key=40
      <region> sample=body1.wav hirand=0.5
      <region> sample=body2.wav lorand=0.5
      <region> sample=squeak.wav lorand=0.99
    `)
    expect(strikes(map, 40, 100, 3)).toEqual([
      ['body1.wav', 'squeak.wav'],
      ['body2.wav', 'squeak.wav'],
      ['body1.wav', 'squeak.wav'],
    ])
    expect(map.zones.map(({ roundRobin }) => roundRobin !== undefined)).toEqual([true, true, false])
  })

  it('take turns where each is cut into layers at velocities and keys of its own', () => {
    const { map } = parseSfz(`
      <control> default_path=Horn/
      <global> ampeg_release=0.3
      <master> hirand=0.5
      <group> hivel=59
      <region> sample=1_soft.wav lokey=40 hikey=50 pitch_keycenter=45
      <region> sample=1_soft_high.wav lokey=51 hikey=62 pitch_keycenter=55
      <group> lovel=60
      <region> sample=1_loud.wav lokey=40 hikey=62 pitch_keycenter=50
      <master> lorand=0.5
      <group> hivel=79
      <region> sample=2_soft.wav lokey=40 hikey=54 pitch_keycenter=47
      <region> sample=2_soft_high.wav lokey=55 hikey=62 pitch_keycenter=57
      <group> lovel=80
      <region> sample=2_loud.wav lokey=40 hikey=62 pitch_keycenter=50
    `)
    expect(map.zones).toHaveLength(6)
    for (let key = 40; key <= 62; key += 1) {
      for (const velocity of [1, 59, 60, 79, 80, 127]) {
        const takes = strikes(map, key, velocity, 4).map((played) => {
          expect(played).toHaveLength(1)
          return played[0].slice('Horn/'.length, 'Horn/'.length + 1)
        })
        expect(takes).toEqual(['1', '2', '1', '2'])
      }
    }
  })

  it('take turns on whatever they share, be it one velocity or within a wider one', () => {
    const { map } = parseSfz(`
      <group> key=40
      <region> sample=low.wav hirand=0.5 hivel=64
      <region> sample=high.wav lorand=0.5 lovel=64
      <group> key=41
      <region> sample=wide.wav hirand=0.33
      <region> sample=soft.wav lorand=0.33 hirand=0.67 lovel=20 hivel=40
      <region> sample=loud.wav lorand=0.67 lovel=60 hivel=80
    `)
    expect(strikes(map, 40, 63, 2)).toEqual([['low.wav'], ['low.wav']])
    expect(strikes(map, 40, 64, 2)).toEqual([['low.wav'], ['high.wav']])
    expect(strikes(map, 40, 65, 2)).toEqual([['high.wav'], ['high.wav']])
    // Where the take whose turn it is does not go so far, the first one plays.
    expect(strikes(map, 41, 30, 3)).toEqual([['wide.wav'], ['soft.wav'], ['wide.wav']])
    expect(strikes(map, 41, 70, 3)).toEqual([['wide.wav'], ['wide.wav'], ['loud.wav']])
  })

  it('are left out where neither chance nor a sequence ever falls on them', () => {
    const { map, unsupported, warnings } = parseSfz(`
      <global> key=40
      <region> sample=a.wav lorand=0.5 hirand=0.5
      <region> sample=b.wav lorand=0.7 hirand=0.2
      <region> sample=c.wav
      // A sequence that does not say how long it is has one place.
      <region> sample=d.wav seq_position=2
      <region> sample=e.wav seq_length=2 seq_position=3
      // The first place is 1.
      <region> sample=f.wav seq_length=2 seq_position=0
    `)
    expect(strikes(map, 40, 100, 2)).toEqual([['c.wav'], ['c.wav']])
    expect(warnings).toEqual(['5 regions that never play were left out.'])
    expect(unsupported).toEqual([])
    // No sequence at all, and no reason to be silent.
    expect(parseSfz('<region> sample=a.wav seq_length=0').map.zones).toHaveLength(1)
  })
})

describe('layers that fade into each other', () => {
  /** A keyboard in four layers, each with a low and a high recording. `upper` moves the fades in. */
  const keyboard = (upper: (low: number, high: number) => string): string => {
    const fades: [number, number][] = [
      [20, 40],
      [55, 70],
      [90, 111],
    ]
    return [
      '<control> default_path=Keys/',
      '<global> ampeg_release=0.5 xf_velcurve=gain',
      ...[1, 2, 3, 4].flatMap((layer) => {
        const below = fades.at(layer - 2)
        const above = fades.at(layer - 1)
        const low = layer > 1 && below ? `lovel=${below[0]} ${upper(...below)}` : 'lovel=1'
        const high =
          layer < 4 && above
            ? `hivel=${above[1]} xfout_lovel=${above[0]} xfout_hivel=${above[1]}`
            : 'hivel=127'
        return [
          `<group> ${low} ${high}`,
          `<region> sample=c3_${layer}.wav lokey=36 hikey=54 pitch_keycenter=48`,
          `<region> sample=c4_${layer}.wav lokey=55 hikey=96 pitch_keycenter=60`,
        ]
      }),
    ].join('\n')
  }

  it('play one at a time on every velocity, and change in the middle of the fade', () => {
    const { map, unsupported, warnings } = parseSfz(
      keyboard((low, high) => `xfin_lovel=${low} xfin_hivel=${high}`),
    )
    expect(map.zones).toHaveLength(8)
    for (let velocity = 1; velocity <= 127; velocity += 1) {
      // The middles of 20 to 40, 55 to 70 and 90 to 111.
      const layer = velocity <= 30 ? 1 : velocity <= 62 ? 2 : velocity <= 100 ? 3 : 4
      for (const [key, note] of [
        [36, 'c3'],
        [54, 'c3'],
        [55, 'c4'],
        [96, 'c4'],
      ] as const) {
        expect(covering(map, key, velocity).map(({ sample }) => sample)).toEqual([
          `Keys/${note}_${layer}.wav`,
        ])
      }
    }
    expect(unsupported).toEqual([])
    expect(warnings).toEqual([])
  })

  it('play one at a time where the two fades were not written alike', () => {
    for (const upper of [
      (low: number, high: number) => `xfin_lovel=${low + 1} xfin_hivel=${high + 1}`,
      (low: number, high: number) => `xfin_lovel=${low - 2} xfin_hivel=${high}`,
      (low: number, high: number) => `xfin_lovel=${low} xfin_hivel=${high + 10}`,
      (low: number, high: number) => `xfin_locc131=${low - 3} xfin_hicc131=${high + 1}`,
      // Only just on their way at the same time.
      (_: number, high: number) => `xfin_lovel=${high - 2} xfin_hivel=${high + 8}`,
      (low: number) => `xfin_lovel=${low - 8} xfin_hivel=${low + 2}`,
      // The one starts at the velocity after the other has ended.
      (_: number, high: number) => `xfin_lovel=${high + 1} xfin_hivel=${high + 11}`,
    ]) {
      const { map } = parseSfz(keyboard(upper))
      for (let velocity = 1; velocity <= 127; velocity += 1) {
        expect(covering(map, 60, velocity)).toHaveLength(1)
        expect(covering(map, 40, velocity)).toHaveLength(1)
      }
    }
  })

  it('split the keyboard where one instrument fades into another', () => {
    const { map, unsupported, warnings } = parseSfz(`
      <control> default_path=Split/ octave_offset=1
      <global> xf_keycurve=power
      <master> xfout_lokey=50 xfout_hikey=62
      <region> sample=bass_low.wav lokey=24 hikey=47 pitch_keycenter=36
      <region> sample=bass_high.wav lokey=48 hikey=59 pitch_keycenter=52
      <region> sample=bass_top.wav lokey=60 hikey=62 pitch_keycenter=60
      <master> xfin_lokey=50 xfin_hikey=62
      <region> sample=keys.wav lokey=50 hikey=96 pitch_keycenter=72
    `)
    for (let key = 36; key <= 108; key += 1) {
      const played = key < 60 ? 'bass_low' : key <= 68 ? 'bass_high' : 'keys'
      expect(covering(map, key, 100).map(({ sample }) => sample)).toEqual([`Split/${played}.wav`])
    }
    expect(warnings).toEqual([
      '1 region that plays only beneath another one in a fade between layers was left out.',
    ])
    expect(unsupported).toEqual([])
  })

  it('have their takes in turn after the fade is cut', () => {
    const { map } = parseSfz(`
      <global> key=60
      <group> xfout_lovel=40 xfout_hivel=60
      <region> sample=soft1.wav hirand=0.5
      <region> sample=soft2.wav lorand=0.5
      <group> xfin_lovel=40 xfin_hivel=60
      <region> sample=loud1.wav hirand=0.5
      <region> sample=loud2.wav lorand=0.5
    `)
    expect(strikes(map, 60, 50, 2)).toEqual([['soft1.wav'], ['soft2.wav']])
    expect(strikes(map, 60, 51, 2)).toEqual([['loud1.wav'], ['loud2.wav']])
  })
})

describe('the velocity and the key as controllers', () => {
  it('narrow what a region plays on', () => {
    const { map, unsupported, warnings } = parseSfz(`
      <global> lokey=36 hikey=84 pitch_keycenter=60 lovel=10
      <region> sample=soft.wav hicc131=63
      <region> sample=loud.wav locc131=64 locc133=48 hicc133=72
      <region> sample=louder.wav lohdcc131=0.75 hicc133=47
      <region> sample=between.wav lohdcc131=0.25 hihdcc131=0.5 lohdcc133=0.4 hihdcc133=0.5
      <region> sample=nowhere.wav hicc131=5
    `)
    expect(map.zones).toEqual([
      { sample: 'soft.wav', rootKey: 60, loKey: 36, hiKey: 84, loVel: 10, hiVel: 63 },
      { sample: 'loud.wav', rootKey: 60, loKey: 48, hiKey: 72, loVel: 64, hiVel: 127 },
      // Three quarters of 127 is 95.25.
      { sample: 'louder.wav', rootKey: 60, loKey: 36, hiKey: 47, loVel: 96, hiVel: 127 },
      // From 31.75 to 63.5, and from 50.8 to 63.5.
      { sample: 'between.wav', rootKey: 60, loKey: 51, hiKey: 63, loVel: 32, hiVel: 63 },
    ])
    expect(warnings).toEqual(['1 region that never plays was left out.'])
    expect(unsupported).toEqual([])
  })
})
