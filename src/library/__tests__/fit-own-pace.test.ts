import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { fitLoop } from '../fit'
import { unmarked } from '../fit-cut'
import { endOf, slideOf, swells } from '../fit-moments'
import { atPitch } from '../fit-speed'

const RATE = 48000
const framesOf = (seconds: number): number => Math.round(seconds * RATE)
const toDb = (power: number): number => 10 * Math.log10(power + 1e-20)

/** What is heard so many seconds after a stroke. */
type Sound = (t: number) => number

/** A drum that falls to 52 Hz from three times that, and from a loud start to nothing. */
const drumOf =
  (dies: number, falls = 0.02): Sound =>
  (t) =>
    0.8 *
    Math.exp(-t / dies) *
    Math.sin(2 * Math.PI * 52 * (t + 2 * falls * (1 - Math.exp(-t / falls))))
const kick = drumOf(0.07)

/** Noise that is the same each time it is asked for. */
function noiseOf(name: string, falls: number, gain: number): Sound {
  const chance = seededRandom(3, name)
  const noise = Float32Array.from({ length: RATE }, () => 2 * chance() - 1)
  return (t) => gain * noise[framesOf(t)] * Math.exp(-t / falls)
}

/** `cents` as a factor. */
const up = (cents: number): number => 2 ** (cents / 1200)

/** Five partials over a pitch that goes its own way, each so loud at each moment. */
function toneOf(hzAt: (t: number) => number, gainAt: (t: number) => number): Sound {
  let [waves, was] = [0, 0]
  return (t) => {
    waves += (t - was) * hzAt(t)
    was = t
    let sum = 0
    for (let k = 1; k <= 5; k += 1) sum += Math.sin(2 * Math.PI * k * waves) / k
    return 0.3 * gainAt(t) * sum
  }
}

const soundOf = (sound: Sound, seconds: number): Float32Array[] => [
  Float32Array.from({ length: framesOf(seconds) }, (_, i) => sound(i / RATE)),
]

/** A loop of so many `seconds` of `sounds`, each at the seconds it is struck at, that goes round. */
function loopOf(
  seconds: number,
  sounds: readonly { readonly at: number; readonly long: number; readonly sound: Sound }[],
): Float32Array {
  const x = new Float32Array(framesOf(seconds))
  for (const { at, long, sound } of sounds) {
    for (let i = 0; i < framesOf(long); i += 1) x[(framesOf(at) + i) % x.length] += sound(i / RATE)
  }
  return x
}

const moved = (x: Float32Array, marks: readonly number[], semitones: number, ratio: number) =>
  fitLoop(
    [x],
    RATE,
    { beats: 8, ratio, semitones, how: 'cut', said: '' },
    { seconds: (x.length / RATE) * ratio },
    marks,
  )[0]

const levelOf = (x: Float32Array, from: number, seconds: number): number => {
  const those = x.subarray(framesOf(from), framesOf(from + seconds))
  return toDb(those.reduce((sum, value) => sum + value ** 2, 0) / those.length)
}

/** For how many seconds from `at` on `x` is the frames of `file` from `from` on, begun within 1 ms of there. */
function copiedFor(file: Float32Array, from: number, x: Float32Array, at: number): number {
  let most = 0
  for (let by = -48; by <= 48; by += 1) {
    let k = 0
    // The frames before the stroke may be those of what led up to it.
    while (k < file.length && x[framesOf(at) + by + 48 + k] === file[framesOf(from) + 48 + k])
      k += 1
    most = Math.max(most, k + 48)
  }
  return most / RATE
}

