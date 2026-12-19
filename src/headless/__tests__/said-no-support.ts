// What the tests on what a no and a yes are laid to share: a piece of two
// sections with what a report says of it, and a person who hears one version of
// it after the other, answers to a reel of each and says what they like in
// words of their own.

import { type JsonObject } from '../../core/json'
import { type Said } from '../listening/answered'
import { type ReelTruth } from '../listening/kept'
import { BLIND_QUESTION, type Claim, questionOf } from '../listening/questions'
import { choose } from '../listening/reel'
import { saidToIn } from '../listening/said-no'
import { type Moment, type Problem, type Remark, type Report, type SectionReport } from '../report'
import { type ToolHost } from '../tools/host'
import { measureAudio } from '../tools/measure-audio'
import { callTool } from '../tools/tool'
import { hostOf } from './tools-support'
import { part, PIECE, report, talk, verdictsOrNone } from './verdicts-support'

const TITLE = 'Harbour at six'
const PARTS = ['voice', 'keys', 'pad', 'bass']

/** Two sections of eight bars, each of which lasts two seconds. */
export const SECTIONS: readonly SectionReport[] = ['A', 'B'].map((name, index) => ({
  ...{ name, bar: index * 8 + 1, bars: 8, startSec: index * 16, endSec: (index + 1) * 16 },
  ...{ notesPerBar: 8, parts: PARTS, loudness: -16, levels: {} },
}))

/** A moment in a bar of it, with the section that one is in. */
export const inBar = (bar: number, more: Partial<Moment> = {}): Moment => ({
  ...{ seconds: 2 * (bar - 1), lasts: 2, section: bar > 8 ? 'B' : 'A', bar, beat: 1 },
  ...more,
})

/** A report that says no more of it than this. */
export const says = (
  its: Partial<Pick<Report, 'problems' | 'remarks' | 'close'>>,
  sections: readonly SectionReport[] = SECTIONS,
): Report =>
  report(TITLE, {
    ...{ close: [], ...its },
    piece: { ...PIECE, sections, parts: PARTS.map(part) },
  })

const claimsIn = ({ problems, remarks }: Report): readonly Claim[] => [...problems, ...remarks]

/** Each time of all that a report says, and what of it that has none. */
const timesIn = (its: Report): readonly (readonly [claim: Claim, at: Moment | undefined])[] =>
  claimsIn(its).flatMap((claim) => (claim.at ?? [undefined]).map((at) => [claim, at] as const))

/** `no@1` for a no to that in the first version, `else@1` for one to another one like it, `yes@1` for a yes that holds, and `ask` for none. */
const inShort = (said: Said | undefined): string =>
  said
    ? `${said.isYes ? 'yes' : said.isHere ? 'no' : 'else'}${said.of.replace(/^.*(?=@)/, '')}`
    : 'ask'

/** A place of a blind reel that was cut for something else than what the report says. */
export const SPOILT: Omit<ReelTruth, 'number'> = {
  ...{ what: 'spoilt', at: inBar(14), said: '"bass" is turned down 12 dB' },
  ...{ fault: 'turned_down', strength: 12, unit: 'dB' },
}

/** A person who hears one version of a piece after the other. What is told of what they say comes back line by line. */
export function listener(host: ToolHost = hostOf(), title = TITLE) {
  const { made, reel, blindReel, told } = talk(host)
  let version = 0
  const nameOf = (its = version): string => `${title.toLowerCase().replaceAll(' ', '-')}@${its}`
  /** The next version is there, made from the last one or from one before that. */
  const next = async (its: Report, from = version): Promise<string> => {
    version += 1
    return (await made(title, its, { from: from > 0 ? nameOf(from) : undefined })).name
  }
  /** They answer to a reel of the last version that asks about each time of all that is said of it. */
  const answers = async (its: Report, said: JsonObject): Promise<string[]> => {
    const places = timesIn(its).flatMap(([claim, at], index) => {
      const question = at && questionOf(claim, at, its)
      return question === undefined ? [] : [{ number: index + 1, question, at, code: claim.code }]
    })
    const { name } = await reel({ title: `Reel of ${title}`, of: nameOf(), places })
    return told({ of: name, ...said })
  }
  return {
    ...{ host, next, answers },
    /** What they say in words of the last version, or of all that there is where it is nothing. */
    tell: (words: JsonObject): Promise<string[]> => told({ of: nameOf(), ...words }),
    all: (): Promise<string[]> => told({}),
    /** They hear the next version, and answer to a reel of it. */
    hears: async (its: Report, said?: JsonObject): Promise<string[]> => {
      await next(its)
      return said ? answers(its, said) : []
    },
    /**
     * They answer to a blind reel of the last version, in which each time of all that is
     * said of it comes first, and after those a place that was spoilt.
     */
    hearsBlind: async (its: Report, ...answers: readonly JsonObject[]): Promise<string[]> => {
      const of = nameOf()
      const found = timesIn(its).flatMap(([{ code, said }, at]) =>
        at ? [{ what: 'found' as const, at, code, said }] : [],
      )
      const truth = [...found, SPOILT].map((each, index) => ({ number: index + 1, ...each }))
      const { name } = await blindReel(
        { ...{ name: '', of, blind: true, when: '2026-12-14T17:00:00.000Z' }, truth },
        {
          ...{ title: `Reel of ${title}`, of, blind: true },
          places: truth.map(({ number }) => ({ number, question: BLIND_QUESTION })),
        },
      )
      const lines: string[] = []
      for (const each of answers) lines.push(...(await told({ of: name, ...each })))
      return lines
    },
    /** What stands of all that they said for each time of what a report says of the next version. */
    left: async (its: Report, name = nameOf(version + 1)): Promise<string[]> => {
      const saidTo = saidToIn(name, its, await verdictsOrNone(host))
      return timesIn(its).map(([claim, at]) => inShort(saidTo(claim, at)))
    },
    /** The bars that a reel of the next version asks about, in the order in which it does. */
    asks: async (its: Report, seconds = 30): Promise<(number | undefined)[]> => {
      const saidTo = saidToIn(nameOf(version + 1), its, await verdictsOrNone(host))
      return choose(its, { seconds: 32 }, { seconds, saidTo }).asked.map(({ at }) => at.bar)
    },
    /** What a model is told of the last version, or of one before, line by line: what stands of it, and what its report says. */
    shown: async (of = version): Promise<string[]> => {
      const { text, failed } = await callTool(measureAudio, { of: nameOf(of) }, host)
      if (failed) throw new Error(text)
      return text.split('\n')
    },
  }
}

/** The lines in which a report says what is wrong. */
export const wrongIn = (lines: readonly string[]): string[] =>
  lines.filter((line) => /^\d+\. /.test(line))

/** What is said of a part by a code, at some times of it. */
export const wrongAt = (
  code: Problem['code'],
  at: readonly Moment[],
  more: Partial<Problem> = {},
): Problem => ({ ...{ code, said: 'as it was measured', parts: ['voice'], at }, ...more })
export const remarkAt = (
  code: Remark['code'],
  at: readonly Moment[],
  more: Partial<Remark> = {},
): Remark => ({ ...{ code, said: 'as it was measured', parts: ['voice'], at }, ...more })
