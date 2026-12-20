// At each place of a blind reel a person is asked whether anything sounds wrong to
// them, and what the place was is told once all of them have an answer. A no of
// somebody who heard what was spoilt in it is one to what the report says there. So
// it takes back what they had called wrong there before as a no in any other reel
// does, in all that is told of the next version, and a yes there since gives that back.

import { describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { saidToIn } from '../listening/said-no'
import { type Problem } from '../report'
import { inBar, listener, remarkAt, says, SPOILT, wrongAt, wrongIn } from './said-no-support'
import { drawsOf } from './talks-support'
import { hostOf } from './tools-support'
import { report, talk, verdictsOrNone } from './verdicts-support'
import { soundOf } from './works-cases'

// A whole talk can take a busy machine longer than the five seconds a test has by itself.
vi.setConfig({ testTimeout: 60_000 })

const REEL = 'reel-of-harbour-at-six'
const BEFORE = 'What they called wrong in this piece before:'

/** A part that is covered in these bars: it is told of the section of each. */
const covered = (part: string, ...bars: readonly number[]): Problem => {
  const at = bars.map((bar) => inBar(bar))
  const sections = at.flatMap(({ section }) => section ?? [])
  const bySection = sections.map((section) => ({ section, measured: 0.05 }))
  return wrongAt('hidden_part', at, {
    ...{ said: `"${part}" is covered in ${sections.join(' and ')}`, parts: [part, 'bass'] },
    ...{ sections, measured: 0.05, wanted: 0.07, bySection },
  })
}
const VOICE = says({ problems: [covered('voice', 2)] })

/** What stands above a report of what they called wrong in it, or in one before. */
const aboveIn = (lines: readonly string[]): string[] => {
  const from = lines.findIndex((line) => line === BEFORE)
  return from < 0
    ? []
    : lines.slice(from + 1, lines.indexOf('', from)).filter((line) => line.startsWith('- '))
}

describe('a no in a blind reel that counts', () => {
  it('takes off what they called wrong there, in all that is told of any version', async () => {
    const { next, tell, hearsBlind, shown, all } = listener()
    await next(VOICE)
    await tell({ wrong: ['hidden_part: voice'], said: 'I cannot hear the voice' })
    expect((await hearsBlind(VOICE, { no: [1], yes: [2] })).slice(-2)).toEqual([
      'Tell the person which place was spoilt on purpose.',
      'That takes back what they said before: hidden_part of "voice".',
    ])
    const own = await shown()
    expect(wrongIn(own)).toEqual([
      '1. hidden_part: "voice" is covered in A, at 0:02 (bar 2) (the person said of harbour-at-six@1 that this is fine)',
    ])
    expect(own.at(-1)).toMatch(
      /^The person heard this on [\d-]+ and said "I cannot hear the voice"\. keep_verdict /,
    )

    await next(VOICE)
    const lines = await shown()
    expect(lines.slice(0, 5)).toEqual([
      'This is harbour-at-six@2 ("Harbour at six"), a piece that was made here.',
      '',
      'Harbour at six: 1 problem. 40.0 s, 16 bars, 96 BPM, D minor',
      '1. hidden_part: "voice" is covered in A, at 0:02 (bar 2) (the person said of harbour-at-six@1 that this is fine)',
      '',
    ])
    expect(lines.at(-1)).toBe(
      'This was measured, and nobody has heard it. Ask the person to listen before you change more.',
    )
    // The no is in no count of a code: the report was right by the one thing that they said of it.
    expect(await all()).toEqual([
      'They spoke of 1 work.',
      'What the reports said was right 1 of 1 time. Each code counts once for each version:',
      '- hidden_part: heard 1 time',
      '1 matter they spoke of again and no longer call wrong: "hidden_part: voice" (harbour-at-six@1).',
      'In blind reels they said yes to what was spoilt 1 time in 1 and to what the report speaks of 0 times in 1.',
    ])
  })

  it.each<[of: string, isLater: boolean, takes: string]>([
    ['that version', false, 'That takes back what they said before: hidden_part of "voice".'],
    [
      'the one before',
      true,
      'That takes off the lesson from what they said of harbour-at-six@1: hidden_part of "voice".',
    ],
  ])('is told with what it takes off of %s, once every place has an answer', async (...row) => {
    const [, isLater, takes] = row
    const { next, tell, hearsBlind, shown } = listener()
    await next(VOICE)
    await tell({ wrong: ['hidden_part: voice'] })
    if (isLater) await next(VOICE)
    const stands = async (): Promise<boolean> => {
      const lines = await shown()
      return aboveIn(lines).length > 0 || lines.at(-1)?.includes('Wrong:') === true
    }
    const open = await hearsBlind(VOICE, { no: [1] })
    expect(open.join('\n')).not.toMatch(/hidden_part|voice|That takes/)
    expect(await stands()).toBe(true)
    const closing = await tell({ of: `${REEL}@1`, yes: [2] })
    expect(closing.filter((line) => line.includes('That takes'))).toEqual([takes])
    expect(await stands()).toBe(false)
    // It was taken off by that, and by nothing that is said after it.
    const again = await tell({ said: 'and the rest is good' })
    expect(again.join('\n')).not.toMatch(/That takes/)
  })

  it('leaves nothing for a fine that comes later, as one in another reel does', async () => {
    const [plain, blind] = [listener(), listener()]
    for (const { next, tell } of [plain, blind]) {
      await next(VOICE)
      await tell({ wrong: ['hidden_part: voice'] })
    }
    await plain.answers(VOICE, { no: [1] })
    await blind.hearsBlind(VOICE, { no: [1], yes: [2] })
    for (const { next, tell } of [plain, blind]) {
      await next(says({}))
      expect(await tell({ fine: ['hidden_part: voice'] })).toEqual([
        'Kept for harbour-at-six@2.',
        'The report did not say hidden_part of "voice", so there is nothing to answer in that.',
      ])
    }
  })

  // Of each thing: the first is the voice in A, the second the voice in B and the third the keys in A.
  it.each<[said: string, no: number[], stands: boolean]>([
    ['hidden_part: voice', [1, 2], false],
    ['hidden_part: voice', [1], true],
    ['hidden_part: voice', [3], true],
    ['hidden_part: voice in A', [1], false],
    ['hidden_part: voice in B', [1], true],
    ['hidden_part', [1, 2], true],
    ['hidden_part', [1, 2, 3], false],
  ])('goes as far as one in another reel: %s, and no at %j', async (said, no, stands) => {
    const its = says({ problems: [covered('voice', 2, 10), covered('keys', 2)] })
    const unsure = [1, 2, 3].filter((number) => !no.includes(number))
    const [plain, blind] = [listener(), listener()]
    for (const each of [plain, blind]) {
      await each.next(its)
      await each.tell({ wrong: [said] })
    }
    await plain.hears(its, { no })
    await blind.next(its)
    await blind.hearsBlind(its, { no, unsure, yes: [4] })
    for (const { next, shown } of [plain, blind]) {
      await next(its)
      expect(aboveIn(await shown())).toHaveLength(stands ? 1 : 0)
    }
  })

  it('counts for nothing where they did not hear what was spoilt, or while a place is open', async () => {
    for (const answers of [{ no: [1, 2] }, { no: [1] }]) {
      const { next, tell, hearsBlind, shown } = listener()
      await next(VOICE)
      await tell({ wrong: ['hidden_part: voice'] })
      const told = await hearsBlind(VOICE, answers)
      expect(told.join('\n')).not.toMatch(/That takes/)
      expect((await shown()).at(-1)).toMatch(/ Wrong: hidden_part of "voice"\./)
      await next(VOICE)
      const lines = await shown()
      expect(aboveIn(lines)).toHaveLength(1)
      expect(wrongIn(lines)[0]).not.toMatch(/this is fine/)
    }
  })

  it('is none to what nobody hears in a few seconds who is not told of it', async () => {
    const its = says({ remarks: [remarkAt('one_bar', [inBar(2)])] })
    const { next, tell, hearsBlind, shown } = listener()
    await next(its)
    await tell({ wrong: ['one_bar: voice'] })
    await hearsBlind(its, { no: [1], yes: [2] })
    await next(its)
    expect(aboveIn(await shown())).toHaveLength(1)
  })

  it('is one to the variation of a sound that they heard, and to no other', async () => {
    const CLIPPED = report('Footstep', {
      problems: [wrongAt('clipped', [{ seconds: 0.2 }], { said: 'it is torn', parts: undefined })],
      piece: undefined,
    })
    const host = hostOf()
    /** What {} tells of a complaint on something once they said no to it in a blind reel of the first one. */
    const left = async (of: string, its = hostOf()): Promise<string[]> => {
      const { made, blindReel, told } = talk(its)
      const audio = [soundOf(0), soundOf(1), soundOf(2)]
      await made('Footstep', CLIPPED, { kind: 'sound', audio })
      await told({ of, wrong: ['clipped'] })
      const [{ code, said, at = [] }] = CLIPPED.problems
      const found = { what: 'found' as const, code, said, at: at[0] }
      const cut = { of: 'footstep@1-1', blind: true as const }
      const { name } = await blindReel(
        {
          ...{ ...cut, name: '', when: '2026-12-14T17:00:00.000Z' },
          truth: [found, SPOILT].map((each, n) => ({ number: n + 1, ...each })),
        },
        {
          ...{ ...cut, title: 'Reel of Footstep' },
          places: [1, 2].map((number) => ({ number, question: 'Is anything wrong here?' })),
        },
      )
      await told({ of: name, no: [1], yes: [2] })
      return (await told({})).filter((line) => /lesson from|no longer call/.test(line))
    }
    expect(await left('footstep@1-1', host)).toEqual([
      '1 matter they spoke of again and no longer call wrong: "clipped" (footstep@1-1).',
    ])
    const [torn] = CLIPPED.problems
    const verdicts = await verdictsOrNone(host)
    expect(
      ['footstep@2-1', 'footstep@2-2'].map(
        (of) => saidToIn(of, CLIPPED, verdicts)(torn, torn.at?.[0])?.of,
      ),
    ).toEqual(['footstep@1-1', undefined])
    for (const of of ['footstep@1', 'footstep@1-2']) {
      expect(await left(of)).toEqual(['1 lesson from what they said and stand by:'])
    }
  })

  // What they say in words counts by the no at that place, whether or not they heard what was spoilt.
  it.each<[what: string, one: JsonObject, other: JsonObject]>([
    ['a no', { no: [1] }, { yes: [2] }],
    ['their words', { no: [1], fine: ['hidden_part: voice'] }, { no: [2] }],
  ])('is told with what %s takes off, also of two calls at one moment', async (...row) => {
    const [, one, other] = row
    const { next, tell, hearsBlind } = listener()
    await next(VOICE)
    await tell({ wrong: ['hidden_part: voice'] })
    await next(VOICE)
    await hearsBlind(VOICE)
    const of = `${REEL}@1`
    const both = await Promise.all([tell({ of, ...one }), tell({ of, ...other })])
    // The last that is kept of the two tells it.
    const told = both.find((lines) => lines[1] === 'Now it can be told what each place was:')
    expect(told?.filter((line) => line.includes('That takes'))).toEqual([
      'That takes off the lesson from what they said of harbour-at-six@1: hidden_part of "voice".',
    ])
  })
})

describe('a yes in a blind reel since', () => {
  const BOTH = says({ problems: [covered('voice', 2, 10)] })
  const COMPLAINT =
    '- "hidden_part: voice" of voice, last said of harbour-at-six@1, 2 renders since'

  it('gives back what a no in one had taken off there', async () => {
    const { next, tell, hearsBlind, shown, all } = listener()
    await next(VOICE)
    await tell({ wrong: ['hidden_part: voice'] })
    await hearsBlind(VOICE, { no: [1], yes: [2] })
    await next(VOICE)
    await hearsBlind(VOICE, { yes: [1, 2] })
    await next(VOICE)
    const lines = await shown()
    expect(aboveIn(lines)).toEqual([
      COMPLAINT,
      '- In a blind reel of harbour-at-six@2 they heard something wrong at 0:02 (A, bar 2), where the report says hidden_part, 1 render since',
    ])
    expect(wrongIn(lines)).toEqual(['1. hidden_part: "voice" is covered in A, at 0:02 (bar 2)'])
    // It is what they had said in words that stands, and the yes is no lesson beside it.
    expect(await all()).toContain(
      '"hidden_part: voice" of voice, said once of harbour-at-six@1. If they say it is fine now: keep_verdict {"of":"harbour-at-six@3","fine":["hidden_part: voice"]}.',
    )
  })

  /** Their answers to the reel of a version, the first or the second one of that. */
  type Answers = readonly [
    reel: 1 | 2 | 3,
    said: { readonly no?: number[]; readonly yes?: number[] },
  ]

  // The first two reels are of the first version, and the third is of the second one.
  it.each<[what: string, no: Answers, yes: Answers, stands: boolean]>([
    ['at that very place of the same version', [1, { no: [1, 2] }], [2, { yes: [1] }], true],
    ['in the same section of a later one', [1, { no: [1, 2] }], [3, { yes: [2] }], true],
    ['in a version that is older', [3, { no: [1, 2] }], [1, { yes: [1] }], false],
  ])('does so %s: %j, and then %j', async (_, no, yes, stands) => {
    const { next, tell, hearsBlind, shown } = listener()
    await next(BOTH)
    await tell({ wrong: ['hidden_part: voice'] })
    await hearsBlind(BOTH)
    await hearsBlind(BOTH)
    await next(BOTH)
    await hearsBlind(BOTH)
    for (const [reel, said] of [no, yes]) {
      const answered = [...(said.no ?? []), ...(said.yes ?? [])]
      const unsure = [1, 2].filter((number) => !answered.includes(number))
      await tell({ of: `${REEL}@${reel}`, ...said, unsure, yes: [...(said.yes ?? []), 3] })
    }
    await next(BOTH)
    expect(aboveIn(await shown()).includes(COMPLAINT)).toBe(stands)
  })

  it.each([
    [2, true],
    [1, false],
  ])('does so in what is made from there: from version %i, %s', async (from, stands) => {
    const { next, tell, hearsBlind, shown } = listener()
    await next(VOICE)
    await tell({ wrong: ['hidden_part: voice'] })
    await hearsBlind(VOICE, { no: [1], yes: [2] })
    await next(VOICE)
    await hearsBlind(VOICE, { yes: [1, 2] })
    await next(VOICE, from)
    expect(aboveIn(await shown()).some((line) => line.includes(' last said of '))).toBe(stands)
  })

  it('does so of whom it is and of nobody else at that place', async () => {
    const wrong = (...parts: readonly string[]) =>
      says({ remarks: [remarkAt('wrong_notes', [inBar(2)], { parts })] })
    const { next, tell, hearsBlind, shown } = listener()
    await next(wrong('voice', 'pad'))
    await tell({ wrong: ['wrong_notes: voice', 'wrong_notes: pad'] })
    await hearsBlind(wrong('voice', 'pad'), { no: [1], yes: [2] })
    await next(wrong('voice'))
    expect(aboveIn(await shown())).toEqual([])
    await hearsBlind(wrong('voice'), { yes: [1, 2] })
    await next(wrong('pad'))
    expect(aboveIn(await shown())).toEqual([
      '- "wrong_notes: voice" of voice, last said of harbour-at-six@1, 2 renders since',
      expect.stringMatching(/^- In a blind reel of harbour-at-six@2 .* says wrong_notes, /),
    ])
  })

  it('does not where it is to something else of the same part', async () => {
    const thirds = remarkAt('low_thirds', [inBar(2)])
    const its = says({ problems: [covered('voice', 2)], remarks: [thirds] })
    const { next, tell, hearsBlind, shown } = listener()
    await next(its)
    await tell({ wrong: ['hidden_part: voice'] })
    await hearsBlind(its, { no: [1], unsure: [2], yes: [3] })
    await hearsBlind(its, { unsure: [1], yes: [2, 3] })
    await next(its)
    expect(aboveIn(await shown())).toEqual([
      expect.stringMatching(/^- In a blind reel of harbour-at-six@1 .* says low_thirds, /),
    ])
  })

  it('does not at another place of one version, which is another answer', async () => {
    const its = says({ problems: [covered('voice', 2, 6)] })
    const { next, answers, hearsBlind, shown } = listener()
    await next(its)
    await answers(its, { yes: [1] })
    await hearsBlind(its, { no: [1], yes: [2, 3] })
    await next(its)
    const lines = await shown()
    expect(aboveIn(lines)).toEqual([
      expect.stringMatching(/^- In a blind reel of harbour-at-six@1 .* at 0:10 \(A, bar 6\), /),
    ])
    expect(wrongIn(lines)[0]).toMatch(/ this is fine, here at 0:02 \(bar 2\)\)$/)
  })

  it.each(['Slow tide', 'Harbour at six 2'])('does not where it is on %s', async (title) => {
    const host = hostOf()
    const [one, other] = [listener(host), listener(host, title)]
    await one.next(VOICE)
    await one.tell({ wrong: ['hidden_part: voice'] })
    await one.hearsBlind(VOICE, { no: [1], yes: [2] })
    await other.next(VOICE)
    await other.hearsBlind(VOICE, { yes: [1, 2] })
    expect(await one.all()).toContain(
      '1 matter they spoke of again and no longer call wrong: "hidden_part: voice" (harbour-at-six@1).',
    )
  })

  it('does not where that is made from an older version, of which it is no word', async () => {
    const { next, tell, hearsBlind, shown } = listener()
    await next(VOICE)
    await tell({ wrong: ['hidden_part: voice'] })
    await hearsBlind(VOICE, { no: [1], yes: [2] })
    await next(VOICE)
    await hearsBlind(VOICE, { yes: [1, 2] })
    const lines = await shown(1)
    expect(aboveIn(lines)).toEqual([
      '- In a blind reel of harbour-at-six@2, which this one is not made from, they heard something wrong at 0:02 (A, bar 2), where the report says hidden_part',
    ])
    expect(wrongIn(lines)[0]).toMatch(/\(the person said of harbour-at-six@1 that this is fine\)$/)
  })

  it.each<[said: string, isLater: boolean, stands: boolean]>([
    ['hidden_part: voice', true, false],
    ['hidden_part', true, false],
    ['hidden_part: voice in A', true, false],
    ['hidden_part: voice in B', true, true],
    ['hidden_part: keys', true, true],
    ['hidden_part: voice', false, true],
  ])('is told no more once they call it fine in words: %s, said later: %j', async (...row) => {
    const [said, isLater, stands] = row
    const its = says({ problems: [covered('voice', 2, 10), covered('keys', 2)] })
    const { next, tell, hearsBlind, shown } = listener()
    await next(its)
    if (!isLater) await tell({ fine: [said] })
    await hearsBlind(its, { yes: [1, 4], unsure: [2, 3] })
    if (isLater) await tell({ fine: [said] })
    await next(its)
    const lines = await shown()
    expect(aboveIn(lines)).toHaveLength(stands ? 1 : 0)
    // Of the voice in A the report says that it is fine where nothing stands of it above, and only there.
    const voice = wrongIn(lines).find((line) => line.includes('"voice"'))
    expect(/ this is fine(?:, here at 0:02 \(bar 2\))?\)$/.test(voice ?? '')).toBe(!stands)
  })
})

