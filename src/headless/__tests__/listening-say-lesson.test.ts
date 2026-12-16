// What is said of a lesson. The sentences are held here word for word, so that
// nothing can be added to them, a name among them, without this file saying so.

import { describe, expect, it } from 'vitest'

import { type Lesson } from '../listening/lessons'
import {
  brokenLine,
  lessonLine,
  lessonStanding,
  liftLesson,
  MOST_SAID,
  wordsOfLessons,
} from '../listening/say-lesson'

const SHORT = 'the phrases are cut too short'

const lesson = (its: Partial<Lesson> = {}): Lesson => ({
  ...{ matter: `words ${SHORT}`, words: SHORT, scope: { of: 'part', part: 'pad' } },
  ...{ standing: 0, works: ['harbour'], versions: ['harbour@2'] },
  ...its,
})

describe('what is said of one lesson', () => {
  it('is their own words, where it holds, and the call that takes it off', () => {
    expect(lessonLine(lesson())).toBe(
      '"the phrases are cut too short" of pad, said once. If they say it is fine now: keep_verdict {"of":"harbour@2","fine":["the phrases are cut too short"]}.',
    )
  })

  it('says what the piece did, and ends with that same call, where one is broken', () => {
    const line = brokenLine(lesson(), 'the longest pad sounds for 0.4 s, under the 2 s of a bar')
    expect(line).toBe(
      'they said "the phrases are cut too short" of pad, and the longest pad sounds for 0.4 s, under the 2 s of a bar. If they say it is fine now: keep_verdict {"of":"harbour@2","fine":["the phrases are cut too short"]}.',
    )
  })

  it('counts the material it stands on, and says how wide it has grown', () => {
    const wide = lesson({ scope: { of: 'role', role: 'pad' }, standing: 1 })
    expect(lessonLine(wide)).toContain('of any pad, said of 2 pieces')
    expect(lessonLine(lesson({ scope: { of: 'piece' }, standing: 2 }))).toContain(
      'anywhere in a piece, said of 3 pieces',
    )
  })

  it('says so rather than quoting nothing, where they put it in no words', () => {
    expect(lessonLine(lesson({ words: '', code: 'one_bar' }))).toContain(
      'what "one_bar" looks for, which they put in no words of pad',
    )
    expect(lessonLine(lesson({ words: '' }))).toContain('something they put in no words of pad')
  })

  it('cuts words too long for a line, and writes no call that would take nothing off', () => {
    const long = lesson({ words: `cut too short ${'la '.repeat(40)}end` })
    const line = lessonLine(long)
    expect(line.length).toBeLessThan(200)
    expect(line).not.toContain('keep_verdict {')
    expect(line).toContain('It is taken off by its very words in "fine", with harbour@2 in "of".')
  })

  it('names the version they last said it of in the call that takes it off', () => {
    expect(liftLesson(lesson({ versions: ['harbour@1', 'low-tide@3'] }))).toBe(
      'keep_verdict {"of":"low-tide@3","fine":["the phrases are cut too short"]}',
    )
  })
})

describe('the words a maker is handed', () => {
  it('are nothing at all where no lesson holds', () => {
    expect(wordsOfLessons([])).toBeUndefined()
  })

  it('are their own words, in the order they are given, and no place of their own', () => {
    const words = wordsOfLessons([lesson(), lesson({ words: 'it sounds cheap' })]) ?? ''
    expect(words).toContain(
      'What they have said before, which nothing here checks against this piece:',
    )
    expect(words.indexOf('cut too short')).toBeLessThan(words.indexOf('sounds cheap'))
    expect(words).not.toContain('parts.')
  })

  it('are cut at the cap, with the rest counted', () => {
    const many = Array.from({ length: MOST_SAID + 3 }, (_, at) =>
      lesson({ matter: `words ${at}`, words: `wrong ${at}` }),
    )
    const words = wordsOfLessons(many) ?? ''
    expect(words).toContain(`wrong ${MOST_SAID - 1}`)
    expect(words).not.toContain(`wrong ${MOST_SAID}`)
    expect(words.endsWith('and 3 more')).toBe(true)
  })
})

describe('how the lessons stand', () => {
  it('counts what stopped coming back apart from what has had no later word', () => {
    expect(lessonStanding([lesson()], { stopped: 2, unspoken: 1 })).toEqual([
      '1 lesson from what they said and stand by:',
      lessonLine(lesson()),
      '2 matters they spoke of again and no longer call wrong.',
      '1 lesson with no later word at all.',
    ])
  })

  it('says nothing of a count that is nothing, and nothing at all of no lessons', () => {
    expect(lessonStanding([], { stopped: 0, unspoken: 0 })).toEqual([])
    expect(lessonStanding([], { stopped: 1, unspoken: 0 })).toEqual([
      '1 matter they spoke of again and no longer call wrong.',
    ])
  })
})
