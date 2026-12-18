// The chord and the scale of every moment of a piece: as its document writes
// them, and where it writes none as they are read of what sounds. A tone is
// only wrong beside these.

import { type Chord, type MusicKey } from '../music'
import { type Timeline } from '../piece/timeline'
import { belongs } from './notes'
import { around, toEven } from './tones-figures'
import { TONE_FRAME } from './tones-looks'

/** The chord of a stretch of the piece, and what lies around it. */
export interface ChordHeard {
  /** The first of its frames, and the one after the last. */
  readonly from: number
  readonly to: number
  readonly root: number
  /** The pitch classes that are in it, its bass among them. */
  readonly has: ReadonlySet<number>
  /** It has a major third and a minor seventh. */
  readonly isSeventh: boolean
  readonly isWritten: boolean
  /** The pitch classes of the scale that it stands in, and the ones that a line may bend there. */
  readonly scale: ReadonlySet<number>
  readonly blue: ReadonlySet<number>
  /** The ones of the scale that go with it although they lie a half step under one of its own. */
  readonly colours: ReadonlySet<number>
}

/** What is asked of a tone to read the chords and the scales. */
export interface ToneInChords {
  readonly part: string
  readonly from: number
  readonly to: number
  /** The frame from which on it only rings, its key let go. */
  readonly rings: number
  readonly note: number
  readonly pitchClass: number
  /** How loud it gets, in dB. */
  readonly loudest: number
  readonly isStruck: boolean
  /** With the key that somebody wrote for it. What is out of a recording has none. */
  readonly heard: { readonly key?: number }
}

type Bare = Omit<ChordHeard, 'scale' | 'blue' | 'colours'> & {
  /** The key that is written where it stands. */
  readonly key?: MusicKey
}

/** A key by its first note, and its steps over that. */
type Tonic = Pick<MusicKey, 'root' | 'steps'>

/** So many bars to each side of a chord say which scale it stands in. */
const AROUND = 8

const frameAt = (sec: number): number => toEven(sec / TONE_FRAME)

/** The chords of a piece, one after the other, over all of its frames. */
export function chordsOf(
  timeline: Timeline,
  tones: readonly ToneInChords[],
  frames: number,
): ChordHeard[] {
  // A drum is held against the chords and the scale. It says neither.
  const says = tones.filter(({ isStruck }) => !isStruck)
  const bare = bareChords(timeline, says, frames).map((chord) => asPlayed(chord, says))
  const [first] = bare
  /** What the key is taken to be where none is written: that of the first chord. */
  const isMinor = first.has.has(around(first.root + 3))
  const home: Tonic = { root: first.root, steps: isMinor ? MINOR : MAJOR }
  const loudest = says.reduce((most, tone) => Math.max(most, tone.loudest), -Infinity)
  const played = bare.map(({ from, to }) =>
    weighed(says, (tone) => {
      const long = Math.min(to, tone.to) - Math.max(from, tone.from)
      return long > 0 ? long * 10 ** (Math.max(-30, tone.loudest - loudest) / 40) : 0
    }),
  )
  return bare.map(({ key, ...chord }) => {
    const reach = AROUND * barAt(timeline, chord.from)
    const near = [...bare.keys()].filter(
      (i) => bare[i].from < chord.to + reach && bare[i].to > chord.from - reach,
    )
    const written = near.filter((i) => bare[i].isWritten)
    const plays = summed(near.map((i) => played[i]))
    const names = summed(
      written.map((i) =>
        Float64Array.from({ length: 12 }, (_, k) =>
          bare[i].has.has(k) ? bare[i].to - bare[i].from : 0,
        ),
      ),
    )
    // A chord that is only read says nothing against the key that is written. One that is written may leave it.
    const isOfKey = key !== undefined && !chord.isWritten
    const scale = isOfKey
      ? new Set<number>()
      : scaleOf(written.length > 0 ? names : plays, plays, key ?? home)
    const raised = key
      ? undefined
      : raisedIn(
          chord,
          near.map((i) => bare[i]),
          scale,
        )
    if (raised !== undefined) scale.add(raised)
    for (let k = 0; k < 12; k += 1) if (key && belongs(key, k)) scale.add(k)
    if (chord.isSeventh) for (const step of OF_SEVENTH) scale.add(around(chord.root + step))
    const tonic = key ?? home
    const isSaid = key !== undefined || chord.isWritten
    const isBlues =
      near.filter((i) => bare[i].isSeventh).length >= 0.6 * near.length ||
      (isSaid && hasBlues(says, tonic, [chord.from - reach, chord.to + reach]))
    const blue = new Set(isBlues ? BLUES.map((up) => (tonic.root + up) % 12) : [])
    return { ...chord, scale, blue, colours: coloursOf(chord, scale) }
  })
}

