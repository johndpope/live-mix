import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { fitLoop } from '../fit'
import { heardEarly, slideOf } from '../fit-moments'
import { atPitch } from '../fit-speed'

const RATE = 48000
const framesOf = (seconds: number): number => Math.round(seconds * RATE)
const toDb = (power: number): number => 10 * Math.log10(power + 1e-13)
const wave = (hz: number, t: number): number => Math.sin(2 * Math.PI * hz * t)

/** What a stroke is `t` seconds after it begins. `noise` is new at every frame, from -1 to 1. */
type Sound = (t: number, i: number, noise: () => number) => number

interface Loop {
  readonly audio: readonly Float32Array[]
  readonly hits: readonly number[]
  readonly seconds: number
}

/** A knock that is over after some 15 ms. */
const knock = (t: number, noise: () => number): number => 0.25 * noise() * Math.exp(-t / 0.003)

/** A loop of a knock after each of `gaps`, with `sound` from there on up to the next one. */
function loopOf(gaps: readonly number[], sound: Sound): Loop {
  const chance = seededRandom(11, 'last moment')
  const noise = (): number => 2 * chance() - 1
  const seconds = gaps.reduce((sum, gap) => sum + gap, 0)
  const x = new Float32Array(framesOf(seconds))
  const hits = gaps.map((_, i) => gaps.slice(0, i).reduce((sum, gap) => sum + gap, 0.05))
  hits.forEach((hit, i) => {
    for (let k = 0; k < framesOf(gaps[i]); k += 1) {
      x[(framesOf(hit) + k) % x.length] = knock(k / RATE, noise) + sound(k / RATE, i, noise)
    }
  })
  return { audio: [x], hits, seconds }
}

/** What becomes of a loop, beside its file at that pitch, and the frames each stroke was at and is due at. */
function moved({ audio, hits, seconds }: Loop, semitones: number, ratio: number) {
  const plan = { beats: 8, ratio, semitones, how: 'cut', said: '' } as const
  const [out] = fitLoop(audio, RATE, plan, { seconds: seconds * ratio }, hits)
  const [file] = atPitch(audio, semitones)
  const was = hits.map((hit) => Math.round((hit * file.length) / seconds))
  const due = hits.map((hit) => Math.round((hit * out.length) / seconds))
  return { out, file, was, due }
}

/**
 * For how many frames, from a hair after each stroke but the last, a loop is the file
 * from there on, and for how many it is the file before the next stroke. What goes back
 * may be so at a level of its own there, which moves by less than 0.01 dB from frame to frame.
 */
function ownFrames({ out, file, was, due }: ReturnType<typeof moved>) {
  const hair = framesOf(0.001)
  // A stroke may begin up to 2 ms beside the place it was found at, in both.
  const near = Array.from({ length: 2 * framesOf(0.002) + 1 }, (_, k) => k - framesOf(0.002))
  const most = (count: (by: number) => number): number => Math.max(...near.map(count))
  return was.slice(0, -1).map((at, i) => {
    const long = due[i + 1] - due[i]
    const after = most((by) => {
      let k = hair
      while (k < long && out[due[i] + by + k] === file[at + k]) k += 1
      return k
    })
    const before = most((by) => {
      let [k, level] = [hair, 1]
      while (k < long) {
        const [is, its] = [out[due[i + 1] + by - k], file[was[i + 1] - k]]
        if (Math.abs(is - level * its) > 0.0012 * Math.abs(level * its)) break
        if (its !== 0) level = is / its
        k += 1
      }
      return k
    })
    return { long, after, before }
  })
}

const dying =
  (hz: readonly number[], seconds: number, hiss: number): Sound =>
  (t, i, noise) =>
    0.3 * wave(hz[i % hz.length], t) * Math.exp(-t / seconds) + hiss * noise()
const chord: Sound = (t, _, noise) => {
  const tones = [196, 247, 311].reduce((sum, hz) => sum + 0.1 * wave(hz, t), 0)
  return tones * Math.exp(-t / 0.4) + 0.05 * noise()
}

