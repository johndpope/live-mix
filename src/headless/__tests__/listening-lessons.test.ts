// What a person's words still hold, read out of their verdicts as lessons: where
// each one holds, what a later word of theirs does to it, and what two tellings
// of one matter widen it to.

import { describe, expect, it } from 'vitest'

import { lessonCounts, lessonsOf } from '../listening/lessons'
import { type Label, type Verdict } from '../listening/verdicts'

/** A complaint, with the part it is of. */
const wrong = (words: string, about?: string, code?: string): Label => ({
  ...{ words, heard: true, told: code !== undefined },
  ...(code === undefined ? {} : { code }),
  ...(about === undefined ? {} : { about }),
})

/** The same said to be fine. */
const fine = (words: string, about?: string, code?: string): Label => ({
  ...wrong(words, about, code),
  heard: false,
})

/** What was said of one version, in the order in which it was said. */
interface Said {
  readonly work: string
  readonly version: number
  readonly labels: readonly Label[]
  readonly kind?: Verdict['kind']
  readonly said?: string
  readonly when?: string
  readonly digest?: string
}

const said = (work: string, version: number, ...labels: readonly Label[]): Said => ({
  work,
  version,
  labels,
})

const history = (...all: readonly Said[]): Verdict[] =>
  all.map(({ work, version, labels, kind = 'piece', ...its }, index) => ({
    ...{ form: 1 as const, of: `${work}@${version}`, kind, title: work },
    // A verdict names the version it is of, and a work is all of its versions.
    work: `${work}@${version}`,
    ...{ digest: `digest-${version}`, when: '2026-12-16T10:00:00.000Z', turn: index, ...its },
    labels,
  }))

const SHORT = 'the phrases are cut too short'

