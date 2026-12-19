import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { compileFromDisk } from '../../dsp/__tests__/render-support'
import { renderPatch } from '../../dsp/patch-render'
import { fitLoop } from '../fit'
import { atPitch } from '../fit-speed'

const RATE = 48000
const framesOf = (seconds: number): number => Math.round(seconds * RATE)
const toDb = (power: number): number => 10 * Math.log10(power + 1e-20)

/** A loop moved by `semitones` and made `ratio` as long, cut at its hits. */
const moved = (
  audio: readonly Float32Array[],
  hits: readonly number[],
  semitones: number,
  ratio: number,
): readonly Float32Array[] =>
  fitLoop(
    audio,
    RATE,
    { beats: 8, ratio, semitones, how: 'cut', said: '' },
    { seconds: (audio[0].length / RATE) * ratio },
    hits,
  )

/**
 * What is near `hz` in `x`, which goes round, in a bell-shaped window of
 * `seconds` about second `at`: how it lies in its wave, and how large it is.
 */
function heard(
  x: Float32Array,
  hz: number,
  at: number,
  seconds: number,
): { re: number; im: number; level: number } {
  const size = framesOf(seconds)
  const from = Math.round(at * RATE) - (size >> 1)
  const step = (2 * Math.PI * hz) / RATE
  let re = 0
  let im = 0
  let weight = 0
  for (let i = 0; i < size; i += 1) {
    const w = 0.5 - 0.5 * Math.cos((2 * Math.PI * (i + 0.5)) / size)
    const value = w * x[(((from + i) % x.length) + x.length) % x.length]
    re += value * Math.cos(step * (from + i))
    im -= value * Math.sin(step * (from + i))
    weight += w
  }
  return { re, im, level: toDb((re * re + im * im) / (weight * weight)) }
}

/** How far in cents the partial near `hz` is from it, over 80 ms about second `at`: how much it gains on it in 20 ms. */
function centsOff(x: Float32Array, hz: number, at: number): number {
  const [one, other] = [at - 0.01, at + 0.01].map((t) => heard(x, hz, t, 0.06))
  const gained = Math.atan2(
    other.im * one.re - other.re * one.im,
    other.re * one.re + other.im * one.im,
  )
  return 1200 * Math.log2(1 + gained / (2 * Math.PI * hz * 0.02))
}

/** What lies far above the partials of a chord, which are gone from it: the fourth difference of `x`. */
const farAbove = (x: Float32Array): Float32Array =>
  [1, 2, 3, 4].reduce((y) => y.map((value, i) => value - (i > 0 ? y[i - 1] : 0)), x)

/** The knock of a stroke: noise, over in some 20 ms. */
function knock(seed: number): (t: number) => number {
  const chance = seededRandom(seed, 'knock')
  return (t) => 0.3 * (2 * chance() - 1) * Math.exp(-t / 0.004)
}

/** One stroke of a loop: a knock, and partials that die away to a third in a quarter of a second. */
interface Stroke {
  readonly at: number
  readonly partials: readonly number[]
}

/** The channel a partial is louder in: they go by turns. */
const sideOf = (partial: number): number => 1 - (partial % 2)

/** Strokes that ring into one another and round the end of a loop, each partial with a place of its own between two channels. */
function struck(strokes: readonly Stroke[], seconds: number): Float32Array[] {
  const audio = [0, 1].map(() => new Float32Array(framesOf(seconds)))
  strokes.forEach(({ at, partials }, i) => {
    const knocked = knock(i)
    const chance = seededRandom(i, 'waves')
    const waves = partials.map((hz) => ({ hz, turn: 7 * chance(), apart: chance() }))
    for (let k = 0; k < framesOf(1.5); k += 1) {
      const t = k / RATE
      const frame = (framesOf(at) + k) % audio[0].length
      const noise = knocked(t)
      audio.forEach((x, c) => {
        let ring = 0
        waves.forEach(({ hz, turn, apart }, p) => {
          const gain = sideOf(p) === c ? 0.16 : 0.06
          ring += gain * Math.sin(2 * Math.PI * hz * t + turn + c * apart)
        })
        x[frame] += noise + ring * Math.exp(-t / 0.25)
      })
    }
  })
  return audio
}

