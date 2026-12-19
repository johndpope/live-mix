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
import { bandsOf } from '../piece/bands'
import { timelineOf } from '../piece/clock'
import { type SoundingPart } from '../piece/mix'
import { type PlayedNote, type PlayedPart } from '../piece/perform'
import { gainOf, hear, HOP_SEC } from '../piece/series'
import { type Timeline } from '../piece/timeline'
import { mapIn, meanOf } from '../report/heard'
import { barsOf, type Claims, type Stretch } from '../report/moments'
import { UNTIMED } from '../report/struck'
import { rowsOf } from '../report/rows'
import { type ReelTruth } from './kept'
import { excerpt, lineUp } from './line-up'
import { isHeardUntold } from './questions'
import {
  type Ask,
  asksOf,
  beginningsIn,
  cutFrom,
  downToATenth,
  heardFrom,
  isWanted,
  momentIn,
  saidToThat,
  ofAllIn,
  overlaps,
  placesFor,
  type Size,
  sizesFor,
  type Source,
  type Wanted,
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
  /** What the report says of all of the piece, or of all that a part plays, and of no place. */
  readonly everywhere: readonly string[]
  /** Why nothing was found in none of its places. Absent where there is such a place. */
  readonly noClean?: string
}

/** What it asks about is asked beside the two places of its own. */
export interface BlindOptions
  extends Wanted, Pick<RenderPieceOptions, 'workers' | 'held' | 'signal' | 'sliceMs'> {
  /** What everything is drawn from that is left to chance. By the same one it is the same again. */
  readonly draw: string
  /** What was spoilt in the one before. It is spoilt again only where nothing else can be. */
  readonly before?: ReelTruth
  readonly finder: SoundFinder
}

/** A place as it sounds, with what it is. */
interface BlindPlace {
  readonly sound: PlanarAudio
  readonly truth: Omit<ReelTruth, 'number'>
}

/** The place that was spoilt. */
interface Spoilt {
  readonly cut: Stretch
  readonly sound: PlanarAudio
  readonly truth: Pick<ReelTruth, 'said' | 'fault' | 'strength' | 'unit'>
}

/** The places of one size that a piece has. */
interface Sized {
  readonly size: Size
  /** What a plain one of that size would ask about. */
  readonly asked: readonly Stretch[]
  readonly all: readonly Stretch[]
  /** Those of which nothing is said. */
  readonly free: readonly Stretch[]
}

/** What the two places are chosen from that a report has no part in. */
interface Own {
  readonly toSpoil: readonly Stretch[]
  readonly clean: readonly Stretch[]
}
interface Room extends Own, Pick<Sized, 'size' | 'all'> {}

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
/** For so long it has to be heard before that, in seconds. */
const HEARD_SEC = 1 / 3
/** And in so much of the place, where it is done to all that a part plays. A silence at an end of it takes so much of what is heard there. */
const HEARD_THROUGH = 1 / 2
/** So many seconds after a stroke it counts as heard there: a drum that plays all through a place sounds in a third of it. */
const STROKE_SEC = 1
/** So far under the whole of a piece there is next to nothing to hear, in dB. */
const FAR_UNDER = 20
/** Two times this near are one, in seconds. */
const SAME_SEC = 1e-3
/** The same in beats. */
const SAME_BEAT = 1e-3

/**
 * Makes one of a finished piece, or says why there can be none. The place that
 * was spoilt and the clean one lie where nothing is said, and in the way of
 * nothing that is asked about. Where there is no room for both there is no
 * clean one, and where something is said of every bar, the one that was
 * spoilt lies anywhere.
 */
