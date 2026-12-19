// What rings on after a stroke at another length. It goes on as it did, frame for
// frame and at its own pace, for a drum falls and a string dies away as fast in
// every tempo, and there is a joint in it only where it has to be.
//
// Made shorter it is copied up to the next stroke, and only right before that goes
// over to what led up to it in the file. Made longer it goes back once, by as much as
// is missing, and its last moment is the file's own. Both ways the next stroke comes
// in over what rang under it in the file. A held note that is let go before that has a
// joint before its end, which has its place on the beat, and another in the gap after it.
// With no room for that it has the one before its end, and is let go as long before the
// next stroke as it was. A short one stays as long as it was, and what goes back does so
// after it is gone. Else its end would be heard twice.
//
// What dies away is louder where it goes back than right before that. It is laid as loud as
// what stood there, and from there on comes back to its own level little by little. A wave
// before the next stroke it has that, and is the file's own again, frame for frame.
//
// The two sides of a joint are two moments of the same tones, and what of them stands against
// each other cancels. The joint is brought up by as much, so that a tone turns round in its wave
// there and leaves no hole. Turned round in less than a wave and a half a low one would click, so
// its joint is as long as that. Where there is no time for it, as right before the next stroke,
// or the low tone is not told for the noise over it, it is left softer.
//
// What is on its way to the next stroke, a swell or a slide, goes the whole way
// evenly, by jumps (fit-lay.ts). So does what is made so much longer that one jump
// back would reach into the stroke.

import { alikeness, byJumps, bestOf, type Slice } from './fit-lay'
import { endOf, heardEarly, type Knot, slideOf, swells } from './fit-moments'
import { crossed } from './fit-round'

/** The last moment before the next stroke is the file's own where there is a joint before it: so long, or a quarter of what is laid. */
const LAST_SECONDS = 0.06
/** How long one side of a joint takes to give way to the other. */
const JOINT_SECONDS = 0.012
/** And right before the next stroke, where it is heard for as long as it takes: no longer than a click needs to be none. */
const OVER_SECONDS = 0.005
/** And both as long as a wave of what sounds there, or a low tone would knock: up to one of 50 Hz. */
const WAVE_SECONDS = 0.02
/** For so long before the next stroke, at least, nothing but the file is laid, or the stroke would begin with a corner. */
const OWN_SECONDS = 0.003
/** How loud a sound stands on each side of a joint is told by so long before it: two waves of 50 Hz. */
const LEVEL_SECONDS = 0.04
/** What is softer where it goes back is raised by no more than this, 6 dB, or a gap or a breath would come up with it. */
const MOST_RAISED = 2
/** Two sides of a joint are held against each other for so long, a whole wave of 40 Hz. */
const ALIKE_SECONDS = 0.025
/** A note that was let go is heard twice where it goes back so far that it falls by 14 dB on the way, in 45 ms or less. */
const AGAIN = 10 ** 1.4
const FALLS_SECONDS = 0.045
/** It began to fall where it is no longer louder than this, 2 dB, in as long before that as its loudness is told in. */
const FALLING = 1.6
/** One note is so much alike to itself at some place within a wave. Two at once, or a drum, are less. */
const ALIKE = 0.9
/** One that is let go so soon after its stroke stays as long as it was, as one with more room behind it does (fit-moments.ts). */
const SHORT_SECONDS = 0.13
/** But where it is so much softer than what sounds from one stroke to the next that is no matter: 40 dB. */
const SOFT = 10 ** -4
/** And how loud it is is told in so long. */
const HEARD_SECONDS = 0.01
/** The end of a held note may be this far from its place on the beat for the sake of the joint before it. */
const END_SECONDS = 0.002
/** And where it goes along with the next stroke it may be so far from there. */
const ALONG_SECONDS = 0.005

/** Where the two sides of a joint cancel, what is left of them is raised by no more than 18 dB, or it is taken for no less than this. */
const LEAST_LEFT = 1 / 64
/** How far a tone moves is told over so long there. */
const HALF_SECONDS = 0.0005
/** And the joint takes so many waves of what sounds there, for a low tone that turns round in less would knock. */
const TURNS = 1.5
/** And it keeps its power in no less than so many: a little less, since so short a moment tells the length of a wave only nearly. */
const LEAST_TURNS = 1.25

/** The frame at which one sound begins to give way to another, and for how many it does so. */
interface Joint {
  readonly from: number
  readonly fade: number
  /** Whether it is long enough to keep its power where the two cancel. */
  readonly keeps?: boolean
}

/** One of the sounds a slice is laid of, one after the other, with the joint from the one before. */
interface Layer extends Joint {
  readonly sound: readonly Float32Array[]
  /** How many frames later it is laid than it lies in that. */
  readonly later: number
}

