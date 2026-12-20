/**
 * The tones of a piece held against each other before any of it is rendered:
 * what is written, as its instruments were heard to sound it and for as long as
 * a pedal has it ring, and what was read of its recordings. The rules are those
 * of a finished piece. What only a render can show is left to the report of it:
 * how long a tone rings once it is damped, and what a room gives back.
 */

import { type JsonObject } from '../../core/json'
import { type JobRun, type Workers } from '../jobs'
import { listed } from '../names'
import { type StruckPart, struckInDepth } from '../piece/depth'
import { type Piece } from '../piece/format'
import { HeldRenders } from '../piece/held'
import { hearing, type MakingWith } from '../piece/make'
import { prepare, type PreparedPiece } from '../piece/prepare'
import { quoted } from '../say'
import { type Sheet } from '../sheet'
import { partsKnown } from './harmony-known'
import { faultsIn } from './harmony-rules'
import { type PartHeard, Scene } from './harmony-scene'
import { instrumentsHeard } from './harmony-struck'
import { harmonyTold, type HarmonyTold } from './harmony-told'
import { type Found, withSections } from './moments'
import { isFine, type SaidBefore, saidWhen } from './score'
import { type Problem, type Remark } from './types'
import { type HeardOf, notMadeOut, unansweredOf, type Unread, unreadOf } from './unseen'
import { problemLines } from './words'

export interface HarmonyBefore extends Pick<HarmonyTold, 'told'> {
  /** What is wrong, the worst first, as the report of the finished piece would tell it. */
  readonly problems: readonly Problem[]
  /** What only sounds as if it were wrong. */
  readonly remarks: readonly Remark[]
  /** The parts whose notes are written. */
  readonly written: readonly string[]
  /** The parts whose notes were read of a recording, and how sure that is, 0 to 1. */
  readonly read: readonly { readonly part: string; readonly sure: number }[]
  /** The parts in which something recorded plays whose notes nobody could read. Absent where there is none. */
  readonly unread?: Unread
  /** The parts that make notes of their own of the keys they are given. */
  readonly free: readonly string[]
  /** Whether there are drums: what they ring on is heard in the finished piece. */
  readonly hasDrums: boolean
}

export interface BeforeOptions extends Pick<JobRun, 'signal'> {
  /** Who strikes the keys and hears them. */
  readonly workers: Workers
  /** The renders that are held of pieces like it: what was heard is held beside them. */
  readonly held?: HeldRenders
}

/** The rate of a render, by whose frames it places its notes. */
const RATE = 48_000

/** Holds the notes of a piece against each other. `document` is what it was read from: a change is one to that. */
export async function harmonyBefore(
  piece: Piece,
  document: JsonObject,
  sheet: Sheet,
  options: BeforeOptions,
): Promise<HarmonyBefore> {
  const its = await heardBefore(piece, sheet, options)
  const { heard, parts } = its
  const { timeline } = its.prepared
  const { problems, remarks, told } = toldOf(piece, document, its)
  const known = new Set(parts.filter(({ tones }) => tones.length > 0).map(({ name }) => name))
  const sounding = sheet.parts.filter(({ name }) => known.has(name))
  const unread = unreadOf(
    its.prepared.parts.map(({ played }) => played),
    known,
  )
  return {
    problems: problems.map((each) => withSections(each, timeline)),
    remarks: remarks.map((each) => withSections(each, timeline)),
    told,
    written: sounding.filter(({ reading }) => !reading).map(({ name }) => name),
    read: sounding.filter(({ reading }) => reading).map(({ name, sure }) => ({ part: name, sure })),
    ...(unread && { unread }),
    free: sheet.parts
      .filter(({ name, makesNotes }) => makesNotes === true || heard.get(name)?.isFree === true)
      .map(({ name }) => name),
    hasDrums: parts.some(({ struck }) => struck),
  }
}

/**
 * What is wrong with the notes of a piece of which not all parts sound at one time. Each of these
 * `sets` of its parts is held against itself alone, so that notes which are never heard beside each
 * other neither rub nor make a chord. What is wrong in two sets is told once, as it is worse.
 */
export async function wrongTogether(
  piece: Piece,
  document: JsonObject,
  sheet: Sheet,
  sets: readonly (readonly string[])[],
  options: BeforeOptions,
): Promise<Problem[]> {
  const { parts, ...its } = await heardBefore(piece, sheet, options)
  const all = sets
    .flatMap((names) => {
      const some = parts.filter(({ name }) => names.includes(name))
      return toldOf(piece, document, { ...its, parts: some }).problems
    })
    .sort((a, b) => b.weight - a.weight)
  return all
    .filter((each, index) => !all.slice(0, index).some((worse) => isIn(worse, each)))
    .map((each) => withSections(each, its.prepared.timeline))
}