/** Whether somebody wrote a part two notes of a blues or more that this key lacks, and no other that it lacks: that plays one over whatever chords there are. */
function hasBlues(
  tones: readonly ToneInChords[],
  { root, steps }: Tonic,
  [from, to]: readonly [from: number, to: number],
): boolean {
  const strange = new Map<string, Set<number>>()
  for (const { part, pitchClass, heard, from: begins, to: ends } of tones) {
    const step = around(pitchClass - root)
    const isNear = begins < to && ends > from
    if (heard.key === undefined || !isNear || steps.includes(step)) continue
    strange.set(part, (strange.get(part) ?? new Set()).add(step))
  }
  return [...strange.values()].some(
    (its) => its.size >= 2 && [...its].every((step) => BLUES.includes(step)),
  )
}

const MAJOR = [0, 2, 4, 5, 7, 9, 11]
const MINOR = [0, 2, 3, 5, 7, 8, 10]
const BLUES = [0, 3, 5, 6, 7, 10]
/** The scale that a chord with a major third and a minor seventh brings with it, wherever it stands. */
const OF_SEVENTH = [0, 2, 4, 5, 7, 9, 10]

/**
 * What a chord may have beside a tone of its own: the ninth of a minor one
 * under its third, the seventh of a major one under its root. Such a tone lies
 * a half step under one of the chord, and a whole one over another or on that
 * seventh. What lies a half step over a tone of the chord goes with no chord,
 * but for the flat ninth of a seventh chord that leads home in minor.
 */
function coloursOf(
  { root, has, isSeventh }: Pick<Bare, 'root' | 'has' | 'isSeventh'>,
  scale: ReadonlySet<number>,
): Set<number> {
  const isOf = (note: number): boolean => has.has(around(note))
  const isMajor = (note: number): boolean => around(note + 1) === root && !isOf(root + 3)
  const isUnder = (note: number): boolean =>
    !isOf(note - 1) && isOf(note + 1) && (isOf(note - 2) || isMajor(note))
  const isNinth = (note: number): boolean => isSeventh && around(note - 1) === root
  return new Set([...scale].filter((note) => !isOf(note) && (isUnder(note) || isNinth(note))))
}

/**
 * The seventh of a minor scale, which is raised as often as not: of the one
 * that begins on this chord. Where chords are only read it is that of the one
 * they stand in, which is where more of them are its first chord than the first
 * of the major scale with the same notes.
 */
function raisedIn(
  chord: Bare,
  near: readonly Bare[],
  scale: ReadonlySet<number>,
): number | undefined {
  const home = [...scale].find((root) =>
    [2, 3, 5, 7, 8, 10].every((step) => scale.has(around(root + step))),
  )
  if (home === undefined) return undefined
  const isOn = ({ root, has }: Bare, first: number, third: number): boolean =>
    root === first && has.has(around(first + third))
  const longOn = (first: number, third: number): number =>
    near.reduce((sum, each) => (isOn(each, first, third) ? sum + each.to - each.from : sum), 0)
  const isMinor = longOn(home, 3) > longOn(around(home + 3), 4)
  return isOn(chord, home, 3) || (isMinor && !chord.isWritten) ? around(home - 1) : undefined
}

/** How many frames a bar has where this one lies. */
function barAt(timeline: Timeline, frame: number): number {
  const beat = timeline.beatAt(frame * TONE_FRAME)
  const place =
    timeline.places.find((each) => beat < each.beat + each.beats) ??
    timeline.places[timeline.places.length - 1]
  return (place.section.beatsPerBar * 60) / timeline.tempoAt(beat) / TONE_FRAME
}

/** What each pitch class weighs, where every tone weighs something. */
function weighed(
  tones: readonly ToneInChords[],
  weigh: (tone: ToneInChords) => number,
): Float64Array {
  const weight = new Float64Array(12)
  for (const tone of tones) weight[tone.pitchClass] += weigh(tone)
  return weight
}

function summed(rows: readonly Float64Array[]): Float64Array {
  const sum = new Float64Array(12)
  for (const row of rows) row.forEach((each, k) => (sum[k] += each))
  return sum
}

const all = (weight: Float64Array): number => weight.reduce((sum, each) => sum + each, 0)

/**
 * The major scale, or one of its turns, that takes in most of the chords. Where
 * two do so equally it is the one that takes in more of what is played, and
 * then the one that has more of the key.
 */
function scaleOf(
  chords: Float64Array,
  plays: Float64Array,
  { root: tonic, steps: ofKey }: Tonic,
): Set<number> {
  let best = -Infinity
  let scale = new Set<number>()
  for (let root = 0; root < 12; root += 1) {
    const steps = MAJOR.map((step) => (root + step) % 12)
    const within = (weight: Float64Array): number =>
      steps.reduce((sum, k) => sum + weight[k], 0) / Math.max(1e-9, all(weight))
    const shared = steps.filter((k) => ofKey.includes(around(k - tonic))).length
    const value = within(chords) + 0.2 * within(plays) + 1e-4 * shared
    if (value <= best + 1e-9) continue
    best = value
    scale = new Set(steps)
  }
  return scale
}

