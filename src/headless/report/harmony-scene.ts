// The tones of all parts of a piece on one row of frames: when each is really
// heard, how loud the whole is beside it, what its part plays before and
// after it, and the chord of every moment.

import { type Timeline } from '../piece/timeline'
import { type ChordHeard, chordsOf } from './harmony-chords'
import { type OffKey, offKeyIn } from './harmony-off-key'
import { type HeardTone, type PartTones, TONE_FRAME } from './tones'
import { around, dbOf, maxOf, middle, NOTHING, quantile } from './tones-figures'

/** A part with what sounds in it, as loud as it is in the mix. */
export interface PartHeard extends PartTones {
  readonly name: string
  /** It is a drum, or another thing that is struck and has no keys. */
  readonly struck: boolean
  /** Its chords go over into each other: what they sound for once their keys are let go is meant. */
  readonly goesOver?: boolean
}

/** This far under its own loudest a tone is not heard any more, in dB: until it is damped, and after that. */
const FALLS = { before: 20, after: 14 } as const
/** It is not there while it grows or falls by so many dB in two frames. A look sees a tone 40 ms before it is struck and after it is cut off. */
const EDGE = 6
/** A tone that begins so many frames from another of its part is its neighbour. Those that begin no further apart than this are struck together. */
const NEIGHBOUR = 24
export const TOGETHER = 3
/** A tone is that of a key where it begins no more frames from it than this. */
const NEAR = 6
/** The middle one of the notes of a bass lies under the first of these. That of a line lies under the second where no part lies lower: a bass that walks goes up that far. */
const BASS = { any: 48, lowest: 55 } as const
/** A tone is seen up to 40 ms before it is struck, and is clear so many frames after that at the latest. */
const CLEAR = 4
/** What sounds at a time is looked up by blocks of so many frames. */
const BLOCK = 64

/**
 * For how many beats something is there that is heard in so many frames, `beat`
 * of them to a beat. Where it is there for just as long as `least` it is heard in
 * one less, by where it begins between two of them, and is there as long all the same.
 */
export function beatsIn(count: number, beat: number, least: number): number {
  const beats = count / beat
  return beats < least && count + 1 >= least * beat ? least : beats
}

/** Stretches of a row of yes and no: from, to, and how many are yes. Those with a hole of `gap` frames at the most are one. */
export function stretchesIn(
  on: Uint8Array,
  gap: number,
): readonly (readonly [from: number, to: number, count: number])[] {
  const found: [number, number, number][] = []
  let from = -1
  let last = -1
  let count = 0
  on.forEach((is, i) => {
    if (!is) return
    if (from >= 0 && i - last > gap) {
      found.push([from, last + 1, count])
      from = -1
    }
    if (from < 0) {
      from = i
      count = 0
    }
    count += 1
    last = i
  })
  if (from >= 0) found.push([from, last + 1, count])
  return found
}

/** A tone of a part at its place in the piece. */
export class PlacedTone {
  readonly part: string
  readonly note: number
  readonly pitchClass: number
  readonly from: number
  readonly to: number
  readonly loudest: number
  /** The frame its key is let go in, and the one in which it is damped: the same but where a pedal is down. */
  readonly letGo: number
  readonly damped: number
  /** It goes over into the next chord of its part: from where its key is let go it is held on under that. */
  readonly isCarried: boolean
  /** The frame in which its part goes on to its next tone. */
  goesOn = Infinity
  /** Whether it is heard in each of its frames, as one of its own chord. */
  readonly there: Uint8Array
  /** Its part plays one tone at a time, and is a bass. */
  isAlone = false
  isBass = false
  /** Its part lies a half step beside the key in all of the section. */
  isOffKey = false
  /** When it began and when it ends, taken together with those of the same note that it goes on from and that go on from it. */
  begins = 0
  ends = 0
  /** From when to when its part stays on it: a line may strike it again within a beat. */
  stays: readonly [from: number, to: number] = [0, 0]
  /** How many frames it is, until the next. */
  length = 0
  before: PlacedTone | undefined
  after: PlacedTone | undefined

