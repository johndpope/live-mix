// A bass that plays alone and is heard as drums. A low note that is struck short,
// with the noise of a finger or a pick, looks like a kick wherever the ear asks for
// its spectrum. What parts the two is what the tone does. A kick falls from far
// above in its first hundredths of a second, and all the kicks of a loop end on one
// tone, also those of a drum machine that ring on for long. A note begins on its
// pitch and stays there, and a line has two of them at least, some half steps apart.
//
// That is asked of a recording that is taken for drums as a whole. Where most of
// what is struck in it are such notes, it is a line. Where that cannot be told, it
// stays what it was heard as.

import { type Playing, type StrokeHeard } from '../playing'
import { offsIn } from './starts'

/** The wave of a low note is told well enough in a copy with about so many samples in a second. */
const COPIED_HZ = 4000
/** The lowest and the highest note of a bass, in Hz. */
const [LOWEST_HZ, HIGHEST_HZ] = [28, 260]
/** Its pitch is taken from so many seconds of it, where it has come to it, and the wave has to come again as well as this, 1 being wholly. */
const [FROM_SEC, OVER_SEC, COMES_AGAIN] = [0.05, 0.25, 0.9]
/** An octave under a note the wave comes again as well. The shortest time counts that is nearly as good as the best. */
const NEARLY = 0.97
/** It is on its pitch where it is no further off than this, in cents. It is asked every so many seconds, for this share of its time at least, and from its first moments on. */
const [ON_CENTS, STEP_SEC, STAYS, FIRST_SEC] = [30, 0.02, 0.8, 0.04]
/** A stroke that is so many dB under the loudest is no note of the line and no drum either. */
const SOFT_DB = -20
/** So many of the others are such notes, as a share of them. A line can have a few dead notes as well. */
const MOST = 0.75
/** Two notes are no further from whole half steps apart than this. */
const ON_ROW = 0.25

/** What a recording plays that was heard as drums and is a bass alone. Undefined where it has drums, or where nobody can tell. */
export function bassAloneIn(
  playing: Playing,
  mix: Float32Array,
  sampleRate: number,
): Playing | undefined {
  const size = Math.max(1, Math.floor(sampleRate / COPIED_HZ))
  const wave = Float32Array.from({ length: Math.floor(mix.length / size) }, (_, i) => {
    let sum = 0
    for (let k = i * size; k < (i + 1) * size; k += 1) sum += mix[k]
    return sum / size
  })
  const loud = playing.strokes.filter(({ levelDb }) => levelDb > SOFT_DB)
  const notes = loud.flatMap((stroke) => {
    const { atSec, endSec, levelDb } = stroke
    const held = heldIn(wave, sampleRate / size, stroke)
    return held ? [{ atSec, endSec, levelDb, ...held }] : []
  })
  const [first] = notes
  const isLine = notes.some(({ note }) => {
    const apart = Math.abs(note - (first?.note ?? note))
    return apart > 1 - ON_ROW && Math.abs(apart - Math.round(apart)) < ON_ROW
  })
  if (!isLine || notes.length < MOST * loud.length) return undefined
  const sure = notes.reduce((sum, one) => sum + one.sure, 0) / notes.length
  return { ...playing, kind: 'line', sure: sure * playing.sure, notes, strokes: [] }
}

/** The note of a stroke that begins on it and stays there, and for which share of its time it does. */
function heldIn(
  wave: Float32Array,
  rate: number,
  { atSec, endSec }: StrokeHeard,
): { readonly note: number; readonly sure: number } | undefined {
  const [from, to] = [atSec, endSec].map((sec) => Math.round(sec * rate))
  const hz = toneIn(wave.subarray(from + Math.round(FROM_SEC * rate), to), rate)
  if (hz === undefined) return undefined
  const note = 69 + 12 * Math.log2(hz / 440)
  const count = Math.max(1, Math.floor((endSec - atSec) / STEP_SEC))
  const on = Array.from({ length: count }, (_, i) => {
    const at = from + Math.round(i * STEP_SEC * rate)
    const [off = Infinity] = offsIn(wave, rate, { from: at, to, note }, [0])
    return Math.abs(off) < ON_CENTS
  })
  const asked = on.slice(0, on.lastIndexOf(true) + 1)
  const begins = asked.slice(0, Math.ceil(FIRST_SEC / STEP_SEC))
  const share = asked.filter(Boolean).length / asked.length
  return begins.every(Boolean) && share >= STAYS ? { note, sure: share } : undefined
}

/** The pitch of a wave, in Hz, by when it comes again. Undefined where it does not. */
function toneIn(wave: Float32Array, rate: number): number | undefined {
  const count = Math.min(wave.length, Math.round(OVER_SEC * rate))
  const [least, most] = [Math.floor(rate / HIGHEST_HZ), Math.ceil(rate / LOWEST_HZ)]
  if (count < 2 * most) return undefined
  const fits = Array.from({ length: most + 2 }, (_, lag) => {
    if (lag < least - 1) return 0
    let [both, one, other] = [0, 0, 0]
    for (let i = 0; i + lag < count; i += 1) {
      both += wave[i] * wave[i + lag]
      one += wave[i] ** 2
      other += wave[i + lag] ** 2
    }
    return both / Math.sqrt(one * other + 1e-20)
  })
  const isTop = (lag: number): boolean => fits[lag] >= fits[lag - 1] && fits[lag] >= fits[lag + 1]
  const tops = [...fits.keys()].filter((lag) => lag >= least && lag <= most && isTop(lag))
  const best = Math.max(0, ...tops.map((lag) => fits[lag]))
  const at = tops.find((lag) => fits[lag] >= NEARLY * best)
  if (at === undefined || best < COMES_AGAIN) return undefined
  const [a, b, c] = fits.slice(at - 1, at + 2)
  return rate / (at + (a - c) / (2 * (a - 2 * b + c) || 1))
}