/**
 * How many frames a wave takes of what sounds in the `looked` frames before frame `to`. A tone
 * moves by its level times its pitch from frame to frame, so where there is noise or anything
 * high as well a wave is short.
 */
function waveAt(sound: readonly Float32Array[], to: number, looked: number): number {
  let [level, moves] = [0, 0]
  for (const x of sound) {
    for (let i = Math.max(1, to - looked); i < to; i += 1) {
      level += x[i] ** 2
      moves += (x[i] - x[i - 1]) ** 2
    }
  }
  return moves > 0 ? Math.round(2 * Math.PI * Math.sqrt(level / moves)) : 0
}

/**
 * What a joint that has come as far as `on` is brought up by, for two sides `alike` so much to
 * keep their power. Where they stand against each other the wave turns from one to the other.
 */
const lifted = (on: number, alike: number): number =>
  1 / Math.sqrt(Math.max(LEAST_LEFT, on * on + (1 - on) * (1 - on) + 2 * alike * on * (1 - on)))

/** Lays each sound from where it takes over up to where the next one does. */
function layersOver(layers: readonly Layer[], frames: number): Float32Array[] {
  const out = layers[0].sound.map(() => new Float32Array(frames))
  layers.forEach(({ sound, later, from, fade, keeps }, k) => {
    const before = layers[k - 1]
    const to = layers[k + 1]?.from ?? frames
    const alike = before
      ? alikeness(before.sound, from - before.later, sound, from - later, fade, 1)
      : 1
    out.forEach((y, c) => {
      for (let i = from; i < from + fade; i += 1) {
        const on = crossed(i - from, fade)
        const was = before.sound[c][i - before.later]
        y[i] =
          lifted(on, keeps ? alike : Math.max(0, alike)) *
          ((1 - on) * was + on * sound[c][i - later])
      }
      y.set(sound[c].subarray(from + fade - later, to - later), from + fade)
    })
  })
  return out
}

/**
 * Whether a tone turns round in `fade` frames without a click, for how long a wave is of what
 * sounds in the `looked` frames before frame `to`. How far a tone moves is told here over
 * `step` frames, half a millisecond, for from one frame to the next soft noise moves more than a
 * loud low tone.
 */
function turnsIn(
  sound: readonly Float32Array[],
  to: number,
  looked: number,
  step: number,
  fade: number,
): boolean {
  let [level, moves] = [0, 0]
  for (const x of sound) {
    for (let i = Math.max(step, to - looked); i < to; i += 1) {
      level += x[i] ** 2
      moves += (x[i] - x[i - step]) ** 2
    }
  }
  const wave = (Math.PI * step) / Math.asin(Math.min(1, Math.sqrt(moves / level) / 2))
  return fade >= LEAST_TURNS * wave
}

