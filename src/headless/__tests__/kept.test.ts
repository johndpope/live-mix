// What a reel and a trial are kept with, for whoever reads the answers to them.

import { beforeEach, describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import {
  asDocument,
  keepReel,
  readReel,
  readTrial,
  type ReelDocument,
  type ReelRecord,
  reelRecord,
  reelsMade,
  type TrialDocument,
} from '../listening/kept'
import { memoryRecords, type Records } from '../tools/records'

const REEL: ReelDocument = {
  title: 'Reel of Harbour at six',
  of: 'harbour-at-six@2',
  places: [
    {
      ...{ number: 1, question: 'Is the pad gone here?', code: 'hidden_part' },
      at: { seconds: 24.5, lasts: 5, section: 'B', bar: 9, beat: 1 },
    },
    { number: 2, question: 'Is it dark here?', code: 'dark', at: { seconds: 40 } },
  ],
}
const BLIND: ReelDocument = {
  ...{ title: 'Reel of Harbour at six', of: 'harbour-at-six@2', blind: true },
  places: [1, 2, 3].map((number) => ({ number, question: 'Is something wrong here?' })),
}
const TRIAL: TrialDocument = {
  ...{ title: 'Trial of chords', as: 'chords', tempo: 92, key: 'A minor' },
  sounds: [
    { number: 1, id: 'felt-piano', name: 'Felt Piano' },
    { number: 2, id: 'dyad', preset: 'Slow glass', name: 'Slow glass' },
    { number: 3, id: 'lib:aaaabbbbcccc', name: 'Upright soft' },
  ],
}
const read = (its: ReelDocument | TrialDocument): JsonObject =>
  JSON.parse(JSON.stringify(asDocument(its))) as JsonObject

describe('the document of a reel', () => {
  it.each([REEL, BLIND])('is read as it was written', (reel) => {
    expect(readReel({ kind: 'reel', document: read(reel) })).toEqual(reel)
  })

  it('is that of a reel and of nothing else', () => {
    expect(readReel({ kind: 'piece', document: read(REEL) })).toBeUndefined()
    expect(readTrial({ kind: 'reel', document: read(REEL) })).toBeUndefined()
  })

  it.each<[string, JsonObject]>([
    ['has no places', { of: 'harbour-at-six@2' }],
    ['has places that are no list', { of: 'harbour-at-six@2', places: {} }],
    ['has a place with no number', { of: 'x@1', places: [{ question: 'Is it dark here?' }] }],
    ['has a place that asks nothing', { of: 'x@1', places: [{ number: 1 }] }],
    ['is of nothing', { places: [{ number: 1, question: 'Is it dark here?' }] }],
  ])('is none where it %s: a person can have changed it', (_, document) => {
    expect(readReel({ kind: 'reel', document: { title: 'A reel', ...document } })).toBeUndefined()
  })
})

describe('the document of a trial', () => {
  it('is read as it was written', () => {
    expect(readTrial({ kind: 'trial', document: read(TRIAL) })).toEqual(TRIAL)
  })

  it.each<[string, JsonObject]>([
    ['has no sounds', {}],
    ['has a sound with no id', { sounds: [{ number: 1, name: 'Felt Piano' }] }],
    ['has a sound with no name', { sounds: [{ number: 1, id: 'felt-piano' }] }],
    ['has a sound with no number', { sounds: [{ id: 'felt-piano', name: 'Felt Piano' }] }],
  ])('is none where it %s', (_, more) => {
    const { title, as } = TRIAL
    expect(readTrial({ kind: 'trial', document: { title, as, ...more } })).toBeUndefined()
  })

  it('is none of a piece', () => {
    expect(readTrial({ kind: 'piece', document: read(TRIAL) })).toBeUndefined()
  })
})

describe('what is kept of a reel', () => {
  let records: Records
  beforeEach(() => {
    records = memoryRecords()
  })

  const reel = { name: 'reel-of-harbour-at-six@1', document: read(BLIND) }
  const truth: ReelRecord = {
    ...{ name: reel.name, of: 'harbour-at-six@2', blind: true, when: '2026-12-15T17:00:00.000Z' },
    truth: [
      { number: 1, what: 'clean', at: { seconds: 12, section: 'A', bar: 5, beat: 1 } },
      {
        ...{ number: 2, what: 'spoilt', at: { seconds: 30, section: 'B', bar: 13, beat: 1 } },
        ...{ said: '"pad" is turned down 12 dB', fault: 'turned_down', strength: 12, unit: 'dB' },
      },
      {
        ...{ number: 3, what: 'found', at: { seconds: 50 }, code: 'hidden_part' },
        said: '"bell" is covered in B',
      },
    ],
    everywhere: ['nothing in it stands in a room'],
  }

  it('is found again for that very reel', async () => {
    expect(await reelRecord(records, reel)).toBeUndefined()
    await keepReel(records, reel, truth)
    expect(await reelRecord(records, reel)).toEqual(truth)
    // The first of another piece that has the same title.
    const other = { ...reel, document: read({ ...BLIND, of: 'harbour-at-six@3' }) }
    expect(await reelRecord(records, other)).toBeUndefined()
  })

  it('is counted, one for each reel that was made', async () => {
    expect(await reelsMade(records)).toEqual([])
    await keepReel(records, reel, truth)
    const plain: ReelRecord = {
      ...{ name: 'reel-of-rain@1', of: 'rain@1', blind: false, when: '2026-12-15T18:00:00.000Z' },
    }
    await keepReel(records, { name: plain.name, document: read(REEL) }, plain)
    expect((await reelsMade(records)).map(({ name, blind }) => [name, blind])).toEqual([
      ['reel-of-harbour-at-six@1', true],
      ['reel-of-rain@1', false],
    ])
  })

  it('is passed over where nobody can read it', async () => {
    await records.keep('reels', 'something else', { of: 5 })
    expect(await reelsMade(records)).toEqual([])
  })
})
