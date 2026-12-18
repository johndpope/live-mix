// What is wrong with a piece, and with any other finished sound. Only what
// would be wrong in anyone's ears is in here. What may be meant is in
// `remarks.ts`.

import { type JsonObject } from '../../core/json'
import { type Duck, MIX, type Way } from '../piece/format'
import { leadersOf } from '../piece/lanes'
import { dbOf, gainOf, HOP_SEC, loudnessOf } from '../piece/series'
import { type PlacedSection } from '../piece/timeline'
import { amount, counted, quoted } from '../say'
import { likeOf, movesUnfit } from './document'
import { barsAtWork, type HeardBar, type HeardPiece, heldDown, mapIn, meanOf } from './heard'
import { hiddenParts } from './hidden'
import { crowdedLowEnd } from './low-end'
import { type Rows } from './masking'
import { isSilence, isSilent, type SoundMeasures } from './measure'
import { endAt, holding, joined, type Spot, tenthFrom, type Wrong } from './moments'
import { type PartRows } from './rows'
import { isHeard, NOT_HEARD, rounded, roundedOr } from './say'
import { type Problem } from './types'
import { longSaid, moveOf } from './uncover'

/** From how far under the whole on it is all the same how far a part lies there, in LU. */
const MEASURED_UNDER = 60
/** What moves and ducking can take from a part before it is far away, in dB. A slow fade from nothing takes 13. */
const FAR = 15
/** The gentlest ducking that is heard as one. */
const GENTLE: Pick<Duck, 'down' | 'back'> = { down: 6, back: 0.5 }
/** What answers a part that no change of its own brings back: what is done to the whole takes it away, or to its group. */
const LOST_IN_THE_WHOLE =
  'What is done to the whole takes it away: change the effects of the mix or the moves of its level, and not the part'
const lostIn = (group: string): string =>
  `What is done to ${quoted(group)} takes it away: change the effects of that group, and not the part`
/** How far from the loudness that was asked for a piece can be, in LU. */
const NEAR = 1
/** Silence of so many seconds is a hole, where it is more than half of a section. */
const HOLE_SEC = 3
const HALF = 0.5
/** How often a sound can stand flat at full scale: one or two are a wave that just reached it. */
const FLAT_ENOUGH = 3
/** A figure that comes this near to one of these limits came near to being a problem: within a tenth of it. */
const NEARLY = 0.9
/** From this far under its loudest on a sound that stops has died away, and nearly from here, in dB. */
const DIED_AWAY = 30
const HARDLY_DIED_AWAY = 33

/** What is wrong with a piece, the worst first, and what came near to it. */
export function problemsOf(heard: HeardPiece): Wrong[] {
  if (isSilent(heard.measures)) return [silent]
  const soft = softParts(heard)
  const wrong = soft.filter(({ near }) => !near)
  const told = new Set(wrong.flatMap(({ its: { parts } }) => parts ?? []))
  return [
    ...soft.filter(({ its }) => its.code === 'silent_part'),
    ...hiddenParts(heard, told),
    ...soft.filter(({ its }) => its.code === 'far_part'),
    ...crowdedLowEnd(heard),
    ...emptySections(heard),
    ...missedLoudness(heard),
  ]
}