/** Two chords struck by turns, with no two partials of the two nearer than 50 Hz. */
const CHORDS = [
  [220, 330, 554, 831],
  [275, 440, 660, 990],
]
const chords = (count: number, gap: number): Stroke[] =>
  Array.from({ length: count }, (_, i) => ({ at: 0.05 + i * gap, partials: CHORDS[i % 2] }))

/**
 * The seconds after a stroke at which what is heard `t` after it may have been
 * before the loop was moved, through a window of `seconds`. It goes on at its own
 * pace, and in its last part, 34 ms and half of what is put in, over to how the
 * file leads up to the next: from there on it is something between the two.
 */
const mayBe = (t: number, gap: number, was: number, seconds: number): number[] => {
  const own = Math.min(was, gap) - 0.034 - Math.max(0, gap - was) / 2 - seconds / 2
  if (t < own) return [t]
  return Array.from({ length: 5 }, (_, k) => {
    return Math.min(was - seconds / 2, t + (k / 4) * (was - gap))
  })
}

/** Moves: so many semitones, and as long as this. */
const MOVES = [
  [2, 1],
  [5, 1],
  [-5, 1],
  [0.15, 1],
  [0, 1.2],
  [0, 0.83],
  [-2, 0.91],
  [4, 1.11],
] as const

describe.each([
  ['eighths at 120', chords(8, 0.25), 0.25],
  ['long notes', chords(4, 0.75), 0.75],
] as const)('chords that ring on after a stroke, %s', (_, strokes, gap) => {
  const audio = struck(strokes, strokes.length * gap)
  const hits = strokes.map(({ at }) => at)

  it.each(MOVES)(
    'moved by %f semitones and made %f as long have every partial in tune, and none of them dips',
    (semitones, ratio) => {
      const out = moved(audio, hits, semitones, ratio)
      const by = 2 ** (semitones / 12)
      // Made longer it goes back in the 12 ms before its last 60, or before the file is over, which it is
      // where the next stroke is heard. There a partial jumps in its wave, and may dip.
      const goesBack = Math.min(gap * ratio - 0.06, gap / by - 0.003) - 0.006
      const isAtJoint = (t: number, seconds: number): boolean =>
        by * ratio > 1 && Math.abs(goesBack - t) < 0.007 + seconds / 2
      strokes.forEach(({ at, partials }, i) => {
        partials.forEach((was, p) => {
          const hz = was * by
          const name = `${hz.toFixed(0)} Hz after stroke ${i}`
          const [is, from] = [out[sideOf(p)], audio[sideOf(p)]]
          for (const t of [0.07, 0.12, 0.17]) {
            if (t + 0.04 > gap * ratio || isAtJoint(t, 0.08)) continue
            const off = centsOff(is, hz, at * ratio + t)
            expect(Math.abs(off), `${name}, about ${t} s`).toBeLessThan(3)
          }
          for (let t = 0.04; t < gap * ratio - 0.03; t += 0.01) {
            if (isAtJoint(t, 0.045)) continue
            const dues = mayBe(t, gap * ratio, gap / by, 0.045).map((since) => {
              return heard(from, was, at + by * since, 0.045 * by).level
            })
            const { level } = heard(is, hz, at * ratio + t, 0.045)
            const off = Math.max(level - Math.max(...dues), Math.min(...dues) - level)
            expect(off, `${name}, ${t.toFixed(2)} s`).toBeLessThan(1.5)
          }
        })
      })
    },
  )

  it.each(MOVES)(
    'moved by %f semitones and made %f as long keep the first 59 ms of each stroke to the frame',
    (semitones, ratio) => {
      const out = moved(audio, hits, semitones, ratio)
      const read = atPitch(audio, semitones)
      const by = read[0].length / audio[0].length
      hits.forEach((hit, i) => {
        const [near, from] = [hit * ratio, hit * by].map(framesOf)
        const isCopied = (place: number): boolean => {
          let k = 0
          const same = (): boolean => read.every((x, c) => out[c][place + k] === x[from + k])
          while (k < framesOf(0.059) && same()) k += 1
          return k === framesOf(0.059)
        }
        const places = Array.from({ length: 97 }, (_, k) => near - 48 + k)
        expect(places.some(isCopied), `stroke ${i}`).toBe(true)
      })
    },
  )
})

