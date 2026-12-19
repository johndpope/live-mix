import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { fitLoop } from '../fit'
import { unmarked } from '../fit-cut'
import { newNotes } from '../fit-notes'
import { atPitch } from '../fit-speed'

const RATE = 48000
const framesOf = (seconds: number): number => Math.round(seconds * RATE)
const up = (semitones: number): number => 2 ** (semitones / 12)

/** What a stroke is `t` seconds after it begins. `noise` is new at every frame, from -1 to 1. */
type Sound = (t: number, i: number, noise: () => number) => number

/** Four strokes `gap` seconds apart from frame `first` on, each a knock so loud and what `sound` is up to the next. */
function loopOf(sound: Sound, gap = 0.5, first = 0, knock = 0.2) {
  const chance = seededRandom(5, 'new notes')
  const noise = (): number => 2 * chance() - 1
  const x = new Float32Array(4 * framesOf(gap))
  const strokes = [0, 1, 2, 3].map((i) => first + i * framesOf(gap))
  strokes.forEach((stroke, i) => {
    for (let k = 0; k < framesOf(gap); k += 1) {
      const t = k / RATE
      x[(stroke + k) % x.length] = knock * noise() * Math.exp(-t / 0.003) + sound(t, i, noise)
    }
  })
  return { audio: [x], strokes }
}

/** A tone with overtones, `many` of them, the high ones softer. */
const tone = (hz: number, t: number, many = 6): number => {
  let sum = 0
  for (let k = 1; k <= many; k += 1) sum += Math.sin(2 * Math.PI * k * hz * t) / k ** 1.3
  return sum
}
/** From 0 to 1 in so many seconds from second 0 on. */
const comes = (t: number, seconds: number): number => Math.max(0, Math.min(1, t / seconds))
const chord = (t: number): number =>
  [196, 247, 311].reduce((sum, hz) => sum + 0.08 * tone(hz, t), 0) * Math.exp(-t / 0.6)

/** Where the second note of each stroke begins, seconds after it. */
const SECOND = 0.24
/** One note after another on the same string: the first is over as the second comes. */
const bound =
  (hz: readonly number[], semitones: number, level: number, seconds: number, at = SECOND): Sound =>
  (t, i) => {
    const on = comes(t - at, seconds)
    const first = tone(hz[i], t) * Math.exp(-t / 0.7) * (1 - on)
    const second = level * tone(hz[i] * up(semitones), t - at) * Math.exp(-(t - at) / 0.7)
    return 0.2 * (t < at ? first : first + on * second)
  }