describe('what follows a stroke', () => {
  // A drum on every beat, a noise with it, and a second one between: 0.3 and 0.2 s apart, over a low hiss.
  const marks = [0.05, 0.35, 0.55, 0.85, 1.05, 1.35]
  const seconds = 1.55
  const snare = noiseOf('snare', 0.05, 0.3)
  const loop = loopOf(seconds, [
    ...marks.map((at, i) => ({ at, long: 0.5, sound: i % 2 === 0 ? kick : snare })),
    { at: 0, long: 1, sound: noiseOf('hiss', 1e9, 0.003) },
  ])

  it.each([
    [0, 1.12],
    [0, 0.9],
    [2, 1],
    [-2, 1],
    [0, 1.25],
    [0, 0.8],
  ])(
    'goes on at its own pace, moved by %i semitones and made %f as long: to the frame up to shortly before the next',
    (semitones, ratio) => {
      const [file] = atPitch([loop], semitones)
      const by = file.length / loop.length
      const out = moved(loop, marks, semitones, ratio)
      marks.slice(0, -1).forEach((mark, i) => {
        const [was, is] = [by, ratio].map((times) => (marks[i + 1] - mark) * times)
        const copied = copiedFor(file, mark * by, out, mark * ratio)
        // Made longer it goes back before its last 60 ms, or where the file ends, which the next stroke
        // begins 14 ms before at most. The joint takes one and a half waves of the drum, and 12 ms of the noise.
        const joint = i % 2 === 0 ? 0.031 : 0.013
        const goesOn = is > was ? Math.min(was - 0.014, is - 0.06) - joint : is - 0.034
        expect(copied, `after stroke ${i}`).toBeGreaterThan(goesOn)
      })
    },
  )

  it('does not dip before the next stroke where something is put in', () => {
    const struck = [0.02, 0.52, 1.02, 1.52]
    const dying = (): Sound =>
      toneOf(
        () => 262,
        (t) => Math.exp(-t / 0.08),
      )
    const out = moved(
      loopOf(
        2,
        struck.map((at) => ({ at, long: 0.5, sound: dying() })),
      ),
      struck,
      0,
      1.12,
    )
    // From 40 ms before it on nothing is softer than the last of it, which is as it was.
    const before = (ms: number): number => levelOf(out, struck[1] * 1.12 - ms / 1000, 0.01)
    const last = before(10.5)
    for (const ms of [40, 35, 30, 25, 20, 15]) {
      expect(before(ms), `${ms} ms before`).toBeGreaterThan(last - 0.4)
    }
  })
})

describe('what is on its way to the next stroke', () => {
  const GAP = 0.4
  const dies = (t: number): number => Math.exp(-3 * t)
  const [steady, cymbal] = [noiseOf('steady', 1e9, 0.3), noiseOf('cymbal', 1e9, 0.05)]

  it.each<[string, boolean, boolean, Sound]>([
    ['a string dies away', false, false, toneOf(() => 220, dies)],
    ['a drum falls and dies away', false, false, kick],
    ['a drum falls all the way to the next', false, false, drumOf(0.2, 0.2)],
    ['noise goes on', false, false, steady],
    [
      'a note grows by 12 dB',
      true,
      false,
      toneOf(
        () => 220,
        (t) => 0.25 * 4 ** (t / GAP),
      ),
    ],
    ['noise is turned round', true, false, (t) => steady(t) * Math.exp(-6 * (GAP - t))],
    [
      'a cymbal is turned round over a drum',
      true,
      false,
      (t) => kick(t) + cymbal(t) * Math.exp(-12 * (GAP - t)),
    ],
    ['a note slides up', false, true, toneOf((t) => 220 * up(1200 * t), dies)],
    ['a note slides down', false, true, toneOf((t) => 220 * up(-500 * t), dies)],
    [
      'a note comes to its pitch from below',
      false,
      false,
      toneOf((t) => 220 * up(-240 * Math.exp(-t / 0.03)), dies),
    ],
    [
      'a note trembles',
      false,
      false,
      toneOf((t) => 220 * up(40 * Math.sin(2 * Math.PI * 5.5 * t)), dies),
    ],
    [
      'two notes beat',
      false,
      false,
      (t) => 0.3 * dies(t) * (Math.sin(2 * Math.PI * 220 * t) + Math.sin(2 * Math.PI * 223 * t)),
    ],
  ])('is told where %s: it swells %s, it slides %s', (_, isSwell, isSlide, sound) => {
    const made = soundOf(sound, GAP)
    expect(swells(made, RATE, framesOf(0.06))).toBe(isSwell)
    expect(slideOf(made, RATE, framesOf(0.06)) === 'whole').toBe(isSlide)
  })

  it.each([
    [0, 1.2],
    [0, 0.83],
    [2, 1],
  ])(
    'moved by %i semitones and made %f as long: a cymbal that is turned round over a drum grows evenly up to it',
    (semitones, ratio) => {
      const marks = [0.05, 0.45, 0.85, 1.25]
      const loop = loopOf(
        4 * GAP,
        marks.flatMap((at, i) => {
          const hiss = noiseOf(`hiss ${i}`, 1e9, 0.1)
          const turned: Sound = (t) => hiss(t) * Math.exp(-12 * (GAP - t))
          return [
            { at, long: GAP, sound: kick },
            { at, long: GAP, sound: turned },
          ]
        }),
      )
      const by = up(-100 * semitones)
      // From frame to frame the noise takes far larger steps than the drum.
      const [was, is] = [atPitch([loop], semitones)[0], moved(loop, marks, semitones, ratio)].map(
        (x) => x.map((value, i) => value - (x[i - 1] ?? 0)),
      )
      for (const mark of marks) {
        for (const part of [0.4, 0.6, 0.8]) {
          const [from, to] = [GAP * by, GAP * ratio].map((gap) => 0.06 + part * (gap - 0.06))
          const level = levelOf(is, mark * ratio + to - 0.02, 0.04)
          const due = levelOf(was, mark * by + from - 0.02, 0.04)
          expect(Math.abs(level - due), `${part} of the way after ${mark}`).toBeLessThan(1.5)
        }
      }
    },
  )
})

