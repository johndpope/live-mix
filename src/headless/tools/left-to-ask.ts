// What there still is to ask a person of all that the reports said. Whoever reads
// it goes to make_reel with it, so it goes by the same as that does: by what is said
// of a version now, and by what they said of it in every other version.

import { questionOfWhole } from '../listening/questions'
import { asksOf, SHORT_SEC } from '../listening/reel'
import { answeredIn, saidToIn } from '../listening/said-no'
import { knownBy, lastOf, type MadeVersion, nameHeard, versionMade } from '../listening/spoken-of'
import { together } from '../listening/together'
import { type OpenVersion, type Verdict } from '../listening/verdicts'
import { type Report } from '../report'
import { type ToolHost } from './host'
import { asTold } from './profiles'

/** Something that the report of a version says and that is left to ask. */
interface Left {
  readonly code: string
  /** What to name to ask about it: the version, or of a sound the variation that they heard. */
  readonly of: string
  /** Whether make_reel has seconds to cut out for it. */
  readonly isInPlace: boolean
  /** What to ask about the whole of that, where it has none. */
  readonly questions?: readonly string[]
}

/** The same with what says which of several versions is the newest. */
interface LeftIn extends Left {
  readonly title: string
  readonly version: MadeVersion
  readonly turn: number
}

/** What is left to ask by one code, of the newest version that it is left in. */
export interface LeftToAsk extends Left {
  /** In how many versions it is. */
  readonly count: number
}

/** What is left of some versions here that a report said something of and nobody answered there. */
export async function leftToAsk(
  open: readonly OpenVersion[],
  verdicts: readonly Verdict[],
  host: Pick<ToolHost, 'works' | 'records'>,
): Promise<readonly LeftToAsk[]> {
  const titles = new Map(
    together(verdicts, (its) => [knownBy(its)]).map((all) => [knownBy(all[0]), all]),
  )
  const left: LeftIn[] = []
  for (const { of, codes, turns } of open) {
    const found = await host.works.open(of).catch(() => undefined)
    if (!found || !('work' in found)) continue
    const report = await asTold(found.work, host)
    const said = turns.map(({ verdict }) => verdict)
    const title = knownBy(said[0])
    const its = {
      title,
      version: versionMade(said[0]),
      turn: Math.max(...turns.map(({ turn }) => turn)),
    }
    // Of several variations it is the one they heard last.
    const names = [...new Set([...said].reverse().map(nameHeard))]
    const all = leftOf(codes, names, report, titles.get(title) ?? [])
    left.push(...all.map((each) => ({ ...each, ...its })))
  }
  return together(left, ({ code }) => [code]).map(newestOf)
}

/** What of some codes of a report is left, each by the first of these names that it is left of. */
const leftOf = (
  codes: readonly string[],
  names: readonly string[],
  report: Report,
  verdicts: readonly Verdict[],
): readonly Left[] => {
  const all = names.map((of) => ({ of, saidTo: saidToIn(of, report, verdicts) }))
  return codes.flatMap((code) => {
    const claims = [...report.problems, ...report.remarks].filter((claim) => claim.code === code)
    const left = all.flatMap(({ of, saidTo }) => {
      const open = claims.filter((claim) => answeredIn(claim, saidTo) === undefined)
      const asks = asksOf(open, report, { noTo: saidTo })
      const isInPlace = asks.length > 0 && report.whole.seconds > SHORT_SEC
      const questions = [...new Set(open.flatMap((claim) => questionOfWhole(claim, report) ?? []))]
      return open.length > 0 ? [{ code, of, isInPlace, ...(!isInPlace && { questions }) }] : []
    })
    return left.slice(0, 1)
  })
}

/** Of each title it is the version that was made last, and of several the one that they spoke of last. */
function newestOf(all: readonly LeftIn[]): LeftToAsk {
  const each = together(all, ({ title }) => [title]).flatMap((its) => lastOf(its) ?? [])
  const [{ code, of, isInPlace, questions }] = each.sort((a, b) => b.turn - a.turn)
  return { code, of, isInPlace, questions, count: all.length }
}
