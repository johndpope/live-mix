// What is heard when one key is struck. An instrument is played by its keys,
// and what a key sounds is its maker's business: it can be an octave under
// the note that is written, have a fifth over it, or be a bell whose third
// rings as loud as its note. None of that is in the document. So the sound of
// one key is taken apart into its partials, and they are given to as few tones
// as explain them, the key before any other.
//
// It is looked at twice. A long look parts what lies close together. A short
// one has what is over soon, which the long one hears as too soft.

import { type PlanarAudio } from '../../core/render/encode'
import {
  centsBetween,
  dB,
  type Look,
  LOWEST_HZ,
  type Partial,
  partedBy,
  partialsOf,
  powerIn,
} from './partials'
import { beginOf, togetherOf, traceOf } from './traces'
import { type KeyTone } from './types'

/** From when on it is looked at, and for how long, in seconds. What only strikes is over before. */
const LOOKS: readonly Look[] = [
  { from: 0.05, lasts: 1 },
  { from: 0.03, lasts: 0.3 },
]
/** In less than this no tone is told, in seconds. */
const LEAST_SEC = 0.03
/**
 * A partial is a tone's own where it is no further than this from a multiple
 * of it, in cents. What is not the key is held to less, or two partials of a
 * bar of metal would be a tone.
 */
const NEAR_CENTS = { key: 45, other: 20 } as const
/**
 * How far a tone is looked for from the key, and one beside it from the
 * first, in half steps: two octaves, and for a lone partial one. What lies
 * further off is a glint, or a sound that asks nothing of its key.
 */
const REACH = { tone: 25, lone: 12.5 } as const
/** The multiples of a tone that count. Higher ones lie so close together that any partial is near to one. */
const MULTIPLES = 12
/** How soft a partial may be beside the loudest of a tone for its multiple to be there, in dB. */
const THERE_DB = 30
/** How much a tone counts for less where the lowest of its partials is not there. */
const HEADLESS = 0.7
/**
 * The key is heard without its lowest partial where it has odd ones that are
 * softer than its loudest by no more than this, in dB: no octave has those.
 */
const ODD_DB = 20
/** How much more the key counts for than any other tone, and how much less a lone partial that is not the key. */
const FOR_THE_KEY = 1.3
const LONE = 0.5
/** A tone that is softer than the loudest by more than this is none beside it, and there are no more than so many. */
const BESIDE_DB = { tone: 12, lone: 10 } as const
const MOST_TONES = 4
/** Two tones that are no further apart than this are one that wavers, in cents. */
const SAME_CENTS = 75
/** Two that are not heard together for so long are not two at once, in seconds. */
const AT_ONCE_SEC = 0.12
/** How sure a tone of one partial is beside one of several. */
const LONE_SURE = 0.7
/** Where less than this of what is heard is partials, it is noise with a colour, and no note. */
const LEAST_SHARE = 0.3
/** The least that is taken to be left of a tone in the sum of both sides: no more than 90 dB are lost. */
const LEAST_LEFT = 1e-9

/** A tone that partials are given to, and how much of them it explains. */
interface Tone {
  readonly hz: number
  readonly own: readonly Partial[]
  readonly power: number
  readonly explains: number
}

/** A tone as it was heard in one look: how strong beside the loudest there, and how surely. */
interface Heard {
  readonly tone: Tone
  readonly strength: number
  readonly sure: number
}

/**
 * The tones of a sound that a key makes, the one it is heard as first. None
 * where nothing within two octaves of the key is a tone, or where noise covers
 * it. `key` is its MIDI note, and the sound begins with its stroke.
 */
