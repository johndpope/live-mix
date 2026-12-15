// Records in memory. The ones on a disk are held to the same in
// `node/__tests__/records.test.ts`.

import { describe, expect, it } from 'vitest'

import { memoryRecords, recordOf } from '../tools/records'
import { recordsCases } from './records-cases'

describe('records in memory', () => {
  recordsCases(memoryRecords)
})

describe('the name of what is kept beside a work', () => {
  const name = 'harbour-at-six@2'
  const document = { title: 'Harbour at six', parts: { keys: { level: -3, pan: 0.2 } } }

  it('begins with that of the work, for a person who looks for it', () => {
    expect(recordOf({ name, document })).toMatch(/^harbour-at-six@2 [a-z2-7]{12}$/)
  })

  it('is the same however the document is written', () => {
    const written = { parts: { keys: { pan: 0.2, level: -3 } }, title: 'Harbour at six' }
    expect(recordOf({ name, document: written })).toBe(recordOf({ name, document }))
    const read = JSON.parse(JSON.stringify({ ...document, key: undefined })) as typeof document
    expect(recordOf({ name, document: read })).toBe(recordOf({ name, document }))
  })

  it('is another one for another document, though the name of the work is the same', () => {
    const louder = { ...document, parts: { keys: { level: -2, pan: 0.2 } } }
    expect(recordOf({ name, document: louder })).not.toBe(recordOf({ name, document }))
    expect(recordOf({ name: 'harbour-at-six@3', document })).not.toBe(recordOf({ name, document }))
  })
})