/** What is wrong with a sound that came from anywhere, and what came near to it. */
export function soundProblems({
  whole: { seconds },
  power,
  flats,
  flatAt,
  cut,
  stops,
  endsUnder,
}: SoundMeasures): Wrong[] {
  if (isSilent({ power })) return [silent]
  const problems: Wrong[] = []
  if (flats >= FLAT_ENOUGH) {
    problems.push({
      its: {
        code: 'clipped',
        said: `the sound is cut off flat at full scale in ${counted(flats, 'place')}`,
        ...{ measured: flats, wanted: 0 },
        how: 'What lay over it is lost. Make it again with a lower level',
      },
      where: flatAt.map(({ atSec, count }) => tenthFrom(atSec, seconds, count)),
    })
  }
  const under = rounded(endsUnder ?? 0)
  const where = [endAt(seconds)]
  if (cut) {
    problems.push({
      its: {
        code: 'cut_ending',
        said: `it stops ${under} dB under its loudest, with no end to it`,
        measured: under,
        how: 'Give it a fade out, or the time to ring out',
      },
      where,
    })
  } else if (stops && under < HARDLY_DIED_AWAY) {
    const said = `it stops ${under} dB under its loudest, and with less than ${DIED_AWAY} it would have no end`
    problems.push({ its: { code: 'cut_ending', said }, where, near: true })
  }
  return problems
}

const silent: Wrong = {
  its: { code: 'silent', said: 'nothing is heard in it from its start to its end' },
  where: [],
}

// --- Parts that are too soft --------------------------------------------------------

function softParts(heard: HeardPiece): Wrong[] {
  const { document, masking, rendered, measures } = heard
  const whole = roundedOr(measures.whole.integratedLufs)
  return masking.parts.flatMap((rows): Wrong[] => {
    const { part } = rows.part
    const parts = [part.name]
    const named = quoted(part.name)
    const atWork = barsAtWork(heard, rows)
    const bars = (atWork.length > 0 ? atWork : [leadIn(heard)]).map((bar) => ({
      ...bar,
      // It is missed most where it is made strongest.
      weight: meanOf(rows.made, bar.from, bar.to),
    }))
    if (!rows.sounds) {
      // Where there is anything at all, it stands at its place in the file all the same.
      const up = Math.round(dbOf(rows.part.gain))
      const said = `${named} plays and makes no sound that can be heard${up > 0 ? ` until the mix turns it up by ${up} dB` : ''}`
      // What moves in its effects goes with them.
      const still = stilled(document, parts, movesUnfit(document, part, []))
      const its = mapIn(mapIn(still, 'parts'), part.name)
      const bare: JsonObject = { ...still, parts: { [part.name]: { ...its, effects: null } } }
      const problem: Problem =
        part.effects.length > 0
          ? { code: 'silent_part', said, parts, try: bare, how: 'Or give it another sound' }
          : { code: 'silent_part', said, parts, how: 'Give it another sound, or other notes' }
      return [{ its: problem, where: joined(bars) }]
    }
    const taken = -rows.moved - rows.ducked
    const underAt = (from = 0, to = rows.power.length): number =>
      Math.min(MEASURED_UNDER, rendered.loudness - loudnessOf(rows.power, from, to))
    const under = underAt()
    const softer = (limit: number): Spot[] =>
      joined(holding(bars, ({ from, to }) => underAt(from, to) - limit))
    if (!isHeard(roundedOr(loudnessOf(rows.power)), whole)) {
      return [
        {
          its: {
            ...{ code: 'silent_part', parts },
            said: `${named} is not heard: it lies ${under < MEASURED_UNDER ? '' : 'more than '}${Math.round(under)} dB under the whole`,
            ...{ measured: rounded(-under), wanted: -NOT_HEARD },
            ...heardAgain(heard, rows, bars, taken),
          },
          where: softer(NOT_HEARD),
        },
      ]
    }
    const hardly: Wrong[] =
      under > NOT_HEARD * NEARLY
        ? [
            {
              its: {
                ...{ code: 'silent_part', parts },
                said: `${named} lies ${rounded(under)} dB under the whole, and from ${NOT_HEARD} on it is not heard`,
              },
              ...{ where: softer(NOT_HEARD * NEARLY), near: true },
            },
          ]
        : []
    if (taken < FAR * NEARLY) return hardly
    const by =
      rows.moved < rows.ducked
        ? 'its moves take'
        : `stepping back for ${part.duck ? leadersOf(part.duck) : ''} takes`
    const far = (limit: number): Spot[] => {
      const all = bars.map((bar) => ({ ...bar, weight: rows.takenIn(bar.from, bar.to) }))
      return joined(holding(all, ({ weight }) => weight - limit))
    }
    if (taken < FAR) {
      const said = `${by} ${rounded(taken)} dB from ${named} over the whole piece, and from ${FAR} on it is far away`
      const its = { code: 'far_part', said, parts } as const
      return [...hardly, { its, where: far(FAR * NEARLY), near: true }]
    }
    return [
      ...hardly,
      {
        its: {
          ...{ code: 'far_part', parts },
          said: `${named} is far away most of the time: ${by} ${Math.round(taken)} dB from it over the whole piece`,
          ...{ measured: rounded(-taken), wanted: -FAR },
          ...nearer(heard, rows),
        },
        where: far(FAR),
      },
    ]
  })
}