export async function blindReel(
  piece: Unspoilt,
  { draw, before, seconds, only, saidTo, finder, ...making }: BlindOptions,
): Promise<BlindReel | { readonly wrong: string }> {
  const random = seededRandom(1, 'a blind reel', draw)
  const { report, rendered } = piece
  const { audio, prepared } = rendered
  // On a whole tenth, so that no place is longer than another for reaching the end.
  const source: Source = {
    seconds: downToATenth(audio.channels[0].length / audio.sampleRate),
    timeline: prepared.timeline,
  }
  const said = [...report.problems, ...report.remarks].filter(isWanted(only)).filter(isHeardUntold)
  const asks = asksOf(said, report, { only, saidTo: saidToThat(report, { only, saidTo }) })
  const heard = hear(audio).power
  const sized = placesOf(piece, source, asks, sizesFor(asks, source, seconds, OWN), heard)
  const room = roomIn(sized, source, asks)
  if (!room) return { wrong: 'there is no room in it for two places' }

  const spoilt = await spoil(piece, { ...room, heard, before, random, finder, making })
  if (!spoilt) return { wrong: 'nothing that is spoilt in it would be heard' }
  const { size } = room
  const clean = drawn(
    room.clean.filter((cut) => !overlaps(cut, spoilt.cut)),
    random,
  )
  const taken = clean ? [spoilt.cut, clean] : [spoilt.cut]
  const there = codesIn(piece, spoilt.cut)
  const found = placesFor(asks, source, { ...size, count: size.count - taken.length }, taken)
  const asItIs = ({ startSec, endSec }: Stretch): PlanarAudio => excerpt(audio, startSec, endSec)
  const its: readonly BlindPlace[] = [
    {
      sound: spoilt.sound,
      truth: {
        ...{ at: momentIn(spoilt.cut, source), what: 'spoilt' as const, ...spoilt.truth },
        ...(there.length > 0 && { saidThere: there }),
      },
    },
    ...(clean ? [clean] : []).map((cut) => ({
      sound: asItIs(cut),
      truth: { at: momentIn(cut, source), what: 'clean' as const },
    })),
    ...found.map((place) => ({
      sound: asItIs(place),
      truth: {
        ...{ at: place.at, cut: heardFrom(place), what: 'found' as const },
        ...{ said: place.claim.said, code: place.claim.code },
      },
    })),
  ]
  const places = shuffled(its, random)
  return {
    audio: lineUp(places.map(({ sound }) => sound)).audio,
    truth: places.map(({ truth }, index) => ({ number: index + 1, ...truth })),
    everywhere: ofAllIn([...report.problems, ...report.remarks], report).map(({ said }) => said),
    ...(!clean && { noClean: sized.some(({ free }) => free.length > 0) ? NO_ROOM : NONE_FREE }),
  }
}

const NO_ROOM = 'There was no room for one where nothing was found.'
const NONE_FREE = 'Something is said of nearly every bar, so there is none where nothing was found.'

/** The places of each size that begin with a beat, and in which there is something to hear. */
function placesOf(
  { claims }: Unspoilt,
  source: Source,
  asks: readonly Ask[],
  sizes: readonly Size[],
  heard: Float32Array,
): Sized[] {
  const least = meanOf(heard, 0, heard.length) * under(FAR_UNDER)
  const said = [...claims.problems, ...claims.remarks, ...claims.close].flatMap(
    ({ where }) => where,
  )
  // On any beat, as those begin in which something was found: where one begins tells nothing.
  const beats = beginningsIn(source)
  return sizes.map((size) => {
    const all = beats
      .filter(({ sec }) => sec + size.length <= source.seconds)
      .map(({ sec }) => cutFrom(sec, size.length, source))
      .filter((cut) => strengthIn(heard, cut) > least)
    const free = all.filter(isBeside(said))
    return { size, asked: placesFor(asks, source, { ...size, count: size.count - OWN }), all, free }
  })
}

/** What a report says of the seconds of one place, by its codes. What is true of all of a piece is said of no place. */
const codesIn = (
  { claims: { problems, remarks } }: Unspoilt,
  cut: Stretch,
): NonNullable<ReelTruth['saidThere']> => [
  ...new Set(
    [...problems, ...remarks]
      .filter(({ where }) => where.some((stretch) => overlaps(cut, stretch)))
      .map(({ its }) => its.code),
  ),
]

/** Whether a place has nothing of any of some stretches. */
const isBeside =
  (stretches: readonly Stretch[]) =>
  (cut: Stretch): boolean =>
    !stretches.some((stretch) => overlaps(cut, stretch))

