// A part that plays recordings, laid out in time. They go through no
// instrument: a take is put where it is struck, at the pitch it is asked for
// and as hard as it is struck, and a loop is laid round after round. A
// sampling instrument takes the top off what it plays and holds no more than
// three minutes of it.

import { type PlanarAudio } from '../../core/render/encode'
import { foldLoop } from '../../dsp/patch-render'
import { fitLoop, type FitPlan, type LoopFacts, planFit } from '../../library/fit'
import { resample } from '../../separation/resample'
import { type MusicKey, plainKey } from '../music'
import { fade } from './ends'

/** What is let go is gone after this many seconds, so that its end is no click. */
const LET_GO_SEC = 0.03
/** What has come to its own end is eased over this much of it: few recordings end quite at rest. */
const ENDS_SEC = 0.002
/** A loop with no hits has no attack to lose, and comes in over this. */
const COMES_SEC = 0.005
/** A bed comes and goes slowly, and goes round with this much of its end over its start. */
const BED_COMES_SEC = 0.25
const BED_GOES_SEC = 1
const BED_OVER_SEC = 2
/** The largest of the two whole rates a pitch is read at, and how far off it may be: a sixth of a cent. */
const LARGEST_RATE = 4096
const SAME_PITCH = 1e-4
/** Frames of a loop's other end it is given on each side while it is brought to another rate. */
const BESIDE = 4096

/** A take that is struck. Its place and its length are in frames of the render. */
export interface RecordedHit {
  readonly at: number
  readonly frames: number
  /** How many came before it in the part: the takes are played in turn. */
  readonly turn: number
  readonly semitones: number
  readonly gain: number
}

/** How a loop is brought to the tempo and the key it is held in, or why it cannot be. */
export const planLoop = (
  loop: LoopFacts,
  bpm: number,
  key: MusicKey | undefined,
): ReturnType<typeof planFit> => planFit(loop, { bpm, key: key ? plainKey(key) : null })

/** A loop with the way it is brought to the piece, and how long one round of it then is. */
export interface FittedLoop {
  readonly plan: FitPlan
  readonly seconds: number
  readonly hits: boolean
}

/** A take that is held, and goes round if it can. */
export interface RecordedHold {
  readonly at: number
  readonly frames: number
  readonly semitones: number
  readonly gain: number
  readonly loop?: FittedLoop | 'bed'
  /** It is held all the way round a piece that loops, and begins with each round of it. */
  readonly round?: boolean
}

export interface Recordings {
  readonly takes: readonly PlanarAudio[]
  readonly hits: readonly RecordedHit[]
  readonly held: readonly RecordedHold[]
  /** Where the hits of a loop are, in seconds. */
  readonly onsetsSec?: readonly number[]
  /** In a render of a whole piece that loops: the frame the piece starts on, and how many it has. */
  readonly lap?: { readonly start: number; readonly frames: number }
}

type Channels = readonly Float32Array[]

/** All of it, as `total` frames in two channels. */
export function layRecordings(
  { takes, hits, held, onsetsSec = [], lap }: Recordings,
  total: number,
  sampleRate: number,
): PlanarAudio {
  const channels = [new Float32Array(total), new Float32Array(total)]
  const frames = (seconds: number): number => Math.round(seconds * sampleRate)

  /** What is played once from `at`, until it is let go or has come to its end. */
  const once = (sound: Channels, at: number, until: number, gain: number): void => {
    const length = sound[0].length
    const cut = until < length
    const heard = cut ? Math.min(length, until + frames(LET_GO_SEC)) : length
    const voice = sound.map((channel) => channel.slice(0, heard))
    fade(voice, 0, cut ? heard - until : frames(ENDS_SEC))
    add(channels, voice, at, gain)
  }

  const pitched = new Map<string, Channels>()
  for (const { at, frames: until, turn, semitones, gain } of hits) {
    const take = turn % takes.length
    const name = `${take} ${semitones}`
    const sound = pitched.get(name) ?? read(takes[take], semitones, sampleRate)
    pitched.set(name, sound)
    once(sound, at, until, gain)
  }

  for (const { at, frames: until, semitones, gain, loop, round } of held) {
    if (loop === undefined) {
      once(read(takes[0], semitones, sampleRate), at, until, gain)
      continue
    }
    const going = round ? lap : undefined
    const lasts = going?.frames ?? until
    const bed = loop === 'bed'
    const comes = frames(bed ? BED_COMES_SEC : loop.hits ? 0 : COMES_SEC)
    const goes = frames(bed ? BED_GOES_SEC : LET_GO_SEC)
    const turn = bed
      ? bedOf(takes[0], semitones, sampleRate, going ? { fills: lasts } : { lasts: lasts + goes })
      : loopOf(takes[0], loop, onsetsSec, sampleRate)
    if (!going) {
      const voice = goRound(turn, lasts + goes)
      fade(voice, comes, goes)
      add(channels, voice, at, gain)
      continue
    }
    // A whole number of its rounds in one of the piece: it goes on by itself from one into the next.
    const joins = Math.abs(Math.round(lasts / turn.span) * turn.span - lasts) < 1
    const voice = goRound(turn, joins ? lasts : lasts + goes)
    if (!joins) fade(voice, comes, goes)
    const before = Math.ceil(going.start / lasts) * lasts
    for (let start = going.start - before; start < total; start += lasts) {
      add(channels, voice, start, gain)
    }
  }
  return { channels, sampleRate }
}