describe('a note that begins and makes a loop no louder', () => {
  const kinds: readonly [string, Sound, number][] = [
    [
      'a string that is stopped three half-steps higher',
      bound([165, 196, 220, 147], 3, 0.6, 0.002),
      0.005,
    ],
    [
      'a string that is let go two half-steps lower',
      bound([330, 294, 392, 349], -2, 0.5, 0.002),
      0.005,
    ],
    ['a bound note of a bass', bound([82, 73, 98, 110], 5, 0.7, 0.015), 0.01],
    ['a bound note of a wind', bound([523, 587, 659, 440], 4, 0.7, 0.035), 0.012],
    [
      'an inner voice, 9 dB softer than each note of a chord',
      (t) => chord(t) + 0.028 * comes(t - SECOND, 0.004) * tone(440, Math.max(0, t - SECOND)),
      0.006,
    ],
    [
      'a tone of 24 ms inside a chord',
      (t) => {
        const isOn = comes(t - SECOND, 0.002) * comes(SECOND + 0.024 - t, 0.004)
        return chord(t) + 0.1 * isOn * Math.sin(2 * Math.PI * 440 * (t - SECOND))
      },
      0.006,
    ],
    [
      'a note whose first tone was there as an overtone',
      (t) => chord(t) + 0.08 * comes(t - SECOND, 0.03) * tone(588, Math.max(0, t - SECOND)),
      0.012,
    ],
  ]

  it.each(kinds)('is heard where it begins: %s', (_, sound, most) => {
    const { audio, strokes } = loopOf(sound)
    // By its level nothing tells it.
    expect(unmarked(audio, RATE, strokes)).toEqual([])
    const found = newNotes(audio, RATE, strokes)
    expect(found).toHaveLength(4)
    found.forEach((at, i) => {
      const late = (at - strokes[i]) / RATE - SECOND
      // A joint is laid right before it, so it is better early than late.
      expect(late).toBeGreaterThan(-0.008)
      expect(late).toBeLessThan(most)
    })
  })

  it('is heard right before a stroke, where no more than 30 ms of it are there', () => {
    const [gap, before] = [0.4, 0.03]
    const grace = (t: number): number =>
      0.03 * comes(t - gap + before, 0.003) * tone(415, Math.max(0, t - gap + before))
    const { audio, strokes } = loopOf((t) => chord(t) + grace(t), gap)
    const found = newNotes(audio, RATE, strokes)
    expect(found).toHaveLength(4)
    found.forEach((at, i) => {
      expect(Math.abs((at - strokes[i]) / RATE - gap + before)).toBeLessThan(0.006)
    })
  })

  it.each([
    ['second', 0.045, [370, 0.012], [523, 0.05]],
    ['first', 0.055, [415, 0.06], [554, 0.02]],
  ] as const)(
    'is the louder one of two that are too near one another for a joint between them: the %s',
    (which, apart, [one, first], [other, second]) => {
      const late = SECOND + apart
      const { audio, strokes } = loopOf(
        (t) =>
          chord(t) +
          first * comes(t - SECOND, 0.004) * tone(one, Math.max(0, t - SECOND)) +
          second * comes(t - late, 0.004) * tone(other, Math.max(0, t - late)),
      )
      const found = newNotes(audio, RATE, strokes)
      expect(found).toHaveLength(4)
      found.forEach((at, i) => {
        const its = which === 'first' ? SECOND : late
        expect(Math.abs((at - strokes[i]) / RATE - its)).toBeLessThan(0.008)
      })
    },
  )
})

