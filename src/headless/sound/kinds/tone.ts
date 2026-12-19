// An electronic tone. It is read from a table that holds one cycle with as
// many harmonics as fit under the top of the rate and no more, so that
// nothing folds back as a wrong note, however high it goes. All that moves is
// worked out every few frames: the pitch, what sways it, the level.
//
// A sine that is brighter than a plain one leans into its own cycle instead,
// and what that adds is held by nothing. At 48 kHz it folds back once the pitch
// is over some 5,000 Hz: at its brightest 57 dB under a tone of 5,000 Hz, and
// 8 dB under one of 11,000.
//
// In a loop every voice is tuned by a hair, so that it has gone round a whole
// number of times when the loop has.

import { Fft } from '../../../core/devices/native/cleanup/fft'
import { along, type Channels, gains, lowPass, noise, type Over, type Span, wander } from '../shape'
import { mostOf } from '../shapes/most'
import { amount, type Ask, defineKind, flag, glide, moving, type PitchOver, word } from './kind'

const WAVES = ['sine', 'triangle', 'square', 'saw', 'pulse', 'noise'] as const
type Wave = (typeof WAVES)[number]

const handles = {
  wave: word('what it is made of', 'a wave', WAVES, 'sine'),
  pitch: glide('its pitch, or several it glides through', 'A4', { least: 10, most: 16_000 }),
  steps: flag('several pitches are jumped to one by one, and not glided through', false),
  brightness: moving('from dull to bright; a sine is plain up to 0.6 and richer above', 0.6),
  wobble: moving(
    'how far its pitch sways, from not at all to an octave each way, and a semitone at 0.3',
    0,
  ),
  wobbleRate: moving('how fast it sways', 6, { least: 0.05, most: 200, unit: 'Hz' }),
  flutter: moving('how far its level sways, from not at all to silence', 0),
  flutterRate: moving('how fast its level sways', 8, { least: 0.05, most: 200, unit: 'Hz' }),
  metal: moving('from a plain tone to a bell-like mixture', 0),
  voices: amount('from one to many a little out of tune', 0),
  pluck: amount('from held to dying away at once', 0),
}

/** How far up a tone is let through, in hertz: a low one at its dullest, and any at its brightest. */
const DULLEST = 150
const BRIGHTEST = 19_200
/** Seconds in which a pluck falls 60 dB: from several to a tap. */
const dyingOf = (pluck: number): number => 3.6 * 0.02 ** pluck

export const tone = defineKind({
  about: 'An electronic tone: for interfaces, alarms, lasers, magic, risers.',
  handles,
  lasts: 'goes on',
  seconds: ({ pluck, pitch, steps }) => {
    const jumps = steps ? 0.09 * (pitch.points.length - 1) : 0
    return pluck > 0 ? jumps + dyingOf(pluck) : Math.max(0.3, 1.5 * jumps)
  },
  width: ({ voices }) => (voices > 0 ? 0.4 + 0.4 * voices : 0),
  attack: 0.001,
  air: 0,
  detune: 0.5,
  async make(ask) {
    const { take, span, chance, breathe } = ask
    const moves = movesOf(ask)
    const { wave, brightness, pluck, voices } = take
    const wide = voices > 0
    const out: Channels = wide
      ? [new Float32Array(span.frames), new Float32Array(span.frames)]
      : [new Float32Array(span.frames)]
    if (wave === 'noise') heldNoise(out, span, moves, chance)
    else {
      const many = 1 + Math.round(6 * voices)
      const draw = chance('voices')
      const cents = 5 + 25 * voices
      for (let n = 0; n < many; n += 1) {
        const off = many === 1 ? 0 : (2 * n) / (many - 1) - 1
        // One of each two stands on either side, and every second two the other way about.
        const pair = Math.min(n, many - 1 - n)
        const voice: Voice = {
          wave,
          ratio: 2 ** ((off * cents) / 1200),
          level: 1 / Math.sqrt(many),
          // One alone begins its cycle at zero. Many begin anywhere, or they would start as a click.
          phase: many === 1 ? 0 : draw(),
          side: pair % 2 === 0 ? off : -off,
        }
        add(out, span, ...wavering(ask, moves, voice, { n, many }))
        await breathe()
      }
    }
    const corner: Over = (share) => {
      // Dull is its own pitch and hardly more, so there is as much to open over a high one as over a low one.
      const dull = Math.max(DULLEST, 1.3 * take.pitch(share))
      // What is plucked is brightest when it is touched.
      const closes = pluck > 0 ? 0.35 + 0.65 * Math.sqrt(moves.level(share)) : 1
      return Math.max(dull, dull * (BRIGHTEST / dull) ** brightness(share) * closes)
    }
    for (const x of out) {
      lowPass(x, span, corner)
      await breathe()
    }
    if (wave !== 'noise') await bells(out, ask, moves)
    return out
  },
})

