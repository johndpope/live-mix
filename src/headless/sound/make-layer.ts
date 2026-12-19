// One layer, from what its kind makes to what stands in the mix. Every time
// it comes is made anew, brought to the one loudness all layers have, and
// laid where it belongs. Nothing here looks at another layer, so a layer
// comes out the same whatever stands beside it.

import { seededRandom, seededUnit } from '../../core/clips/chance'
import { type PlanarAudio } from '../../core/render/encode'
import { Bus } from './bus'
import { throughEffects } from './effects'
import { takeHandles } from './handles'
import { KINDS } from './kinds'
import { type Kind } from './kinds/kind'
import { factor, loudestPower, scaled } from './loudness'
import { goesRound, LONGEST } from './read-layer'
import { timesOf, USUAL_VARY } from './repeat'
import {
  type Chance,
  type Channels,
  curve,
  faded,
  gains,
  goneAt,
  highPass,
  leveled,
  lowPass,
  type Moving,
  type Sides,
  type Span,
  widened,
} from './shape'
import { type Amount, type Repeat, type SoundLayer, type SoundRecipe } from './types'

/** What a render is done with, whichever layer it is at. */
export interface Job {
  readonly recipe: SoundRecipe
  /** Which of its variations. */
  readonly variation: number
  readonly rate: number
  readonly sliceMs: number
  readonly signal: AbortSignal | undefined
  readonly sounds: (reference: string) => PlanarAudio | undefined
  readonly breathe: () => Promise<void>
}

/** The power every layer is brought to where it is loudest: -18 dB, where the package's effects are at home. */
const POWER = 10 ** -1.8
/** How far one time may differ from another where everything varies as much as it can. */
const LEVEL_DB = 3
const LATE = 0.15
/** Nothing lower is kept of what a kind makes. A sound that leans to one side of nothing takes up room, and nobody hears that it does. */
const LOWEST_HZ = 14
/**
 * Seconds made at most for one layer, over all the times it comes. One that
 * rings for long and comes a hundred times would pass it, and each of those
 * is cut shorter then, under the many that came after it.
 */
const MOST_MADE = 300
/** A layer that comes again hurries from where it waits no longer than this share of its first wait. */
const HURRIES = 0.8
/** What is this far under its loudest is not worth mixing. */
const GONE_DB = 74
/** Twice as strong, in decibels. */
const DOUBLED_DB = 20 * Math.log10(2)
/**
 * How many times a sound may be doubled and still be held by its samples,
 * which hold 128 doublings of 1. The rest are for its peaks, and for what is
 * laid on top of it.
 */
const MOST_DOUBLED = 100

/** When a layer comes, worked out before anything is made. */
interface LayerPlan {
  readonly name: string
  readonly layer: SoundLayer
  /** Seconds into the sound. */
  readonly begin: number
  /** When each time comes, in seconds after the first. */
  readonly times: readonly number[]
}

/** How far this variation is from the recipe as it was written. The first is the recipe. */
const variety = ({ recipe, variation }: Job): number =>
  variation === 0 ? 0 : (recipe.vary ?? USUAL_VARY)

const seedOf = ({ recipe }: Job): number => recipe.seed ?? 1

/** A draw from -1 to 1 that is this purpose's alone. */
const swing = (job: Job, ...purpose: (string | number)[]): number =>
  2 * seededUnit(seedOf(job), job.variation, ...purpose) - 1

/**
 * What every time in a recipe is multiplied by in this variation, as the whole
 * of it is slower or quicker. It is one number for all layers and for all the
 * times they come, so that what happens at one moment stays at one.
 */
function paceOf(job: Job): number {
  const { loop, seconds } = job.recipe
  // A loop keeps its length, and with it the time of everything in it.
  if (loop) return 1
  const later = swing(job, 'at')
  const apart = LATE * variety(job)
  // A sound with an end is only ever quicker: what comes just before the end would be lost.
  // One that says none is over after the longest there is, and is slower only where all of it still begins before that.
  const isRoom = seconds === undefined && lastOf(job) * (1 + apart * later) < LONGEST
  return 1 + apart * (isRoom ? later : -Math.abs(later))
}

/** When the last thing in a sound that says no end begins, in seconds. */
const lastOf = (job: Job): number =>
  Object.values(job.recipe.layers).reduce((last, { at = 0, repeat }) => {
    const times = repeat ? comes(repeat, LONGEST - at, job) : [0]
    return Math.max(last, at + times[times.length - 1])
  }, 0)

