// What is said of a lesson. The sentences are held here word for word, so that
// nothing can be added to them, a name among them, without this file saying so.

import { describe, expect, it } from 'vitest'

import { type Lesson } from '../listening/lessons'
import { brokenLine, lessonLine, lessonStanding, makerLine } from '../listening/say-lesson'

const SHORT = 'the phrases are cut too short'

const lesson = (its: Partial<Lesson> = {}): Lesson => ({
  ...{ matter: `words ${SHORT}`, words: SHORT, scope: { of: 'parts', parts: ['pad'] } },
  ...{ standing: 0, times: 1, works: ['harbour'], versions: ['harbour@2'] },
  ...{ parts: ['pad'], turn: 0 },
  ...its,
})

/** One that was said in several words, or in none of their own: it is told by the code. */
const coded = (its: Partial<Lesson> = {}): Lesson =>
  lesson({ matter: 'code hidden_part', code: 'hidden_part', words: undefined, ...its })

const TWO = {
  ...{ standing: 1, times: 2 },
  ...{ works: ['harbour', 'low-tide'], versions: ['low-tide@1', 'harbour@2'] },
}

describe('what is said of one lesson', () => {
  it('is their own words, where it holds, and the call that takes it off', () => {
    expect(lessonLine(lesson())).toBe(
      '"the phrases are cut too short" of pad, said once. If they say it is fine now: keep_verdict {"of":"harbour@2","fine":["the phrases are cut too short"]}.',
    )
  })

  it('says what the piece did, where one is broken', () => {
    const line = brokenLine(lesson(), 'the longest pad sounds for 0.4 s, under the 2 s of a bar')
    expect(line).toBe(
      'they said "the phrases are cut too short" of pad, last said of harbour@2, and the longest pad sounds for 0.4 s, under the 2 s of a bar',
    )
  })

  it('says which version before that one had it right, for whoever makes the next', () => {
    const said = `"${SHORT}" of pad, last said of harbour@2`
    expect(makerLine(lesson({ fineIn: 'harbour@1' }))).toBe(
      `${said}, in harbour@1 they called it fine`,
    )
    const elsewhere = { fineIn: 'harbour@1', heard: [{ of: 'harbour@2', isElsewhere: true }] }
    expect(makerLine(lesson({ ...elsewhere, unsaidOf: 'harbour@3' } as Partial<Lesson>))).toBe(
      `${said} in another folder, not said again of harbour@3 there, in harbour@1 there they called it fine`,
    )
  })

  it('counts the material it stands on, and says how wide it has grown', () => {
    const wide = lesson({ ...TWO, scope: { of: 'role', role: 'pad' } })
    expect(lessonLine(wide)).toContain('of any pad, said of 2 pieces')
    expect(
      lessonLine(lesson({ scope: { of: 'piece' }, standing: 2, works: ['a', 'b', 'c'] })),
    ).toContain('anywhere in a piece, said of 3 pieces')
  })

  it('counts the versions of one piece, and says once only of what was said once', () => {
    const versions = ['harbour@1', 'harbour@2']
    expect(lessonLine(lesson({ times: 3, versions }))).toContain(' of pad, said of 2 versions. If')
    expect(lessonLine(lesson({ times: 3 }))).toContain(' of pad, said 3 times. If')
  })

  it('names every part and every section it is of', () => {
    const parts = ['bass', 'keys', 'pad']
    expect(lessonLine(lesson({ scope: { of: 'parts', parts } }))).toContain(
      ' of bass, keys and pad,',
    )
    const sections = ['verse', 'chorus']
    expect(lessonLine(lesson({ scope: { of: 'sections', sections } }))).toContain(
      ' in verse and chorus,',
    )
  })

  it('is the code with their newest words beside it, where they put it in several', () => {
    const two = coded({ ...TWO, lately: 'hidden_part: the pad' })
    expect(lessonLine(two)).toBe(
      'hidden_part of pad, said of 2 pieces, last as "hidden_part: the pad". If they say it is fine now: keep_verdict {"of":"harbour@2","fine":["hidden_part"]}.',
    )
  })

  it('never has the question of a reel for their words, and says that a reel asked', () => {
    expect(lessonLine(coded({ isAsked: true }))).toBe(
      'hidden_part of pad, said once in a reel. If they say it is fine now: keep_verdict {"of":"harbour@2","fine":["hidden_part"]}.',
    )
    expect(lessonLine(coded({ ...TWO, isAsked: true }))).toContain(
      'hidden_part of pad, said of 2 pieces, last in a reel. If',
    )
  })

  it('has the place that a yes was to, and of more than two of them how many others there are', () => {
    const places = [12, 23, 41, 60].map((seconds, n) => ({ seconds, section: 'B', bar: 5 + n }))
    const said = (count: number): string =>
      makerLine(coded({ isAsked: true, places: places.slice(0, count) }))
    const of = 'hidden_part of pad, last said of harbour@2 in a reel'
    expect([0, 1, 2, 3, 4].map(said)).toEqual([
      of,
      `${of}, at 0:12 (B, bar 5)`,
      `${of}, at 0:12 (B, bar 5) and 0:23 (B, bar 6)`,
      `${of}, at 0:12 (B, bar 5), 0:23 (B, bar 6) and 1 more`,
      `${of}, at 0:12 (B, bar 5), 0:23 (B, bar 6) and 2 more`,
    ])
    // A sound has no sections, and one without bars has its seconds alone.
    const at = [{ seconds: 0.5 }]
    expect(makerLine(coded({ isAsked: true, places: at }))).toBe(`${of}, at 0.5 s`)
  })

  it('cuts words too long for a line, and writes no call that would take nothing off', () => {
    const long = lesson({ words: `cut too short ${'la '.repeat(40)}end` })
    const line = lessonLine(long)
    expect(line.length).toBeLessThan(200)
    expect(line).not.toContain('keep_verdict {')
    expect(line).toContain('It is taken off by its very words in "fine", with harbour@2 in "of".')
    // What just fits is told whole, and the call with it.
    const whole = `cut too short ${'la '.repeat(18)}end.`
    expect(whole).toHaveLength(72)
    expect(lessonLine(lesson({ words: whole }))).toContain(`"fine":["${whole}"]}.`)
    expect(lessonLine(lesson({ words: `${whole}.` }))).not.toContain('keep_verdict {')
  })

  it('leads to long words in this folder, also once the version that they are of was thrown away', () => {
    const words = `cut too short ${'la '.repeat(40)}end`
    const heard = [{ of: 'harbour@1' }, { of: 'harbour-2@1', isElsewhere: true as const }]
    const versions = heard.map(({ of }) => of)
    expect(
      lessonLine(lesson({ words, versions, heard }), () => false, { of: 'harbour@2', fine: words }),
    ).toContain(
      'It is taken off by its very words in "fine", with harbour@2 in "of". harbour@1 in "of" and nothing else tells them whole.',
    )
  })

  it('says what it was last said of where the call is of another version, also of another title', () => {
    const heard = [{ of: 'low-tide@1' }, { of: 'harbour@2' }]
    const of = { heard, versions: heard.map((its) => its.of), works: ['low-tide', 'harbour'] }
    const line = (now: string): string =>
      lessonLine(lesson({ ...of, standing: 1, times: 2 }), () => true, { of: now, fine: SHORT })
    for (const now of ['harbour@3', 'low-tide@1'])
      expect(line(now)).toContain('said of 2 pieces, last of harbour@2. If they say it is fine now')
    expect(line('harbour@2')).toContain('said of 2 pieces. If they say it is fine now')
  })

  it('names the newest version that is still here in the call that takes it off', () => {
    const versions = ['harbour@1', 'low-tide@3', 'low-tide@4']
    const call = (isHere?: (version: string) => boolean): string =>
      lessonLine(lesson({ versions }), isHere)
    expect(call()).toContain('keep_verdict {"of":"low-tide@4","fine":["the phrases')
    expect(call((version) => version !== 'low-tide@4')).toContain('keep_verdict {"of":"low-tide@3"')
    expect(call((version) => version === 'harbour@1')).toContain('keep_verdict {"of":"harbour@1"')
  })

  it('has a number of a variation in the call only where it was said of that one alone', () => {
    const call = (...versions: readonly string[]): string =>
      lessonLine(lesson({ versions, times: versions.length }))
    expect(call('footstep@2-3')).toContain(
      'said once. If they say it is fine now: keep_verdict {"of":"footstep@2-3"',
    )
    expect(call('footstep@2-1', 'footstep@2-3')).toContain(
      'said 2 times. If they say it is fine now: keep_verdict {"of":"footstep@2"',
    )
    expect(call('footstep@1-3', 'footstep@2-3')).toContain('said of 2 versions. If')
  })

  it('says where the call is taken where none of them is in this folder, and what a word on another one can do', () => {
    const gone = (its: Lesson): string => lessonLine(its, () => false)
    const call = (fine: string): string =>
      `harbour@2 is not in this folder. If they say it is fine now: keep_verdict {"of":"harbour@2","fine":["${fine}"]} in the folder it is in.`
    const others = 'The same in "fine" of another piece can end it for all but this one.'
    expect(gone(lesson())).toBe(`"${SHORT}" of pad, said once. ${call(SHORT)} ${others}`)
    expect(gone(coded({ isAsked: true }))).toBe(
      `hidden_part of pad, said once in a reel. ${call('hidden_part')} ${others}`,
    )
    expect(gone(coded({ words: 'hidden_part: the pad' }))).toBe(
      `"hidden_part: the pad" of pad, said once. ${call('hidden_part: the pad')} ${others}`,
    )
    // A word on a thing of another kind does nothing.
    expect(gone(lesson({ kind: 'sound' }))).toContain(' in "fine" of another sound can end it')
    // Of several versions it is the one that they said it of last, and not one variation of that.
    expect(gone(lesson({ versions: ['footstep@1-3', 'footstep@2-3'] }))).toContain(
      '. footstep@2 is not in this folder. If they say it is fine now: keep_verdict {"of":"footstep@2",',
    )
  })

  it('has their words whole in that call, as nothing else tells them there', () => {
    const words = `cut too short ${'la '.repeat(40)}end`
    const line = lessonLine(lesson({ words }), () => false)
    expect(line).toContain('la..." of pad, said once.')
    expect(line).toContain(`"fine":["${words}"]} in the folder it is in.`)
  })
})

