// What becomes of a person's words once they say something else of the same
// thing: what is taken back and what is told of that, what still stands, and
// that a word on one variation of a sound is on that one alone.

import { afterEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { type Problem, reportSound } from '../report'
import { memoryWorks } from '../tools/memory-works'
import { hiss, take } from './piece-support'
import { hostOf } from './tools-support'
import { HARBOUR, PIECE, report, talk } from './verdicts-support'

afterEach(() => {
  vi.useRealTimers()
})

const OF = 'harbour-at-six@1'

/** What {} has under what nothing looks for, without the line on how one is taken off. */
const complaintsIn = (score: readonly string[]): string[] => {
  const from = score.findIndex((line) => line.startsWith('What nothing looks for'))
  const all = from < 0 ? [] : score.slice(from + 1)
  return all.slice(
    0,
    all.findIndex((line) => !line.startsWith('- ')),
  )
}

// --- Taken back ---------------------------------------------------------------------------------------

describe('words in "fine" that take something back', () => {
  it.each<[string, string, string, string]>([
    ['a complaint, by its very words', 'late claps', 'late claps', '"late claps"'],
    ['the same written another way', 'Late claps!', 'late  claps', '"Late claps!"'],
    ['one under a code, by that', 'timing: late claps', 'timing', '"timing: late claps"'],
    ['the same by its words', 'timing: late claps', 'late claps', '"timing: late claps"'],
    [
      'one of a part in a section, by that section',
      'timing: the claps drag in the bridge',
      'timing: bridge',
      '"timing: the claps drag in the bridge"',
    ],
    ['what the report missed', 'dark', 'dark', 'dark'],
    [
      'the same of one part',
      'hidden_part: claps',
      'hidden_part: the claps',
      'hidden_part of "claps"',
    ],
  ])('say so, and it is gone: %s', async (_, wrong, fine, what) => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    const before = await told({})
    await told({ of: OF, wrong: [wrong] })
    expect(await told({})).not.toEqual(before)
    const text = await told({ of: OF, fine: [fine] })
    expect(text).toEqual([`Kept for ${OF}.`, `That takes back what they said before: ${what}.`])
    const after = (await told({})).join('\n')
    expect(after).not.toContain('What nothing looks for')
    expect(after).not.toContain('They heard what the report did not say')
  })

  it('are told once where the report said it too: that they did not hear that', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['narrow'] })
    expect(await told({ of: OF, fine: ['narrow'] })).toEqual([
      ...[`Kept for ${OF}.`, 'They did not hear narrow, which the report said.'],
    ])
  })

  it('take back all that is said under a code where they are that alone, and one where they have its words', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    const [claps, hats, more] = ['late claps', 'the hats rush', 'the claps rush at the end'].map(
      (words) => `timing: ${words}`,
    )
    await told({ of: OF, wrong: [claps, hats, more, 'rooms: too many'] })
    const back = 'That takes back what they said before'
    expect(await told({ of: OF, fine: [claps] })).toEqual([
      ...[`Kept for ${OF}.`, `${back}: "${claps}".`],
    ])
    expect(complaintsIn(await told({}))).toEqual([
      ...[`- ${OF}: "${hats}"`, `- ${OF}: "${more}"`, `- ${OF}: "rooms: too many"`],
    ])
    await told({ of: OF, wrong: [claps] })
    expect(await told({ of: OF, fine: ['timing'] })).toEqual([
      ...[`Kept for ${OF}.`, `${back}: "${hats}", "${more}" and "${claps}".`],
    ])
    expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "rooms: too many"`])
  })

  it('are told with what still stands where they take nothing back', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    // Where nothing stands there is nothing to say of it.
    const idle = 'The report did not say timing, so there is nothing to answer in that.'
    expect(await told({ of: OF, fine: ['timing'] })).toEqual([`Kept for ${OF}.`, idle])
    await told({ of: OF, wrong: ['timing: late claps', 'it drags', 'rooms: too many'] })
    const still = (all: string): string =>
      `Under what nothing looks for there is still ${all}. The very words of one in "fine" take it off.`
    // One with a code can be meant for those under that alone, and one without for any of them.
    expect(await told({ of: OF, fine: ['timing: the groove'] })).toEqual([
      ...[`Kept for ${OF}.`, idle, still('"timing: late claps"')],
    ])
    const [, first, last] = await told({ of: OF, fine: ['the groove'] })
    expect(first).toMatch(
      /^"the groove" in "fine" is no code of a report, so it answers nothing\. /,
    )
    expect(last).toBe(still('"timing: late claps", "it drags" and "rooms: too many"'))
    expect(complaintsIn(await told({}))).toHaveLength(3)
    // Beside one that takes something back it is told of by itself.
    expect(await told({ of: OF, fine: ['it drags', 'timing: the groove'] })).toEqual([
      ...[`Kept for ${OF}.`, idle, 'That takes back what they said before: "it drags".'],
      still('"timing: late claps"'),
    ])
  })

  it('take back what is given with a code and what they said before without one', async () => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: ['late claps'] })
    // That is of what had the code by then, which this gets only now.
    await told({ of: OF, fine: ['timing'] })
    const given = await told({ of: OF, wrong: ['timing: late claps'] })
    expect(given.join()).not.toContain('takes back')
    expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "timing: late claps"`])
    await told({ of: OF, fine: ['timing'] })
    expect(complaintsIn(await told({}))).toEqual([])
    // What had the code in "fine" alone was never a complaint under it.
    await told({ of: OF, fine: ['timing: the hats rush'] })
    await told({ of: OF, wrong: ['the hats rush'] })
    await told({ of: OF, fine: ['timing'] })
    expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "the hats rush"`])
  })
})

it('the line under what nothing looks for says how one is taken off, and that way does it', async () => {
  const { made, told } = talk()
  await made(HARBOUR.title, HARBOUR)
  await told({ of: OF, wrong: ['the hi-hat is awful', 'a bit boring at first'] })
  const score = await told({})
  expect(score[score.indexOf(`- ${OF}: "a bit boring at first"`) + 1]).toBe(
    'One is taken off by its very words in "fine", with the name in front of it in "of". That name in "of" and nothing else tells them whole.',
  )
  await told({ of: OF, fine: ['the hi-hat is awful'] })
  expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "a bit boring at first"`])
})

