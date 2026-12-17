// The chords of a recording: what each stretch of it stands on.
//
// A chord is not always struck at once: it is broken into its notes, or one of
// them comes late. So a stretch is taken together before it is named, and where
// one chord ends and the next begins is settled over the whole recording: the
// borders that let every stretch be named best, with no more of them than it
// takes. A name is held against all twelve notes, those it has and those it has
// not. What the lowest note is counts for more than any other, since that is
// what a chord stands on.

import { FRAME_SEC, FROM_NOTE, NOTES, type Several, WINDOW_SEC } from './several'
import { likely } from './sure'

/** The kinds of chord that are looked for, as semitones over the root, and how much rarer each is than a triad. */
const KINDS: readonly (readonly [kind: string, tones: readonly number[], rare: number])[] = [
  ['', [0, 4, 7], 0],
  ['m', [0, 3, 7], 0],
  ['m7', [0, 3, 7, 10], 0.8],
  ['maj7', [0, 4, 7, 11], 1],
  ['7', [0, 4, 7, 10], 1],
  ['5', [0, 7], 1.6],
  ['sus4', [0, 5, 7], 2],
  ['m9', [0, 2, 3, 7, 10], 2],
  ['add9', [0, 2, 4, 7], 2.4],
  ['maj9', [0, 2, 4, 7, 11], 2.6],
  ['9', [0, 2, 4, 7, 10], 2.6],
  ['sus2', [0, 2, 7], 3],
  ['6', [0, 4, 7, 9], 3.2],
  ['dim', [0, 3, 6], 3.2],
  ['m7b5', [0, 3, 6, 10], 3.2],
  ['m6', [0, 3, 7, 9], 3.6],
  ['aug', [0, 4, 8], 4],
]

/** What is softer than this share of the loudest moment is a rest. */
const QUIET = 0.02

/** A chord, from the first part it sounds in to the last. */
export interface ChordFound {
  readonly from: number
  readonly to: number
  readonly root: number
  readonly kind: string
  /** Its notes, as semitones over the root. */
  readonly tones: readonly number[]
  /** The pitch class of the lowest note. */
  readonly bass: number
  /** How sure it is, its lowest note with it. */
  readonly sure: number
  /** How much of what sounds it does not account for, as a log of odds: 0 at best. */
  readonly missed: number
}

/** What speaks for a pitch class being played, from how strong it is beside the third strongest, as a log of odds. */
const SLOPE = 6.24
const ALWAYS = 1.86
const LEAST = 0.05
const MOST_ODDS = 3
/** The softer notes of a chord are as much in it: an amount counts by this power of its own. */
const SOFTER = 0.55
/** Under this note a look cannot part two semitones, and the softer of them is part of the louder. */
const PARTED_FROM = 52
const SMEARED = 0.4
/** Notes over the first of these count for half, and over the second for nothing: they are partials for the most part. */
const HIGH_NOTE = 72
const HIGHEST_NOTE = 84
/** The lowest note has at least this share of the strongest. */
const LOWEST_SHARE = 0.4
/** What it counts for that a chord stands on its own root. */
const ON_ROOT = 8
/** What a note outside a chord counts for in a part of it, and what it costs where its lowest note is not held. */
const OUTSIDE = 2
const STANDING = 16
/**
 * In a chord that is held every note is there all the time. One that is there
 * for the first half and one for the second are two chords: what a note costs
 * that is there for a part of it. Where chords are known to be broken into
 * their notes, each comes and goes, and neither this nor the last is asked.
 */
const MIXED = 2
/** Two notes alone have no third that is as strong as this share of the second: what is weaker is a partial. */
const SECOND = 0.5

/**
 * How sure a chord is, its lowest note with it, as a log of odds: more for what
 * it fits better by than any with another root or another third, and less for
 * what sounds that it does not account for, and for what lies under its lowest
 * note, beside how strong that is. Found by holding 1,514 chords against what
 * was written, a third of them under drums.
 */
const SURE = { always: 2.04, better: 0.134, missed: 0.159, under: 4.03 } as const

