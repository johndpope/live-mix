// Two parts that run against each other. Each of them can be in time by
// itself, or as late each time as somebody plays, and it is only wrong beside
// another that strikes the same beat: a loop in triplets over a row of
// sixteenths, or a tambourine that comes just behind each clap. One of the two
// is a recording, since what is written is as it was meant. Where no drum keeps
// the beat, a take is held against the part that strikes most often.

import { offBeats } from '../music/off-beats'
import { keepsBeat } from '../piece/tight'
import { type Timeline } from '../piece/timeline'
import { counted, quoted } from '../say'
import { type HeardPiece } from './heard'
import { laidSaid, wholeSaid } from './mends'
import { barsOf, type Found, tenthFrom } from './moments'
import { type PartRows } from './rows'
import { listedShort, rounded } from './say'
import { behindSaid, type OnBeat, strayingOf } from './straying'
import { isDrum, isInTime, isTake, type Struck, strokesIn, strokesOf } from './struck'
import { type Remark } from './types'

/** A part and where it strikes. */
interface Voice {
  readonly rows: PartRows
  readonly name: string
  readonly strokes: readonly (Struck & OnBeat)[]
  /** Whether it plays a recording that holds a row of strokes, which nobody wrote. */
  readonly isPlayed: boolean
}

/** A part goes in triplets or in sixteenths with so many strokes off the beat. */
const OFTEN = 8
/** In a bar with so many of them from each of two parts, those run against each other, and one such bar alone is a turn. */
const IN_A_BAR = 2
const BARS = 2

/** Two strokes that are no further apart than this are meant for one beat, in seconds. */
const ONE_BEAT_SEC = 0.08
/** They are told of from the first of these on, in ms: nearer is as near as hands come. From the second on they are two strokes. */
const APART = 20
const TWO = 45
/** They are as far apart each time where most of them are so near to the middle one, in ms, and so often in all, on places with so many each. */
const ALIKE = 6
const MOSTLY = 0.7
const TIMES = 6
const ON_A_PLACE = 3
/** A loop that is off on some of its places and in time on others is not to be moved as a whole: it is in time on more than this share. */
const IN_PART = 0.2
/** A recording with no beat is a row of strokes from so many on. With fewer it was struck once, and the others are what that shook. */
const A_ROW = 4

/** A take beside no drum is off by more than this on the whole, in ms, with so many strokes that both have. */
const BEHIND = 22
const MEETINGS = 8
/** The strings of a chord are one stroke, in seconds. */
const CHORD_SEC = 0.045
/** How far a `late` can move a part, in ms. */
const LATEST = 60

type Ways = (rows: PartRows) => readonly (Struck & OnBeat)[]

/**
 * What is said of such pairs, each kind once and of the two in which it is
 * plainest. `keeper` is whether a drum keeps the beat. Those that are `told`
 * of already have that to answer first.
 */
export function twoParts(
  heard: HeardPiece,
  keeper: boolean,
  told: readonly string[],
): Found<Remark>[] {
  const { timeline } = heard.rendered.prepared
  const parts = heard.masking.parts.filter(
    (rows) => isInTime(rows, heard) && !told.includes(rows.part.part.name),
  )
  if (!parts.some((rows) => isRow(rows) || isTake(rows, heard))) return []
  const find = (ways: Ways): Found<Remark>[] => {
    const voices = parts.map((rows) => ({
      ...{ rows, name: rows.part.part.name, isPlayed: isRow(rows) },
      strokes: struckOf(rows, ways(rows)),
    }))
    const takes = keeper ? [] : voices.filter(({ rows }) => isTake(rows, heard))
    return [
      ...unlike(voices, timeline),
      ...apart(voices, heard),
      ...behindAnother(voices, takes, heard),
    ]
  }
  // To hear every stroke takes its time. By where they are known to be there is mostly nothing to say.
  const known: Ways = ({ part }) =>
    strokesOf(part).map((stroke) => ({ ...stroke, ...onBeat(stroke.sec, timeline) }))
  return find(known).length === 0 ? [] : find((rows) => strokesIn(rows, heard))
}

