// What is out of tune by itself: a part that lies beside all the others, and
// a tone of a part that is beside the rest of that part each time it comes.

import { isBent } from './harmony-reasons'
import { type Because, CENTS, type Fault, HEARD, type Meant } from './harmony-rubs'
import { type PlacedTone, type Scene } from './harmony-scene'
import { TONE_FRAME } from './tones'
import { around, middle, quantile } from './tones-figures'

/** Where some tones lie beside the keys, in half steps from -0.5 to 0.5: the middle of them, going round, each counting by its length. */
export function leanOf(tones: readonly PlacedTone[], long: (tone: PlacedTone) => number): number {
  let [x, y] = [0, 0]
  for (const tone of tones) {
    const turn = 2 * Math.PI * tone.note
    x += Math.cos(turn) * long(tone)
    y += Math.sin(turn) * long(tone)
  }
  return Math.atan2(y, x) / (2 * Math.PI)
}

const framesOf = ({ heard: { from, to } }: PlacedTone): number => to - from

/** How far a place beside the keys is from another, in half steps from -0.5 to 0.5. */
export const offFrom = (one: number, other: number): number => one - other - Math.round(one - other)

/** The tones of each part that some rule asks for, by the name of the part. */
function byPart(
  { tones }: Scene,
  isAsked: (tone: PlacedTone) => boolean,
): ReadonlyMap<string, readonly PlacedTone[]> {
  const parts = new Map<string, PlacedTone[]>()
  for (const tone of tones) {
    if (isAsked(tone)) parts.set(tone.part, [...(parts.get(tone.part) ?? []), tone])
  }
  return parts
}

// --- A part as a whole --------------------------------------------------------------

/** A part that lies beside the others as a whole. */
export interface Lean {
  readonly part: string
  /** How far, in half steps: under 0 where it is flat. */
  readonly by: number
  readonly from: number
  readonly to: number
  /** How many of its tones say so. */
  readonly tones: number
  /** It is a bell, whose pitch is not sure. */
  readonly meant?: Meant
}

/** A tone lasts so many frames to count, and all of a part so many seconds. A part is on the keys within this, and its tones agree within this share of the way to them. */
const WHOLE = { frames: 8, sec: 3, onKeys: 0.1, agree: 0.5 } as const

/** The parts of which enough is heard to say where they lie beside the keys, each with that. */
function lyingIn(
  scene: Scene,
): { readonly part: string; readonly tones: readonly PlacedTone[]; readonly lean: number }[] {
  const all = byPart(scene, (tone) => !tone.isStruck && tone.to - tone.from >= WHOLE.frames)
  return [...all].flatMap(([part, tones]) => {
    const frames = tones.reduce((sum, tone) => sum + framesOf(tone), 0)
    const isEnough = tones.length >= 2 && frames * TONE_FRAME >= WHOLE.sec
    return isEnough ? [{ part, tones, lean: leanOf(tones, framesOf) }] : []
  })
}

/** Where what plays in a piece lies beside the keys, in half steps: on them where most of any part does, and else where most of all does. */
export function homeIn(scene: Scene): number {
  const some = lyingIn(scene)
  const isOnKeys = some.some(({ tones }) => Math.abs(homeOf(tones, framesOf)) < WHOLE.onKeys)
  if (some.length === 0 || isOnKeys) return 0
  return homeOf(
    some.flatMap(({ tones }) => tones),
    framesOf,
  )
}

/**
 * Parts that lie 15 cents and more beside the others, which are at `home`,
 * where three in four of their tones agree.
 */
export function leaningParts(scene: Scene, home: number): Lean[] {
  const some = lyingIn(scene)
  if (some.length < 2) return []
  return some.flatMap(({ part, tones, lean }): Lean[] => {
    const by = offFrom(lean, home)
    const beside = tones.map(({ note }) => Math.abs(offFrom(note, lean)))
    if (100 * Math.abs(by) < CENTS || quantile(beside, 75) > WHOLE.agree * Math.abs(by)) return []
    return [
      {
        ...{ part, by, tones: tones.length },
        from: Math.min(...tones.map((tone) => tone.from)),
        to: Math.max(...tones.map((tone) => tone.to)),
        ...(!tones.every(({ heard }) => heard.isKnown) && { meant: 'bell' }),
      },
    ]
  })
}

// --- A tone of a part ---------------------------------------------------------------

/**
 * A key of a part is out of tune where it is so many cents beside the rest of
 * it, for so many seconds, three times and more and three times in four. The
 * pitch of such a tone roams by no more than this, in half steps. A part has
 * so many tones before one of them can be beside the others.
 */
