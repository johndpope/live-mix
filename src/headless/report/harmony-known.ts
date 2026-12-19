// Tones that are known before anything is rendered: as they were read of a
// recording, or as a key sounds that was struck for it. They stand where those
// of a finished piece do, so one set of rules holds for both.

import { type PatchDevice, patchDeviceParams } from '../../core/devices/patch'
import { valueAt, valueOver } from '../piece/lanes'
import { balance, drumsOf, levelInGroup } from '../piece/levels'
import { type PreparedPiece } from '../piece/prepare'
import { dbOf, HOP_SEC } from '../piece/series'
import { STOCK_DEVICES } from '../piece/sounds'
import { type Sheet, type SheetPart } from '../sheet'
import { goesOver, goingRound, isStruck, levelOver } from './harmony-parts'
import { type PartHeard } from './harmony-scene'
import { type InstrumentHeard, type KeyGiven, keysOf, soundingFor } from './harmony-struck'
import { type AddedNote, type AddedTone, type HeardTone, TONE_FRAME } from './tones'
import { JUDGED } from './tones-course'
import { hzOf, maxOf, mean, powerOf, toEven } from './tones-figures'
import { dampedAt } from './tones-given'

/** A tone of which nothing is known but where it lies and how loud it is. */
export interface KnownNote {
  readonly atSec: number
  readonly durSec: number
  /** A MIDI note with its fraction. */
  readonly note: number
  /** How loud it is thought to be, in dB. */
  readonly level: number
  /** Whether its pitch is known well enough to be held against another. */
  readonly isKnown?: boolean
}

/** No partial of it is known, and every one that is asked for would be its own. */
const PARTIALS = new Float32Array(JUDGED).fill(NaN)
const SHARE = new Float32Array(JUDGED).fill(1)

/** A tone as if it had been heard: as loud from its start to its end. */
export function toneOf({ atSec, durSec, note, level, isKnown = true }: KnownNote): HeardTone {
  const from = Math.max(0, toEven(atSec / TONE_FRAME))
  const to = Math.max(from + 1, toEven((atSec + durSec) / TONE_FRAME))
  return {
    ...{ from, to, note, born: from, level: new Float32Array(to - from).fill(level) },
    ...{ wide: 0, roams: 0, borneOut: JUDGED, share: SHARE },
    ...{ partials: PARTIALS, partialsBeside: PARTIALS },
    ...{ isSure: true, isBell: false, isKnown, echo: 0, lost: 0 },
  }
}

/** A part whose tones are known, over so many frames of its piece. */
export function partOfKnown(
  name: string,
  tones: readonly HeardTone[],
  frames: number,
  struck = false,
): PartHeard {
  const power = new Float32Array(frames)
  for (const { from, level } of tones) addAt(power, from, level.map(powerOf))
  return { name, struck, tones, power, adds: [], added: [], lean: 0 }
}

function addAt(power: Float32Array, from: number, row: Float32Array): void {
  const count = Math.min(row.length, power.length - from)
  for (let i = 0; i < count; i += 1) power[from + i] += row[i]
}

// --- A piece before it is rendered --------------------------------------------------------

/** What was read counts from so sure on, and its pitch is held against others from so sure on. What is less sure is a guess. */
const SURE = { told: 0.5, tuned: 0.7 } as const
const FRAMES_IN_HOP = Math.round(HOP_SEC / TONE_FRAME)

/**
 * Every part of a piece as it will sound, as far as that is known, and as loud
 * as its role, its moves and the mix have it: what is played by keys as they
 * were `heard`, for as long as a pedal has them ring, and what was read of a
 * recording as the sheet has it, less what an equaliser cuts off below.
 */
export function partsKnown(
  prepared: PreparedPiece,
  sheet: Sheet,
  heard: ReadonlyMap<string, InstrumentHeard>,
): PartHeard[] {
  const { timeline, groups } = prepared
  const frames = Math.ceil(timeline.seconds / TONE_FRAME)
  const end = timeline.loop ? timeline.seconds : Infinity
  const known = prepared.parts.flatMap(({ played }) => {
    const its = sheet.parts.find(({ name }) => name === played.part.name)
    if (!its) return []
    // Its keys are struck through its effects, and its recording was read by itself.
    const left = leftBy(prepared, played.part.name, [null, ...played.part.effects])
    const read = readOf(its).flatMap((note) => goingRound(note, end))
    const tones = read.map((note) => cutOff(toneOf(note), left))
    const part = partOfKnown(its.name, tones, frames, isStruck(played))
    const keys = keysOf(played, timeline).flatMap((key) => goingRound(key, end))
    const swell = { base: 1, points: played.swell ?? [] }
    const sounding = playedBy(part, heard.get(its.name), keys)
    const swelled = turnedUp(sounding, (sec) => valueAt(swell, sec))
    return [{ played, part: { ...swelled, ...(goesOver(played) && { goesOver: true }) } }]
  })
  const gains = balance(
    known.map(({ played, part: { power } }) => ({
      ...{ role: played.part.role, level: levelInGroup(played.part, groups) },
      // No sample of it is known yet. It is at least as high as a sine of the power it has at its loudest.
      ...{ peak: Math.sqrt(2 * maxOf(power)), drums: drumsOf(played) },
      power: Float64Array.from({ length: Math.ceil(frames / FRAMES_IN_HOP) }, (_, hop) =>
        mean(power, hop * FRAMES_IN_HOP, Math.min(frames, (hop + 1) * FRAMES_IN_HOP)),
      ),
    })),
  )
  const played = known.map((each) => each.played)
  return known.map(({ played: { part: its }, part }, i) => {
    const levelAt = levelOver(prepared, its, played, timeline.seconds)
    const up = turnedUp(part, (sec) => gains[i] * levelAt(sec))
    const group = groups.find(({ name }) => name === its.group)
    if (!group) return up
    const left = leftBy(prepared, group.name, group.effects)
    return { ...up, tones: up.tones.map((tone) => cutOff(tone, left)) }
  })
}