/** Whether one says all that another does: the same of the same part, wherever that is heard. */
const isIn = (one: Found<Problem>, other: Found<Problem>): boolean =>
  one.its.code === other.its.code &&
  one.its.parts?.[0] === other.its.parts?.[0] &&
  other.where.every(({ startSec }) => one.where.some((each) => each.startSec === startSec))

/** What is known of a piece once its instruments were heard, and nothing of it was rendered. */
interface HeardBefore {
  readonly prepared: PreparedPiece
  readonly heard: Awaited<ReturnType<typeof instrumentsHeard>>
  readonly parts: readonly PartHeard[]
}

async function heardBefore(
  piece: Piece,
  sheet: Sheet,
  { workers, held = new HeldRenders(), signal }: BeforeOptions,
): Promise<HeardBefore> {
  const prepared = prepare(piece, RATE)
  const { given, answers } = await asGiven(prepared, held, { workers, run: { signal } })
  const heard = await instrumentsHeard(given, sheet, { workers, held, signal, answers })
  return { prepared, heard, parts: partsKnown(given, sheet, heard) }
}

/** What is told of the parts that are given, as if there were no others. */
function toldOf(piece: Piece, document: JsonObject, { prepared, parts }: HeardBefore): HarmonyTold {
  const scene = new Scene(parts, prepared.timeline)
  const played = prepared.parts.map((each) => each.played)
  return harmonyTold({ ...{ scene, parts, piece, played, document }, ...faultsIn(scene) })
}

/**
 * A piece as its instruments are given it. A hand that goes deep strikes a note
 * for how loud it is to be, so its instruments are heard first, as they are for
 * the render. How those answer comes with it. What is told of a note goes by how
 * hard it is meant.
 */
async function asGiven(
  prepared: PreparedPiece,
  held: HeldRenders,
  how: Omit<MakingWith, 'open'>,
): Promise<{ given: PreparedPiece; answers: ReadonlyMap<string, StruckPart['loudAt']> }> {
  const open = held.open()
  try {
    const struck = await struckInDepth(prepared, hearing({ ...how, open }))
    const parts = prepared.parts.map((each) => ({
      ...each,
      played: struck.get(each.played)?.played ?? each.played,
    }))
    const answers = [...struck.values()].map(
      ({ played, loudAt }) => [played.part.name, loudAt] as const,
    )
    return { given: { ...prepared, parts }, answers: new Map(answers) }
  } finally {
    open.close()
  }
}

/** What was found before anything is rendered, in lines, with how sure that is and with what they said of it before. */
export function beforeLines(
  { problems, written, read, unread, free, hasDrums }: HarmonyBefore,
  said: SaidBefore & Pick<HeardOf, 'saidOfNotes'> = {},
): string[] {
  const open = unansweredOf(unread?.parts ?? [], said.saidOfNotes)
  const unknown = open.length > 0 ? [notMadeOut({ ...unread, parts: open })] : []
  if (written.length + read.length === 0) return unknown
  const parts = read.map(({ part, sure }) => `${quoted(part)} (${Math.round(100 * sure)}% sure)`)
  const others = unread ? 'others' : 'all others'
  const known =
    read.length === 0
      ? unread
        ? 'those that are written'
        : 'all of them are written'
      : `those of ${listed(parts)} were read of ${read.length === 1 ? 'its recording' : 'their recordings'}${written.length > 0 ? `, and ${others} are written` : ''}`
  const makes = free.length === 1 ? 'makes of its keys' : 'make of their keys'
  const left = [
    'What still rings once they are damped',
    ...(free.length > 0 ? [`what ${listed(free.map(quoted))} ${makes}`] : []),
    ...(hasDrums ? ['what its drums ring on'] : []),
    'what a room gives back',
  ]
  const later = `${listed(left)} is only told once it is made.`
  if (problems.length === 0) {
    return [
      `Its notes go together, as far as that can be told before it is rendered: ${known}. ${later}`,
      ...unknown,
    ]
  }
  return [
    ...problemLines(problems, said),
    '',
    `That is what its notes say before it is rendered: ${known}. ${later}`,
    ...unknown,
  ]
}

/** The worst that was found and is not fine by them, in a line for whoever waits for the render and can still end it. Undefined where nothing is left. */
export function worstBefore(
  { problems }: Pick<HarmonyBefore, 'problems'>,
  before: SaidBefore = {},
): string | undefined {
  const [worst, ...others] = problems.filter((its) => !isFine(its, before))
  if (!worst) return undefined
  const more = others.length
  return [
    `Not all of its notes go together: ${worst.said}${saidWhen(worst, before)}`,
    ...(worst.how === undefined ? [] : [worst.how]),
    ...(more === 0
      ? []
      : [`${more} more ${more === 1 ? 'thing is' : 'things are'} wrong with them`]),
  ].join('. ')
}