/** What makes a slice of a loop as long as it is to be, from its stroke to the next. */
export function ringer(audio: readonly Float32Array[], sampleRate: number) {
  const frames = (seconds: number): number => Math.round(seconds * sampleRate)
  const [last, fade, short, longest] = [
    LAST_SECONDS,
    JOINT_SECONDS,
    OVER_SECONDS,
    WAVE_SECONDS,
  ].map(frames)
  const [own, wide, slack, along, heard, near, half] = [
    OWN_SECONDS,
    ALIKE_SECONDS,
    END_SECONDS,
    ALONG_SECONDS,
    HEARD_SECONDS,
    LEVEL_SECONDS,
    HALF_SECONDS,
  ].map(frames)

  /** How many frames a joint takes that ends at frame `to` of a sound: `least`, or so many `waves` of what sounds before it if there are `most` for that. */
  const fadeAt = (
    sound: readonly Float32Array[],
    to: number,
    least: number,
    most: number,
    waves = 1,
  ): number => {
    const its = Math.round(waves * Math.min(waveAt(sound, to, wide), longest))
    return Math.max(least, Math.min(its, most))
  }

  /** A sound up to a joint, and from there on another, laid `later` frames later than it lies in that. */
  const withOne = (
    sound: readonly Float32Array[],
    joint: Joint,
    after: readonly Float32Array[],
    later: number,
  ): Float32Array[] => {
    const layers = [
      { sound, later: 0, from: 0, fade: 0 },
      { sound: after, later, ...joint },
    ]
    return layersOver(layers, after[0].length + later)
  }

  /**
   * By jumps, every part of it as much longer or shorter as any other. The last of what
   * slides comes from up to a wave ahead, and right before the next stroke it is as it was.
   */
  const evenly = (
    sound: readonly Float32Array[],
    slice: Slice,
    early: number,
    slides: boolean,
  ): Float32Array[] => {
    const { long, kept } = slice
    const out = byJumps(audio, sampleRate, slice, slides ? wide : 0)
    out.forEach((y, c) => y.set(sound[c].subarray(0, kept)))
    const its = fadeAt(out, long - early, Math.min(short, (long - kept) >> 2), (long - kept) >> 2)
    const joint = { from: long - early - its, fade: its }
    return withOne(out, joint, sound, long - sound[0].length)
  }

  /** The joint before a note is let go at frame `at`, for what is laid `later` frames later from there on. */
  const beforeEnd = (
    sound: readonly Float32Array[],
    at: number,
    later: number,
    kept: number,
  ): Joint => {
    const to = Math.min(at, at + later)
    const its = Math.min(fade, (to - kept) >> 1)
    return { from: to - its, fade: its, keeps: turnsIn(sound, to, wide, half, its) }
  }

  /**
   * A note that is let go before the next stroke. It comes to its end so much later or
   * earlier as the beat does, by a joint before that, and what is still missing or too
   * much is put in or left out in the gap after it. Null where there is no room for that.
   */
  const ended = (
    sound: readonly Float32Array[],
    { long, kept }: Slice,
    [before, after]: readonly Knot[],
    early: number,
  ): Float32Array[] | null => {
    const longer = long - sound[0].length
    // The gap has room for no more than this to be put in or left out, and the end makes up for the rest.
    const room = Math.max(0, sound[0].length - after.at - early - short)
    const due = Math.max(longer - room, Math.min(longer + room, before.place - before.at))
    if (beforeEnd(sound, before.at, due, kept).from - due - slack < kept >> 1) return null
    const [least, most] = [
      Math.max(due - slack, longer - room),
      Math.min(due + slack, longer + room),
    ]
    const later = bestOf(least, most, (by, step) => {
      const joint = beforeEnd(sound, before.at, by, kept)
      return alikeness(sound, joint.from, sound, joint.from - by, joint.fade, step)
    })
    // The gap is mended right before its last moment, the file's own, or as late as what is laid
    // before that lasts, for by then the tail of the note is gone. Where it is too short for that
    // it is mended right before the stroke.
    const over = after.at + Math.max(later, longer)
    const ends = long - early + Math.min(0, later - longer)
    const latest = Math.min(ends, long - last) - fade
    const gap = over <= latest ? { from: latest, fade } : { from: ends - short, fade: short }
    if (gap.from < over) return null
    const first = { sound, later: 0, from: 0, fade: 0 }
    const end = { sound, later, ...beforeEnd(sound, before.at, later, kept) }
    return layersOver([first, end, { sound, later: longer, ...gap }], long)
  }

  /** How loud a sound is in the 10 ms before frame `at` of it, or in the `looked` frames before that, as a power. */
  const powerAt = (sound: readonly Float32Array[], at: number, looked = heard): number =>
    sound.reduce(
      (all, x) => x.subarray(Math.max(0, at - looked), at).reduce((sum, v) => sum + v * v, all),
      0,
    )

  /**
   * The frame by which a slice goes over to its last moment, the file's own. One that is made
   * longer goes back there. Where a note that was let go would be heard twice for that, it goes
   * back before the note begins to fall, and `gone` is the frame from which on that is over.
   */
  const goesOver = (
    sound: readonly Float32Array[],
    { long, kept }: Slice,
    early: number,
  ): { readonly over: number; readonly gone: number | null } => {
    const count = sound[0].length
    const later = long - count
    const over = Math.min(count - early, long - Math.min(last, long >> 2))
    if (later < 0) return { over, gone: null }

    const all = sound.reduce((most, x) => x.reduce((sum, v) => sum + v * v, most), 0)
    const least = (SOFT * all * heard) / count
    const within = Math.min(later, frames(FALLS_SECONDS))
    const isLetGo = (at: number): boolean => {
      const then = powerAt(sound, Math.min(at + within, count - early))
      return powerAt(sound, at) > Math.max(least, AGAIN * then)
    }
    const step = heard >> 1
    let falls = Math.max(kept, over - later)
    while (falls < over && !isLetGo(falls)) falls += step
    if (falls >= over) return { over, gone: null }
    // A note that was held began to fall before that. What falls from its stroke on never was.
    let begins = falls
    while (begins > kept && powerAt(sound, begins - heard) > FALLING * powerAt(sound, begins)) {
      begins -= step
    }
    if (begins > kept) falls = begins

    const loud = powerAt(sound, falls)
    let gone = falls
    while (gone < count && AGAIN * powerAt(sound, gone) > loud) {
      if (2 * powerAt(sound, gone) > loud) falls = gone
      gone += step
    }
    return { over: falls, gone }
  }

  /**
   * Where the one joint is, in a slice that is not on its way anywhere: before a note is let
   * go that goes along with the next stroke, right before that stroke where the slice is made
   * shorter, and before its last moment, from frame `over` on, where it is made longer.
   */
  const jointOf = (
    sound: readonly Float32Array[],
    { long, kept }: Slice,
    early: number,
    ends: readonly Knot[],
    over: number,
    isLate: boolean,
  ): Joint => {
    const count = sound[0].length
    const later = long - count
    if (ends.length > 0) return beforeEnd(sound, ends[0].at, later, kept)
    if (later < 0 && !isLate) {
      const to = long - early
      const its = fadeAt(sound, to, Math.min(short, (to - kept) >> 1), (to - kept) >> 1)
      return { from: to - its, fade: its }
    }
    const back = kept + Math.max(0, later)
    const its = fadeAt(sound, over, Math.min(fade, long >> 3), over - back, TURNS)
    // A tone that slides late does so after the joint, and only once.
    const from = isLate ? (back + over - its) >> 1 : over - its
    return { from, fade: its, keeps: turnsIn(sound, from + its, wide, half, its) }
  }

  /** Whether what sounds before frame `at` is one note: `later` frames before that it is the same again, or within half a wave of there. */
  const isNote = (sound: readonly Float32Array[], at: number, later: number): boolean => {
    const [from, most] = [at - wide, longest >> 1]
    const by = bestOf(later - most, later + most, (back, step) =>
      alikeness(sound, from, sound, from - back, wide, step),
    )
    return alikeness(sound, from, sound, from - by, wide, 1) > ALIKE
  }

  /**
   * With one joint, from which on what dies away goes on dying. It is louder where it goes back,
   * and is laid as loud as what stood right before the joint. From there on it comes evenly, in
   * dB, to its own level, which it has a wave before the next stroke is heard, `early` frames
   * before the end.
   */
  const goingOn = (
    sound: readonly Float32Array[],
    long: number,
    early: number,
    joint: Joint,
  ): Float32Array[] => {
    const count = sound[0].length
    const later = long - count
    const to = joint.from + joint.fade
    const looked = Math.min(near, to - later)
    const [is, was] = [to, to - later].map((at) => powerAt(sound, at, looked) + 1e-12)
    const gain = Math.min(MOST_RAISED, Math.sqrt(is / was))
    const left = (long - early - to) >> 1
    const its = fadeAt(sound, count - early, Math.min(short, left), left)
    const [from, over] = [joint.from - later, count - early - its]
    const step = gain ** (1 / (from - over))
    const laid = sound.map((x) => {
      const y = x.slice()
      let level = gain
      for (let i = from; i < over; i += 1) {
        y[i] *= level
        level *= step
      }
      return y
    })
    return withOne(sound, joint, laid, later)
  }

  /** A slice at as many frames as it is to have. */
  return (slice: Slice): Float32Array[] => {
    const { start, end, long, kept } = slice
    const later = long - (end - start)
    const sound = audio.map((x) => x.subarray(start, end))
    if (later === 0) return sound.map((x) => x.slice())

    const room = Math.min(end - start, long) - kept
    const early = Math.min(Math.max(own, heardEarly(sound, sampleRate)), room >> 1)
    const ends = endOf(sound, sampleRate, slice)
    // A note that is let go nearly on the beat where it goes along with the next stroke does so.
    const isAlong = ends.every(({ at, place }) => Math.abs(later - (place - at)) < along)
    if (!isAlong) return ended(sound, slice, ends, early) ?? evenly(sound, slice, early, false)

    const slide = slideOf(sound, sampleRate, kept)
    const slides = slide === 'whole'
    if (slides || swells(sound, sampleRate, kept)) return evenly(sound, slice, early, slides)
    const { over, gone } = goesOver(sound, slice, early)
    // A short note stays as long as it was, and the silence after it is made longer evenly. A
    // longer one goes along with the next stroke, and so does one with next to no silence after it.
    const isShort = over < Math.max(frames(SHORT_SECONDS), kept + later + fade)
    if (gone !== null && isShort && gone + heard + early < end - start) {
      return evenly(sound, { ...slice, kept: gone }, early, false)
    }
    /** With one joint, or null where it would go back into the stroke, or where what seems to slide late is no single note. */
    const laid = (isLate: boolean): Float32Array[] | null => {
      const joint = jointOf(sound, slice, early, ends, over, isLate)
      if (joint.from < kept + Math.max(0, later)) return null
      if (isLate && !isNote(sound, joint.from, later)) return null
      // A note that is let go falls by itself, and no other one goes back after it was let go.
      const isDying = later > 0 && !isLate && ends.length === 0 && gone === null
      if (isDying) return goingOn(sound, long, early, joint)
      return withOne(sound, joint, sound, later)
    }
    return (
      (slide === 'late' ? laid(true) : null) ?? laid(false) ?? evenly(sound, slice, early, false)
    )
  }
}
