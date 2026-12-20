// Where a dial leaves next to nothing of the music of a game. The levels are written
// down here, so each rule is held by numbers that anybody can read. That it is told of music
// that was really made is held in `game-rehearse.test.ts` and `tools-bake-game-audio.test.ts`,
// and what is to be done about it in `game-to-mend.test.ts`.

import { describe, expect, it } from 'vitest'
import { type JsonObject } from '../../core/json'
import { type BankLayer, type GameBank } from '../../game/types'
import { applyChange } from '../change'
import {
  gapsHeard,
  gapsInDoubtSaid,
  gapsLeft,
  gapsOfDials,
  type MusicStrength,
  rangesMet,
} from '../game/gaps'
import { type GapReport } from '../report/game'
import { gapMended, gapSaid } from '../report/game-gaps'

const LAYERS: Record<string, BankLayer> = {
  calm: { parts: ['pad', 'flute'], when: { danger: [0, 0.5] } },
  near: { parts: ['pulse'], when: { danger: 0.25 } },
  storm: { parts: ['bows', 'drums'], when: { danger: 0.55 } },
}

const PARTS: MusicStrength['parts'] = [
  { name: 'drone', layer: 'main', isTune: false },
  { name: 'pad', layer: 'calm', isTune: false },
  { name: 'flute', layer: 'calm', isTune: true },
  { name: 'pulse', layer: 'near', isTune: false },
  { name: 'bows', layer: 'storm', isTune: false },
  { name: 'drums', layer: 'storm', isTune: false },
]

/** The one part of each of some layers. */
const eachOwn = (layers: Record<string, BankLayer>): MusicStrength['parts'] =>
  Object.entries(layers).map(([layer, { parts = [] }]) => ({
    name: parts[0],
    layer,
    isTune: false,
  }))

/** A phrase of 16 s: how loud each layer is in it, in dB, and nothing for one that has no notes there. */
type Loud = Readonly<Record<string, number>>

/** Music of such phrases, a letter for each. A phrase with a letter from before is that section again. */
const music = (phrases: readonly (readonly [string, Loud])[], parts = PARTS): MusicStrength => ({
  parts,
  phrases: phrases.map(([section, layers]) => ({
    ...{ section, seconds: 16 },
    layers: Object.fromEntries(Object.entries(layers).map(([name, db]) => [name, 10 ** (db / 10)])),
    parts: parts.filter(({ layer }) => layer in layers).map(({ name }) => name),
  })),
})

/** What is told of it with a dial at each of its ends. */
const atEnds = (
  strength: MusicStrength,
  layers = LAYERS,
  dials: GameBank['dials'] = { danger: 0 },
) => gapsOfDials({ name: 'watch', layers, dials, strength })

/** What is only worth a look in it, since somebody can have meant it. */
const inDoubt = (strength: MusicStrength, layers = LAYERS): string[] =>
  gapsInDoubtSaid({ name: 'watch', layers, dials: { danger: 0 }, strength })

/** Sections taken for states: one for the calm, one for the storm. */
const STATES = music([
  ['A', { calm: -30, near: -35 }],
  ['B', { calm: -31, near: -36, storm: -20 }],
])