describe('the lessons a person has left', () => {
  it('holds one telling at the part it was said of', () => {
    const [lesson, ...rest] = lessonsOf(history(said('harbour', 1, wrong(SHORT, 'pad'))))
    expect(rest).toEqual([])
    expect(lesson.words).toBe(SHORT)
    expect(lesson.scope).toEqual({ of: 'part', part: 'pad' })
    expect(lesson.standing).toBe(0)
  })

  it('widens to the role of the part when another work says the same', () => {
    const [lesson] = lessonsOf(
      history(
        said('harbour', 1, wrong(SHORT, 'pad')),
        said('low tide', 1, wrong(SHORT, 'strings')),
      ),
    )
    expect(lesson.scope).toEqual({ of: 'role', role: 'pad' })
    expect(lesson.standing).toBe(1)
  })

  it('does not widen when the same work says it again', () => {
    const [lesson] = lessonsOf(
      history(said('harbour', 1, wrong(SHORT, 'pad')), said('harbour', 2, wrong(SHORT, 'pad'))),
    )
    expect(lesson.scope).toEqual({ of: 'part', part: 'pad' })
    expect(lesson.standing).toBe(0)
  })

  it('says which later version of the same work they were silent on', () => {
    const odd = said('harbour', 3, wrong(SHORT, 'pad'))
    const of = (...since: readonly Said[]) => lessonsOf(history(odd, ...since))[0].unsaidOf
    expect(of()).toBeUndefined()
    expect(of(said('harbour', 4), said('harbour', 5))).toBe('harbour@5')
    expect(of(said('harbour', 2))).toBeUndefined()
    expect(of(said('low tide', 4))).toBeUndefined()
    // A reel asks about its own places, and nothing of the rest.
    expect(of({ ...said('harbour', 4), kind: 'reel' })).toBeUndefined()
    expect(of(said('harbour', 4), said('harbour', 5, wrong(SHORT, 'pad')))).toBeUndefined()
  })

  it('reads titles with a number at the end as one work', () => {
    const [lesson] = lessonsOf(
      history(
        said('harbour 2', 1, wrong(SHORT, 'pad')),
        said('harbour 3', 1, wrong(SHORT, 'strings')),
      ),
    )
    expect(lesson.works).toEqual(['harbour'])
    expect(lesson.standing).toBe(0)
    const [odd] = lessonsOf(
      history(said('harbour 2', 3, wrong(SHORT, 'pad')), said('harbour 3', 1)),
    )
    expect(odd.unsaidOf).toBe('harbour 3@1')
  })

  it('tells two versions of one number apart by what they were made from', () => {
    const [lesson] = lessonsOf(
      history(said('harbour', 3, wrong(SHORT, 'pad')), {
        ...said('harbour', 3),
        digest: 'another',
      }),
    )
    expect(lesson.unsaidOf).toBe('harbour@3')
  })

  it('counts one message about many works as one telling, and the same words of another day as two', () => {
    const message = { said: 'all of these are chopped' }
    const all = ['harbour', 'low tide', 'night ferry'].map((work) => ({
      ...{ ...said(work, 1, wrong(SHORT)), ...message },
    }))
    const [once] = lessonsOf(history(...all))
    expect(once.standing).toBe(0)
    expect(once.works).toEqual(['harbour', 'low-tide', 'night-ferry'])
    expect(lessonCounts(history(...all)).unspoken).toBe(1)
    const later = { ...said('slow glass', 1, wrong(SHORT)), ...message }
    const [again] = lessonsOf(history(...all, { ...later, when: '2026-12-19T10:00:00.000Z' }))
    expect(again.standing).toBe(1)
    expect(again.scope).toEqual({ of: 'piece' })
  })

  it('widens to the whole piece on a third work', () => {
    const [lesson] = lessonsOf(
      history(
        said('harbour', 1, wrong(SHORT, 'pad')),
        said('low tide', 1, wrong(SHORT, 'strings')),
        said('night ferry', 1, wrong(SHORT, 'bass')),
      ),
    )
    expect(lesson.scope).toEqual({ of: 'piece' })
    expect(lesson.standing).toBe(2)
  })

  it('keeps a part whose name names no role at that part, then widens it whole', () => {
    const twice = [
      said('harbour', 1, wrong(SHORT, 'thing one')),
      said('low tide', 1, wrong(SHORT, 'thing two')),
    ]
    expect(lessonsOf(history(...twice))[0].scope).toEqual({ of: 'part', part: 'thing one' })
    const thrice = [...twice, said('night ferry', 1, wrong(SHORT, 'thing three'))]
    expect(lessonsOf(history(...thrice))[0].scope).toEqual({ of: 'piece' })
  })

  it('takes a lesson off on one later word that the matter is fine', () => {
    const all = history(
      said('harbour', 1, wrong(SHORT, 'pad')),
      said('low tide', 1, wrong(SHORT, 'strings')),
      said('night ferry', 1, fine(SHORT, 'pad')),
    )
    expect(lessonsOf(all)).toEqual([])
  })

  it('holds it again when the matter is said after that', () => {
    const all = history(
      said('harbour', 1, wrong(SHORT, 'pad')),
      said('low tide', 1, fine(SHORT, 'pad')),
      said('night ferry', 1, wrong(SHORT, 'bass')),
    )
    const [lesson, ...rest] = lessonsOf(all)
    expect(rest).toEqual([])
    expect(lesson.scope).toEqual({ of: 'part', part: 'bass' })
    expect(lesson.standing).toBe(0)
  })

  it('counts a coded matter by its code and the words by themselves', () => {
    const all = lessonsOf(
      history(
        said('harbour', 1, wrong('one bar over and over', 'pad', 'one_bar')),
        said('low tide', 1, wrong('plays one bar again', 'strings', 'one_bar')),
        said('night ferry', 1, wrong(SHORT, 'pad')),
      ),
    )
    const coded = all.find(({ code }) => code === 'one_bar')
    expect(coded?.standing).toBe(1)
    expect(coded?.words).toBe('plays one bar again')
    expect(all.find(({ code }) => code === undefined)?.standing).toBe(0)
  })

  it('counts two words for one complaint as two matters', () => {
    const all = lessonsOf(
      history(
        said('harbour', 1, wrong(SHORT, 'pad')),
        said('low tide', 1, wrong('the phrases are chopped', 'pad')),
      ),
    )
    expect(all.map(({ standing }) => standing)).toEqual([0, 0])
  })

  it('reads nothing from a trial, where the words are about sounds', () => {
    const all = history({ ...said('trial of chords', 1, wrong(SHORT, 'pad')), kind: 'trial' })
    expect(lessonsOf(all)).toEqual([])
  })

  it('answers nothing for no verdicts at all', () => {
    expect(lessonsOf([])).toEqual([])
  })
})

describe('how the lessons stand', () => {
  it('counts a matter they spoke of again and no longer call wrong', () => {
    const all = history(
      said('harbour', 1, wrong(SHORT, 'pad')),
      said('low tide', 1, fine(SHORT, 'pad')),
    )
    expect(lessonCounts(all)).toEqual({ stopped: 1, unspoken: 0 })
  })

  it('counts a matter nobody has spoken of since apart, and never as repair', () => {
    expect(lessonCounts(history(said('harbour', 1, wrong(SHORT, 'pad'))))).toEqual({
      stopped: 0,
      unspoken: 1,
    })
  })

  it('counts a matter said wrong again in neither', () => {
    const all = history(
      said('harbour', 1, wrong(SHORT, 'pad')),
      said('low tide', 1, wrong(SHORT, 'strings')),
    )
    expect(lessonCounts(all)).toEqual({ stopped: 0, unspoken: 0 })
  })

  it('counts nothing of what was never called wrong', () => {
    expect(lessonCounts(history(said('harbour', 1, fine(SHORT, 'pad'))))).toEqual({
      stopped: 0,
      unspoken: 0,
    })
  })
})