type ToneAsk = Ask<typeof handles>

/** Frames between two looks at what moves. */
const STEP = 16

/** What moves, looked at every `STEP` frames. */
interface Moves {
  /** In hertz, at the start of each step and at the end of the last. */
  readonly hz: Float64Array
  readonly gain: Float64Array
  /** How much a sine leans into its own cycle, which is what makes it richer. */
  readonly lean: Float64Array
  /** The level a pluck has at a share of the way, without what sways it. */
  readonly level: Over
}

function movesOf({ take, span }: ToneAsk): Moves {
  const { pitch, steps, wobble, wobbleRate, flutter, flutterRate, brightness, pluck } = take
  const { frames, rate } = span
  const count = Math.ceil(frames / STEP)
  const hz = new Float64Array(count + 1)
  const gain = new Float64Array(count + 1)
  const lean = new Float64Array(count + 1)
  const sway = swaying(wobbleRate, span, count)
  const beat = swaying(flutterRate, span, count)
  const jumped = steps ? jumping(pitch) : pitch
  const level = plucked(pitch, steps, pluck, span)
  for (let n = 0; n <= count; n += 1) {
    // In a loop the very end is the very start.
    const share = span.round && n === count ? 0 : Math.min(1, (n * STEP) / frames)
    const depth = wobble(share)
    hz[n] = jumped(share) * 2 ** (depth * depth * sway[n])
    gain[n] = level(share) * (1 - flutter(share) * (0.5 - 0.5 * beat[n]))
    lean[n] = take.wave === 'sine' ? Math.max(0, (brightness(share) - 0.6) / 0.4) * 1.3 : 0
  }
  if (pluck === 0 && !span.round) rise(gain, 0.004 * rate)
  return { hz, gain, lean, level }
}

/** Comes in over so many frames. */
function rise(gain: Float64Array, frames: number): void {
  const steps = Math.max(1, Math.round(frames / STEP))
  for (let n = 0; n < Math.min(steps, gain.length); n += 1) gain[n] *= n / steps
}

/** A sine whose pace can move, a whole number of times round a loop. */
function swaying(pace: Over, span: Span, count: number): Float64Array {
  const turns = new Float64Array(count + 1)
  const each = STEP / span.rate
  for (let n = 0; n < count; n += 1) turns[n + 1] = turns[n] + pace(n / count) * each
  const all = turns[count]
  const fit = span.round ? Math.max(1, Math.round(all)) / all : 1
  return turns.map((turn) => Math.sin(2 * Math.PI * turn * fit))
}

/** Each pitch for an even share of the way, and then the next. */
function jumping({ points }: PitchOver): Over {
  const { length } = points
  return (share) => points[Math.min(length - 1, Math.floor((share % 1) * length + 1e-9))]
}

/**
 * The level of something plucked: up at once, then down. With steps it is
 * plucked again at each new pitch, and a pitch that comes twice is held.
 */
function plucked({ points }: PitchOver, steps: boolean, pluck: number, span: Span): Over {
  if (pluck === 0) return () => 1
  const seconds = span.frames / span.rate
  const fall = Math.log(1000) / dyingOf(pluck)
  const attack = 0.004 - 0.003 * Math.min(1, pluck * 1.4)
  const each = seconds / points.length
  const again = steps
    ? points.flatMap((hz, n) => (n === 0 || hz !== points[n - 1] ? [n * each] : []))
    : [0]
  const last = seconds - again[again.length - 1]
  return (share) => {
    const at = Math.min(1, share) * seconds
    let n = again.length - 1
    while (n > 0 && again[n] > at + 1e-9) n -= 1
    const since = at - again[n]
    // What is still left of the one before it, which in a loop is the end of the round before.
    const before = n > 0 ? again[n] - again[n - 1] : last
    const left = n > 0 || span.round ? Math.exp(-fall * before) : 0
    if (since < attack) return left + (1 - left) * (since / attack)
    return Math.exp(-fall * (since - attack))
  }
}

/** How often two voices beat at which a few of them begin to be heard as a tremble, and are one, in hertz. */
const TREMBLES = [3, 5] as const
/** At how many voices, as `voices` says it, they begin to be more than a few, and are many. */
const FEW = [0.45, 0.65] as const
/** How strong the others are beside the one that leads, where all would tremble. */
const BESIDE = 0.12

