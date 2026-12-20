// Whether what is told of two versions names each field that is another. Every
// field that a piece and what stands in it can have is put in here by itself, and
// what one can have is taken from what it says of a field that it has not: one
// that comes later fails here until it has its row. Nothing is rendered, and both
// versions measure the same, so that all that is told is from their documents.

import { describe, expect, it } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { issueLine } from '../issues'
import { changePiece } from '../piece/change'
import { type CheckedPiece, checkPiece } from '../piece/check'
import { type Piece } from '../piece/format'
import {
  type Compared,
  compareReports,
  outlinePiece,
  type PlayedAnew,
  type Report,
} from '../report'
import { REPORT_FORMAT } from '../report/types'
import { readRecipe } from '../sound'
import { STRICT } from './piece-support'

const WAVE = { lfo: 'sine', every: 2, from: -6, to: 0 }
const PIECE: JsonObject = {
  ...{ title: 'A test', tempo: 100, key: 'D minor', feel: STRICT, meter: '4/4' },
  groups: { all: { effects: ['ambient-eq'] } },
  spaces: { hall: { device: 'hall-reverb' } },
  parts: {
    bass: { sound: 'ladder-bass', group: 'all', moves: { level: WAVE } },
    keys: { sound: 'organ', send: { hall: -12 } },
  },
  sections: {
    A: { bars: 2, chords: 'Dm7', play: { bass: 'D2:2', keys: 'D4:2' } },
    B: { bars: 2, chords: 'Dm7', play: { bass: 'D2:2', keys: 'D4:2' } },
  },
  form: 'A B',
  mix: { effects: ['tape'] },
}

/** A piece with its document as it is kept. */
async function made(document: JsonObject): Promise<{ piece: Piece; document: JsonObject }> {
  const { piece, document: kept, issues } = await checkPiece(document)
  if (!piece || !kept) throw new Error(issues.map(issueLine).join('\n'))
  return { piece, document: kept }
}

/** What is reported of a sound that nothing is wrong with. */
const HEARD: Report = {
  ...{ format: REPORT_FORMAT, title: 'A test', problems: [], remarks: [], close: [] },
  whole: {
    ...{ seconds: 10, sampleRate: 48_000, channels: 2, loudness: -14, loudest: -14, peak: -1 },
    ...{ range: 6, width: -9, balance: [-20, -20, -20, -20, -20, -20, -20], silence: [0, 0] },
  },
}

/** What would be reported of it if it measured the same as every other one, but for these parts, which are so much louder. */
function reportOf(piece: Piece, louder: Readonly<Record<string, number>> = {}): Report {
  const outline = outlinePiece(piece).piece
  const loudness = -20
  return {
    ...HEARD,
    piece: {
      ...outline,
      limited: 0,
      sections: outline.sections.map((each) => ({ ...each, loudness, levels: {} })),
      parts: outline.parts.map((each) => {
        return { ...each, loudness: loudness + (louder[each.name] ?? 0), heard: 4 }
      }),
    },
  }
}

/** What is said of two pieces, the second of which has parts that came out louder. */
async function apart(
  [was, is]: readonly [JsonObject, JsonObject],
  how: Compared = 'since',
  louder: Readonly<Record<string, number>> = {},
  anew?: PlayedAnew,
): Promise<string[]> {
  const [before, after] = await Promise.all([made(was), made(is)])
  const reports = [reportOf(before.piece), reportOf(after.piece, louder)] as const
  return compareReports(...reports, how, [before.document, after.document], anew)
}

/** The piece above with a change put into it. */
const withIn = (change: JsonObject): JsonObject => changePiece(PIECE, change).document

/** What is said of a change to it. */
const since = (change: JsonObject, louder: Readonly<Record<string, number>> = {}) =>
  apart([PIECE, withIn(change)], 'since', louder)

/** A field with another value than it has, or with one where it has none, and all that is said of it then. */
type Row = readonly [value: JsonValue, ...said: string[]]
/** What has fields: how they are put into a change, and each of them. */
type Place = readonly [
  within: (fields: JsonObject) => JsonObject,
  rows: Readonly<Record<string, Row>>,
]