  /** Its part is a drum. */
  readonly isStruck: boolean
  /** Its part plays notes of its own under the keys that are held. */
  readonly isFree: boolean
  /** Its instrument sounds it with a key, and nobody wrote it. An octave of the key is none of these. */
  readonly isStray: boolean
  /** The key that sounds it: of a second note the one that it comes with, and not its own. */
  readonly soundedBy: number | undefined

  constructor(
    { name, struck, goesOver, tones, adds, isFree = false }: PartHeard,
    /** What was heard of it. */
    readonly heard: HeardTone,
    frames: number,
  ) {
    this.part = name
    this.isStruck = struck
    this.isFree = isFree
    const moved = adds.find(({ what }) => what === 'moved')?.by ?? 0
    const seconds = heard.isAdded ? adds.filter(({ what }) => what === 'second') : []
    const comesWith = ({ isAdded, key = Infinity, from }: HeardTone): boolean =>
      !isAdded &&
      Math.abs(from - heard.from) <= NEAR &&
      seconds.some(({ by }) => Math.abs(key + by - moved - heard.note) < 0.5)
    const its = seconds.length > 0 ? tones.find(comesWith) : undefined
    this.isStray = its !== undefined
    this.soundedBy = its?.key ?? heard.key
    this.note = heard.note
    this.pitchClass = around(Math.round(heard.note))
    this.from = heard.from
    this.to = Math.min(heard.to, frames)
    this.letGo = Math.min(this.to, heard.down ?? this.to)
    this.damped = Math.min(this.to, heard.damped ?? this.letGo)
    this.isCarried = goesOver === true && this.damped > this.letGo
    const long = this.to - this.from
    this.loudest = maxOf(heard.level, 0, long)
    this.there = new Uint8Array(long)
    for (let i = 0; i < long; i += 1) {
      const level = this.levelAt(this.from + i)
      const isRising = this.from + i + 2 < frames && this.levelAt(this.from + i + 2) - level > EDGE
      const isFalling = this.from + i >= 2 && this.levelAt(this.from + i - 2) - level > EDGE
      const isDamped = this.from + i >= this.damped
      const isLoud = level > this.loudest - (isDamped ? FALLS.after : FALLS.before)
      // It is held on there so that nothing falls away between two chords, and is no note of the next one.
      const isUnder = this.isCarried && this.from + i >= this.letGo && !isDamped
      this.there[i] = !isRising && !isFalling && isLoud && !isUnder ? 1 : 0
    }
  }

  /**
   * The frame from which on it only rings: its key was let go, and its part has
   * gone on to its next tone. Until then the ring is the tone itself, as that of
   * a struck bar is.
   */
  get rings(): number {
    return Math.max(this.letGo, this.goesOn)
  }

  /** How loud it is in a frame of the piece, in dB. */
  levelAt(frame: number): number {
    if (frame < this.from || frame >= this.to) return SILENT
    return Math.max(SILENT, this.heard.level[frame - this.from])
  }

  isThere(frame: number): boolean {
    return this.there[frame - this.from] === 1
  }

  /** The same tone on another note. */
  movedTo(note: number): PlacedTone {
    const moved = Object.create(PlacedTone.prototype) as PlacedTone
    return Object.assign(moved, this, { note, pitchClass: around(Math.round(note)) })
  }

  /**
   * How many half steps its part goes from it to another of its tones. What an
   * instrument adds to its keys is taken to the octave: it may cover the key
   * itself, and all that is heard of a step is an octave under it.
   */
  stepTo({ note, heard }: PlacedTone): number {
    const by = note - this.note
    return this.heard.isAdded || heard.isAdded ? by - 12 * Math.round(by / 12) : by
  }
}
const SILENT = NOTHING + 50

