// Drums: which are struck and when, how hard, and how they are written.

import { beforeAll, describe, expect, it, vi } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { VELOCITY } from '../../headless/music/types'
import { hearSound } from '../hear'
import { type Playing, type PlayingGrid, playingOf, playingText } from '../playing'
import {
  atRate,
  burst,
  clicking,
  drum,
  drumsOf,
  heardIn,
  kicksAndHats,
  type PlayedSound,
  playedSet,
  readBack,
  SAMPLE_RATE,
  skin,
  type Tone,
  tones,
} from './played-set'

// Others may use the machine as well, and then a test of many sounds takes a while.
vi.setConfig({ testTimeout: 30_000 })

let beats: PlayedSound[]

beforeAll(async () => {
  beats = await playedSet('beats')
}, 60_000)

/** One loop of the set by its name, with what is heard of it and its rows as a piece reads them. */
function loop(name: string) {
  const sound = beats.find((each) => each.name.startsWith(name))
  if (!sound?.grid) throw new Error(`the set has no loop called ${name}`)
  const playing = heardIn(sound.audio, sound.grid)
  const text = playingText(playing, sound.grid)
  return { sound, grid: sound.grid, playing, text, hits: readBack(text, sound.grid).hits }
}

/** What is missing of the strokes that were written, and what is heard that nobody struck. */
function wrongIn({ strokes }: Pick<PlayedSound, 'strokes'>, playing: Playing): string[] {
  const wrong = playing.kind === 'strokes' ? [] : [`it is heard as ${playing.kind}`]
  const left = playing.strokes.flatMap(({ atSec, drums }) => drums.map((drum) => ({ drum, atSec })))
  for (const { drum, atSec } of strokes) {
    const at = left.findIndex((each) => each.drum === drum && Math.abs(each.atSec - atSec) <= 0.04)
    if (at < 0) wrong.push(`no ${drum} at ${atSec.toFixed(2)} s`)
    else left.splice(at, 1)
  }
  return [...wrong, ...left.map((each) => `a ${each.drum} at ${each.atSec.toFixed(2)} s`)]
}

/** A loop without all that is over so many hertz: each sample with those around it, weighed by a windowed sinc. */
function dull(loop: Float32Array, hz: number): Float32Array {
  const reach = 120
  const turn = (2 * Math.PI * hz) / SAMPLE_RATE
  const weights = Float64Array.from({ length: 2 * reach + 1 }, (_, i) => {
    const k = i - reach
    const window = 0.42 + 0.5 * Math.cos((Math.PI * k) / reach)
    const softer = window + 0.08 * Math.cos((2 * Math.PI * k) / reach)
    return k === 0 ? turn / Math.PI : (softer * Math.sin(turn * k)) / (Math.PI * k)
  })
  const { length } = loop
  return Float32Array.from(loop, (_, at) => {
    let sum = 0
    for (let i = 0; i < weights.length; i += 1) {
      sum += weights[i] * loop[(at + i - reach + length) % length]
    }
    return sum
  })
}

/** A loop that has lost its lows: 24 dB an octave of what is under 200 Hz. */
function thin(loop: Float32Array): Float32Array {
  const keeps = Math.exp((-2 * Math.PI * 200) / SAMPLE_RATE)
  let out = loop
  for (let pass = 0; pass < 4; pass += 1) {
    let [before, value] = [0, 0]
    out = out.map((each) => {
      value = keeps * (value + each - before)
      before = each
      return value
    })
  }
  return out
}

/** The sixteenths a row has a drum on, counted from the start. */
const sixteenthsOf = (hits: ReturnType<typeof loop>['hits'], drum: string): number[] =>
  hits.filter(({ voice }) => voice === drum).map(({ beat }) => beat * 4)

/** The same of a row as it is written: every place that is no dot. */
const placesIn = (row: string): number[] =>
  [...row.replaceAll(' ', '')].flatMap((sign, i) => (sign === '.' ? [] : [i]))