describe('where a held note is let go', () => {
  /** A note held for so long, that is gone 20 ms later. */
  const held =
    (seconds: number): Sound =>
    (t) =>
      0.3 * Math.sin(2 * Math.PI * 220 * t) * Math.min(1, Math.max(0, 1 - (t - seconds) / 0.02))
  const endsOf = (sound: Sound, ratio: number) =>
    endOf(soundOf(sound, 0.5), RATE, {
      start: 0,
      end: framesOf(0.5),
      long: framesOf(0.5 * ratio),
      kept: framesOf(0.06),
    })

  it.each([0.8, 1.2])('made %f as long: on the beat after a long note', (ratio) => {
    const ends = endsOf(held(0.3), ratio)
    expect(ends).toHaveLength(2)
    // It is half as loud 10 ms after it was let go, and that is what has its place.
    for (const { at, place } of ends) {
      expect(Math.abs(place - at - framesOf(0.31 * (ratio - 1)))).toBeLessThan(framesOf(0.002))
    }
  })

  it('is told of a low note too, wherever its wave stands when it is let go', () => {
    for (let hz = 41; hz <= 250; hz *= 2 ** (1 / 12)) {
      for (const long of [0.3, 0.302, 0.304]) {
        const letGo = (t: number): number => Math.min(1, Math.max(0, 1 - (t - long) / 0.008))
        for (const ratio of [0.8, 1.2]) {
          const ends = endsOf(
            toneOf(() => hz, letGo),
            ratio,
          )
          expect(ends, `${hz} Hz for ${long} s, ${ratio} as long`).toHaveLength(2)
          for (const { at, place } of ends) {
            expect(Math.abs(place - at - framesOf(long * (ratio - 1)))).toBeLessThan(
              framesOf(0.004),
            )
          }
        }
      }
    }
  })

  const snare = noiseOf('snare', 0.05, 0.5)

  it.each<[string, Sound]>([
    ['a short note', held(0.075)],
    ['a drum that is soon over', drumOf(0.02)],
    // It was dying away all the time, and was not held.
    ['a drum that is cut off', (t) => snare(t) * Math.min(1, Math.max(0, 1 - (t - 0.12) / 0.02))],
  ])('is no moment of the beat after %s', (_, sound) => {
    for (const ratio of [0.8, 1.2]) expect(endsOf(sound, ratio)).toEqual([])
  })

  it.each([
    ['a gap', 0.12],
    ['the next stroke', 0.5],
  ])('is let go before %s without a click, however much is left out there', (_, long) => {
    const eased = (part: number): number =>
      0.5 - 0.5 * Math.cos(Math.PI * Math.min(1, Math.max(0, part)))
    const marks = [0.03, 0.53, 1.03, 1.53]
    const note = (): Sound =>
      toneOf(
        () => 110,
        (t) => eased(t / 0.008) * eased((long - t) / 0.03) * Math.exp(-t / 0.9),
      )
    const loop = loopOf(
      2,
      marks.map((at) => ({ at, long, sound: note() })),
    )
    for (const semitones of [-2, -3, -4, -5]) {
      const out = moved(loop, marks, semitones, 1)
      // A third difference leaves next to nothing of these partials, and all of a click.
      const steep = out.map((x, i) =>
        i < 3 ? 0 : x - 3 * out[i - 1] + 3 * out[i - 2] - out[i - 3],
      )
      const [click, peak] = [steep, out].map((x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0))
      expect(toDb((click / peak) ** 2), `${semitones} semitones`).toBeLessThan(-75)
    }
  })

  it.each([
    [0, 0.6, 0.32, 0.4],
    [5, 1, 0.32, 0.4],
    [0, 1.25, 0.32, 0.4],
    [-5, 1, 0.32, 0.4],
    [7, 1, 0.12, 0.2],
    [0, 0.5, 0.1, 0.25],
  ])(
    'moved by %i semitones and made %f as long: no gap is gone between notes held for %f s and %f s apart',
    (semitones, ratio, long, apart) => {
      const marks = Array.from({ length: 6 }, (_, i) => 0.05 + i * apart)
      const sound = held(long)
      const loop = loopOf(
        6 * apart,
        marks.map((at) => ({ at, long: apart, sound })),
      )
      const out = moved(loop, marks, semitones, ratio)
      // A short note is as long as it was, and still a third of the gap is left that the tempo gives it.
      const gap = ((apart - long - 0.02) * ratio) / 3
      for (const mark of marks.slice(1)) {
        const level = levelOf(out, mark * ratio - gap - 0.001, gap)
        expect(level, `before ${mark}`).toBeLessThan(-60)
      }
    },
  )
})

