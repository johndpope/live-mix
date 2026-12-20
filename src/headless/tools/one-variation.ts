// What a report comes to for one variation of a sound that was made in several.
// The one that is kept has the figures and the remarks of the first, and of the
// others only what is wrong with them. Whoever heard the third says nothing of
// the first, so that one is measured before their words are held against it.

import { asMade, type Report, reportSound } from '../report'
import { type ToolHost } from './host'
import { type ToolRun } from './tool'
import { type KeptWork } from './works'

/** How the report of several begins on a problem that the first has not: `in variation 2: it stops…`. */
const IN_ONE = /^in variation (\d+): /
/** And how it ends, where others have it too: `. The same is wrong with variations 3 and 4`. */
const IN_OTHERS = /\. The same is wrong with variations? ([\d, and]+)$/

/** Which variations a problem is of. The first where it names none. */
function variationsOf(said: string): readonly number[] {
  const [, one = '1'] = IN_ONE.exec(said) ?? []
  const [, others = ''] = IN_OTHERS.exec(said) ?? []
  return [one, ...(others.match(/\d+/g) ?? [])].map(Number)
}

/**
 * The report on one variation, or undefined where it cannot be read any more
 * and nobody knows what there is to say of it.
 */
export async function reportOnOne(
  { name, title, document, report }: KeptWork,
  variation: number,
  { works, workers }: Pick<ToolHost, 'works' | 'workers'>,
  { signal }: Pick<ToolRun, 'signal'>,
): Promise<Report | undefined> {
  const theirs = report.problems.filter(({ said }) => variationsOf(said).includes(variation))
  if (variation === 1) return { ...report, problems: theirs }
  const [audio] = await works.audio(`${name}-${variation}`).catch(() => [])
  if (!audio) return undefined
  const { report: plain } = await reportSound(
    title,
    { audio, round: document.loop === true },
    { workers, signal },
  )
  const its = asMade(plain, document)
  const known = new Set(its.problems.map(({ code }) => code))
  return { ...its, problems: [...its.problems, ...theirs.filter(({ code }) => !known.has(code))] }
}
