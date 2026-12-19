// A kick and a bass that are struck together. Each is a wave down low, and the
// two add to each other or take from each other, by where each stands in its
// wave. A hand does not strike them twice alike, and a bass that still sounds
// goes on with the wave it had. So the same beat of bars with the same notes
// can be stronger down there in one bar and weaker in another, which nobody
// wrote. Bars that differ for another reason are not held against each other:
// those with other notes or strengths, those in which something of the two has
// moved or was only just switched, and those with a third part that is strong
// down there as well.

import { patchDeviceParams } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import { bandsOf } from '../piece/bands'
import { MIX, type PiecePart } from '../piece/format'
import { dynamicsOf, isOfNames, type Path, valueAt } from '../piece/lanes'
import { type PreparedPiece } from '../piece/prepare'
import { HOP_SEC } from '../piece/series'
import { STOCK_DEVICES } from '../piece/sounds'
import { strikesOf } from '../piece/strikes'
import { quoted } from '../say'
import { type HeardPiece } from './heard'
import { decibels, holdsTheLowEnd, low, LOW_END, spreadOf, traceIn } from './low-end'
import { roleOfDrum } from './machine'
import { type NearlyWrong, placeOf, tenthFrom } from './moments'
import { type PartRows } from './rows'
import { rounded } from './say'

/** From here on it is told, in dB. Finished pieces that are as loose as usual stay under it. */
const APART = 4
/** So much of a trace is as good as silence. */
const NOTHING = 0.01
/** With more than this share of what the two have down there a third part could be what differs. */
const A_THIRD_PART = 0.1
/** The basses of the bank that begin their wave anew from silence, and go on with it where anything is left of the note before. */
const FROM_SILENCE: readonly string[] = ['sub-bass', 'fm-bass', 'acid-bass']
/** With a release this short nothing is left after so long a rest, both in seconds. After 0.1 there still is. */
const SHORT = 0.05
const REST = 0.12
/** The one whose waves run on through every rest, and by how much it steps back for the two to be half as far apart, in dB. */
const RUNS_ON = 'ladder-bass'
const STEPS_BACK = 9

/**
 * For how long a setting of names can still be heard to change after it was
 * switched, in seconds: the slowest record takes this long to stop.
 */
const SETTLED_SEC = 6

/** A beat that a kick and a bass strike together. */
interface Together {
  /** The beat of the piece it is written on. */
  readonly beat: number
  /** When the first of the two is struck. */
  readonly atSec: number
  /** What another beat has to share with it to be held against it. */
  readonly like: string
  /** How long the bass rests before it, in seconds. */
  readonly restSec: number
}

/** Where a kick and a bass that are written alike are not as strong together each time. */
export function unevenLows(heard: HeardPiece): NearlyWrong[] {
  // Who performs a part strikes no two of its notes alike, and that is asked for.
  const parts = heard.masking.parts.filter(({ part: { part } }) => !part.performing)
  const basses = parts.filter(holdsTheLowEnd)
  const kicks = parts.filter(({ part: { part } }) => isKickOf(part) !== undefined)
  return basses.flatMap((bass) =>
    kicks.filter((kick) => kick !== bass).flatMap((kick) => furthestApart(heard, kick, bass)),
  )
}

