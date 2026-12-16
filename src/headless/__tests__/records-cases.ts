// What both kinds of `Records` are held to, the one in memory and the one on a
// disk: that a record is found again by the very name it was kept under, and
// that nobody can change what is kept without keeping it again.

import { beforeEach, describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type Records } from '../tools/records'

/** Names that a disk, a system or an alphabet could take for one another, or for a path. */
export const AWKWARD = [
  '../../x',
  '/etc/passwd',
  'C:\\Windows\\x',
  '..',
  '.hidden',
  'con',
  'NUL.json',
  '',
  ' ',
  'Late night',
  'late night',
  'Late  night',
  'late-night',
  'a\0b\nc',
  'Caf\u00e9',
  'Cafe',
  '\u591c\u306e\u6e2f',
  '\u{1F3B9}',
  '\u{10428}'.repeat(300),
  'x'.repeat(5000),
]

/** The tests of a kind of `Records`. `begin` gives one in which nothing is kept. */
export function recordsCases(begin: () => Records): void {
  let records: Records

  beforeEach(() => {
    records = begin()
  })

  describe('a record', () => {
    it('is found by the name it was kept under, and is gone when it is dropped', async () => {
      expect(await records.get('profiles', 'Late night')).toBeUndefined()
      expect(await records.all('profiles')).toEqual([])
      await records.keep('profiles', 'Late night', { tracks: [{ loudness: -9.5 }] })
      expect(await records.get('profiles', 'Late night')).toEqual({ tracks: [{ loudness: -9.5 }] })
      expect(await records.drop('profiles', 'Late night')).toBe(true)
      expect(await records.drop('profiles', 'Late night')).toBe(false)
      expect(await records.get('profiles', 'Late night')).toBeUndefined()
      expect(await records.all('profiles')).toEqual([])
    })

    it('takes the place of the one of its name, and of no other', async () => {
      await records.keep('verdicts', 'a', { said: 'first', liked: true })
      await records.keep('verdicts', 'b', { said: 'other' })
      await records.keep('verdicts', 'a', { said: 'second' })
      expect(await records.get('verdicts', 'a')).toEqual({ said: 'second' })
      expect(await records.get('verdicts', 'b')).toEqual({ said: 'other' })
    })

    it('is one of its kind alone', async () => {
      await records.keep('profiles', 'a', { kind: 'profile' })
      await records.keep('rejections', 'a', { kind: 'rejection' })
      expect(await records.get('profiles', 'a')).toEqual({ kind: 'profile' })
      expect(await records.drop('rejections', 'a')).toBe(true)
      expect(await records.all('profiles')).toEqual([{ name: 'a', record: { kind: 'profile' } }])
      expect(await records.get('reels', 'a')).toBeUndefined()
    })

    it('has any name there is, and names that look alike are two', async () => {
      for (const [number, name] of AWKWARD.entries()) {
        await records.keep('reels', name, { number })
      }
      for (const [number, name] of AWKWARD.entries()) {
        expect(await records.get('reels', name), JSON.stringify(name)).toEqual({ number })
      }
      const names = (await records.all('reels')).map(({ name }) => name)
      expect(names).toEqual([...AWKWARD].sort())
    })

    it('is found however its letters are put together', async () => {
      await records.keep('profiles', 'Cafe\u0301', { number: 1 })
      expect(await records.get('profiles', 'Caf\u00e9')).toEqual({ number: 1 })
      expect(await records.all('profiles')).toEqual([{ name: 'Caf\u00e9', record: { number: 1 } }])
    })

    it('stays as it was kept, whatever is done to what went in or came out', async () => {
      const list: JsonObject[] = [{ said: 'the claps are late' }]
      await records.keep('verdicts', 'a', { list })
      list.push({ said: 'no they are not' })
      const out = await records.get('verdicts', 'a')
      ;(out?.list as JsonObject[])[0].said = 'something else'
      const [{ record }] = await records.all('verdicts')
      ;(record.list as JsonObject[]).length = 0
      expect(await records.get('verdicts', 'a')).toEqual({ list: [{ said: 'the claps are late' }] })
    })

    it('holds words as they were said, with every sign in them', async () => {
      const said = 'They said: "too \\ late"\n\tand \u2028 more \u{1F3B9} '.repeat(200)
      await records.keep('verdicts', 'a', { said })
      expect(await records.get('verdicts', 'a')).toEqual({ said })
    })
  })

  it('are told in the order of their names, whenever they were kept', async () => {
    for (const name of ['b', 'c', 'a', 'B', '10', '9']) {
      await records.keep('profiles', name, { name })
    }
    const names = (await records.all('profiles')).map(({ name }) => name)
    expect(names).toEqual(['10', '9', 'B', 'a', 'b', 'c'])
  })

  it('that are kept at once are all kept', async () => {
    const names = Array.from({ length: 40 }, (_, number) => `verdict ${number}`)
    await Promise.all(names.map((name) => records.keep('verdicts', name, { name })))
    expect((await records.all('verdicts')).map(({ name }) => name)).toEqual([...names].sort())
  })
}
