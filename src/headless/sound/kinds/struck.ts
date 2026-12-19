// One thing hits another. How long the two touch is what the hardness says: a
// hand stays for hundredths of a second and a hammer is gone at once, and
// what is slower than the touch is all that is set going by it. So a soft hit
// is dull because it is soft.

import { bodyModes, type BodyOptions, MATERIALS } from '../materials'
import {
  along,
  between,
  type Chance,
  type Channels,
  dying,
  highPass,
  lay,
  lowPass,
  type Mode,
  noise,
  ringing,
  rmsOf,
  type Span,
  touch,
} from '../shape'
import { amount, begun, defineKind, ownPitch, word } from './kind'

export const struck = defineKind({
  about: 'One thing hits another, and rings: a knock, a clang, a click, a drum, a bell.',
  handles: {
    material: word('what is struck', 'a material', MATERIALS, 'wood'),
    size: amount('from a pin to a gate', 0.4, { varies: 0.05 }),
    pitch: ownPitch('its lowest note, in place of the one its size gives', {
      least: 20,
      most: 12_000,
    }),
    hardness: amount('of what hits it, from a hand to a hammer', 0.6, { varies: 0.25 }),
    ring: amount('from held still to free to ring', 0.5),
    hollow: amount('from solid to a box or a barrel', 0.2),
    rattle: amount('loose parts after the hit, from none to many', 0),
    bend: amount('how far its pitch falls after the hit, from not at all to two octaves', 0),
  },
  lasts: 'rings out',
  width: ({ size }) => 0.1 + 0.5 * size,
  attack: 0.001,
  air: 0.25,
  // Struck on a note it is an instrument, and stays in tune with a tone beside it.
  detune: ({ pitch }) => (pitch === undefined ? 2 : 0.5),
  make({ take, span, shift, chance, fixed }) {
    const { size, hardness, rattle, bend } = take
    const { rate } = span
    const body: BodyOptions = { ...take, shift }
    const modes = bodyModes(body, fixed('tones'), chance('hit'))
    const contact = contactOf(size, hardness)
    const loose = rattle > 0 ? looseParts(rattle, size, chance('loose')) : []
    const last = loose.reduce((most, { hits }) => Math.max(most, hits[hits.length - 1].at), 0)
    const seconds = Math.max(contact + longestOf(modes), last + 0.4)
    const own: Span = {
      rate,
      frames: Math.max(1, Math.min(span.frames, Math.ceil(seconds * rate))),
      round: false,
    }

    const drive = push(contact, hardness, own, chance('grit'))
    // One that is higher than anything can be heard has no tones at all.
    const falls = bend > 0 && modes.length > 0
    const out = ringing(drive, modes, own, falls ? falling(bend, modes[0].hz) : undefined)
    // What is smaller than a wave of the air hardly moves it: nothing is heard under the lowest tone.
    const lowest = modes.reduce((least, { hz }) => Math.min(least, hz), Infinity)
    for (const x of out) highPass(x, own, 0.6 * lowest)
    const start = Math.round(0.012 * rate)
    const strength = rmsOf(out[0].subarray(0, start))
    contactNoise(out, own, strength, contact, take, chance('click'))

    const loudest = peakOf(out[0])
    // On a thing that is held still they are held stiller yet: a tick each, and no tone.
    const held = Math.min(0.1 + 0.5 * take.ring, 7.5 * take.ring - 0.25)
    loose.forEach(({ hits }, part) => {
      // On a large thing no two of them are of one size, or they would all sing one tone.
      const unlike = SIZES[part % SIZES.length] ** along(size, ...LARGE)
      const small = { ...body, size: 0.45 * unlike * size, hollow: 0, pitch: undefined, ring: held }
      const tones = bodyModes(small, fixed('part', part), chance('part', part))
      const knocks = new Float32Array(own.frames)
      const short = contactOf(0.4 * size, Math.max(0.5, hardness))
      for (const hit of hits) touch(knocks, own, hit.at * rate, short, hit.strength)
      const [left, right = left] = ringing(knocks, tones.slice(0, 12), own)
      const together = Math.min(1, Math.sqrt(3 / loose.length))
      const gain =
        (together * loudest * begun(rattle) * (0.08 + 0.55 * rattle ** 1.4)) / peakOf(left)
      lay(out[0], left, 0, gain)
      if (out[1]) lay(out[1], right, 0, gain)
    })
    return out
  },
})