describe('a loop of drums', () => {
  it('has a kick under a hat as both of them', () => {
    const { sound, grid, playing } = loop('kick under hats')
    expect(wrongIn(sound, playing)).toEqual([])
    for (const { atSec, drums } of playing.strokes) {
      const onBeat = Math.round((atSec * grid.bpm) / 30) % 2 === 0
      expect([...drums].sort(), `at ${atSec.toFixed(2)} s`).toEqual(
        onBeat ? ['hat', 'kick'] : ['hat'],
      )
    }
  })

  it('has the hat that goes on under a loud snare', () => {
    const { sound, playing } = loop('backbeat')
    expect(wrongIn(sound, playing)).toEqual([])
  })

  it('is the same where a recording has nothing left over some height', () => {
    for (const [name, ...heights] of [
      ['kick under hats', 5000],
      ['backbeat', 5000],
      ['half time', 5000, 8000],
      ['four on the floor', 7000],
    ] as const) {
      const { sound } = loop(name)
      for (const hz of heights) {
        const cut = heardIn([dull(sound.audio[0], hz)], sound.grid)
        expect(wrongIn(sound, cut), `${name}, up to ${hz} Hz`).toEqual([])
      }
    }
  })

  it('is the same at another rate', () => {
    for (const name of ['four on the floor', 'half time']) {
      const { sound, grid } = loop(name)
      for (const rate of [48_000, 96_000]) {
        const audio = sound.audio.map((channel) => atRate(channel, rate))
        const playing = playingOf(audio, rate, hearSound(audio, rate), grid)
        expect(wrongIn(sound, playing), `${name}, at ${rate} Hz`).toEqual([])
      }
    }
  })

  it('is less sure of its kicks and snares where a recording has lost its lows', () => {
    const doubtOf = ({ strokes }: Playing): number => {
      const its = strokes.filter(({ drums }) => drums.includes('kick') || drums.includes('snare'))
      return its.reduce((sum, { sure }) => sum + 1 - sure, 0) / its.length
    }
    for (const name of ['kick under hats', 'backbeat', 'quick break']) {
      const { sound, playing } = loop(name)
      const doubt = doubtOf(heardIn(sound.audio.map(thin), sound.grid))
      expect(doubt, name).toBeGreaterThan(2 * doubtOf(playing))
    }
  })

  it('is the same where a worn record clicks between its strokes', () => {
    for (const name of ['kick under hats', 'backbeat']) {
      const { sound } = loop(name)
      const clicked = heardIn(sound.audio.map(clicking), sound.grid)
      expect(wrongIn(sound, clicked), name).toEqual([])
    }
  })

  it('has hats that are over in some milliseconds, which are no clicks', () => {
    const { sound, playing } = loop('half time')
    expect(wrongIn(sound, playing)).toEqual([])
    const steps = Array.from({ length: 16 }, (_, i) => i)
    const hats = steps.map((i) => ({ atSec: i / 4, level: 0.06, dies: 0.0025 }))
    const ticking = kicksAndHats(4, [0, 1, 2, 3], hats)
    expect(drumsOf(ticking)).toEqual(steps.map((i) => (i % 4 === 0 ? 'hat kick' : 'hat')))
  })

  it('that is driven far over still has its strokes, and no notes that are sure', () => {
    for (const name of ['shuffle', 'backbeat', 'kick under hats']) {
      const { sound } = loop(name)
      const driven = sound.audio.map((channel) => {
        const most = channel.reduce((all, value) => Math.max(all, Math.abs(value)), 0)
        // Its peaks go 18 dB over where the curve bends, more one way than the other.
        return channel.map((value) => Math.tanh((8 * value) / most + 0.15) - Math.tanh(0.15))
      })
      const { strokes, notes } = heardIn(driven, sound.grid)
      const kicks = sound.strokes.filter(({ drum }) => drum === 'kick')
      const heard = kicks.filter((kick) =>
        strokes.some((each) => Math.abs(each.atSec - kick.atSec) <= 0.04),
      )
      expect(heard, name).toEqual(kicks)
      expect(
        notes.filter(({ sure }) => sure > 0.8),
        name,
      ).toEqual([])
    }
  })

  it('has its ghost strokes, softer than the others', () => {
    for (const name of ['break with ghosts', 'quick break']) {
      const { sound, playing, hits } = loop(name)
      const snares = sound.strokes.filter(({ drum }) => drum === 'snare')
      // A ghost under a kick cannot be heard by anyone.
      const hidden = ({ atSec, gain }: (typeof snares)[number]): boolean =>
        gain < 0.5 && sound.strokes.some((each) => each.drum === 'kick' && each.atSec === atSec)
      const strokes = sound.strokes.filter((each) => each.drum !== 'snare' || !hidden(each))
      expect(wrongIn({ strokes }, playing), name).toEqual([])
      const bpm = sound.grid?.bpm ?? NaN
      for (const { atSec, gain } of snares.filter((each) => !hidden(each))) {
        const beat = Math.round((atSec * bpm) / 15) / 4
        const hit = hits.find((each) => each.voice === 'snare' && each.beat === beat)
        expect(hit?.velocity, `${name}, beat ${beat}`).toBe(
          gain < 0.5 ? VELOCITY.soft : VELOCITY.accent,
        )
      }
    }
  })

  it('may be all hats, or one kick', () => {
    for (const [name, drum] of [
      ['hats alone', 'hat'],
      ['one kick', 'kick'],
    ]) {
      const { sound, playing, hits } = loop(name)
      expect(wrongIn(sound, playing), name).toEqual([])
      expect(new Set(hits.map(({ voice }) => voice)), name).toEqual(new Set([drum]))
    }
  })

  it('that is swung is written straight, and how far it is swung is said', () => {
    // A swing of 0.3 lets every second sixteenth come 0.3 of a step late: at 1.3 of the two steps.
    for (const [name, swing, kick] of [
      ['swung sixteenths', 0.3, 'X... ..x. ..X. .... X... ..x. .x.. ....'],
      ['shuffle', 0.25, 'X... .... X.x. .... X... .... X.x. ....'],
    ] as const) {
      const { text, hits } = loop(name)
      expect(sixteenthsOf(hits, 'kick'), name).toEqual(placesIn(kick))
      expect(
        hits.every(({ beat }) => Number.isInteger(beat * 4)),
        name,
      ).toBe(true)
      expect(text, name).toContain('counts in sixteenths')
      const said = Number(/swung, (\d+) percent/.exec(text)?.[1])
      expect(Math.abs(said - (100 * (1 + swing)) / 2), `${name}, swung ${said}`).toBeLessThan(2)
    }
  })
})