/** What comes before the first bar. A part that is at work in none leads into that one, and does nothing else. */
const leadIn = ({ bars: [first] }: HeardPiece): HeardBar => ({
  ...first,
  ...{ startSec: 0, endSec: first.startSec },
  ...{ from: 0, to: first.from },
})

/**
 * What brings back a part that is not heard: its level, what is `taken` by its
 * moves and its ducking, or how the mix moves, whatever takes the most from it.
 * Where it is not heard without any of those either, what is done to the whole
 * or to its group takes it away.
 */
function heardAgain(
  heard: HeardPiece,
  rows: PartRows,
  bars: readonly HeardBar[],
  taken: number,
): Pick<Problem, 'try' | 'how'> {
  const { part } = rows.part
  const group = rows.part.within?.group
  const whole = roundedOr(heard.measures.whole.integratedLufs)
  /** Whether it is heard with so much more of it. That is no figure where all of it was taken away. */
  const isBackWith = (db: number): boolean =>
    db === Infinity ||
    isHeard(roundedOr(loudnessOf(rows.power.map((power) => power * gainOf(db) ** 2))), whole)
  const [own, ofGroup] = [part.level, group?.level ?? 0].map((level) => Math.max(0, -level))
  const turnedDown = Math.max(own, ofGroup)
  const { byMix, without } = takenByMix(heard, rows)
  if (byMix > Math.max(turnedDown, taken) && without <= NOT_HEARD) {
    return {
      try: mixStilled(heard.document, bars),
      how: 'Or let the mix go down less where it plays',
    }
  }
  const all = taken + own + ofGroup
  if (!isBackWith(all)) {
    const isInGroup = group !== undefined && isBackWith(all - rows.behindGroup)
    return { how: isInGroup ? lostIn(group.name) : LOST_IN_THE_WHOLE }
  }
  if (turnedDown <= taken) return nearer(heard, rows)
  return group && group.level < part.level
    ? { try: { groups: { [group.name]: { level: 0 } } } }
    : { try: { parts: { [part.name]: { level: 0 } } } }
}

/**
 * How much what moves the mix takes from a part, beside what it takes from the
 * whole, and how far under the whole the part is without that, in dB. One that
 * plays only where all of it is down lies far under it.
 */
function takenByMix(
  { measures }: HeardPiece,
  { power, mixAt }: PartRows,
): { byMix: number; without: number } {
  const under = (ofWhole: PartRows['mixAt'], ofPart: PartRows['mixAt']): number => {
    const loud = (all: ArrayLike<number>, mix: PartRows['mixAt']): number =>
      loudnessOf(Float64Array.from(all, (each, row) => each / mix(row) ** 2))
    return Math.min(MEASURED_UNDER, loud(measures.power, ofWhole) - loud(power, ofPart))
  }
  // The mix can step anywhere in a tenth of a second, and what is loud on one side of that is all that counts there.
  const most = (row: number): number => Math.max(mixAt(row - 1), mixAt(row), mixAt(row + 1))
  const without = under(most, mixAt)
  const still = (): number => 1
  return { byMix: under(still, still) - without, without }
}

