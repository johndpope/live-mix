// A recording that was cut while it rang, ringing on. A string that rings is a
// row of notes, and each of them gets softer in its own way. They are read from
// the last moments there are, and each goes on from there at its pitch and in
// step with itself, so that nobody hears where the recording ends. How it gets
// softer is what the same note does in a longer recording, where there is one:
// a string dies away the same however hard it was struck. What is no note, the
// hiss of a room, is left behind.

import { coursesOf, type Longer } from './longer'
import { type Channels, framesOf, heldUp, sharedBy } from './measures'
import { byItself, clockOf, type Course, notesOf, TIMES } from './notes'
import { asHeard, partialsIn, shareOf, spectrumReader } from './partials'
import { type Stop } from './stop'

/** What has sounded for less than this does not say how it goes on. */
const LEAST_SEC = 0.1
/** The notes are read in stretches of this length, or this share of a short recording. */
const STRETCH_SEC = 0.35
const STRETCH_SHARE = 0.25
/** They are read again and again over the last so many seconds, or this share of a short one. */
const LAST_SEC = 2
const LAST_SHARE = 0.6
/** The recording goes over into its own notes in this time, or this share of a short one. */
const OVER_SEC = 0.4
const OVER_SHARE = 0.3
/** Nothing under this share of the lowest note is one of its notes. */
const LOWEST = 0.7
/** What rings is notes for so much of its power, or of what is heard of that. Drums that beat time are not, nor is what hisses or rattles. */
const NOTES_SHARE = 0.8
/** A note that is softer than this has gone: -120 dB. */
const GONE = 1e-6

/** A recording that stops while it rings. */
export interface Stopped {
  readonly channels: Channels
  readonly rate: number
  /** The frame that it speaks at. */
  readonly speaks: number
  readonly stop: Stop
  /** The pitch of its key, in Hz. */
  readonly hz: number
  /** Whether it dies at one speed all the time, as a bar does. A string dies ever slower. */
  readonly evenly?: boolean
}

/** From which frame on a recording that rings on is another than it was. */
export const ringsFrom = ({ at }: Stop, rate: number): number =>
  at - Math.round(Math.min(OVER_SEC * rate, OVER_SHARE * at))

/**
 * The first `frames` of a recording that stops, ringing on from there as a
 * longer one does, or by itself. It is as it was until shortly before it stops.
 * Undefined where what stops is not made of notes, or has hardly begun.
 */
export function ringingOn(
  { channels, rate, speaks, stop, hz, evenly = false }: Stopped,
  frames: number,
  longer?: Longer,
): Float32Array[] | undefined {
  const { at } = stop
  const seconds = (at - speaks) / rate
  if (seconds < LEAST_SEC) return undefined
  const size = framesOf(Math.min(STRETCH_SEC, STRETCH_SHARE * seconds), rate)
  const last = at - size / 2
  const apart = Math.round((Math.min(LAST_SEC, LAST_SHARE * seconds) * rate) / TIMES)
  const lowest = (LOWEST * hz) / rate
  const powers = spectrumReader(size).powers(channels, last)
  const partials = partialsIn(powers, lowest)
  // The rumble of a room can have more power than a soft low note, and is hardly heard.
  const shares = [powers, asHeard(powers, rate)].map((those) => shareOf(those, partials, lowest))
  if (Math.max(...shares) < NOTES_SHARE) return undefined

  const clock = clockOf(evenly)
  const pitches = partials.map(({ pitch }) => pitch)
  const moments = { struck: speaks + size / 2, last, apart }
  const { notes, slowest } = notesOf(channels, pitches, moments, size, clock)
  const from = ringsFrom(stop, rate)
  const asked = { from, end: Math.max(frames, at) }
  const courses =
    longer &&
    coursesOf(notes, longer, { rate, speaks, last, apart, ...asked, size, lowest, clock, slowest })
  const ringing = channels.map(() => new Float32Array(asked.end - from))
  notes.forEach((note, i) => {
    const course = courses?.[i] ?? byItself(note, { last, apart }, asked, rate, clock)
    ringing.forEach((sum, side) => sing(sum, from, note.pitch, last, course[side]))
  })
  return channels.map((channel, side) => {
    const ring = ringing[side]
    const whole = new Float32Array(frames)
    whole.set(channel.subarray(0, Math.min(frames, at)))
    const shared = sharedBy(channel.subarray(from, at), ring)
    for (let i = from; i < Math.min(at, frames); i += 1) {
      const share = (i - from + 0.5) / (at - from)
      whole[i] = heldUp(share, shared) * ((1 - share) * channel[i] + share * ring[i - from])
    }
    if (frames > at) whole.set(ring.subarray(at - from), at)
    return whole
  })
}

/** Adds one side of a note to a sound that begins at frame `from`. The note turns at its pitch, and has not begun to at frame `last`. */
function sing(
  sum: Float32Array,
  from: number,
  pitch: number,
  last: number,
  { first, every, re, im }: Course,
): void {
  const begin = 2 * Math.PI * (((from - last) * pitch) % 1)
  let [a, b] = [Math.cos(begin), Math.sin(begin)]
  const [cos, sin] = [Math.cos(2 * Math.PI * pitch), Math.sin(2 * Math.PI * pitch)]
  let moments = re.length
  while (moments > 0 && Math.hypot(re[moments - 1], im[moments - 1]) < GONE) moments -= 1
  let i = 0
  for (let j = Math.floor((from - first) / every); j < moments && j + 1 < re.length; j += 1) {
    const begins = first + j * every - from
    const till = Math.min(sum.length, Math.ceil(begins + every))
    const [moreRe, moreIm] = [(re[j + 1] - re[j]) / every, (im[j + 1] - im[j]) / every]
    for (; i < till; i += 1) {
      const since = i - begins
      sum[i] += (re[j] + since * moreRe) * a - (im[j] + since * moreIm) * b
      const next = a * cos - b * sin
      b = a * sin + b * cos
      a = next
    }
  }
}
