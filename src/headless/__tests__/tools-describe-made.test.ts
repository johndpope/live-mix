// Something that was made here, as it is told to whoever goes on from it: its
// versions, its files, how a change to it is sent, how a piece plays it, and
// the document it was made from.

import { describe, expect, it } from 'vitest'
import { type JsonObject } from '../../core/json'
import { draftTold, madeLine, madeTold, type Telling } from '../tools/describe-made'
import { type KeptWork, type ListedWork, type WorkKind } from '../tools/works'
import { workOf } from './works-cases'

const PIECE: JsonObject = { format: 1, title: 'Harbour at six', parts: { keys: {}, bass: {} } }

type Made = Partial<KeptWork> & { readonly seconds?: number; readonly loop?: boolean }

/** The second version of something, which lasts for `seconds`. A piece goes round where `loop` is true. */
function kept({ seconds = 130.4, loop = false, ...over }: Made = {}): KeptWork {
  const work = workOf('Harbour at six', 1, over.kind)
  const { report } = work
  const whole = { ...report.whole, seconds }
  // Of what is measured of a piece nothing else is told here.
  const piece = { loop } as unknown as KeptWork['report']['piece']
  return {
    ...{ ...work, document: PIECE, name: 'harbour-at-six@2', variations: 1 },
    report: { ...report, whole, ...(work.kind === 'piece' && { piece }) },
    ...over,
  }
}
const listedAs = (versions: readonly number[], name = 'harbour-at-six'): ListedWork => ({
  ...{ name, kind: 'piece', title: 'Harbour at six', versions, document: PIECE },
})
const told = (made?: Made, { all = [listedAs([2])], isAlone = true }: Partial<Telling> = {}) =>
  madeTold(kept(made), { all, isAlone }).split('\n- ')
const line = (label: string, ...asked: Parameters<typeof told>): string | undefined =>
  told(...asked)
    .find((each) => each.startsWith(label))
    ?.slice(label.length)

describe('something that was made, in one line', () => {
  it.each<[string, WorkKind, number | undefined]>([
    ['a piece that was made here, 2:10', 'piece', 130.4],
    ['a piece that was made here, 1:00', 'piece', 60],
    ['a sound that was made here, 59.9 s', 'sound', 59.9],
    ['a sound that was made here, 0.46 s', 'sound', 0.456],
    ['a rehearsal that was not made yet', 'rehearsal', undefined],
  ])('is %s', (expected, kind, seconds) => {
    expect(madeLine({ name: 'rain@1', kind, title: 'Rain' }, seconds)).toBe(
      `rain@1 "Rain": ${expected}`,
    )
  })
})

describe('something that was made, as a whole', () => {
  it('has its versions and its files, how it is gone on with, and its document', () => {
    const files = {
      audio: ['/out/six/6.wav'],
      picture: '/out/six/6.png',
      document: '/out/six/6.json',
    }
    expect(
      told(
        { files, from: 'harbour-at-six@1' },
        { all: [listedAs([1, 2, 3]), listedAs([9], 'rain')] },
      ),
    ).toEqual([
      'harbour-at-six@2 "Harbour at six": a piece that was made here, 2:10, changed from harbour-at-six@1',
      'there are versions 1 to 3 of it',
      'file: /out/six/6.wav',
      'picture: /out/six/6.png',
      'what was measured of it: make_music with {"from":"harbour-at-six@2"}',
      'a change to it: make_music with {"from":"harbour-at-six@2","change":{"parts":{"keys":{"level":-3}}}}',
      'to play it in a piece: a part with {"sound":"harbour-at-six@2"}, and in a section {"hold":true}, which plays it once from its start',
      `its document: ${JSON.stringify(PIECE)}`,
    ])
  })

  it('says nothing of versions where there is only this one, and of files where there are none', () => {
    expect(told()).toHaveLength(5)
    expect(line('there are ')).toBeUndefined()
    // It can be gone by the time that the others are listed.
    expect(line('there are ', undefined, { all: [] })).toBeUndefined()
  })

  it('names its variations, which are measured by their names', () => {
    expect(line('it has ', { kind: 'sound', variations: 6 })).toBe(
      '6 variations, harbour-at-six@2-1 to harbour-at-six@2-6, and measure_audio measures one by its name',
    )
    expect(line('it has ', { kind: 'sound' })).toBeUndefined()
  })
})

describe('a change to it', () => {
  it('has its first layer or part in it, and is left open where it has none', () => {
    const change = (made: Made) => line('a change to it: ', made)
    const layers = { layers: { drops: {}, far: {} } }
    expect(change({ kind: 'sound', document: layers })).toBe(
      'make_sound with {"from":"harbour-at-six@2","change":{"layers":{"drops":{"level":-3}}}}',
    )
    for (const parts of [undefined, {}, 'none', null, ['keys']] as JsonObject[string][]) {
      const document = { title: 'It', ...(parts !== undefined && { parts }) }
      expect(change({ document }), JSON.stringify(parts)).toBe(
        'make_music with {"from": "harbour-at-six@2", "change": {…}}',
      )
    }
  })
})