describe('a soft stroke that nobody marked', () => {
  const marks = [0.05, 0.55, 1.05, 1.55]
  const hat = noiseOf('hat', 0.02, 0.05)

  it.each([
    [0, 1.25],
    [0, 0.8],
    [3, 1],
    [-3, 1],
  ])(
    'moved by %i semitones and made %f as long is on the beat, and as it was',
    (semitones, ratio) => {
      const loop = loopOf(2, [
        ...marks.map((at) => ({ at, long: 0.5, sound: kick })),
        ...marks.map((at) => ({ at: at + 0.25, long: 0.2, sound: hat })),
      ])
      const [file] = atPitch([loop], semitones)
      const out = moved(loop, marks, semitones, ratio)
      for (const mark of marks) {
        // Within 1 ms of there, and to the frame for as long as any stroke.
        const copied = copiedFor(
          file,
          ((mark + 0.25) * file.length) / loop.length,
          out,
          (mark + 0.25) * ratio,
        )
        expect(copied, `after ${mark}`).toBeGreaterThan(0.059)
      }
    },
  )

  /** A soft low drum that comes up in 6 ms and has no highs. */
  const low: Sound = (t) =>
    0.15 * Math.min(1, t / 0.006) * Math.exp(-t / 0.03) * Math.sin(2 * Math.PI * 85 * t)

  it.each([
    [0, 1.25],
    [0, 0.8],
    [3, 1],
    [-3, 1],
  ])(
    'moved by %i semitones and made %f as long is on the beat where it is low and has no highs',
    (semitones, ratio) => {
      const loop = loopOf(2, [
        ...marks.map((at) => ({ at, long: 0.5, sound: kick })),
        ...marks.map((at) => ({ at: at + 0.38, long: 0.12, sound: low })),
      ])
      const [file] = atPitch([loop], semitones)
      const by = file.length / loop.length
      const out = moved(loop, marks, semitones, ratio)
      for (const mark of marks) {
        const copied = copiedFor(file, (mark + 0.38) * by, out, (mark + 0.38) * ratio)
        expect(copied, `after ${mark}`).toBeGreaterThan(0.05)
      }
    },
  )

  it.each([
    [0, 1.25, 0.03],
    [0, 0.8, 0.03],
    [3, 1, 0.045],
    [-3, 1, 0.045],
    [0, 0.8, 0.06],
  ])(
    'moved by %i semitones and made %f as long: %f s before the next one it stays as long before that, and is as it was',
    (semitones, ratio, before) => {
      const grace = noiseOf('grace', 0.01, 0.1)
      const loop = loopOf(2, [
        ...marks.map((at) => ({ at, long: 0.5, sound: kick })),
        ...marks.map((at) => ({ at: at + 0.5 - before, long: 0.1, sound: grace })),
      ])
      const [file] = atPitch([loop], semitones)
      const by = file.length / loop.length
      const out = moved(loop, marks, semitones, ratio)
      for (const mark of marks.slice(1)) {
        // From it on the loop goes on to the frame, through the stroke it leads to.
        const copied = copiedFor(file, (mark - before) * by, out, mark * ratio - before * by)
        expect(copied, `before ${mark}`).toBeGreaterThan(before * by + 0.055)
      }
    },
  )

  it('leaves half of the way to the stroke before, where all three come close', () => {
    // 70 ms after one stroke and 60 before the next, which is 91 after that one in the end.
    const grace = noiseOf('grace', 0.01, 0.1)
    const first = [0.1, 1.1]
    const loop = loopOf(2, [
      ...first.flatMap((at) => [at, at + 0.13].map((it) => ({ at: it, long: 0.12, sound: kick }))),
      ...first.map((at) => ({ at: at + 0.07, long: 0.06, sound: grace })),
    ])
    const out = moved(
      loop,
      first.flatMap((at) => [at, at + 0.13]),
      0,
      0.7,
    )
    for (const at of first) {
      // The stroke is copied for two thirds of what is left to it.
      const copied = copiedFor(loop, at, out, at * 0.7)
      expect(copied, `after ${at}`).toBeGreaterThan(0.028)
    }
  })

  it('is not made up where a drum dies away or a note comes up slowly, and not where two notes under it beat', () => {
    const snare = noiseOf('snare', 0.02, 0.3)
    // Half way between two strokes there is nothing of the two, and they come up again from there.
    const beatOf =
      (one: number, other: number): Sound =>
      (t) =>
        0.2 * (Math.sin(2 * Math.PI * one * t) - Math.sin(2 * Math.PI * other * t))
    // 65 dB under a drum that has no highs, a step is all the highs there are.
    const step: Sound = (t) => kick(t) + (t > 0.2 && t < 0.3 ? 0.0003 : 0)
    const beats = [beatOf(880, 884), beatOf(55, 59), beatOf(110, 120)]
    // What is blown or bowed comes up slowly, and most of it so long after it was heard to begin.
    const slow = [0.065, 0.1].map(
      (late): Sound =>
        (t) =>
          (0.02 + 0.3 * Math.min(1, Math.max(0, t - late) / 0.02)) *
          Math.sin(2 * Math.PI * 220 * t),
    )
    for (const sound of [
      kick,
      snare,
      step,
      ...slow,
      ...beats.map((beat) => (t: number) => snare(t) + beat(t)),
    ]) {
      const loop = loopOf(
        2,
        [0, 0.5, 1, 1.5].map((at) => ({ at, long: 0.5, sound })),
      )
      expect(unmarked([loop], RATE, [0, 0.5, 1, 1.5].map(framesOf))).toEqual([])
    }
  })
})