/** The change after which the mix does not move any more in these bars. */
function mixStilled(document: JsonObject, bars: readonly HeardBar[]): JsonObject {
  const names = new Set(bars.map(({ place }) => place.section.name))
  // Where the move is written that holds in a section: in it, in one that it is like, or over the whole piece.
  const written = [...names].map((name) =>
    likeOf(document, name).find((each) =>
      Object.hasOwn(mapIn(mapIn(mapIn(document, 'sections'), each), 'moves'), `${MIX}.level`),
    ),
  )
  return stilled(document, [MIX], ['level'], {
    sections: written.flatMap((name) => name ?? []),
    isWhole: written.includes(undefined),
  })
}

/** What brings back a part that is moved out of hearing, or steps back too far. */
function nearer(
  { document, rendered }: HeardPiece,
  { part: { part }, moved, ducked }: PartRows,
): Pick<Problem, 'try' | 'how'> {
  if (moved < ducked) {
    // Its own moves, and those of the group it is in.
    const names = part.group === undefined ? [part.name] : [part.name, part.group]
    return { try: stilled(document, names, ['level']) }
  }
  const { parts } = rendered.prepared.piece
  const leaders = (part.duck?.by ?? []).map((leader) => {
    const drums = parts.find(({ name }) => name === leader.part)?.sound.drums ?? {}
    const voice = Object.keys(drums).find((name) => drums[name] === leader.note)
    return { by: leader.part, ...(voice && { voice }) }
  })
  // Among several a drum is named after its part.
  const names = leaders.map(({ by, voice }) => (voice ? `${by}.${voice}` : by))
  const led = leaders.length > 1 ? { by: names } : leaders[0]
  return { try: { parts: { [part.name]: { duck: { ...led, ...GENTLE } } } } }
}

/** Where moves are taken out: of these sections, and of what goes over the whole piece. */
interface Within {
  readonly sections: readonly string[]
  readonly isWhole: boolean
}

/** The change after which these controls of some parts, groups or the mix do not move any more. */
function stilled(
  document: JsonObject,
  names: readonly string[],
  controls: readonly string[],
  within: Within = { sections: Object.keys(mapIn(document, 'sections')), isWhole: true },
): JsonObject {
  /** What takes those of `written` that are there out of some moves. */
  const still = (moves: JsonObject, written: readonly string[]): JsonObject | undefined => {
    const there = written.filter((each) => Object.hasOwn(moves, each))
    if (there.length === 0) return undefined
    return { moves: Object.fromEntries(there.map((each) => [each, null])) }
  }
  const targets = (name: string): string[] => controls.map((control) => `${name}.${control}`)
  /** What that comes to for these names in a field of the document. */
  const among = (
    field: string,
    its: readonly string[],
    written: (name: string) => readonly string[],
  ): JsonObject => {
    const changes = its.flatMap((name) => {
      const change = still(mapIn(mapIn(mapIn(document, field), name), 'moves'), written(name))
      return change ? [[name, change] as const] : []
    })
    return changes.length > 0 ? { [field]: Object.fromEntries(changes) } : {}
  }
  const sections = among('sections', within.sections, () => names.flatMap(targets))
  if (!within.isWhole) return sections
  // Over the whole piece each stands on what it moves, where its control alone is name enough.
  const own = (name: string): string[] => [...controls, ...targets(name)]
  const mix = names.includes(MIX)
    ? still(mapIn(mapIn(document, MIX), 'moves'), own(MIX))
    : undefined
  return {
    ...{ ...sections, ...among('parts', names, own), ...among('groups', names, own) },
    ...(mix && { [MIX]: mix }),
  }
}

// --- The whole ----------------------------------------------------------------------

/** The longest silence of a section at one of its places, with the tenths of a second it lasts, where that is a hole. */
interface Hole extends Spot, Rows {
  readonly place: PlacedSection
}

