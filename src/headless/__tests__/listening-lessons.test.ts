// What a person's words still hold, read out of their verdicts as lessons: where
// each one holds, what a later word of theirs does to it, and what two tellings
// of one matter widen it to. And apart from that, what they called wrong in one
// piece and stand by there, whatever they said of others since.

import { matterOfWords } from '../listening/tellings'
import { describe, expect, it } from 'vitest'

import {
  type Lesson,
  lessonCounts,
  lessonsOf,
  lessonsOfOne,
  stillLiked,
  wrongIn,
} from '../listening/lessons'
import { type Label, type Verdict } from '../listening/verdicts'

/** A complaint, with the part it is of, and whether the report said it too. */
const wrong = (words: string, about?: string, code?: string, told = false): Label => ({
  ...{ words, heard: true, told },
  ...(code === undefined ? {} : { code }),
  ...(about === undefined ? {} : { about }),
})

/** The same said to be fine. */
const fine = (...its: Parameters<typeof wrong>): Label => ({ ...wrong(...its), heard: false })

/** What a report can say of a part, and they in the same words: `hidden_part: the pad`. */
const HIDDEN = 'hidden_part'
const gone = (part: string, told = false): Label =>
  wrong(`${HIDDEN}: the ${part}`, part, HIDDEN, told)
const there = (part: string, told = false): Label => ({ ...gone(part, told), heard: false })

/** What nothing looks for, in their words behind a code for that, or the code alone. */
const under = (code: string, words = '', heard = true): Label => ({
  ...{ words: words === '' ? code : `${code}: ${words}`, code, heard, told: false },
})

/** An answer to a place of a reel, which asks for what the report says there. */
const answer = (heard: boolean, part: string, seconds = 4): Label => ({
  ...{ words: `Is the ${part} gone here?`, code: HIDDEN, about: part, number: 1 },
  ...{ at: { seconds }, heard, told: true },
})

/** What was said of one version, in the order in which it was said. */
interface Said {
  readonly work: string
  readonly version: number
  readonly labels: readonly Label[]
  /** What they heard, where that is not the version itself. */
  readonly of?: string
  readonly kind?: Verdict['kind']
  readonly said?: string
  readonly when?: string
  readonly digest?: string
  readonly liked?: readonly string[]
  readonly on?: Verdict['on']
}

const said = (work: string, version: number, ...labels: readonly Label[]): Said => ({
  work,
  version,
  labels,
})

/** What was said of a reel that was cut from a version. */
const inReel = (work: string, version: number, ...labels: readonly Label[]): Said => ({
  ...said(work, version, ...labels),
  ...{ kind: 'reel', of: `reel-of-${work}@1` },
})

/** When the first word of all is said. Each of the others comes an hour after the one before it. */
const BEGINS = Date.parse('2026-12-16T10:00:00.000Z')
const HOUR_MS = 60 * 60 * 1000

const history = (...all: readonly Said[]): Verdict[] =>
  all.map(({ work, version, labels, kind = 'piece', ...its }, index) => ({
    ...{ form: 1 as const, of: `${work}@${version}`, kind, title: work },
    // A verdict names the version it is of, and a work is all of its versions.
    work: `${work}@${version}`,
    ...{ digest: `digest-${version}`, when: new Date(BEGINS + index * HOUR_MS).toISOString() },
    ...{ turn: index, ...its },
    labels,
  }))

const SHORT = 'the phrases are cut too short'
const DAY_LATER = '2026-12-19T10:00:00.000Z'

/** Each lesson in short: what it is, and where it holds. */
const inShort = (lessons: readonly Lesson[]): string[] =>
  lessons.map(({ words, code, scope }) => {
    const { of, ...where } = scope
    return [words ?? code, of, ...Object.values(where).flat()].join(' | ')
  })