/** The beat on which the two are furthest apart from one bar to another, where that is far enough to be told. */
function furthestApart(heard: HeardPiece, kick: PartRows, bass: PartRows): NearlyWrong[] {
  const { prepared, audio } = heard.rendered
  const [drums, its] = [kick.part.part, bass.part.part]
  const seconds = audio.channels[0].length / audio.sampleRate
  const beats = strokesTogether(prepared, drums, its).filter(
    ({ atSec }) => atSec + HOP_SEC <= seconds && isOfThemAlone(heard, [kick, bass], atSec),
  )
  const trace = traceIn(heard)
  const alike = new Map<string, Together[]>()
  for (const beat of beats) alike.set(beat.like, [...(alike.get(beat.like) ?? []), beat])
  const [found] = [...alike.values()]
    .filter(({ length }) => length > 1)
    .map((all) => {
      const each = all.map((beat) => ({ ...beat, power: lowsFrom(audio, beat.atSec) }))
      each.sort((a, b) => a.power - b.power)
      const [weakest, strongest] = [each[0], each[each.length - 1]]
      // Two that take all of each other leave nothing, and nothing is endlessly far from something.
      const least = Math.max(weakest.power, trace * NOTHING)
      return { weakest, strongest, over: strongest.power > trace ? strongest.power / least : 1 }
    })
    .sort((a, b) => b.over - a.over)
  if (!found || decibels(found.over) <= APART) return []
  const { weakest, strongest, over } = found
  const still = holdsStill(drums, its, weakest.restSec)
  if (still === undefined) return []

  const { timeline } = prepared
  const [soft, loud] = [weakest, strongest].map(({ beat }) => timeline.barAt(beat))
  const parts = [drums.name, its.name]
  const said = `${parts.map(quoted).join(' and ')} strike beat ${rounded(soft.beat, 2)} together in bars with the same notes, and under ${LOW_END} Hz that is ${rounded(decibels(over))} dB stronger in bar ${loud.bar} than in bar ${soft.bar}. ${still}`
  const where = [weakest, strongest].map(({ atSec, beat }, n) => ({
    ...tenthFrom(atSec, seconds, 1 / (n + 1)),
    beat,
  }))
  return [{ its: { code: 'crowded_low_end', said, parts }, where, near: true }]
}

/** Every beat that both of them strike, with what makes it like another. */
function strokesTogether(prepared: PreparedPiece, kick: PiecePart, bass: PiecePart): Together[] {
  const { piece, timeline } = prepared
  const isKick = isKickOf(kick) ?? (() => false)
  const standsAt = stands(prepared, [kick, bass])
  const { fadeIn, fadeOut } = piece.mix
  /** All that the two play in each bar, as it is written. */
  const written = new Map<number, string[]>()
  const [drums, its] = [kick, bass].map((part) =>
    strikesOf(piece, part, timeline)
      .flatMap(({ strikes }) => strikes)
      .map(({ note, of }) => {
        const { bar, beat } = timeline.barAt(note.beat)
        const says = [beat, of.note, of.velocity, of.beats].map(short)
        written.set(bar, [...(written.get(bar) ?? []), `${quoted(part.name)} ${says.join()}`])
        return { ...note, bar, inBar: short(beat) }
      })
      .sort((a, b) => a.beat - b.beat),
  )
  const kicks = new Map(
    drums.flatMap((stroke) => (isKick(stroke.note) ? [[short(stroke.beat), stroke] as const] : [])),
  )
  return its.flatMap((stroke, n): Together[] => {
    const { beat, bar, inBar, atSec } = stroke
    const kicked = kicks.get(short(beat))
    if (!kicked || beat < fadeIn || beat >= timeline.beats - fadeOut) return []
    /** The note of the bass before this one, whose sound can go on into it. */
    const last = its.at(n - 1)
    const like = [
      ...[placeOf(beat, timeline)?.section.name, inBar, ...(written.get(bar) ?? []).sort()],
      ...(n > 0 && last ? [last.note, short(beat - last.beat)] : []),
      ...standsAt(timeline.secondsAt(beat)),
    ]
    return [
      {
        ...{ beat, atSec: Math.min(atSec, kicked.atSec), like: JSON.stringify(like) },
        restSec: n > 0 && last ? atSec - last.atSec - last.durSec : Infinity,
      },
    ]
  })
}

/**
 * Where all that moves one of these parts, its group or the mix stands at a
 * second. Of a setting of names it is also how long ago it was switched: a
 * record that has just been stopped is still heard, and later it is not.
 */
