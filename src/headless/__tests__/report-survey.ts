// How often a report stays silent. Every fault is planted in every piece with
// nothing wrong, at every strength, and what is said of the piece then is set
// beside what was said of it before. `report-survey.test.ts` writes what comes
// of it into the docs.

import { fileURLToPath } from 'node:url'

import prettier from 'prettier'

import { type Fault, FAULTS } from '../faults'
import { type ProblemCode, type RemarkCode, type Report } from '../report'
import { CLEAN_PIECES } from './report-pieces'
import { problemsIn, type Reporter } from './report-support'

export const PAGE = new URL('../../../docs/report.md', import.meta.url)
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

/** A fault in a piece, and what the report makes of it. */
export interface Answered {
  readonly piece: string
  readonly fault: Fault
  readonly strength: number
  readonly answer: Answer
  /** Each code that is new in the report, once. */
  readonly news: readonly Code[]
}

/**
 * Plants every fault in every piece at every strength, or those of them that
 * are wanted. The number of a piece is where in it the first place for a fault
 * is looked for, so that each part and each band has its turn.
 */
export async function survey(
  reporter: Reporter,
  isWanted: (piece: string, fault: Fault, strength: number) => boolean = () => true,
): Promise<Answered[]> {
  const all: Answered[] = []
  for (const [pick, [piece, document]] of Object.entries(CLEAN_PIECES).entries()) {
    const wanted = FAULTS.flatMap((fault) =>
      fault.strengths
        .filter((strength) => isWanted(piece, fault, strength))
        .map((strength) => ({ piece, fault, strength })),
    )
    if (wanted.length === 0) continue
    const clean = await reporter.of(document)
    for (const each of wanted) {
      const planted = each.fault.plant(clean, each.strength, pick)
      if (!planted) {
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
 * stands in the remark whatever it is said of.
 */
function claimsOf({ problems, remarks }: Told): { code: Code; claim: string }[] {
  const inProblems = problemsIn({ problems })
  return [
    ...problems.map(({ code }, at) => ({ code, claim: inProblems[at] })),
    ...remarks.flatMap(({ code, said }) => {
      const quotes = [...said.matchAll(/"[^"]+"/g)].map(([quote]) => quote)
      return (quotes.length > 0 ? quotes : ['']).map((of) => ({ code, claim: `${code} ${of}` }))
    }),
  ]
}

// --- In words ------------------------------------------------------------------------

/** What share of the pieces, and what a table calls that. */
const SHARES = [
  ['In half of the pieces from', 0.5],
  ['In all of them from', 1],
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
  const tables: readonly (readonly [said: string, table: Table])[] = [
    [
      `Of ${planted.length} faults that were planted the report missed ${missed}, which is ${share} in 100.`,
      countsOf(planted),
    ],
    [
      'In how many pieces the report says what the fault is, at each strength. A fault that fits nowhere in a piece was not planted in it.',
      strengthsOf(planted),
    ],
    [
      'Where each code begins to speak: the weakest strength at which it is said of any piece, and the one from which on it is said of half of them and of all of them.',
      codesOf(planted),
    ],
    [
      `Each fault in each piece, from its weakest strength to its strongest. ${SIGNS_SAID}`,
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

/** The faults of a survey, each once. */
const faultsIn = (answered: readonly Answered[]): Fault[] => [
  ...new Set(answered.map(({ fault }) => fault)),
]

const code = (name: string): string => `\`${name}\``

function strengthsOf(planted: readonly Answered[]): Table {
  return [
    [
      ...['Fault', 'What is done', 'Looked for by'],
      ...['Weakest', 'Second', 'Third', 'Strongest', 'Missed'],
    ],
    [...Array.from({ length: 7 }, () => '---'), '--:'],
    ...faultsIn(planted).map((fault) => {
      const own = planted.filter((each) => each.fault === fault)
      return [
        code(fault.name),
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
 * The weakest strength at which a code is said of any piece, and the one from
 * which on it is said of so many of them: at that and at every stronger one.
 */
function codesOf(planted: readonly Answered[]): Table {
  return [
    ['Code', 'Fault', 'Counted in', 'Speaks first at', ...SHARES.map(([name]) => name)],
    ['---', '---', '---', '--:', ...SHARES.map(() => '--:')],
    ...faultsIn(planted).flatMap((fault) =>
      fault.raises.map((raised) => {
        const shares = fault.strengths.map((strength) => {
          const at = planted.filter((each) => each.fault === fault && each.strength === strength)
          return at.filter(({ news }) => news.includes(raised)).length / at.length
        })
        const first = shares.findIndex((share) => share > 0)
        const from = SHARES.map(([, share]) =>
          shares.findIndex((_, at) => shares.slice(at).every((each) => each >= share)),
        )
        return [
          ...[code(raised), code(fault.name), fault.unit],
          ...[first, ...from].map((at) => (at < 0 ? 'never' : fault.strengths[at])),
        ]
      }),
    ),
  ]
}

function piecesOf(answered: readonly Answered[]): Table {
  const pieces = [...new Set(answered.map(({ piece }) => piece))]
  return [
    ['Fault', ...pieces],
    ['---', ...pieces.map(() => '---')],
    ...faultsIn(answered).map((fault) => [
      code(fault.name),
      ...pieces.map((piece) =>
        answered
          .filter((each) => each.fault === fault && each.piece === piece)
          .map(({ answer }) => SIGNS[answer])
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