/** The stretch in which a line stays on one of its tones: that is struck again within `gap` frames each time, and no other comes between. */
function staysOn(
  line: readonly PlacedTone[],
  index: number,
  gap: number,
): readonly [from: number, to: number] {
  const goesOn = (one: PlacedTone, next: PlacedTone): boolean =>
    Math.abs(next.note - one.note) <= 0.5 && next.from - one.to <= gap
  let [first, last] = [index, index]
  while (first > 0 && goesOn(line[first - 1], line[first])) first -= 1
  while (last < line.length - 1 && goesOn(line[last], line[last + 1])) last += 1
  return [line[first].from, line[last].to]
}

/** For each tone of a row, in the order they begin, the last frame that it or any before it is there: whoever looks back from a tone is done where that is too early. */
function reachOf(tones: readonly PlacedTone[], endOf: (tone: PlacedTone) => number): Float64Array {
  const reach = new Float64Array(tones.length)
  tones.forEach((tone, i) => (reach[i] = Math.max(endOf(tone), reach[i - 1] ?? -Infinity)))
  return reach
}

/** Marks the tones of every part that is a bass: one that lies low, or a line that no other part lies under. */
function markBasses(byPart: readonly (readonly PlacedTone[])[]): void {
  const middles = byPart.map((tones) => middle(tones.map(({ note }) => note)))
  const lowest = Math.min(...middles.filter((_, i) => byPart[i].some((one) => !one.isStruck)))
  byPart.forEach((tones, i) => {
    const isLowest = middles[i] === lowest && middles[i] < BASS.lowest
    for (const one of tones) one.isBass = middles[i] < BASS.any || (isLowest && one.isAlone)
  })
}

/** All tones of a piece, and the music around them. */
export class Scene {
  readonly tones: readonly PlacedTone[]
  readonly frames: number
  /** How loud the whole is in each frame, in dB, and what a tenth of them is louder than. */
  readonly whole: Float64Array
  readonly loudest: number
  /** The parts that lie a half step beside the key in all of a section. */
  readonly offKey: readonly OffKey[]
  readonly chords: readonly ChordHeard[]
  private readonly which: Int32Array
  /** The tones that sound in each block of frames. */
  private readonly blocks: readonly PlacedTone[][]
  /** For each frame the one in which the last tone before it came in. */
  private readonly cameIn: Float64Array

  constructor(
    parts: readonly PartHeard[],
    readonly timeline: Timeline,
  ) {
    this.frames = Math.max(0, ...parts.map(({ power }) => power.length))
    const power = new Float64Array(this.frames)
    for (const part of parts) part.power.forEach((each, frame) => (power[frame] += each))
    this.whole = power.map(dbOf)
    this.loudest = quantile(this.whole, 90)
    // What is struck before the end may only come once the piece is over.
    const byPart = parts.map((part) =>
      part.tones
        .filter(({ from }) => from < this.frames)
        .map((tone) => new PlacedTone(part, tone, this.frames)),
    )
    this.tones = byPart.flat()
    this.blocks = Array.from({ length: Math.ceil(this.frames / BLOCK) }, () => [])
    for (const tone of this.tones) {
      for (let i = Math.max(0, Math.trunc(tone.from / BLOCK)); i * BLOCK < tone.to; i += 1) {
        this.blocks[i].push(tone)
      }
    }
    this.cameIn = new Float64Array(this.frames).fill(-Infinity)
    for (const { from } of this.tones) this.cameIn[Math.max(0, from)] = from
    this.cameIn.forEach((from, i, all) => (all[i] = Math.max(from, all[i - 1] ?? from)))
    for (const tones of byPart) this.besideEachOther([...tones])
    markBasses(byPart)
    this.offKey = offKeyIn(this)
    for (const { tones } of this.offKey) for (const tone of tones) tone.isOffKey = true
    const others = this.tones.filter(({ isOffKey }) => !isOffKey)
    this.chords = chordsOf(timeline, others, this.frames)
    this.which = new Int32Array(this.frames)
    this.chords.forEach(({ from }, i) => this.which.fill(i, from))
  }

