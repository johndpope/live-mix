// What is said of two works that play something else under the same names, by
// what is kept of each: its document, and what tells its recordings from others.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { playedAnew } from '../tools/played-anew'
import { type WorkKind } from '../tools/works'

/** The ids of two sounds of a library. A part names one by that. */
const [BELLS, KIT] = ['lib:abcdefghijkl', 'lib:mnopqrstuvwx']

/** What was made: what each part plays, by its name, and what tells the recordings of each. */
interface Its {
  readonly parts: Readonly<Record<string, JsonObject>>
  readonly plays?: Readonly<Record<string, string>>
  readonly kind?: WorkKind
  readonly liveMix?: string
}

const work = ({ parts, plays, kind = 'piece', liveMix = '1.0.0' }: Its) => ({
  ...{ kind, liveMix, document: { [kind === 'sound' ? 'layers' : 'parts']: parts } },
  recordings: plays && [...new Set(Object.values(plays))].sort(),
})

/** What is said of the second beside the first, where it is known which of its parts plays what. */
const named = (before: Its, after: Its) =>
  playedAnew(work(before), work(after), new Map(Object.entries(after.plays ?? {})))
/** The same where it is not, as of two that were kept. */
const unnamed = (before: Its, after: Its) => playedAnew(work(before), work(after))

const TAKE = { take: { sound: './take.wav' } }
const NOT_SAID = { said: [], parts: [] }
const SOMEWHERE = {
  said: ['a sound in it is another one under the same name, or is taken for something else'],
  parts: [],
}

describe('two works that play the same', () => {
  it('have nothing said of them, and neither have two of which one has not kept what it plays', () => {
    const its = { parts: TAKE, plays: { take: 'a 1' } }
    for (const [before, after] of [
      [its, its],
      [its, { parts: TAKE }],
      [{ parts: TAKE }, its],
    ]) {
      expect(named(before, after)).toBeUndefined()
      expect(unnamed(before, after)).toBeUndefined()
    }
  })
})

describe('what is known by the part that plays it', () => {
  it('is another recording where a part names the same file', () => {
    const before = { parts: TAKE, plays: { take: 'a 1' } }
    expect(named(before, { parts: TAKE, plays: { take: 'b 1' } })).toEqual({
      said: ['another recording for "take"'],
      parts: ['take'],
    })
    // Whatever else the part says of it by then.
    const lead = { take: { sound: './take.wav', role: 'lead' } }
    expect(named(before, { parts: lead, plays: { take: 'b 2' } })?.parts).toEqual(['take'])
    // The recording that another part had can lie there now.
    const both = { take: { sound: './take.wav' }, door: { sound: 'Door 2.wav' } }
    const had = { parts: both, plays: { take: 'a 1', door: 'b 2' } }
    expect(named(had, { parts: both, plays: { take: 'b 1', door: 'b 2' } })?.parts).toEqual([
      'take',
    ])
    expect(named(had, { parts: both, plays: { take: 'a 1', door: 'c 2' } })?.parts).toEqual([
      'door',
    ])
  })

  it('is what a sound of the library is taken for, where a part names that', () => {
    const parts = { bells: { sound: BELLS }, kit: { sound: KIT } }
    const before = { parts, plays: { bells: `${BELLS} 1`, kit: `${KIT} 1` } }
    expect(named(before, { parts, plays: { bells: `${BELLS} 2`, kit: `${KIT} 1` } })).toEqual({
      said: ['the sound of "bells" is taken for something else'],
      parts: ['bells'],
    })
    // One that is held has a note and a loop, and those tell it from others as well.
    expect(named(before, { parts, plays: { bells: 'other 2', kit: `${KIT} 1` } })?.said).toEqual([
      'the sound of "bells" is taken for something else',
    ])
  })

  it('is nothing where the part says it otherwise, which its document tells', () => {
    const file = { sound: './take.wav' }
    const before = { parts: { take: file }, plays: { take: 'a 1' } }
    for (const take of [
      { ...file, role: 'lead' },
      { ...file, params: { attack: 0.1 } },
      { ...file, preset: 'Soft' },
    ]) {
      expect(named(before, { parts: { take }, plays: { take: 'a 2' } })).toEqual(NOT_SAID)
    }
    const other = { parts: { take: { sound: './other.wav' } }, plays: { take: 'b 1' } }
    expect(named(before, other)).toEqual(NOT_SAID)
    const bells = { parts: { bells: { sound: BELLS } }, plays: { bells: `${BELLS} 1` } }
    const lead = { bells: { sound: BELLS, role: 'lead' } }
    expect(named(bells, { parts: lead, plays: { bells: `${BELLS} 2` } })).toEqual(NOT_SAID)
    // A part that was not there before plays nothing anew.
    const more = { parts: { ...TAKE, new: file }, plays: { take: 'a 1', new: 'a 2' } }
    expect(named(before, more)).toEqual(NOT_SAID)
  })

  it('is said once for all of a kind, the files first, and names no more than can be read', () => {
    const names = 'abcdefgh'.split('')
    const its = (samples: string, taken: string) => ({
      parts: {
        bells: { sound: BELLS },
        ...Object.fromEntries(names.map((name) => [name, { sound: `./${name}.wav` }])),
      },
      plays: {
        bells: `${BELLS} ${taken}`,
        ...Object.fromEntries(names.map((name) => [name, `${name}${samples} 1`])),
      },
    })
    expect(named(its('old', '1'), its('new', '2'))).toEqual({
      said: [
        'another recording for "a", "b", "c", "d", "e", "f" and 2 more',
        'the sound of "bells" is taken for something else',
      ],
      parts: [...names, 'bells'],
    })
  })

  it('has no part to name where what was made here, or comes with the package, is another', () => {
    for (const sound of ['short@1', 'owl']) {
      const parts = { it: { sound } }
      const [before, after] = ['a 1', 'b 1'].map((it) => ({ parts, plays: { it } }))
      expect(named(before, after), sound).toEqual(SOMEWHERE)
    }
  })
})