const NOTHING = 'nothing in it is different'
const OTHER_WAY = 'moves in another way: "bass.level" (over the whole piece)'
const PLACES: Readonly<Record<string, Place>> = {
  'a piece': [
    (fields) => fields,
    {
      // There is one format.
      format: [1, NOTHING],
      title: ['Another', `${NOTHING} but its title`],
      about: ['What it is for', 'changed: the piece (about)'],
      tempo: [110, 'its tempo 110 BPM, before 100'],
      meter: ['8/8', 'changed: the piece (meter)'],
      key: ['E minor', 'its key E minor, before D minor'],
      feel: [{ ...STRICT, swing: 0.6 }, 'changed: the piece (feel)'],
      performing: [{ amount: 0.5 }, 'changed: the piece (performing)'],
      seed: [7, 'changed: the piece (seed)'],
      parts: [{ flute: 'organ' }, 'changed: "flute" (new)'],
      groups: [{ low: { level: -2 } }, 'changed: "low" (new)'],
      spaces: [{ plate: 'plate-reverb' }, 'changed: "plate" (new)'],
      motifs: [{ theme: 'D4:4' }, 'changed: the piece (motifs)'],
      sections: [{ C: { bars: 1 } }, 'changed: section C (new)'],
      form: ['A B A', 'its form A, B and A, before A and B'],
      loop: [true, 'changed: the piece (loop)'],
      mix: [{ fadeOut: 2 }, 'changed: the mix (fadeOut)'],
    },
  ],
  'a part': [
    (fields) => ({ parts: { bass: fields } }),
    {
      sound: ['organ', 'another sound for "bass"'],
      preset: ['Warm growl', 'another preset for "bass"'],
      params: [{ cutoff: 900 }, 'changed: "bass" (params)'],
      role: ['lead', 'changed: "bass" (role)'],
      group: [null, 'changed: "bass" (group)'],
      level: [-3, 'changed: "bass" (level)'],
      pan: [0.2, 'changed: "bass" (pan)'],
      effects: [['auto-filter'], 'changed: "bass" (effects)'],
      send: [{ hall: -20 }, 'changed: "bass" (send)'],
      duck: ['keys', 'changed: "bass" (duck)'],
      feel: [{ swing: 0.6 }, 'changed: "bass" (feel)'],
      performing: [{ amount: 0.5 }, 'changed: "bass" (performing)'],
      moves: [{ pan: [-0.5, 0.5] }, 'moves now: "bass.pan" (over the whole piece)'],
      pedal: ['chords', 'a pedal now for "bass"'],
      range: [24, 'from pp to ff: "bass" 24 dB (before as it comes)'],
    },
  ],
  'a group': [
    (fields) => ({ groups: { all: fields } }),
    {
      effects: [['tape'], 'changed: "all" (effects)'],
      level: [-3, 'changed: "all" (level)'],
      moves: [{ level: [-6, 0] }, 'moves now: "all.level" (over the whole piece)'],
    },
  ],
  'a space': [
    (fields) => ({ spaces: { hall: fields } }),
    {
      device: ['plate-reverb', 'changed: "hall" (device)'],
      preset: ['Dark hall', 'changed: "hall" (preset)'],
      params: [{ midDecay: 1.5 }, 'changed: "hall" (params)'],
      effects: [['tape'], 'changed: "hall" (effects)'],
      level: [-3, 'changed: "hall" (level)'],
      moves: [{ level: [-6, 0] }, 'moves now: "hall.level" (over the whole piece)'],
    },
  ],
  'a section': [
    (fields) => ({ sections: { B: fields } }),
    {
      like: ['A', 'changed: section B (like)'],
      bars: [3, '"bass" and "keys" play something else (in B)', 'also changed: section B (bars)'],
      chords: ['G7', 'changed: section B (chords)'],
      play: [{ keys: 'E4:2' }, '"keys" plays something else (in B)'],
      moves: [{ 'keys.level': [-6, 0] }, 'moves now: "keys.level" (in B)'],
      tempo: [90, 'its tempo 100 to 90 BPM, before 100', 'also changed: section B (tempo)'],
      meter: ['8/8', 'changed: section B (meter)'],
      key: ['E minor', 'changed: section B (key)'],
      pickup: [1, 'changed: section B (pickup)'],
      pedal: [{ keys: 'bars' }, 'a pedal now for "keys" (in B)'],
    },
  ],
  'a move': [
    // It goes round, once every so many beats, and what goes from value to value does neither.
    (fields) => {
      const gone = 'values' in fields ? Object.keys(WAVE) : 'hz' in fields ? ['every'] : []
      const others = Object.fromEntries(gone.map((field) => [field, null]))
      return { parts: { bass: { moves: { level: { ...others, ...fields } } } } }
    },
    {
      values: [[-6, 0], 'moves in another way: "bass.level" (straight, over the whole piece)'],
      curve: ['steps', OTHER_WAY],
      lfo: ['square', OTHER_WAY],
      every: [1, OTHER_WAY],
      hz: [3, OTHER_WAY],
      from: [-9, OTHER_WAY],
      to: [-3, OTHER_WAY],
      phase: [0.5, OTHER_WAY],
      fade: [1, OTHER_WAY],
    },
  ],
  'the mix': [
    (fields) => ({ mix: fields }),
    {
      // It is kept as all that it stands for.
      preset: ['Quiet acoustic', 'changed: the mix (effects, loudness, peak, into)'],
      loudness: [-16, 'changed: the mix (loudness)'],
      peak: [-2, 'changed: the mix (peak)'],
      effects: [['saturator'], 'changed: the mix (effects)'],
      into: [-18, 'changed: the mix (into)'],
      fadeIn: [1, 'changed: the mix (fadeIn)'],
      fadeOut: [1, 'changed: the mix (fadeOut)'],
      moves: [{ level: [-6, 0] }, 'moves now: "mix.level" (over the whole piece)'],
    },
  ],
}