function planLayer(name: string, layer: SoundLayer, job: Job): LayerPlan {
  const { loop, seconds = LONGEST } = job.recipe
  const pace = paceOf(job)
  const begin = (layer.at ?? 0) * pace
  const until = (loop ? seconds : seconds - begin) / pace
  const times = layer.repeat ? comes(layer.repeat, until, job) : [0]
  return { name, layer, begin, times: times.map((time) => time * pace) }
}

/**
 * When a layer comes again. The draw is by how often, and not by the layer: a
 * heel and the grit under it that are said to come as often as each other are
 * one step, and stay together however much their waits differ.
 */
function comes(repeat: Repeat, until: number, job: Job): readonly number[] {
  const draws = seededRandom(seedOf(job), job.variation, 'waits', ...[repeat.every].flat())
  return timesOf(repeat, until, job.recipe.loop === true, draws)
}

/** A layer as it stands in the mix: from which frame on. */
export interface MadeLayer {
  readonly sound: Sides
  readonly at: number
}

export async function makeLayer(name: string, layer: SoundLayer, job: Job): Promise<MadeLayer> {
  const { recipe, rate } = job
  const plan = planLayer(name, layer, job)
  const { begin, times } = plan
  const loop = recipe.loop === true
  const at = Math.round(begin * rate)
  const whole = Math.round((recipe.seconds ?? LONGEST) * rate)
  const most = loop ? whole : Math.max(1, whole - at)
  // In a loop, what comes round with it has no start and no end. Anything else keeps its own.
  const round = layer.repeat
    ? loop && layer.repeat.times === undefined
    : goesRound(KINDS[layer.kind], layer, { loop, seconds: recipe.seconds })
  const bus = new Bus(loop && !round ? Infinity : most, round)
  // Where each is louder than the one before it the last is the loudest, and all are laid as far down as that one is made.
  const down = halvings(layer.repeat, times.length - 1)
  let goal = 0
  for (const [n, after] of times.entries()) {
    const { sound, power } = await makeOnce(plan, n, job)
    if (goal === 0) goal = power
    const [left, right] = stands(layer.repeat, n, job)
    const gain = 2 ** (halvings(layer.repeat, n) - down)
    bus.add(sound, Math.round(after * rate), gain * left, gain * right)
  }
  let { sides } = bus
  if (layer.pan !== undefined) panned(sides, layer.pan, round)
  if (loop && !round) {
    const ring = new Bus(whole, true)
    ring.add(sides, 0)
    sides = ring.sides
  }
  // The first may not be the loudest, one rings into the next, and a wide sound loses some of itself at a side.
  const calm = Math.min(times.length, calmTimes(layer.repeat))
  const until = Math.round((times[calm] ?? Infinity) * rate)
  // One that grows is at its level when it comes for the last time.
  const grows = factor(Math.max(0, -(layer.repeat?.fall ?? 0)) * (times.length - calm))
  const is =
    until < sides[0].length && down === 0
      ? grows ** 2 * loudestPower([sides[0].subarray(0, until), sides[1].subarray(0, until)], rate)
      : loudestPower(sides, rate, loop)
  if (is > 0) scaled(sides, Math.sqrt(goal / is))
  const { sliceMs, signal } = job
  const options = { rate, round: loop, most, sliceMs, signal }
  return { sound: await throughEffects(sides, layer.effects ?? [], options), at }
}

/**
 * How many times a layer comes before it has begun to hurry. What hurries ends
 * as a crowd that is louder than any one of it. Measured there, every time
 * would be the softer the more of them there are, so it is measured before.
 */
function calmTimes(repeat: Repeat | undefined): number {
  const { quicken = 1 } = repeat ?? {}
  return quicken < 1 ? 1 + Math.ceil(Math.log(HURRIES) / Math.log(quicken)) : Infinity
}