describe('the sections that a dial leaves next to nothing of', () => {
  it('are told with the dial, how far down they are, for how long, and what has no notes there', () => {
    expect(atEnds(STATES)).toEqual([
      {
        ...{ music: 'watch', dials: { danger: 1 }, layers: ['near', 'storm'], loudest: 'B' },
        roundSec: 32,
        sections: [
          { name: 'A', underDb: 15.1, seconds: 16, heard: ['near'], rest: ['bows', 'drums'] },
        ],
      },
    ])
  })

  it('are silent where nothing at all is left', () => {
    const silent = music([
      ['A', { calm: -30 }],
      ['B', { calm: -30, near: -30, storm: -20 }],
    ])
    expect(atEnds(silent)[0].sections).toEqual([
      { name: 'A', underDb: null, seconds: 16, heard: [], rest: ['pulse', 'bows', 'drums'] },
    ])
  })

  it('are told in words that say what to write, and where that goes once that is known', () => {
    const [gap] = atEnds(STATES)
    expect(gapSaid(gap)).toBe(
      'with "danger" at 1 its section "A" is 15 dB softer than "B", for 16 of every 32 s: only "near" is heard there',
    )
    const what = 'Write notes for "bows" and "drums" in "A"'
    const why =
      'Sections go round whatever a dial says, so each layer needs notes in every one. Where a rest is meant, let every layer rest there'
    expect(gapMended([gap])).toBe(`${what}. ${why}`)
    expect(gapMended([gap], 'They go there')).toBe(`${what}. They go there. ${why}`)
  })

  it('count together where a section comes twice in a round', () => {
    const twice = music([
      ['A', { calm: -30 }],
      ['A', { calm: -30 }],
      ['B', { calm: -30, near: -30, storm: -20 }],
    ])
    expect(atEnds(twice)[0]).toMatchObject({ roundSec: 48, sections: [{ name: 'A', seconds: 32 }] })
  })

  it('are told from about 7 dB under the loudest one on', () => {
    const told = (storm: number) =>
      atEnds(
        music([
          ['A', { calm: -30, near: -30 }],
          ['B', { calm: -30, near: -30, storm }],
        ]),
      ).flatMap(({ sections }) => sections.map(({ underDb }) => underDb))
    expect(told(-23.7)).toEqual([7.2])
    expect(told(-24.2)).toEqual([])
  })

  it('are told where no layer is in, of what is always there', () => {
    const { storm } = LAYERS
    const strength = music([
      ['A', { main: -30, storm: -20 }],
      ['B', { storm: -20 }],
    ])
    expect(atEnds(strength, { storm })).toMatchObject([
      {
        dials: { danger: 0 },
        layers: [],
        sections: [{ name: 'B', underDb: null, rest: ['drone'] }],
      },
    ])
  })

  it('are told where a dial has other layers in than at its ends', () => {
    const layers: Record<string, BankLayer> = {
      calm: { parts: ['pad'], when: { danger: [0, 0.3] } },
      near: { parts: ['pulse'], when: { danger: [0.3, 0.7] } },
      storm: { parts: ['bows'], when: { danger: 0.7 } },
    }
    const strength = music([
      ['A', { calm: -30, storm: -20 }],
      ['B', { calm: -30, near: -30, storm: -20 }],
    ])
    expect(atEnds(strength, layers)).toMatchObject([
      { dials: { danger: 0.5 }, layers: ['near'], sections: [{ name: 'A', underDb: null }] },
    ])
  })

  it('are found with each dial of three turned by itself', () => {
    const layers: Record<string, BankLayer> = {
      day: { parts: ['pad'], when: { night: [0, 0.5] } },
      night: { parts: ['pulse'], when: { night: 0.55 } },
      rain: { parts: ['bows'], when: { rain: 0.5 } },
      fear: { parts: ['drums'], when: { fear: 0.5 } },
    }
    const parts = eachOwn(layers)
    const strength = music(
      [
        ['A', { day: -30, rain: -30, fear: -30 }],
        ['B', { day: -30, night: -30, rain: -30, fear: -30 }],
      ],
      parts,
    )
    const told = atEnds(strength, layers, { night: 0, rain: 0, fear: 0 })
    expect(told.map(({ dials }) => dials)).toEqual([{ night: 1 }])
  })

  it('are looked for with each dial at its ends, and the others where they begin', () => {
    const layers: Record<string, BankLayer> = {
      day: { parts: ['pad'], when: { night: [0, 0.5] } },
      dark: { parts: ['pulse'], when: { night: 0.55 } },
      fear: { parts: ['drums'], when: { danger: 0.5 } },
    }
    const parts = eachOwn(layers)
    const strength = music(
      [
        ['A', { day: -30, fear: -36 }],
        ['B', { day: -30, fear: -36, dark: -20 }],
      ],
      parts,
    )
    const told = (night: number) =>
      atEnds(strength, layers, { night, danger: 0 }).map(({ dials }) => dials)
    expect(told(0)).toEqual([{ night: 1 }])
    expect(told(1)).toEqual([{ night: 1 }, { danger: 1 }])
  })
})