describe('one drum by itself, as packs of sounds have them', () => {
  const alone = [
    ['kick', tones(0.5, [drum(0, 0.08)])],
    ['open hat', kicksAndHats(0.5, [], [{ atSec: 0, level: 0.2, dies: 0.2 }])],
  ] as const

  it('is one stroke of it, whatever rustles after it', () => {
    for (const [name, sound] of alone) {
      const rustling = sound.slice()
      burst(rustling, 0.25, 0.01, 0.02, 5)
      const { kind, strokes } = heardIn([rustling])
      expect(kind, name).toBe('strokes')
      expect(strokes[0].atSec, name).toBeLessThan(0.02)
      expect(strokes[0].drums, name).toEqual([name])
    }
  })

  it('is not as sure as one among others, since there is nothing to hold it against', () => {
    for (const [name, sound] of alone) {
      const { strokes } = heardIn([sound])
      expect(strokes, name).toHaveLength(1)
      expect(strokes[0].sure, name).toBeLessThan(0.8)
    }
  })

  it('is a tom where its tone is higher than that of a kick usually is', () => {
    for (const [name, hz] of [
      ['kick', 70],
      ['tom', 100],
      ['tom', 130],
    ] as const) {
      expect(drumsOf(tones(0.5, [skin(0.002, hz, 3, 0.06)])), `${hz} Hz`).toEqual([name])
    }
  })

  it('is told from a short piece of a noise, which goes on as it began', () => {
    const chance = seededRandom(1, 'pieces')
    for (let piece = 0; piece < 12; piece += 1) {
      const sound = Float32Array.from({ length: 0.3 * SAMPLE_RATE }, () => 0.6 * chance() - 0.3)
      expect(heardIn([sound]).kind, `piece ${piece}`).toBe('nothing')
    }
  })
})