/**
 * Where its own places may be, at the best size that allows it: where nothing
 * is said and there is room for both beside all that is asked about, then for
 * the one to spoil alone beside something that is asked about, and then for
 * that one anywhere beside it. Undefined where there is no room for two places.
 */
function roomIn(sized: readonly Sized[], source: Source, asks: readonly Ask[]): Room | undefined {
  const both = (free: readonly Stretch[]): Own => ({
    toSpoil: free.filter((cut) => free.some((other) => !overlaps(cut, other))),
    clean: free,
  })
  const alone = (size: Size, cuts: readonly Stretch[]): Own => ({
    toSpoil: cuts.filter((cut) => placesFor(asks, source, { ...size, count: 1 }, [cut]).length > 0),
    clean: [],
  })
  const ways: readonly ((its: Sized) => Own)[] = [
    ({ free, asked }) => both(free.filter(isBeside(asked))),
    ({ size, free }) => alone(size, free),
    ({ size, all }) => alone(size, all),
  ]
  for (const way of ways) {
    for (const its of sized) {
      const own = way(its)
      if (own.toSpoil.length > 0) return { size: its.size, all: its.all, ...own }
    }
  }
  return undefined
}

/** Spoils a piece until that is heard in one of some places, and gives one in which it is heard best. */
async function spoil(
  piece: Unspoilt,
  {
    all,
    toSpoil,
    heard,
    before,
    random,
    finder,
    making,
  }: Pick<Room, 'all' | 'toSpoil'> &
    Pick<BlindOptions, 'before' | 'finder'> & {
      /** How strong the piece is in each tenth of a second. */
      readonly heard: Float32Array
      readonly random: () => number
      readonly making: RenderPieceOptions
    },
): Promise<Spoilt | undefined> {
  const faults = shuffled(
    FAULTS.filter(({ of }) => of !== 'whole'),
    random,
  )
  const parts = rowsOf(piece.rendered, bandsOf(piece.rendered.audio))
  const tried = new Set<string>()
  let asBefore: Spoilt | undefined
  for (let n = 0; n < ROUNDS * faults.length && tried.size < MOST_TRIES; n += 1) {
    const fault = faults[n % faults.length]
    const strength = drawn(fault.strengths, random) ?? fault.strengths[0]
    const planted = fault.plant(piece, strength, Math.floor(random() * PICKS))
    if (!planted || tried.has(planted.said)) continue
    tried.add(planted.said)
    const rendered = await changed(piece, planted.change, finder, making)
    if (!rendered) continue
    const apart = apartOf(piece.rendered, rendered)
    const by = (cut: Stretch): number => strengthIn(apart, butItsLast(cut)) / strengthIn(heard, cut)
    const least = Math.max(under(UNHEARD), under(ELSEWHERE) * Math.max(...all.map(by)))
    /** In which tenths of a second of a place it can be heard, by the same measure as in all of it. */
    const heardAt = (cut: Stretch): boolean[] => {
      const whole = strengthIn(heard, cut)
      const [from, to] = tenthsOf(butItsLast(cut))
      return Array.from(
        apart.subarray(from, to),
        (its, n) => its >= least * Math.max(heard[from + n], whole),
      )
    }
    const isSpoilt = partsIn(planted.change)
    const others = parts.filter(({ part: { part } }) => !isSpoilt.has(part.name))
    const isAlone = (place: Stretch): boolean => {
      const cut = butItsLast(place)
      const withIt = others.reduce((sum, { power }) => sum + strengthIn(power, cut), 0)
      return (
        parts.length > 1 && isSpoilt.size > 0 && withIt < strengthIn(heard, cut) * under(WITH_IT)
      )
    }
    // Where it rests, all that changes is how far the limiter turns the others down. By that nobody finds it.
    const its = [piece.rendered, rendered].flatMap((made) =>
      made.parts.filter(({ part }) => isSpoilt.has(part.name)),
    )
    /** Of each tenth of a second of a place in which the piece is heard, whether next to nothing is left of that. */
    const goneIn = (cut: Stretch): boolean[] => {
      const [from, to] = tenthsOf(butItsLast(cut))
      const audible = strengthIn(heard, cut) * under(UNHEARD)
      return Array.from(heard.subarray(from, to), (was, n) => ({ was, its: apart[from + n] }))
        .filter(({ was }) => was >= audible)
        .map(({ was, its }) => its > was / 2)
    }
    const moved = movedIn(piece.rendered, rendered)
    // While it is held a note sounds as it did. That it came late is heard where it begins, beside one that did not.
    const isLate = (cut: Stretch): boolean =>
      [moved, others.map(({ part }) => part)].map(timedIn).every(beginIn(cut))
    // After another note one voice goes on in another phase. That differs as much, and nobody hears it.
    const rewritten = inOneOnly(piece.rendered, rendered)
    const there = toSpoil.filter(
      (cut) =>
        !isAlone(cut) &&
        (isSpoilt.size === 0 || its.some(playsIn(cut))) &&
        (moved.length === 0 || isLate(cut)) &&
        (rewritten.length === 0 || beginIn(cut)(rewritten)) &&
        isHeardFor(heardAt(cut), fault) &&
        (fault.name !== 'rest' || isToldApart(goneIn(cut))),
    )
    const most = Math.max(...there.map(by))
    if (most < least) continue
    const heardBest = there.filter((each) => by(each) >= most * under(AS_MUCH))
    const isNew = heardBest.filter((cut) => !isAsBefore(planted.said, cut, before))
    const cut = drawn(isNew.length > 0 ? isNew : heardBest, random)
    if (!cut) continue
    const spoilt: Spoilt = {
      cut,
      sound: excerpt(rendered.audio, cut.startSec, cut.endSec),
      truth: { said: planted.said, ...faultOf(fault), strength },
    }
    if (isNew.length > 0) return spoilt
    asBefore ??= spoilt
  }
  return asBefore
}