describe('a dial between the ranges of its layers', () => {
  const ranges = (calm: number, storm: number): Record<string, BankLayer> => ({
    calm: { parts: ['pad'], when: { danger: [0, calm] } },
    storm: { parts: ['bows'], when: { danger: storm } },
  })
  const both = music([
    ['A', { calm: -30, storm: -20 }],
    ['B', { calm: -30, storm: -20 }],
  ])

  it('has none of them in, and is told with the two ends that do not meet', () => {
    expect(atEnds(both, ranges(0.4, 0.6))).toEqual([
      {
        ...{ music: 'watch', dials: { danger: 0.5 }, layers: [], loudest: '', roundSec: 32 },
        ...{ sections: [], unmet: { dial: 'danger', from: 0.4, to: 0.6 } },
      },
    ])
    const [gap] = atEnds(both, ranges(0.4, 0.6))
    expect(gapSaid(gap)).toBe(
      'with "danger" between 0.4 and 0.6 none of its layers is in, so it is silent',
    )
    expect(gapMended([gap])).toBe(
      'Let the ranges of "danger" meet in the "when" of its layers: write 0.6 in the place of 0.4, or 0.4 in the place of 0.6',
    )
  })

  it.each<[string, Record<string, BankLayer>, GameBank['dials'], object]>([
    ['the next one comes', ranges(0.4, 0.6), {}, { calm: { when: { danger: [0, 0.6] } } }],
    [
      'the next one comes, at each place where none is in',
      {
        ...{ ...ranges(0.2, 0.8), near: { parts: ['pulse'], when: { danger: [0.4, 0.6] } } },
      },
      {},
      { calm: { when: { danger: [0, 0.4] } }, near: { when: { danger: [0.4, 0.8] } } },
    ],
    [
      'the next one comes, on each of two dials that take it out',
      {
        calm: { parts: ['pad'], when: { danger: [0, 0.4], night: [0, 0.3] } },
        storm: { parts: ['bows'], when: { danger: 0.6 } },
        dark: { parts: ['pulse'], when: { night: 0.7 } },
      },
      { danger: 0, night: 0 },
      { calm: { when: { danger: [0, 0.6], night: [0, 0.7] } } },
    ],
    [
      'the next one comes, and not one that another dial has out, nor a visitor',
      {
        ...ranges(0.4, 0.6),
        dusk: { parts: ['flute'], when: { danger: [0, 0.4], night: 0.5 } },
        gull: { parts: ['pulse'], when: { danger: [0, 0.4] }, chance: 0.5 },
      },
      { danger: 0, night: 0 },
      { calm: { when: { danger: [0, 0.6] } } },
    ],
  ])('has what is in before it stay until %s', (_, layers, dials, met) => {
    const names = Object.fromEntries(Object.keys(layers).map((name) => [name, -20]))
    const strength = music([['A', names]])
    const its = { name: 'watch', layers, dials, strength }
    expect(rangesMet(its, gapsOfDials(its))).toEqual(met)
    const changed = applyChange(layers as JsonObject, met as JsonObject)
    expect(atEnds(strength, changed as typeof layers, dials)).toEqual([])
  })

  it('has no range to change where sections are what has a hole', () => {
    expect(rangesMet({ layers: LAYERS }, atEnds(STATES))).toEqual({})
  })

  it('is not told where they meet, or where one stays in until the other comes', () => {
    expect(atEnds(both, ranges(0.5, 0.5))).toEqual([])
    expect(atEnds(both, ranges(0.5, 0.55))).toEqual([])
  })

  it('is not told where something is always there, or where a dial begins or ends with silence', () => {
    const drone = music([
      ['A', { main: -30, calm: -30, storm: -20 }],
      ['B', { main: -30, calm: -30, storm: -20 }],
    ])
    expect(atEnds(drone, ranges(0.4, 0.6))).toEqual([])
    const { calm, storm } = ranges(0.4, 0.6)
    expect(atEnds(both, { storm })).toEqual([])
    expect(atEnds(both, { calm })).toEqual([])
  })

  it('goes by where the other dials stand', () => {
    const layers = { ...ranges(0.4, 0.6), rain: { parts: ['pulse'], when: { rain: 0.5 } } }
    const with3 = music([['A', { calm: -30, storm: -20, rain: -25 }]])
    const told = (rain: number) =>
      atEnds(with3, layers, { danger: 0, rain }).map(({ dials }) => dials)
    expect(told(0)).toEqual([{ danger: 0.5 }])
    expect(told(1)).toEqual([])
  })
})