describe('what rings on after a stroke', () => {
  it.each([
    [3, 1],
    [0, 1.2],
    [0, 0.83],
  ])(
    'moved by %i semitones and made %f as long holds nothing of the next stroke',
    (semitones, ratio) => {
      const strokes = chords(8, 0.3)
      const hits = strokes.map(({ at }) => at)
      // The knocks alone, which are over long before the next one.
      const knocks = farAbove(moved(struck(strokes, 2.4), hits, semitones, ratio)[0])
      const levelOf = (from: number, to: number): number => {
        const those = knocks.subarray(framesOf(from), framesOf(to))
        return toDb(those.reduce((sum, value) => sum + value ** 2, 0) / those.length)
      }
      hits.forEach((hit, i) => {
        const at = hit * ratio
        const under = levelOf(at - 0.03, at - 0.001) - levelOf(at, at + 0.03)
        expect(under, `before stroke ${i}`).toBeLessThan(-40)
      })
    },
  )

  it.each([
    [2, 1],
    [0, 1.2],
    [0, 0.83],
  ])(
    'moved by %i semitones and made %f as long runs into the next stroke as loud as it was',
    (semitones, ratio) => {
      // Each stroke is one tone that rings on under the next one, where it lies in its wave as it did in the file.
      const gap = 0.3
      const strokes = Array.from({ length: 8 }, (_, i) => ({
        at: 0.05 + gap * i,
        partials: [300 + 400 * (i % 4) + 10 * i],
      }))
      const audio = struck(strokes, 8 * gap)
      const hits = strokes.map(({ at }) => at)
      const [is, was] = [moved(audio, hits, semitones, ratio), audio].map((x) => x[sideOf(0)])
      const by = 2 ** (semitones / 12)
      const size = 0.007 / by
      strokes.forEach(({ at, partials: [hz] }, i) => {
        const next = gap * ratio
        // Made shorter it goes over to its last 3 ms in 5, where a tone may stand against itself.
        const ends = by * ratio < 1 ? 0.008 : 0.001
        for (let t = next - 0.03; t < next - size / 2 - ends; t += 0.001) {
          const dues = mayBe(t, next, gap / by, size).map((since) => {
            return heard(was, hz, at + by * since, size * by).level
          })
          const { level } = heard(is, hz * by, at * ratio + t, size)
          const name = `${hz} Hz, ${((next - t) * 1000).toFixed(0)} ms before stroke ${i + 1}`
          expect(level - Math.min(...dues), name).toBeGreaterThan(-1.5)
        }
      })
    },
  )

  it.each([
    [-5, 1, 0],
    [0, 1.2, 0],
    [0, 0.83, 0],
    [0, 1.2, 0.02],
  ])(
    'moved by %i semitones and made %f as long lets go where it was let go, with noise of %f',
    (semitones, ratio, hiss) => {
      // Every note is let go 50 ms before the next stroke, and is gone in 20.
      const gap = 0.4
      const strokes = chords(6, gap)
      const chance = seededRandom(4, 'hiss')
      const audio = struck(strokes, 6 * gap).map((x) =>
        x.map((value, i) => {
          const since = (i / RATE - 0.05 + 6 * gap) % gap
          const gone = Math.min(1, Math.max(0, (since - gap + 0.05) / 0.02))
          return value * (0.5 + 0.5 * Math.cos(Math.PI * gone)) + hiss * (chance() - 0.5)
        }),
      )
      const by = 2 ** (semitones / 12)
      const levelOf = (x: Float32Array, from: number, to: number): number => {
        const those = x.subarray(framesOf(from), framesOf(to))
        return toDb(those.reduce((sum, value) => sum + value ** 2, 0) / those.length)
      }
      const hits = strokes.map(({ at }) => at)
      const [out] = moved(audio, hits, semitones, ratio)
      hits.slice(1).forEach((hit, i) => {
        // Of the 50 ms the last 20 are read, where there is nothing but the noise.
        const under = levelOf(out, hit * ratio - 0.02, hit * ratio - 0.001)
        const rang = levelOf(audio[0], hit - 0.1, hit - 0.06)
        const was = levelOf(audio[0], hit - 0.02 * by, hit - 0.001)
        expect(under - rang, `before stroke ${i + 1}`).toBeLessThan(Math.max(-35, was - rang + 3))
      })
    },
  )

  it.each([
    [3, 1],
    [2, 1],
    [0, 0.83],
  ])(
    'moved by %i semitones and made %f as long keeps a note as loud as it was beside two that beat, which is no note let go',
    (semitones, ratio) => {
      // Two notes 8 Hz apart, four times as strong together as the third, are gone 30 ms before each stroke.
      const [gap, level] = [0.25, 0.05]
      const hits = Array.from({ length: 8 }, (_, i) => 0.05 + i * gap)
      const knocks = hits.map((_, i) => knock(i))
      const x = new Float32Array(framesOf(8 * gap))
      hits.forEach((hit, i) => {
        for (let k = 0; k < framesOf(gap); k += 1) {
          const t = k / RATE
          const beat = 4 * level * Math.sin(2 * Math.PI * 4 * (t - gap + 0.03))
          const third = level * Math.sin(2 * Math.PI * 904 * (hit + t))
          x[(framesOf(hit) + k) % x.length] =
            knocks[i](t) + beat * Math.sin(2 * Math.PI * 304 * (hit + t)) + third
        }
      })
      const [out] = moved([x], hits, semitones, ratio)
      const up = 2 ** (semitones / 12)
      const due = toDb((level / 2) ** 2)
      hits.forEach((hit, i) => {
        // So short a moment tells the note from the two. At the one joint, 12 ms before the last 60
        // or 5 before the last 3, it jumps in its wave.
        const long = gap * ratio
        const joint =
          up * ratio > 1 ? { at: long - 0.066, half: 0.006 } : { at: long - 0.0055, half: 0.0025 }
        for (let t = 0.05; t < long - 0.008; t += 0.0025) {
          if (Math.abs(joint.at - t) < joint.half + 0.005) continue
          const is = heard(out, 904 * up, hit * ratio + t, 0.01).level
          // From where it goes back all of it is laid as loud as what stood there, which is what the two are.
          const isBack = up * ratio > 1 && t > joint.at
          expect(due - is, `${t.toFixed(4)} s after stroke ${i}`).toBeLessThan(isBack ? 3.5 : 1.5)
        }
      })
    },
  )

  it.each([1.2, 0.83])('made %f as long keeps the picture its two channels make', (ratio) => {
    const gap = 0.25
    const strokes = chords(8, gap)
    const audio = struck(strokes, 8 * gap)
    const sides = (x: readonly Float32Array[], from: number, to: number): number => {
      let [side, middle] = [0, 0]
      for (let i = framesOf(from); i < framesOf(to); i += 1) {
        side += (x[0][i] - x[1][i]) ** 2
        middle += (x[0][i] + x[1][i]) ** 2
      }
      return toDb(side / middle)
    }
    const hits = strokes.map(({ at }) => at)
    const out = moved(audio, hits, 0, ratio)
    hits.slice(0, -1).forEach((hit, i) => {
      // From where nothing of the stroke is left to a hair before the next.
      const is = sides(out, hit * ratio + 0.06, (hit + gap) * ratio - 0.01)
      const was = sides(audio, hit + 0.06, hit + gap - 0.01)
      expect(Math.abs(is - was), `after stroke ${i}`).toBeLessThan(1)
    })
  })

  it.each([1.2, 0.83])(
    'made %f as long goes on in phase where it is a chord in noise as loud',
    (ratio) => {
      const strokes = chords(8, 0.3)
      const chance = seededRandom(3, 'hiss')
      const audio = struck(strokes, 2.4).map((x) => x.map((value) => value + 0.3 * chance() - 0.15))
      const hits = strokes.map(({ at }) => at)
      const out = moved(audio, hits, 0, ratio)
      const off = strokes.flatMap(({ at, partials }) =>
        partials.flatMap((hz, p) =>
          [0.07, 0.12, 0.17].map((t) => centsOff(out[sideOf(p)], hz, at * ratio + t)),
        ),
      )
      // The noise alone moves the measure by a cent or so.
      expect(Math.sqrt(off.reduce((sum, cents) => sum + cents ** 2, 0) / off.length)).toBeLessThan(
        3,
      )
    },
  )

  it.each([
    [1.2, 'noise that goes on', 1e9, []],
    [0.83, 'noise that goes on', 1e9, []],
    [1.2, 'noise that dies away', 0.1, []],
    [1.2, 'noise under a chord', 1e9, chords(8, 0.25)],
    [0.83, 'noise under a chord', 1e9, chords(8, 0.25)],
  ])('made %f as long is laid as it was where it is %s', (ratio, _, tail, strokes) => {
    const chance = seededRandom(5, 'noise')
    const gap = framesOf(0.25)
    const [chord] = struck(strokes, 2)
    // The strokes come 50 ms after the start of the loop.
    const x = chord.map((value, i) => {
      const since = (i + framesOf(0.2)) % gap
      return value + 0.3 * (2 * chance() - 1) * Math.exp(-since / RATE / tail)
    })
    const hits = Array.from({ length: 8 }, (_, i) => 0.05 + i / 4)
    const [was, is] = [x, moved([x], hits, 0, ratio)[0]].map(farAbove)
    // A millisecond of noise is like another only where it is that very one, as loud or not.
    const size = framesOf(0.001)
    const isLaid = (at: number, hit: number): boolean => {
      const [least, most] = [-0.06, 0.07].map((by) => framesOf(hit * (ratio - 1) + by))
      for (let later = least; later <= most; later += 1) {
        let [both, one, other] = [0, 0, 0]
        for (let i = at; i < at + size; i += 1) {
          both += is[i] * was[i - later]
          one += is[i] ** 2
          other += was[i - later] ** 2
        }
        if (both ** 2 > 0.99999 * one * other) return true
      }
      return false
    }
    for (const hit of hits.slice(1, 4)) {
      // What follows the first 60 ms: all of it but where one piece gives way to the next.
      const [from, to] = [hit * ratio + 0.06, (hit + 0.25) * ratio - 0.003]
      const places = Array.from({ length: 40 }, (_, k) => framesOf(from + ((to - from) * k) / 40))
      const laid = places.filter((at) => isLaid(at, hit)).length
      expect(laid / places.length, `after ${hit}`).toBeGreaterThan(0.75)
    }
  })
})

