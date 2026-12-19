// What a person said before of what a piece has in it that is not made yet. It is
// told what the report on it will be told once it is made, so that a check and a
// piece do not say two things of one remark.

import { spokenOf } from '../listening/spoken-of'
import { scoreOf, verdictsRead } from '../listening/verdicts'
import { type Report } from '../report'
import { type SaidBefore } from '../report/score'
import { saidOfIts, saidOfVersions } from './heard'
import { type ToolHost } from './host'
import { nameOfTitle, readWorkName, versionName, type Works } from './works'

/**
 * What they said of all that a `report` holds which can be told by then, as of the
 * next version of its title. A version that is only looked at is that one, by its
 * name. Where nobody ever said anything nothing is looked up.
 */
export async function toldOfNext(
  report: Report,
  { works, records }: Pick<ToolHost, 'works' | 'records'>,
  looked?: string,
): Promise<SaidBefore> {
  const { its: all } = await verdictsRead({ records })
  if (all.length === 0) return {}
  const name = looked ?? (await nextOf(report.title, works))
  // Of what is not there yet nobody knows the kind, so it is told of all that has its name.
  const own = (await saidOfVersions(name, all, works)).filter(
    (its) => spokenOf(its).kind === 'piece',
  )
  return { score: scoreOf(all), ...saidOfIts(name, { report, variations: 1 }, own) }
}

/** The name that the next piece of a title gets. */
async function nextOf(title: string, works: Pick<Works, 'newest'>): Promise<string> {
  const last = await works.newest({ kind: 'piece', title })
  const { name, version } = readWorkName(last?.name ?? nameOfTitle(title, 'piece'))
  return versionName(name, typeof version === 'number' ? version + 1 : 1)
}