const onBeat = (sec: number, timeline: Timeline): OnBeat => {
  const beat = timeline.beatAt(sec)
  return { beat, beatMs: 60_000 / timeline.tempoAt(beat) }
}

/** Whether a part plays a recording of many strokes, and not one that was struck once. */
function isRow({ part: { part } }: PartRows): boolean {
  const { plays } = part.sound
  if (plays.kind !== 'recording' || plays.loop === 'bed') return false
  return (plays.onsetsSec ?? []).length >= (plays.loop ? 2 : A_ROW)
}

/** The strokes of a part that somebody means. Of a recording that was struck once that is the first alone, whatever that shook. */
function struckOf(rows: PartRows, strokes: Voice['strokes']): Voice['strokes'] {
  const { plays } = rows.part.part.sound
  if (plays.kind !== 'recording' || isRow(rows)) return strokes
  const first = plays.onsetsSec?.at(0)
  return strokes.filter(({ from }) => from === undefined || from === first)
}

// --- Triplets against sixteenths ----------------------------------------------------

/** A recording that goes in triplets while another part goes in sixteenths. */
function unlike(voices: readonly Voice[], timeline: Timeline): Found<Remark>[] {
  const all = voices.map((voice) => ({ voice, ...gridOf(voice.strokes) }))
  const threes = all.filter(({ voice, parts }) => parts === 3 && voice.isPlayed)
  const fours = all.filter(({ parts }) => parts === 4)
  if (threes.length === 0 || fours.length === 0) return []
  const bars = barsOf(timeline)
  const pairs = threes.flatMap((three) =>
    fours.map((four) => ({
      ...{ three: three.voice, four: four.voice },
      where: bars.flatMap(({ startSec, endSec }) => {
        const [one, other] = [three, four].map(
          ({ off }) => off.filter(({ sec }) => sec >= startSec && sec < endSec).length,
        )
        return one >= IN_A_BAR && other >= IN_A_BAR
          ? [{ startSec, endSec, weight: Math.min(one, other) }]
          : []
      }),
    })),
  )
  const { three, four, where } = pairs.reduce((most, each) =>
    each.where.length > most.where.length ? each : most,
  )
  if (where.length < BARS) return []
  const how = all.some(({ voice, isHalves }) => voice === four && isHalves)
    ? 'eighths'
    : 'sixteenths'
  const said = `${quoted(three.name)} goes in triplets while ${quoted(four.name)} goes in ${how}, for ${counted(where.length, 'bar')}: ${alikeSaid(three, four)}`
  return [{ its: { code: 'off_the_beat', said, parts: [three.name, four.name] }, where }]
}

function alikeSaid(three: Voice, four: Voice): string {
  if (four.isPlayed) {
    return 'play two loops that go alike. describe_sounds says of each whether it goes straight or in triplets'
  }
  const { grid } = four.rows.part.part.feel
  const swing = `"feel": {"swing": 0.67${grid === 0.5 ? '' : ', "grid": 0.5'}}`
  return `${swing} lays what ${quoted(four.name)} plays on the triplets, or give ${quoted(three.name)} a loop that goes straight`
}

/** The parts of a beat that a part goes in, however late it is, with its strokes that are off the beat, and whether all of those are halfway to the next. */
function gridOf(
  strokes: Voice['strokes'],
): ReturnType<typeof offBeats<Struck & OnBeat>> & { readonly isHalves: boolean } {
  const { middle } = strayingOf(strokes)
  const late = middle / (strokes.at(0)?.beatMs ?? 1)
  const { parts, off } = offBeats(strokes, late)
  const isHalves = off.every(({ beat }) => Math.round(4 * (beat - late)) % 2 === 0)
  return off.length < OFTEN ? { off, isHalves } : { parts, off, isHalves }
}

// --- The same beat apart ------------------------------------------------------------

/** A stroke of one part and the one of another that is meant for the same beat, with how far behind that it comes, in ms. */
interface Meeting {
  readonly stroke: Struck & OnBeat
  readonly other: Struck & OnBeat
  readonly ms: number
}