describe('what is no hole', () => {
  const none: readonly (readonly [string, MusicStrength])[] = [
    [
      'a section in which every layer rests, with a drone that is always there',
      music([
        ['A', { main: -30, calm: -30, near: -30, storm: -20 }],
        ['B', { main: -30 }],
      ]),
    ],
    [
      'an end that dies away in each of its layers',
      music([
        ['A', { calm: -30, near: -30, storm: -20 }],
        ['B', { calm: -42, near: -44, storm: -33 }],
      ]),
    ],
    [
      'a calm that is almost nothing in both of them',
      music([
        ['A', { calm: -58, near: -30, storm: -20 }],
        ['B', { calm: -60, near: -30, storm: -20 }],
      ]),
    ],
    [
      'a danger that takes away more than it brings',
      music([
        ['A', { calm: -20, storm: -38 }],
        ['B', { calm: -20, storm: -38 }],
      ]),
    ],
    ['a piece of one section', music([['A', { calm: -30 }]])],
    [
      'a section in which what is always there rests, and each layer plays on',
      music([
        ['A', { main: -20, calm: -32, near: -32, storm: -30 }],
        ['B', { calm: -32, near: -32, storm: -30 }],
      ]),
    ],
    [
      'a section where all that are in have notes, and are written softly',
      music([
        ['A', { calm: -30, near: -36, storm: -35 }],
        ['B', { calm: -30, near: -20, storm: -20 }],
      ]),
    ],
  ]
  it.each(none)('%s', (_, strength) => {
    expect(atEnds(strength)).toEqual([])
    expect(inDoubt(strength)).toEqual([])
  })

  it('a section in which the tune alone rests', () => {
    const layers: Record<string, BankLayer> = {
      calm: { parts: ['pad'], when: { danger: [0, 0.5] } },
      near: { parts: ['pulse'], when: { danger: 0.5 } },
      song: { parts: ['horn'], when: { danger: 0.5 } },
    }
    const parts = (isTune: boolean): MusicStrength['parts'] => [
      { name: 'pad', layer: 'calm', isTune: false },
      { name: 'pulse', layer: 'near', isTune: false },
      { name: 'horn', layer: 'song', isTune },
    ]
    const phrases = [
      ['A', { calm: -30, near: -36 }],
      ['B', { calm: -30, near: -36, song: -20 }],
    ] as const
    expect(atEnds(music(phrases, parts(true)), layers)).toEqual([])
    expect(inDoubt(music(phrases, parts(true)), layers)).toEqual([])
    expect(atEnds(music(phrases, parts(false)), layers)).toHaveLength(1)
  })

  it('what a layer that is left to chance has no notes for', () => {
    const layers = { ...LAYERS, storm: { ...LAYERS.storm, chance: 0.4 } }
    const strength = music([
      ['A', { calm: -30, near: -35 }],
      ['B', { calm: -30, near: -35, storm: -15 }],
    ])
    expect(atEnds(strength, layers)).toEqual([])
  })
})

describe('what somebody can have meant', () => {
  it('is a break in which each layer that is in plays on with a part, unless next to nothing is left', () => {
    const { calm, near, storm } = LAYERS
    const layers = { calm, storm, near: { ...near, when: storm.when } }
    const broken = (db: number, more: Loud = {}): MusicStrength => {
      const { parts, phrases } = music([
        ['A', { calm: -30, storm: db }],
        ['B', { calm: -30, storm: -20, ...more }],
      ])
      const [a, b] = phrases
      return { parts, phrases: [{ ...a, parts: ['pad', 'flute', 'bows'] }, b] }
    }
    const said = (db: number) =>
      `With "danger" at 1 its section "A" is ${db} dB softer than "B", for 16 of every 32 s: only "storm" is heard there. That is fine as a break. Else write notes for "drums" in "A".`
    for (const db of [-28, -34]) {
      expect(atEnds(broken(db), layers)).toEqual([])
      expect(inDoubt(broken(db), layers)).toEqual([said(-20 - db)])
    }
    expect(atEnds(broken(-36), layers)).toMatchObject([
      { sections: [{ name: 'A', underDb: 16, heard: ['storm'], rest: ['drums'] }] },
    ])
    expect(inDoubt(broken(-36), layers)).toEqual([])
    // Another layer has nothing there at all.
    expect(atEnds(broken(-28, { near: -30 }), layers)).toMatchObject([
      { sections: [{ name: 'A', underDb: 8.4, heard: ['storm'], rest: ['pulse', 'drums'] }] },
    ])
    expect(inDoubt(broken(-28, { near: -30 }), layers)).toEqual([])
  })

  it('is told of one section beside a hole that is told of another', () => {
    const { calm, storm } = LAYERS
    const { parts, phrases } = music([
      ['A', { calm: -30, storm: -29 }],
      ['B', { calm: -30, storm: -20 }],
      ['C', { calm: -30 }],
    ])
    const [a, ...others] = phrases
    const strength = { parts, phrases: [{ ...a, parts: ['pad', 'flute', 'bows'] }, ...others] }
    const sections = (all: readonly GapReport[]) =>
      all.flatMap((gap) => gap.sections.map(({ name }) => name))
    expect(sections(atEnds(strength, { calm, storm }))).toEqual(['C'])
    expect(inDoubt(strength, { calm, storm })).toEqual([
      expect.stringContaining('its section "A" is 9 dB softer than "B"'),
    ])
  })

  it('is no dial between two ranges that do not meet, which nobody means', () => {
    const layers: Record<string, BankLayer> = {
      calm: { parts: ['pad'], when: { danger: [0, 0.4] } },
      storm: { parts: ['bows'], when: { danger: 0.6 } },
    }
    const strength = music([['A', { calm: -30, storm: -20 }]])
    expect(atEnds(strength, layers)).toHaveLength(1)
    expect(inDoubt(strength, layers)).toEqual([])
  })
})