describe('a fill on the toms', () => {
  /** A bar of 120 with a backbeat, and one that ends in three toms from the highest to the lowest. */
  const step = 0.125
  const kicks = [0, 6, 8, 16, 24].map((at) => at * step)
  const snares = [4, 12, 20].map((at) => at * step)
  const toms = [26, 28, 30].map((at) => at * step)
  const hats = Array.from({ length: 12 }, (_, i) => ({ atSec: (2 * i + 2) * step, level: 0.06 }))
  const skins = tones(4, [
    ...kicks.map((at) => skin(at, 55, 4, 0.1)),
    ...snares.map((at) => skin(at, 190, 1.5, 0.05)),
    ...toms.map((at, i) => skin(at, [165, 130, 98][i], 3, 0.18)),
  ])
  const beat = kicksAndHats(4, [], hats).map((value, i) => value + skins[i])
  snares.forEach((at, i) => burst(beat, at, 0.5, 0.06, i))
  // A stick brings highs with it on a tom as well, but they are gone at once.
  toms.forEach((at, i) => burst(beat, at, 0.25, 0.004, 10 + i))

  it('is toms, and the kicks and the snares beside them are what they were', () => {
    const { strokes } = heardIn([beat], { bpm: 120, beats: 8, beatsPerBar: 4 })
    const of = (drum: string): number[] =>
      strokes
        .filter(({ drums }) => (drums as readonly string[]).includes(drum))
        .map(({ atSec }) => Math.round(atSec / step))
    expect({ kick: of('kick'), snare: of('snare'), tom: of('tom') }).toEqual({
      kick: [0, 6, 8, 16, 24],
      snare: [4, 12, 20],
      tom: [26, 28, 30],
    })
  })
})

describe('a kick whose stick is as bright as a snare', () => {
  it('is no snare as well, and a snare beside it is no kick', () => {
    const step = 0.125
    const kicks = [0, 6, 8, 14, 16, 22, 24]
    const snares = [4, 12, 20, 28]
    const eighths = Array.from({ length: 16 }, (_, i) => 2 * i)
    const beat = kicksAndHats(
      4,
      [],
      eighths.map((at) => ({ atSec: at * step, level: 0.02 })),
    )
    const gain = (at: number): number => (at % 8 === 0 ? 1 : 0.6)
    // Over its lowest tone the kick has another at 190 Hz, which is where the snare has its own.
    const skins = tones(4, [
      ...kicks.map((at) => skin(at * step, 56, 4 * gain(at), 0.13)),
      ...kicks.map((at) => skin(at * step, 190, 0.8 * gain(at), 0.04)),
      ...snares.map((at) => skin(at * step, 180, 0.75, 0.05)),
    ])
    skins.forEach((value, i) => (beat[i] += value))
    kicks.forEach((at, i) => burst(beat, at * step, 0.25 * gain(at), 0.005, i))
    snares.forEach((at, i) => burst(beat, at * step, 0.2, 0.066, 20 + i))
    expect(drumsOf(beat)).toEqual(
      eighths.map((at) => {
        if (kicks.includes(at)) return 'hat kick'
        return snares.includes(at) ? 'hat snare' : 'hat'
      }),
    )
  })
})

