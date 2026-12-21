// What is wrong with a piece, and with any other finished sound. Only what
// would be wrong in anyone's ears is in here. What may be meant is in
// `remarks.ts`.

import { type JsonObject } from '../../core/json'
import { type Duck, MIX, type Way } from '../piece/format'
import { leadersOf } from '../piece/lanes'
import { MOST_LOUDER } from '../piece/moves'
import { dbOf, gainOf, HOP_SEC, loudnessOf } from '../piece/series'
import { type PlacedSection } from '../piece/timeline'
import { isDrawn } from '../piece/waves'
import { amount, counted, quoted } from '../say'
import { likeOf, movesUnfit } from './document'
import {
  barsAtWork,
  type HeardBar,
  type HeardPiece,
  type HeardPlace,
  heldDown,
  mapIn,
  meanOf,
} from './heard'
import { hiddenParts } from './hidden'
import { unevenLows } from './low-beats'
import { crowdedLowEnd } from './low-end'
import { type Rows } from './masking'
import { isSilence, isSilent, type SoundMeasures } from './measure'
import { endAt, holding, joined, type Spot, tenthFrom, type Wrong } from './moments'
import { onlyLeads } from './only-leads'
import { leftOf, type PartRows, withItsSpaces } from './rows'
import { isHeard, NOT_HEARD, rounded, roundedOr } from './say'
import { type Problem } from './types'
import { longSaid, moveOf } from './uncover'