describe('a ring made longer or shorter', () => {
  const four = [0.4, 0.4, 0.4, 0.4]
  const sounds: readonly [string, readonly number[], Sound][] = [
    ['a chord over hiss', four, chord],
    ['a bass', four, dying([55, 49, 65, 41], 0.5, 0)],
    ['a tone over hiss', four, dying([220, 262, 330, 247], 0.4, 0.05)],
    [
      'a click of wood over hiss',
      [0.25, 0.125, 0.125, 0.25, 0.25],
      dying([900, 905, 783], 0.045, 0.02),
    ],
    ['steady hiss', four, (_t, _i, noise) => 0.05 * noise()],
  ]
  const cases = sounds.flatMap(([name, gaps, sound]) =>
    (
      [
        [-3, 1],
        [0, 0.8],
        [-0.14, 1],
        [3, 1],
        [0, 1.25],
        [0.14, 1],
      ] as const
    ).map(([semitones, ratio]) => [name, semitones, ratio, gaps, sound] as const),
  )

  it.each(cases)(
    '%s moved by %f semitones and made %f as long is the file from each stroke on and the file before the next one',
    (name, semitones, ratio, gaps, sound) => {
      // A joint is short, but in a low tone, where it would knock: a wave of it, or one and a half where it goes back.
      const [ends, joint] = name === 'a bass' ? [0.026, 0.033] : [0.0145, 0.023]
      for (const { long, after, before } of ownFrames(
        moved(loopOf(gaps, sound), semitones, ratio),
      )) {
        // One joint is all there is beside them.
        expect(after + before).toBeGreaterThan(long - framesOf(joint))
        const isLonger = semitones > 0 || ratio > 1
        // Made longer it leads into the stroke as it did, and made shorter it goes on up to there.
        if (isLonger) expect(before).toBeGreaterThan(Math.min(framesOf(0.058), long / 4 - 48))
        else expect(after).toBeGreaterThan(long - framesOf(ends))
      }
    },
  )
})

describe('what rings on with nothing else in it', () => {
  const four = [0.4, 0.4, 0.4, 0.4]
  const ringOf =
    (...hz: readonly number[]): Sound =>
    (t) =>
      0.1 * hz.reduce((sum, one) => sum + wave(one, t), 0) * Math.exp(-t / 0.6)

  it.each([
    [0, 0.9],
    [0, 0.8],
    [-3, 1],
  ])(
    'has no click before the next stroke, a chord moved by %i semitones and made %f as long',
    (semitones, ratio) => {
      const made = moved(loopOf(four, ringOf(392, 494, 587)), semitones, ratio)
      /** How sharp its sharpest corner is from 12 ms before a stroke to 1 ms before it. */
      const corner = (x: Float32Array, stroke: number): number => {
        let most = 0
        for (let k = stroke - framesOf(0.012); k < stroke - framesOf(0.001); k += 1) {
          const bend = x[k - 2] - 4 * x[k - 1] + 6 * x[k] - 4 * x[k + 1] + x[k + 2]
          most = Math.max(most, Math.abs(bend))
        }
        return most
      }
      made.due.slice(1).forEach((to, i) => {
        expect(corner(made.out, to) / corner(made.file, made.was[i + 1])).toBeLessThan(5)
      })
    },
  )

  it.each<[string, number, number, Sound]>([
    ['a note less than a quarter of a wave off', 0.8, 0.4, ringOf(252.5)],
    ['a chord', 0.8, 0.4, ringOf(220, 277, 330)],
    ['a low tone in short slices', 1.4, 0.125, ringOf(41)],
    ['a drum that is soon over', 1.25, 0.4, (t) => 0.3 * wave(180, t) * Math.exp(-t / 0.02)],
    ['noise that dies away', 1.4, 0.4, (t, _, noise) => 0.2 * noise() * Math.exp(-t / 0.08)],
  ])('has one joint and no more, %s made %f as long', (_, ratio, gap, ring) => {
    const loop = loopOf(new Array<number>(8).fill(gap), ring)
    for (const { long, after, before } of ownFrames(moved(loop, 0, ratio))) {
      if (ratio < 1) expect(after).toBeGreaterThan(long - framesOf(0.011))
      else {
        expect(after + before).toBeGreaterThan(long - framesOf(0.023))
        // It goes back as late as it can: before its last 60 ms, or where the file ends.
        const latest = Math.min(long - framesOf(0.06), framesOf(gap))
        expect(after).toBeGreaterThan(latest - framesOf(0.023))
      }
    }
  })
})

/** The power of `x` in 5 ms about frame `at`. */
function powerAt(x: Float32Array, at: number): number {
  const those = x.subarray(at - framesOf(0.0025), at + framesOf(0.0025))
  return those.reduce((sum, value) => sum + value ** 2, 0) / those.length
}

/**
 * How many dB what lies in the last 60 ms before each next stroke is at most over
 * the file, and under it: beside what that has so long before its next stroke or so
 * long after the last one, 6 ms about, whichever is nearer.
 */
