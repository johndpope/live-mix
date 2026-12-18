// Tones that the tests of the tone check make for themselves. Of each is known
// how high it is, how loud, how long, and of which partials it is made, so what
// is read of them can be reckoned with.

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { issueLine } from '../issues'
import { readChords, readKey } from '../music'
import { changePiece } from '../piece/change'
import { checkPiece } from '../piece/check'
import { type PartSound, type Section } from '../piece/format'
import { perform, type PlayedPart } from '../piece/perform'
import { Timeline } from '../piece/timeline'
import { partOfKnown, toneOf } from '../report/harmony-known'
import { faultsIn } from '../report/harmony-rules'
import { type Fault } from '../report/harmony-rubs'
import { type PartHeard, Scene } from '../report/harmony-scene'
import { harmonyTold } from '../report/harmony-told'
import { type Spot, withTimes } from '../report/moments'
import { slipsIn } from '../report/remarks'
import { toldIn } from '../report/told'
import { type GivenNote, hearTones, type PartTones, TONE_FRAME, TONES_RATE } from '../report/tones'
import { type Problem, type Remark } from '../report/types'
import { finderOf, STRICT } from './piece-support'

/** How long a beat of these sounds is, in seconds. */
export const BEAT = 0.5

export interface MadeOf {
  /** The amplitude of its first partial. */
  readonly gain?: number
  /** How many dB it dies away in a second. */
  readonly dies?: number
  /** How many partials it has, each softer by its number, or which ones, all of them as loud. */
  readonly partials?: number | readonly number[]
  /** How far it swings, seven times a second, in half steps. */
  readonly swings?: number
  /** The note it slides to, and over how many beats, once half of it has gone by. */
  readonly slides?: readonly [note: number, beats: number]
}

/** A tone: its note with its fraction, the beat it begins on and how many beats it is held. */
export type MadeTone = readonly [note: number, beat: number, beats: number, of?: MadeOf]

const hz = (note: number): number => 440 * 2 ** ((note - 69) / 12)

/** Where a tone is at a moment of itself, in seconds of `lasts`. */
function noteAt(note: number, { swings = 0, slides }: MadeOf, sec: number, lasts: number): number {
  const waves = note + swings * Math.sin(2 * Math.PI * 7 * sec)
  if (!slides) return waves
  const [to, beats] = slides
  const gone = (sec - lasts / 2) / (beats * BEAT) + 0.5
  return waves + (to - note) * Math.min(1, Math.max(0, gone))
}

/**
 * Both sides of a sound of so many beats with these tones in it. Each comes in
 * over 10 ms and is let go over 60. `turned` puts the right side in opposite
 * phase.
 */
export function soundOf(
  tones: readonly MadeTone[],
  { beats = 16, turned = false, rate = TONES_RATE } = {},
): Float32Array[] {
  const left = new Float32Array(Math.round(beats * BEAT * rate))
  for (const [note, beat, long, of = {}] of tones) {
    const { gain = 0.1, dies = 0, partials = 7 } = of
    const from = Math.round(beat * BEAT * rate)
    const held = Math.round(long * BEAT * rate)
    const [comes, goes] = [0.01 * rate, 0.06 * rate]
    const each = (
      typeof partials === 'number'
        ? Array.from({ length: partials }, (_, n) => [n + 1, gain / (n + 1)] as const)
        : partials.map((partial) => [partial, gain] as const)
    ).filter(([partial]) => partial * hz(note) < 0.45 * rate)
    let turns = 0
    for (let n = 0; n < held + goes && from + n < left.length; n += 1) {
      const sec = n / rate
      const shape = Math.min(1, n / comes) * (n < held ? 1 : 1 - (n - held) / goes)
      const level = shape * 10 ** ((-dies * sec) / 20)
      for (const [partial, loud] of each) {
        left[from + n] += loud * level * Math.sin(2 * Math.PI * partial * turns)
      }
      turns += hz(noteAt(note, of, sec, long * BEAT)) / rate
    }
  }
  return [left, turned ? left.map((value) => -value) : left.slice()]
}