// --- As they are written, and as they are read --------------------------------------

function bareChords(
  timeline: Timeline,
  tones: readonly ToneInChords[],
  frames: number,
): readonly Bare[] {
  const written = timeline.places.flatMap(({ section, beat: at }) =>
    section.chords.flatMap(({ beat, beats, chord }) =>
      chord ? [{ at: at + beat, until: at + beat + beats, chord, key: section.key }] : [],
    ),
  )
  const keyAt = (frame: number): MusicKey | undefined => {
    const beat = timeline.beatAt((frame + 1) * TONE_FRAME)
    return (timeline.places.filter((place) => place.beat <= beat).at(-1) ?? timeline.places[0])
      ?.section.key
  }
  const chords: Bare[] = []
  const halves = halfBarsOf(timeline, frames)
  let done = 0
  const readUntil = (end: number): void => {
    if (end - done < ROUNDING) return
    const inside = halves.filter((at) => at - done >= ROUNDING && end - at >= ROUNDING)
    for (const chord of readIn(tones, [done, ...inside, end], chords.at(-1), keyAt)) {
      chords.push({ ...chord, key: keyAt(chord.from) })
    }
  }
  for (const { at, until, chord, key } of written) {
    const from = Math.min(frames, Math.max(0, frameAt(timeline.secondsAt(at))))
    const to = Math.min(frames, frameAt(endOf(timeline, until)))
    if (to <= from) continue
    readUntil(from)
    chords.push({ from, to, ...bareOf(chord), isWritten: true, ...(key && { key }) })
    done = to
  }
  // What rings on after the last chord belongs to it.
  const last = chords.at(-1)
  if (last?.isWritten && done >= frameAt(timeline.seconds) - ROUNDING) {
    chords[chords.length - 1] = { ...last, to: Math.max(last.to, frames) }
  } else readUntil(frames)
  const [first] = chords
  return first ? [{ ...first, from: 0 }, ...chords.slice(1)] : [{ ...NONE, from: 0, to: frames }]
}

/** What is left of a stretch in fewer frames than this is left by rounding, and is none. */
const ROUNDING = 4

/** The frames in which half a bar begins, as the piece is played, and as many more as there are after its end. */
function halfBarsOf(timeline: Timeline, frames: number): number[] {
  const beats = timeline.places.flatMap(({ section, beat, beats: lasts, index }) => {
    const half = section.beatsPerBar / 2
    const before = index === 0 ? Math.floor(timeline.pickup / half) : 0
    const count = Math.ceil(lasts / half - 1e-6)
    return Array.from({ length: before + count }, (_, n) => beat + (n - before) * half)
  })
  const inside = beats.map((beat) => timeline.secondsAt(beat) / TONE_FRAME)
  const end = timeline.seconds / TONE_FRAME
  const half = barAt(timeline, end - 1) / 2
  const count = Math.max(0, Math.ceil((frames - end) / half))
  const after = Array.from({ length: count }, (_, n) => end + n * half)
  return [...inside, ...after].map(Math.round)
}

/** The second a stretch ends at. In a piece that goes round, its last beat ends where it does and not at its start. */
const endOf = (timeline: Timeline, beat: number): number =>
  beat >= timeline.beats - 1e-6 ? timeline.seconds : timeline.secondsAt(beat)

/** A chord is what it is played as for so much of its time. */
const PLAYED = 0.5

/** A chord with the seventh that a part plays with its third, where its name leaves that out: a minor one, or that of a diminished chord. Where somebody plays the major one it is no such chord. */
function asPlayed(chord: Bare, tones: readonly ToneInChords[]): Bare {
  const { root, has, from, to, isWritten } = chord
  const isOf = (step: number): boolean => has.has(around(root + step))
  const third = [3, 4].find(isOf)
  if (!isWritten || third === undefined || [9, 10, 11].some(isOf)) return chord
  const whoPlays = (step: number): string[] =>
    tones.flatMap(({ part, pitchClass, from: begins, rings }) => {
      const long = Math.min(to, rings) - Math.max(from, begins)
      return pitchClass === around(root + step) && long >= PLAYED * (to - from) ? [part] : []
    })
  if (whoPlays(11).length > 0) return chord
  const hands = whoPlays(third)
  const sevenths = third === 3 && isOf(6) ? [9, 10] : [10]
  const added = sevenths.filter((step) => whoPlays(step).some((part) => hands.includes(part)))
  if (added.length === 0) return chord
  return {
    ...chord,
    has: new Set([...has, ...added.map((step) => around(root + step))]),
    isSeventh: third === 4,
  }
}

