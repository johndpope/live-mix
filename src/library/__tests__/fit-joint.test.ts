import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { fitLoop } from '../fit'
import { atPitch } from '../fit-speed'

const RATE = 48000
const framesOf = (seconds: number): number => Math.round(seconds * RATE)
const toDb = (power: number): number => 10 * Math.log10(power + 1e-20)
const wave = (hz: number, t: number): number => Math.sin(2 * Math.PI * hz * t)

/** What is heard so many seconds after a stroke. */
type Sound = (t: number) => number

const STROKES = [0, 1, 2, 3]
/** The first stroke of a loop is so many seconds after its start. */
const FIRST = 0.05

/** Four strokes of `sound`, one every `gap` seconds, made for a piece, beside their file at that pitch. */
function moved(sound: Sound, gap: number, semitones: number, ratio: number) {
  const seconds = STROKES.length * gap
  const x = new Float32Array(framesOf(seconds))
  for (const k of STROKES) {
    const at = framesOf(FIRST + k * gap)
    for (let i = 0; i < framesOf(gap); i += 1) x[(at + i) % x.length] = sound(i / RATE)
  }
  const [out] = fitLoop(
    [x],
    RATE,
    { beats: 4, ratio, semitones, how: 'cut', said: '' },
    { seconds: seconds * ratio },
    STROKES.map((k) => FIRST + k * gap),
  )
  const [file] = atPitch([x], semitones)
  const placesIn = (y: Float32Array): number[] =>
    STROKES.map((k) => Math.round(((FIRST + k * gap) * y.length) / seconds))
  return { out, file, was: placesIn(file), due: placesIn(out) }
}

/** Five partials of one note, each softer than the one below it. */
const note = (hz: number, t: number): number =>
  [1, 2, 3, 4, 5].reduce((sum, k) => sum + (0.3 * wave(k * hz, t)) / k, 0)
/** A drum that falls to so many Hz from three times that. */
const drum = (hz: number, t: number): number => 0.8 * wave(hz, t + 0.04 * (1 - Math.exp(-t / 0.02)))

/** How strong a sound is in the so many seconds from frame `at` on. */
const powerAt = (x: Float32Array, at: number, moment: number): number =>
  x.subarray(at, at + framesOf(moment)).reduce((sum, value) => sum + value ** 2, 0) /
  framesOf(moment)

/** How strong it is in moments of so many seconds from one frame up to a next stroke, which may begin a little before its place. */
const powersOf = (x: Float32Array, from: number, to: number, moment: number): number[] => {
  const many = Math.ceil((to - framesOf(moment + 0.003) - from) / framesOf(0.001))
  return Array.from({ length: many }, (_, i) => powerAt(x, from + i * framesOf(0.001), moment))
}

/** The most by which it gets louder again there, in dB. */
function rises(powers: readonly number[]): number {
  let [least, most] = [Infinity, 0]
  for (const power of powers) {
    least = Math.min(least, power)
    most = Math.max(most, power / least)
  }
  return toDb(most)
}

/** Whether a sound is in another at frame `at`, frame for frame, or up to a millisecond beside it, as far as a stroke may be found beside its mark. */
const isIn = (x: Float32Array, at: number, its: Float32Array): boolean =>
  Array.from({ length: 97 }, (_, i) => at + i - 48).some((from) =>
    its.every((value, i) => x[from + i] === value),
  )