describe('what only moves', () => {
  /** A tone whose pitch is `hzAt` at each moment, told by how many waves have gone by. */
  const moving = (waves: (t: number) => number): Sound => {
    return (t) => 0.2 * tone(1, waves(t)) * Math.exp(-t / 1.5)
  }
  const trembling = (hz: number, cents: number): ((t: number) => number) => {
    const [pace, wide] = [2 * Math.PI * 5.5, up(cents / 100) - 1]
    return (t) => hz * (t - (wide / pace) * (Math.cos(pace * t) - 1))
  }
  /** It holds for 120 ms, goes up or down by so many half-steps in 100 ms and holds that. */
  const sliding = (hz: number, semitones: number): ((t: number) => number) => {
    const octaves = semitones / 12 / 0.1
    const gone = (t: number): number => (2 ** (octaves * t) - 1) / (octaves * Math.LN2)
    return (t) => {
      const [held, slid] = [Math.min(t, 0.12), Math.min(Math.max(0, t - 0.12), 0.1)]
      return hz * (held + gone(slid) + up(semitones) * Math.max(0, t - 0.22))
    }
  }
  /** A bass with every overtone up to 2 kHz, through a filter that makes what is near `cut` so many times as loud. */
  const whistling = (hz: number, t: number, cut: number, loud = 12): number => {
    let sum = 0
    for (let k = 1; k * hz < 2000; k += 1) {
      const by = (k * hz) / cut
      const passes = 1 / Math.sqrt((1 - by * by) ** 2 + (by / loud) ** 2)
      sum += (passes / k) * Math.sin(2 * Math.PI * k * hz * t)
    }
    return 0.05 * sum
  }
  const chance = seededRandom(9, 'a cymbal')
  const plate = Array.from({ length: 40 }, () => ({
    hz: 180 * 2 ** (5 * chance()),
    dies: 0.3 + chance(),
    comes: 0.15 * chance(),
  }))

  const kinds: readonly [string, Sound][] = [
    [
      'a chord that trembles',
      (t) => [196, 247, 311].reduce((sum, hz) => sum + moving(trembling(hz, 30))(t, 0, chance), 0),
    ],
    ['tones that beat', (t) => 0.1 * (tone(220, t) + tone(223, t) + tone(330, t) + tone(336, t))],
    ['a tone that slides up', moving(sliding(220, 3))],
    ['a tone that slides down', moving(sliding(220, -3))],
    ['a tone in noise', (t, _, noise) => 0.1 * tone(311, t) + 0.05 * noise()],
    [
      'a cymbal',
      (t) =>
        plate.reduce((sum, { hz, dies, comes: soon }) => {
          return sum + 0.02 * comes(t, soon) * Math.sin(2 * Math.PI * hz * t) * Math.exp(-t / dies)
        }, 0),
    ],
    [
      'a drum that falls',
      (t) =>
        0.6 * Math.sin(2 * Math.PI * (48 * t + 4 * (1 - Math.exp(-t / 0.05)))) * Math.exp(-t / 0.2),
    ],
    [
      'a note that is let go 60 ms before the next stroke',
      (t, _, noise) => 0.2 * tone(262, t) * comes(0.44 - t, 0.006) + 0.001 * noise(),
    ],
    [
      'a note that is damped to a third of its level 77 ms before the next stroke',
      (t) => 0.2 * tone(262, t) * (0.33 + 0.67 * comes(0.423 - t, 0.003)),
    ],
    ['a swell', (t) => (0.03 + 0.3 * t) * tone(247, t)],
    [
      'a chord that is 3 dB louder from one moment to the next',
      (t) => chord(t) * (t < SECOND ? 1 : 1.4),
    ],
    [
      'a tone that comes in 24 dB softer than a chord',
      (t) => chord(t) + 0.006 * comes(t - SECOND, 0.004) * tone(440, Math.max(0, t - SECOND)),
    ],
    [
      'a faint tone in what is left of a drum',
      (t) =>
        0.6 * Math.sin(2 * Math.PI * 50 * t) * Math.exp(-t / 0.04) +
        0.008 * comes(t - SECOND, 0.004) * tone(440, Math.max(0, t - SECOND)),
    ],
    [
      'a stroke that begins 6 ms before its place',
      (t) => chord(t) + 0.3 * comes(t - 0.494, 0.006) * tone(440, t),
    ],
    [
      'a stroke that comes up in the 22 ms before its place',
      (t) => chord(t) + 0.1 * comes(t - 0.478, 0.022) ** 2 * tone(262, t),
    ],
    [
      'a tone that swells in under a chord',
      (t) => chord(t) + 0.08 * comes(t - 0.15, 0.3) ** 2 * tone(440, Math.max(0, t - 0.15)),
    ],
    [
      'a bass through a filter that whistles and closes',
      (t, i) => whistling([55, 65, 49, 73][i], t, 160 + 2600 * Math.exp(-t / 0.15)),
    ],
    [
      'a bass through a filter that whistles and opens',
      (t, i) => whistling([55, 65, 49, 73][i], t, 200 * 2 ** (5 * t)),
    ],
    [
      'a bass through one that whistles more and opens faster',
      (t) => whistling(110, t, 200 * 2 ** (8 * t), 20),
    ],
  ]

  it.each(kinds)('is no note that begins: %s', (_, sound) => {
    const { audio, strokes } = loopOf(sound)
    expect(newNotes(audio, RATE, strokes)).toEqual([])
  })

  it.each([
    [0.045, [73, 98, 110, 147]],
    [0.1, [110, 98, 131, 123]],
  ])(
    'is no note that begins: a low note with no knock that is let go %f s before the next stroke',
    (before, hz) => {
      const over = 0.5 - before
      const { audio, strokes } = loopOf(
        (t, i) => 0.2 * comes(t, 0.005) * tone(hz[i], t) * comes(over - t, 0.006),
        0.5,
        0,
        0,
      )
      expect(newNotes(audio, RATE, strokes)).toEqual([])
    },
  )
})