/**
 * One voice of several. As far out of tune as it is said, two voices that are
 * high beat many times a second, and as evenly as a machine. Where there are
 * only a few, one of them leads then, and the others stay so near to it that
 * they are heard as a slow waver that is never twice alike.
 */
function wavering(
  { take, span, chance }: ToneAsk,
  moves: Moves,
  voice: Voice,
  { n, many }: { n: number; many: number },
): readonly [Moves, Voice] {
  const { voices, pitch } = take
  if (many === 1 || voices >= FEW[1]) return [moves, voice]
  const next = 2 ** ((2 * (5 + 25 * voices)) / (many - 1) / 1200) - 1
  const few = 1 - along(voices, ...FEW)
  const near: Over = (share) => few * along(pitch(share) * next, ...TREMBLES)
  if (mostOf(near) === 0) return [moves, voice]
  // The others step back first and come nearer to its pitch then. The other way about they would
  // beat more slowly than they did while they are as loud as it, which is a deeper tremble yet.
  const back: Over = (share) => along(near(share), 0, 0.5)
  const nearer: Over = (share) => along(near(share), 0.5, 1)
  const leads = n === (many - 1) >> 1
  const drifts = wander(chance('drifts', n), span, 0.7)
  // On either side of it, and each at a pace of its own.
  const beats: Over = (share) =>
    leads ? 0 : (n % 2 === 0 ? 1 : -1) * (1.2 + 0.5 * n + 0.9 * drifts(share))
  const last = moves.hz.length - 1
  const hz = moves.hz.map((of, at) => {
    const share = span.round && at === last ? 0 : at / last
    const by = nearer(share)
    return of * voice.ratio ** (1 - by) + by * beats(share)
  })
  const beside: Over = (share) => 1 - back(share) * (1 - BESIDE)
  // As far as the other half of a pair is gone, the one that leads has nothing against it and goes to the middle.
  const aside: Over = (share) => 1 - (2 / Math.PI) * Math.acos(beside(share) ** 2)
  return [
    { ...moves, hz },
    { ...voice, ratio: 1, ...(leads ? { aside } : { own: beside }) },
  ]
}

interface Voice {
  readonly wave: Exclude<Wave, 'noise'>
  /** What its pitch is of the pitch of all. */
  readonly ratio: number
  readonly level: number
  /** Where in its cycle it begins, 0 to 1. */
  readonly phase: number
  readonly side: number
  /** A level of its own besides, at a share of the way. */
  readonly own?: Over
  /** How far it is at its side, at a share of the way, where it does not stay there. */
  readonly aside?: Over
}

/** Frames in one cycle of a table. */
const CYCLE = 4096
/** How many harmonics the tables hold: each has half an octave more than the one before. */
const HARMONICS = [1, 2, 3, 4, 6, 8, 11, 16, 23, 32, 45, 64, 91, 128, 181, 256, 340]

/** One voice added to `out`. */
function add(out: Channels, span: Span, moves: Moves, voice: Voice): void {
  const { rate, frames, round } = span
  const { hz, gain, lean } = moves
  const steps = hz.length - 1
  const [left, right] = out
  const sides = right ? gains(voice.side) : ([1, 0] as const)
  const tables = new Map<number, Float32Array>()
  const tableFor = (pitch: number): Float32Array | undefined => {
    const most = (0.49 * rate) / pitch
    let which = -1
    while (which + 1 < HARMONICS.length && HARMONICS[which + 1] <= most) which += 1
    if (which < 0) return undefined
    const made = tables.get(which) ?? cycleOf(voice.wave, HARMONICS[which])
    tables.set(which, made)
    return made
  }

  // Every pitch times this: in a loop, what makes its cycles come out whole.
  let fit = voice.ratio / rate
  if (round) {
    let cycles = 0
    for (let n = 0; n < steps; n += 1) {
      const count = Math.min(STEP, frames - n * STEP)
      cycles += count * hz[n] + ((hz[n + 1] - hz[n]) * (count - 1)) / 2
    }
    fit *= Math.max(1, Math.round(cycles * fit)) / (cycles * fit)
  }

  let phase = voice.phase
  let before: Float32Array | undefined
  for (let n = 0; n < steps; n += 1) {
    const start = n * STEP
    const count = Math.min(STEP, frames - start)
    const table = tableFor(Math.max(hz[n], hz[n + 1]) * fit * rate)
    const was = before ?? table
    let turn = hz[n] * fit
    const faster = ((hz[n + 1] - hz[n]) * fit) / count
    const own = voice.own?.(start / frames) ?? 1
    const [l, r] = right && voice.aside ? gains(voice.side * voice.aside(start / frames)) : sides
    let level = gain[n] * voice.level * own
    const louder = (gain[n + 1] * voice.level * own - level) / count
    const leans = lean[n] / (2 * Math.PI)
    for (let i = 0; i < count; i += 1) {
      if (table && was) {
        let at = phase * CYCLE
        if (leans > 0) at = (phase + leans * table[Math.floor(at)] + 1) * CYCLE
        const whole = Math.floor(at)
        const along = at - whole
        const place = whole % CYCLE
        let y = table[place] + (table[place + 1] - table[place]) * along
        if (was !== table) {
          // A harmonic that has no room any more goes over one step, and not from one frame to the next.
          const old = was[place] + (was[place + 1] - was[place]) * along
          y = old + (y - old) * (i / count)
        }
        left[start + i] += l * level * y
        if (right) right[start + i] += r * level * y
      }
      phase += turn
      phase -= Math.floor(phase)
      turn += faster
      level += louder
    }
    before = table
  }
}