/** Two parts of the drums that strike the same beats as far apart each time. */
function apart(voices: readonly Voice[], heard: HeardPiece): Found<Remark>[] {
  const { timeline } = heard.rendered.prepared
  const drums = voices.filter(({ rows }) => isDrum(rows))
  const pairs = drums.flatMap((one, n) =>
    drums.slice(n + 1).flatMap((other) => {
      const [its, beside] = moverOf(one, other)
      if (!its.isPlayed) return []
      const { far, near } = byPlace(meetingsOf(its.strokes, beside.strokes), timeline)
      const all = far.flatMap(({ those }) => those)
      const ms = Math.round(shareOf(all, 0.5))
      if (all.length < TIMES || isMeant(its, beside, ms)) return []
      const isInPart = near > IN_PART * (near + all.length) && keepsBeat(its.rows.part.part.sound)
      return [{ its, beside, ms, all, far, isInPart }]
    }),
  )
  if (pairs.length === 0) return []
  const { its, beside, ms, all, far, isInPart } = pairs.reduce((most, each) =>
    each.all.length > most.all.length ? each : most,
  )
  const places = far.map(({ place }) => String(rounded(place, 2)))
  const on = `on ${places.length > 1 ? 'beats' : 'beat'} ${listedShort(places)}`
  const said = `${quoted(its.name)} strikes ${behindSaid(ms, quoted(beside.name))} each time that both do, ${all.length} times ${on}${isInPart ? ', and with it on others' : ''}: ${isInPart ? eachSaid(its.rows) : movedSaid(its, ms)}`
  return [
    {
      its: { code: 'off_the_beat', said, parts: [its.name, beside.name] },
      where: spotsOf(all, heard),
    },
  ]
}

/** Of two parts the one that can be brought to the other first: the recording, and of two of them the one that lies further from the beat. */
function moverOf(one: Voice, other: Voice): readonly [Voice, Voice] {
  const isOther = one.isPlayed === other.isPlayed ? farOf(other) > farOf(one) : other.isPlayed
  return isOther ? [other, one] : [one, other]
}

const farOf = ({ strokes }: Voice): number => Math.abs(strayingOf(strokes).middle)

/** The strokes of a part that another one has too, each with the nearest of those. */
function meetingsOf(strokes: Voice['strokes'], others: Voice['strokes']): Meeting[] {
  let at = 0
  const nearest = strokes.flatMap((stroke) => {
    while (at + 1 < others.length && isNearer(others[at + 1], others[at], stroke)) at += 1
    const other = others.at(at)
    if (!other || Math.abs(stroke.sec - other.sec) > ONE_BEAT_SEC) return []
    return [{ stroke, other, ms: 1000 * (stroke.sec - other.sec) }]
  })
  // Of two that have the same one beside them only the nearer was struck with it.
  return nearest.filter(
    ({ other, ms }) =>
      !nearest.some((each) => each.other === other && Math.abs(each.ms) < Math.abs(ms)),
  )
}

const isNearer = (one: Struck, than: Struck, to: Struck): boolean =>
  Math.abs(one.sec - to.sec) <= Math.abs(than.sec - to.sec)

/** The places of the bar on which they are as far apart each time, all on one side, and how often they come together on others. */
function byPlace(
  meetings: readonly Meeting[],
  timeline: Timeline,
): {
  readonly far: readonly { readonly place: number; readonly those: readonly Meeting[] }[]
  readonly near: number
} {
  const places = new Map<number, Meeting[]>()
  for (const each of meetings) {
    const place = Math.round(12 * timeline.barAt(each.other.beat).beat) / 12
    places.set(place, [...(places.get(place) ?? []), each])
  }
  const all = [...places]
    .map(([place, those]) => ({ place, those, ms: shareOf(those, 0.5) }))
    .sort((a, b) => a.place - b.place)
  const far = all.flatMap(({ place, those, ms }) => {
    const alike = those.filter((each) => Math.abs(each.ms - ms) <= ALIKE)
    const isFar = Math.abs(ms) >= APART && Math.abs(ms) <= TWO
    return isFar && alike.length >= Math.max(ON_A_PLACE, MOSTLY * those.length)
      ? [{ place, those: alike, ms }]
      : []
  })
  const side = Math.sign(far.reduce((sum, { those, ms }) => sum + those.length * Math.sign(ms), 0))
  const near = all.filter(({ ms }) => Math.abs(ms) < APART)
  return {
    far: far.filter(({ ms }) => Math.sign(ms) === side),
    near: near.reduce((sum, { those }) => sum + those.length, 0),
  }
}