  chordAt(frame: number): ChordHeard {
    return this.chords[this.which[Math.max(0, Math.min(frame, this.frames - 1))]]
  }

  /** Whether a pitch class is in the chord of a frame. */
  isInChord(frame: number, pitchClass: number): boolean {
    return this.chordAt(frame).has.has(pitchClass)
  }

  /** Every tone that sounds from one frame to another, or for a part of that. */
  during(from: number, to: number): PlacedTone[] {
    const first = Math.max(0, Math.trunc(from / BLOCK))
    const blocks = this.blocks.slice(first, Math.ceil(to / BLOCK))
    return blocks.flatMap((tones, i) =>
      tones.filter((tone) => {
        // One that began in an earlier block was found there.
        const isNew = i === 0 || tone.from >= (first + i) * BLOCK
        return isNew && tone.from < to && tone.to > from
      }),
    )
  }

  /** What else an instrument sounds with the key of a tone: its second note, or the one that this is the second of. */
  soundedWith(mine: PlacedTone): PlacedTone[] {
    return this.during(mine.from - NEAR, mine.from + NEAR + 1).filter(
      (tone) =>
        tone !== mine &&
        tone.part === mine.part &&
        (tone.isStray || mine.isStray) &&
        tone.soundedBy === mine.soundedBy &&
        Math.abs(tone.from - mine.from) <= NEAR,
    )
  }

  /** All that sounds in a frame, each as so many half steps over a tone, 0 to 11. */
  over({ note }: PlacedTone, frame: number): ReadonlySet<number> {
    const sounds = this.during(frame, frame + 1).filter(
      (tone) => !tone.isStruck && tone.isThere(frame),
    )
    return new Set(sounds.map((tone) => around(Math.round(tone.note - note))))
  }

  beatAt(frame: number): number {
    return this.timeline.beatAt(frame * TONE_FRAME)
  }

  /** When that was struck which is heard from a frame on: between where it is seen first and where it is clear. */
  struckAt(frame: number): number {
    const from = this.cameIn[frame] ?? -Infinity
    return frame - from <= CLEAR ? (from + frame) / 2 : frame
  }

  /** How many frames a beat has where this one lies. */
  beatFrom(frame: number): number {
    return 60 / this.timeline.tempoAt(this.beatAt(frame)) / TONE_FRAME
  }