describe('a snare that other drums do not stand beside', () => {
  /** Snares of so many hertz. Their rattle has about as much from 880 Hz to 4.4 kHz as over 5.6 kHz. */
  const withSnares = (into: Float32Array, hz: number, level: number): Float32Array => {
    const rattle = new Float32Array(into.length)
    backbeats.forEach((atSec, i) => burst(rattle, atSec, 0.4, 0.06, i))
    const skins = tones(
      into.length / SAMPLE_RATE,
      backbeats.map((atSec) => skin(atSec, hz, level, 0.06)),
    )
    return into.map((value, i) => value + skins[i] + (rattle[i] + (rattle[i - 1] ?? 0)) / 2)
  }
  const backbeats = [0.5, 1.5, 2.5, 3.5]
  const eighths = Array.from({ length: 16 }, (_, i) => i / 4)
  const hats = eighths.map((atSec) => ({ atSec, level: 0.06 }))

  it('is one though it has lows as a kick has, alone and under hats that go on all through', () => {
    for (const hz of [120, 150]) {
      const alone = withSnares(new Float32Array(4 * SAMPLE_RATE), hz, 2)
      expect(drumsOf(alone), `${hz} Hz`).toEqual(backbeats.map(() => 'snare'))
      const underHats = withSnares(kicksAndHats(4, [], hats), hz, 2)
      expect(drumsOf(underHats), `${hz} Hz, under hats`).toEqual(
        eighths.map((at) => (backbeats.includes(at) ? 'hat snare' : 'hat')),
      )
    }
  })

  it('is one and no hat where it is only ever struck with a kick', () => {
    const beats = eighths.filter((_, i) => i % 2 === 0)
    expect(drumsOf(withSnares(kicksAndHats(4, beats, []), 190, 0.4))).toEqual(
      beats.map((at) => (backbeats.includes(at) ? 'kick snare' : 'kick')),
    )
  })

  it('has no kick under it where it is struck far harder than others are', () => {
    const kicks = [0, 3, 4, 7, 8, 11, 12, 15].map((at) => at / 4)
    const softly = [1.25, 2.25, 3.25]
    const loop = kicksAndHats(
      4,
      [],
      eighths.map((atSec) => ({ atSec, level: 0.03 })),
    )
    const skins = tones(4, [
      ...kicks.map((atSec) => skin(atSec, 48, 4, 0.1)),
      ...backbeats.flatMap((atSec) => [skin(atSec, 190, 2, 0.05), skin(atSec, 110, 2, 0.05)]),
      ...softly.map((atSec) => skin(atSec, 190, 0.4, 0.05)),
    ])
    skins.forEach((value, i) => (loop[i] += value))
    backbeats.forEach((atSec, i) => burst(loop, atSec, 0.5, 0.06, i))
    softly.forEach((atSec, i) => burst(loop, atSec, 0.1, 0.06, 10 + i))
    const hard = eighths.map((at) => backbeats.includes(at))
    expect(drumsOf(loop).filter((_, i) => hard[i])).toEqual(backbeats.map(() => 'hat snare'))
  })
})

describe('a kick that is far softer than the others', () => {
  it('is less sure than they are, by itself and under a snare, which is said all the same', () => {
    const eighths = Array.from({ length: 16 }, (_, i) => i)
    const [loud, soft, snares] = [
      [0, 4, 8, 12],
      [3, 6, 11, 14],
      [2, 6, 10, 14],
    ]
    const hats = eighths.map((at) => ({ atSec: at / 4, level: 0.06 }))
    const beat = kicksAndHats(
      4,
      loud.map((at) => at / 4),
      hats,
    )
    const others = tones(4, [
      ...soft.map((at): Tone => ({
        ...drum(at / 4, 0.08),
        level: (sec) => 1.8 * Math.exp(-sec / 0.08),
      })),
      ...snares.map((at) => skin(at / 4, 190, 1.5, 0.05)),
    ])
    others.forEach((value, i) => (beat[i] += value))
    snares.forEach((at, i) => burst(beat, at / 4, 0.4, 0.06, i))
    const { strokes } = heardIn([beat], { bpm: 120, beats: 8, beatsPerBar: 4 })
    expect(strokes.map(({ drums }) => [...drums].sort().join(' '))).toEqual(
      eighths.map((at) => {
        const kick = loud.includes(at) || soft.includes(at)
        return ['hat', kick && 'kick', snares.includes(at) && 'snare'].filter(Boolean).join(' ')
      }),
    )
    for (const at of soft) expect(strokes[at].sure, `at ${at / 4} s`).toBeLessThan(0.8)
    for (const at of loud) expect(strokes[at].sure, `at ${at / 4} s`).toBeGreaterThan(0.9)
  })
})