describe('a line on an instrument of the library', () => {
  it('moved to another key and tempo is as much in tune as one played there', async () => {
    const line = [57, 64, 69, 61, 68, 73, 64, 71]
    const played = async (semitones: number, gap: number): Promise<Float32Array> => {
      const notes = [0, 8].flatMap((from) =>
        line.map((note, i) => ({
          atSec: (from + i) * gap,
          durSec: 0.9 * gap,
          note: note + semitones,
          gain: 0.8,
        })),
      )
      const { channels } = await renderPatch(
        {
          id: 'line',
          name: 'Line',
          category: 'loops',
          description: '',
          instrument: { deviceId: 'tine-piano' },
          effects: [],
        },
        {
          durationSec: 8 * gap,
          skipSec: 8 * gap,
          phrase: { notes },
          compile: compileFromDisk,
          sliceMs: 0,
          sampleRate: RATE,
        },
      )
      return channels[0]
    }
    const [gap, ratio, semitones] = [0.3, 0.9, 3]
    const [was, truth] = [await played(0, gap), await played(semitones, gap * ratio)]
    const hits = line.map((_, i) => i * gap)
    const [out] = moved([was], hits, semitones, ratio)
    line.forEach((note, i) => {
      const hz = 440 * 2 ** ((note + semitones - 69) / 12)
      for (const t of [0.07, 0.12, 0.17]) {
        const [is, due] = [out, truth].map((x) => centsOff(x, hz, i * gap * ratio + t))
        expect(Math.abs(is - due), `note ${i}, about ${t} s`).toBeLessThan(3)
      }
    })
  })
})