const KEY = { cents: 20, sec: 0.2, times: 3, often: 0.75, roams: 0.3, tones: 6, wide: 0.5 } as const
/** Tones within this of each other say the same place of a part, in half steps. */
const SAME = 0.1

/**
 * The place of a part beside the keys that most of its tones share. Their mean
 * lies between the ones that are right and the ones that are not, and would
 * hide them both.
 */
export function homeOf(tones: readonly PlacedTone[], long: (tone: PlacedTone) => number): number {
  let best = { weight: 0, near: tones }
  for (let hundredth = 0; hundredth < 50; hundredth += 1) {
    for (const at of [hundredth / 100, -hundredth / 100]) {
      const near = tones.filter(({ note }) => {
        const off = note - at
        return Math.abs(off - Math.round(off)) <= SAME
      })
      const weight = near.reduce((sum, tone) => sum + long(tone), 0)
      if (weight > best.weight) best = { weight, near }
    }
  }
  return leanOf(best.near, long)
}

/** A tone is heard so many dB under its loudest. */
const FALLS = 20

/**
 * Each tone of a part that is beside the rest of it, wherever it is played,
 * and beside the others, which are at `home`. Where the rest is further from
 * those, it is that which is out of tune, and these tones are right.
 */
export function offByKey(scene: Scene, home: number): Fault[] {
  const isSteady = ({ isStruck, heard }: PlacedTone): boolean => {
    if (isStruck || !heard.isKnown || !heard.isSure || heard.wide >= KEY.wide) return false
    // Two low tones that no look can part are read as one between them: it roams, or no overtone bears it out.
    return heard.roams <= KEY.roams && (heard.borneOut >= 2 || heard.roams <= KEY.roams / 2)
  }
  const isStill = (tone: PlacedTone): boolean =>
    isSteady(tone) && tone.to - tone.from >= WHOLE.frames
  return [...byPart(scene, isStill).values()].flatMap((tones) => {
    if (tones.length < KEY.tones) return []
    const lean = homeOf(tones, (tone) => Math.min(framesOf(tone), 40))
    const rest = Math.abs(offFrom(lean, home))
    // Where the rest of it is in tune with the others this note has to be so too, and else with that.
    const lies = 100 * rest < CENTS ? home : lean
    const least = Math.max(rest, CENTS / 100)
    const keys = new Map<number, PlacedTone[]>()
    for (const tone of tones) {
      const key = Math.round(tone.note - lean)
      keys.set(key, [...(keys.get(key) ?? []), tone])
    }
    return [...keys].flatMap(([key, same]) => {
      const beside = (tone: PlacedTone): number => 100 * (tone.note - lean - key)
      const under = (tone: PlacedTone): number =>
        middle(heardIn(tone).map((frame) => scene.whole[frame] - tone.levelAt(frame)))
      const side = Math.sign(middle(same.map(beside)))
      const off = same.filter(
        (tone) =>
          side * beside(tone) >= KEY.cents &&
          Math.abs(offFrom(tone.note, home)) >= least &&
          (tone.to - tone.from) * TONE_FRAME >= KEY.sec &&
          under(tone) <= HEARD['out of tune'],
      )
      const isRule = off.length >= KEY.times && off.length >= KEY.often * same.length
      if (!isRule || same.length >= 0.5 * tones.length) return []
      return off.map((one): Fault => {
        const frames = heardIn(one)
        const [from, to] = [frames[0], frames[frames.length - 1] + 1]
        const cents = Math.abs(beside(one))
        const because: Because = 'this note'
        const beats = frames.length / scene.beatFrom(from)
        const told = { one, from, to, beats, cents, because, under: under(one) }
        return { kind: 'out of tune', ...told, by: -offFrom(one.note, lies) }
      })
    })
  })
}

/** The frames of a tone in which it is no 20 dB under its loudest. */
const heardIn = (tone: PlacedTone): number[] =>
  Array.from({ length: tone.to - tone.from }, (_, i) => tone.from + i).filter(
    (frame) => tone.levelAt(frame) > tone.loudest - FALLS,
  )

/** Whether one of two tones that are out of tune is so on purpose: a line bends its thirds, fifths and sevenths over a dominant chord. */
export function isBentOnPurpose(scene: Scene, { one, other, from, to }: Fault): boolean {
  const { isSeventh, root } = scene.chordAt(Math.trunc((from + to) / 2))
  return [one, other].some((tone) => {
    if (!isSeventh || !tone?.isAlone || tone.length / scene.beatFrom(tone.from) > 2.5) return false
    const over = around(tone.note - root)
    return isBent(over, 3.75) || (over > 9.6 && over < 10.6)
  })
}