/** One cycle of a wave with so many harmonics, and its first frame once more at its end. */
function cycleOf(wave: Voice['wave'], harmonics: number): Float32Array {
  const re = new Float64Array(CYCLE)
  const im = new Float64Array(CYCLE)
  for (let k = 1; k <= harmonics; k += 1) {
    const [sine, cosine] = harmonicOf(wave, k)
    re[k] = cosine / 2
    re[CYCLE - k] = cosine / 2
    im[k] = -sine / 2
    im[CYCLE - k] = sine / 2
  }
  new Fft(CYCLE).inverse(re, im)
  const cycle = new Float32Array(CYCLE + 1)
  for (let i = 0; i <= CYCLE; i += 1) cycle[i] = re[i % CYCLE] * CYCLE
  return cycle
}

/** The share of a pulse's cycle that is up. */
const PULSE = 0.22

/** How much of harmonic `k` a wave has, as a sine and as a cosine. */
function harmonicOf(wave: Voice['wave'], k: number): readonly [sine: number, cosine: number] {
  switch (wave) {
    case 'sine':
      return [k === 1 ? 1 : 0, 0]
    case 'triangle':
      return [k % 2 === 0 ? 0 : ((k % 4 === 1 ? 1 : -1) * 0.81) / (k * k), 0]
    case 'square':
      return [k % 2 === 0 ? 0 : 0.9 / k, 0]
    case 'saw':
      return [0.6 / k, 0]
    case 'pulse':
      return [0, (1.1 * Math.sin(Math.PI * k * PULSE)) / k]
  }
}

/** The tones of struck metal over the pitch, as multiples of it, with how strong each is. */
const BELLS = [
  [2.756, 0.62],
  [4.07, 0.3],
  [5.404, 0.34],
  [6.98, 0.16],
  [8.933, 0.16],
] as const

async function bells(out: Channels, { take, span, breathe }: ToneAsk, moves: Moves): Promise<void> {
  const { metal, pluck } = take
  if (mostOf(metal) === 0) return
  const plain = { ...moves, lean: new Float64Array(moves.lean.length) }
  for (const [n, [ratio, level]] of BELLS.entries()) {
    add(out, span, plain, {
      wave: 'sine',
      ratio,
      level,
      phase: 0,
      // The lowest is as strong as all the others, so they stand across from it.
      side: n === 0 ? 0.3 : -0.5,
      // The higher, the sooner it has died, as in the metal itself.
      own: (share) =>
        metal(share) * (pluck > 0 ? moves.level(share) ** (0.35 * Math.sqrt(ratio)) : 1),
    })
    await breathe()
  }
}

/** Clocks in one cycle of the pitch: what makes noise of a pitch that is heard to glide. */
const CLOCKS = 12

/** Noise that holds each value until the next tick of a clock, which goes with the pitch. */
function heldNoise(
  out: Channels,
  span: Span,
  { hz, gain }: Moves,
  chance: ToneAsk['chance'],
): void {
  const { rate, frames } = span
  out.forEach((x, side) => {
    const white = noise(span, chance('noise', side))
    let held = white[0]
    let clock = 0
    for (let i = 0; i < frames; i += 1) {
      const n = Math.floor(i / STEP)
      const along = (i - n * STEP) / STEP
      clock += (CLOCKS * hz[n]) / rate
      if (clock >= 1) {
        clock -= Math.floor(clock)
        held = white[i]
      }
      x[i] = 0.5 * held * (gain[n] + (gain[n + 1] - gain[n]) * along)
    }
  })
}