describe('what is only known of all that is played', () => {
  it('is another one where more is new than what the parts say', () => {
    const before = { parts: TAKE, plays: { take: 'a 1' } }
    expect(unnamed(before, { parts: TAKE, plays: { take: 'b 1' } })).toEqual(SOMEWHERE)
    expect(unnamed(before, { parts: TAKE, plays: { take: 'a 2' } })).toEqual(SOMEWHERE)
    // Another name can lead to it.
    const door = { parts: { take: { sound: './door.wav' } }, plays: { take: 'b 1' } }
    expect(unnamed(before, door)).toEqual(NOT_SAID)
    const both = { parts: { ...TAKE, door: { sound: './door.wav' } } }
    expect(unnamed(before, { ...both, plays: { take: 'a 1', door: 'b 1' } })).toEqual(NOT_SAID)
    expect(unnamed(before, { ...both, plays: { take: 'c 1', door: 'b 1' } })).toEqual(SOMEWHERE)
    expect(unnamed({ ...both, plays: { take: 'c 1', door: 'b 1' } }, before)).toEqual(SOMEWHERE)
    // What the other part plays can lie at its place by now, so that nothing new came and one went.
    const two = { ...both, plays: { take: 'a 1', door: 'b 1' } }
    expect(unnamed(two, { ...both, plays: { take: 'a 1', door: 'a 1' } })).toEqual(SOMEWHERE)
  })

  it('goes by the name of a part too, which can say what it is in the mix', () => {
    const before = { parts: TAKE, plays: { take: 'a 1' } }
    const bass = { parts: { bass: TAKE.take }, plays: { bass: 'a 2' } }
    expect(unnamed(before, bass)).toEqual(NOT_SAID)
  })

  it('counts no part that the package plays, which has no recording', () => {
    const its = (cutoff: number, take: string) => ({
      parts: { ...TAKE, bass: { sound: 'ladder-bass', params: { cutoff } } },
      plays: { take },
    })
    expect(unnamed(its(300, 'a 1'), its(900, 'b 1'))).toEqual(SOMEWHERE)
  })

  it('is said of the layers of a sound, and of a game where nothing in its bank is another', () => {
    const [before, after] = ['a', 'b'].map((take): Its => ({
      kind: 'sound',
      parts: TAKE,
      plays: { take },
    }))
    expect(unnamed(before, after)).toEqual(SOMEWHERE)
    expect(named(before, after)?.said).toEqual(['another recording for "take"'])
    const game = { ...before, kind: 'rehearsal' } as const
    expect(unnamed(game, { ...after, kind: 'rehearsal' })).toEqual(SOMEWHERE)
    const louder = { take: { ...TAKE.take, level: 3 } }
    expect(unnamed(game, { ...after, kind: 'rehearsal', parts: louder })).toEqual(NOT_SAID)
  })
})

it('says nothing where another live-mix made one of them, which can hear the same file otherwise', () => {
  const its = (take: string, liveMix?: string): Its => ({ parts: TAKE, plays: { take }, liveMix })
  expect(named(its('a 1'), its('b 1', '1.1.0'))).toEqual(NOT_SAID)
  expect(unnamed(its('a 1'), its('b 1', '1.1.0'))).toEqual(NOT_SAID)
  // One that does not say which made it is taken to be of the same.
  const unsaid = { ...work(its('a 1')), liveMix: undefined }
  expect(playedAnew(unsaid, work(its('b 1')))).toEqual(SOMEWHERE)
})