/** What one time of a layer is to fill. */
function spanOf(
  kind: Kind,
  { layer, begin, times }: LayerPlan,
  n: number,
  { recipe, rate }: Job,
): { span: Span; usual: boolean } {
  const { seconds } = layer
  const longest = MOST_MADE / times.length
  const loop = recipe.loop === true
  const all = recipe.seconds
  const round = goesRound(kind, layer, { loop, seconds: all })
  const span = (length: number): Span => ({
    rate,
    frames: Math.max(1, Math.round(length * rate)),
    round,
  })
  if (round) return { span: span(all ?? LONGEST), usual: false }
  if (seconds !== undefined) return { span: span(Math.min(seconds, longest)), usual: false }
  // After the sound is over nothing of it is heard, so nothing of it is made.
  const left = all === undefined || loop ? LONGEST : all - begin - times[n]
  // One that goes on goes on until the sound ends, where the sound has an end and it comes once.
  const goesOn = kind.lasts === 'goes on'
  const usual = goesOn && (all === undefined || layer.repeat !== undefined)
  return { span: span(Math.min(left, longest)), usual }
}

/**
 * How often what comes the `n`th time is halved, so that its samples hold it:
 * a layer that comes 24 dB louder each time is past them after 32 times. A
 * sample that is halved loses nothing, so what they hold anyway stays the same
 * to the last bit.
 */
function halvings(repeat: Repeat | undefined, n: number): number {
  const louder = (-(repeat?.fall ?? 0) * n) / DOUBLED_DB
  return Math.max(0, Math.ceil(louder) - MOST_DOUBLED)
}

/** One time of a layer, halved as often as `halvings` says. */
interface Once {
  readonly sound: Sides
  /** The power of its loudest moment as it is laid into the layer. */
  readonly power: number
}

async function makeOnce(plan: LayerPlan, n: number, job: Job): Promise<Once> {
  const { layer, name } = plan
  const { rate, breathe } = job
  const kind = KINDS[layer.kind]
  const { span, usual } = spanOf(kind, plan, n, job)
  const differs = (what: string): number => {
    const here = variety(job) * swing(job, name, what)
    const again = n === 0 ? 0 : (layer.repeat?.vary ?? USUAL_VARY) * swing(job, name, n, what)
    return Math.min(1, Math.max(-1, here + again))
  }
  // One variation is higher than another as a whole: layers that are in tune stay so.
  const tuned = variety(job) * swing(job, 'pitch')
  const again = n === 0 ? 0 : (layer.repeat?.vary ?? USUAL_VARY) * swing(job, name, n, 'pitch')
  const most = typeof kind.detune === 'number' ? kind.detune : kind.detune(layer)
  const semitones = (layer.repeat?.climb ?? 0) * n + most * (tuned + again)
  const shift = 2 ** (semitones / 12)

  const take = takeHandles(kind.handles, layer, { round: span.round, shift, nudge: differs })
  const frames = usual
    ? Math.min(span.frames, Math.max(1, Math.round((kind.seconds?.(take) ?? 1) * rate)))
    : span.frames
  const chance = (...purpose: (string | number)[]) =>
    seededRandom(seedOf(job), job.variation, name, n, ...purpose)
  const made = await kind.make({
    take,
    span: { ...span, frames },
    seconds: layer.seconds,
    shift,
    chance,
    fixed: (...purpose) => seededRandom(seedOf(job), name, ...purpose),
    breathe,
    sounds: job.sounds,
    sliceMs: job.sliceMs,
    signal: job.signal,
  })
  await breathe()
  const width = layer.width ?? kind.width(take)
  const sound = shaped(made, layer, { ...span, frames }, kind.attack, width, chance('width'))
  await breathe()
  const gain = factor(LEVEL_DB * differs('level') - (layer.repeat?.fall ?? 0) * n)
  return leveledOnce(sound, layer, gain / 2 ** halvings(layer.repeat, n), span)
}

/** What a kind made, as the layer asks for it: how wide, between which frequencies, and with no step at its ends. */
function shaped(
  made: Channels,
  layer: SoundLayer,
  asked: Span,
  attack: number,
  width: number | undefined,
  chance: Chance,
): Sides {
  const { rate, round } = asked
  const cut = made[0].length >= asked.frames
  for (const x of made) highPass(x, asked, LOWEST_HZ)
  const kept = round ? made : shortened(made, goneAt(made, rate, GONE_DB))
  const span = { ...asked, frames: kept[0].length }
  const sound = wide(kept, width, span, chance)
  if (layer.reverse) for (const x of sound) x.reverse()
  filtered(sound, layer, span)
  // No end of it is a step. One that was stopped while it sounded is let go of a little more slowly.
  const letGo = cut && !layer.fade ? Math.min(0.05, span.frames / rate / 5) : 0.004
  if (!round) faded(sound, attack, letGo, rate)
  return sound
}

