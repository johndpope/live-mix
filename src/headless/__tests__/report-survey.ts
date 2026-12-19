// How often a report stays silent. Every fault is planted in every piece with
// nothing wrong, at every strength, and what is said of the piece then is set
// beside what was said of it before. `report-survey.test.ts` keeps what comes of
// it in `report-survey.txt`, and writes what follows from that into the docs.

import { fileURLToPath } from 'node:url'

import prettier from 'prettier'

import { type JsonObject } from '../../core/json'
import { type Fault, FAULTS } from '../faults'
import { silenced, turnedDown, turnedUp } from '../faults/parts'
import { emptied } from '../faults/silences'
import { BANDS, tilt } from '../faults/whole'
import { type ProblemCode, type RemarkCode, type Report } from '../report'
import { mapIn } from '../report/heard'
import { CLEAN_PIECES } from './report-pieces'
import { problemsIn, type Reporter } from './report-support'

export const PAGE = new URL('../../../docs/report.md', import.meta.url)
export const KEPT = new URL('report-survey.txt', import.meta.url)
const [START, END] = ['<!-- survey:start -->', '<!-- survey:end -->']

type Code = ProblemCode | RemarkCode

/** What a report makes of a fault, with the sign that stands for it in the docs. */
export const SIGNS = {
  /** It says what the fault is, and did not before. */
  named: 'x',
  /** It says something else that is new. */
  else: 'o',
  /** It says nothing new, and what the fault is was said of the piece without it. */
  before: '=',
  /** It says nothing new. */
  nothing: '.',
  /** The fault fits nowhere in the piece, and was not planted. */
  nowhere: '-',
} as const
export type Answer = keyof typeof SIGNS

/** What a report says of a piece in words. */
export type Told = Pick<Report, 'problems' | 'remarks'>

/** A fault in a piece. */
export interface Tried {
  readonly piece: string
  readonly fault: Fault
  /** The part, the section or the band that it is done to. Empty where it is planted once in a piece. */
  readonly place: string
  readonly strength: number
}

/** A fault in a piece, and what the report makes of it. */
export interface Answered extends Tried {
  readonly answer: Answer
  /** Each code that is new in the report, once. */
  readonly news: readonly Code[]
}

/** The faults that are done to each place of a piece in turn, since one part is heard long before another: where these are. */
const PLACES = new Map<Fault, (document: JsonObject) => readonly string[]>([
  ...[turnedDown, turnedUp, silenced].map(
    (fault) => [fault, (document: JsonObject) => Object.keys(mapIn(document, 'parts'))] as const,
  ),
  [emptied, (document) => Object.keys(mapIn(document, 'sections'))],
  [tilt, () => BANDS.map(([name]) => name)],
])

/** Where in a piece a fault is planted, and an empty name for one that is planted once. */
export const placesOf = (fault: Fault, document: JsonObject): readonly string[] =>
  PLACES.get(fault)?.(document) ?? ['']

/**
 * Plants every fault in every piece at every strength, or those of them that
 * are wanted. The number of a piece is where in it a place is looked for by one
 * that is planted once, so that this is not the first of every piece.
 */
export async function survey(
  reporter: Reporter,
  isWanted: (each: Tried) => boolean = () => true,
): Promise<Answered[]> {
  const all: Answered[] = []
  for (const [number, [piece, document]] of Object.entries(CLEAN_PIECES).entries()) {
    const wanted = FAULTS.flatMap((fault) =>
      placesOf(fault, document).flatMap((place, at) =>
        fault.strengths
          .map((strength) => ({ piece, fault, place, strength }))
          .filter(isWanted)
          .map((each) => ({ each, pick: place === '' ? number : at })),
      ),
    )
    if (wanted.length === 0) continue
    const clean = await reporter.of(document)
    for (const { each, pick } of wanted) {
      const planted = each.fault.plant(clean, each.strength, pick)
      // One that does not fit a place goes to the next, which has a turn of its own.
      if (!planted?.said.includes(each.place)) {
        all.push({ ...each, answer: 'nowhere', news: [] })
        continue
      }
      const { report } = await reporter.changed(clean.document, planted.change)
      all.push({ ...each, ...answerTo(each.fault, clean.report, report) })
    }
  }
  return all
}

/** What a report makes of a fault: `before` was said of the piece without it, and `after` with it. */
export function answerTo(
  { raises }: Fault,
  before: Told,
  after: Told,
): Pick<Answered, 'answer' | 'news'> {
  const known = new Set(claimsOf(before).map(({ claim }) => claim))
  const news = claimsOf(after).flatMap(({ code, claim }) => (known.has(claim) ? [] : [code]))
  const isRaised = (code: Code): boolean => raises.includes(code)
  const answer = news.some(isRaised)
    ? 'named'
    : news.length > 0
      ? 'else'
      : claimsOf(after).some(({ code }) => isRaised(code))
        ? 'before'
        : 'nothing'
  return { answer, news: [...new Set(news)] }
}