describe('the lessons a person has left', () => {
  it('holds one telling at the part it was said of', () => {
    const [lesson, ...rest] = lessonsOf(history(said('harbour', 1, wrong(SHORT, 'pad'))))
    expect(rest).toEqual([])
    expect(lesson.words).toBe(SHORT)
    expect(lesson.scope).toEqual({ of: 'parts', parts: ['pad'] })
    expect(lesson.standing).toBe(0)
  })

  it('holds what was said of several parts in one breath at each of them', () => {
    const both = [wrong(HIDDEN, 'bass', HIDDEN, true), wrong(HIDDEN, 'keys', HIDDEN, true)]
    expect(inShort(lessonsOf(history(said('harbour', 1, ...both))))).toEqual([
      'hidden_part | parts | bass | keys',
    ])
  })

  it('holds what was said of a section there, and what was said of nobody at the piece', () => {
    // A place alone stands for whom it is of as well.
    const inVerse = { ...wrong(SHORT, 'verse'), section: 'verse' }
    const inChorus = { ...wrong(SHORT, 'chorus'), section: 'chorus' }
    const all = (...labels: readonly Label[]) =>
      inShort(lessonsOf(history(said('harbour', 1, ...labels))))
    expect(all(inVerse, inChorus)).toEqual([`${SHORT} | sections | verse | chorus`])
    expect(all({ ...inVerse, about: 'pad' })).toEqual([`${SHORT} | parts | pad`])
    expect(all(inVerse, wrong(SHORT, 'pad'))).toEqual([`${SHORT} | work | harbour`])
    expect(all(wrong(SHORT))).toEqual([`${SHORT} | work | harbour`])
    const [{ parts }] = lessonsOf(history(said('harbour', 1, inVerse, wrong(SHORT, 'pad'))))
    expect(parts).toEqual(['pad'])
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

  it('is of both parts where another work says it of one of another kind, and of all where of nobody', () => {
    const pad = said('harbour', 1, wrong(SHORT, 'pad'))
    const of = (...labels: readonly Label[]) =>
      lessonsOf(history(pad, said('low tide', 1, ...labels)))[0].scope
    expect(of(wrong(SHORT, 'bass'))).toEqual({ of: 'parts', parts: ['pad', 'bass'] })
    expect(of(wrong(SHORT))).toEqual({ of: 'piece' })
  })

  it('does not widen when the same work says it again', () => {
    const [lesson] = lessonsOf(
      history(said('harbour', 1, wrong(SHORT, 'pad')), said('harbour', 2, wrong(SHORT, 'pad'))),
    )
    expect(lesson.scope).toEqual({ of: 'parts', parts: ['pad'] })
    expect(lesson).toMatchObject({ standing: 0, times: 2, versions: ['harbour@1', 'harbour@2'] })
  })

  it('names the version last that it was last said of, also where that is not a new one', () => {
    const late = (work: string, version: number) =>
      said(work, version, under('timing', 'late claps'))
    const [again] = lessonsOf(history(late('low tide', 1), late('harbour', 2), late('low tide', 1)))
    expect(again.versions).toEqual(['harbour@2', 'low tide@1'])
  })

  it('names the one that was made last where they said it of an older one after that', () => {
    const on = (version: number, ...labels: readonly Label[]) => said('harbour', version, ...labels)
    const [late, early] = [on(2, gone('pad')), on(1, gone('bass'))]
    const all = history(late, said('low tide', 1, gone('keys')), early)
    const [lesson] = lessonsOf(all)
    expect(lesson.versions).toEqual(['harbour@1', 'low tide@1', 'harbour@2'])
    // So are the words those that they said of that one, and it is as new as their last word on it.
    expect(lesson).toMatchObject({ lately: gone('pad').words, turn: 2 })
    // What they say in one breath of it has no last word.
    const both = history(on(2, gone('pad'), gone('bass')), early)
    expect(lessonsOf(both)[0].lately).toBeUndefined()
    // Of the very piece it is told once, and of that one.
    const own = wrongIn(new Set(['harbour']), history(late, on(1, gone('pad'))))
    expect(own.map(({ versions }) => versions)).toEqual([['harbour@2']])
  })

  it('says which later version of the same work they were silent on', () => {
    const odd = said('harbour', 3, wrong(SHORT, 'pad'))
    const of = (...since: readonly Said[]) => lessonsOf(history(odd, ...since))[0].unsaidOf
    expect(of()).toBeUndefined()
    expect(of(said('harbour', 4), said('harbour', 5))).toBe('harbour@5')
    expect(of(said('harbour', 2))).toBeUndefined()
    expect(of(said('low tide', 4))).toBeUndefined()
    // A reel asks about its own places, and nothing of the rest.
    expect(of(inReel('harbour', 4))).toBeUndefined()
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
    // The same few words in the evening and the next morning are said twice as well,
    // and so they are where the clock was set back by days in between.
    const [morning, before] = ['2026-12-16T19:00:00.000Z', '2026-12-14T10:00:00.000Z']
    for (const when of [DAY_LATER, morning, before]) {
      const [again] = lessonsOf(history(...all, { ...later, when }))
      expect(again.standing).toBe(1)
      expect(again.scope).toEqual({ of: 'piece' })
    }
    // A sitting is told from the first of them on, however many come in between.
    const often = all.map((its, n) => ({
      ...{ ...its, when: new Date(BEGINS + n * 7 * HOUR_MS).toISOString() },
    }))
    expect(lessonsOf(history(...often))[0].standing).toBe(1)
  })

  it('takes a call without their words for one on the same message where it follows another at once', () => {
    const at = (seconds: number, its: Said): Said => ({
      ...{ ...its, when: `2026-12-16T10:00:${String(seconds).padStart(2, '0')}.000Z` },
    })
    const narrow = (work: string) => said(work, 1, wrong('narrow', undefined, 'narrow', true))
    const all = ['harbour', 'low tide', 'night ferry'].map(narrow)
    const of = (...its: readonly Said[]) => lessonsOf(history(...its)).map((its) => its.standing)
    expect(of(...all.map((its, n) => at(n * 9, its)))).toEqual([0])
    expect(of(...all.map((its, n) => at(n * 25, its)))).toEqual([2])
    // With their words in one of them, before the others or behind them.
    const message = { said: 'all three are narrow' }
    expect(of(at(0, { ...all[0], ...message }), at(9, all[1]), at(18, all[2]))).toEqual([0])
    expect(of(at(0, all[0]), at(9, { ...all[1], ...message }), at(18, all[2]))).toEqual([0])
    // Two that have their words are two messages, and what follows is of the second.
    const [one, other] = [{ said: 'narrow' }, { said: 'and this one too' }]
    expect(of(at(0, { ...all[0], ...one }), at(9, { ...all[1], ...other }))).toEqual([1])
    // So they are with a call in between that is on the first one, and has none of its words.
    const third = at(18, { ...all[2], ...other })
    expect(of(at(0, { ...all[0], ...one }), at(9, all[1]), third)).toEqual([1])
    // The same words count for more than what came right before them.
    const odd = at(30, said('low tide', 1, wrong(SHORT)))
    const same = at(39, { ...all[2], ...one })
    expect(of(at(0, { ...all[0], ...one }), odd, same)).toEqual([0, 0])
    const enough = { ...narrow('low tide'), labels: [fine('narrow', undefined, 'narrow')] }
    expect(of(at(0, all[0]), at(9, enough))).toEqual([0])
    expect(of(at(0, all[0]), at(50, enough))).toEqual([])
  })

  it('reaches as far in whichever order the calls of one message are kept', () => {
    const on = (work: string, message: string) => ({
      ...said(work, 1, gone('bass')),
      ...{ said: message },
    })
    const scope = (...all: readonly Said[]) => {
      const [its, ...rest] = lessonsOf(history(...all))
      expect(rest).toEqual([])
      return its.scope
    }
    const [one, both] = ['the bass is gone', 'it is gone in both']
    const any = { of: 'role', role: 'bass' }
    // One word on each, and one on both: whichever of the two came with the other one.
    const [harbour, tide] = [on('harbour', both), on('low tide', both)]
    expect(scope(on('harbour', one), harbour, tide)).toEqual(any)
    expect(scope(on('harbour', one), tide, harbour)).toEqual(any)
    expect(scope(harbour, tide, on('harbour', one))).toEqual(any)
    expect(scope(tide, harbour, on('harbour', one))).toEqual(any)
    expect(scope(tide, harbour)).toEqual({ of: 'parts', parts: ['bass'] })
    // Four pieces in two messages are two tellings, however many of them are in each.
    const [again, fourth] = ['and gone again', 'night ferry'].map((its) => on('slow glass', its))
    expect(scope(harbour, tide, on('night ferry', both), again, fourth)).toEqual(any)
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

  it('keeps parts whose names name no role at those parts, then widens it whole', () => {
    const twice = [
      said('harbour', 1, wrong(SHORT, 'thing one')),
      said('low tide', 1, wrong(SHORT, 'thing two')),
    ]
    const parts = ['thing one', 'thing two']
    expect(lessonsOf(history(...twice))[0].scope).toEqual({ of: 'parts', parts })
    const thrice = [...twice, said('night ferry', 1, wrong(SHORT, 'thing three'))]
    expect(lessonsOf(history(...thrice))[0].scope).toEqual({ of: 'piece' })
  })

  it('counts a coded matter by its code and the words by themselves', () => {
    const all = lessonsOf(
      history(
        said('harbour', 1, wrong('one_bar: over and over', 'pad', 'one_bar')),
        said('low tide', 1, wrong('one_bar: once more', 'strings', 'one_bar')),
        said('night ferry', 1, wrong(SHORT, 'pad')),
      ),
    )
    const coded = all.find(({ code }) => code === 'one_bar')
    expect(coded).toMatchObject({ standing: 1, lately: 'one_bar: once more' })
    expect(coded?.words).toBeUndefined()
    expect(all.find(({ code }) => code === undefined)?.standing).toBe(0)
  })

  it('counts two words for one complaint as two matters, under one code that nothing looks for as well', () => {
    const all = (one: string, other: string, code?: string) =>
      lessonsOf(
        history(
          said('harbour', 1, wrong(one, 'pad', code)),
          said('low tide', 1, wrong(other, 'pad', code)),
        ),
      ).map(({ words, standing }) => [words, standing])
    const [chopped, late, drags] = [
      'the phrases are chopped',
      'timing: late claps',
      'timing: the bass drags',
    ]
    expect(all(SHORT, chopped)).toEqual([
      [SHORT, 0],
      [chopped, 0],
    ])
    expect(all(late, drags, 'timing')).toEqual([
      [late, 0],
      [drags, 0],
    ])
  })

  it('counts the same words as one matter, with a code that nothing looks for or without', () => {
    const [lesson, ...rest] = lessonsOf(
      history(
        said('harbour', 1, wrong('timing: Late claps!', 'claps', 'timing')),
        said('low tide', 1, wrong('late claps', 'claps')),
      ),
    )
    expect(rest).toEqual([])
    expect(lesson).toMatchObject({ words: 'late claps', standing: 1 })
    expect(lesson.lately).toBeUndefined()
    // Their code is one that they called wrong, and none of what a report looks for.
    const plain = said('night ferry', 1, wrong('late claps'))
    const matters = (...all: readonly Said[]) =>
      lessonsOf(history(...all, plain)).map(({ matter }) => matter)
    const late = said('harbour', 1, under('timing', 'late claps'))
    const enough = said('low tide', 1, under('one_speaker', 'late claps', false))
    expect(matters(late, enough)).toEqual([matterOfWords('timing late claps')])
    const lost = said('low tide', 1, wrong('hidden_part: late claps', 'claps', HIDDEN))
    expect(matters(lost)).toEqual([`code ${HIDDEN}`, matterOfWords('late claps')])
  })

  it('tells two codes that nothing looks for apart, alone and with the same words behind each', () => {
    const words = (...all: readonly Said[]) => lessonsOf(history(...all)).map((its) => its.words)
    const alone = said('harbour', 1, under('timing'), under('material'))
    expect(words(alone)).toEqual(['timing', 'material'])
    const [rooms, material] = [
      said('harbour', 1, under('rooms', 'too harsh')),
      said('low tide', 1, under('material', 'too harsh')),
    ]
    expect(words(rooms, material)).toEqual(['rooms: too harsh', 'material: too harsh'])
    // Each goes by its own words, and both by those that they have in one.
    const now = (label: Label) => words(rooms, material, said('low tide', 1, label))
    expect(now(under('material', 'too harsh', false))).toEqual(['rooms: too harsh'])
    expect(now(fine('too harsh'))).toEqual([])
    // Without a code they are neither of the two.
    const plain = said('night ferry', 1, wrong('too harsh'))
    expect(words(rooms, plain)).toEqual(['too harsh'])
    expect(words(rooms, material, plain)).toHaveLength(3)
  })

  it('is one with the code where they gave it one later on, and two where they left it out again', () => {
    const plain = wrong('the pad is gone', 'pad')
    const coded = wrong('hidden_part: the pad is gone', 'pad', HIDDEN)
    const [first, second] = [said('harbour', 1, plain), said('harbour', 2, coded)]
    expect(inShort(lessonsOf(history(first, second)))).toEqual([
      'hidden_part: the pad is gone | parts | pad',
    ])
    // Else it would be said of the first version alone, and they were not silent on the second.
    const other = history(said('harbour', 1, coded), said('harbour', 2, plain))
    expect(lessonsOf(other).map(({ words, versions }) => [words, ...versions])).toEqual([
      ['hidden_part: the pad is gone', 'harbour@1'],
      ['the pad is gone', 'harbour@2'],
    ])
  })

  it('is what they put behind a code that they had sent alone, and goes with that', () => {
    const alone = said('harbour', 1, under('timing'))
    const all = (...its: readonly Said[]) => {
      const verdicts = history(...its)
      return [lessonsOf(verdicts).map(({ words }) => words), lessonCounts(verdicts).stopped]
    }
    for (const version of [1, 2]) {
      const late = (heard: boolean) =>
        said('harbour', version, under('timing', 'late claps', heard))
      expect(all(alone, late(true))).toEqual([['timing: late claps'], 0])
      expect(all(alone, late(true), late(false))).toEqual([[], 1])
      expect(all(late(true), said('harbour', version, under('timing')), late(false))).toEqual([
        ...[[], 1],
      ])
    }
    const plain = said('harbour', 1, wrong('the pad is gone'))
    const coded = (heard: boolean) =>
      said('harbour', 1, { ...wrong('hidden_part: the pad is gone', 'pad', HIDDEN), heard })
    expect(all(plain, coded(true), coded(false))).toEqual([[], 1])
  })

  it('is the same again where they say less of it of the same version, with the last word on it', () => {
    const [coded, plain] = [wrong('hidden_part: the pad is gone', 'pad', HIDDEN), 'the pad is gone']
    const of = (...its: readonly Said[]) =>
      lessonsOf(history(...its)).map(({ words, times, versions, unsaidOf }) => [
        ...[words, times, versions, unsaidOf],
      ])
    const first = said('harbour', 1, coded)
    const again = said('harbour', 1, wrong(plain))
    // It was fine in another piece, and is not in this one after all.
    const enough = (work: string, version: number) =>
      said(work, version, { ...coded, heard: false })
    expect(of(first, enough('low tide', 1), again)).toEqual([
      ...[[coded.words, 1, ['harbour@1'], undefined]],
    ])
    // Where the next version had it right it is no lesson, whatever the first one had.
    expect(of(first, enough('harbour', 2), again)).toEqual([])
    // They were silent on it in the next version, and said it again after that.
    expect(of(first, said('harbour', 2), again)).toEqual([
      ...[[coded.words, 2, ['harbour@1'], undefined]],
    ])
    // A code alone is every thing again that they had said under it.
    const two = said('harbour', 1, under('timing', 'late claps'), under('timing', 'it drags'))
    expect(of(two, said('harbour', 2), said('harbour', 1, under('timing')))).toEqual([
      ...[['timing: late claps', 2, ['harbour@1'], undefined]],
      ...[['timing: it drags', 2, ['harbour@1'], undefined]],
    ])
  })

  it('reads nothing from a trial, where the words are about sounds', () => {
    const all = history({ ...said('trial of chords', 1, wrong(SHORT, 'pad')), kind: 'trial' })
    expect(lessonsOf(all)).toEqual([])
  })

  it('answers nothing for no verdicts at all', () => {
    expect(lessonsOf([])).toEqual([])
  })
})

describe('the words that a lesson is told in', () => {
  const of = (...all: readonly Said[]) => {
    const [{ words, lately, isAsked }] = lessonsOf(history(...all))
    return { words, lately, isAsked }
  }

  it('are their own where all of it was said in the same ones, and else the newest beside the code', () => {
    const [one, other] = [said('harbour', 1, gone('pad')), said('low tide', 1, gone('strings'))]
    expect(of(one, said('harbour', 2, gone('pad')))).toEqual({ words: gone('pad').words })
    expect(of(one, other)).toEqual({ lately: gone('strings').words })
    // A code alone says no more than the code that is told already.
    expect(of(one, said('low tide', 1, wrong(HIDDEN, 'bass', HIDDEN)))).toEqual({})
  })

  it('are the code alone where it was said in several in one breath, since none of them is the last', () => {
    const both = said('harbour', 2, gone('pad'), gone('bass'))
    expect(of(both)).toEqual({})
    expect(of(said('harbour', 1, gone('strings')), both)).toEqual({})
  })

  it('are never the question of a reel that they answered with yes', () => {
    const [lesson] = lessonsOf(history(inReel('harbour', 1, answer(true, 'pad'))))
    expect(lesson).toMatchObject({ code: HIDDEN, isAsked: true, scope: { parts: ['pad'] } })
    expect(lesson.words).toBeUndefined()
    // It is of the piece, and not of the reel that asked.
    expect(lesson.versions).toEqual(['harbour@1'])
    const own = said('harbour', 2, gone('pad'))
    expect(of(inReel('harbour', 1, answer(true, 'pad')), own)).toEqual({
      lately: gone('pad').words,
    })
    expect(of(own, inReel('harbour', 2, answer(true, 'pad')))).toEqual({ isAsked: true })
  })
})

describe('a later word that something is fine', () => {
  const [harbour, tide] = [said('harbour', 1, gone('pad')), said('low tide', 1, gone('strings'))]
  /** What is left of both once something was said of another piece. */
  const left = (...since: readonly Said[]) => inShort(lessonsOf(history(harbour, tide, ...since)))
  const both = ['hidden_part | role | pad']

  it('takes a lesson off in its very words, whatever piece it is said of', () => {
    const all = history(
      said('harbour', 1, wrong(SHORT, 'pad')),
      said('low tide', 1, wrong(SHORT, 'strings')),
      said('night ferry', 1, fine(SHORT, 'pad')),
    )
    expect(lessonsOf(all)).toEqual([])
  })

  it('lets it begin anew when the matter is said after that', () => {
    const all = history(
      said('harbour', 1, wrong(SHORT, 'pad')),
      said('low tide', 1, fine(SHORT, 'pad')),
      said('night ferry', 1, wrong(SHORT, 'bass')),
    )
    const [lesson, ...rest] = lessonsOf(all)
    expect(rest).toEqual([])
    expect(lesson.scope).toEqual({ of: 'parts', parts: ['bass'] })
    expect(lesson.standing).toBe(0)
  })

  it('takes off all of a code that is given alone, and of one with a part what is of such a part', () => {
    expect(left(said('night ferry', 1, fine(HIDDEN, undefined, HIDDEN)))).toEqual([])
    // A choir is of the kind of a pad and of strings, and a bass is of another.
    expect(left(said('night ferry', 1, there('choir')))).toEqual([])
    expect(left(said('night ferry', 1, there('bass')))).toEqual(both)
    const inVerse = { words: 'hidden_part: the pad in the verse', section: 'verse' }
    expect(left(said('night ferry', 1, { ...there('pad'), ...inVerse }))).toEqual(both)
  })

  it('takes off what is of nobody in the very same words, and of no part whose name tells nothing', () => {
    const loud = (heard: boolean): Label => ({
      ...{ words: 'loudness_missed: far too loud', code: 'loudness_missed', heard, told: false },
    })
    const since = (one: Label, other: Label) =>
      inShort(lessonsOf(history(said('harbour', 1, one), said('low tide', 1, other))))
    expect(since(loud(true), loud(false))).toEqual([])
    const enough = { ...there('blob'), words: 'hidden_part: loud enough now' }
    expect(since(gone('blob'), enough)).toEqual([])
    // Neither is known for a role, which makes them no one kind.
    expect(since(gone('blob'), there('swirl'))).toEqual([`${gone('blob').words} | parts | blob`])
  })

  it('takes off the same words with a code in front or without, and no name alone by a code with that name', () => {
    const since = (one: Label, other: Label) =>
      inShort(lessonsOf(history(said('harbour', 1, one), said('low tide', 1, other))))
    const [late, ofClaps] = ['the claps are late', { about: 'claps' }]
    const plain = (heard: boolean): Label => ({ words: late, heard, told: false, ...ofClaps })
    const timed = (heard: boolean): Label => ({ ...under('timing', late, heard), ...ofClaps })
    expect(since(plain(true), timed(false))).toEqual([])
    expect(since(timed(true), plain(false))).toEqual([])
    // Nobody knows what was wrong with that bass, and a bass that is not lost is no word on it.
    const [bass, ofBass] = [wrong('bass', 'bass'), { about: 'bass' }]
    expect(since(bass, { ...under(HIDDEN, 'bass', false), ...ofBass })).toEqual([
      'bass | parts | bass',
    ])
    const clicks = (heard: boolean): Label => ({ ...under('material', 'bass', heard), ...ofBass })
    expect(since(clicks(true), clicks(false))).toEqual([])
  })

  it('leaves it where the same words are what they like in another piece', () => {
    const dry = said('harbour', 1, wrong('dry', undefined, 'dry'))
    const all = (its: Partial<Said>) => lessonsOf(history(dry, { ...said('low tide', 1), ...its }))
    // What a report says of a piece can be there and be liked.
    expect(all({ liked: ['dry'] })).toHaveLength(1)
    expect(all({ labels: [fine('dry', undefined, 'dry')] })).toEqual([])
    // The hats that they like in one are not those of the other.
    const odd = said('harbour', 1, wrong('the odd hats'))
    const liked = (work: string) => ({ ...said(work, 2), liked: ['the odd hats'] })
    expect(lessonsOf(history(odd, liked('low tide')))).toHaveLength(1)
    expect(lessonsOf(history(odd, liked('harbour')))).toEqual([])
  })

  it('leaves what is said of another part of the same piece, though it is of the same kind', () => {
    const two = said('harbour', 1, gone('pad'), gone('strings'))
    const its = lessonsOf(history(two, said('harbour', 2, there('strings'))))
    expect(inShort(its)).toEqual([`${gone('pad').words} | parts | pad`])
  })

  it('leaves the other parts of a complaint that it does not name', () => {
    const all = ['bass', 'keys', 'pad'].map((part) => wrong(HIDDEN, part, HIDDEN, true))
    const once = said('harbour', 1, ...all)
    const its = lessonsOf(history(once, said('harbour', 2, there('pad', true))))
    expect(inShort(its)).toEqual(['hidden_part | parts | bass | keys'])
  })

  it('takes a code alone with the part that they named under it, also where a report says it of a section', () => {
    const alone = { ...wrong('dark', 'chorus', 'dark', true), section: 'chorus' }
    const ofPad = wrong('dark: the pad', 'pad', 'dark')
    const two = [said('harbour', 1, alone), said('harbour', 2, ofPad)]
    expect(inShort(lessonsOf(history(...two)))).toEqual(['dark | parts | pad'])
    const enough = said('harbour', 3, { ...ofPad, heard: false })
    expect(lessonsOf(history(...two, enough))).toEqual([])
  })

  it('goes by the later version where one message is on two, in whichever order they are kept', () => {
    const message = { said: 'the pad is gone in one of them, and fine in the other' }
    const all = (...its: readonly Said[]) =>
      lessonsOf(history(...its.map((each) => ({ ...each, ...message })))).map(
        ({ versions }) => versions,
      )
    const on = (version: number, label: Label) => said('harbour', version, label)
    expect(all(on(3, gone('pad')), on(1, there('pad')))).toEqual([['harbour@3']])
    expect(all(on(1, there('pad')), on(3, gone('pad')))).toEqual([['harbour@3']])
    expect(all(on(1, gone('pad')), on(3, there('pad')))).toEqual([])
    expect(all(on(3, there('pad')), on(1, gone('pad')))).toEqual([])
    // Of one version the later word counts, and of two with one number neither is the later one.
    expect(all(on(3, gone('pad')), on(3, there('pad')))).toEqual([])
    const another = { ...on(3, there('pad')), digest: 'another' }
    expect(all(on(3, gone('pad')), another)).toEqual([['harbour@3']])
  })

  it('goes by the version that was made later in several messages as well, whichever they spoke of first', () => {
    const on = (version: number, label: Label) => said('harbour', version, label)
    const left = (...all: readonly Said[]) =>
      lessonsOf(history(...all)).map(({ versions }) => versions)
    // That an older one had it right is no word on what was made since.
    expect(left(on(3, gone('pad')), on(1, there('pad')))).toEqual([['harbour@3']])
    // Nor does what was wrong with an older one bring back what the later one has right.
    expect(left(on(3, there('pad')), on(1, gone('pad')))).toEqual([])
    expect(left(on(3, there('pad')), inReel('harbour', 1, answer(true, 'pad')))).toEqual([])
    // It takes off what was said of that version and of those before it, however late it comes.
    const all = [1, 2, 3].map((version) => on(version, gone('pad')))
    expect(left(...all, on(2, there('pad')))).toEqual([['harbour@3']])
    expect(left(...all, on(3, there('pad')))).toEqual([])
  })

  it('goes by the later word where a number in the title tells two apart, which can be made in any order', () => {
    const left = (...all: readonly Said[]) =>
      lessonsOf(history(...all)).map(({ versions }) => versions)
    // The first study of a set was made again once they had heard the last one of it.
    const [again, fourth] = [
      (label: Label) => said('study 1', 2, label),
      (label: Label) => said('study 4', 1, label),
    ]
    expect(left(fourth(there('pad')), again(gone('pad')))).toEqual([['study 1@2']])
    expect(left(fourth(gone('pad')), again(there('pad')))).toEqual([])
    expect(left(again(gone('pad')), fourth(there('pad')))).toEqual([])
    // Of the versions of one study the one that was made later counts all the same.
    const first = said('study 1', 1, there('pad'))
    expect(left(again(gone('pad')), fourth(gone('pad')), first)).toEqual([['study 1@2']])
    // In one message on both of them neither takes back what is said of the other.
    const message = { said: 'the pad is gone in the first, and fine in the fourth' }
    const both = [again(gone('pad')), fourth(there('pad'))].map((its) => ({ ...its, ...message }))
    expect(left(...both)).toEqual([['study 1@2']])
    expect(left(...[...both].reverse())).toEqual([['study 1@2']])
    // So it is where they had said the first of that before. Had they called it fine there since, that puts
    // their first word right again, and what comes behind it is the later one.
    const [isGone, isThere] = [again(gone('pad')), again(there('pad'))]
    expect(left(isGone, ...both)).toEqual([['study 1@2']])
    expect(left(isGone, isThere, ...both)).toEqual([])
    expect(left(isGone, isThere, isGone, ...both)).toEqual([['study 1@2']])
    expect(left(again(gone('bass')), again(there('bass')), ...both)).toEqual([['study 1@2']])
    // Fine in the version before that is no word on this one, and nor is one of later on what they say now.
    expect(left(said('study 1', 1, gone('pad')), first, ...both)).toEqual([['study 1@2']])
    const [was, is] = [gone('pad'), there('pad')].map((its) =>
      again({ ...its, words: `${its.words} in the bridge`, section: 'bridge' }),
    )
    expect(left(was, ...both, is)).toEqual([['study 1@2']])
    // Fine in the very words that they had for the fourth it was none of theirs on the first, which stood then.
    const [pad, drags] = ['the pad', 'the pad drags'].map((words) =>
      wrong(`timing: ${words}`, 'pad', 'timing'),
    )
    const [padIsFine, dragsNot] = [pad, drags].map((its) => ({ ...its, heard: false }))
    const once = [again(pad), fourth(padIsFine)].map((its) => ({ ...its, ...message }))
    expect(left(again(pad), again(dragsNot), ...once)).toEqual([])
    expect(left(again(pad), fourth(drags), again(dragsNot), ...once)).toEqual([['study 1@2']])
    // Nor does it make a complaint of what they like there again.
    const likes = { ...again(there('pad')), labels: [], liked: ['the pad'] }
    const inOne = [likes, fourth(wrong('the pad'))].map((its) => ({ ...its, ...message }))
    const before = [again(wrong('the pad')), again(fine('the pad'))]
    expect(stillLiked(history(...before, ...inOne)).flatMap(({ liked = [] }) => liked)).toEqual([
      'the pad',
    ])
  })

  it('goes by the later word where a version was thrown away, whose number is given again', () => {
    const on = (version: number, label: Label) => said('harbour', version, label)
    const thrownAway = (its: Said): Said => ({
      ...its,
      ...{ digest: 'another', on: { kind: 'piece', isThrownAway: true } },
    })
    const left = (...all: readonly Said[]) =>
      lessonsOf(history(...all)).map(({ versions }) => versions)
    // The third is there no more, and the second was made after that or before it.
    expect(left(thrownAway(on(3, gone('pad'))), on(2, there('pad')))).toEqual([])
    expect(left(thrownAway(on(3, there('pad'))), on(2, gone('pad')))).toEqual([['harbour@2']])
    expect(left(on(2, there('pad')), thrownAway(on(3, gone('pad'))))).toEqual([['harbour@3']])
    // What is there was made after all that had its number or a lower one.
    for (const version of [1, 3]) {
      const before = thrownAway(inReel('harbour', version, answer(true, 'pad')))
      expect(left(on(3, there('pad')), before)).toEqual([])
      expect(left(on(3, gone('pad')), thrownAway(on(version, there('pad'))))).toEqual([
        ['harbour@3'],
      ])
    }
  })

  it('goes so by a code alone too, and by one that they had given to the same words before', () => {
    const on = (version: number, label: Label) => said('harbour', version, label)
    const enough = on(3, under('timing', '', false))
    const [late, plain] = [on(1, under('timing', 'late claps')), on(2, wrong('late claps'))]
    expect(lessonsOf(history(enough, late))).toEqual([])
    expect(lessonsOf(history(enough, late, plain))).toEqual([])
    const [left, ...rest] = lessonsOf(
      history(on(3, under('timing', 'late claps')), {
        ...enough,
        version: 1,
      }),
    )
    expect([left.versions, rest]).toEqual([['harbour@3'], []])
    // What they put better of an older one is still said of the later one, as they said it there.
    const better = [plain, late]
    const [both] = lessonsOf(history(...better))
    expect(both).toMatchObject({ words: 'late claps', versions: ['harbour@1', 'harbour@2'] })
    const [stays] = lessonsOf(history(...better, on(1, under('timing', '', false))))
    expect(stays.versions).toEqual(['harbour@2'])
  })

  it('goes by the later word where nobody knows which of two versions was made later', () => {
    /** The version 0 stands for a name with no number. */
    const named = (its: Verdict): Verdict =>
      its.work === 'harbour@0' ? { ...its, work: 'harbour', of: 'harbour' } : its
    const left = (...all: readonly Said[]) =>
      lessonsOf(history(...all).map(named)).map(({ versions }) => versions)
    const first = { ...said('harbour', 2, gone('pad')), digest: 'one' }
    // One number can have been given twice, and a name can have none.
    for (const version of [2, 0]) {
      const other = { ...said('harbour', version, there('pad')), digest: 'another' }
      expect(left(first, other)).toEqual([])
      expect(left(other, first)).toEqual([['harbour@2']])
    }
  })

  it('is on that version alone where they still call one wrong that was made later', () => {
    const two = [harbour, said('low tide', 2, gone('strings'))]
    const all = (...since: readonly Said[]) => inShort(lessonsOf(history(...two, ...since)))
    // Then it is no word on another piece either, which that one bears out.
    expect(all(said('low tide', 1, there('strings')))).toEqual(both)
    expect(all(said('low tide', 2, there('strings')))).toEqual([])
    // So it is where one message says both, and that it was fine in the older one first.
    const message = { said: 'the strings are there in the first, and gone in the second' }
    const told = [said('low tide', 1, there('strings')), said('low tide', 2, gone('strings'))]
    const inOne = told.map((its) => ({ ...its, ...message }))
    expect(inShort(lessonsOf(history(harbour, ...inOne)))).toEqual(both)
    // It becomes none once they say no to the later one in a reel, which is a word on that alone.
    const [yes, no] = [true, false].map((is) => inReel('low tide', 2, answer(is, 'strings')))
    const older = said('low tide', 1, there('strings', true))
    expect(inShort(lessonsOf(history(harbour, yes, older, no)))).toEqual([
      `${gone('pad').words} | parts | pad`,
    ])
    // What they say of the later one after that begins anew.
    const [good, bad] = [said('low tide', 1, there('strings')), said('low tide', 2, gone('bass'))]
    expect(inShort(lessonsOf(history(harbour, good, bad)))).toEqual([
      `${gone('bass').words} | parts | bass`,
    ])
  })

  it('leaves what it is no word on, though it has the same code', () => {
    const late = said('harbour', 1, wrong('timing: late claps', 'claps', 'timing'))
    const drags = said('low tide', 1, wrong('timing: the bass drags', 'bass', 'timing'))
    const other = said('night ferry', 1, fine('timing: the bass, and it drags', 'bass', 'timing'))
    expect(inShort(lessonsOf(history(late, drags, other)))).toEqual([
      'timing: late claps | parts | claps',
      'timing: the bass drags | parts | bass',
    ])
  })

  it('leaves it where they only say that the report is wrong of another piece', () => {
    expect(left(said('night ferry', 1, there('pad', true)))).toEqual(both)
    expect(left(said('night ferry', 1, fine(HIDDEN, 'pad', HIDDEN, true)))).toEqual(both)
    // Where they had said it of that one too, they have changed their mind.
    const before = said('night ferry', 1, gone('pad'))
    expect(left(before, said('night ferry', 2, there('pad', true)))).toEqual([])
    // And not where it was somebody else that they had said it of.
    const another = said('night ferry', 1, gone('bass'))
    expect(left(another, said('night ferry', 2, there('pad', true)))).toHaveLength(1)
    // Nor by what they say of it after that.
    expect(left(said('night ferry', 1, there('pad', true)), before)).toEqual([
      'hidden_part | piece',
    ])
    // They had said it with no code in front, which is the same.
    const plain = said('night ferry', 1, wrong('the pad', 'pad'))
    expect(left(plain, said('night ferry', 2, there('pad', true)))).toEqual([])
    // What they had said of it was taken back before, so this one takes nothing back.
    const [long, since] = [said('night ferry', 2, there('pad')), said('night ferry', 3)]
    const no = { ...since, labels: [there('pad', true)] }
    expect(lessonsOf(history(before, long, harbour, no))).toHaveLength(1)
    // Nor does one that came with it in one message, whichever of the two was kept first.
    const message = { said: 'the pad is gone in the first, and the report is wrong on the second' }
    const two = [before, said('night ferry', 2, there('pad', true))].map((its) => ({
      ...{ ...its, ...message },
    }))
    expect(left(...two)).toEqual(both)
    expect(left(...[...two].reverse())).toEqual(both)
  })

  it('leaves it where it is in a reel of another piece, on one variation, or in the same message', () => {
    const no = inReel('night ferry', 1, answer(false, 'pad'))
    expect(left(no)).toEqual(both)
    // It takes back what they had said of that very place, and that alone.
    expect(left(inReel('night ferry', 1, answer(true, 'pad')), no)).toEqual(both)
    const ofOne = { ...said('night ferry', 1, there('pad')), of: 'night ferry@1-2' }
    expect(left(ofOne)).toEqual(both)
    const message = { said: 'the pad is gone in the first, and the second is fine' }
    const [first, second] = [harbour, said('low tide', 1, there('pad'))]
    const told = (more: Partial<Said>) =>
      inShort(lessonsOf(history({ ...first, ...message }, { ...second, ...message, ...more })))
    expect(told({})).toEqual([`${gone('pad').words} | parts | pad`])
    expect(told({ when: '2026-12-16T17:30:00.000Z' })).toHaveLength(1)
    expect(told({ when: DAY_LATER })).toEqual([])
  })

  it('takes off the very same words in another version, whoever a report has them read of there', () => {
    const inVerse = { ...wrong(`${HIDDEN}: the verse`, 'bass', HIDDEN, true), section: 'verse' }
    const [first, second] = [
      said('harbour', 1, inVerse),
      said('harbour', 2, { ...inVerse, about: 'keys' }),
    ]
    const enough = { ...inVerse, about: 'keys', heard: false }
    expect(lessonsOf(history(first, second))).toHaveLength(1)
    expect(lessonsOf(history(first, second, said('harbour', 2, enough)))).toEqual([])
    // With it goes what they had said in those words of another piece.
    const tide = said('low tide', 1, { ...inVerse, about: 'pad' })
    expect(lessonsOf(history(tide, first, said('harbour', 2, enough)))).toEqual([])
    // What they like there is another thing: it can be there and be liked.
    const liked = { ...said('harbour', 2), liked: [inVerse.words] }
    expect(lessonsOf(history(first, liked))).toHaveLength(1)
  })

  it('takes it off where a reel of the same piece asks again, and they do not hear it there', () => {
    const yes = inReel('harbour', 1, answer(true, 'pad'))
    const no = (seconds: number) => inReel('harbour', 2, answer(false, 'pad', seconds))
    expect(lessonsOf(history(yes, no(4)))).toEqual([])
    expect(lessonsOf(history(yes, no(40)))).toHaveLength(1)
  })
})

describe('what they called wrong in one piece and call fine in another', () => {
  const [harbour, tide] = [said('harbour', 1, gone('pad')), said('low tide', 1, gone('strings'))]
  const elsewhere = said('night ferry', 1, fine(HIDDEN, undefined, HIDDEN))
  /** Each lesson of one piece alone: what it is, where it holds, and what it was said of. */
  const ofOne = (...all: readonly Said[]): string[] =>
    lessonsOfOne(history(...all)).map((its) => [...inShort([its]), ...its.versions].join(' | '))

  it('stays a lesson of that very piece, as if they had spoken of no other', () => {
    const [first, second] = [
      `${gone('pad').words} | parts | pad | harbour@1`,
      `${gone('strings').words} | parts | strings | low tide@1`,
    ]
    expect(ofOne(harbour, tide)).toEqual([])
    expect(ofOne(harbour, tide, elsewhere)).toEqual([first, second])
    // Each goes with their word on that one, in whichever version of it.
    expect(ofOne(harbour, tide, elsewhere, said('low tide', 2, there('strings')))).toEqual([first])
    expect(ofOne(harbour, tide, said('low tide', 2, fine(HIDDEN, undefined, HIDDEN)))).toEqual([
      first,
    ])
    const [{ standing, isOfOne, times }] = lessonsOfOne(history(harbour, tide, elsewhere))
    expect({ standing, isOfOne, times }).toEqual({ standing: 0, isOfOne: true, times: 1 })
  })

  it('is one lesson of each piece, with all that they said of it there', () => {
    const more = said('harbour', 2, gone('pad'), gone('bass'))
    expect(ofOne(harbour, more, elsewhere)).toEqual([
      'hidden_part | parts | pad | bass | harbour@1 | harbour@2',
    ])
  })

  it('begins anew for all once they say it again, of that piece or of a third one', () => {
    const again = said('harbour', 2, gone('pad'))
    expect(ofOne(harbour, elsewhere, again)).toEqual([])
    expect(inShort(lessonsOf(history(harbour, elsewhere, again)))).toEqual([
      `${gone('pad').words} | parts | pad`,
    ])
    // Of another part it is another thing, and leaves this one as it was.
    const other = said('harbour', 2, gone('bass'))
    expect(ofOne(harbour, elsewhere, other)).toEqual([
      `${gone('pad').words} | parts | pad | harbour@1`,
    ])
    const third = said('station', 1, gone('bass'))
    expect(ofOne(harbour, elsewhere, third)).toEqual([
      `${gone('pad').words} | parts | pad | harbour@1`,
    ])
    expect(inShort(lessonsOf(history(harbour, elsewhere, third)))).toEqual([
      `${gone('bass').words} | parts | bass`,
    ])
  })

  it('is counted as one that stands, and as one with a later word', () => {
    expect(lessonCounts(history(harbour, elsewhere))).toEqual({ stopped: 0, unspoken: 0 })
    const own = said('harbour', 2, there('pad'))
    expect(lessonCounts(history(harbour, elsewhere, own))).toEqual({ stopped: 1, unspoken: 0 })
  })
})

describe('what they called wrong in one piece', () => {
  const its = (...all: readonly Said[]) => wrongIn(new Set(['harbour']), history(...all))
  const lines = (...all: readonly Said[]) =>
    its(...all).map(({ words, code, parts, versions }) =>
      [words ?? code, ...parts, ...versions].join(' | '),
    )

  it('stays until they say so of that piece, whatever they say of others', () => {
    const bad = said('harbour', 1, wrong(SHORT, 'pad'))
    const elsewhere = said('low tide', 1, fine(SHORT, 'pad'))
    expect(lines(bad, elsewhere)).toEqual([`${SHORT} | pad | harbour@1`])
    expect(lines(bad, said('harbour', 2, fine(SHORT, 'pad')))).toEqual([])
    expect(lines(elsewhere)).toEqual([])
    expect(lines(said('low tide', 1, wrong(SHORT, 'pad')))).toEqual([])
  })

  it('is each thing by itself in their own words, with all the parts that an entry is of', () => {
    const [bass, keys] = ['bass', 'keys'].map((part) => wrong(HIDDEN, part, HIDDEN, true))
    expect(
      lines(
        said('harbour', 1, gone('pad'), wrong('timing: late claps', 'claps', 'timing')),
        said('harbour', 2, bass, keys, wrong('timing: the bass drags', 'bass', 'timing')),
      ),
    ).toEqual([
      ...['hidden_part | bass | keys | harbour@2', 'timing: the bass drags | bass | harbour@2'],
      ...[`${gone('pad').words} | pad | harbour@1`, 'timing: late claps | claps | harbour@1'],
    ])
    // Two that have one code and came in one message have their own words each.
    expect(lines(said('harbour', 1, gone('pad'), gone('bass')))).toEqual([
      `${gone('pad').words} | pad | harbour@1`,
      `${gone('bass').words} | bass | harbour@1`,
    ])
  })

  it('is told once where they said it again, as they said it last', () => {
    const verse = { ...gone('pad'), section: 'verse' }
    expect(lines(said('harbour', 1, wrong(SHORT)), said('harbour', 2, wrong(SHORT)))).toEqual([
      `${SHORT} | harbour@2`,
    ])
    const late = 'timing: late claps'
    expect(
      lines(
        said('harbour', 1, wrong('late claps')),
        said('harbour', 2, wrong(late, 'claps', 'timing')),
      ),
    ).toEqual([`${late} | claps | harbour@2`])
    // Where the next version has no such part, the same words are the same all the same.
    const [first, second] = ['claps', undefined].map((part) => wrong(late, part, 'timing'))
    expect(lines(said('harbour', 1, first), said('harbour', 2, second))).toEqual([
      `${late} | harbour@2`,
    ])
    // Two places are two things.
    const chorus = { ...gone('pad'), section: 'chorus' }
    expect(lines(said('harbour', 1, verse), said('harbour', 2, chorus))).toHaveLength(2)
    expect(lines(said('harbour', 1, verse), said('harbour', 2, gone('pad')))).toHaveLength(1)
    expect(lines(said('harbour', 1, gone('bass')), said('harbour', 2, gone('pad')))).toHaveLength(2)
  })

  it('is told once of three versions in a set, whichever of them they spoke of last', () => {
    // The second version of a title is later than the first, and between two titles it is the later word.
    const [first, second, other] = [
      said('harbour', 1, wrong(SHORT)),
      said('harbour', 2, wrong(SHORT)),
      said('harbour-2', 1, wrong(SHORT)),
    ]
    for (const [all, last] of [
      [[first, second, other], 'harbour-2@1'],
      [[first, other, second], 'harbour@2'],
      [[second, first, other], 'harbour-2@1'],
      [[second, other, first], 'harbour-2@1'],
      [[other, first, second], 'harbour@2'],
      [[other, second, first], 'harbour@2'],
    ] as const) {
      expect(lines(...all)).toEqual([`${SHORT} | ${last}`])
    }
  })

  it('keeps where they had said it before, in whichever words it was said again since', () => {
    const before = (...all: readonly Said[]) =>
      its(...all).map((lesson) => lesson.before?.map(({ of }) => of))
    const [first, second] = [said('harbour', 1, wrong(SHORT)), said('harbour', 2, wrong(SHORT))]
    expect(before(first)).toEqual([undefined])
    expect(before(first, second)).toEqual([['harbour@1']])
    expect(before(second, first)).toEqual([['harbour@1']])
    // A word on the bridge is said again by one on the bass there, and that by one on the bass.
    const bridge = { ...wrong(`${HIDDEN}: the bridge`, 'bridge', HIDDEN), section: 'bridge' }
    const inPlace = { ...gone('bass'), words: 'hidden_part: bass in the bridge', section: 'bridge' }
    const all = [
      said('harbour', 1, bridge),
      said('harbour', 2, inPlace),
      said('harbour', 3, gone('bass')),
    ]
    expect(before(...all)).toEqual([['harbour@1', 'harbour@2']])
    // Of another part it is another thing, and so is what is fine by now.
    expect(before(said('harbour', 1, gone('pad')), ...all.slice(2))).toEqual([undefined, undefined])
    expect(before(first, said('harbour', 1, fine(SHORT)), second)).toEqual([undefined])
    // Words that had two codes in front of them are neither of those with none, and were said since.
    const coded = said('harbour', 1, under('timing', SHORT), under('rooms', SHORT))
    expect(before(coded, second)).toEqual([undefined, undefined, undefined])
  })

  it('is told with whom it is of, until they say it of that one again or that it is fine', () => {
    const alone = wrong(HIDDEN, undefined, HIDDEN)
    const inVerse = { ...wrong(`${HIDDEN}: the verse`, 'verse', HIDDEN), section: 'verse' }
    const inPlace = { ...gone('bass'), words: 'hidden_part: bass in the verse', section: 'verse' }
    const bass = said('harbour', 1, gone('bass'))
    const [told, both] = [`${gone('bass').words} | bass | harbour@1`, `${HIDDEN} | harbour@2`]
    expect(lines(bass, said('harbour', 2, alone))).toEqual([both, told])
    expect(lines(bass, said('harbour', 2, inVerse))).toEqual([
      ...[`${HIDDEN}: the verse | harbour@2`, told],
    ])
    expect(lines(bass, said('harbour', 2, inPlace))).toHaveLength(2)
    // A word on somebody else stands for one on nobody, and for that alone.
    expect(lines(bass, said('harbour', 2, alone), said('harbour', 3, gone('pad')))).toEqual([
      ...[`${gone('pad').words} | pad | harbour@3`, told],
    ])
    expect(lines(said('harbour', 1, inVerse), said('harbour', 2, alone))).toHaveLength(2)
    // The others are told of whom it is as well, and no less far does it reach.
    for (const later of [alone, inVerse]) {
      const all = [bass, said('harbour', 2, later)]
      const scopes = (...its: readonly Said[]) =>
        lessonsOf(history(...its)).map(({ scope }) => scope)
      expect(scopes(...all)).toEqual([{ of: 'parts', parts: ['bass'] }])
      expect(scopes(...[...all].reverse())).toEqual([{ of: 'parts', parts: ['bass'] }])
      expect(scopes(...all, said('low tide', 1, gone('bass')))).toEqual([
        { of: 'role', role: 'bass' },
      ])
    }
  })

  it('is told once, in their words, where they say it with a yes at a place of a reel', () => {
    const yes = answer(true, 'pad')
    const [words] = [`${gone('pad').words} | pad | harbour@1`]
    expect(lines(inReel('harbour', 1, gone('pad'), yes))).toEqual([words])
    // Another part, and another place than that of the reel, are another thing.
    expect(lines(inReel('harbour', 1, gone('bass'), yes))).toHaveLength(2)
    const inVerse = { ...yes, at: { seconds: 4, section: 'verse' } }
    const chorus = { ...gone('pad'), section: 'chorus' }
    expect(lines(inReel('harbour', 1, chorus, inVerse))).toHaveLength(2)
    expect(lines(inReel('harbour', 1, { ...chorus, section: 'verse' }, inVerse))).toHaveLength(1)
    expect(lines(inReel('harbour', 1, gone('pad'), inVerse))).toEqual([words])
    // So is something else about that part, and what they say is fine in the rest of the reel.
    expect(lines(inReel('harbour', 1, wrong('it drags', 'pad'), yes))).toHaveLength(2)
    expect(lines(inReel('harbour', 1, there('pad'), yes))).toHaveLength(1)
    // And so is a yes at one place, after what they had said of another one.
    expect(lines(said('harbour', 1, chorus), inReel('harbour', 1, inVerse))).toHaveLength(2)
    // After what they had said of no place it says the same again, of this version or a later one.
    for (const version of [1, 2]) {
      const since = inReel('harbour', version, inVerse)
      expect(lines(said('harbour', 1, gone('pad')), since)).toEqual([
        `hidden_part | pad | harbour@${version}`,
      ])
      expect(lines(said('harbour', 1, gone('bass')), since)).toHaveLength(2)
    }
  })

  it('says of each which later version they were silent on', () => {
    const all = its(
      said('harbour', 1, wrong(SHORT)),
      said('harbour', 2, gone('pad')),
      said('low tide', 3),
    )
    expect(all.map(({ versions, unsaidOf }) => [...versions, unsaidOf])).toEqual([
      ['harbour@2', undefined],
      ['harbour@1', 'harbour@2'],
    ])
  })

  it('tells of no silence on a version that they said it again of, with a part or a place more or less', () => {
    const silences = (...all: readonly Said[]) => its(...all).map(({ unsaidOf }) => unsaidOf)
    const narrow = said('harbour', 1, wrong('narrow', undefined, 'narrow'))
    const inChorus = { ...wrong('narrow: the chorus', 'chorus', 'narrow'), section: 'chorus' }
    const [again, dark] = [said('harbour', 2, inChorus), wrong('dark', undefined, 'dark')]
    expect(silences(narrow, again)).toEqual([undefined, undefined])
    // On the one after that they were silent on both.
    const third = said('harbour', 3, dark)
    expect(silences(narrow, again, third)).toEqual([undefined, 'harbour@3', 'harbour@3'])
    expect(silences(narrow, again, said('harbour', 3, inChorus))).toEqual([undefined, undefined])
    // Said again of the older one, or of the same, it leaves the later one as silent as it was.
    for (const version of [1, 2]) {
      const first = said('harbour', 2, wrong('narrow', undefined, 'narrow'))
      const more = said('harbour', version, inChorus)
      expect(silences(first, third, more)).toEqual([undefined, undefined, 'harbour@3'])
    }
    const [alone, bass] = [wrong(HIDDEN, undefined, HIDDEN), said('harbour', 1, gone('bass'))]
    const inVerse = { words: 'hidden_part: the bass in the verse', section: 'verse' }
    for (const label of [alone, { ...gone('bass'), ...inVerse }]) {
      expect(silences(bass, said('harbour', 2, label))).toEqual([undefined, undefined])
    }
    const there = { ...wrong(`${HIDDEN}: the verse`, 'verse', HIDDEN), section: 'verse' }
    const nobody = said('harbour', 1, there)
    expect(silences(nobody, said('harbour', 2, gone('bass')))).toEqual([undefined, undefined])
    // The very same words are read of whoever each report has there.
    const [low, high] = ['bass', 'keys'].map((part, n) =>
      said('harbour', n + 1, wrong(`${HIDDEN}: there`, part, HIDDEN, true)),
    )
    expect(silences(low, high)).toEqual([undefined, undefined])
    // Somebody else is another thing.
    expect(silences(bass, said('harbour', 2, gone('pad')))).toEqual([undefined, 'harbour@2'])
  })

  it('goes by the variation that they heard, in whichever version', () => {
    const heard = (version: number, variation: number, label: Label): Said => ({
      ...{ ...said('harbour', version, label), of: `harbour@${version}-${variation}` },
    })
    const dull = heard(1, 3, wrong('dull'))
    expect(lines(dull, heard(2, 2, fine('dull')))).toEqual(['dull | harbour@1-3'])
    expect(lines(dull, heard(2, 3, fine('dull')))).toEqual([])
    expect(lines(dull, said('harbour', 2, fine('dull')))).toEqual([])
  })

  it('is read with a number at the end of the title, and from no trial', () => {
    expect(lines(said('harbour 2', 1, wrong(SHORT)))).toEqual([`${SHORT} | harbour 2@1`])
    expect(lines({ ...said('harbour', 1, wrong(SHORT)), kind: 'trial' })).toEqual([])
  })
})

describe('how the lessons stand', () => {
  it('counts a matter they spoke of again and no longer call wrong', () => {
    const own = history(
      said('harbour', 1, wrong(SHORT, 'pad')),
      said('harbour', 2, fine(SHORT, 'pad')),
    )
    expect(lessonCounts(own)).toEqual({ stopped: 1, unspoken: 0 })
  })

  it('counts one alone as stopped where its very words are fine, though it is of another version', () => {
    const timing = (words: string) => wrong(`timing: ${words}`, 'keys', 'timing')
    const with2 = (words: string) =>
      history(
        said('harbour', 1, timing('the keys')),
        said('harbour', 2, timing('the keys drag')),
        said('harbour', 2, { ...timing(words), heard: false }),
      )
    const one = with2('the keys')
    expect(lessonsOf(one).map(({ words }) => words)).toEqual(['timing: the keys drag'])
    expect(lessonCounts(one)).toEqual({ stopped: 1, unspoken: 1 })
    // Words that are those of neither are on both.
    const both = with2('keys')
    expect(lessonsOf(both)).toEqual([])
    expect(lessonCounts(both)).toEqual({ stopped: 2, unspoken: 0 })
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

  it('counts one as spoken of that they called fine in an older version since, and stopped it is not', () => {
    const wrongIn2 = said('harbour', 2, gone('pad'), gone('bass'))
    const fineIn1 = said('harbour', 1, there('pad'))
    expect(lessonCounts(history(wrongIn2, fineIn1))).toEqual({ stopped: 0, unspoken: 0 })
    // Said before that it is no later word, and nor is one on something else.
    expect(lessonCounts(history(fineIn1, wrongIn2))).toEqual({ stopped: 0, unspoken: 1 })
    const other = said('harbour', 1, there('keys'))
    expect(lessonCounts(history(wrongIn2, other))).toEqual({ stopped: 0, unspoken: 1 })
  })

  it('counts nothing of what was never called wrong', () => {
    expect(lessonCounts(history(said('harbour', 1, fine(SHORT, 'pad'))))).toEqual({
      stopped: 0,
      unspoken: 0,
    })
  })

  it('counts nothing as stopped that was only given a code, or that is fine of one part alone', () => {
    const plain = wrong('the pad is gone')
    const coded = wrong('hidden_part: the pad is gone', 'pad', HIDDEN)
    const again = history(said('harbour', 1, plain), said('harbour', 1, coded))
    expect(lessonCounts(again)).toEqual({ stopped: 0, unspoken: 1 })
    const apart = history(said('harbour', 1, gone('pad'), gone('bass')))
    expect(lessonCounts(apart)).toEqual({ stopped: 0, unspoken: 1 })
    const one = history(
      said('harbour', 1, gone('pad'), gone('bass')),
      said('harbour', 2, there('pad')),
    )
    expect(lessonCounts(one)).toEqual({ stopped: 0, unspoken: 1 })
  })
})

it('reads a thousand verdicts in about the time of ten times a hundred, on as many pieces or on one', () => {
  const words = (n: number): Label[] => [
    wrong(`timing: the bass is late ${n % 40}`, 'bass', 'timing'),
    { ...gone(['pad', 'bass', 'keys'][n % 3]), told: n % 2 === 0 },
    fine(HIDDEN, 'keys', HIDDEN, true),
  ]
  const all = (length: number, work: (n: number) => Said): Verdict[] =>
    history(...Array.from({ length }, (_, n) => ({ ...work(n), said: `take ${n}` })))
  // In time of the processor, so that what else runs beside it counts for little.
  const took = (verdicts: readonly Verdict[], times: number): number => {
    const began = process.cpuUsage()
    for (let i = 0; i < times; i += 1) {
      lessonsOf(verdicts)
      lessonCounts(verdicts)
      wrongIn(new Set(['harbour']), verdicts)
    }
    const { user, system } = process.cpuUsage(began)
    return (user + system) / 1e6
  }
  for (const work of [
    (n: number) => said(`harbour ${'abcdefghij'[n % 10]}${n}`, 1, ...words(n)),
    (n: number) => said('harbour', n + 1, ...words(n)),
  ]) {
    const [thousand, hundred] = [all(1000, work), all(100, work)]
    // How long it takes depends on the machine, so one is held against the other. It was up to four
    // times as long, and with each verdict held against each of them it would be ten times.
    const isMore = () => took(thousand, 1) > 7 * took(hundred, 10) + 0.05
    // Once can be chance on a busy machine, and three times in a row is not.
    expect(isMore() && isMore() && isMore()).toBe(false)
  }
}, 60_000)
