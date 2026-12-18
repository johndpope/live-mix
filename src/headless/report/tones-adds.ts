// What comes back at one distance from the keys of a part: another key in the
// place of the one that is written, an octave of it, or a second note.

import { hzOf, maxOf, middle, quantile } from './tones-figures'
import { isForeign, type OwnTone, strengthOf, type Stroke } from './tones-strokes'

/** Something that an instrument sounds with its keys: another key in their place, an octave, or a second note. */
export interface AddedTone {
  readonly what: 'moved' | 'octave' | 'second'
  /** How far over the key it is, in half steps. */
  readonly by: number
  /** How much louder it is than the note that is written, in dB as an ear weighs them. */
  readonly beside: number
  /** The share of the notes that have it, out of those that would show it. */
  readonly share: number
}

/** Two distances from a key are one where they are no further apart than this, in half steps. */
const SAME = 0.3
/** So much of the notes have it, and so many at the least. */
const OFTEN = { share: 0.4, times: 3 } as const
/** The furthest tone that an instrument adds, and the furthest that is a second note, in half steps. */
const FURTHEST = { any: 24.5, second: 14.5 } as const
/** A second note is no softer than this beside the one that is written and no louder than that, in dB, and dies away by no more a second than it. */
const SECOND = { softest: -16, loudest: 6, falls: 40 } as const
/**
 * How clearly it comes back with the notes at the least. Five of twelve may
 * have a tone at one distance by chance, as in a breath, and fifteen of
 * thirty-six have none by that. One that comes with every note is clear.
 */
const CLEAR = 1.25
/**
 * What is heard in the place of a key: it lies within an octave of that and
 * near a key, and is so much louder than all that could be the key's, in dB.
 * A bell has partials that could be anybody's, so it will also do that the
 * first two partials there are 10 dB louder than those of the key, with six
 * in ten of the notes.
 */
const INSTEAD = { by: 12, off: 0.35, beside: 40, over: 10, share: 0.6 } as const
/** Of two such places the nearer one is meant, unless it is softer by more than this, in dB. */
const AS_LOUD = 1.5
/** A second note is so much louder than any partial the sound has beside the half steps, in dB. */
const OVER_PARTIALS = 6

/** Tones of several strokes at one distance from the keys. */
interface Group {
  readonly by: number
  /** How far the distances wander, in half steps. */
  readonly loose: number
  readonly times: number
  readonly share: number
  /** Whether it goes with the keys, and is no hum that stays while they change. */
  readonly goesWith: boolean
  readonly beside: number
  readonly falls: number
  /** How many half steps 1 Hz is there. Two lines in the lows cannot be told apart any nearer. */
  readonly slack: number
}

/** A tone of a stroke, seen from one of the notes that were struck. */
interface Seen {
  readonly by: number
  /** Which note of which stroke it is seen from. */
  readonly from: string
  readonly key: number
  readonly tone: OwnTone
}

/** The strokes of a part, and how far it swings, in cents. */
interface Played {
  readonly strokes: readonly Stroke[]
  readonly swings: number
}

/** How many notes at the least have what an instrument adds. */
const leastOf = (strokes: readonly Stroke[]): number =>
  Math.min(
    OFTEN.times,
    strokes.reduce((sum, { mine }) => sum + mine.length, 0),
  )

/** The distances from the keys that come back, the clearest first. */
function groupsIn({ strokes, swings }: Played, known: readonly number[] = []): Group[] {
  let seen = strokes.flatMap(({ mine, now, tones }, i) =>
    tones.flatMap((tone) => {
      const isKnown = known.some((by) =>
        now.some((note) => {
          const apart = tone.note - note - by
          return Math.abs(apart) < SAME || Math.abs(apart - 12 * Math.floor(apart / 12)) < SAME
        }),
      )
      return isKnown
        ? []
        : mine.flatMap((key): Seen[] => {
            const by = tone.note - key
            return Math.abs(by) > FURTHEST.any + SAME
              ? []
              : [{ by, from: `${i} ${key}`, key, tone }]
          })
    }),
  )
  const least = leastOf(strokes)
  const keys = new Set(strokes.flatMap(({ mine }) => mine)).size
  const groups: Group[] = []
  while (seen.length > 0) {
    const at = mostSeen(seen)
    const mine = seen.filter(({ by }) => Math.abs(by - at) < SAME)
    seen = seen.filter(({ by }) => Math.abs(by - at) >= SAME)
    const times = new Set(mine.map(({ from }) => from)).size
    if (times < least) continue
    const by = middle(mine.map((each) => each.by))
    let could = 0
    for (const { mine: struck, now } of strokes) {
      for (const key of struck) if (isForeign(hzOf(key + by), now, swings)) could += 1
    }
    const notes = mine.map(({ tone }) => tone.note)
    const pitches = new Set(notes.map((note) => Math.round(note * 2))).size
    const under = new Set(mine.map(({ key }) => key)).size
    groups.push({
      ...{ by, times, share: times / Math.max(times, could) },
      loose: quantile(
        mine.map((each) => Math.abs(each.by - by)),
        75,
      ),
      goesWith: (pitches > 1 || under === 1) && !(keys >= 3 && under === 1),
      beside: middle(mine.map(({ tone }) => tone.beside)),
      falls: middle(mine.map(({ tone }) => tone.falls)),
      slack: 12 * Math.log2(1 + 1 / hzOf(middle(notes))),
    })
  }
  return groups.filter(comesBack).sort((a, b) => clearnessOf(b) - clearnessOf(a))
}

