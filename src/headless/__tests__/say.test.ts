// How a text that is long is cut: between two signs, whatever those are made
// of, and behind a whole word where there is one.

import { describe, expect, it, vi } from 'vitest'

import { listedShort, short } from '../report/say'
import { cutAt, quoted, quotedUpTo } from '../say'
import { whySaid } from '../tools/say-rejected'

/** One sign each, and all of them several characters: two halves, an accent of its own, a flag, and four people joined to one. */
const SIGNS = ['👏', 'é', '🇳🇱', '👩‍👩‍👧‍👦']

/** Whether there is nothing in it but whole signs of a text, in its order. */
const isWhole = (cut: string, all: readonly string[]): boolean =>
  all.some((_, n) => all.slice(0, n).join('') === cut) || cut === all.join('')

describe('a text that is cut', () => {
  it.each(SIGNS)('has no part of a sign at its end: %s', (sign) => {
    for (let before = 0; before < 12; before += 1) {
      const all = [
        ...Array.from({ length: before }, () => 'x'),
        ...Array(12).fill(sign),
      ] as string[]
      const cut = cutAt(all.join(''), 14)
      expect(isWhole(cut, all)).toBe(true)
      expect(cut.length).toBeLessThanOrEqual(14)
      expect(cut.length + sign.length).toBeGreaterThan(14)
    }
  })

  it.each(SIGNS)('has whole signs where it is why a sound was rejected: %s', (sign) => {
    for (let before = 1; before < 12; before += 1) {
      const all = ['x'.repeat(before), ...Array<string>(200).fill(sign)]
      const [, told = ''] = /^\("(.*) …"\)$/.exec(whySaid({ why: all.join('') })) ?? []
      expect(isWhole(told, all)).toBe(true)
    }
  })

  it('is told with whole signs in a message, in a table and in what a person said', () => {
    for (let before = 0; before < 60; before += 1) {
      const text = 'x'.repeat(before) + '👏'.repeat(120)
      const told = [quoted(text), quotedUpTo(text, 60), short(text), listedShort([quoted(text)])]
      for (const each of told) {
        // JSON writes half of one as its number.
        expect(each).not.toMatch(/\\ud[89a-f]|\p{Surrogate}/iu)
        expect(each).toContain('...')
      }
    }
  })

  it('has whole signs also where most of it is the space between its words', () => {
    // Its last sign begins at 199 characters, and no more than 200 are read.
    expect(quoted(`a${' '.repeat(198)}👏`)).toBe('"a"')
  })

  it('is looked at no further than it is told, however long it is', () => {
    const looked = vi.spyOn(Intl.Segmenter.prototype, 'segment')
    quoted('👏'.repeat(100_000))
    expect(looked).toHaveBeenCalled()
    for (const [text] of looked.mock.calls) expect(text.length).toBeLessThan(210)
    looked.mockRestore()
  })

  it('is as it was where there is room for it', () => {
    expect(cutAt('👏👏', 4)).toBe('👏👏')
    expect(quotedUpTo('  as\n said  ', 7)).toBe('"as said"')
    expect(short('a name of 24 characters.')).toBe('a name of 24 characters.')
    expect(quoted('x'.repeat(48))).toBe(`"${'x'.repeat(48)}"`)
    expect(quoted('x'.repeat(49))).toBe(`"${'x'.repeat(45)}..."`)
  })
})

describe('a link in a message', () => {
  it('ends behind its question mark: what follows can open what the link leads to', () => {
    expect(quoted('https://files.example/a.wav?signature=b71d04')).toBe(
      '"https://files.example/a.wav?..."',
    )
    expect(quoted('of HTTP://files.example/?b71d04 and more')).toBe(
      '"of HTTP://files.example/?... and more"',
    )
  })

  it('has nothing in it that opens what it leads to, wherever in it that stands', () => {
    for (const [link, said] of [
      ['https://me:b71d04@files.example/a.wav', 'https://...@files.example/a.wav'],
      ['https://files.example/a.wav#key=b71d04', 'https://files.example/a.wav#...'],
      ['https://me@files.example/a.wav?b71d04#x', 'https://...@files.example/a.wav?...'],
      ['http://files.example?key=b71d04', 'http://files.example?...'],
      ['ftp://me:b71d04@files.example/a.wav', 'ftp://...@files.example/a.wav'],
      ['s3://sounds/a.wav?signature=b71d04', 's3://sounds/a.wav?...'],
    ]) {
      expect(quoted(link)).toBe(`"${said}"`)
    }
    // An @ behind the name of the computer is one of the path.
    expect(quoted('https://files.example/@me/a.wav')).toBe('"https://files.example/@me/a.wav"')
  })

  it('is whole where nothing follows, and so is a text with no link in it', () => {
    for (const text of ['https://files.example/a.wav', 'http://files.example/a?', 'who?what=1']) {
      expect(quoted(text)).toBe(`"${text}"`)
    }
    // A file on this computer can be called so.
    expect(quoted('file:///srv/who?.wav')).toBe('"file:///srv/who?.wav"')
  })
})

describe('what a person said, with so much room', () => {
  it('ends behind a whole word, also where the room ends right behind one', () => {
    expect(quotedUpTo('one two three', 9)).toBe('"one two..."')
    expect(quotedUpTo('one two three', 7)).toBe('"one two..."')
    expect(quotedUpTo('one two three', 6)).toBe('"one..."')
  })

  it('has less of it where a sign is written as two', () => {
    expect(quotedUpTo('a "b" c', 9)).toBe(String.raw`"a \"b\" c"`)
    expect(quotedUpTo('a "b" c', 8)).toBe(String.raw`"a \"b\"..."`)
    expect(quotedUpTo('a "b" c', 7)).toBe(String.raw`"a \"b\"..."`)
    expect(quotedUpTo('a "b" c', 6)).toBe('"a..."')
    expect(quotedUpTo(String.raw`c:\a\b`, 6)).toBe(String.raw`"c:\\a..."`)
  })

  it('is cut between two signs where no space stands between its words', () => {
    expect(quotedUpTo('とてもきれいな音でした', 5)).toBe('"とてもきれ..."')
  })

  it.each(SIGNS)('has as many whole signs as there is room for: %s', (sign) => {
    for (let most = 0; most < 24; most += 1) {
      const whole = sign.repeat(Math.floor(most / sign.length))
      expect(quotedUpTo(sign.repeat(12), most)).toBe(`"${whole}..."`)
    }
  })
})