function bareOf({ root, tones, bass }: Chord): Pick<Bare, 'root' | 'has' | 'isSeventh'> {
  return {
    root,
    has: new Set([...tones.map((tone) => (root + tone) % 12), bass]),
    isSeventh: tones.includes(4) && tones.includes(10) && !tones.includes(11),
  }
}

/** The chords that are looked for where none are written, as steps over their roots. */
const READ = [
  [0, 4, 7],
  [0, 3, 7],
  [0, 4, 7, 11],
  [0, 3, 7, 10],
  [0, 4, 7, 10],
  [0, 5, 7],
  [0, 2, 7],
  [0, 2, 3, 7],
  [0, 3, 6],
  [0, 3, 7, 9],
  [0, 3, 6, 9],
]
const NONE = { root: 0, has: new Set([0, 4, 7]), isSeventh: false, isWritten: false }
/**
 * A tone outside the key that is written counts for so much of one in it. Of
 * two chords that what is played speaks for alike the one in the key is meant,
 * and the other has a wrong note in it.
 */
const STRANGE = 0.5
/** By so much a chord is favoured whose root is the lowest tone, in the key and outside it: there it only decides between two that are alike. */
const LOWEST = { inKey: 0.12, outside: 0.02 } as const

/** From each of those frames to the next, half a bar each, the three or four tones that take in most of what is played there, the lowest tone favoured as the root. What only rings on is of the chord before. */
function readIn(
  tones: readonly ToneInChords[],
  halves: readonly number[],
  before: Bare | undefined,
  keyAt: (frame: number) => MusicKey | undefined,
): Bare[] {
  const loudest = tones.reduce((most, tone) => Math.max(most, tone.loudest), -Infinity)
  const found: Bare[] = []
  halves.slice(1).forEach((to, i) => {
    const from = halves[i]
    const key = keyAt(from)
    const isStrange = ({ pitchClass }: ToneInChords): boolean =>
      key !== undefined && !belongs(key, pitchClass)
    const longOf = (tone: ToneInChords): number =>
      Math.min(to, tone.to, tone.rings) - Math.max(from, tone.from)
    const here = tones.filter((tone) => longOf(tone) > 0)
    const weight = weighed(here, (tone) => {
      const loud = 10 ** (Math.max(-24, tone.loudest - loudest) / 40)
      return longOf(tone) * loud * (isStrange(tone) ? STRANGE : 1)
    })
    const low = here
      .filter((tone) => longOf(tone) > 0.3 * (to - from))
      .reduce<ToneInChords | undefined>(
        (lowest, tone) => (!lowest || tone.note < lowest.note ? tone : lowest),
        undefined,
      )
    const last = found.at(-1) ?? before
    const lowest = low && {
      pitchClass: low.pitchClass,
      by: isStrange(low) ? LOWEST.outside : LOWEST.inKey,
    }
    const chord =
      all(weight) < 1e-9 ? (last ?? NONE) : bestOf(weight, { lowest, before: last, key })
    found.push({ ...chord, from, to, isWritten: false })
  })
  return found
}

/** By so much a chord is favoured that has the root of the one before, where that is so great a part of what is played: one note that comes to a chord makes no other one of it. */
const STAYS = { by: 0.1, share: 0.1 } as const
/** What a tone that nobody plays counts against a chord that has it, in the key and outside it. */
const MISSING = { inKey: 0.1, outside: 0.2 } as const

/** What says which chord it is besides how much there is of each of its tones. */
interface Hints {
  readonly lowest: { readonly pitchClass: number; readonly by: number } | undefined
  readonly before: Bare | undefined
  readonly key: MusicKey | undefined
}

function bestOf(
  weight: Float64Array,
  { lowest, before, key }: Hints,
): Pick<Bare, 'root' | 'has' | 'isSeventh'> {
  const sum = all(weight)
  let best = -Infinity
  let found = NONE as Pick<Bare, 'root' | 'has' | 'isSeventh'>
  for (let root = 0; root < 12; root += 1) {
    for (const steps of READ) {
      const has = steps.map((step) => around(root + step))
      let value = lowest?.pitchClass === root ? lowest.by : 0
      if (before?.root === root && weight[root] > STAYS.share * sum) value += STAYS.by
      for (const note of has) {
        const share = weight[note] / sum
        const missing = !key || belongs(key, note) ? MISSING.inKey : MISSING.outside
        value += share - 0.06 - (share < 0.04 ? missing : 0)
      }
      if (value <= best) continue
      best = value
      found = bareOf({ symbol: '', root, tones: steps, bass: root })
    }
  }
  return found
}