function stands(
  { piece, timeline, courses }: PreparedPiece,
  parts: readonly PiecePart[],
): (sec: number) => number[] {
  const names = new Set([MIX, ...parts.flatMap(({ name, group }) => [name, group ?? name])])
  const moved = courses.filter(({ target }) => names.has(target.of))
  const all = [
    ...moved,
    ...parts.map(({ name }) => ({ base: 1, points: dynamicsOf(name, timeline, piece) })),
  ]
  const ofNames = moved.filter(({ target }) => isOfNames(target, piece, STOCK_DEVICES))
  return (sec) => [
    ...all.map((course) => Number(valueAt(course, sec).toPrecision(2))),
    ...ofNames.map((course) => short(sinceSwitched(course, sec))),
  ]
}

/** How long before a second a path last came to another value, in seconds, and `SETTLED_SEC` from then on. */
function sinceSwitched({ points }: Path, sec: number): number {
  const switched = points.filter(
    ({ timeSec, value }, n) => timeSec <= sec && n > 0 && points[n - 1].value !== value,
  )
  const last = switched.at(-1)
  return Math.min(SETTLED_SEC, last ? sec - last.timeSec : Infinity)
}

/** Whether a note of a part is its kick. Nothing for a part that has none. */
function isKickOf({ role, sound: { drums } }: PiecePart): ((note: number) => boolean) | undefined {
  if (!drums) return role === 'kick' ? () => true : undefined
  const kicks = Object.keys(drums).filter((name) => roleOfDrum(name) === 'kick')
  return kicks.length > 0 ? (note) => kicks.some((name) => drums[name] === note) : undefined
}

/** Whether nobody but these two is strong down there from a second on. */
function isOfThemAlone({ masking }: HeardPiece, two: readonly PartRows[], atSec: number): boolean {
  const from = Math.floor(atSec / HOP_SEC)
  const [own, others] = [true, false].map((isOwn) =>
    masking.parts
      .filter((rows) => two.includes(rows) === isOwn)
      .reduce(
        // What an effect over the whole gives back later is down there too.
        (sum, { bands, inAll = bands }) => sum + low(spreadOf(inAll, [{ from, to: from + 2 }])),
        0,
      ),
  )
  return others <= own * A_THIRD_PART
}

/** What a sound has down there in the tenth of a second from a second on: a kick is at its strongest in it. */
function lowsFrom({ channels, sampleRate }: PlanarAudio, atSec: number): number {
  const [from, frames] = [atSec, HOP_SEC].map((sec) => Math.round(sec * sampleRate))
  const cut = channels.map((all) => all.subarray(from, from + frames))
  return low([...bandsOf({ channels: cut, sampleRate })])
}

/** What can be written for the two to meet alike each time. Nothing where all of that is there. */
function holdsStill(kick: PiecePart, bass: PiecePart, restSec: number): string | undefined {
  const its = quoted(bass.name)
  const { plays } = bass.sound
  const instrument = plays.kind === 'instrument' ? plays.patch.instrument : undefined
  if (instrument?.deviceId === RUNS_ON) {
    const { by, down } = bass.duck ?? { by: [], down: 0 }
    if (down >= STEPS_BACK && by.some(({ part }) => part === kick.name)) return undefined
    return `The waves of ${its} run on from note to note, so what can make it less is "duck": {"by": ${quoted(kick.name)}, "down": ${STEPS_BACK}} on ${its}`
  }
  const loose = [kick, bass].filter(
    ({ feel: { loose, touch, shape } }) => loose + touch + shape > 0,
  )
  const on = loose.length > 1 ? 'both' : quoted(loose.at(0)?.name ?? '')
  const all = loose.length > 0 ? [`"feel": {"loose": 0, "touch": 0, "shape": 0} on ${on}`] : []
  const descriptor = instrument && STOCK_DEVICES.describe(instrument.deviceId)
  if (descriptor && FROM_SILENCE.includes(descriptor.id)) {
    const { release = 0 } = patchDeviceParams(descriptor, instrument)
    const rest = `a rest of ${REST} seconds before that note`
    if (release > SHORT) all.push(`"params": {"release": ${SHORT}} on ${its} with ${rest}`)
    else if (restSec < REST - 1e-3) all.push(`${rest} on ${its}`)
  }
  return all.length > 0 ? `What can hold it still is ${all.join(', and ')}` : undefined
}

const short = (value: number): number => Math.round(value * 1000) / 1000