/** What is known of a stretch, before it is named. */
interface Stretch {
  /** For each of the twelve notes, what speaks for its being played somewhere in the stretch. */
  readonly odds: Float64Array
  /** And what speaks for its being played in each part of it, added up where it speaks for it. */
  readonly strong: Float64Array
  /** In how much of the stretch each of them is there at all. */
  readonly held: Float64Array
  readonly lowest: number
  /** How strong the strongest note under it is beside it: 0 to 1. */
  readonly under: number
}

/** The amounts of the notes between two edges, for each stretch between two edges that follow one another. */
function partsOf({ frames, amount }: Several, edges: readonly number[]): Float64Array {
  const parts = new Float64Array((edges.length - 1) * NOTES)
  for (let part = 0; part + 1 < edges.length; part += 1) {
    const from = edges[part] / FRAME_SEC
    const to = edges[part + 1] / FRAME_SEC
    for (let f = Math.floor(from); f < Math.min(frames, Math.ceil(to)); f += 1) {
      const share = Math.min(to, f + 1) - Math.max(from, f)
      for (let n = 0; n < NOTES; n += 1)
        parts[part * NOTES + n] += (share * amount[f * NOTES + n]) / (to - from)
    }
  }
  return parts
}

/**
 * Which of the parts between two edges something sounds in. A look sees half of
 * its length either way, so what comes next is there before it begins, and what
 * was before it when it has ended: only looks that see neither are asked, or
 * where a part is too short for one, those that do not see what comes next.
 */
function soundIn({ frames, level }: Several, edges: readonly number[]): boolean[] {
  let loudest = 0
  for (const value of level) loudest = Math.max(loudest, value)
  return edges.slice(1).map((end, part) => {
    const last = Math.min(frames - 1, Math.floor((end - WINDOW_SEC / 2) / FRAME_SEC - 0.5))
    const first = Math.ceil((edges[part] + WINDOW_SEC / 2) / FRAME_SEC - 0.5)
    const from = first <= last ? first : Math.floor(edges[part] / FRAME_SEC)
    let most = 0
    for (let f = from; f <= Math.max(from, last); f += 1) most = Math.max(most, level[f] ?? 0)
    return most >= QUIET * loudest
  })
}

/** The twelve notes of some amounts, and the lowest note there is, with how strong what lies under it is beside it. */
function classesOf(amounts: Float64Array): {
  classes: Float64Array
  lowest: number
  under: number
} {
  const classes = new Float64Array(12)
  let most = 0
  for (const amount of amounts) most = Math.max(most, amount)
  let lowest = -1
  let under = 0
  for (let n = 0; n < NOTES; n += 1) {
    const note = FROM_NOTE + n
    const beside = Math.max(amounts[n - 1] ?? 0, amounts[n + 1] ?? 0)
    if (lowest < 0 && amounts[n] > LOWEST_SHARE * most && amounts[n] >= beside) {
      lowest = note
      under /= amounts[n]
    }
    if (lowest < 0) under = Math.max(under, amounts[n])
    if (note > HIGHEST_NOTE) break
    const smeared = note < PARTED_FROM && beside > amounts[n] ? SMEARED * beside : 0
    classes[note % 12] += (note > HIGH_NOTE ? 0.5 : 1) * Math.max(0, amounts[n] - smeared) ** SOFTER
  }
  return { classes, lowest, under }
}

function oddsOf(classes: Float64Array, third: number): Float64Array {
  return classes.map((value) =>
    Math.max(
      -MOST_ODDS,
      Math.min(MOST_ODDS, SLOPE * Math.log(value / (third + 1e-9) + LEAST) + ALWAYS),
    ),
  )
}

/** How far from certain it is whether a note is there, where it is there in this share of a stretch: 0 to 0.69. */
function mixedOf(held: Float64Array): number {
  let mixed = 0
  for (const share of held) {
    if (share > 0 && share < 1) mixed -= share * Math.log(share) + (1 - share) * Math.log(1 - share)
  }
  return mixed
}

