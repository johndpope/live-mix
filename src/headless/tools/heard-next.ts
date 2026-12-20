// What a person said before of what a piece has in it that is not made yet. It is
// told what the report on it will be told once it is made, so that a check and a
// piece do not say two things of one remark.

import { spokenOf } from '../listening/spoken-of'
import { scoreOf } from '../listening/tally'
import { verdictsRead } from '../listening/verdicts'
import { type Report } from '../report'
import { type SaidBefore } from '../report/score'
import { type HeardOf } from '../report/unseen'
import { saidOfIts, saidOfVersions, toldBefore } from './heard'
import { type ToolHost } from './host'
import { nextName } from './works'

/**
 * What they said of all that a `report` holds which can be told by then, as of the
 * next version of its title. A version that is only looked at is told of as its own
 * report is. Where nobody ever said anything nothing is looked up.
 */
export async function toldOfNext(
  report: Report,
  { works, records }: Pick<ToolHost, 'works' | 'records'>,
  looked?: string,
): Promise<SaidBefore & Pick<HeardOf, 'saidOfNotes'>> {
  const { its: all } = await verdictsRead({ records })
  if (all.length === 0) return {}
  const its = { report, variations: 1 }
  if (looked !== undefined) return toldBefore(looked, { works, records }, its)
  const name = await nextName({ kind: 'piece', title: report.title }, works)
  // Of what is not there yet nobody knows the kind, so it is told of all that has its name.
  const own = (await saidOfVersions(name, all, works)).filter(
    (each) => spokenOf(each).kind === 'piece',
  )
  return { score: scoreOf(all), ...saidOfIts(name, its, own) }
}
