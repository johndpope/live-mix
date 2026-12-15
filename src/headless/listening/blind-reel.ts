// A reel in which one place was spoilt on purpose and one is where nothing is
// said, among places that the report speaks of. Whoever hears all of it and
// answers alike has not heard what they were asked about, and whoever finds
// the one that was spoilt can be believed in the others. So nothing about a
// place gives it away: all are as long as each other, all are cut from sounds
// that were made alike, and their order is drawn.

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { type Fault, FAULTS, type FinishedPiece } from '../faults'
import { stops } from '../issues'
import {
  changePiece,
  checkPiece,
  type RenderedPiece,
  renderPiece,
  type RenderPieceOptions,
  type SoundFinder,
} from '../piece'
import { type PlayedNote } from '../piece/perform'
import { gainOf, hear, HOP_SEC } from '../piece/series'
import { mapIn, meanOf } from '../report/heard'
import { type Claims, type Stretch } from '../report/moments'
import { rowsOf } from '../report/rows'
import { type ReelTruth } from './kept'
import { excerpt, lineUp } from './line-up'
import {
  asksOf,
  beginningsIn,
  type Cut,
  cutFrom,
  downToATenth,
  isWanted,
  overlaps,
  placesFor,
  sizeFor,
  type Source,
} from './reel'

/** A finished piece that nothing was done to, with every stretch in which something is said of it. */
export interface Unspoilt extends FinishedPiece {
  readonly rendered: RenderedPiece
  readonly claims: Claims
}

export interface BlindReel {
  readonly audio: PlanarAudio
  /** What each of its places is, the first for number 1. */
  readonly truth: readonly ReelTruth[]
  /** What the report says of all of the piece, which is heard in every place. */
  readonly everywhere: readonly string[]
}

export interface BlindOptions extends Pick<
  RenderPieceOptions,
  'workers' | 'held' | 'signal' | 'sliceMs'
> {
  /** What everything is drawn from that is left to chance: the name the reel gets. */
  readonly name: string
  /** How long it is, about. */
  readonly seconds: number
  /** The codes that are asked about, beside the two places of its own. All of them unless given. */
  readonly only?: readonly string[]
  readonly finder: SoundFinder
}

/** The place that was spoilt, as it sounds. */
interface Spoilt {
  readonly cut: Cut
  readonly sound: PlanarAudio
  readonly truth: Pick<ReelTruth, 'said' | 'fault' | 'strength' | 'unit'>
}

/** The places that a report has no part in: the one that is spoilt, and the clean one. */
const OWN = 2
/** How often a fault is planted until one is heard where it may be. Each is a render of what it changes. */
const MOST_TRIES = 8
/** How often each fault is looked at for that: it is planted at another place each time. */
const ROUNDS = 4
/** More than there are places in any piece for a fault to be planted at. */
const PICKS = 1e6
/** What is spoilt is not heard any more when it is this far under all that is heard with it, in dB. */
const UNHEARD = 25
/** A place that differs this much less than the one that differs most, in dB, is not where it was planted. The limiter changes a little everywhere. */
const ELSEWHERE = 15
/** One that differs as much but for this, in dB, does as well. */
const AS_MUCH = 3
/** What was left as it was is heard with it while it is no more than this under all that is heard, in dB. */
const WITH_IT = 12
/** What comes in the last of a place, in seconds, is over before it is heard. */
const LAST_SEC = 0.5
/** So far under the whole of a piece there is next to nothing to hear, in dB. */
const FAR_UNDER = 20
/** Two times this near are one, in seconds. */
const SAME_SEC = 1e-3

/**
 * Makes one of a finished piece, or says why there can be none. The place that
 * was spoilt and the clean one lie where nothing is said. Where something is
 * said of every bar, the one that was spoilt lies anywhere, and there is no
 * clean one.
 */