// --- What goes round ---------------------------------------------------------------

/** One round of something, and how many frames it is until the next begins, which need be no whole number. */
interface Turn {
  readonly sound: Channels
  readonly span: number
}

/**
 * A loop that is fitted to the piece, as something that goes round. It is
 * fitted at the rate of its file: where a file does not go round, another rate
 * spreads the step, which then looks like a hit and is left.
 */
function loopOf(
  { channels, sampleRate }: PlanarAudio,
  { plan, seconds }: FittedLoop,
  onsetsSec: readonly number[],
  toRate: number,
): Turn {
  const fitted = fitLoop(channels.slice(0, 2), sampleRate, plan, { seconds }, onsetsSec)
  return {
    sound: read({ channels: fitted, sampleRate }, 0, toRate, { goesRound: true }),
    span: seconds * toRate,
  }
}

/**
 * A bed as something that goes round, with its end laid over its start. It
 * `fills` a number of frames with whole rounds, or `lasts` so many and is read
 * no further than that.
 */
function bedOf(
  take: PlanarAudio,
  semitones: number,
  sampleRate: number,
  { fills, lasts = 0 }: { fills?: number; lasts?: number },
): Turn {
  const over = Math.round(BED_OVER_SEC * sampleRate)
  const sound = read(take, semitones, sampleRate, { most: (fills ?? lasts) + over })
  const length = sound[0].length
  const folded = Math.min(over, Math.floor(length / 4))
  const longest = length - folded
  const span = fills === undefined ? longest : fills / Math.ceil(fills / longest)
  return {
    sound: sound.map((channel) => foldLoop(channel, Math.ceil(span), folded, 'power')),
    span,
  }
}

/** `frames` frames of something going round. Each round begins on the frame nearest to where it would. */
function goRound({ sound, span }: Turn, frames: number): Float32Array[] {
  return sound.map((channel) => {
    const voice = new Float32Array(frames)
    for (let round = 1, at = 0; at < frames; round += 1) {
      const next = Math.min(frames, Math.round(round * span))
      for (let n = at; n < next; n += 1) voice[n] = channel[(n - at) % channel.length]
      at = next
    }
    return voice
  })
}

// --- Reading and mixing -------------------------------------------------------------

/**
 * A take at the rate of the render, `semitones` higher and shorter by as much,
 * and no more than `most` frames of it. One that goes round has its other end
 * beside it while it is read.
 */
function read(
  { channels, sampleRate }: PlanarAudio,
  semitones: number,
  toRate: number,
  { goesRound = false, most = Infinity }: { goesRound?: boolean; most?: number } = {},
): Channels {
  const [from, to] = ratesFor(sampleRate, toRate, semitones)
  const length = channels[0].length
  const made = Math.min(most, Math.max(1, Math.round((length * to) / from)))
  const sounds = channels.slice(0, 2)
  if (from === to) return sounds.map((channel) => channel.subarray(0, made))
  if (!goesRound) return sounds.map((channel) => resample(channel, from, to, made))
  // Whole turns of the two rates, so that what is dropped again is a whole number of frames.
  const turns = Math.ceil(BESIDE / from)
  const before = turns * from
  return sounds.map((channel) => {
    const beside = new Float32Array(before + length + BESIDE)
    for (let i = 0; i < beside.length; i += 1) {
      beside[i] = channel[(((i - before) % length) + length) % length]
    }
    return resample(beside, from, to, turns * to + made).subarray(turns * to)
  })
}

/** Two whole rates, as small as they can be, that stand as a take's and the render's do at that pitch. */
function ratesFor(from: number, to: number, semitones: number): readonly [number, number] {
  const ratio = (from / to) * 2 ** (semitones / 12)
  for (let rate = 1; rate < LARGEST_RATE; rate += 1) {
    const whole = Math.round(rate * ratio)
    const near = semitones === 0 ? whole * to === rate * from : whole > 0
    if (near && Math.abs(whole / rate / ratio - 1) < SAME_PITCH) return [whole, rate]
  }
  return [Math.max(1, Math.round(LARGEST_RATE * ratio)), LARGEST_RATE]
}

/** Adds a sound to two channels from frame `at` on. One in one channel goes to both. */
function add(out: readonly Float32Array[], sound: Channels, at: number, gain: number): void {
  out.forEach((channel, index) => {
    const from = sound[index] ?? sound[0]
    const end = Math.min(from.length, channel.length - at)
    for (let i = Math.max(0, -at); i < end; i += 1) channel[at + i] += from[i] * gain
  })
}
