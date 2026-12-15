// Drums: which are struck and when, how hard, and how they are written.

import { beforeAll, describe, expect, it } from 'vitest'
import { seededRandom } from '../../core/clips/chance'
import { VELOCITY } from '../../headless/music/types'
import { hearSound } from '../hear'
import { type Playing, type PlayingGrid, playingOf, playingText } from '../playing'
import {
  atRate,
  clicking,
  heardIn,
  type PlayedSound,
  playedSet,
  readBack,
  SAMPLE_RATE,
  type Tone,
  tones,
} from './played-set'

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

/** A loop without all that is over 5 kHz: each sample with those around it, weighed by a windowed sinc. */
function dull(loop: Float32Array): Float32Array {
  const reach = 120
  const turn = (2 * Math.PI * 5000) / SAMPLE_RATE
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

  it('is the same where a recording has nothing left over 5 kHz', () => {
    for (const name of ['kick under hats', 'backbeat']) {
      const { sound } = loop(name)
      expect(wrongIn(sound, heardIn(sound.audio.map(dull), sound.grid)), name).toEqual([])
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

/** A drum with a skin: its pitch falls at once, and it dies away by 8.7 dB in `dies` seconds. */
const drum = (atSec: number, dies: number): Tone => ({
  atSec,
  endSec: atSec + 10 * dies,
  note: (sec) => 33 + 30 * Math.exp(-sec / 0.02),
  level: (sec) => 4 * Math.exp(-sec / dies),
  attackSec: 0.001,
})

/** A hat or a cymbal: it dies away by 8.7 dB in `dies` seconds, and somebody may shut it before. */
interface Metal {
  readonly atSec: number
  readonly level: number
  readonly dies?: number
  readonly shutSec?: number
}

/** Kicks, and hats made of the highs of a noise, each as loud as is said. */
function kicksAndHats(
  seconds: number,
  kicks: readonly number[],
  hats: readonly Metal[],
): Float32Array {
  const sound = tones(
    seconds,
    kicks.map((at) => drum(at, 0.08)),
  )
  const chance = seededRandom(1, 'hats')
  for (const { atSec, level, dies = 0.025, shutSec = seconds } of hats) {
    const from = Math.round(atSec * SAMPLE_RATE)
    const count = Math.round(Math.min(4 * dies, shutSec - atSec) * SAMPLE_RATE)
    let [last, before] = [0, 0]
    for (let k = 0; k < count; k += 1) {
      // The highs of a noise are what changes in it from one sample to the next.
      const value = 2 * chance() - 1
      const highs = value - 2 * last + before
      sound[(from + k) % sound.length] += level * highs * Math.exp(-k / (dies * SAMPLE_RATE))
      before = last
      last = value
    }
  }
  return sound
}

/** A burst of noise that is gone by 8.7 dB in `dies` seconds: the rattle of a snare, or the stick on a skin. */
function burst(into: Float32Array, atSec: number, level: number, dies: number, seed: number): void {
  const chance = seededRandom(seed, 'burst')
  const from = Math.round(atSec * SAMPLE_RATE)
  const count = Math.min(into.length - from, Math.round(8 * dies * SAMPLE_RATE))
  for (let k = 0; k < count; k += 1) {
    into[from + k] += level * (2 * chance() - 1) * Math.exp(-k / (dies * SAMPLE_RATE))
  }
}

/** A skin whose tone is so many hertz and rings on for a while, as a tom's does. */
const skin = (atSec: number, hz: number, level: number, dies: number): Tone => ({
  atSec,
  endSec: atSec + 6 * dies,
  note: (sec) => 69 + 12 * Math.log2(hz / 440) + 3 * Math.exp(-sec / 0.015),
  partials: [1, 0.25],
  level: (sec) => level * Math.exp(-sec / dies),
  attackSec: 0.001,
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

/** The drums of every stroke that is heard of a loop of 120 beats a minute. */
function drumsOf(sound: Float32Array): string[] {
  const beats = (2 * sound.length) / SAMPLE_RATE
  const { strokes } = heardIn([sound], { bpm: 120, beats, beatsPerBar: 4 })
  return strokes.map(({ drums }) => [...drums].sort().join(' '))
}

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

describe('a hat far under the kicks around it', () => {
  it('is heard, where it is struck by itself', () => {
    const kicks = [0, 1, 3, 4, 6, 8, 9, 11, 12, 14]
    const hats = [2, 5, 7, 10, 13, 15]
    const sound = kicksAndHats(
      4,
      kicks.map((at) => at / 4),
      hats.map((at) => ({ atSec: at / 4, level: 0.01 })),
    )
    expect(drumsOf(sound)).toEqual(
      Array.from({ length: 16 }, (_, i) => (kicks.includes(i) ? 'kick' : 'hat')),
    )
  })
})

describe('how long a hat rings', () => {
  const eighths = Array.from({ length: 16 }, (_, i) => i / 4)
  const beats = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5]

  it('tells open ones from the shut ones between them', () => {
    // The foot shuts the open ones as the next one is struck.
    const hats = eighths.map((atSec, i) =>
      i % 2 === 0
        ? { atSec, level: 0.06 }
        : { atSec, level: 0.06, dies: 0.1, shutSec: atSec + 0.25 },
    )
    expect(drumsOf(kicksAndHats(4, beats, hats))).toEqual(
      eighths.map((_, i) => (i % 2 === 0 ? 'hat kick' : 'open hat')),
    )
  })

  it('leaves a shut one shut where a cymbal rings on under it', () => {
    const crash = { atSec: 0, level: 0.12, dies: 0.5 }
    const hats = eighths.slice(1)
    const all = [crash, ...hats.map((atSec) => ({ atSec, level: 0.12 }))]
    const sound = kicksAndHats(4, beats, all)
    hats.forEach((atSec, i) => burst(sound, atSec, 0.2, 0.004, i))
    const [first, ...others] = drumsOf(sound)
    expect(first).toBe('cymbal kick')
    expect(others).toEqual(hats.map((_, i) => (i % 2 === 0 ? 'hat' : 'hat kick')))
  })

  it('makes a cymbal of one that is struck again and again and never dies away', () => {
    const at = [0, 0.5, 0.75, 1, 1.5, 1.75, 2, 2.5, 2.75, 3, 3.5, 3.75]
    const rides = kicksAndHats(
      4,
      [0, 2],
      at.map((atSec) => ({ atSec, level: 0.05, dies: 0.4 })),
    )
    at.forEach((atSec, i) => burst(rides, atSec, 0.2, 0.004, i))
    expect(drumsOf(rides)).toEqual(at.map((sec) => (sec % 2 === 0 ? 'cymbal kick' : 'cymbal')))
  })
})

describe('a soft hat on a kick', () => {
  /** A kick on each beat, a hat on each eighth, and those on the kicks as loud as `onKicks`. */
  const loop = (onKicks: number): Float32Array =>
    kicksAndHats(
      2,
      [0, 0.5, 1, 1.5],
      Array.from({ length: 8 }, (_, i) => ({ atSec: i / 4, level: i % 2 === 0 ? onKicks : 0.06 })),
    )

  it('is heard where the others are twice as loud, and none where there is none', () => {
    expect(drumsOf(loop(0.03))).toEqual(
      Array.from({ length: 8 }, (_, i) => (i % 2 === 0 ? 'hat kick' : 'hat')),
    )
    expect(drumsOf(loop(0))).toEqual(
      Array.from({ length: 8 }, (_, i) => (i % 2 === 0 ? 'kick' : 'hat')),
    )
  })
})

describe('a loop that is hats for the most part, every second one very soft', () => {
  it('is drums, with every one of them', () => {
    const hats = Array.from({ length: 32 }, (_, i) => ({
      atSec: i / 8,
      level: i % 2 === 0 ? 0.05 : 0.015,
    }))
    expect(drumsOf(kicksAndHats(4, [0, 1, 2, 3], hats))).toEqual(
      hats.map((_, i) => (i % 8 === 0 ? 'hat kick' : 'hat')),
    )
  })
})

describe('drums over notes, as in a loop out of a song', () => {
  const grid: PlayingGrid = { bpm: 120, beats: 16, beatsPerBar: 4 }
  /** A minor, F, C and G, a bar of each, over their roots. */
  const held = [
    [45, 60, 64, 69],
    [41, 60, 65, 69],
    [48, 60, 64, 67],
    [43, 59, 62, 67],
  ]
  const notes = held.flatMap((chord, bar) =>
    chord.map((note): Tone => ({
      atSec: 2 * bar,
      endSec: 2 * bar + 1.97,
      note,
      partials: [1, 0.5, 0.25, 0.12],
      level: (sec) => 0.6 * Math.exp(-sec / 3),
    })),
  )
  const eighths = Array.from({ length: 32 }, (_, i) => i)
  /** A kick whose own tone is the A under all of them, a snare on two and four, and hats. */
  const of = { kick: [0, 3, 4], snare: [2, 6] } as const
  const on = (drum: keyof typeof of, at: number): boolean =>
    (of[drum] as readonly number[]).includes(at % 8)
  const beat = kicksAndHats(
    8,
    eighths.filter((at) => on('kick', at)).map((at) => at / 4),
    eighths.map((at) => ({ atSec: at / 4, level: 0.06 })),
  )
  const snares = eighths.filter((at) => on('snare', at)).map((at) => at / 4)
  const skins = tones(
    8,
    snares.map((at) => skin(at, 190, 1.5, 0.05)),
  )
  skins.forEach((value, i) => (beat[i] += value))
  snares.forEach((at, i) => burst(beat, at, 0.4, 0.06, i))
  const chords = tones(8, notes)
  const song = chords.map((value, i) => value + beat[i])

  it('is the chords and the strokes, and the tone of the kick is no bass', () => {
    const playing = heardIn([song], grid)
    expect(playing.kind).toBe('chords')
    expect(playing.chords.map(({ symbol, atSec }) => [symbol, atSec])).toEqual([
      ['Am', 0],
      ['F', 2],
      ['C', 4],
      ['G', 6],
    ])
    // A bass may be struck again with a kick or may go on under it: only its pitch can be told.
    const low = playing.notes.filter(({ voice }) => voice === 'low')
    const roots = low.map(({ atSec }) => held[Math.floor(atSec / 2)][0])
    expect(new Set(roots).size).toBe(4)
    expect(low.map(({ note }) => Math.round(note))).toEqual(roots)
    expect(playing.strokes.map(({ drums }) => [...drums].sort().join(' '))).toEqual(
      eighths.map((at) => {
        if (on('kick', at)) return 'hat kick'
        return on('snare', at) ? 'hat snare' : 'hat'
      }),
    )
  })

  it('keeps the hats whose first millisecond is far over the rest of them', () => {
    const struck = chords.slice()
    for (const at of eighths) {
      burst(struck, at / 4, 0.1, 0.0007, at)
      burst(struck, at / 4, 0.008, 0.02, 100 + at)
    }
    const { strokes } = heardIn([struck], grid)
    expect(strokes.map(({ atSec }) => Math.round(4 * atSec))).toEqual(eighths)
  })

  it('has the snares of which the notes leave only the rattle, and takes no louder hat for one', () => {
    const struck = kicksAndHats(
      8,
      [],
      eighths.map((at) => ({ atSec: at / 4, level: at % 4 === 1 ? 0.08 : 0.04 })),
    )
    snares.forEach((at, i) => burst(struck, at, 0.15, 0.05, i))
    const { strokes } = heardIn([chords.map((value, i) => value + struck[i])], grid)
    expect(strokes).toHaveLength(32)
    strokes.forEach(({ drums }, at) => {
      // Where a chord begins as well, its lowest note may be taken for a kick.
      if (at % 8 === 0) return
      const are = on('snare', at) ? ['hat', 'snare'] : ['hat']
      expect([...drums].sort(), `at ${at / 4} s`).toEqual(are)
    })
  })

  it('is written with the rows of both, which are read back as they are', () => {
    const text = playingText(heardIn([song], grid), grid)
    const back = readBack(text, grid)
    expect(back.chords).toEqual([
      ['Am', 0, 4],
      ['F', 4, 4],
      ['C', 8, 4],
      ['G', 12, 4],
    ])
    for (const drum of ['kick', 'snare'] as const) {
      const places = back.hits.filter(({ voice }) => voice === drum).map(({ beat }) => 2 * beat)
      expect(places, text).toEqual(eighths.filter((at) => on(drum, at)))
    }
    expect(text).toContain('drums over them: 32 strokes')
  })

  const line = [52, 55, 57, 60, 57, 55, 52, 50]
  const tune = tones(
    8,
    line.map((note, i) => ({
      ...{ atSec: i, endSec: i + 0.97, note },
      partials: [1, 0.6, 0.4, 0.2],
    })),
  )

  it('is a line where one note at a time is under them, none of them told twice for a drum', () => {
    const playing = heardIn([tune.map((value, i) => value + beat[i])], grid)
    expect(playing.kind).toBe('line')
    expect(playing.notes.map(({ note, atSec }) => [Math.round(note), Math.round(atSec)])).toEqual(
      line.map((note, i) => [note, i]),
    )
    expect(playing.strokes).toHaveLength(32)
    const text = playingText(playing, grid)
    expect(text).toContain('with drums over it: 32 strokes')
    expect(readBack(text, grid).notes.map(({ note, beat }) => [note, beat])).toEqual(
      line.map((note, i) => [note, 2 * i]),
    )
  })

  it('says nothing surely of a tune that may be no more than the tones of the drums', () => {
    let notes = 0
    let doubted = 0
    for (const level of [0.15, 0.14, 0.13, 0.12]) {
      const playing = heardIn([tune.map((value, i) => level * value + beat[i])], grid)
      const text = playingText(playing, grid)
      const wrong = playing.notes.filter(
        ({ note, atSec }) => Math.round(note) !== line[Math.floor(atSec + 0.1)],
      )
      expect(
        wrong.filter(({ sure }) => sure > 0.8),
        `at ${level}: ${text}`,
      ).toEqual([])
      expect(playing.strokes, `at ${level}`).toHaveLength(32)
      if (playing.kind === 'line') notes += 1
      if (playing.sure > 0.65) continue
      expect(text).toMatch(/Not clear: whether there are notes under (the drums|them)/)
      doubted += 1
    }
    expect({ notes: notes > 0, doubted: doubted > 1 }).toEqual({ notes: true, doubted: true })
  })

  it('is told with how many strokes of each drum there are, where no beat is given', () => {
    const text = playingText(heardIn([song]))
    expect(text).toContain('Drums are struck over it: 12 kicks, 8 snares and 32 hats.')
  })

  it('has no strokes where nobody plays drums, and no chords where nobody plays them', () => {
    expect(heardIn([chords], grid)).toMatchObject({ kind: 'chords', strokes: [] })
    expect(heardIn([beat], grid)).toMatchObject({ kind: 'strokes', chords: [], notes: [] })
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