/** Strokes of plain noise on these beats, each dying away in a tenth of a second. */
export function noiseOn(beats: readonly number[], { long = 16, gain = 0.3 } = {}): Float32Array[] {
  const random = seededRandom(1, 'the strokes of a test')
  const side = new Float32Array(Math.round(long * BEAT * TONES_RATE))
  for (const beat of beats) {
    const from = Math.round(beat * BEAT * TONES_RATE)
    for (let n = 0; n < 0.3 * TONES_RATE && from + n < side.length; n += 1) {
      side[from + n] += gain * (2 * random() - 1) * 0.001 ** (n / (0.1 * TONES_RATE))
    }
  }
  return [side, side.slice()]
}

/** These tones as notes that a part is given. */
export const givenOf = (tones: readonly MadeTone[]): GivenNote[] =>
  tones.map(([note, beat, beats]) => ({ atSec: beat * BEAT, durSec: beats * BEAT, note }))

/** What is heard in tones: `by` the notes that were given for them, or by ear alone. */
export const heardIn = (
  tones: readonly MadeTone[],
  by: readonly MadeTone[] | 'ear',
  struck = false,
): PartTones =>
  hearTones({
    sides: soundOf(tones),
    ...(by === 'ear' ? {} : { notes: givenOf(by) }),
    ...(struck && { struck }),
  })

// --- Pieces -------------------------------------------------------------------------

/** The time and the chords that a test's tones stand in: one section `A`, its chords as a document writes them. */
export function timeOf(
  chords: string,
  { bars = 4, tempo = [120, 120] as readonly [number, number], key = '', loop = false } = {},
): Timeline {
  const shape = { bars, beatsPerBar: 4 }
  const read = key === '' ? undefined : readKey(key)
  const section: Section = {
    ...{ name: 'A', ...shape, pickup: 0, tempo, lines: new Map(), moves: [] },
    ...{ chords: chords === '' ? [] : readChords(chords, shape).value },
    ...(read && { key: read }),
  }
  return new Timeline([section], loop)
}

/** The tones of a line, one after the other from a beat on: each with its length in beats. */
export const lineFrom = (
  start: number,
  ...notes: readonly (readonly [note: number, beats: number])[]
): MadeTone[] => {
  let beat = start
  return notes.map(([note, beats]) => {
    beat += beats
    return [note, beat - beats, beats]
  })
}

/** A part whose sound was heard. */
export const partHeard = (
  name: string,
  tones: readonly MadeTone[],
  by: readonly MadeTone[] | 'ear' = tones,
  struck = false,
): PartHeard => ({ name, struck, ...heardIn(tones, by, struck) })

/** A part whose tones are known: each as loud as its `gain` from start to end, in beats of `timeline`. */
export function partKnown(
  name: string,
  tones: readonly MadeTone[],
  timeline: Timeline,
  struck = false,
): PartHeard {
  const known = tones.map(([note, beat, beats, { gain = 0.1 } = {}]) => {
    const atSec = timeline.secondsAt(beat)
    const durSec = timeline.secondsAt(beat + beats) - atSec
    return toneOf({ atSec, durSec, note, level: 20 * Math.log10(gain) })
  })
  return partOfKnown(name, known, Math.ceil(timeline.seconds / TONE_FRAME), struck)
}

/** The same for a part whose notes are written: each tone is the one of its key. */
export function partWritten(
  name: string,
  tones: readonly MadeTone[],
  timeline: Timeline,
): PartHeard {
  const part = partKnown(name, tones, timeline)
  return { ...part, tones: part.tones.map((tone) => ({ ...tone, key: tone.note, down: tone.to })) }
}

/** The nearest quarter of a beat: what is heard is a little later there than what is written. */
const quarter = (value: number): number => Math.round(value * 4) / 4

/** Parts as they are told of: `clash 76.0 65.0 at 8`, with why it is meant or what makes it special. */
export function partsTold(parts: readonly PartHeard[], timeline: Timeline): string[] {
  const scene = new Scene(parts, timeline)
  const { faults, leans } = faultsIn(scene)
  const said = ({ kind, one, other, from, meant, because }: Fault): string =>
    [
      ...[meant ? 'meant' : kind, one.note.toFixed(1), ...(other ? [other.note.toFixed(1)] : [])],
      `at ${quarter(scene.beatAt(from))}`,
      ...(meant ? [meant] : because ? [because] : []),
    ].join(' ')
  return [
    ...faults.map(said),
    ...leans.map(({ part, by, meant }) => `${meant ? 'meant ' : ''}${part} ${by.toFixed(2)}`),
  ]
}
/** Those of them that are faults. */
export const faultsOf = (parts: readonly PartHeard[], timeline: Timeline): string[] =>
  partsTold(parts, timeline).filter((each) => !each.startsWith('meant'))