describe('the line a maker is told', () => {
  it('is their own words, where they hold and what they were last said of', () => {
    expect(makerLine(lesson())).toBe(
      '"the phrases are cut too short" of pad, last said of harbour@2',
    )
    const wide = lesson({ ...TWO, scope: { of: 'role', role: 'pad' } })
    expect(makerLine(wide)).toBe(
      '"the phrases are cut too short" of any pad, said of 2 pieces, last said of harbour@2',
    )
  })

  it('says of which later version it was not said again', () => {
    const line = 'last said of harbour@2, not said again of harbour@4'
    expect(makerLine(lesson({ unsaidOf: 'harbour@4' }))).toContain(line)
    expect(brokenLine(lesson({ unsaidOf: 'harbour@4' }), 'it is')).toContain(line)
    expect(lessonLine(lesson({ unsaidOf: 'harbour@4' }))).toContain(
      'said once, not said again of harbour@4. If they say',
    )
  })

  it('counts one message about many pieces as said once, and names no place for it', () => {
    const seven = { works: ['a', 'b', 'c'], scope: { of: 'work', work: 'a' } } as const
    expect(makerLine(lesson(seven))).toBe(
      '"the phrases are cut too short", said once, of 3 pieces, last said of harbour@2',
    )
    expect(makerLine(lesson({ ...seven, scope: { of: 'piece' }, standing: 1 }))).toContain(
      'anywhere in a piece, said 2 times, of 3 pieces',
    )
  })

  it('tells a later version from one of the same name', () => {
    const gone = ' (thrown away since)'
    const lineOf = (unsaidOf: string): string =>
      makerLine(lesson({ unsaidOf }), undefined, { gone })
    expect(lineOf('harbour@2')).toMatch(/last said of harbour@2, not said again of a later render$/)
    expect(lineOf('harbour@4')).toMatch(/, not said again of harbour@4 \(thrown away since\)$/)
  })

  it('has the code where the words are several, and how it was said last', () => {
    const two = coded({ ...TWO, lately: 'hidden_part: the pad' })
    expect(makerLine(two)).toBe(
      'hidden_part of pad, said of 2 pieces, last said of harbour@2 as "hidden_part: the pad"',
    )
    expect(makerLine(coded({ isAsked: true, unsaidOf: 'harbour@4' }))).toBe(
      'hidden_part of pad, last said of harbour@2 in a reel, not said again of harbour@4',
    )
  })

  it('sets what is said of the version apart from all that stands behind it', () => {
    const beside = { aside: ', which this one is not made from', before: 'harbour@1' }
    const said = 'last said of harbour@2, which this one is not made from'
    for (const [one, how] of [
      [coded({ lately: 'hidden_part: the pad' }), ', as "hidden_part: the pad"'],
      [coded({ isAsked: true }), ', in a reel'],
      [lesson(), ''],
    ] as const) {
      expect(makerLine({ ...one, unsaidOf: 'harbour@4' }, undefined, beside)).toContain(
        `${said}${how}, and before that of harbour@1, not said again of harbour@4`,
      )
    }
  })

  it('has as much of their words as there is room for', () => {
    const long = lesson({ words: 'la '.repeat(40).trim() })
    expect(makerLine(long)).toContain('..."')
    expect(makerLine(long, 160)).not.toContain('..."')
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

  it('names what stopped coming back, three at most, and counts the others', () => {
    const settled = [
      lesson(),
      coded({ lately: 'hidden_part: the pad' }),
      coded({ isAsked: true, versions: ['low-tide@4'] }),
      lesson({ words: 'it drags', heard: [{ of: 'harbour@7', isElsewhere: true }] }),
      lesson({ words: 'the end is odd' }),
    ]
    const those = [
      `"${SHORT}" (harbour@2)`,
      '"hidden_part: the pad" (harbour@2)',
      'hidden_part of pad (low-tide@4)',
    ]
    const lineOf = (all: readonly Lesson[]): string | undefined =>
      lessonStanding([], { stopped: all.length, unspoken: 0, settled: all }).at(-1)
    expect(lineOf(settled)).toBe(
      `5 matters they spoke of again and no longer call wrong: ${those.join(', ')} and 2 more.`,
    )
    expect(lineOf(settled.slice(0, 3))).toBe(
      `3 matters they spoke of again and no longer call wrong: ${those[0]}, ${those[1]} and ${those[2]}.`,
    )
    expect(lineOf(settled.slice(3, 4))).toBe(
      '1 matter they spoke of again and no longer call wrong: "it drags" (harbour@7 in another folder).',
    )
  })

  it('writes the calls by what is still here', () => {
    const [, line] = lessonStanding([lesson()], { stopped: 0, unspoken: 0 }, () => false)
    expect(line).toBe(lessonLine(lesson(), () => false))
    expect(line).toContain('harbour@2 is not in this folder.')
  })

  it('says nothing of a count that is nothing, and nothing at all of no lessons', () => {
    expect(lessonStanding([], { stopped: 0, unspoken: 0 })).toEqual([])
    expect(lessonStanding([], { stopped: 1, unspoken: 0 })).toEqual([
      '1 matter they spoke of again and no longer call wrong.',
    ])
  })
})