describe('a sound that dies away and is made longer', () => {
  // How high it is, how fast it dies away, and the time from one stroke to the next, so that it
  // lies in step where it goes back: there is nothing but its level to be heard at the joint.
  const sounds: readonly (readonly [string, number, number, Sound])[] = [
    [
      'a note that dies by 190 dB in a second',
      0.3,
      1 / 262,
      (t) => note(262, t) * Math.exp(-t / 0.045),
    ],
    ['a low kick', 0.4, 1 / 50, (t) => drum(50, t) * Math.exp(-t / 0.075)],
    ['a bass', 0.4, 2 / 55, (t) => note(55, t) * Math.exp(-t / 0.09)],
  ]
  const cases = sounds.flatMap(([name, gap, period, sound]) =>
    [0.04, 0.06, 0.09].map((more) => {
      const longer = Math.max(1, Math.round(more / period)) * period
      return [name, longer, gap, period, sound] as const
    }),
  )

  it.each(cases)(
    'is never louder again by more than 3 dB: %s, by %f s',
    (_, longer, gap, period, sound) => {
      const { out, due } = moved(sound, gap, 0, 1 + longer / gap)
      for (const k of STROKES.slice(0, -1)) {
        expect(
          rises(powersOf(out, due[k] + framesOf(0.05), due[k + 1], Math.max(0.005, period))),
          `after stroke ${k}`,
        ).toBeLessThan(3)
      }
    },
  )

  it.each(cases)(
    'comes to its own level again, and is the file frame for frame a wave before the next stroke: %s, by %f s',
    (name, longer, gap, _, sound) => {
      const { out, file, was, due } = moved(sound, gap, 0, 1 + longer / gap)
      // Of what has partials a wave is short, and then it is 8 ms with what may be heard of the stroke before it.
      const own = framesOf(name === 'a low kick' ? 0.018 : 0.008)
      for (const k of STROKES.slice(1)) {
        const its = file.subarray(was[k] - own, was[k])
        expect(isIn(out, due[k] - own, its), `before stroke ${k}`).toBe(true)
      }
    },
  )

  it('brings up what is softer where it goes back by no more than 6 dB', () => {
    // It is 10 dB softer from 105 to 55 ms before the next stroke, and there it goes back to, 60 ms, from right before that.
    const gap = 0.4
    const isSoft = (t: number): number =>
      Math.min(1, Math.max(0, (t - gap + 0.115) / 0.01, 0), Math.max(0, (gap - 0.045 - t) / 0.01))
    const { out, file, was, due } = moved(
      (t) => 0.4 * wave(262, t) * (1 - 0.684 * isSoft(t)),
      gap,
      0,
      1 + Math.round(262 * 0.06) / 262 / gap,
    )
    for (const k of STROKES.slice(1)) {
      const [is, its] = [out, file].map((x, i) => {
        const to = [due, was][i][k]
        return powersOf(x, to - framesOf(0.056), to, 0.004)
      })
      const up = is.map((power, i) => toDb(power) - toDb(its[i]))
      expect(Math.max(...up), `before stroke ${k}`).toBeLessThan(6.5)
      expect(Math.max(...up), `before stroke ${k}`).toBeGreaterThan(4)
    }
  })
})