describe('a kick whose stick is far under its lows', () => {
  it('has no hat on it', () => {
    const beats = Array.from({ length: 16 }, (_, i) => i / 2)
    const kicks = tones(
      8,
      beats.map((at) => drum(at, 0.08)),
    )
    beats.forEach((at, i) => burst(kicks, at, 0.12, 0.006, i))
    expect(drumsOf(kicks)).toEqual(beats.map(() => 'kick'))
  })
})

describe('a string that is plucked hard', () => {
  it('is no hat, though it has highs that are soon over, whatever a recording has left of them', () => {
    const tune = [52, 55, 59, 62, 64, 59, 57, 55, 52, 59, 64, 67, 62, 59, 57, 54]
    const plucked = tune.flatMap((note, i): Tone[] => {
      const upTo = Math.floor(12000 / (440 * 2 ** ((note - 69) / 12)))
      const each = { atSec: i / 2, endSec: i / 2 + 0.48, note }
      return [
        {
          ...each,
          partials: [1, 0.6, 0.4, 0.25, 0.15, 0.1],
          attackSec: 0.002,
          level: (sec) => 0.5 * Math.exp(-sec / 0.4),
        },
        {
          ...each,
          partials: Array.from({ length: upTo }, (_, k) => (k < 6 ? 0 : 1)),
          attackSec: 0.001,
          level: (sec) => 0.15 * Math.exp(-sec / 0.03),
        },
      ]
    })
    const whole = tones(8, plucked)
    for (const sound of [whole, dull(whole, 5000)]) {
      const playing = heardIn([sound], { bpm: 120, beats: 16, beatsPerBar: 4 })
      expect(playing).toMatchObject({ kind: 'line', strokes: [] })
      expect(playing.notes.map(({ note }) => Math.round(note))).toEqual(tune)
    }
  })
})

describe('a groove that goes on for long', () => {
  it('is the same drums to its end as a short one, where every second stroke is a hat', () => {
    for (const bars of [4, 32]) {
      const kicks = Array.from({ length: 2 * bars }, (_, i) => i / 4)
      const sound = kicksAndHats(
        bars / 2,
        kicks,
        kicks.map((at) => ({ atSec: at + 0.125, level: 0.1 })),
      )
      const { strokes } = heardIn([sound], { bpm: 240, beats: 2 * bars, beatsPerBar: 4 })
      const said = strokes.map(({ drums }) => drums.join('+'))
      expect(said, `${bars} bars`).toEqual(kicks.flatMap(() => ['kick', 'hat']))
    }
  })
})

describe('a stroke', () => {
  it('lasts until it has died away', () => {
    const { kind, strokes } = heardIn([tones(3, [drum(0.5, 0.06)])])
    expect(kind).toBe('strokes')
    expect(strokes).toHaveLength(1)
    const [{ atSec, endSec }] = strokes
    expect(Math.abs(atSec - 0.5)).toBeLessThan(0.02)
    // A tenth of its height is left after 0.06 * ln 10 = 0.14 s, a hundredth after twice that.
    expect(endSec - atSec).toBeGreaterThan(0.12)
    expect(endSec - atSec).toBeLessThan(0.3)
  })

  it('lasts until the next one where it still sounds then', () => {
    const grid: PlayingGrid = { bpm: 120, beats: 4, beatsPerBar: 4 }
    const { strokes } = heardIn(
      [
        tones(
          2,
          [0, 0.5, 1, 1.5].map((at) => drum(at, 0.3)),
        ),
      ],
      grid,
    )
    expect(strokes).toHaveLength(4)
    strokes.forEach(({ endSec }, i) => {
      expect(endSec).toBeCloseTo(strokes[i + 1]?.atSec ?? 2, 2)
    })
  })
})
