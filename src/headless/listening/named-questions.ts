// What to ask a person about all of a sound, each question with the name that an
// answer to it goes by. A report can say the same of two parts. So a name leads to
// what is asked about and to nothing else that the report says, also where that has
// an answer: the new one would take the place of it.

import { listed } from '../names'
import { type Report } from '../report'
import { labelsOf, subjectOf, type Words } from './labels'
import { type Claim, eitherOf, questionOfWhole } from './questions'
import { claimsIn, meantBy } from './reel'
import { answeredIn, saidAt, type SaidTo, saidToIn } from './said-no'
import { together } from './together'
import { reportSaid } from './verdicts'

/** A question about all of a sound, and what an answer to it goes by in "wrong" or in "fine". */
export interface NamedQuestion {
  readonly name: string
  readonly question: string
}

/**
 * What to ask about some of what a report says. What has the same question is asked
 * about once, and so is what no name tells apart.
 */
export function questionsOfWhole(open: readonly Claim[], report: Report): NamedQuestion[] {
  const asks = (claim: Claim): string | undefined => questionOfWhole(claim, report)
  const asked = open.filter((claim) => asks(claim) !== undefined)
  const same = together(asked, (claim) => [`${claim.code}: ${asks(claim)}`])
  return apartFrom(same, report).map(({ name, to }) => ({
    ...{ name, question: eitherOf(to.flatMap((claim) => asks(claim) ?? [])) },
  }))
}

/** A name, and all that a word by it is on. */
interface Leading {
  readonly name: string
  readonly to: readonly Claim[]
}

/** Some things in groups, each with a name that leads to nothing in another. Those that have none are in one. */
function apartFrom(groups: readonly (readonly Claim[])[], report: Report): readonly Leading[] {
  const all = claimsIn(report)
  const leading = groups.map((those) => shortestFor(those, all, report))
  const apart = together(leading, ({ to }) => to.map((claim) => String(all.indexOf(claim))))
  return apart.length === leading.length
    ? leading
    : apartFrom(
        apart.map((its) => [...new Set(its.flatMap(({ to }) => to))]),
        report,
      )
}

/** The shortest name by which some things are answered, of those that lead to the least beside them. */
function shortestFor(those: readonly Claim[], all: readonly Claim[], report: Report): Leading {
  const [{ code }] = those
  const its = all.filter((claim) => claim.code === code)
  const [least] = [code, ...namesFor(those)]
    .flatMap((name) => leadingTo(name, those, its, report) ?? [])
    // The code alone is no name for some of what has it, also where it would be read as one.
    .filter(({ name, to }) => name !== code || to.length === its.length)
    .sort((a, b) => a.to.length - b.to.length)
  return least ?? { name: code, to: its }
}

/** What some things of one code can go by beside that, as `keep_verdict` reads it, the shortest first. */
function namesFor(those: readonly Claim[]): string[] {
  const [{ code }] = those
  const meant = those.map(meantBy)
  const [parts, sections] = [
    meant.flatMap((its) => its.parts),
    meant.flatMap((its) => its.sections),
  ].map((names) => [...new Set(names)])
  const whom = parts.length > 1 ? [...parts, listed(parts)] : parts
  const where = sections.length > 0 ? [listed(sections)] : []
  const both = whom.flatMap((who) => where.map((there) => `${who} in ${there}`))
  // A section alone is of every part that has it there, of which nobody was asked.
  return (whom.length > 0 ? [...whom, ...both] : where).map((name) => `${code}: ${name}`)
}

/** All that a word by a name is on, once it is read and counted. Undefined where a yes or a no by it leaves something of those to ask. */
function leadingTo(
  name: string,
  those: readonly Claim[],
  all: readonly Claim[],
  report: Report,
): Leading | undefined {
  const said = [
    { wrong: [name], fine: [] },
    { wrong: [], fine: [name] },
  ].map((words) => asCounted(words, report))
  return said.every((to) => those.every((claim) => answeredIn(claim, to) !== undefined))
    ? { name, to: all.filter((claim) => said.some((to) => saidAt(claim, to).length > 0)) }
    : undefined
}

/** What stands of a report once somebody said nothing but these words of it. */
function asCounted(words: Words, report: Report): SaidTo {
  const of = 'it@1'
  const { labels } = labelsOf(words, subjectOf(report))
  const its = { form: 1, of, kind: 'piece', title: of, work: of, when: '', turn: 0 } as const
  return saidToIn(of, report, [{ ...its, labels, report: reportSaid(report, undefined) }])
}
