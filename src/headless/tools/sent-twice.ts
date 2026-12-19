// A program sends a call again where its answer was lost, and a model repeats
// itself. What a person said once is then kept once, and both calls have the
// answer of the first, also where neither waited for the other.

import { type JsonObject, sameJson } from '../../core/json'
import { isElsewhere, knownBy } from '../listening/spoken-of'
import { AT_ONCE_MS } from '../listening/tellings'
import { type Verdict, verdictsIn, writeVerdict } from '../listening/verdicts'
import { type Here, whose } from '../listening/whose'
import { inTurn, type Records, type Unread } from './records'
import { type Around, type Heard, type Said, type Taken, takenOf } from './take-verdict'

/** All that was said before a call. */
export interface SaidBefore extends Pick<Around, 'before'> {
  /** The same as it was kept. */
  readonly kept: readonly Verdict[]
  /** What of it cannot be read. */
  readonly missed: readonly Unread[]
  /** What tells it from all that was said by another time. */
  readonly mark: string
}

/** The mark of all that was said by now. No verdict is ever changed, so it goes by which ones there are. */
const markNow = async (records: Records): Promise<string> =>
  JSON.stringify(
    (await records.list?.('verdicts')) ?? (await records.all('verdicts')).map(({ name }) => name),
  )

/** Reads all that was said by now, each with what it is on beside a folder. */
export async function saidBefore(records: Records, here: Here): Promise<SaidBefore> {
  // What is kept while this is read is new to whoever looks again.
  const mark = await markNow(records)
  const missed: Unread[] = []
  const kept = await verdictsIn(records, (its) => missed.push(its))
  return { kept, missed, mark, before: await whose(kept, here) }
}

/** What there is to be kept of a call, and what it comes to. */
export interface Sent {
  readonly verdict: Omit<Verdict, 'form'>
  readonly taken: Taken
  /** Whether it is the call before it once more, of which that is kept already. */
  readonly isAgain: boolean
}

/** What they said, and of which thing. Left out is when that was, and what was known of the thing itself. */
const saidIn = ({
  form: _form,
  when: _when,
  turn: _turn,
  on: _on,
  report: _report,
  ...said
}: Partial<Verdict>): JsonObject =>
  // As a record has it, in which nothing is undefined.
  JSON.parse(JSON.stringify(said)) as JsonObject

/**
 * The newest word on something in one folder by the name that a call has for it,
 * where the call comes so soon after it that it can be the same one. There is
 * none where more was said since then of any version of that: what they say again
 * after something else counts again.
 */
function lastOn(
  { of, folder }: Pick<Verdict, 'of' | 'folder'>,
  before: readonly Verdict[],
  when: string,
): Verdict | undefined {
  const last = before.filter((its) => its.of === of && its.folder === folder).at(-1)
  if (!last || before.filter((its) => knownBy(its) === knownBy(last)).at(-1) !== last) {
    return undefined
  }
  return Math.abs(Date.parse(when) - Date.parse(last.when)) < AT_ONCE_MS ? last : undefined
}

/** The other marks that the folder of a verdict is known to have had, by what they said in it of that very title. */
const marksBefore = (its: Verdict, before: readonly Verdict[]): string[] => [
  ...new Set(
    before.flatMap(({ folder, ...each }) =>
      folder !== undefined &&
      folder !== its.folder &&
      !isElsewhere(each) &&
      knownBy(each) === knownBy(its)
        ? [folder]
        : [],
    ),
  ),
]

/** What there is to keep of a call. */
export async function sentOnce(
  heard: Heard,
  asked: Said,
  { missed, ...around }: Around & Pick<SaidBefore, 'missed'>,
): Promise<Sent> {
  const { before, when, here } = around
  const { name: of, work } = heard
  const { said } = asked
  const folder = await here.mark()
  const sentAfter = async (all: readonly Verdict[]): Promise<Omit<Sent, 'isAgain'>> => {
    const taken = await takenOf(heard, asked, { ...around, before: all })
    // What cannot be read has a number too, and can be read again one day: this comes after all of it.
    const turn = all.reduce((most, each) => Math.max(most, each.turn), 0) + missed.length + 1
    const verdict = {
      ...{ of, kind: work.kind, title: work.title, ...taken.its, when, turn },
      ...(folder !== undefined && { folder }),
      ...(said !== undefined && { said }),
    }
    const was = marksBefore({ form: 1, ...verdict }, all)
    return { verdict: { ...verdict, ...(was.length > 0 && { was }) }, taken }
  }
  const last = lastOn({ of, folder }, before, when)
  if (last) {
    // What it comes to depends on what was said before, and that was not said yet.
    const again = await sentAfter(before.filter((its) => its !== last))
    if (sameJson(saidIn(again.verdict), saidIn(last))) return { ...again, isAgain: true }
  }
  return { ...(await sentAfter(before)), isAgain: false }
}

/**
 * Keeps what a call says, once all is kept that comes before it. Where that is
 * more than what the call was read beside, it is worked out anew what it comes to:
 * of two that were sent in one moment neither had read the other one. It is not
 * turned down for that any more, since what it rejects is kept by now.
 */
export const keepOnce = (
  heard: Heard,
  asked: Said,
  sent: Sent,
  around: Around & SaidBefore,
): Promise<Sent> =>
  inTurn(around.records, async () => {
    const { records, here, mark, signal } = around
    // Whoever gave it up while it waited can have sent it again by now.
    signal?.throwIfAborted()
    const its =
      (await markNow(records)) === mark
        ? sent
        : await sentOnce(heard, asked, { ...around, ...(await saidBefore(records, here)) })
    if (!its.isAgain) await writeVerdict(records, heard.work, its.verdict)
    return its
  })