describe('whatever they say, one thing after the other', () => {
  /** The bars in which each part can be covered, in one section or in the other. A bar tells which of all this is. */
  const BARS = { voice: [2, 10], pad: [4, 12] }
  const WORDS = ['hidden_part', 'hidden_part: voice', 'hidden_part: pad', 'hidden_part: voice in A']

  interface Thing {
    readonly part: string
    readonly bar: number
  }

  /** Which things that a report said some words are on: the one in their bar, or those of whom and in the section that they name. */
  function onIn(words: string, its: readonly Thing[]): string[] {
    const [, bar] = /bar (\d+)\)/.exec(words) ?? []
    const [, section] = / in "?([AB])\b/.exec(words) ?? []
    const isOn = (each: Thing): boolean =>
      bar === undefined
        ? (words.includes(each.part) || !/voice|pad/.test(words)) &&
          [undefined, inBar(each.bar).section].includes(section)
        : each.bar === Number(bar)
    return its.filter(isOn).map((each) => `${each.part} in ${inBar(each.bar).section}`)
  }

  it('never tells of one thing both that they call it wrong and that it is fine by them', async () => {
    const seen = { wrong: 0, fine: 0 }
    for (let turn = 1; turn <= 12; turn += 1) {
      const { isSo, oneOf, someOf } = drawsOf(turn)
      const { next, tell, answers, hearsBlind, shown } = listener()
      const versions: Thing[][] = []
      const look = async (): Promise<void> => {
        const lines = await shown()
        const said =
          /Wrong: ([^.]*)\./.exec(lines.at(-1) ?? '')?.[1].split(/, | and (?=hidden)/) ?? []
        const now = versions[versions.length - 1]
        const wrong = [
          ...said.flatMap((each) => onIn(each, now)),
          ...aboveIn(lines).flatMap((line) =>
            onIn(line, versions[Number(/@(\d+)/.exec(line)?.[1]) - 1]),
          ),
        ]
        const fine = wrongIn(lines)
          .filter((line) => line.endsWith(' this is fine)'))
          .flatMap((line) => onIn(line, now))
        expect(
          { turn, both: fine.filter((each) => wrong.includes(each)) },
          lines.join('\n'),
        ).toEqual({
          ...{ turn, both: [] },
        })
        seen.wrong += wrong.length
        seen.fine += fine.length
      }
      for (let message = 0; message < 16; message += 1) {
        if (message % 4 === 0) {
          versions.push(
            Object.entries(BARS).flatMap(([part, bars]) =>
              isSo(0.75) ? [{ part, bar: oneOf(bars) }] : [],
            ),
          )
        }
        const things = versions[versions.length - 1]
        const its = says({ problems: things.map(({ part, bar }) => covered(part, bar)) })
        // Each message has words of its own, since the same ones again would be the same message.
        const said = `number ${message}`
        const numbers = things.map((_, n) => n + 1)
        const yes = someOf(numbers, 0.5)
        const no = numbers.filter((number) => !yes.includes(number))
        const spoilt = things.length + 1
        const what = oneOf(['words', 'plain', 'blind', 'blind'])
        if (message % 4 === 0) await next(its)
        else if (what === 'words')
          await tell({ [oneOf(['wrong', 'wrong', 'fine'])]: [oneOf(WORDS)], said })
        else if (what === 'plain' && things.length > 0) await answers(its, { yes, no, said })
        else if (what === 'blind') {
          const isHeard = isSo(0.8)
          const last = isHeard ? { yes: [...yes, spoilt], no } : { yes, no: [...no, spoilt] }
          // Now and then its last place stays open.
          await hearsBlind(its, isSo(0.85) ? { ...last, said } : { yes, no, said })
        }
        await look()
      }
    }
    expect(seen.wrong).toBeGreaterThan(100)
    expect(seen.fine).toBeGreaterThan(50)
  })
})