function besideFile(made: ReturnType<typeof moved>): { over: number; under: number } {
  let [over, under] = [-Infinity, -Infinity]
  const step = framesOf(0.002)
  for (let i = 0; i + 1 < made.was.length; i += 1) {
    const [was, is] = [made.was, made.due].map((at) => [at[i], at[i + 1]])
    for (let back = 3 * step; back < framesOf(0.06); back += step) {
      const its = [was[1] - back, was[0] + is[1] - is[0] - back].flatMap((at) =>
        [-3, -2, -1, 0, 1, 2, 3]
          // So long after the last stroke the file may be over already: then it is its last moment.
          .map((k) => Math.min(at + k * step, was[1] - framesOf(0.003)))
          .map((near) => toDb(powerAt(made.file, near))),
      )
      const level = toDb(powerAt(made.out, is[1] - back))
      over = Math.max(over, level - Math.max(...its))
      under = Math.max(under, Math.min(...its) - level)
    }
  }
  return { over, under }
}

/** The partials of one note, each softer than the one below it. */
const partials = (hz: number, count: number, t: number): number =>
  Array.from({ length: count }, (_, k) => wave((k + 1) * hz, t) / (k + 1)).reduce((a, b) => a + b)

describe('the last moment before a stroke', () => {
  const NOTES = [110, 131, 98, 147]

  it.each([
    [3, 1],
    [0, 1 / 0.9],
    [-5, 1],
  ])(
    'moved by %i semitones and made %f as long has nothing in the silence after a loud note',
    (semitones, ratio) => {
      // The note is on the half of the beat, with a noise of its own, and gone 80 ms before the next.
      const loop = loopOf([0.5, 0.5, 0.5, 0.5], (t, i, noise) => {
        const on = Math.max(0, Math.min(1, (t - 0.25) / 0.004, (0.42 - t) / 0.006))
        return on * (0.3 * partials(NOTES[i], 6, t) + 0.12 * noise())
      })
      expect(besideFile(moved(loop, semitones, ratio)).over).toBeLessThan(3)
    },
  )

  it.each([
    [3, 1],
    [0, 1 / 0.9],
    [-5, 1],
  ])(
    'moved by %i semitones and made %f as long has nothing of a held note with breath in it that was let go',
    (semitones, ratio) => {
      const loop = loopOf([0.5, 0.5, 0.5, 0.5], (t, i, noise) => {
        const on = Math.max(0, Math.min(1, t / 0.03, (0.4 - t) / 0.012))
        return on * (0.15 * partials(2 * NOTES[i], 14, t) + 0.03 * noise())
      })
      expect(besideFile(moved(loop, semitones, ratio)).over).toBeLessThan(3)
    },
  )

  it.each([
    [-5, 1],
    [5, 1],
    [0, 1 / 0.9],
  ])(
    'moved by %i semitones and made %f as long has bright noise that dies fast as loud as it was',
    (semitones, ratio) => {
      const loop = loopOf(new Array<number>(8).fill(0.273), (t, i, noise) => {
        const low = i % 4 === 0 ? 0.6 * wave(50 + 90 * Math.exp(-t / 0.02), t) : 0
        const bright = (i % 2 ? 0.15 : 0.22) * noise() * Math.exp(-t / 0.055)
        return low * Math.exp(-t / 0.12) + bright
      })
      const made = moved(loop, semitones, ratio)
      const highs = (x: Float32Array): Float32Array =>
        x.map((value, i) => (i > 1 ? value - 2 * x[i - 1] + x[i - 2] : 0))
      const { over, under } = besideFile({ ...made, out: highs(made.out), file: highs(made.file) })
      expect(over).toBeLessThan(1)
      expect(under).toBeLessThan(1)
    },
  )
})

describe('a tone that slides only in its last moment', () => {
  // It goes up by two semitones in the last 80 ms before the next stroke.
  const [gap, slides] = [0.4, 0.08]
  const note: Sound = (t) => {
    const past = Math.max(0, t - (gap - slides))
    const pace = Math.LN2 / 6 / slides
    return 0.3 * Math.sin(2 * Math.PI * 330 * (t - past + (Math.exp(pace * past) - 1) / pace))
  }

  it('is told from one that slides all the way, and from one that comes to its pitch', () => {
    const those = (sound: Sound): readonly Float32Array[] => [
      Float32Array.from({ length: framesOf(gap) }, (_, k) => sound(k / RATE, 0, () => 0)),
    ]
    const slideIn = (sound: Sound) => slideOf(those(sound), RATE, framesOf(0.06))
    expect(slideIn(note)).toBe('late')
    expect(slideIn((t) => 0.3 * wave(330 * (1 + 0.1 * t), t))).toBe('whole')
    expect(slideIn((t) => 0.3 * wave(330, t + 0.002 * Math.exp(-t / 0.03)))).toBeNull()
    // Where two tones beat the strongest is a little higher and lower by turns.
    expect(slideIn((t) => 0.2 * wave(196, t) + 0.12 * wave(215.6, t))).toBeNull()
  })

  it.each([
    [0, 0.8],
    [0, 1.25],
    [-4, 1],
  ])('moved by %i semitones and made %f as long goes all the way', (semitones, ratio) => {
    const made = moved(loopOf([gap, gap, gap, gap], note), semitones, ratio)
    for (const { before } of ownFrames(made)) expect(before).toBeGreaterThan(framesOf(slides))
  })
})