/** Sections that are for the most part silence. */
function emptySections(heard: HeardPiece): Wrong[] {
  const { places } = heard.rendered.prepared.timeline
  const names = new Set(places.map(({ section }) => section.name))
  return [...names].flatMap((name): Wrong[] => {
    const [holes, nearly] = [1, NEARLY].map((much) => holesIn(heard, name, much))
    if (nearly.length === 0) return []
    const seconds = Math.max(...(holes.length > 0 ? holes : nearly).map(({ weight }) => weight))
    const silentFor = `section ${quoted(name)} is silent for`
    if (holes.length === 0) {
      const said = `${silentFor} ${counted(rounded(seconds), 'second')}, and over ${HOLE_SEC}, where that is more than half of it, it is a hole`
      return [{ its: { code: 'empty_section', said }, where: nearly, near: true }]
    }
    return [
      {
        its: {
          code: 'empty_section',
          said: `${silentFor} ${counted(Math.round(seconds), 'second')}`,
          sections: [name],
          ...{ measured: rounded(seconds), wanted: 0 },
          ...filled(heard, name, holes),
        },
        where: holes,
      },
    ]
  })
}

/** What answers a section that is silent. Where what moves over the whole piece takes away what it plays, that does so no more. */
function filled(
  heard: HeardPiece,
  name: string,
  holes: readonly Hole[],
): Pick<Problem, 'try' | 'how'> {
  const takers = [...new Set(holes.flatMap((hole) => takersIn(heard, hole)))]
  if (takers.length === 0) return leftOut(heard, name, holes)
  return {
    try: stilled(heard.document, takers, ['level'], { sections: [], isWhole: true }),
    how: `Or let ${longSaid(takers.map((each) => quoted(`${each}.level`)))} take less from it there`,
  }
}

/**
 * Whose level takes away what is played in a silence, by how it moves over the
 * whole piece: of a part, its group and the mix those that take the most, and
 * no more of them than it takes. None where nobody plays, or where that would
 * not be heard without those moves either.
 */
function takersIn(
  { masking, measures, rendered: { prepared } }: HeardPiece,
  { place: { section }, from, to }: Hole,
): string[] {
  const whole = roundedOr(measures.whole.integratedLufs)
  return masking.parts.flatMap(({ part: { part, within }, power, levelAt, groupAt, mixAt }) => {
    if (!section.lines.has(part.name)) return []
    const group = within?.group
    const moved = [
      { name: part.name, by: (row: number) => levelAt(row) / gainOf(part.level) },
      ...(group
        ? [{ name: group.name, by: (row: number) => groupAt(row) / gainOf(group.level) }]
        : []),
      { name: MIX, by: mixAt },
    ]
      // A section that moves the same has its own word there.
      .filter(({ name }) => moveOf(name, prepared.piece) && !moveOf(name, section))
      .map(({ name, by }) => {
        const left = Float64Array.from({ length: to - from }, (_, row) => by(from + row) ** 2)
        return { name, left, inAll: meanOf(left, 0, left.length) }
      })
      .sort((one, other) => one.inAll - other.inAll)
    let its = power.slice(from, to)
    const isBack = (): boolean => isHeard(roundedOr(loudnessOf(its)), whole)
    const takers: string[] = []
    for (const { name, left } of moved) {
      if (isBack()) break
      takers.push(name)
      its = its.map((each, row) => each / left[row])
    }
    return isBack() ? takers : []
  })
}

/**
 * Where a section is left out that is silent there, and with those each place
 * right behind one of them. That one would be played in its stead, after the
 * same and under the same moves of the whole piece, and so be as silent: what is
 * heard in it now rang on from the one that goes, or is heard for where it lies.
 */