/** An instrument that plays recordings, `my-strings`, with its controls set so. */
export const sampled = (params: Readonly<Record<string, number>> = {}): PartSound => ({
  ...{ id: 'my-strings', name: 'My strings', role: 'pluck' },
  plays: {
    kind: 'instrument',
    patch: {
      ...{ id: 'my-strings', name: 'My strings', category: 'pluck', description: '' },
      ...{ instrument: { deviceId: 'sampler', params }, effects: [] },
    },
  },
})

/** What is told of two parts whose tones are given. */
export const between = (
  one: readonly MadeTone[],
  other: readonly MadeTone[],
  timeline: Timeline,
): string[] =>
  partsTold([partKnown('one', one, timeline), partKnown('other', other, timeline)], timeline)

export interface Told {
  /** The document as it is kept, which a change is a change to. */
  readonly document: JsonObject
  /** What a report has of it, with the worst times of each. */
  readonly problems: readonly Problem[]
  readonly remarks: readonly Remark[]
  /** What the notes alone are told of besides. */
  readonly slips: readonly Remark[]
  /** Every place of each of those problems, the worst first. */
  readonly places: readonly (readonly Spot[])[]
}

/**
 * What is told of the tones of a document. Each part sounds as it is written,
 * every note 20 dB under full scale, but for those that `heard` has: there it
 * is what was heard of them.
 */
export async function toldOf(
  written: JsonObject,
  heard: Readonly<Record<string, readonly MadeTone[] | PartHeard>> = {},
  ...sounds: readonly PartSound[]
): Promise<Told> {
  const { piece, document, issues } = await checkPiece(
    { title: 'A test', tempo: 120, feel: STRICT, ...written },
    { finder: finderOf(...sounds) },
  )
  if (!piece || !document) throw new Error(issues.map(issueLine).join('\n'))
  const timeline = new Timeline(piece.form, piece.loop)
  const played = perform(piece, timeline)
  const frames = Math.ceil(timeline.seconds / TONE_FRAME)
  const asWritten = ({ part: { name }, notes, held }: PlayedPart): PartHeard => {
    const tones = [...notes, ...held].map((each) => {
      const tone = toneOf({ ...each, level: -20 })
      return { ...tone, key: each.note, down: tone.to }
    })
    return partOfKnown(name, tones, frames)
  }
  const parts = played.map((part): PartHeard => {
    const { name } = part.part
    if (!Object.hasOwn(heard, name)) return asWritten(part)
    const tones = heard[name]
    return 'name' in tones ? tones : partKnown(name, tones, timeline)
  })
  const scene = new Scene(parts, timeline)
  const telling = { scene, parts, piece, played, document, ...faultsIn(scene) }
  const { problems, remarks, told } = harmonyTold(telling)
  return {
    document,
    problems: problems.map((each) => withTimes(each, timeline)),
    remarks: remarks.map((each) => withTimes(each, timeline)),
    slips: slipsIn(played, timeline, toldIn(told)).map(({ its }) => its),
    places: problems.map(({ where }) => where),
  }
}

/** Parts for a piece in which it does not matter what they are. */
const PARTS: JsonObject = {
  keys: { sound: 'tine-piano' },
  voice: { sound: 'flute' },
  bass: { sound: 'string-bass' },
}

/** One section `A` of some bars, in which some of these parts play. */
export const section = (chords: string, play: JsonObject, more: JsonObject = {}): JsonObject => {
  const parts = Object.fromEntries(Object.keys(play).map((name) => [name, PARTS[name] ?? {}]))
  const bars = chords.split('|').length
  return { parts, sections: { A: { bars, chords, play } }, ...more }
}

/** What is told, each by its code and the part that has to give way. */
export const codes = ({ problems }: Told): string[] =>
  problems.map(({ code, parts = [] }) => `${code} ${parts[0]}`)

/** The document with the change of a problem in it. */
export const changed = ({ document }: Told, { try: change }: Problem): JsonObject => {
  if (!change) throw new Error('no change is named')
  const { document: next, issues } = changePiece(document, change)
  if (issues.length > 0) throw new Error(issues.map(issueLine).join('\n'))
  return next
}