/** All that can stand there, by what is told of a field that nothing knows. */
async function knownIn(within: Place[0]): Promise<string[]> {
  const { issues }: CheckedPiece = await checkPiece(
    changePiece(PIECE, within({ zzzz: true })).document,
  )
  const told = issues.find(({ path }) => path.endsWith('zzzz'))?.message ?? ''
  return / here, where (.+) can stand$/.exec(told)?.[1].split(/, | and /) ?? [told]
}

describe('what is told of two versions', () => {
  it.each(Object.entries(PLACES))('names each field of %s', async (_, [within, rows]) => {
    expect(Object.keys(rows).sort()).toEqual((await knownIn(within)).sort())
    for (const [field, [value, ...said]] of Object.entries(rows)) {
      expect(await since(within({ [field]: value })), field).toEqual(said)
    }
  })

  it('names what only one of them has', async () => {
    const more = withIn({
      ...{ groups: { low: { level: -2 } }, spaces: { plate: 'plate-reverb' } },
      ...{ parts: { flute: { sound: 'organ', pan: 0.2 } }, sections: { C: { bars: 1 } } },
    })
    expect(await apart([more, PIECE])).toEqual([
      'changed: "flute" (gone), "low" (gone), "plate" (gone) and section C (gone)',
    ])
    expect(await apart([PIECE, more], 'beside')).toEqual([
      'different: "flute" (here alone), "low" (here alone), "plate" (here alone) and section C (here alone)',
    ])
    expect(await apart([more, PIECE], 'beside')).toEqual([
      'different: "flute" (there alone), "low" (there alone), "plate" (there alone) and section C (there alone)',
    ])
  })

  it('names each thing once, with all its fields, and after what is told in better words', async () => {
    const parts = { bass: { pan: 0.2, sound: 'organ', effects: ['tape'] }, keys: { pedal: 'bars' } }
    const mix = { fadeOut: 2, loudness: -16 }
    expect(await since({ parts, mix, sections: { B: { chords: 'G7', key: 'G major' } } })).toEqual([
      'another sound for "bass"',
      'a pedal now for "keys"',
      'also changed: "bass" (pan, effects), section B (chords, key) and the mix (fadeOut, loudness)',
    ])
  })

  it('takes the same in another order for no change', async () => {
    const turned = Object.fromEntries(Object.entries(STRICT).reverse())
    expect(await apart([PIECE, { ...PIECE, feel: turned }])).toEqual([NOTHING])
  })

  it('does not name again what it tells in dB, the preset of another sound, or of a part that came and a section that went', async () => {
    const level = { parts: { bass: { level: -3 } } }
    expect(await since(level, { bass: -3 })).toEqual(['"bass" -3.0 dB against the rest'])
    const upright = { parts: { bass: { sound: 'string-bass', preset: 'Dark soft upright' } } }
    expect(await since(upright)).toEqual(['another sound for "bass"'])
    const flute = {
      parts: { flute: { sound: 'organ', pan: 0.2, group: 'all' } },
      sections: {
        A: { play: { flute: 'D5:2' }, pedal: { flute: 'bars' }, moves: { 'flute.level': [-6, 0] } },
      },
    }
    expect(await since(flute)).toEqual(['"flute" new'])
    expect(await apart([withIn(flute), PIECE])).toEqual(['"flute" gone'])
    const { A, B } = PIECE.sections as Record<string, JsonObject>
    expect(await apart([PIECE, { ...PIECE, sections: { A }, form: 'A' }])).toEqual([
      'its form A, before A and B',
    ])
    expect(await apart([{ ...PIECE, sections: { A }, form: 'A' }, PIECE])).toEqual([
      'its form A and B, before A',
    ])
    expect(await since({ sections: { C: B }, form: 'A B C' })).toEqual([
      'its form A, B and C, before A and B',
    ])
  })

  it('names what is another in a section that only one of the two forms plays', async () => {
    const [before, after] = [PIECE, withIn({ form: 'A' })]
    const its = { play: { keys: 'E4:2' }, chords: 'G7', pedal: { keys: 'bars' }, bars: 3 }
    for (const [field, value] of Object.entries(its)) {
      const { document } = changePiece(after, { sections: { B: { [field]: value } } })
      expect(await apart([before, document]), field).toEqual([
        ...['its form A, before A and B', `also changed: section B (${field})`],
      ])
      expect(await apart([document, before]), field).toEqual([
        ...['its form A and B, before A', `also changed: section B (${field})`],
      ])
    }
    expect(await apart([before, after])).toEqual(['its form A, before A and B'])
  })

  it('counts the front that two long forms share, and names what comes after it', async () => {
    const said = (was: string, is: string, how?: Compared) => {
      const [before, after] = [was, is].map((form) => ({ ...PIECE, form: [...form].join(' ') }))
      return apart([before, after], how)
    }
    const front = 'ABABABABABAB'
    const from = 'its form after the first 12 sections'
    expect(await said(`${front}AB`, `${front}BA`)).toEqual([`${from} B and A, before A and B`])
    expect(await said(front, `${front}B`, 'beside')).toEqual([`${from} B, there none`])
    expect(await said(`${front}AAAAAAAA`, front)).toEqual([
      `${from} none, before A, A, A, A, A, A and 2 more`,
    ])
    expect(await said(`${front}ABA`, `${front}ABB`)).toEqual([
      'its form after the first 14 sections B, before A',
    ])
    // Where the twelfth is another one both are told from the first on.
    const [same] = await said(`${front}AB`, `${front.slice(0, -1)}AAB`)
    const start = 'A, B, A, B, A, B, A, B, A, B, A'
    expect(same).toBe(`its form ${start}, A and 2 more, before ${start}, B and 2 more`)
  })

  it('names six of them, and counts the rest', async () => {
    const parts = Object.fromEntries([...'abcdefgh'].map((name) => [name, { sound: 'organ' }]))
    expect(await since({ parts })).toEqual([
      'changed: "a" (new), "b" (new), "c" (new), "d" (new), "e" (new), "f" (new) and 2 more',
    ])
  })

  it('makes no list of two that have little in common', async () => {
    const parts = Object.fromEntries([...'abcdefgh'].map((name) => [name, { sound: 'organ' }]))
    const other = withIn({ title: 'Another', parts })
    expect(await apart([PIECE, other], 'beside')).toEqual(['much else is different'])
    expect(await apart([PIECE, other])).toHaveLength(1)
    const near = withIn({ title: 'Another', parts: { bass: { pan: 0.2 } } })
    expect(await apart([PIECE, near], 'beside')).toEqual(['different: "bass" (pan)'])
    // One of its own versions is no stranger, whatever is in it.
    expect(await apart([PIECE, withIn({ parts })], 'beside')).toEqual([
      expect.stringMatching(/^different: "a" \(here alone\).* and 2 more$/),
    ])
  })

  it('takes no part for untouched whose own fields or whose group say something else', async () => {
    const three = { parts: { lead: 'organ', keys: { group: 'all' }, bass: { group: null } } }
    const piece = withIn({ ...three, sections: { A: { play: { lead: 'D5:2' } } } })
    const louder = { bass: 3, keys: 3 }
    const said = async (change: JsonObject, was = piece): Promise<string[]> =>
      apart([was, changePiece(was, change).document], 'since', louder)
    expect(
      await said({ parts: { bass: { effects: ['tape'] } }, groups: { all: { effects: [] } } }),
    ).toEqual([
      '"bass" +3.0 dB and "keys" +3.0 dB against the rest',
      'also changed: "bass" (effects) and "all" (effects)',
    ])
    const { document: grouped } = changePiece(piece, { parts: { bass: { group: 'all' } } })
    expect(await said({ groups: { all: { effects: [] } } }, grouped)).toEqual([
      '"bass" +3.0 dB and "keys" +3.0 dB against the rest',
      'also changed: "all" (effects)',
    ])
    // With nothing to tell them by, most of them are the rest.
    expect(await said({})).toEqual([
      '"lead" -3.0 dB against the rest',
      'the rest +3.0 dB against the whole',
    ])
  })

  it('says why a part moved that only plays something else, and not if a field or a move of its own is another', async () => {
    const second = withIn({ parts: { more: 'organ' }, sections: { A: { play: { more: 'F4:2' } } } })
    const inA = (its: JsonObject): JsonObject => ({ sections: { A: its } })
    const because = ', since "more" shares the place of its role'
    const rows: readonly [change: JsonObject, why: string][] = [
      [{}, because],
      [inA({ play: { keys: 'D5:2' } }), because],
      [inA({ moves: { 'keys.level': [-6, 0] } }), ''],
      [{ parts: { keys: { pan: 0.2 } } }, ''],
    ]
    for (const [change, why] of rows) {
      const its = changePiece(second, change).document
      const said = await apart([PIECE, its], 'since', { keys: -3 })
      expect(said, JSON.stringify(change)).toContain(`"keys" -3.0 dB against the rest${why}`)
    }
  })

  it('sets a part that plays something else beside the one that nobody touched', async () => {
    const change = { sections: { A: { play: { keys: 'D5:2' } } } }
    expect(await since(change, { bass: -2, keys: 0.4 })).toEqual([
      '"keys" plays something else (in A)',
      '"keys" +2.4 dB against the rest',
      'the rest -2.0 dB against the whole',
    ])
  })

  it('tells of another recording under the same name, which no document does', async () => {
    const its = 'another recording for "bass"'
    const since = (change: JsonObject, louder = {}, said = [its]): Promise<string[]> =>
      apart([PIECE, withIn(change)], 'since', louder, { said, parts: ['bass'] })
    expect(await since({})).toEqual([its])
    expect(await since({ parts: { keys: { sound: 'felt-piano', pan: 0.2 } } })).toEqual([
      ...['another sound for "keys"', its, 'also changed: "keys" (pan)'],
    ])
    // That part is not one that nobody touched.
    expect(await since({}, { keys: -3 })).toEqual([
      ...[its, '"bass" +3.0 dB against the rest', 'the rest -3.0 dB against the whole'],
    ])
    // What nobody can put into words is still no reason to say that nothing is different.
    expect(await since({}, {}, [])).toEqual([])
  })
})