/** How clearly something comes back: by the share of the notes that have it, and by how many those are. */
const clearnessOf = ({ share, times }: Group): number => share * Math.sqrt(times)

/** Whether it comes with four in ten of the notes, always at the same distance, and is not the key itself. */
const comesBack = ({ by, share, loose, slack, goesWith }: Group): boolean =>
  share >= OFTEN.share && loose <= 0.12 + slack && goesWith && Math.abs(by) > 0.6

/** The distance that most notes have a tone near to. */
function mostSeen(seen: readonly Seen[]): number {
  const order = [...seen.keys()].sort((a, b) => seen[a].by - seen[b].by)
  const count = new Array<number>(seen.length).fill(0)
  const inside = new Map<string, number>()
  let [low, high] = [0, 0]
  for (const i of order) {
    const { by } = seen[i]
    for (; high < order.length && seen[order[high]].by - by < SAME; high += 1) {
      const { from } = seen[order[high]]
      inside.set(from, (inside.get(from) ?? 0) + 1)
    }
    for (; by - seen[order[low]].by >= SAME; low += 1) {
      const { from } = seen[order[low]]
      const left = (inside.get(from) ?? 0) - 1
      if (left > 0) inside.set(from, left)
      else inside.delete(from)
    }
    count[i] = inside.size
  }
  return seen[count.indexOf(maxOf(count))].by
}

/** What lies ten or eleven half steps over a key is the octave of what lies one or two under it. A bell may have nothing but that. */
const nearest = (by: number): number => (Math.abs(by) > 9.5 ? by - 12 * Math.sign(by) : by)

/** The other key that an instrument sounds in the place of each that it is given, where it is tuned to one. */
export function movedIn(played: Played): AddedTone | undefined {
  const { strokes } = played
  const least = leastOf(strokes)
  const found = groupsIn(played).flatMap(({ by: seen, beside, share }) => {
    if (Math.abs(seen) >= INSTEAD.by || Math.abs(seen - Math.round(seen)) >= INSTEAD.off) return []
    const by = nearest(seen)
    const there: number[] = []
    let [over, heard] = [0, 0]
    for (const stroke of strokes) {
      for (const key of stroke.mine) {
        const [strong, own] = [key + by, key].map((note) => strengthOf(stroke, note))
        if (strong > -Infinity || own > -Infinity) heard += 1
        if (strong === -Infinity) continue
        there.push(strong)
        if (strong >= own + INSTEAD.over) over += 1
      }
    }
    const isInstead =
      beside > INSTEAD.beside || (there.length >= least && over >= INSTEAD.share * heard)
    return isInstead ? [{ by, beside, share, strong: there.length > 0 ? middle(there) : 0 }] : []
  })
  const most = maxOf(found.map(({ strong }) => strong))
  const [first] = found
    .filter(({ strong }) => strong >= most - AS_LOUD)
    .sort((a, b) => Math.abs(a.by) - Math.abs(b.by))
  return first && { what: 'moved', by: first.by, beside: first.beside, share: first.share }
}

/** What a group is: a tone that the instrument adds, a partial of its own that lies between the keys, as bells and wooden bodies have, or nothing. */
function kindOf(group: Group): 'octave' | 'second' | 'partial' | null {
  const { by, beside, falls, slack, share } = group
  const off = Math.abs(by - Math.round(by))
  if (Math.abs(by - 12 * Math.round(by / 12)) < 0.25) return 'octave'
  if (Math.abs(by) > FURTHEST.second || beside < SECOND.softest || falls > SECOND.falls) return null
  if (off > 0.1 + slack) return 'partial'
  const isClear = share === 1 || clearnessOf(group) >= CLEAR
  return off <= 0.05 + slack && beside <= SECOND.loudest && isClear ? 'second' : null
}

/**
 * The octaves and the second notes that come with four in ten of the notes,
 * three times at least and always at the same distance. What dies away much
 * faster than the notes is the knock of a recording, which moves with the keys
 * that share it.
 */
export function addsIn(played: Played): AddedTone[] {
  const found: AddedTone[] = []
  let partial = -Infinity
  for (let round = 0; round < 4; round += 1) {
    const known = found.map(({ by }) => by)
    const next = groupsIn(played, known).find((group) => {
      const { by, share, beside } = group
      if (Math.abs(by) > FURTHEST.any) return false
      const what = kindOf(group)
      if (what === 'partial') partial = Math.max(partial, beside)
      if (what === null || what === 'partial') return false
      found.push({ what, by, beside, share })
      return true
    })
    if (!next) break
  }
  return found.filter(({ what, beside }) => what !== 'second' || beside > partial + OVER_PARTIALS)
}