describe('the holes that a rehearsal came through', () => {
  const run = () => undefined
  const bank: GameBank = {
    format: 1,
    dials: { danger: 0 },
    music: { watch: { layers: { ...LAYERS, bird: { parts: ['whistle'], chance: 0.4 } } } },
  }

  /** A rehearsal of 64 s in which the storm's layers are in from a time on, and what visits all along. */
  const heard = (
    strength: MusicStrength,
    stormSec: number,
    from?: number,
    visits: readonly string[] = [],
  ) => {
    const span = (layer: string, fromSec: number, toSec: number) => ({
      ...{ music: 'watch', layer, fromSec, toSec, under: false },
    })
    return gapsHeard({
      told: [{ what: 'music', name: 'watch', at: 0, toldSec: 0 }],
      calls: [
        { at: 0, what: 'play', name: 'watch', run },
        { at: Math.max(0, stormSec - 4), what: 'dial', name: 'danger', to: 1, run },
      ],
      layers: [
        ...[span('calm', 0, stormSec), span('near', stormSec, 64), span('storm', stormSec, 64)],
        ...visits.map((layer) => span(layer, 0, 64)),
      ],
      ...{ bank, strengths: new Map([['watch', strength]]), seconds: 64, from },
    })
  }

  it('are told once, with where the dial stood and when it was first', () => {
    const [gap, ...more] = heard(STATES, 32)
    expect(more).toEqual([])
    expect(gap).toMatchObject({ dials: { danger: 0.98 }, atSec: 32, loudest: 'B' })
    expect(gap.sections).toMatchObject([{ name: 'A', underDb: 15.1, seconds: 16 }])
  })

  it('are told with the worst of them first, whichever was heard first', () => {
    const two = music([
      ['A', { main: -35, calm: -20 }],
      ['B', { main: -35, near: -35, storm: -20 }],
      ['C', { calm: -20 }],
    ])
    const [first, then] = heard(two, 32)
    expect(first).toMatchObject({ atSec: 32, layers: ['near', 'storm'] })
    // In the order of the round, and one of them is silent.
    expect(first.sections).toMatchObject([
      { name: 'A', underDb: 15.3, heard: [''] },
      { name: 'C', underDb: null, heard: [] },
    ])
    expect(then).toMatchObject({ atSec: 16, layers: ['calm'], sections: [{ name: 'B' }] })
  })

  it('are none where the dial was never up, or was up in the other section alone', () => {
    expect(heard(STATES, 64)).toEqual([])
    expect(heard(STATES, 48)).toEqual([])
  })

  it('are told with what is silent where the others are not', () => {
    const sections = [
      { name: 'A', underDb: 12, seconds: 16, heard: ['near'], rest: ['bows'] },
      { name: 'C', underDb: null, seconds: 16, heard: [], rest: ['bows'] },
    ]
    const its = { music: 'watch', dials: { danger: 1 }, layers: [], loudest: 'B', roundSec: 48 }
    expect(gapSaid({ ...its, sections })).toBe(
      'with "danger" at 1 its sections "A" and "C" are at least 12 dB softer than "B", for 32 of every 48 s: only "near" is heard there, and nothing in "C"',
    )
  })

  it('are none in a stretch that begins after them', () => {
    expect(heard(STATES, 32, 30)).toHaveLength(1)
    expect(heard(STATES, 32, 48)).toEqual([])
    // Two seconds of one are told, and half a second is not.
    expect(heard(STATES, 32, 46)).toHaveLength(1)
    expect(heard(STATES, 32, 47.5)).toEqual([])
  })

  it('are none while a visitor is in that fills them', () => {
    const visited = music([
      ['A', { calm: -30, near: -35, bird: -22 }],
      ['B', { calm: -31, near: -36, storm: -20 }],
    ])
    expect(heard(visited, 32)).toHaveLength(1)
    expect(heard(visited, 32, 0, ['bird'])).toEqual([])
  })

  it('are none where what is out would hardly be heard there', () => {
    const under = (calm: number) =>
      music([
        ['A', { calm, near: -35 }],
        ['B', { calm, near: -36, storm: -20 }],
      ])
    expect(heard(under(-38), 32)).toHaveLength(1)
    expect(atEnds(under(-38))).toHaveLength(1)
    expect(inDoubt(under(-38))).toEqual([])
    expect(heard(under(-45), 32)).toEqual([])
    expect(atEnds(under(-45))).toEqual([])
    expect(inDoubt(under(-45))).toHaveLength(1)
  })

  it('are not told once more of the dial at its end', () => {
    const its = { name: 'watch', layers: LAYERS, dials: { danger: 0 }, strength: STATES }
    const [gap] = heard(STATES, 32)
    expect(gapsLeft(its)).toEqual(atEnds(STATES))
    expect(gapsLeft(its, [gap])).toEqual([])
    expect(gapsLeft(its, [{ ...gap, music: 'other' }])).toHaveLength(1)
  })

  it('leave those of its sections to be told that the script never came to', () => {
    const strength = music([
      ['A', { calm: -30, near: -35 }],
      ['B', { calm: -30, near: -35, storm: -20 }],
      ['C', { calm: -30, near: -35 }],
    ])
    const its = { name: 'watch', layers: LAYERS, dials: { danger: 0 }, strength }
    const [{ sections, ...gap }] = atEnds(strength)
    const told = heard(strength, 48)
    expect(told.map((each) => each.sections)).toEqual([[sections[0]]])
    expect(gapsLeft(its, told)).toEqual([{ ...gap, sections: [sections[1]] }])
    expect(sections.map(({ name }) => name)).toEqual(['A', 'C'])
  })

  it('are told of a dial that stood between two ranges, with when it was first', () => {
    const layers: Record<string, BankLayer> = {
      calm: { parts: ['pad'], when: { danger: [0, 0.4] } },
      storm: { parts: ['bows'], when: { danger: 0.6 } },
    }
    const strength = music([['A', { calm: -30, storm: -20 }]])
    const rehearsed = (to: number) =>
      gapsHeard({
        told: [{ what: 'music', name: 'watch', at: 0, toldSec: 0 }],
        calls: [{ at: 20, what: 'dial', name: 'danger', to, run }],
        layers: [{ music: 'watch', layer: 'calm', fromSec: 0, toSec: 21 }],
        bank: { format: 1, dials: { danger: 0 }, music: { watch: { layers } } },
        ...{ strengths: new Map([['watch', strength]]), seconds: 64 },
      })
    const told = rehearsed(0.5)
    expect(told).toMatchObject([
      {
        ...{ dials: { danger: 0.49 }, layers: [], sections: [], atSec: 21 },
        unmet: { dial: 'danger', from: 0.4, to: 0.6 },
      },
    ])
    const its = { name: 'watch', layers, dials: { danger: 0 }, strength }
    expect(gapsLeft(its)).toHaveLength(1)
    expect(gapsLeft(its, told)).toEqual([])
  })

  it('are none where a whole band rests with everything in', () => {
    const breath = music([
      ['A', { near: -35, storm: -20 }],
      ['B', { near: -35 }],
    ])
    expect(heard(breath, 0)).toEqual([])
    // No dial took anything away there, so turning one to its end finds nothing to put right either.
    expect(atEnds(breath)).toEqual([])
    // It is worth a look all the same, since nobody can tell from the notes who meant it.
    expect(inDoubt(breath)).toEqual([
      'With "danger" at 1 its section "B" is 15 dB softer than "A", for 16 of every 32 s: only "near" is heard there. That is fine as a break. Else write notes for "bows" and "drums" in "B".',
    ])
  })
})