/** Whether the same is done in the same place as in the one before. */
const isAsBefore = (said: string, cut: Stretch, before: ReelTruth | undefined): boolean =>
  before?.said === said &&
  overlaps(cut, {
    startSec: before.at.seconds,
    endSec: before.at.seconds + (before.at.lasts ?? 0),
  })

/** A place without its last half second, in which nothing is heard that comes no sooner. */
const butItsLast = (cut: Stretch): Stretch => ({ ...cut, endSec: cut.endSec - LAST_SEC })

/**
 * Whether a fault is heard in a place for long enough, by the tenths of a second
 * in which it is. A wrong note is soon over. Of a part that is turned down
 * somebody is told that it was so all through the place, so it has to play
 * through half of that, and each stroke counts for a second after it.
 */
function isHeardFor(tenths: readonly boolean[], { of }: Fault): boolean {
  const lasts = tenths.filter(Boolean).length * HOP_SEC
  const goesOn = tenths.filter((_, n) =>
    tenths.slice(Math.max(0, n - STROKE_SEC / HOP_SEC), n + 1).includes(true),
  )
  return lasts >= HEARD_SEC && (of !== 'part' || goesOn.length >= tenths.length * HEARD_THROUGH)
}

/**
 * Whether it is told from the silence around a place that all of it is gone for a
 * while. At an end of the place that would pass for one that begins late or is
 * over early, so something is heard before it and after it, or half of what is
 * heard there is gone. Where the piece pauses by itself nothing is heard.
 */
