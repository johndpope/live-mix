// Talks that nobody held, for what has to be so in every one of them: two pieces
// and a sound that are made again and again, each version with a report of its
// own, and what somebody says of them on one day after the other. The parts and
// the sections of a piece come and go from one version to the next. All of it is
// drawn from the number of the talk, so one that a test fails on comes back by
// that number.

import { seededUnit } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { type ReelPlace } from '../listening/kept'
import { knownIn, type Lesson, lessonsOf, lessonsOfOne } from '../listening/lessons'
import { tallyOf } from '../listening/tally'
import { type Verdict, verdictsIn } from '../listening/verdicts'
import { hereIn, whose } from '../listening/whose'
import { type Problem, type Remark, type Report } from '../report'
import { type ToolHost } from '../tools/host'
import { memoryRecords } from '../tools/records'
import { hidden, NARROW, PIECE, report, studio } from './verdicts-support'
import { soundOf } from './works-cases'

/** What is drawn for one talk: the same, one thing after the other, each time it is held. */
export function drawsOf(talk: number) {
  let turn = 0
  const unit = (): number => seededUnit(talk, 'talk', (turn += 1))
  return {
    isSo: (share: number): boolean => unit() < share,
    oneOf: <T>(all: readonly T[]): T => all[Math.floor(unit() * all.length)],
    someOf: <T>(all: readonly T[], share: number): T[] => all.filter(() => unit() < share),
  }
}

/** What is made in them. Of the sound there are three variations. */
const PIECES = ['Harbour at six', 'Slow tide']
/** Two titles that are one piece, for whoever numbers them. */
export const NUMBERED = ['Slow tide', 'Slow tide 2']
const SOUND = 'Footstep'

const FAR: Problem = {
  ...{ code: 'far_part', said: '"lead" is far away', parts: ['lead'], how: 'Turn it up' },
  ...{ at: [{ seconds: 20, section: 'bridge', bar: 9 }], measured: 6, wanted: 3 },
}
const SAYS_OF_PIECE: readonly (Problem | Remark)[] = [
  ...[hidden('bass', 12), hidden('strings', 30), FAR],
  { ...NARROW, at: [{ seconds: 3 }] },
]
const SAYS_OF_SOUND: readonly (Problem | Remark)[] = [
  { code: 'dark', said: 'little of it lies over 4 kHz', at: [{ seconds: 0.1 }] },
  { code: 'silence_before', said: 'it begins with 0.4 s of nothing', at: [{ seconds: 0 }] },
]

/** What they can say of either: codes of a report in several ways, and what nothing looks for. */
const OF_PIECE = [
  ...['hidden_part: bass', 'hidden_part: strings', 'hidden_part', "hidden_part: you can't hear it"],
  ...['far_part: lead', 'narrow', 'narrow: it all comes from one spot'],
  ...['the claps are late', 'timing: the claps are late', 'rooms: too harsh', 'too harsh'],
]
const OF_SOUND = [
  'dark',
  'silence_before',
  'the heel drags',
  'material: like cardboard',
  'too harsh',
]

/** What they say of the pieces where it is of few parts again and again, and several things of one under one code. */
export const OF_FEW = [
  ...['timing: the claps are late', 'timing: the claps rush in the bridge', 'timing: the claps'],
  ...['timing: the bridge drags', 'hidden_part: bass', 'hidden_part: bass and strings'],
  ...['hidden_part: the claps', 'narrow: the bridge', 'narrow: the verse'],
]

/** The sections that a version of a piece can have. */
const SECTIONS = [['bridge'], ['verse', 'bridge'], ['verse']]

/** Whether a report counts it among what has to be changed. */
const isProblem = (its: Problem | Remark): its is Problem => 'how' in its

const reportWith = (title: string, says: readonly (Problem | Remark)[]): Report =>
  report(title, {
    problems: says.filter(isProblem),
    remarks: says.filter((its): its is Remark => !isProblem(its)),
    ...(title === SOUND && { piece: undefined }),
  })

/** The same of a piece with no more than these parts and sections, and nothing said of whoever is not in it. */
function withThose(its: Report, parts: readonly string[], sections: readonly string[]): Report {
  const isIn = ({ parts: of = [] }: Problem): boolean => of.every((name) => parts.includes(name))
  const problems = its.problems.filter(isIn).map((problem) => ({
    ...problem,
    at: problem.at?.map((place) => ({ ...place, section: sections[0] })),
  }))
  const piece = {
    ...PIECE,
    parts: PIECE.parts.filter(({ name }) => parts.includes(name)),
    sections: sections.map((name) => ({ ...PIECE.sections[0], name, parts })),
  }
  return { ...its, problems, piece }
}