// --- Said again ------------------------------------------------------------------------------------------

it.each([
  ['under a code that nothing looks for', 'timing', 'late claps'],
  ['under one that the report has', 'dark', 'gloomy at the end'],
])(
  'what was taken back %s stands again once it is said again, with the code or without',
  async (_, code, words) => {
    const { made, told } = talk()
    await made(HARBOUR.title, HARBOUR)
    await told({ of: OF, wrong: [`${code}: ${words}`] })
    await told({ of: OF, fine: [code] })
    expect(complaintsIn(await told({}))).toEqual([])
    await told({ of: OF, wrong: [words] })
    expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "${words}"`])
  },
)

it('the word that was said last counts, also where the clock was set back before it', async () => {
  vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-14T10:00:00Z') })
  const { made, told, score } = talk()
  await made(HARBOUR.title, HARBOUR)
  await told({ of: OF, wrong: ['narrow', 'it drags'] })
  vi.setSystemTime(new Date('2026-12-14T09:00:00Z'))
  await told({ of: OF, fine: ['narrow', 'it drags'] })
  expect(await score()).toEqual({ narrow: { heard: 0, not: 1 } })
  expect(complaintsIn(await told({}))).toEqual([])
  // And the one after that is behind both of them, by whatever time it was said.
  vi.setSystemTime(new Date('2026-12-13T09:00:00Z'))
  await told({ of: OF, wrong: ['narrow'] })
  expect(await score()).toEqual({ narrow: { heard: 1, not: 0 } })
})

// --- One variation of a sound --------------------------------------------------------------------------

describe('a word on one variation of a sound', () => {
  /** Two seconds of noise that goes on to the end of it, behind some silence. */
  const noise = (silent: number): PlanarAudio => {
    const at = hiss(0.2)
    const fade = (sec: number): number => Math.min(1, (silent + 2 - sec) * 4)
    return take(silent + 2, (sec) => (sec < silent ? 0 : at() * fade(sec)))
  }
  const [EVEN, LATE] = [noise(0), noise(2)]
  /** The same with no end to it. */
  const CUT = take(2, hiss(0.2))

  /** A sound in three variations, of which the report says that the second is cut off. */
  const steps = async (
    { made }: Pick<ReturnType<typeof talk>, 'made'>,
    { said = 'in variation 2: it is cut off while it sounds', last = EVEN, loop = false } = {},
  ): Promise<void> => {
    const { report: its } = await reportSound('Steps', { audio: EVEN })
    expect([...its.problems, ...its.remarks]).toEqual([])
    const problems: Problem[] = [{ code: 'cut_ending', said }]
    const document: JsonObject = { title: 'Steps', variations: 3, loop }
    await made(
      'Steps',
      { ...its, problems },
      { kind: 'sound', document, audio: [EVEN, EVEN, last] },
    )
  }

  it('is held against what the report says of that one', async () => {
    const its = talk()
    await steps(its)
    const measured = (name: string): string =>
      `${name} was measured for that: the report of steps@1 is on the first variation.`
    const answers: [string, 'wrong' | 'fine', string][] = [
      [
        'steps@1-3',
        'fine',
        'The report did not say cut_ending, so there is nothing to answer in that.',
      ],
      [
        'steps@1-3',
        'wrong',
        'They heard cut_ending, which the report did not say: it missed that.',
      ],
      ['steps@1-2', 'wrong', 'The report was right about cut_ending.'],
      ['steps@1-2', 'fine', 'They did not hear cut_ending, which the report said.'],
      [
        'steps@1-1',
        'fine',
        'The report did not say cut_ending, so there is nothing to answer in that.',
      ],
      // By the name of all of them it is what the report says of any.
      ['steps@1', 'wrong', 'The report was right about cut_ending.'],
    ]
    for (const [of, list, what] of answers) {
      const text = await its.told({ of, [list]: ['cut_ending'] })
      expect([of, text.includes(what)]).toEqual([of, true])
      expect([of, text.includes(measured(of))]).toEqual([of, /-[23]$/.test(of)])
    }
  })

  it('is held against it too where the report has several of them in one line', async () => {
    const its = talk()
    const said = 'in variation 2: it is cut off while it sounds. The same is wrong with variation 3'
    await steps(its, { said })
    expect(await its.told({ of: 'steps@1-3', wrong: ['cut_ending'] })).toContain(
      'The report was right about cut_ending.',
    )
  })

  it('takes back what they said of that one, and one on all of them what they said of any', async () => {
    const its = talk()
    await steps(its)
    await its.told({ of: 'steps@1-2', wrong: ['cut_ending', 'it clicks'] })
    await its.told({ of: 'steps@1-3', fine: ['cut_ending', 'it clicks'] })
    expect(await its.score()).toEqual({ cut_ending: { heard: 1, not: 0 } })
    expect(complaintsIn(await its.told({}))).toEqual(['- steps@1-2: "it clicks"'])
    await its.told({ of: 'steps@1', fine: ['cut_ending', 'it clicks'] })
    expect(await its.score()).toEqual({ cut_ending: { heard: 0, not: 1 } })
    expect(complaintsIn(await its.told({}))).toEqual([])
  })

  it('stands beside the same one on another, also where that has a code in front', async () => {
    const its = talk()
    await steps(its)
    await its.told({ of: 'steps@1-2', wrong: ['it clicks'] })
    await its.told({ of: 'steps@1-3', wrong: ['material: it clicks'] })
    expect(complaintsIn(await its.told({}))).toEqual([
      ...['- steps@1-3: "material: it clicks"', '- steps@1-2: "it clicks"'],
    ])
  })

  it.each([
    [false, 'The report was right about cut_ending.'],
    [true, 'They heard cut_ending, which the report did not say: it missed that.'],
  ])('is held against it as that of a loop where it is one: %s', async (loop, what) => {
    const its = talk()
    await steps(its, { last: CUT, loop })
    expect(await its.told({ of: 'steps@1-3', wrong: ['cut_ending'] })).toContain(what)
  })

  it('has a problem once that was measured of it and is in the report of all of them', async () => {
    const its = talk()
    await steps(its, { said: 'in variation 3: it is cut off while it sounds', last: CUT })
    await its.told({ of: 'steps@1-3', wrong: ['cut_ending'] })
    expect((await its.kept())[0].report?.problems).toEqual([
      expect.objectContaining({ code: 'cut_ending' }),
    ])
  })

  it('is kept beside what was measured of that one', async () => {
    const its = talk()
    await steps(its, { last: LATE })
    expect(await its.told({ of: 'steps@1-3', wrong: ['silence_before'] })).toContain(
      'The report was right about silence_before.',
    )
    const [{ of, work, report: beside }] = await its.kept()
    expect([of, work]).toEqual(['steps@1-3', 'steps@1'])
    expect(beside?.whole.seconds).toBe(4)
    expect(beside?.problems).toEqual([])
    expect(beside?.remarks.map(({ code }) => code)).toEqual(['silence_before'])
  })

  it('counts for nothing where that one cannot be measured any more', async () => {
    const works = memoryWorks()
    const gone = { ...works, audio: () => Promise.reject(new Error('its file is not here')) }
    const its = talk(hostOf({ works: gone }))
    await steps(its, { last: LATE })
    const text = await its.told({ of: 'steps@1-3', wrong: ['silence_before', 'it clicks'] })
    expect(text).toContain(
      'Whether the report said silence_before is not known any more, so that does not count.',
    )
    expect(text.join()).not.toContain('the report did not say')
    const [verdict] = await its.kept()
    expect(verdict.report).toBeUndefined()
    // Their own words need no report to stand.
    expect(await its.told({})).not.toContain(
      'They heard what the report did not say: silence_before in 1 version.',
    )
    expect(complaintsIn(await its.told({}))).toEqual(['- steps@1-3: "it clicks"'])
    // The report is on the first, and needs no measuring.
    expect(await its.told({ of: 'steps@1-1', wrong: ['silence_before'] })).toContain(
      'They heard silence_before, which the report did not say: it missed that.',
    )
  })
})

// --- Another version ------------------------------------------------------------------------------------

it('what they said of one version is on no other', async () => {
  const { made, told, score } = talk()
  const its = report('Harbour at six', { piece: PIECE, remarks: HARBOUR.remarks })
  await made(its.title, its)
  await made(its.title, its)
  await told({ of: OF, wrong: ['narrow', 'it drags'] })
  await told({ of: 'harbour-at-six@2', fine: ['narrow', 'it drags'] })
  expect(await score()).toEqual({ narrow: { heard: 1, not: 1 } })
  expect(complaintsIn(await told({}))).toEqual([`- ${OF}: "it drags"`])
})