describe('a note that is let go right before the next one', () => {
  const [gap, notes] = [0.4, [262, 330, 294, 392]]
  const on = (part: number): number => Math.sin((Math.PI / 2) * Math.min(1, Math.max(0, part)))
  /** Each note goes in the 25 ms before the next, which comes up in `rise` seconds and is found `late` seconds after it begins. */
  const lineOf = (rise: number, late: number): Loop =>
    loopOf([gap, gap, gap, gap], (t, i) => {
      const [is, next] = [notes[i], notes[(i + 1) % notes.length]]
      const goes = 0.2 * on((t + late) / rise) * on((gap - late - t) / 0.025) * wave(is, t)
      return goes + 0.2 * on((t - gap + late) / rise) * wave(next, t - gap)
    })

  /** How often it is 10 dB softer than a note from each to the next, and for how many ms in all. */
  function gapsOf(x: Float32Array, strokes: readonly number[]): { often: number; long: number }[] {
    return strokes.slice(0, -1).map((at, i) => {
      const [from, to] = [at, strokes[i + 1]].map((one) => one + framesOf(0.15))
      let [often, long, was] = [0, 0, false]
      for (let k = from; k < to; k += framesOf(0.001)) {
        const isSoft = powerAt(x, k) < 0.002
        if (isSoft) long += 1
        if (isSoft && !was) often += 1
        was = isSoft
      }
      return { often, long }
    })
  }

  const loops: readonly [string, Loop][] = [
    ['struck', lineOf(0.003, 0)],
    ['that comes up slowly and is found late', lineOf(0.03, 0.025)],
  ]
  const cases = loops.flatMap(([name, loop]) =>
    (
      [
        [3, 1],
        [0, 1 / 0.9],
        [0, 1.25],
        [0, 1 / 1.1],
        [-5, 1],
      ] as const
    ).map(([semitones, ratio]) => [name, semitones, ratio, loop] as const),
  )

  it.each(cases)(
    'goes once, and as fast as it did, before one %s, moved by %i semitones and made %f as long',
    (_, semitones, ratio, loop) => {
      const { out, file, was, due } = moved(loop, semitones, ratio)
      const its = gapsOf(file, was)
      gapsOf(out, due).forEach(({ often, long }, i) => {
        expect(often).toBe(its[i].often)
        // Made shorter it goes over to its last moment right before the next stroke, in 5 ms.
        const isShorter = semitones < 0 || ratio < 1
        expect(Math.abs(long - its[i].long)).toBeLessThanOrEqual(isShorter ? 4 : 3)
      })
    },
  )
})

