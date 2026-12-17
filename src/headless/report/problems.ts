// What is wrong with a piece, and with any other finished sound. Only what
// would be wrong in anyone's ears is in here. What may be meant is in
// `remarks.ts`.

import { type JsonObject } from '../../core/json'
import { type Duck, MIX, type Way } from '../piece/format'
import { gainOf, HOP_SEC, loudnessOf } from '../piece/series'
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
import { rounded } from './say'
import { type Problem } from './types'
import { longSaid, moveOf } from './uncover'

/** How far under the whole a part is not heard any more, in LU, and from where on it is all the same. */
const SILENT_UNDER = 35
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
  const { document, masking, rendered } = heard
  return masking.parts.flatMap((rows): Wrong[] => {
    const { part } = rows.part
    const parts = [part.name]
    const named = quoted(part.name)
    const bars = barsAtWork(heard, rows).map((bar) => ({
      ...bar,
      // It is missed most where it is made strongest.
      weight: meanOf(rows.made, bar.from, bar.to),
    }))
    if (!rows.sounds) {
      const said = `${named} plays and makes no sound that can be heard`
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
    if (under > SILENT_UNDER) {
      return [
        {
          its: {
            ...{ code: 'silent_part', parts },
            said: `${named} is not heard: it lies ${under < MEASURED_UNDER ? '' : 'more than '}${Math.round(under)} dB under the whole`,
            ...{ measured: rounded(-under), wanted: -SILENT_UNDER },
            ...heardAgain(heard, rows, bars, taken),
          },
          where: softer(SILENT_UNDER),
        },
      ]
    }
    const hardly: Wrong[] =
      under > SILENT_UNDER * NEARLY
        ? [
            {
              its: {
                ...{ code: 'silent_part', parts },
                said: `${named} lies ${rounded(under)} dB under the whole, and from ${SILENT_UNDER} on it is not heard`,
              },
              ...{ where: softer(SILENT_UNDER * NEARLY), near: true },
            },
          ]
        : []
    if (taken < FAR * NEARLY) return hardly
    const by =
      rows.moved < rows.ducked
        ? 'its moves take'
        : `stepping back for ${quoted(part.duck?.by ?? '')} takes`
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

/** What brings back a part that is not heard: its level, what is `taken` by its moves and its ducking, or how the mix moves, whatever takes the most from it. */
function heardAgain(
  heard: HeardPiece,
  rows: PartRows,
  bars: readonly HeardBar[],
  taken: number,
): Pick<Problem, 'try' | 'how'> {
  const { part } = rows.part
  const group = rows.part.within?.group
  const turnedDown = -Math.min(part.level, group?.level ?? 0)
  if (takenByMix(heard, rows) > Math.max(turnedDown, taken)) {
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

/**
 * How much what moves the mix takes from a part, beside what it takes from the
 * whole, in dB. One that plays only where all of it is down lies far under that.
 */
function takenByMix({ measures }: HeardPiece, { power, mixAt }: PartRows): number {
  const under = (mix: PartRows['mixAt']): number => {
    const [whole, own] = [measures.power, power].map((all) =>
      loudnessOf(Float64Array.from(all, (each, row) => each / mix(row) ** 2)),
    )
    return Math.min(MEASURED_UNDER, whole - own)
  }
  return under(() => 1) - under(mixAt)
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
  if (!part.duck) return { how: 'Give it a higher level, or another sound' }
  const { by, note } = part.duck
  const drums = rendered.prepared.piece.parts.find(({ name }) => name === by)?.sound.drums ?? {}
  const voice = Object.keys(drums).find((name) => drums[name] === note)
  return {
    try: { parts: { [part.name]: { duck: { by, ...(voice && { voice }), ...GENTLE } } } },
  }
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
  { masking, rendered: { prepared, loudness } }: HeardPiece,
  { place: { section }, from, to }: Hole,
): string[] {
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
    const isHeard = (): boolean => loudnessOf(its) > loudness - SILENT_UNDER
    const takers: string[] = []
    for (const { name, left } of moved) {
      if (isHeard()) break
      takers.push(name)
      its = its.map((each, row) => each / left[row])
    }
    return isHeard() ? takers : []
  })
}

/** What answers it otherwise: the piece without it at the times when it is silent, or something to play. */
function leftOut(
  { rendered: { prepared } }: HeardPiece,
  name: string,
  holes: readonly Hole[],
): Pick<Problem, 'try' | 'how'> {
  const silent = new Set(holes.map(({ place }) => place))
  const left = prepared.timeline.places.filter((place) => !silent.has(place))
  if (left.length === 0) return { how: 'Give it something to play' }
  // It can be heard at another time.
  const isHeard = left.some(({ section }) => section.name === name)
  const [out, or] = isHeard
    ? ['Leave it out there', 'or let something be heard in it']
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