describe('what is told of two versions of a sound', () => {
  const SOUND: JsonObject = {
    title: 'A click',
    layers: { body: { kind: 'tone', pitch: 'C4', decay: 0.2 }, air: { kind: 'noise', decay: 0.1 } },
  }
  const kept = (recipe: JsonObject): JsonObject => {
    const { document, issues } = readRecipe(recipe)
    if (!document) throw new Error(issues.map(issueLine).join('\n'))
    return document
  }
  const since = (is: JsonObject): string[] =>
    compareReports(HEARD, HEARD, 'since', [kept(SOUND), kept({ ...SOUND, ...is })])

  it('names its layers and its own fields', () => {
    const { body, air } = SOUND.layers as Record<string, JsonObject>
    expect(since({})).toEqual([NOTHING])
    expect(since({ title: 'Another' })).toEqual([`${NOTHING} but its title`])
    expect(since({ level: -20, tags: ['ui'] })).toEqual(['changed: the sound (level, tags)'])
    expect(since({ layers: { body: { ...body, decay: 0.4 }, hum: air } })).toEqual([
      'changed: "body" (decay), "hum" (new) and "air" (gone)',
    ])
  })

  it('tells of another recording that a layer of it plays', () => {
    const anew = { said: ['another recording for "body"'], parts: ['body'] }
    const of = (is: JsonObject): string[] =>
      compareReports(HEARD, HEARD, 'since', [kept(SOUND), kept({ ...SOUND, ...is })], anew)
    expect(of({})).toEqual(anew.said)
    expect(of({ level: -20 })).toEqual([...anew.said, 'also changed: the sound (level)'])
  })

  it('goes by what was measured where one of the two is a piece', async () => {
    const { piece, document } = await made(PIECE)
    expect(compareReports(HEARD, reportOf(piece), 'beside', [kept(SOUND), document])).toEqual([])
  })
})