  /** What each tone of a part is among the others of it: whether they come one at a time, how long each goes on when it is struck again, and its neighbours. */
  private besideEachOther(tones: PlacedTone[]): void {
    tones.sort((a, b) => a.from - b.from || a.note - b.note)
    const reach = reachOf(tones, ({ to }) => to)
    const isSame = (a: PlacedTone, b: PlacedTone): boolean => Math.abs(a.note - b.note) <= 0.5
    for (const [i, one] of tones.entries()) {
      one.begins = Math.min(one.from, one.heard.born)
      one.ends = one.to
      for (let n = i + 1; n < tones.length && tones[n].from <= one.ends + 4; n += 1) {
        const other = tones[n]
        if (other.from > one.from && isSame(other, one)) one.ends = Math.max(one.ends, other.to)
      }
      for (let n = i - 1; n >= 0 && reach[n] >= one.begins - 4; n -= 1) {
        const other = tones[n]
        if (other.from < one.from && other.to >= one.begins - 4 && isSame(other, one)) {
          one.begins = Math.min(one.begins, other.from)
        }
      }
    }
    const end = Math.trunc(this.timeline.seconds / TONE_FRAME)
    const lastBeat = end - this.beatFrom(end - 1)
    for (const [i, one] of tones.entries()) {
      let first = i
      while (first > 0 && reach[first - 1] > one.begins - NEIGHBOUR) first -= 1
      for (let n = first; n < tones.length && tones[n].from < one.ends + NEIGHBOUR; n += 1) {
        const other = tones[n]
        if (isSame(other, one) || other.loudest <= one.loudest - 15) continue
        // Of those that are struck together the nearest is its neighbour, as where an instrument doubles its keys.
        const isNearer = (than: PlacedTone): boolean =>
          Math.abs(one.stepTo(other)) < Math.abs(one.stepTo(than))
        const isLater = (than: PlacedTone): boolean =>
          other.from > than.from + TOGETHER ||
          (other.from >= than.from - TOGETHER && isNearer(than))
        const isSooner = (than: PlacedTone): boolean =>
          other.from < than.from - TOGETHER ||
          (other.from <= than.from + TOGETHER && isNearer(than))
        if (other.from < one.begins - 3 && other.to > one.begins - NEIGHBOUR) {
          if (!one.before || isLater(one.before)) one.before = other
        }
        if (other.from > one.begins + 3) {
          if (!one.after || isSooner(one.after)) one.after = other
        }
      }
      // The last tone of a piece leads to its first one: most pieces go round.
      const goesRound = !one.after && one.ends > lastBeat && tones[0] !== one
      const until = goesRound ? end : (one.after?.from ?? Infinity)
      if (goesRound) one.after = tones[0]
      one.length = Math.min(one.ends, until) - one.begins
    }
    // What an instrument adds to its keys makes no chord of a line.
    const isAlone = this.playsAlone(tones.filter(({ heard }) => !heard.isAdded))
    for (const [i, one] of tones.entries()) {
      one.isAlone = isAlone
      one.stays = [one.from, one.to]
      let next = i
      while (next < tones.length && tones[next].from <= one.from + TOGETHER) next += 1
      one.goesOn = tones[next]?.from ?? Infinity
    }
    const line = isAlone ? tones.filter(({ heard }) => !heard.isAdded) : []
    line.forEach((one, i) => (one.stays = staysOn(line, i, this.beatFrom(one.from))))
    // The octave that an instrument adds to a key is there for as long as that is.
    for (const one of tones.filter(({ heard, isStray }) => heard.isAdded && !isStray)) {
      const isKey = ({ from, pitchClass }: PlacedTone): boolean =>
        pitchClass === one.pitchClass && Math.abs(from - one.from) <= NEAR
      one.stays = line.find(isKey)?.stays ?? one.stays
    }
  }

  /** Whether a part plays one tone at a time: seven in ten begin alone, and for less than half of the time two are held together. Its tones come in the order they begin. */
  private playsAlone(tones: readonly PlacedTone[]): boolean {
    const isOther = (a: PlacedTone, b: PlacedTone): boolean => {
      const apart = around(a.note - b.note)
      return Math.min(apart, 12 - apart) > 0.5
    }
    const alone = tones.filter((one, i) => {
      let first = i
      while (first > 0 && one.from - tones[first - 1].from <= 3) first -= 1
      for (let n = first; n < tones.length && tones[n].from - one.from <= 3; n += 1) {
        if (isOther(tones[n], one) && tones[n].loudest > one.loudest - 12) return false
      }
      return true
    })
    if (alone.length < 0.7 * tones.length) return false
    const plays = new Uint8Array(this.frames)
    const playsMore = new Uint8Array(this.frames)
    for (const one of tones) plays.fill(1, one.from, one.letGo)
    const reach = reachOf(tones, ({ letGo }) => letGo)
    tones.forEach((one, i) => {
      for (let n = i - 1; n >= 0 && reach[n] > one.from + 8; n -= 1) {
        const other = tones[n]
        if (!isOther(other, one)) continue
        const until = Math.min(one.letGo, other.letGo)
        for (let frame = one.from + 8; frame < until; frame += 1) {
          if (Math.abs(other.levelAt(frame) - one.levelAt(frame)) < 12) playsMore[frame] = 1
        }
      }
    })
    const count = (row: Uint8Array): number => row.reduce((sum, each) => sum + each, 0)
    return count(playsMore) < 0.5 * Math.max(1, count(plays))
  }
}
