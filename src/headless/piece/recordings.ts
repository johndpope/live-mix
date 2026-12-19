// A part that plays recordings, laid out in time. They go through no
// instrument: a take is put where it is struck, at the pitch it is asked for
// and as hard as it is struck, and a loop is laid round after round. The
// pieces that one is cut into are laid in `cuts.ts`. A sampling instrument
// takes the top off what it plays and holds no more than three minutes of it.

import { type PlanarAudio } from '../../core/render/encode'
import { foldLoop } from '../../dsp/patch-render'
import { layCuts, type RecordedCut } from './cuts'
import { fade } from './ends'
import { add, type Channels, type FittedLoop, goRound, loopOf, read, type Turn } from './takes'

/** What is let go is gone after this many seconds, so that its end is no click. */
const LET_GO_SEC = 0.03
/** What has come to its own end is eased over this much of it: few recordings end quite at rest. */
const ENDS_SEC = 0.002
/** A bed comes and goes slowly, and goes round with this much of its end over its start. */
const BED_COMES_SEC = 0.25
const BED_GOES_SEC = 1
const BED_OVER_SEC = 2

/** A take that is struck. Its place and its length are in frames of the render. */
export interface RecordedHit {
  readonly at: number
  readonly frames: number
  /** How many came before it in the part: the takes are played in turn. */
  readonly turn: number
  readonly semitones: number
  readonly gain: number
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
  readonly cuts?: readonly RecordedCut[]
  /** Where its hits are, in seconds. */
  readonly onsetsSec?: readonly number[]
  /** In a render of a whole piece that loops: the frame the piece starts on, and how many it has. */
  readonly lap?: { readonly start: number; readonly frames: number }
}

/** All of it, as `total` frames in two channels. */
export function layRecordings(
  { takes, hits, held, cuts = [], onsetsSec = [], lap }: Recordings,
  total: number,
  sampleRate: number,
): PlanarAudio {
  const channels = [new Float32Array(total), new Float32Array(total)]
  const frames = (seconds: number): number => Math.round(seconds * sampleRate)

  /** How many frames of a take are heard that is let go after so many, where it has as many. */
  const readFor = (until: number): number => until + frames(LET_GO_SEC)
  /** What is played once from `at`, until it is let go or has come to its end. */
  const once = (sound: Channels, at: number, until: number, gain: number): void => {
    const length = sound[0].length
    const cut = until < length
    const heard = cut ? Math.min(length, readFor(until)) : length
    const voice = sound.map((channel) => channel.slice(0, heard))
    fade(voice, 0, cut ? heard - until : frames(ENDS_SEC))
    add(channels, voice, at, gain)
  }

  const takeOf = ({ turn }: RecordedHit): number => turn % takes.length
  const nameOf = (hit: RecordedHit): string => `${takeOf(hit)} ${hit.semitones}`
  /** How much is heard of each take at each pitch, by the longest of its hits: no more of it is read. */
  const longest = new Map<string, number>()
  for (const hit of hits) {
    longest.set(nameOf(hit), Math.max(longest.get(nameOf(hit)) ?? 0, readFor(hit.frames)))
  }
  const pitched = new Map<string, Channels>()
  for (const hit of hits) {
    const { at, frames: until, semitones, gain } = hit
    const name = nameOf(hit)
    const how = { most: longest.get(name) }
    const sound = pitched.get(name) ?? read(takes[takeOf(hit)], semitones, sampleRate, how)
    pitched.set(name, sound)
    once(sound, at, until, gain)
  }

  const pieces = [...cuts]
  for (const { at, frames: until, semitones, gain, loop, round } of held) {
    if (loop === undefined) {
      once(read(takes[0], semitones, sampleRate, { most: readFor(until) }), at, until, gain)
      continue
    }
    const going = round ? lap : undefined
    const lasts = going?.frames ?? until
    const starts = going ? startsOf(going, total) : [at]
    const span = loop === 'bed' ? lasts : loop.seconds * sampleRate
    const isWhole = Math.abs(Math.round(lasts / span) * span - lasts) < 1
    if (loop !== 'bed' && !(going && isWhole)) {
      // A loop that begins and ends in the piece, or in each round of one that loops, is one long piece of itself.
      const to = (lasts / span) * loop.plan.beats
      for (const start of starts) {
        pieces.push({ at: start, frames: lasts, semitones: 0, gain, loop, from: 0, to })
      }
      continue
    }
    const goes = frames(BED_GOES_SEC)
    const turn =
      loop === 'bed'
        ? bedOf(takes[0], semitones, sampleRate, going ? { fills: lasts } : { lasts: lasts + goes })
        : loopOf(takes[0], loop, onsetsSec, sampleRate)
    // What fills a round of the piece goes on by itself from one into the next.
    const voice = goRound(turn, going ? lasts : lasts + goes)
    if (!going) fade(voice, frames(BED_COMES_SEC), goes)
    for (const start of starts) add(channels, voice, start, gain)
  }
  layCuts(channels, pieces, takes[0], onsetsSec, sampleRate)
  return { channels, sampleRate }
}

// --- What goes round ---------------------------------------------------------------

/** The frames that the rounds of a piece begin on in a render of so many, the first of them before it or with it. */
function startsOf({ start, frames }: NonNullable<Recordings['lap']>, total: number): number[] {
  const first = start - Math.ceil(start / frames) * frames
  return Array.from({ length: Math.ceil((total - first) / frames) }, (_, i) => first + i * frames)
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