describe('two sides of a joint that stand against each other', () => {
  /** A tone the second half of whose wave is the first one turned round, to the last bit. */
  const tone = (hz: number, t: number): number => {
    const [at, half] = [framesOf(t), RATE / hz / 2]
    return Math.sin((Math.PI * (at % half)) / half) * (at % (2 * half) < half ? 0.4 : -0.4)
  }
  /** Such a tone under so loud a hiss. */
  const hissing = (hz: number, loud: number, gap: number): Sound => {
    const noise = seededRandom(1, 'hiss')
    const hiss = Float32Array.from({ length: framesOf(gap) }, () => loud * (2 * noise() - 1))
    return (t) => tone(hz, t) + hiss[framesOf(t)]
  }
  /** How far three frames so many frames apart are from one line at most: next to nothing in a low tone. */
  const sharpest = (x: Float32Array, apart: number): number =>
    x.reduce((most, v, i) => {
      const bend = i < 2 * apart ? 0 : v - 2 * x[i - apart] + x[i - 2 * apart]
      return Math.max(most, Math.abs(bend))
    }, 0)

  it.each([
    ['a tone', 262, 0.4],
    ['a tone', 262, 0.5],
    ['a low tone', 55, 0.4],
    // Half a wave of it is 250 frames, so that nothing at all is left in the middle of the joint.
    ['a low tone', 96, 0.5],
  ])('leave no hole and no bump in %s of %i Hz made longer, %f of a wave apart', (_, hz, apart) => {
    const gap = 0.4
    const longer = (Math.round(0.06 * hz) + apart) / hz
    const { out, due } = moved((t) => tone(hz, t), gap, 0, 1 + longer / gap)
    for (const k of STROKES.slice(0, -1)) {
      const powers = powersOf(out, due[k] + framesOf(0.05), due[k + 1], Math.max(0.01, 1 / hz))
      expect(toDb(Math.min(...powers) / 0.08), `after stroke ${k}`).toBeGreaterThan(-3)
      expect(toDb(Math.max(...powers) / 0.08), `after stroke ${k}`).toBeLessThan(3)
    }
  })

  it('make no click of a low tone under a soft hiss, which hides how long its wave is', () => {
    const [gap, longer] = [0.4, 3.5 / 50]
    const { out, file } = moved(hissing(50, 0.005, gap), gap, 0, 1 + longer / gap)
    expect(sharpest(out, 24)).toBeLessThan(1.5 * sharpest(file, 24))
  })

  it('bring up what is left of them by no more than 18 dB', () => {
    // Of the tone nothing is left in the middle of the joint, and of the hiss under it nearly all.
    const [gap, longer] = [0.4, 6.5 / 96]
    const { out, file, was, due } = moved(hissing(96, 2e-3, gap), gap, 0, 1 + longer / gap)
    const between = (x: Float32Array, places: readonly number[]): Float32Array =>
      x.subarray(places[1] + framesOf(0.05), places[2] - framesOf(0.01))
    const up = sharpest(between(out, due), 1) / sharpest(between(file, was), 1)
    expect(up).toBeLessThan(8)
    expect(up).toBeGreaterThan(2)
  })
})

describe('a note that dies away and is let go right before the next stroke', () => {
  it('falls as it did, frame for frame', () => {
    const [gap, held] = [0.4, 0.34]
    const sound: Sound = (t) => note(196, t) * Math.exp(-t / 0.09 - Math.max(0, t - held) / 0.012)
    const { out, file, was, due } = moved(sound, gap, 0, 1 + 12 / 196 / gap)
    for (const k of STROKES.slice(1)) {
      const own = framesOf(gap - held)
      const its = file.subarray(was[k] - own, was[k])
      expect(isIn(out, due[k] - own, its), `before stroke ${k}`).toBe(true)
    }
  })
})

describe('a note that is let go and leaves a tail', () => {
  it.each([
    [5, 1],
    [0, 1.25],
  ])(
    'moved by %i semitones and made %f as long is not heard again in the gap after it',
    (semitones, ratio) => {
      // It is held for a quarter of a second, falls by 330 dB in a second and is gone in a soft hiss.
      const [gap, held] = [0.5, 0.25]
      const noise = seededRandom(1, 'hiss')
      const hiss = Float32Array.from({ length: framesOf(gap) }, () => 3e-4 * (2 * noise() - 1))
      const sound: Sound = (t) => {
        const falls = Math.exp(-Math.max(0, t - held) / 0.026)
        return note(262, t) * falls + hiss[framesOf(t)]
      }
      const { out, due } = moved(sound, gap, semitones, ratio)
      for (const k of STROKES.slice(0, -1)) {
        // What is 50 dB under the note is gone.
        const gone = 1e-5 * powerAt(out, due[k] + framesOf(0.1), 0.05)
        const powers = powersOf(out, due[k] + framesOf(0.06), due[k + 1], 1 / 131)
        expect(
          rises(powers.map((power) => Math.max(gone, power))),
          `after stroke ${k}`,
        ).toBeLessThan(5)
      }
    },
  )
})