/** The equalisers with a low cut, and how steep that is: its slope is so many times 3 dB an octave. */
const LOW_CUTS: ReadonlyMap<string, number> = new Map([
  ['parametric-eq', 4],
  ['ambient-eq', 8],
])

/** What is left of a frequency at a second, as a share of its power. */
type Left = (hz: number, sec: number) => number

/**
 * What the low cuts among the devices of a part or a group leave. A loop whose
 * lows are cut off, so that a bass can play there, has no bass of its own. What
 * other effects make of a sound shows once it is rendered.
 */
function leftBy(
  { courses, timeline }: PreparedPiece,
  of: string,
  devices: readonly (PatchDevice | null)[],
): Left | undefined {
  const lapSec = timeline.loop ? timeline.seconds : undefined
  const cuts = devices.flatMap((device, index): Left[] => {
    const steep = device && LOW_CUTS.get(device.deviceId)
    const descriptor = device && STOCK_DEVICES.describe(device.deviceId)
    if (!steep || !descriptor || device.bypass) return []
    const { lowCut } = patchDeviceParams(descriptor, device)
    const target = { kind: 'control', of, device: index, control: 'lowCut' } as const
    const cutAt = valueOver(courses, target, lowCut, lapSec)
    return [(hz, sec) => 1 / (1 + (cutAt(sec) / hz) ** steep)]
  })
  if (cuts.length === 0) return undefined
  return (hz, sec) => cuts.reduce((left, cut) => left * cut(hz, sec), 1)
}

/** A tone with what is left of it: of all its partials, or of the lowest where none is known. */
function cutOff(tone: HeardTone, left: Left | undefined): HeardTone {
  if (!left) return tone
  const first = hzOf(tone.note)
  const all = Array.from(tone.partials, (level, i) => ({
    power: powerOf(level),
    hz: (i + 1) * first,
  }))
  const known = all.filter(({ power }) => power > 0)
  const some = known.length > 0 ? known : [{ power: 1, hz: first }]
  const sum = some.reduce((total, { power }) => total + power, 0)
  const lostAt = (sec: number): number =>
    dbOf(Math.sqrt(some.reduce((total, { power, hz }) => total + power * left(hz, sec), 0) / sum))
  const begins = tone.from * TONE_FRAME
  const lostOf = tone.partials.map((_, i) => dbOf(Math.sqrt(left((i + 1) * first, begins))))
  return {
    ...tone,
    level: tone.level.map((level, n) => level + lostAt(begins + n * TONE_FRAME)),
    partials: tone.partials.map((level, i) => level + lostOf[i]),
    partialsBeside: tone.partialsBeside.map((level, i) => level + lostOf[i] - lostAt(begins)),
  }
}

/** A part so many times as loud at each second of the piece. */
function turnedUp(part: PartHeard, by: (sec: number) => number): PartHeard {
  const up = Float32Array.from(part.power, (_, n) => dbOf(by(n * TONE_FRAME)))
  const upAt = (frame: number): number => up[Math.min(frame, up.length - 1)]
  const tones = part.tones.map((tone) => ({
    ...tone,
    level: tone.level.map((level, n) => level + upAt(tone.from + n)),
    partials: tone.partials.map((level) => level + upAt(tone.from)),
  }))
  return { ...part, tones, power: part.power.map((each, n) => each * powerOf(up[n])) }
}

/** A part with what its instrument sounds for the keys it is given. Which notes one makes of its own is not known. */
function playedBy(
  part: PartHeard,
  instrument: InstrumentHeard | undefined,
  keys: readonly KeyGiven[],
): PartHeard {
  if (!instrument || instrument.isFree) return part
  const sounding = keys.map((key) => soundingFor(instrument, key))
  for (const { from, power } of sounding) addAt(part.power, from, power)
  const { adds } = instrument
  return {
    ...{ ...part, adds, added: addedTo(keys, adds) },
    tones: [...part.tones, ...sounding.flatMap(({ tones }) => tones)],
  }
}

/** Every place where a tone sounds that an instrument adds to a key, or sounds in its place. */
const addedTo = (keys: readonly KeyGiven[], adds: readonly AddedTone[]): AddedNote[] =>
  adds.flatMap(({ what, by }) =>
    what === 'octave'
      ? []
      : keys.map((given): AddedNote => {
          const { atSec, note: key } = given
          return { atSec, durSec: dampedAt(given) - atSec, note: key + by, key, what }
        }),
  )

/** The notes that were read of a part and are no guess. What a chord has only by its name may not be there at all. */
const readOf = ({ notes }: SheetPart): KnownNote[] =>
  notes
    .filter(({ sure, from }) => from.is === 'read' && sure >= SURE.told)
    .map(({ atSec, durSec, note, strength, sure }) => ({
      ...{ atSec, durSec, note, level: 2 * dbOf(strength), isKnown: sure >= SURE.tuned },
    }))