/** From how far under the whole on it is all the same how far a part lies there, in LU. */
const MEASURED_UNDER = 60
/** What moves and ducking can take from a part before it is far away, in dB. A slow fade from nothing takes 13. */
const FAR = 15
/** The gentlest ducking that is heard as one. */
const GENTLE: Pick<Duck, 'down' | 'back'> = { down: 6, back: 0.5 }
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
  const unheard = onlyLeads(heard.rendered.prepared)
  const soft = softParts(heard, unheard)
  const wrong = soft.filter(({ near }) => !near)
  const told = new Set([...unheard, ...wrong.flatMap(({ its: { parts } }) => parts ?? [])])
  return [
    ...soft.filter(({ its }) => its.code === 'silent_part'),
    ...hiddenParts(heard, told),
    ...soft.filter(({ its }) => its.code === 'far_part'),
    ...crowdedLowEnd(heard),
    ...unevenLows(heard),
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

/** Those parts, but for the ones that nobody is meant to hear. */
function softParts(heard: HeardPiece, unheard: ReadonlySet<string>): Wrong[] {
  const { document, masking, rendered, measures } = heard
  const whole = roundedOr(measures.whole.integratedLufs)
  return masking.parts.map(withItsSpaces).flatMap((rows): Wrong[] => {
    const { part } = rows.part
    if (unheard.has(part.name)) return []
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
    const taken = rows.takenIn(0, rows.made.length)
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
            ...downInEach(heard, atWork, underAt, NOT_HEARD),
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
    const far = (limit: number): Spot[] => {
      const all = bars.map((bar) => ({ ...bar, weight: rows.takenIn(bar.from, bar.to) }))
      return joined(holding(all, ({ weight }) => weight - limit))
    }
    if (taken < FAR) {
      const { by, db } = takenBy(rows, FAR * NEARLY)
      const said = `${by} ${rounded(db)} dB from ${named} over the whole piece, and from ${FAR} on it is far away`
      const its = { code: 'far_part', said, parts } as const
      return [...hardly, { its, where: far(FAR * NEARLY), near: true }]
    }
    const { by, db } = takenBy(rows, FAR)
    return [
      ...hardly,
      {
        its: {
          ...{ code: 'far_part', parts },
          said: `${named} is far away most of the time: ${by} ${Math.round(db)} dB from it over the whole piece`,
          ...{ measured: rounded(-db), wanted: -FAR },
          ...downInEach(heard, atWork, rows.takenIn, FAR),
          ...nearer(heard, rows),
        },
        where: far(FAR),
      },
    ]
  })
}

/**
 * How far down a part is in each section with a bar in which it is further down than a `limit`, by
 * the worst of the places of that section. Over the whole piece it is another figure than in any.
 */
function downInEach(
  { places }: HeardPiece,
  bars: readonly HeardBar[],
  downIn: PartRows['takenIn'],
  limit: number,
): Pick<Problem, 'bySection'> {
  const those = holding(bars, ({ from, to }) => downIn(from, to) - limit)
  const names = [...new Set(those.map(({ place }) => place.section.name))]
  if (names.length === 0) return {}
  return {
    bySection: names.map((section) => {
      const its = places.filter(({ place }) => place.section.name === section)
      const down = Math.max(...its.map(({ from, to }) => downIn(from, to)))
      return { section, measured: rounded(-Math.min(MEASURED_UNDER, down)) }
    }),
  }
}

/**
 * What takes so much of a part over the whole piece, and how much that is: its
 * moves or stepping back for another, or both where neither does so by itself.
 */
function takenBy(rows: PartRows, enough: number): { by: string; db: number } {
  const { duck } = rows.part.part
  const back = `stepping back for ${duck ? leadersOf(duck) : ''}`
  const most = Math.max(-rows.moved, -rows.ducked)
  if (most < enough) {
    return { by: `its moves and ${back} take`, db: rows.takenIn(0, rows.made.length) }
  }
  return { by: rows.moved < rows.ducked ? 'its moves take' : `${back} takes`, db: most }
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
 * Where that is not enough by itself, the next report names what is left. Where
 * it is not heard without any of those either, the effects of its group or of
 * the mix take it away. They are named by themselves where it is heard without
 * them, and else beside the change for the rest of it.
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
  /** Whether it is heard with so much more of what there is. That is no figure where all of it was taken away. */
  const isBackWith = (db: number, power = rows.power): boolean =>
    db === Infinity ||
    isHeard(roundedOr(loudnessOf(power.map((its) => its * gainOf(db) ** 2))), whole)
  const [own, ofGroup] = [part.level, group?.level ?? 0].map((level) => Math.max(0, -level))
  const turnedDown = Math.max(own, ofGroup)
  const byMix = takenByMix(heard, rows)
  const answered = (): Pick<Problem, 'try' | 'how'> => {
    if (byMix > Math.max(turnedDown, taken)) {
      return {
        try: mixStilled(heard.document, bars),
        how: 'Or let the mix go down less where it plays',
      }
    }
    if (turnedDown <= taken) return nearer(heard, rows)
    return group && group.level < part.level
      ? { try: { groups: { [group.name]: { level: 0 } } } }
      : { try: { parts: { [part.name]: { level: 0 } } } }
  }
  // Where the mix takes more from the rest than from the part, it stays as it is, and helps.
  const all = taken + own + ofGroup + Math.max(0, byMix)
  if (isBackWith(all)) return answered()
  // No level brings it back: these effects take it away, and both where it takes both to bring it back.
  const those = (['group', 'mix', 'both'] as const).find((each) =>
    isBackWith(all, rows.powerWithout(each)),
  )
  if (those === undefined) {
    // Nothing takes it away: what else is turned up lies that far over it.
    const up = Math.ceil(heard.rendered.loudness - loudnessOf(rows.power) - NOT_HEARD) + 1
    const level = rounded(part.level + up)
    return level <= MOST_LOUDER
      ? { try: { parts: { [part.name]: { level } } }, how: 'Or turn down what lies over it' }
      : { how: 'No level of its own makes up for that: turn down what lies over it' }
  }
  const power = rows.powerWithout(those)
  const named = quoted(group?.name ?? '')
  const [where, effects] = {
    group: [named, 'the effects of that group'],
    mix: ['the whole', 'the effects of the mix'],
    both: [`${named} and to the whole`, 'the effects of both'],
  }[those]
  if (isBackWith(0, power)) {
    return { how: `What is done to ${where} takes it away: change ${effects}, and not the part` }
  }
  const { how, ...change } = answered()
  const asWell = `What is done to ${where} takes it away as well: change ${effects} too`
  return { ...change, how: how === undefined ? asWell : `${how}. ${asWell}` }
}

/** How much what moves the mix takes from a part beside what it takes from the whole, in dB. */
function takenByMix({ measures }: HeardPiece, { power, mixAt }: PartRows): number {
  const without = (all: ArrayLike<number>, mix: PartRows['mixAt']): Float64Array =>
    Float64Array.from(all, (each, row) => each / mix(row) ** 2)
  // The mix can step anywhere in a tenth of a second, and what is loud on one side of that is all that counts there.
  const most = (row: number): number => Math.max(mixAt(row - 1), mixAt(row), mixAt(row + 1))
  const ofWhole = leftOf(without(measures.power, most), measures.power)
  return ofWhole - leftOf(without(power, mixAt), power)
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
export function stilled(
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
  const parts = masking.parts.map(withItsSpaces)
  return parts.flatMap(({ part: { part, within }, power, levelAt, groupAt, mixAt }) => {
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
 * Where a section has to be left out so that it is silent at none of the times
 * that are left. Of times right behind each other each is played like the others,
 * but for what rings on into it and what leads out of it into the next. So those
 * before the first silent one stay as they are, and one more can stay behind
 * them, which then begins as the silent one does and ends as the last. Where that
 * would be silent as well it goes too, and so on with the one before it.
 */
function silentThen(
  heard: HeardPiece,
  name: string,
  holes: readonly Hole[],
): ReadonlySet<PlacedSection> {
  const { places, rendered } = heard
  const { piece, timeline } = rendered.prepared
  const silent = new Set(holes.map(({ place }) => place))
  // In a piece that goes round the first is right behind the last. It stays where it lies, so it is not
  // like that one where something moves over the whole piece or is drawn anew each time.
  const isDrawnAnew = holes[0].place.section.moves.some(({ lfo }) => lfo && isDrawn(lfo.wave))
  const goesRound = timeline.loop && piece.moves.length === 0 && !isDrawnAnew
  const other = places.findIndex(({ place }) => place.section.name !== name)
  const start = goesRound && other > 0 ? other : 0
  const runs: HeardPlace[][] = [[]]
  for (const its of [...places.slice(start), ...places.slice(0, start)]) {
    if (its.place.section.name === name) runs[runs.length - 1].push(its)
    else runs.push([])
  }
  const gone = runs.flatMap((run) => {
    const first = run.findIndex(({ place }) => silent.has(place))
    if (first < 0) return []
    const last = run.length - 1
    let stay = Math.min(first + 1, last)
    while (stay > 0 && isSilentThen(heard, run[stay - 1], run[last])) stay -= 1
    return stay > 0 ? run.slice(stay - 1, last) : run
  })
  return new Set(gone.map(({ place }) => place))
}

/**
 * Whether a section would be silent that begins as it does at one of its places
 * and ends as at another. It goes by the beats of both, since a hand takes
 * longer for the last of them.
 */
function isSilentThen(heard: HeardPiece, one: HeardPlace, other: HeardPlace): boolean {
  const { piece, timeline } = heard.rendered.prepared
  const { places, loop } = timeline
  const { index, section, beat, beats, startSec, endSec } = other.place
  const next = places[index + 1] ?? (loop ? places[0] : undefined)
  // What leads into the next one is played over its end, and a hand strikes it a hair before its beat.
  const pickup = Math.max(section.pickup, next?.section.pickup ?? 0)
  const lead = Math.floor(timeline.secondsAt(beat + beats - pickup) / HOP_SEC) - 1
  const [from, to] = [Math.round(startSec / HOP_SEC), Math.round(endSec / HOP_SEC)]
  const ends = silenceIn(heard, { from, to })
  // Until it is silent for the first time, all that is heard may be what rings on into it.
  const quiet = ends.indexOf(true)
  const until = quiet < 0 ? to - from : Math.max(quiet, lead - from)
  const rows = ends.map((_, row) => {
    if (row >= until) return from + row
    const at = timeline.beatAt((from + row + 0.5) * HOP_SEC) - beat
    return Math.floor(timeline.secondsAt(one.place.beat + at) / HOP_SEC)
  })
  const silence = rows.map((row) => isSilentAt(heard, row))
  const isOver = piece.mix.fadeOut === 0 && (next === undefined || other.to < to)
  if (!isOver) return holeIn(silence) !== undefined
  // Where nothing is heard after it, the file ends with what is heard last in it, or as long after that
  // as it does now. Where all that is heard only rings on into it, nothing that it plays is.
  const its = heard.masking.parts.filter(({ part: { part } }) => section.lines.has(part.name))
  if (rows.every((row) => its.every(({ power }) => isSilence(power[row] ?? 0)))) return true
  const after = other.to - from - (ends.lastIndexOf(false) + 1)
  return holeIn(silence.slice(0, silence.lastIndexOf(false) + 1 + after)) !== undefined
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
      ? 'Leave it out there and right beside that, where it would be as silent then'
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
function holesIn(heard: HeardPiece, name: string, much: number): Hole[] {
  return heard.places.flatMap(({ place, from, to }) => {
    const hole = place.section.name === name && holeIn(silenceIn(heard, { from, to }), much)
    if (!hole) return []
    const [end, seconds] = [from + hole.to, (hole.to - hole.from) * HOP_SEC]
    return [
      {
        startSec: Math.max(place.startSec, end * HOP_SEC - seconds),
        endSec: Math.min(place.endSec, end * HOP_SEC),
        weight: seconds,
        ...{ place, from: from + hole.from, to: end },
      },
    ]
  })
}

/** Whether it is silent in a tenth of a second, as it is after the end of the file. */
const isSilentAt = ({ measures }: HeardPiece, row: number): boolean =>
  isSilence(measures.power[row] ?? 0)

/** The same for each one of a stretch. */
const silenceIn = (heard: HeardPiece, { from, to }: Rows): boolean[] =>
  Array.from({ length: to - from }, (_, row) => isSilentAt(heard, from + row))

/** The longest silence of a stretch, where that is a hole, or this much of one. */
function holeIn(silence: readonly boolean[], much = 1): Rows | undefined {
  let run = 0
  let [longest, to] = [0, 0]
  silence.forEach((isSilent, row) => {
    run = isSilent ? run + 1 : 0
    if (run > longest) [longest, to] = [run, row + 1]
  })
  if (longest * HOP_SEC <= HOLE_SEC * much || longest <= silence.length * HALF * much) {
    return undefined
  }
  return { from: to - longest, to }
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
  // Not a tenth of a dB over that, which it would miss again, nor a whole one under it, which it can have.
  const reached = Math.floor(rendered.loudness * 10) / 10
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