function silentThen(
  { rendered: { prepared } }: HeardPiece,
  name: string,
  holes: readonly Hole[],
): ReadonlySet<PlacedSection> {
  const { places, loop } = prepared.timeline
  const silent = new Set(holes.map(({ place }) => place))
  // In a piece that goes round the first is right behind the last. It stays where it lies, whatever moves there.
  const goesRound = loop && prepared.piece.moves.length === 0
  let before: PlacedSection | undefined
  for (const place of goesRound ? [...places, ...places] : places) {
    if (before && silent.has(before) && place.section.name === name) silent.add(place)
    before = place
  }
  return silent
}

/** What answers it otherwise: the piece without it at the times when it is silent, or something to play. */
function leftOut(
  heard: HeardPiece,
  name: string,
  holes: readonly Hole[],
): Pick<Problem, 'try' | 'how'> {
  const { prepared } = heard.rendered
  const silent = silentThen(heard, name, holes)
  const left = prepared.timeline.places.filter((place) => !silent.has(place))
  if (left.length === 0) return { how: 'Give it something to play' }
  // It can be heard at another time.
  const isHeard = left.some(({ section }) => section.name === name)
  const there =
    silent.size > holes.length
      ? 'Leave it out there and right after that, where it would be as silent then'
      : 'Leave it out there'
  const [out, or] = isHeard
    ? [there, 'or let something be heard in it']
    : ['Leave it out', 'or give it something to play']
  const beats = left.reduce((sum, place) => sum + place.beats, 0)
  // What moves over the whole piece is refused where it says a beat past the end of that.
  const isPast = (way?: Way): boolean => way?.beats?.some((beat) => beat > beats) ?? false
  if (prepared.piece.moves.some((move) => isPast(move) || isPast(move.lfo?.to))) {
    return {
      how: `${out} and bring what moves over the whole piece into the ${amount(beats)} beats that are left, ${or}`,
    }
  }
  return {
    try: { form: left.map(({ section }) => section.name) },
    how: `${out}, ${or}`,
  }
}

/** The longest silence of a section at each of its places, where it is a hole, or this much of one. */
function holesIn({ places, measures }: HeardPiece, name: string, much: number): Hole[] {
  return places.flatMap(({ place, from, to }) => {
    if (place.section.name !== name) return []
    let run = 0
    let [longest, end] = [0, 0]
    for (let row = from; row < to; row += 1) {
      run = isSilence(measures.power[row]) ? run + 1 : 0
      if (run > longest) [longest, end] = [run, row + 1]
    }
    const seconds = longest * HOP_SEC
    if (seconds <= HOLE_SEC * much || longest <= (to - from) * HALF * much) return []
    return [
      {
        startSec: Math.max(place.startSec, end * HOP_SEC - seconds),
        endSec: Math.min(place.endSec, end * HOP_SEC),
        weight: seconds,
        ...{ place, from: end - longest, to: end },
      },
    ]
  })
}

function missedLoudness(heard: HeardPiece): Wrong[] {
  const { rendered } = heard
  const { loudness, peak } = rendered.prepared.piece.mix
  const missed = Math.abs(rendered.loudness - loudness)
  if (missed <= NEAR * NEARLY) return []
  const where = heldDown(heard)
  const came = `it came to ${rendered.loudness.toFixed(1)} LUFS where ${rounded(loudness)} was asked`
  if (missed <= NEAR) {
    const said = `${came}, and more than ${NEAR} LU from it is a miss`
    return [{ its: { code: 'loudness_missed', said }, where, near: true }]
  }
  const reached = Math.floor(rendered.loudness)
  return [
    {
      its: {
        code: 'loudness_missed',
        said: `${came}: its peaks stand too high over the rest to bring it there under ${rounded(peak)} dBTP`,
        ...{ measured: rounded(rendered.loudness), wanted: loudness },
        try: { mix: { loudness: reached } },
        how: 'Ask for what it came to, or soften what strikes hardest',
      },
      where,
    },
  ]
}
