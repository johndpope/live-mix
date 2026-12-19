// What the kick of a kit rings on where a move changes its kit. The bass and
// the key of a piece are laid out by that note. Another character of the kit
// has another one, and the first stroke after the change can still have the
// one that the part is written with. Nothing in what is written shows either.
// So the note of a stroke is measured once its fall is over, which takes a tenth
// of a second: of each one where a move goes on, and of the first two of a
// section where a move only sets something as that begins.

import { type PlanarAudio } from '../../core/render/encode'
import { pitchName, usesFlats } from '../music'
import { type Move } from '../piece/format'
import { type PlayedPart } from '../piece/perform'
import { type RenderedPiece } from '../piece/render'
import { STOCK_DEVICES } from '../piece/sounds'
import { type PlacedSection } from '../piece/timeline'
import { type HeardPiece } from './heard'
import { ownSound, roomFor } from './own-sound'
import { type PartRows } from './rows'
import { Spectrum } from './spectrum'
import { type PartReport } from './types'

/** The note of a stroke is measured from so many seconds after it on, for so long or up to the next one that is strong down there. In less than the least of it no note can be told. */
const AFTER_SEC = 0.1
const MOST_SEC = 0.3
const LEAST_SEC = 0.12
/** The drums of a kit that ring as low as that, or whose blow lies there: in the middle of a kick it would be taken for a note. */
const LOW_DRUM = /kick|sub|snare|tom|conga/
/** What is written at one moment can be played so many seconds apart. */
const AS_ONE_SEC = 0.05
/** A kick rings somewhere in here, in Hz, however it is tuned. On a key that lies an octave higher it can ring an octave higher. */
const LOWEST = 20
const HIGHEST = 190
/** No drum of a kit lies under its kick. What is struck with it, a tom or a hand drum, can be stronger, by so much as a power. */
const STRONGER = 100
/** For notes that low the mean of so many frames is enough. So many of those means are looked at in one go, a stroke with silence around it: a half step down there is 2 Hz. */
const MEAN_OF = 16
const LOOK = 2 ** 11
/** A kit has each of its drums once in every octave. */
const OCTAVE = 12

/**
 * For each part, by its number, what its kick rings on in each section, where a
 * move takes the kick to another note or its kit to another character. A
 * section that is not the same each time it is played is in there more than once.
 */
export const kicksIn = (heard: HeardPiece): (PartReport['kick'] | undefined)[] =>
  heard.masking.parts.map((rows) => {
    const { piece } = heard.rendered.prepared
    const { moves, form } = piece
    const moved = movesOf(rows.part, [...moves, ...form.flatMap((section) => section.moves)])
    const strokes = strokesOf(rows.part)
    if (moved.length === 0 || strokes.length === 0) return undefined
    const flats = piece.key !== undefined && usesFlats(piece.key)
    const noteFrom = notesIn(rows, heard.rendered)
    const sections = new Map<string, { section: string; on: string[] }>()
    for (const { place } of heard.places) {
      const { name: section } = place.section
      const isStill = movesOf(rows.part, [...moves, ...place.section.moves]).every(setsOnce)
      const theirs = strokesIn(strokes, place)
      const on = notesOf(isStill ? theirs.filter(canDiffer) : theirs, noteFrom).map((note) =>
        pitchName(note, flats),
      )
      if (on.length > 0) sections.set([section, ...on].join(' '), { section, on })
    }
    const told = [...sections.values()]
    const isAnother = new Set(told.flatMap(({ on }) => on)).size > 1
    return isAnother || (told.length > 0 && moved.some(({ isCharacter }) => isCharacter))
      ? told
      : undefined
  })

/** A move of a setting of an instrument, and whether that has names for what it can be, as the character of a kit has. */
interface Setting extends Move {
  readonly isCharacter: boolean
}

/** Those of some moves that move a setting of the instrument of a part. */
function movesOf({ part: { name, sound } }: PlayedPart, moves: readonly Move[]): Setting[] {
  if (sound.plays.kind !== 'instrument') return []
  const params = STOCK_DEVICES.describe(sound.plays.patch.instrument.deviceId)?.params ?? {}
  return moves.flatMap((move) => {
    const { target } = move
    if (target.kind !== 'control' || target.of !== name || target.device !== 0) return []
    const param = params[target.control]
    return param ? [{ ...move, isCharacter: param.choices !== undefined }] : []
  })
}

/** Whether a move sets one value and leaves it. */
const setsOnce = ({ values, lfo }: Move): boolean => values.length === 1 && !lfo