/** A talk of so many messages as it was held, and the one who goes on with it. */
export async function randomTalk(
  talk: number,
  messages = 9,
  pieces: readonly string[] = PIECES,
  ofPiece: readonly string[] = OF_PIECE,
): Promise<ReturnType<typeof studio>> {
  const its = studio()
  const titles = [...pieces, SOUND]
  const { isSo, oneOf, someOf } = drawsOf(talk)
  const made: { readonly name: string; readonly title: string; readonly says: Report }[] = []
  const make = async (title: string): Promise<void> => {
    const all = reportWith(title, someOf(title === SOUND ? SAYS_OF_SOUND : SAYS_OF_PIECE, 0.6))
    const parts = someOf(PIECE.parts, 0.85).map(({ name }) => name)
    const says = title === SOUND ? all : withThose(all, parts, oneOf(SECTIONS))
    const { name } = await its.made(title, says, {
      ...(title === SOUND && { kind: 'sound', audio: [soundOf(0), soundOf(1), soundOf(2)] }),
    })
    made.push({ name, title, says })
  }
  /** The answers to a reel of what a report says of one version. */
  const answer = async ({ name, title, says }: (typeof made)[number]): Promise<JsonObject> => {
    const places = [...says.problems, ...says.remarks].flatMap(({ code, at = [] }): ReelPlace[] =>
      at.slice(0, 1).map((its) => ({ number: 0, question: 'Is it so here?', code, at: its })),
    )
    const numbered = places.map((place, n) => ({ ...place, number: n + 1 }))
    const reel = { title: `Reel of ${title}`, of: name, places: numbered }
    const { name: of } = await its.reel(reel)
    const yes = someOf(numbered, 0.6).map(({ number }) => number)
    const no = numbered.flatMap(({ number }) => (yes.includes(number) ? [] : [number]))
    return { of, yes, no }
  }
  const say = async (): Promise<JsonObject> => {
    const heard = oneOf(made)
    const { name, title, says } = heard
    if (title !== SOUND && says.problems.length > 0 && isSo(0.3)) return answer(heard)
    const of = title === SOUND && isSo(0.5) ? `${name}-${oneOf([1, 2, 3])}` : name
    const words = title === SOUND ? OF_SOUND : ofPiece
    const list = oneOf(['wrong', 'wrong', 'wrong', 'fine', 'fine', 'liked'])
    return { of, [list]: [...new Set([oneOf(words), ...(isSo(0.3) ? [oneOf(words)] : [])])] }
  }
  for (const title of titles) await make(title)
  for (let turn = 0; turn < messages; turn += 1) {
    if (isSo(0.4)) await make(oneOf(titles))
    // What is turned down was not said.
    await its.hears(await say()).catch(() => [])
  }
  for (const title of someOf(titles, 0.7)) await make(title)
  return its
}

/** The same folder with a copy of what was said in it, so that one more word can be tried there. */
export async function asideOf(host: ToolHost): Promise<ToolHost> {
  const records = memoryRecords()
  for (const kind of ['verdicts', 'reels'] as const) {
    for (const { name, record } of (await host.records?.all(kind)) ?? []) {
      await records.keep(kind, name, record)
    }
  }
  return { ...host, records }
}

/** All that was said in a folder, each word with what it is on beside that. */
export const saidIn = async ({ records, works }: ToolHost): Promise<readonly Verdict[]> =>
  records ? whose(await verdictsIn(records), hereIn(works)) : []

/** A lesson by what tells it from every other one: with the work where it is of that one alone. */
export const lessonKey = (lesson: Lesson): string => {
  const { kind = 'piece', matter, isOfOne } = lesson
  return [kind, matter, ...(isOfOne ? knownIn(lesson) : [])].join(' ')
}

/** The lessons in the order in which {} tells them, where all that they spoke of is here. */
export async function lessonsIn(host: ToolHost): Promise<Lesson[]> {
  const said = await saidIn(host)
  return [...lessonsOf(said), ...lessonsOfOne(said)]
}

/** How often the reports were right in what they said. */
export async function rightIn(host: ToolHost): Promise<number> {
  const { codes } = tallyOf(await saidIn(host))
  return [...codes.values()].reduce((sum, { heard }) => sum + heard, 0)
}