describe('in a piece', () => {
  const HELD = '{"hold":true}'
  const ONCE = '{"hold":true}, which plays it once from its start'
  const played = (made: Made) => line('to play it in a piece: ', made)
  const sound = (seconds: number, loop?: boolean): Made => ({
    ...{ kind: 'sound', seconds, document: { layers: {}, ...(loop !== undefined && { loop }) } },
  })
  const cymbal = (more?: JsonObject): Made => ({
    ...{ kind: 'sound', seconds: 12 },
    document: { title: 'My ride', layers: { plate: { kind: 'cymbal', ...more } } },
  })

  it.each<[string, string, Made]>([
    ['a sound that is short is struck', '"x... x..."', sound(3.9)],
    ['one that lasts is played once', ONCE, sound(4)],
    ['one that does not go round as well', ONCE, sound(12, false)],
    ['one that goes round is held', HELD, sound(12, true)],
    ['a short one too', HELD, sound(2, true)],
    ['a cymbal is struck, however long it rings', '"x... x..."', cymbal()],
    ['one that mallets roll on is played once', ONCE, cymbal({ roll: 3 })],
    ['a piece that goes round is held', HELD, { loop: true }],
    ['a short piece is played once', ONCE, { seconds: 2 }],
  ])('%s', (_, expected, made) => {
    expect(played(made)).toBe(
      `a part with {"sound":"harbour-at-six@2"}, and in a section ${expected}`,
    )
  })

  it('no part plays a rehearsal', () => {
    expect(played({ kind: 'rehearsal' })).toBeUndefined()
    expect(line('what was measured of it: ', { kind: 'rehearsal' })).toBe(
      'rehearse_game_audio with {"from":"harbour-at-six@2"}',
    )
  })

  it.each(['reel', 'trial'] as const)(
    'no part plays a %s, and nothing is changed in one',
    (kind) => {
      expect(played({ kind })).toBeUndefined()
      expect(line('a change to it: ', { kind })).toBeUndefined()
      expect(line('what was measured of it: ', { kind })).toBe(
        'measure_audio with {"of":"harbour-at-six@2"}',
      )
    },
  )
})

describe('its document', () => {
  /** A document of so many letters as it is told. */
  const long = (letters: number): JsonObject => ({ about: 'a'.repeat(letters - 12) })
  const files = { audio: [], document: '/out/six/6.json' }

  it('is told whole beside others as long as it is not long', () => {
    const beside = (letters: number) =>
      told({ document: long(letters) }, { isAlone: false }).at(-1) ?? ''
    expect(beside(8000)).toBe(`its document: ${JSON.stringify(long(8000))}`)
    expect(beside(8001)).toBe(
      'its document has 8,001 letters, and is told to whoever asks for it alone',
    )
  })

  it('is told whole where it is asked for alone, and is cut off where it has no end', () => {
    expect(told({ document: long(60_000) }).at(-1)).toHaveLength(60_000 + 'its document: '.length)
    const cut = told({ document: long(60_001), files }).at(-1) ?? ''
    expect(cut).toMatch(
      /^its document, of which this is the beginning\. It has 60,001 letters, and all of it is in \/out\/six\/6\.json: \{"about":"a+"$/,
    )
    expect(cut.slice(cut.indexOf('{'))).toHaveLength(60_000)
    expect(told({ document: long(60_001) }).at(-1)).toContain('It has 60,001 letters: {"about":"a')
  })

  it('is cut off behind a whole sign, where one takes two characters', () => {
    const about = `${'a'.repeat(60_000 - '{"about":"'.length - 1)}👏👏`
    expect(told({ document: { about } }).at(-1)).toMatch(/: \{"about":"a+$/)
  })
})

describe('a draft', () => {
  it('is told with how it is made, how it is changed and what stands in it', () => {
    const draft = { name: 'not-yet@draft', kind: 'piece', title: 'Not yet' } as const
    expect(draftTold({ ...draft, document: PIECE }, true).split('\n- ')).toEqual([
      'not-yet@draft "Not yet": a piece that was not made yet',
      'to make it, or to be told what is wrong with it: make_music with {"from":"not-yet@draft"}',
      'a change to it: make_music with {"from":"not-yet@draft","change":{"parts":{"keys":{"level":-3}}}}',
      `its document: ${JSON.stringify(PIECE)}`,
    ])
    const long = { about: 'a'.repeat(9000) }
    expect(draftTold({ ...draft, document: long }, false)).toMatch(
      /\n- its document has 9,012 letters, and is told to whoever asks for it alone$/,
    )
  })
})
