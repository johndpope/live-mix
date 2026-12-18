// The key of a sound with several notes.
//
// The pitch classes that sound, each by how loud and how long it does, are
// held against what listeners said fits a major and a minor key. Two things
// would mislead it. A note's harmonics are other pitch classes, so a peak that
// a lower one would have put there counts only for what it has over it. And
// keys that share their notes are told apart by their root alone, so the
// lowest note of each place is asked as well.
//
// Of one note at a time that is not enough: a note in passing can be as long as
// the tonic. So how much of what sounds lies in the scale of a key counts first.

import { FITS, SCALES, signature } from '../keys'
import { type Heard, type SoundKey } from '../types'
import { type Place } from './places'

/** Notes are looked for between these, in Hz: above them lie mostly harmonics. */
const LOWEST_HZ = 50
const HIGHEST_HZ = 2000
/** A peak counts by this power of its own: the softer notes of a chord are as much in it. */
const EVEN = 0.35
/** What a peak puts into its second harmonic, and into the hth by one over its square root. */
const HARMONIC = 0.6
const HARMONICS = 8
/** How near a harmonic lies to where it belongs, as a ratio: 30 cents. */
const NEAR = 2 ** (30 / 1200)
/** The lowest note is no softer than this against the loudest peak, as a power. */
const BASS = 0.003
/** What a root that is the lowest note throughout adds to how well a key fits, which is 1 at best. */
const BASS_COUNTS = 0.2
/** What the share of the notes that lie in its scale adds to how well a key fits. */
const INSIDE_COUNTS = 4
/** A pitch class with less than this share of the whole is not counted as a note. */
const HEARD = 0.05
/** With less than this share of its tones where notes are, what rings is a hat or another piece of metal. */
const IN_REACH = 0.5
/** Tones that lie on a row of semitones no better than this are those of a bell, a drum or a slide. */
const ON_A_ROW = 0.4

/**
 * The key of the sound that these places are of, or null where fewer than two
 * notes sound, or what sounds is on no keyboard.
 */
export function keyOf(places: readonly Place[]): Heard<SoundKey> | null {
  const { tuning, together, inReach } = rowOf(places)
  if (inReach < IN_REACH || together < ON_A_ROW) return null
  const { notes, lowest } = classesOf(places, tuning)
  const sounding = notes.reduce((count, share) => count + (share > HEARD ? 1 : 0), 0)
  if (sounding < 2) return null
  const keys = (['major', 'minor'] as const).flatMap((mode) =>
    Array.from({ length: 12 }, (_, root) => {
      const inside = SCALES[mode].reduce((sum, i) => sum + notes[(root + i) % 12], 0)
      const fits =
        likeness(notes, FITS[mode], root) + BASS_COUNTS * lowest[root] + INSIDE_COUNTS * inside
      return { value: { root, mode }, fits }
    }),
  )
  keys.sort((a, b) => b.fits - a.fits)
  const [best] = keys
  // Its relative has the same notes, and a loop is moved the same way by either: that is no doubt.
  const other = keys.find(({ value }) => signature(value) !== signature(best.value)) ?? best
  // Two notes are in many keys.
  const sure = Math.min(0.9, 0.5 + 0.9 * (best.fits - other.fits)) * (sounding < 3 ? 0.6 : 1)
  return { value: best.value, sure }
}

/** The row of semitones that the tones of a sound lie on best. */
interface Row {
  /** How far it is over the keys of a piano, in semitones, -0.5 to 0.5. */
  readonly tuning: number
  /** How well they lie on it: 1 when all do, 0 when they lie anywhere. */
  readonly together: number
  /** What share of their power lies where notes are looked for. */
  readonly inReach: number
}

function rowOf(places: readonly Place[]): Row {
  let x = 0
  let y = 0
  let all = 0
  let within = 0
  let whole = 0
  for (const { peaks } of places) {
    for (const { hz, power } of peaks) {
      whole += power
      if (hz <= LOWEST_HZ || hz >= HIGHEST_HZ) continue
      within += power
      // What lies a little over one key and what lies a little under it are near each other: a circle.
      const turn = 2 * Math.PI * 12 * Math.log2(hz / 440)
      const level = Math.sqrt(power)
      x += level * Math.cos(turn)
      y += level * Math.sin(turn)
      all += level
    }
  }
  return {
    tuning: Math.atan2(y, x) / (2 * Math.PI),
    together: all > 0 ? Math.hypot(x, y) / all : 0,
    inReach: whole > 0 ? within / whole : 0,
  }
}

/** How much of each pitch class sounds, and how often each is the lowest: each adds up to 1, or is all 0. */
function classesOf(
  places: readonly Place[],
  tuning: number,
): { readonly notes: Float64Array; readonly lowest: Float64Array } {
  const notes = new Float64Array(12)
  const lowest = new Float64Array(12)
  for (const place of places) {
    const peaks = place.peaks.filter(({ hz }) => hz > LOWEST_HZ && hz < HIGHEST_HZ)
    const loudest = peaks.reduce((most, { power }) => Math.max(most, power), 0)
    const levels = peaks.map(({ power }) => (power / loudest) ** EVEN)
    const own = new Float64Array(12)
    let bass = -1
    peaks.forEach(({ hz, power }, i) => {
      const level = levels[i] - harmonicLevel(peaks, levels, i)
      if (level <= 0) return
      const note = Math.round(69 + 12 * Math.log2(hz / 440) - tuning)
      const pitchClass = note % 12
      own[pitchClass] += level
      if (bass < 0 && power > BASS * loudest) bass = pitchClass
    })
    const all = own.reduce((sum, level) => sum + level, 0)
    if (all === 0) continue
    // A soft place counts for less, but not for as little as its level.
    const weight = Math.sqrt(Math.sqrt(place.power))
    for (let i = 0; i < 12; i += 1) notes[i] += (weight * own[i]) / all
    if (bass >= 0) lowest[bass] += weight
  }
  return { notes: shares(notes), lowest: shares(lowest) }
}

/** How much of a peak the lower ones could have put there as their harmonic. */
function harmonicLevel(peaks: Place['peaks'], levels: readonly number[], which: number): number {
  const { hz } = peaks[which]
  let level = 0
  for (let h = 2; h <= HARMONICS; h += 1) {
    for (let i = 0; i < which; i += 1) {
      const ratio = hz / (h * peaks[i].hz)
      if (ratio < 1 / NEAR) break
      if (ratio < NEAR) {
        level += (HARMONIC * levels[i]) / Math.sqrt(h)
        break
      }
    }
  }
  return level
}

function shares(values: Float64Array): Float64Array {
  const all = values.reduce((sum, value) => sum + value, 0)
  return all > 0 ? values.map((value) => value / all) : values
}

/** How alike two rows of twelve are, -1 to 1, the first one begun at `root`. */
function likeness(notes: Float64Array, profile: readonly number[], root: number): number {
  const meanNotes = notes.reduce((sum, value) => sum + value, 0) / 12
  const meanProfile = profile.reduce((sum, value) => sum + value, 0) / 12
  let both = 0
  let a = 0
  let b = 0
  for (let i = 0; i < 12; i += 1) {
    const x = notes[(i + root) % 12] - meanNotes
    const y = profile[i] - meanProfile
    both += x * y
    a += x * x
    b += y * y
  }
  return a > 0 ? both / Math.sqrt(a * b) : 0
}