/** Seconds that two things touch: a small hard one is gone soonest. */
const contactOf = (size: number, hardness: number): number =>
  0.009 * 0.014 ** hardness * (0.4 + 1.2 * size)

/**
 * What the two do to each other while they touch. They meet faster than they
 * part: a push that came and went evenly would leave out a tone here and
 * there, another one for every length of it. And they are no rougher than the
 * touch is short, since what is soft gives way to what is rough.
 */
function push(contact: number, hardness: number, span: Span, chance: Chance): Float32Array {
  // Half as long again, for what is left of it once it is smoothed.
  const drive = new Float32Array(Math.max(1, Math.ceil(1.5 * contact * span.rate)))
  touch(drive, span, 0, contact, 0.6, { amount: 0.5 * hardness ** 2, chance })
  touch(drive, span, 0, 0.45 * contact, 0.4)
  return lowPass(drive, span, 5 / contact)
}

/** Seconds until none of the modes is heard any more, each from where it begins. */
function longestOf(modes: readonly Mode[]): number {
  let loudest = 0
  for (const { level } of modes) loudest = Math.max(loudest, Math.abs(level))
  let longest = 0
  for (const { level, ring } of modes) {
    const over = 75 + 20 * Math.log10(Math.abs(level) / loudest + 1e-9)
    longest = Math.max(longest, (ring * over) / 60)
  }
  return longest
}

/** What every pitch is multiplied by so long after the hit: a stretched skin is tighter while it is pushed in. */
function falling(bend: number, lowest: number): (seconds: number) => number {
  const over = 4 ** bend - 1
  const slow = 0.02 + 2.2 / lowest
  return (seconds) => 1 + over * Math.exp(-seconds / slow)
}

const peakOf = (x: Float32Array): number =>
  x.reduce((most, sample) => Math.max(most, Math.abs(sample)), 1e-9)

/** The grain of two surfaces and the air between them: a moment of noise as they meet, no higher than the touch is short. */
function contactNoise(
  out: Channels,
  { rate, frames }: Span,
  strength: number,
  contact: number,
  { size, hardness }: { readonly size: number; readonly hardness: number },
  chance: Chance,
): void {
  const seconds = 0.004 + 0.012 * size + contact
  const span: Span = { rate, frames: Math.min(frames, Math.ceil(2 * seconds * rate)), round: false }
  const top = Math.min(16_000, 0.9 / contact)
  for (const x of out) {
    const grain = dying(noise(span, chance, 'white'), rate, seconds)
    lowPass(grain, span, top)
    highPass(grain, span, 0.12 * top)
    const into = Math.min(grain.length, Math.ceil(0.5 * contact * rate))
    for (let i = 0; i < into; i += 1) grain[i] *= i / into
    lay(x, grain, 0, (strength * (0.2 + 0.45 * hardness)) / (rmsOf(grain) + 1e-9))
  }
}

/** How large each of the loose parts of a large thing is, as a share of what those of a small one are. */
const SIZES = [1, 0.45, 1.35, 0.7, 1.7, 0.25, 1.15]
/** From which size a thing begins to be large, and where it is. */
const LARGE = [0.6, 0.8] as const

interface Loose {
  readonly hits: readonly { readonly at: number; readonly strength: number }[]
}

/** When each loose part hits after the thing was hit: it bounces, sooner and weaker each time, and sooner where all of it is small. */
function looseParts(rattle: number, size: number, chance: Chance): Loose[] {
  // A large thing has more of them.
  const parts = 1 + Math.round((2 + 3 * along(size, ...LARGE)) * rattle)
  const times = 2 + Math.round((14 * rattle) / parts)
  const pace = 0.1 * 8 ** size
  return Array.from({ length: parts }, () => {
    let at = pace * between(chance, 0.03, 0.09)
    let wait = pace * between(chance, 0.07, 0.15)
    let strength = between(chance, 0.6, 1)
    const hits = []
    for (let n = 0; n < times; n += 1) {
      hits.push({ at, strength: strength * between(chance, 0.6, 1.2) })
      at += wait * between(chance, 0.75, 1.25)
      wait = Math.max(0.006, wait * between(chance, 0.74, 0.95))
      strength *= between(chance, 0.75, 0.95)
    }
    return { hits }
  })
}