/** Whether two parts lie so far apart because one of them was given a `late` of its own. */
function isMeant(one: Voice, other: Voice, ms: number): boolean {
  const [its, beside] = [one, other].map(({ rows: { part } }) =>
    part.held.length > 0 ? 0 : part.part.feel.late,
  )
  return Math.abs(ms - (its - beside)) < APART
}

/** What brings all strokes of a part to those of another. What is held does not move, so it is cut a little further in, or moved as a cut. */
function movedSaid({ rows }: Voice, ms: number): string {
  const { held, part } = rows.part
  if (held.length > 0 && ms > 0) {
    return `give it {${wholeSaid(rows, ms)}} in place of "hold", which begins so much further into it`
  }
  const late = (held.length > 0 ? 0 : part.feel.late) - ms
  if (Math.abs(late) > LATEST && keepsBeat(part.sound)) return eachSaid(rows)
  const feel = `"feel": {"late": ${late}}`
  return held.length > 0
    ? `give it {${wholeSaid(rows)}} in place of "hold", which does not move, with ${feel}`
    : `give it ${feel}`
}

const eachSaid = (rows: PartRows): string =>
  `give it ${laidSaid(rows)}, which lays each of its strokes on the beat`

// --- A take beside no drum ----------------------------------------------------------

/** The take that lies furthest from the part that strikes most often beside it. */
function behindAnother(
  voices: readonly Voice[],
  takes: readonly Voice[],
  heard: HeardPiece,
): Found<Remark>[] {
  const off = takes.flatMap((take) => {
    const others = voices.filter((voice) => voice !== take)
    if (others.length === 0) return []
    const most = others.reduce((one, each) =>
      each.strokes.length > one.strokes.length ? each : one,
    )
    const all = meetingsOf(asOne(take.strokes), asOne(most.strokes))
    const [early, middle, late] = [0.25, 0.5, 0.75].map((share) => shareOf(all, share))
    // On the whole: so do three of four of its strokes.
    const isOnOneSide = early * late > 0 && Math.min(Math.abs(early), Math.abs(late)) > BEHIND / 2
    const ms = Math.round(middle)
    if (all.length < MEETINGS || Math.abs(ms) <= BEHIND || !isOnOneSide) return []
    return isMeant(take, most, ms) ? [] : [{ take, most, all, ms }]
  })
  off.sort((a, b) => Math.abs(b.ms) - Math.abs(a.ms))
  return off.slice(0, 1).map(({ take, most, all, ms }) => ({
    its: {
      code: 'off_the_beat',
      said: `${quoted(take.name)} comes ${behindSaid(ms, quoted(most.name))} on the whole, with no drum to keep the beat for both: ${movedSaid(take, ms)}`,
      parts: [take.name, most.name],
    },
    where: spotsOf(all, heard),
  }))
}

/** Strokes in order, of those that are struck as one the first. */
function asOne(strokes: Voice['strokes']): Voice['strokes'] {
  const first: Voice['strokes'][number][] = []
  for (const stroke of [...strokes].sort((a, b) => a.sec - b.sec)) {
    if (first.length === 0 || stroke.sec - first[first.length - 1].sec > CHORD_SEC) {
      first.push(stroke)
    }
  }
  return first
}

const spotsOf = (all: readonly Meeting[], { measures }: HeardPiece): Found<Remark>['where'] =>
  all.map(({ stroke, other, ms }) => ({
    ...tenthFrom(Math.min(stroke.sec, other.sec), measures.whole.seconds, Math.round(Math.abs(ms))),
    beat: other.beat,
  }))

/** How far behind so large a share of them come at the most, in ms. */
function shareOf(meetings: readonly Meeting[], share: number): number {
  if (meetings.length === 0) return 0
  const sorted = meetings.map(({ ms }) => ms).sort((a, b) => a - b)
  return sorted[Math.round(share * (sorted.length - 1))]
}