export async function blindReel(
  piece: Unspoilt,
  { name, seconds, only, finder, ...making }: BlindOptions,
): Promise<BlindReel | { readonly wrong: string }> {
  const random = seededRandom(1, 'a blind reel', name)
  const { report, rendered, claims } = piece
  const { audio, prepared } = rendered
  // On a whole tenth, so that no place is longer than another for reaching the end.
  const source: Source = {
    seconds: downToATenth(audio.channels[0].length / audio.sampleRate),
    timeline: prepared.timeline,
  }
  const asks = asksOf([...report.problems, ...report.remarks].filter(isWanted(only)), report)
  const { count, length } = sizeFor(asks, source, seconds, OWN)

  const heard = hear(audio).power
  const least = meanOf(heard, 0, heard.length) * under(FAR_UNDER)
  const all = beginningsIn(source, length)
    .filter((start) => start + length <= source.seconds)
    .map((start) => cutFrom(start, length, source))
    .filter((cut) => strengthIn(heard, cut) > least)
  if (all.length === 0) return noRoom
  const said = [...claims.problems, ...claims.remarks, ...claims.close].flatMap(
    ({ where }) => where,
  )
  const free = all.filter((cut) => !said.some((stretch) => overlaps(cut, stretch)))
  // One that leaves no room for a clean one is spoilt only where there is none that does.
  const roomy = free.filter((cut) => free.some((other) => !overlaps(cut, other)))

  const spoilt = await spoil(piece, {
    ...{ all, places: [roomy, free].find((each) => each.length > 0) ?? all, heard },
    ...{ random, finder, making },
  })
  if (!spoilt) return { wrong: 'nothing that is spoilt in it would be heard' }
  const clean = drawn(
    free.filter((cut) => !overlaps(cut, spoilt.cut)),
    random,
  )
  const taken = clean ? [spoilt.cut, clean] : [spoilt.cut]
  const found = placesFor(asks, source, { count: count - taken.length, length, taken })
  const asItIs = ({ startSec, endSec }: Stretch): PlanarAudio => excerpt(audio, startSec, endSec)
  const places = shuffled(
    [
      { ...spoilt, what: 'spoilt' as const },
      ...(clean ? [{ cut: clean, sound: asItIs(clean), what: 'clean' as const, truth: {} }] : []),
      ...found.map((cut) => ({
        ...{ cut, sound: asItIs(cut), what: 'found' as const },
        truth: { said: cut.claim.said, code: cut.claim.code },
      })),
    ],
    random,
  )
  if (places.length < 2) return noRoom
  return {
    audio: lineUp(places.map(({ sound }) => sound)).audio,
    truth: places.map(({ cut, what, truth }, index) => ({
      ...{ number: index + 1, at: cut.at, what, ...truth },
    })),
    everywhere: [...claims.problems, ...claims.remarks]
      .filter(({ where }) => where.length === 0)
      .map(({ its }) => its.said),
  }
}

const noRoom = { wrong: 'there is no room in it for two places' }

/** Spoils a piece until that is heard in one of some places, and gives one in which it is heard best. */
async function spoil(
  piece: Unspoilt,
  {
    all,
    places,
    heard,
    random,
    finder,
    making,
  }: Pick<BlindOptions, 'finder'> & {
    /** Every place of the piece, and those that may be spoilt. */
    readonly all: readonly Cut[]
    readonly places: readonly Cut[]
    /** How strong the piece is in each tenth of a second. */
    readonly heard: Float32Array
    readonly random: () => number
    readonly making: RenderPieceOptions
  },
): Promise<Spoilt | undefined> {
  const faults = shuffled(
    FAULTS.filter(({ of }) => of === 'place'),
    random,
  )
  const parts = rowsOf(piece.rendered)
  const tried = new Set<string>()
  for (let n = 0; n < ROUNDS * faults.length && tried.size < MOST_TRIES; n += 1) {
    const fault = faults[n % faults.length]
    const strength = drawn(fault.strengths, random) ?? fault.strengths[0]
    const planted = fault.plant(piece, strength, Math.floor(random() * PICKS))
    if (!planted || tried.has(planted.said)) continue
    tried.add(planted.said)
    const rendered = await changed(piece, planted.change, finder, making)
    if (!rendered) continue
    const apart = apartOf(piece.rendered, rendered)
    const by = (cut: Cut): number =>
      strengthIn(apart, { ...cut, endSec: cut.endSec - LAST_SEC }) / strengthIn(heard, cut)
    const isSpoilt = partsIn(planted.change)
    const others = parts.filter(({ part: { part } }) => !isSpoilt.has(part.name))
    const isAlone = (cut: Cut): boolean =>
      parts.length > 1 &&
      isSpoilt.size > 0 &&
      others.reduce((sum, { power }) => sum + strengthIn(power, cut), 0) <
        strengthIn(heard, cut) * under(WITH_IT)
    const moved = movedIn(piece.rendered, rendered)
    // While it is held a note sounds as it did. That it came late is heard where it begins, beside one that did not.
    const isLate = (cut: Cut): boolean =>
      [moved, others.flatMap(({ part }) => part.notes)].every((notes) =>
        notes.some(({ atSec }) => atSec > cut.startSec && atSec < cut.endSec - LAST_SEC),
      )
    const there = places.filter((cut) => !isAlone(cut) && (moved.length === 0 || isLate(cut)))
    const most = Math.max(...there.map(by))
    const least = Math.max(under(UNHEARD), under(ELSEWHERE) * Math.max(...all.map(by)))
    if (most < least) continue
    const cut = drawn(
      there.filter((each) => by(each) >= most * under(AS_MUCH)),
      random,
    )
    if (!cut) continue
    return {
      cut,
      sound: excerpt(rendered.audio, cut.startSec, cut.endSec),
      truth: { said: planted.said, ...namesOf(fault), strength },
    }
  }
  return undefined
}