/**
 * Each thing a report says, with what it is said of: the part or the section of
 * a problem, and what a remark has in quotes. That is a name, or a word that
 * stands in the remark whatever it is said of. A change that is written in it is
 * none of that: of one room it can be another each time.
 */
function claimsOf({ problems, remarks }: Told): { code: Code; claim: string }[] {
  const inProblems = problemsIn({ problems })
  return [
    ...problems.map(({ code }, at) => ({ code, claim: inProblems[at] })),
    ...remarks.flatMap(({ code, said }) => {
      const quotes = [...said.replace(/\{.*\}/, '').matchAll(/"[^"]+"/g)].map(([quote]) => quote)
      return (quotes.length > 0 ? quotes : ['']).map((of) => ({ code, claim: `${code} ${of}` }))
    }),
  ]
}

/** What has the same name by `nameOf`, in the order in which each name first comes. */
function groupsOf(
  answered: readonly Answered[],
  nameOf: (each: Answered) => string,
): [name: string, own: Answered[]][] {
  const groups = new Map<string, Answered[]>()
  for (const each of answered) groups.set(nameOf(each), [...(groups.get(nameOf(each)) ?? []), each])
  return [...groups]
}

// --- As it is kept -------------------------------------------------------------------

const NOTE = `# What a report says of each fault, from its weakest strength to its strongest.
# Written by SURVEY=write npx vitest run src/headless/__tests__/report-survey.test.ts
`

/** A survey with a line for each place: the piece, the fault, the place, and for each strength a sign with the codes that are new. */
export function keptOf(answered: readonly Answered[]): string {
  const lines = groupsOf(answered, ({ piece, fault, place }) =>
    [piece, fault.name, place].join(' | '),
  )
  const cell = ({ answer, news }: Answered): string => [SIGNS[answer], ...news].join(' ')
  return NOTE + lines.map(([name, own]) => `${[name, ...own.map(cell)].join(' | ')}\n`).join('')
}

/** The survey that was kept so. */
export function readKept(kept: string, faults = FAULTS): Answered[] {
  const answers = Object.keys(SIGNS) as Answer[]
  const lines = kept.split('\n').filter((line) => line !== '' && !line.startsWith('#'))
  return lines.flatMap((line) => {
    const [piece, name, place, ...cells] = line.split(' | ')
    const fault = faults.find((each) => each.name === name)
    if (cells.length !== fault?.strengths.length) throw new Error(`no fault: ${line}`)
    return cells.map((cell, at) => {
      const [sign, ...news] = cell.split(' ')
      const answer = answers.find((each) => SIGNS[each] === sign)
      if (!answer) throw new Error(`no sign: ${line}`)
      return {
        ...{ piece, fault, place, strength: fault.strengths[at] },
        answer,
        news: news as Code[],
      }
    })
  })
}

// --- In words ------------------------------------------------------------------------

/** What share of the places, and what a table calls that. */
const SHARES = [
  ['At half of them from', 0.5],
  ['At all of them from', 1],
] as const

const SIGNS_SAID = [
  `\`${SIGNS.named}\`: the report says what the fault is.`,
  `\`${SIGNS.else}\`: it says something else that is new.`,
  `\`${SIGNS.before}\`: it says nothing new, and said what the fault is of the piece without it.`,
  `\`${SIGNS.nothing}\`: it says nothing new.`,
  `\`${SIGNS.nowhere}\`: the fault fits nowhere.`,
].join(' ')

/** What comes of a survey as the docs have it: tables, each under a line that says what it shows. */
export function textOf(answered: readonly Answered[]): string {
  const planted = answered.filter(({ answer }) => answer !== 'nowhere')
  const missed = planted.filter(isMissed).length
  const share = Math.round((100 * missed) / planted.length)
  const inTurn = groupsOf(
    answered.filter(({ place }) => place !== ''),
    ({ fault }) => code(fault.name),
  )
  const tables: readonly (readonly [said: string, table: Table])[] = [
    [
      `Of ${planted.length} faults that were planted the report missed ${missed}, which is ${share} in 100.`,
      countsOf(planted),
    ],
    [
      `At how many of the places where it was planted the report says what the fault is, at each strength. ${inTurn.map(([name]) => name).join(', ')} are planted at each place that they fit: each part, each section or each band. The others are planted once in a piece: at its first place in the first piece, at its second in the second and so on, or at the next one that they fit. Another part, note, chord or moment of a piece may be told of from another strength on.`,
      strengthsOf(planted),
    ],
    [
      'Where each code begins to speak: the weakest strength at which it is said at any of those places, and the one from which on it is said at half of them and at all of them.',
      codesOf(planted),
    ],
    [
      `Each fault in each piece, from its weakest strength to its strongest. Where each part or each section has its turn it has four signs of its own, in the order in which the piece names them. ${SIGNS_SAID}`,
      piecesOf(answered),
    ],
    [
      'What is new where the report says something else. One fault can bring more than one of them.',
      elseOf(planted),
    ],
  ]
  return tables
    .map(([said, table]) => `${said}\n\n${table.map((row) => `| ${row.join(' | ')} |\n`).join('')}`)
    .join('\n')
}

type Table = readonly (readonly (string | number)[])[]

/** A fault of which the report says nothing new. What is said beside one that nothing looks for is not said of it. */
const isMissed = ({ fault, answer }: Answered): boolean =>
  fault.raises.length === 0 || answer === 'before' || answer === 'nothing'

function countsOf(planted: readonly Answered[]): Table {
  const looked = planted.filter(({ fault }) => fault.raises.length > 0)
  const rows: [string, readonly Answered[]][] = [
    ['What it is', looked.filter(({ answer }) => answer === 'named')],
    ['Something else that is new', looked.filter(({ answer }) => answer === 'else')],
    [
      'Nothing new, and it said the same of the piece without the fault',
      looked.filter(({ answer }) => answer === 'before'),
    ],
    ['Nothing new', looked.filter(({ answer }) => answer === 'nothing')],
    ['No code looks for it', planted.filter(({ fault }) => fault.raises.length === 0)],
    ['All', planted],
  ]
  return [
    ['What the report says of a fault', 'Faults', 'Missed'],
    ['---', '--:', '--:'],
    ...rows.map(([what, all]) => [what, all.length, all.filter(isMissed).length]),
  ]
}

const code = (name: string): string => `\`${name}\``

/** The row of a table that a fault is counted in. Every piece has the same bands, so each has a row of its own. */
const rowOf = ({ fault, place }: Answered): string =>
  fault === tilt ? `${code(fault.name)}, ${place}` : code(fault.name)

function strengthsOf(planted: readonly Answered[]): Table {
  return [
    [
      ...['Fault', 'What is done', 'Looked for by'],
      ...['Weakest', 'Second', 'Third', 'Strongest', 'Missed'],
    ],
    [...Array.from({ length: 7 }, () => '---'), '--:'],
    ...groupsOf(planted, rowOf).map(([name, own]) => {
      const [{ fault }] = own
      return [
        name,
        `${fault.said} (${fault.unit})`,
        fault.raises.map(code).join(', ') || 'nothing',
        ...fault.strengths.map((strength) => {
          const at = own.filter((each) => each.strength === strength)
          return `${strength}: ${at.filter(({ answer }) => answer === 'named').length} of ${at.length}`
        }),
        `${own.filter(isMissed).length} of ${own.length}`,
      ]
    }),
  ]
}

/**
 * The weakest strength at which a code is said at any place, and the one from
 * which on it is said at so many of them: at that and at every stronger one.
 */
function codesOf(planted: readonly Answered[]): Table {
  return [
    ['Code', 'Fault', 'Counted in', 'Speaks first at', ...SHARES.map(([name]) => name)],
    ['---', '---', '---', '--:', ...SHARES.map(() => '--:')],
    ...groupsOf(planted, rowOf).flatMap(([name, own]) => {
      const [{ fault }] = own
      return fault.raises.map((raised) => {
        const shares = fault.strengths.map((strength) => {
          const at = own.filter((each) => each.strength === strength)
          return at.filter(({ news }) => news.includes(raised)).length / at.length
        })
        const first = shares.findIndex((share) => share > 0)
        const from = SHARES.map(([, share]) =>
          shares.findIndex((_, at) => shares.slice(at).every((each) => each >= share)),
        )
        return [
          ...[code(raised), name, fault.unit],
          ...[first, ...from].map((at) => (at < 0 ? 'never' : fault.strengths[at])),
        ]
      })
    }),
  ]
}

function piecesOf(answered: readonly Answered[]): Table {
  const pieces = [...new Set(answered.map(({ piece }) => piece))]
  return [
    ['Fault', ...pieces],
    ['---', ...pieces.map(() => '---')],
    ...groupsOf(answered, rowOf).map(([name, own]) => [
      name,
      ...pieces.map((piece) =>
        groupsOf(
          own.filter((each) => each.piece === piece),
          ({ place }) => place,
        )
          .map(([, there]) => there.map(({ answer }) => SIGNS[answer]).join(''))
          .join(' '),
      ),
    ]),
  ]
}

/** What is new where the fault is not named, the most frequent first. */
function elseOf(planted: readonly Answered[]): Table {
  const times = new Map<Code, number>()
  for (const { answer, news } of planted) {
    if (answer !== 'else') continue
    for (const each of news) times.set(each, (times.get(each) ?? 0) + 1)
  }
  return [
    ['What else is new', 'Faults'],
    ['---', '--:'],
    ...[...times].sort(([, a], [, b]) => b - a).map(([each, count]) => [code(each), count]),
  ]
}

/** The page with a survey between its two marks, in the form that the check of the docs wants. */
export async function pageWith(page: string, survey: string): Promise<string> {
  const [from, to] = [page.indexOf(START), page.indexOf(END)]
  if (from < 0 || to < from) throw new Error(`no ${START} with an ${END} after it`)
  const written = `${page.slice(0, from + START.length)}\n\n${survey}\n${page.slice(to)}`
  const filepath = fileURLToPath(PAGE)
  return prettier.format(written, { ...(await prettier.resolveConfig(filepath)), filepath })
}