export function tonesOf(audio: PlanarAudio, key: number): KeyTone[] {
  const keyHz = 440 * 2 ** ((key - 69) / 12)
  const [long, short] = LOOKS.map((look) => heardIn(audio, look, keyHz))
  const [main, other] = long.length > 0 ? [long, short] : [short, long]
  if (main.length === 0) return []
  const has = (all: readonly Heard[], one: Heard): Heard | undefined =>
    all.find(({ tone }) => Math.abs(centsBetween(tone.hz, one.tone.hz)) <= SAME_CENTS)
  // How loud a tone is beside the others is only told where the one that it is heard as is there too.
  const more = has(other, main[0]) ? other : []
  const tones = [
    ...main.map((one) => ({
      ...one,
      strength: Math.max(one.strength, has(more, one)?.strength ?? 0),
    })),
    ...more.filter((one) => !has(main, one)),
  ].slice(0, MOST_TONES)
  const heard = atOnce(audio, tones)
  return heard.map(({ tone, strength, sure, late }) => ({
    ...{ semitones: centsBetween(tone.hz, keyHz) / 100, strength, sure, late },
    lost: lostIn(
      tone,
      heard.flatMap((one) => (one.tone === tone ? [] : one.tone)),
    ),
  }))
}

/** How much softer a tone is in the sum of both sides, in dB: told by those of its partials that no other tone has too. */
function lostIn({ own }: Tone, others: readonly Tone[]): number {
  const isShared = ({ hz }: Partial): boolean =>
    others.some((other) => {
      const multiple = Math.max(1, Math.round(hz / other.hz))
      return Math.abs(centsBetween(hz, multiple * other.hz)) <= SAME_CENTS
    })
  const alone = own.filter((partial) => !isShared(partial))
  const told = alone.length > 0 ? alone : own
  const power = powerIn(told)
  const summed = told.reduce((sum, one) => sum + one.summed, 0)
  return 10 * Math.log10(power / Math.max(LEAST_LEFT * power, summed))
}

/** The tones of one look, the one that the key is heard as first. */
function heardIn(audio: PlanarAudio, { from, lasts }: Look, keyHz: number): Heard[] {
  const its = { from, lasts: Math.min(lasts, audio.channels[0].length / audio.sampleRate - from) }
  if (its.lasts < LEAST_SEC) return []
  const { partials, share } = partialsOf(audio, its)
  if (share < LEAST_SHARE) return []
  const tones: Tone[] = []
  let left = partials
  while (left.length > 0 && tones.length < MOST_TONES) {
    const best = tones.length === 0 ? firstTone(left, keyHz) : toneBeside(tones[0], left)
    const loudest = tones.reduce((most, { power }) => Math.max(most, power), 0)
    if (!best || best.power * dB(isLone(best) ? BESIDE_DB.lone : BESIDE_DB.tone) < loudest) break
    tones.push(best)
    // Over the multiples that count, any partial could be the tone's own.
    const over = (MULTIPLES + 0.5) * best.hz
    left = left.filter((partial) => !best.own.includes(partial) && partial.hz < over)
  }
  const loudest = tones.reduce((most, { power }) => Math.max(most, power), 0)
  const explained = powerIn(tones.flatMap(({ own }) => own)) / powerIn(partials)
  return (
    tones
      // A lone partial that is so low that this look would not part it from the next key names no key.
      .filter((tone, i) => i === 0 || !isLone(tone) || halfStepAt(tone.hz) > partedBy(its))
      .map((tone) => ({
        tone,
        // As the General MIDI curve has it: 40 dB for a tenth.
        strength: (tone.power / loudest) ** (1 / 4),
        sure: share * explained * (isLone(tone) ? LONE_SURE : 1),
      }))
  )
}

/** Those that are heard together with the first, each with how long after the earliest of them it comes. */
function atOnce(
  audio: PlanarAudio,
  tones: readonly Heard[],
): (Heard & { readonly late: number })[] {
  if (tones.length === 1) return [{ ...tones[0], late: 0 }]
  const traced = tones.map((one) => {
    const others = tones.flatMap((other) => (other === one ? [] : other.tone.own))
    return { ...one, trace: traceOf(audio, one.tone, others) }
  })
  const [first] = traced
  const together = traced.filter((one) => {
    const louder = (one.strength / first.strength) ** 4
    return one === first || togetherOf(first.trace, one.trace, louder) >= AT_ONCE_SEC
  })
  const begins = together.map(({ trace }) => beginOf(trace))
  const earliest = Math.min(...begins)
  return together.map(({ tone, strength, sure }, i) => ({
    ...{ tone, strength, sure, late: begins[i] - earliest },
  }))
}

