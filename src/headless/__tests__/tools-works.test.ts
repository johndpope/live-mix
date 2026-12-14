// What was made and what it is called: how a title becomes a name that is also
// the name of a folder, how a name that a model wrote is read, and that works
// kept in memory are found again by it. The folder on a disk is held to the
// same in `node/__tests__/output.test.ts`.

import { describe, expect, it } from 'vitest'

import { memoryWorks } from '../tools/memory-works'
import {
  nameOfTitle,
  readWorkName,
  versionName,
  type WorkKind,
  type WorkName,
} from '../tools/works'
import { worksCases, workOf } from './works-cases'

describe('the name of a title', () => {
  const names = (titles: Readonly<Record<string, string>>, kind: WorkKind = 'piece') => {
    for (const [title, name] of Object.entries(titles)) {
      expect(nameOfTitle(title, kind), JSON.stringify(title)).toBe(name)
    }
  }

  it('is its letters and digits in lower case, with one dash where anything else stood', () => {
    names({
      'Harbour at six': 'harbour-at-six',
      '  Harbour -- at_six!? ': 'harbour-at-six',
      'Rain (2nd take)': 'rain-2nd-take',
      'Caf\u00e9 \u00c5ngstr\u00f6m': 'cafe-angstrom',
      'Ночь у моря': 'ночь-у-моря',
      夜の港: '夜の港',
      '٣ ليال': '٣-ليال',
    })
  })

  it('leads nowhere but into a folder of that name', () => {
    names({
      '../../x': 'x',
      '/etc/passwd': 'etc-passwd',
      'C:\\Windows\\x': 'c-windows-x',
      '~/x': 'x',
      'x/..': 'x',
      '.hidden': 'hidden',
      'a\0b\nc': 'a-b-c',
    })
  })

  it('is the kind where there is no letter in it, and has the kind after it where systems keep it', () => {
    names({ '': 'piece', '...': 'piece', '\u{1F3B9}': 'piece', con: 'con-piece', Aux: 'aux-piece' })
    names({ '!!!': 'sound', LPT1: 'lpt1-sound', console: 'console' }, 'sound')
  })

  it('is 48 signs long at most, and ends with a whole word where it can', () => {
    names({
      [`${'a'.repeat(20)} ${'b'.repeat(20)} ${'c'.repeat(20)}`]: `${'a'.repeat(20)}-${'b'.repeat(20)}`,
      [`${'a'.repeat(20)} ${'b'.repeat(27)} c`]: `${'a'.repeat(20)}-${'b'.repeat(27)}`,
      ['\u{10428}'.repeat(300)]: '\u{10428}'.repeat(48),
    })
  })
})

describe('a name as it is written', () => {
  it('is read with its version and its variation, and as a title too', () => {
    const read = (text: string, name: WorkName) => expect(readWorkName(text), text).toEqual(name)
    read('harbour-at-six', { name: 'harbour-at-six' })
    read('Harbour at six', { name: 'harbour-at-six' })
    read(' harbour-at-six@2 ', { name: 'harbour-at-six', version: 2 })
    read('harbour-at-six@draft', { name: 'harbour-at-six', version: 'draft' })
    read('footstep@2-3', { name: 'footstep', version: 2, variation: 3 })
    read('../x@0', { name: 'x', version: 0 })
    read('x@-1', { name: 'x-1' })
    read('x@1000000', { name: 'x-1000000' })
    read('a@b@3', { name: 'a-b', version: 3 })
  })

  it('is read back from how it is put together', () => {
    for (const version of [1, 20, 999_999, 'draft'] as const) {
      expect(readWorkName(versionName('harbour-at-six', version))).toEqual({
        name: 'harbour-at-six',
        version,
      })
    }
  })
})

describe('works in memory', () => {
  worksCases(() => memoryWorks())

  it('say that nothing has been made yet, where that is so', async () => {
    const wrong = 'There is nothing named "rain": nothing has been made yet.'
    expect(await memoryWorks().open('rain')).toEqual({ wrong, near: [] })
    await expect(memoryWorks().audio('rain')).rejects.toThrow(new Error(wrong))
  })

  it('say of no file where it is, since there is none', async () => {
    const kept = await memoryWorks().keep(workOf('Rain'), [])
    expect(kept).not.toHaveProperty('files')
  })
})