describe('a held note that is over before the next one', () => {
  const [HIGH, LOW] = [
    [262, 330, 294, 392],
    [110, 98, 131, 123],
  ]
  /** Notes `gap` seconds apart, each let go `quiet` seconds before the next, in a room with some noise. */
  const lineOf = (hz: readonly number[], gap: number, quiet: number, room: number): Loop =>
    loopOf([gap, gap, gap, gap], (t, i, noise) => {
      const held = Math.max(0, Math.min(1, t / 0.005, (gap - quiet - t) / 0.006))
      return 0.2 * held * wave(hz[i], t) + room * noise()
    })

  /** When each note but the last is over, how soft it is at most before that, and how loud it is again after it. */
  function endsOf(x: Float32Array, strokes: readonly number[]) {
    // A wave of the lowest.
    const size = framesOf(1 / 98)
    const level = (at: number): number => {
      const power = x.subarray(at, at + size).reduce((sum, value) => sum + value ** 2, 0)
      return toDb(power / size / 0.02)
    }
    const levels = (from: number, to: number): number[] =>
      Array.from({ length: Math.ceil((to - from) / 48) }, (_, k) => level(from + 48 * k))
    return strokes.slice(0, -1).map((at, i) => {
      const from = at + framesOf(0.02)
      const next = strokes[i + 1] - framesOf(0.003) - size
      const long = levels(from, next).findIndex((is) => is < -6) * 48
      return {
        over: from + long - at,
        softest: Math.min(...levels(from, from + long - framesOf(0.012))),
        again: Math.max(...levels(from + long + framesOf(0.012), next)),
      }
    })
  }

  it.each([
    // Told by where the beat has it: a note of some length, with little room behind it.
    [0.4, 0.035, 0, 1.1, HIGH],
    [0.4, 0.035, 5, 1, HIGH],
    [0.25, 0.05, 5, 1, HIGH],
    [0.4, 0.1, 3, 1, HIGH],
    [0.4, 0.1, 3, 1, LOW],
    [0.4, 0.1, 0, 1.25, LOW],
    // With next to no silence behind it.
    [0.5, 0.015, 3, 1, HIGH],
    [0.25, 0.012, 0, 1.25, HIGH],
    // And short ones, that stay as long as they were.
    [0.2, 0.05, 3, 1, HIGH],
    [0.2, 0.04, 5, 1, HIGH],
    [0.2, 0.08, 5, 1, LOW],
    [0.2, 0.1, 0, 1.25, HIGH],
  ])(
    '%f s later, and silent for %f s, moved by %i semitones and made %f as long is heard once and has no hole',
    (gap, quiet, semitones, ratio, hz) => {
      const { out, file, was, due } = moved(lineOf(hz, gap, quiet, 0), semitones, ratio)
      const its = endsOf(file, was)
      endsOf(out, due).forEach(({ over, softest, again }, i) => {
        expect(softest).toBeGreaterThan(-1.5)
        expect(again).toBeLessThan(-30)
        // A short one is as long as it was. A longer one is as long as the beat says, or over as
        // long before the next stroke as it was.
        const [own, long, gone] = [its[i].over, due[i + 1] - due[i], was[i + 1] - was[i]]
        const places = gap === 0.2 ? [own] : [(own * long) / gone, own + long - gone]
        expect(over).toBeGreaterThan(Math.min(...places) - framesOf(0.006))
        expect(over).toBeLessThan(Math.max(...places) + framesOf(0.006))
      })
    },
  )

  it.each([1.1, 1.25, 0.9, 0.8])(
    'made %f as long has a last moment in the room behind it that is the file',
    (ratio) => {
      const made = moved(lineOf(HIGH, 0.4, 0.14, 0.004), 0, ratio)
      for (const { before } of ownFrames(made)) expect(before).toBeGreaterThan(framesOf(0.058))
    },
  )
})

it.each([
  [0, 1 / 1.1],
  [0, 1 / 1.05],
  [-5, 1],
  [0, 1 / 0.9],
])(
  'a low tone under soft ticks does not knock, moved by %i semitones and made %f as long',
  (semitones, ratio) => {
    const gap = 0.13
    const ticks = loopOf(new Array<number>(16).fill(gap), () => 0)
    // It comes round in the loop a whole number of times, 53 Hz high.
    const audio = [ticks.audio[0].map((x, i) => 0.4 * x + 0.3 * wave(110 / (16 * gap), i / RATE))]
    const { out, file, was, due } = moved({ ...ticks, audio }, semitones, ratio)
    /** How sharply the tone bends at most within a millisecond, from 25 ms after a tick to the next. */
    const bends = (x: Float32Array, strokes: readonly number[]): number => {
      const half = framesOf(0.0005)
      let most = 0
      strokes.slice(1).forEach((to, i) => {
        for (let k = strokes[i] + framesOf(0.025); k < to - 3 * half; k += 1) {
          most = Math.max(most, Math.abs(x[k - half] - 2 * x[k] + x[k + half]))
        }
      })
      return most
    }
    expect(bends(out, due) / bends(file, was)).toBeLessThan(2.5)
  },
)

it('hears a stroke that begins before it was found', () => {
  const noise = seededRandom(3, 'early')
  const ring = Float32Array.from({ length: framesOf(0.3) }, (_, k) => 0.1 * wave(98, k / RATE))
  expect(heardEarly([ring], RATE)).toBe(0)
  const early = framesOf(0.006)
  const from = ring.length - early
  const x = ring.map((value, i) => value + (i < from ? 0 : 0.3 * (2 * noise() - 1)))
  expect(Math.abs(heardEarly([x], RATE) - early)).toBeLessThanOrEqual(framesOf(0.001))
})