const isLone = ({ own }: Tone): boolean => own.length === 1
const halfStepAt = (hz: number): number => hz * (2 ** (1 / 12) - 1)

/** What a key is heard as: the key before any other tone that explains as much. */
function firstTone(partials: readonly Partial[], keyHz: number): Tone | undefined {
  const key = toneAt(keyHz, partials, 'key')
  const others = loudestOf(partials)
    .flatMap((partial) => [
      ownTone(partial, partials),
      // An overtone of one whose lowest partial is not there, if it is not the only one.
      ...[2, 3]
        .flatMap((multiple) => toneAt(partial.hz / multiple, partials, 'other') ?? [])
        .filter((tone) => tone.hz >= LOWEST_HZ && !isLone(tone)),
    ])
    .filter(({ hz }) => Math.abs(centsBetween(hz, keyHz)) <= 100 * REACH.tone)
  return likeliest(key ? [{ ...key, explains: key.explains * FOR_THE_KEY }, ...others] : others)
}

/** What sounds beside the first tone, of the partials that are not its own. */
const toneBeside = (first: Tone, partials: readonly Partial[]): Tone | undefined =>
  likeliest(
    loudestOf(partials)
      .map((partial) => ownTone(partial, partials))
      .filter((tone) => {
        const reach = isLone(tone) ? REACH.lone : REACH.tone
        return Math.abs(centsBetween(tone.hz, first.hz)) <= 100 * reach
      }),
  )

const loudestOf = (partials: readonly Partial[]): Partial[] =>
  [...partials].sort((a, b) => b.power - a.power).slice(0, MULTIPLES)

/** The tone that a partial is the lowest of. */
function ownTone(partial: Partial, partials: readonly Partial[]): Tone {
  const tone = toneAt(partial.hz, partials, 'other')
  return tone && !isLone(tone)
    ? tone
    : { hz: partial.hz, power: partial.power, own: [partial], explains: partial.power * LONE }
}

const likeliest = (tones: readonly Tone[]): Tone | undefined =>
  tones.reduce<Tone | undefined>(
    (best, tone) => (tone.explains > (best?.explains ?? 0) ? tone : best),
    undefined,
  )

/** A tone at about this frequency, with the partials that are its own. Undefined where it has none. */
function toneAt(
  about: number,
  partials: readonly Partial[],
  which: keyof typeof NEAR_CENTS,
): Tone | undefined {
  const own = partials.flatMap((partial) => {
    const multiple = Math.round(partial.hz / about)
    if (multiple < 1 || multiple > MULTIPLES) return []
    const cents = centsBetween(partial.hz, multiple * about)
    return Math.abs(cents) <= NEAR_CENTS[which] ? [{ ...partial, partial, multiple, cents }] : []
  })
  if (own.length === 0) return undefined
  const power = powerIn(own)
  const loudest = Math.max(...own.map((one) => one.power))
  const there = own.filter((one) => one.power * dB(THERE_DB) >= loudest)
  const isWhole = there.some(
    (one) =>
      one.multiple === 1 ||
      (which === 'key' && one.multiple % 2 === 1 && one.power * dB(ODD_DB) >= loudest),
  )
  // Up to each multiple, what is explained counts for as much less as there are multiples missing.
  const explains = there.map(({ multiple: highest }) => {
    const upTo = there.filter(({ multiple }) => multiple <= highest)
    return (powerIn(upTo) * new Set(upTo.map(({ multiple }) => multiple)).size) / highest
  })
  const cents = own.reduce((sum, one) => sum + one.power * one.cents, 0) / power
  return {
    hz: about * 2 ** (cents / 1200),
    own: own.map(({ partial }) => partial),
    power,
    explains: Math.max(...explains) * (isWhole ? 1 : HEADLESS),
  }
}