/** The best name for a stretch. `standing` is what it costs where its lowest note is not held. */
function named(
  { odds, strong, held, lowest, under }: Stretch,
  standing: number,
): Omit<ChordFound, 'from' | 'to'> {
  let all = 0
  let speaking = 0
  for (let at = 0; at < 12; at += 1) {
    all += odds[at] + OUTSIDE * strong[at]
    speaking += Math.abs(odds[at])
  }
  const bass = ((lowest % 12) + 12) % 12
  const names: (Pick<ChordFound, 'root' | 'kind' | 'tones'> & { third?: number; fits: number })[] =
    []
  for (let root = 0; root < 12; root += 1) {
    for (const [kind, tones, rare] of KINDS) {
      let fits = (root === bass ? ON_ROOT : 0) - rare - all
      for (const tone of tones) {
        const at = (root + tone) % 12
        fits += 2 * odds[at] + OUTSIDE * strong[at]
      }
      const third = tones.find((tone) => tone === 3 || tone === 4)
      names.push({ root, kind, tones, third, fits })
    }
  }
  const best = names.reduce((one, other) => (other.fits > one.fits ? other : one))
  let next = -Infinity
  for (const { root, third, fits } of names) {
    if (root !== best.root || third !== best.third) next = Math.max(next, fits)
  }
  const { root, kind, tones, fits } = best
  const missed = speaking + ON_ROOT - fits + standing * (1 - held[bass])
  const better = SURE.better * (fits - next)
  const sure = likely(SURE.always + better - SURE.missed * missed - SURE.under * under)
  return { root, kind, tones, bass, sure, missed }
}

/**
 * The chords between some edges, in seconds. `price` says what it costs to
 * change at an edge, and `longest` how many of the stretches between edges one
 * chord may take before it is asked again. `broken` are chords whose notes are
 * struck one after another.
 */
export function chordsIn(
  several: Several,
  edges: readonly number[],
  price: (edge: number) => number,
  longest: number,
  broken = false,
): ChordFound[] {
  const [mixed, standing] = broken ? [0, 0] : [MIXED, STANDING]
  const count = edges.length - 1
  if (count < 1) return []
  const parts = partsOf(several, edges)
  const sounds = soundIn(several, edges)
  const each = Array.from(
    { length: count },
    (_, i) => classesOf(parts.slice(i * NOTES, (i + 1) * NOTES)).classes,
  )
  const best = new Float64Array(count + 1).fill(Infinity)
  const found: (ChordFound | undefined)[] = []
  const pooled = new Float64Array(NOTES)
  best[0] = 0
  for (let to = 1; to <= count; to += 1) {
    pooled.fill(0)
    let length = 0
    if (!sounds[to - 1]) {
      // A rest is no part of a chord, and the one before it goes on as if it were not there.
      best[to] = best[to - 1]
      found[to] = found[to - 1]
      continue
    }
    for (let start = to - 1; start >= Math.max(0, to - longest); start -= 1) {
      if (!sounds[start]) continue
      const its = edges[start + 1] - edges[start]
      length += its
      for (let n = 0; n < NOTES; n += 1) pooled[n] += its * parts[start * NOTES + n]
      const { classes, lowest, under } = classesOf(pooled.map((value) => value / length))
      const [, second, third] = [...classes].sort((a, b) => b - a)
      const beside = Math.max(third, SECOND * second)
      const strong = new Float64Array(12)
      const held = new Float64Array(12)
      for (let part = start; part < to; part += 1) {
        if (!sounds[part]) continue
        const share = (edges[part + 1] - edges[part]) / length
        const odds = oddsOf(each[part], beside)
        for (let at = 0; at < 12; at += 1) {
          strong[at] += share * Math.max(0, odds[at])
          if (odds[at] > 0) held[at] += share
        }
      }
      const odds = oddsOf(classes, beside)
      const name = named({ odds, strong, held, lowest, under }, standing)
      const cost =
        best[start] +
        (start === 0 ? 0 : price(start)) +
        (name.missed + mixed * mixedOf(held)) * length
      if (cost >= best[to]) continue
      best[to] = cost
      found[to] = { ...name, from: start, to }
    }
  }
  const out: ChordFound[] = []
  for (let last = found[count]; last; last = found[last.from]) out.push(last)
  return out.reverse()
}