describe('a note that makes a loop no louder, where the loop is moved', () => {
  const MOVES = [
    [0, 1 / 0.9],
    [0, 1 / 1.1],
    [3, 1],
    [-5, 1],
  ] as const

  /**
   * Every place in frames beside `due`, up to 150 ms away, at which `out` is what `file` is from
   * 5 ms after frame `at` on, up to `until` seconds after it and frame for frame.
   */
  function placesOf(
    out: Float32Array,
    file: Float32Array,
    at: number,
    due: number,
    until = 0.035,
  ): number[] {
    const [from, to] = [framesOf(0.005), framesOf(until)]
    const places: number[] = []
    for (let by = -framesOf(0.15); by <= framesOf(0.15); by += 1) {
      let k = from
      while (k < to && out[due + by + k] === file[at + k]) k += 1
      if (k === to) places.push(by)
    }
    return places
  }

  /** What becomes of a loop, beside its file at that pitch. A note `second` s after each stroke is `was` there, and `due` here. */
  function moved(sound: Sound, gap: number, second: number, semitones: number, ratio: number) {
    const { audio, strokes } = loopOf(sound, gap, framesOf(0.05))
    const seconds = audio[0].length / RATE
    const [out] = fitLoop(
      audio,
      RATE,
      { beats: 8, ratio, semitones, how: 'cut', said: '' },
      { seconds: seconds * ratio },
      strokes.map((stroke) => stroke / RATE),
    )
    const [file] = atPitch(audio, semitones)
    const placeIn = (x: Float32Array, at: number): number => Math.round((at * x.length) / 4)
    const its = (i: number): number => i + (0.05 + second) / gap
    return {
      out,
      file,
      was: (i: number) => placeIn(file, its(i)),
      due: (i: number) => placeIn(out, its(i)),
    }
  }

  it.each(MOVES)(
    'is at its place in the beat and once, moved by %i semitones and made %f as long',
    (semitones, ratio) => {
      const sound = bound([165, 196, 220, 147], 3, 0.6, 0.002)
      const { out, file, was, due } = moved(sound, 0.5, SECOND, semitones, ratio)
      for (const i of [0, 1, 2]) {
        const places = placesOf(out, file, was(i), due(i))
        expect(places).toHaveLength(1)
        // Where it is heard a hair early or late it is laid by as much of that as the loop is longer.
        expect(Math.abs(places[0])).toBeLessThan(framesOf(0.002))
      }
    },
  )

  it('leaves the first 60 ms of a stroke as they are, however soon after it a note begins', () => {
    const sound = bound([165, 196, 220, 147], 3, 0.6, 0.002, 0.08)
    const { out, file, was, due } = moved(sound, 0.5, 0, 0, 0.85)
    for (const i of [0, 1, 2, 3]) {
      expect(placesOf(out, file, was(i), due(i), 0.06)).toHaveLength(1)
    }
  })

  it('leaves those of a soft hit that its level tells as they are as well', () => {
    const [soft, later] = [bound([165, 196, 220, 147], 3, 2.5, 0.002), SECOND + 0.07]
    const sound: Sound = (t, i, noise) =>
      soft(t, i, noise) + 0.15 * comes(t - later, 0.004) * tone(550, Math.max(0, t - later))
    const { audio, strokes } = loopOf(sound)
    expect(unmarked(audio, RATE, strokes)).toHaveLength(4)
    const { out, file, was, due } = moved(sound, 0.5, SECOND, 0, 0.85)
    for (const i of [0, 1, 2]) {
      expect(placesOf(out, file, was(i), due(i), 0.06)).toHaveLength(1)
    }
  })

  it.each(MOVES)(
    'leads up to the next stroke as it did, moved by %i semitones and made %f as long',
    (semitones, ratio) => {
      const [gap, before] = [0.4, 0.045]
      const grace: Sound = (t) =>
        chord(t) + 0.03 * comes(t - gap + before, 0.003) * tone(415, Math.max(0, t - gap + before))
      const { out, file, was, due } = moved(grace, gap, gap - before, semitones, ratio)
      const pitched = file.length / (4 * framesOf(gap))
      for (const i of [0, 1, 2]) {
        const places = placesOf(out, file, was(i), due(i))
        expect(places).toHaveLength(1)
        // As far from the stroke as in the file, which is not where the beat would have it.
        const early = before * (pitched - ratio) * RATE
        expect(Math.abs(places[0] + early)).toBeLessThan(framesOf(0.002))
      }
    },
  )
})