/** As loud as the layer asks for it, and coming and going as it asks for it. */
function leveledOnce(sound: Sides, layer: SoundLayer, gain: number, { rate, round }: Span): Once {
  const power = loudestPower(sound, rate, round)
  if (power <= 1e-20) return { sound, power: 0 }
  const still = typeof layer.level === 'number' ? factor(layer.level) : 1
  scaled(sound, Math.sqrt(POWER / power) * gain * still)
  let loudest = POWER * (gain * still) ** 2
  if (layer.level !== undefined && typeof layer.level !== 'number') {
    const decibels = curve(layer.level, { round })
    for (const x of sound) leveled(x, (share) => factor(decibels(share)))
    loudest = loudestPower(sound, rate, round)
  }
  if (!round && layer.fade) faded(sound, ...layer.fade, rate)
  return { sound, power: loudest }
}

const shortened = (sound: Channels, frames: number): Channels => {
  const [left, right] = sound
  const end = Math.max(1, frames)
  if (end >= left.length) return sound
  return right ? [left.slice(0, end), right.slice(0, end)] : [left.slice(0, end)]
}

/** A left and a right as wide as was asked for. */
function wide(made: Channels, width: number | undefined, span: Span, chance: Chance): Sides {
  const [mid, other] = made
  if (width === undefined || (other === undefined && width === 0)) {
    return [mid, other ?? mid.slice()]
  }
  const [left, right = left] = other === undefined ? widened(mid, span, chance) : made
  for (let i = 0; i < left.length; i += 1) {
    const middle = (left[i] + right[i]) / 2
    const side = ((left[i] - right[i]) / 2) * width
    left[i] = middle + side
    right[i] = middle - side
  }
  return [left, right]
}

function filtered(sound: Sides, { lowCut, highCut }: SoundLayer, span: Span): void {
  const cut = (amount: Amount): Moving =>
    typeof amount === 'number' ? amount : curve(amount, { round: span.round, ratio: true })
  for (const x of sound) {
    // Twice, each at its own resonance, is a slope of 24 dB an octave that is flat up to its corner.
    for (const q of [0.541, 1.307]) {
      if (lowCut !== undefined) highPass(x, span, cut(lowCut), q)
      if (highCut !== undefined) lowPass(x, span, cut(highCut), q)
    }
  }
}

/**
 * How much louder the loudest moment of a sound is with the cuts of a layer
 * than without them, in dB, so mostly less than nothing. A layer is brought to
 * its loudness after them, so whoever cuts one sound in two has to know.
 */
export function cutBy(layer: SoundLayer, { channels, sampleRate }: PlanarAudio): number {
  const [left, right = left] = channels
  const sound: Sides = [left.slice(), right.slice()]
  filtered(sound, layer, { rate: sampleRate, frames: left.length, round: false })
  return 10 * Math.log10(loudestPower(sound, sampleRate) / loudestPower([left, right], sampleRate))
}

/**
 * The gains of one time of a layer by where it stands: far from the one before
 * it, and nowhere twice. Drawn as its waits are, by how often it comes, so that
 * the parts of one event stand at one place where they are spread as far.
 */
function stands(repeat: Repeat | undefined, n: number, job: Job): readonly [number, number] {
  if (!repeat?.spread) return [1, 1]
  const begins = seededUnit(seedOf(job), job.variation, 'side', ...[repeat.every].flat())
  return gains(repeat.spread * (2 * ((begins + n * 0.618034) % 1) - 1))
}

/** Frames over which a place that moves is taken as still. */
const STEP = 64

/**
 * Moves a sound to its place, in place. Its middle goes there as it is, and
 * what makes it wide draws in as it nears a side, where there is no room for
 * it.
 */
function panned([left, right]: Sides, pan: Amount, round: boolean): void {
  const frames = left.length
  const at = curve(pan, { round })
  for (let start = 0; start < frames; start += STEP) {
    const [l, r] = gains(at((start + STEP / 2) / frames))
    const room = Math.sqrt(Math.max(0, l * r))
    const end = Math.min(frames, start + STEP)
    for (let i = start; i < end; i += 1) {
      const middle = (left[i] + right[i]) / 2
      const side = ((left[i] - right[i]) / 2) * room
      left[i] = l * middle + side
      right[i] = r * middle - side
    }
  }
}