/** So many dB under something, as a share of its power. */
const under = (db: number): number => 10 ** (-db / 10)

/** The parts that a change is made to. None for one that is made to all of a piece at once. */
const partsIn = (change: JsonObject): ReadonlySet<string> =>
  new Set([
    ...Object.keys(mapIn(change, 'parts')),
    ...Object.values(mapIn(change, 'sections')).flatMap((section) =>
      Object.keys(mapIn(section, 'play')),
    ),
  ])

/** The notes of the parts that have as many as before, but for those that are struck when they were. */
function movedIn(was: RenderedPiece, now: RenderedPiece): PlayedNote[] {
  const before = new Map(was.parts.map(({ part, notes }) => [part.name, notes]))
  return now.parts.flatMap(({ part, notes }) => {
    const then = before.get(part.name) ?? []
    return then.length === notes.length
      ? notes.filter(({ atSec }, index) => Math.abs(atSec - then[index].atSec) > SAME_SEC)
      : []
  })
}

const namesOf = ({ name, unit }: Fault): Pick<ReelTruth, 'fault' | 'unit'> => ({
  fault: name,
  unit,
})

/** The piece of a document once this change was made to it. Undefined where none can be made of it. */
async function changed(
  { document, rendered }: Unspoilt,
  change: JsonObject,
  finder: SoundFinder,
  making: RenderPieceOptions,
): Promise<RenderedPiece | undefined> {
  const { document: spoilt, issues } = changePiece(document, change)
  if (stops(issues)) return undefined
  const { piece } = await checkPiece(spoilt, { finder })
  const { sampleRate } = rendered.audio
  return piece ? renderPiece(piece, { ...making, sampleRate }) : undefined
}

/** How strong something is in a place, by its strength in each tenth of a second. */
const strengthIn = (power: ArrayLike<number>, { startSec, endSec }: Stretch): number =>
  meanOf(power, Math.round(startSec / HOP_SEC), Math.round(endSec / HOP_SEC))

/** How strong what is left of two renders is in each tenth of a second, once one is taken from the other. */
function apartOf(was: RenderedPiece, now: RenderedPiece): Float32Array {
  const gain = levelBetween(was, now)
  const { channels, sampleRate } = was.audio
  const left = channels.map((channel, side) => {
    const other = now.audio.channels[side]
    return channel.map((x, i) => x - gain * (i < other.length ? other[i] : 0))
  })
  return hear({ channels: left, sampleRate }).power
}

/**
 * What brings one render of a piece to the level of another. Each is as loud
 * as was asked, so a part that is turned up turns all others down, and that is
 * heard everywhere. It is what most of the parts that both have say of it.
 */
function levelBetween(was: RenderedPiece, now: RenderedPiece): number {
  const levels = ({ parts, gainDb }: RenderedPiece): Map<string, number> =>
    new Map(parts.map(({ part, gain }) => [part.name, gain * gainOf(gainDb)]))
  const then = levels(now)
  const ratios = [...levels(was)]
    .flatMap(([name, level]) => (then.has(name) ? [level / (then.get(name) ?? level)] : []))
    .sort((a, b) => a - b)
  return ratios.at(Math.floor(ratios.length / 2)) ?? 1
}

/** One of some things. Undefined where there is none. */
const drawn = <T>(all: readonly T[], random: () => number): T | undefined =>
  all.at(Math.floor(random() * all.length))

/** The same things in an order that is drawn. */
const shuffled = <T>(all: readonly T[], random: () => number): T[] =>
  all
    .map((it) => ({ it, by: random() }))
    .sort((a, b) => a.by - b.by)
    .map(({ it }) => it)
