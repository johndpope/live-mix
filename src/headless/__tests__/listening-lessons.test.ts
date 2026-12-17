// What a person's words still hold, read out of their verdicts as lessons: where
// each one holds, what a later word of theirs does to it, and what two tellings
// of one matter widen it to. And apart from that, what they called wrong in one
// piece and stand by there, whatever they said of others since.

import { describe, expect, it } from 'vitest'

import { type Lesson, lessonCounts, lessonsOf, wrongIn } from '../listening/lessons'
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

const history = (...all: readonly Said[]): Verdict[] =>
  all.map(({ work, version, labels, kind = 'piece', ...its }, index) => ({
    ...{ form: 1 as const, of: `${work}@${version}`, kind, title: work },
    // A verdict names the version it is of, and a work is all of its versions.
    work: `${work}@${version}`,
    ...{ digest: `digest-${version}`, when: '2026-12-16T10:00:00.000Z', turn: index, ...its },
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
    const [again] = lessonsOf(history(...all, { ...later, when: DAY_LATER }))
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
  })

  it('tells two codes that nothing looks for apart, where they gave each alone', () => {
    const alone = (code: string) => wrong(code, undefined, code)
    const all = history(said('harbour', 1, alone('timing'), alone('material')))
    expect(lessonsOf(all).map(({ words }) => words)).toEqual(['timing', 'material'])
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

  it('leaves it where the same words are what they like in another piece', () => {
    const dry = said('harbour', 1, wrong('dry', undefined, 'dry'))
    const all = (its: Partial<Said>) => lessonsOf(history(dry, { ...said('low tide', 1), ...its }))
    // What a report says of a piece can be there and be liked.
    expect(all({ liked: ['dry'] })).toHaveLength(1)
    expect(all({ labels: [fine('dry', undefined, 'dry')] })).toEqual([])
    const odd = said('harbour', 1, wrong('the odd hats'))
    const liked = { ...said('low tide', 1), liked: ['the odd hats'] }
    expect(lessonsOf(history(odd, liked))).toEqual([])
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

  it('takes it off where a reel of the same piece asks again, and they do not hear it there', () => {
    const yes = inReel('harbour', 1, answer(true, 'pad'))
    const no = (seconds: number) => inReel('harbour', 2, answer(false, 'pad', seconds))
    expect(lessonsOf(history(yes, no(4)))).toEqual([])
    expect(lessonsOf(history(yes, no(40)))).toHaveLength(1)
  })
})

describe('what they called wrong in one piece', () => {
  const its = (...all: readonly Said[]) => wrongIn('harbour', history(...all))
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
    // Two places are two things.
    const chorus = { ...gone('pad'), section: 'chorus' }
    expect(lines(said('harbour', 1, verse), said('harbour', 2, chorus))).toHaveLength(2)
    expect(lines(said('harbour', 1, verse), said('harbour', 2, gone('pad')))).toHaveLength(1)
    expect(lines(said('harbour', 1, gone('bass')), said('harbour', 2, gone('pad')))).toHaveLength(2)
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
    const all = history(
      said('harbour', 1, wrong(SHORT, 'pad')),
      said('low tide', 1, fine(SHORT, 'pad')),
    )
    expect(lessonCounts(all)).toEqual({ stopped: 1, unspoken: 0 })
    const own = history(
      said('harbour', 1, wrong(SHORT, 'pad')),
      said('harbour', 2, fine(SHORT, 'pad')),
    )
    expect(lessonCounts(own)).toEqual({ stopped: 1, unspoken: 0 })
  })

  it('counts what was taken back of one version, though the words are those for another one', () => {
    const timing = (words: string) => wrong(`timing: ${words}`, 'keys', 'timing')
    const all = history(
      said('harbour', 1, timing('the keys')),
      said('harbour', 2, timing('the keys drag')),
      said('harbour', 2, { ...timing('the keys'), heard: false }),
    )
    expect(lessonsOf(all)).toEqual([])
    expect(lessonCounts(all)).toEqual({ stopped: 2, unspoken: 0 })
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

it('reads a thousand verdicts in a moment, on as many pieces or on one', () => {
  const words = (n: number): Label[] => [
    wrong(`timing: the bass is late ${n % 40}`, 'bass', 'timing'),
    { ...gone(['pad', 'bass', 'keys'][n % 3]), told: n % 2 === 0 },
    fine(HIDDEN, 'keys', HIDDEN, true),
  ]
  const all = (work: (n: number) => Said): Verdict[] =>
    history(...Array.from({ length: 1000 }, (_, n) => ({ ...work(n), said: `take ${n}` })))
  // In time of the processor, so that what else runs beside it counts for little.
  const took = (verdicts: readonly Verdict[]): number => {
    const began = process.cpuUsage()
    lessonsOf(verdicts)
    lessonCounts(verdicts)
    wrongIn('harbour', verdicts)
    const { user, system } = process.cpuUsage(began)
    return (user + system) / 1000
  }
  // It took 0.2 s for as many pieces and 0.4 s for one.
  expect(
    took(all((n) => said(`harbour ${'abcdefghij'[n % 10]}${n}`, 1, ...words(n)))),
  ).toBeLessThan(3000)
  expect(took(all((n) => said('harbour', n + 1, ...words(n))))).toBeLessThan(3000)
}, 20_000)