function isToldApart(gone: readonly boolean[]): boolean {
  const before = gone.indexOf(true)
  const after = gone.length - 1 - gone.lastIndexOf(true)
  return (
    Math.min(before, after) * HOP_SEC >= HEARD_SEC ||
    gone.filter(Boolean).length >= gone.length * HEARD_THROUGH
  )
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

/** Some of what a part plays. */
type Notes = Pick<PlayedPart, 'part' | 'notes'>

/** The parts that have as many notes as before, each with those that are not struck when they were, where there are any. */
function movedIn(was: RenderedPiece, now: RenderedPiece): Notes[] {
  const before = new Map(was.parts.map(({ part, notes }) => [part.name, notes]))
  return now.parts.flatMap(({ part, notes }) => {
    const then = before.get(part.name)
    if (then?.length !== notes.length) return []
    const moved = notes.filter(({ atSec }, n) => Math.abs(atSec - then[n].atSec) > SAME_SEC)
    return moved.length > 0 ? [{ part, notes: moved }] : []
  })
}

/** Whether a part is heard to play in a place, for a tenth of a second at the least, before the last half second of that. */
const playsIn =
  (cut: Stretch) =>
  ({ notes, held }: SoundingPart): boolean => {
    const isIn = (atSec: number, lasts: number): boolean =>
      atSec < butItsLast(cut).endSec && atSec + lasts > cut.startSec + HOP_SEC
    return (
      notes.some(({ atSec, durSec, ringsSec = durSec }) => isIn(atSec, ringsSec)) ||
      held.some(({ atSec, durSec }) => isIn(atSec, durSec))
    )
  }

/** The notes of the parts that are played in time. Where a pad or a texture begins nobody hears to a few hundredths of a second. */
const timedIn = (parts: readonly Notes[]): PlayedNote[] =>
  parts.flatMap(({ part, notes }) => (UNTIMED.includes(part.role) ? [] : notes))

/** Whether one of some notes begins in a place, before the last half second of that. */
const beginIn =
  (cut: Stretch) =>
  (notes: readonly PlayedNote[]): boolean =>
    notes.some(({ atSec }) => atSec >= cut.startSec && atSec < butItsLast(cut).endSec)

/**
 * The notes that a part has in one of two renders where it has none as high in
 * the other. One that is only struck again there, while it sounded on, is none.
 */
function inOneOnly(was: RenderedPiece, now: RenderedPiece): PlayedNote[] {
  const before = new Map(was.parts.map(({ part, notes }) => [part.name, notes]))
  const besides = (these: readonly PlayedNote[], those: readonly PlayedNote[]): PlayedNote[] =>
    these.filter(
      ({ note, beat, atSec }) =>
        !those.some(
          (other) =>
            other.note === note &&
            (Math.abs(other.beat - beat) < SAME_BEAT ||
              (other.beat < beat && other.atSec + other.durSec > atSec + SAME_SEC)),
        ),
    )
  return now.parts.flatMap(({ part, notes }) => {
    const then = before.get(part.name)
    return then ? [...besides(then, notes), ...besides(notes, then)] : []
  })
}

const faultOf = ({ name, unit }: Fault): Pick<ReelTruth, 'fault' | 'unit'> => ({
  fault: name,
  unit,
})

/** The piece of a document once this change was made to it. Undefined where none can be made of it, or none that keeps its time. */
async function changed(
  { document, rendered }: Unspoilt,
  change: JsonObject,
  finder: SoundFinder,
  making: RenderPieceOptions,
): Promise<RenderedPiece | undefined> {
  const { document: spoilt, issues } = changePiece(document, change)
  if (stops(issues)) return undefined
  const { piece } = await checkPiece(spoilt, { finder })
  if (!piece || !isInTime(timelineOf(piece), rendered.prepared.timeline)) return undefined
  return renderPiece(piece, { ...making, sampleRate: rendered.audio.sampleRate })
}

/**
 * Whether every bar of a piece begins when it did. A hand gives and takes by
 * what it plays, so with another note all of a piece can come at other times.
 * Then the two are apart everywhere, and that note is heard no better for it.
 */
function isInTime(now: Timeline, was: Timeline): boolean {
  const before = barsOf(was)
  return barsOf(now).every(
    ({ startSec }, index) => Math.abs(startSec - before[index].startSec) < SAME_SEC,
  )
}

/** The tenth of a second at which a place begins, and the one after its last. */
const tenthsOf = ({ startSec, endSec }: Stretch): [from: number, to: number] => [
  Math.round(startSec / HOP_SEC),
  Math.round(endSec / HOP_SEC),
]

/** How strong something is in a place, by its strength in each tenth of a second. */
const strengthIn = (power: ArrayLike<number>, cut: Stretch): number =>
  meanOf(power, ...tenthsOf(cut))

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