/** A stroke of a kick, which rings no higher than so many Hz, and for how long nothing else strikes into it. */
interface Stroke {
  readonly beat: number
  readonly from: number
  readonly lasts: number
  readonly highest: number
}

function strokesOf({ part: { sound }, notes }: PlayedPart): Stroke[] {
  const { drums } = sound
  if (drums?.kick === undefined) return []
  const { kick } = drums
  const isDrum = (note: number, drum: number): boolean => (note - drum) % OCTAVE === 0
  const lowDrums = Object.keys(drums).flatMap((name) => (LOW_DRUM.test(name) ? drums[name] : []))
  const low = notes.filter(({ note }) => lowDrums.some((drum) => isDrum(note, drum)))
  return low.flatMap(({ beat, atSec, note }, n) => {
    if (!isDrum(note, kick)) return []
    let next = n + 1
    while (next < low.length && low[next].atSec < atSec + AS_ONE_SEC) next += 1
    const from = atSec + AFTER_SEC
    const lasts = Math.min(MOST_SEC, (low.at(next)?.atSec ?? Infinity) - from)
    if (lasts < LEAST_SEC) return []
    return { beat, from, lasts, highest: HIGHEST * 2 ** ((note - kick) / OCTAVE) }
  })
}

/** The strokes of a section as it is played once. */
const strokesIn = (
  strokes: readonly Stroke[],
  { beat, section: { bars, beatsPerBar } }: PlacedSection,
): Stroke[] =>
  strokes.filter((stroke) => stroke.beat >= beat && stroke.beat < beat + bars * beatsPerBar)

/** Whether a stroke can ring on another note than the one before it, in a section in which nothing moves on: the first one can still have the setting from before that section, and what is struck on another key has a note of its own. */
const canDiffer = ({ highest }: Stroke, n: number, all: readonly Stroke[]): boolean =>
  n < 2 || highest !== all[n - 1].highest

/** The note that a stroke rings on, where it has one. */
type NoteFrom = (stroke: Stroke) => number | undefined

/** The notes that some strokes ring on, one after another, each once for as long as it stays. */
function notesOf(strokes: readonly Stroke[], noteFrom: NoteFrom): number[] {
  const notes = strokes.flatMap((stroke) => noteFrom(stroke) ?? [])
  return notes.filter((note, n) => note !== notes[n - 1])
}

/** What measures the notes of the strokes of one part. */
function notesIn(rows: PartRows, rendered: RenderedPiece): NoteFrom {
  const { sampleRate } = rendered.audio
  const spectrum = new Spectrum(LOOK)
  return ({ from, lasts, highest }) => {
    const room = roomFor(sampleRate, Math.round(lasts * sampleRate))
    ownSound(rows, rendered, Math.round(from * sampleRate), room)
    return noteOf(room, highest, spectrum)
  }
}

/** The lowest tone that is not far under the strongest of all. Nothing where that is no kick, or where there is silence. */
function noteOf(
  { sampleRate, channels }: PlanarAudio,
  highest: number,
  spectrum: Spectrum,
): number | undefined {
  const means = new Float32Array(Math.ceil(channels[0].length / MEAN_OF))
  for (const channel of channels) {
    for (let i = 0; i < channel.length; i += 1) means[(i / MEAN_OF) | 0] += channel[i]
  }
  // It is let in and out, or where it is cut would count as tones beside the one in it.
  const faded = means.map((x, i) => x * Math.sin((Math.PI * (i + 0.5)) / means.length) ** 2)
  const thin = { sampleRate: sampleRate / MEAN_OF, channels: [faded] }
  const powers = spectrum.look(thin, (means.length - LOOK) >> 1)
  const step = thin.sampleRate / LOOK
  const from = Math.ceil(LOWEST / step)
  let strongest = 0
  for (let bin = from; bin < powers.length; bin += 1) strongest = Math.max(strongest, powers[bin])
  for (let bin = from; bin < highest / step; bin += 1) {
    const isTop = powers[bin] >= powers[bin - 1] && powers[bin] > powers[bin + 1]
    if (!isTop || powers[bin] * STRONGER < strongest) continue
    // The top of the curve through it and the two beside it.
    const [before, at, after] = [-1, 0, 1].map((by) => Math.log(powers[bin + by]))
    const top = bin + (before - after) / (2 * (before - 2 * at + after))
    return Math.round(69 + OCTAVE * Math.log2((top * step) / 440))
  }
  return undefined
}
