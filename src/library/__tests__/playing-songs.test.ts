// Drums over notes, as a loop out of a song has them: what is a drum, what is a
// note, and what of the two is told although the other is in its way.

import { describe, expect, it, vi } from 'vitest'
import { type Playing, type PlayingGrid, playingText } from '../playing'
import { burst, heardIn, kicksAndHats, readBack, skin, type Tone, tones } from './played-set'

// Others may use the machine as well, and then a test of many sounds takes a while.
vi.setConfig({ testTimeout: 30_000 })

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
  const struck = eighths.map((at) => {
    if (on('kick', at)) return 'hat kick'
    return on('snare', at) ? 'hat snare' : 'hat'
  })
  const both = (one: Float32Array, other: Float32Array): Float32Array =>
    one.map((value, i) => value + other[i])
  const drumsIn = ({ strokes }: Playing): string[] =>
    strokes.map(({ drums }) => [...drums].sort().join(' '))
  const chords = tones(8, notes)
  const song = both(chords, beat)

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
    expect(drumsIn(playing)).toEqual(struck)
  })

  it('is a bass and a tune where two voices go over it, each with its own notes', () => {
    const [low, high] = [
      [43, 50, 48, 45, 43, 41, 48, 50],
      [76, 74, 72, 71, 69, 71, 72, 74, 76, 77, 79, 77, 76, 74, 72, 71],
    ]
    const voice = (keys: readonly number[], partials: readonly number[], loud: number): Tone[] =>
      keys.map((note, i) => {
        const each = 8 / keys.length
        return { atSec: i * each, endSec: (i + 0.95) * each, note, partials, level: () => loud }
      })
    const two = tones(8, [
      ...voice(low, [1, 0.6, 0.4, 0.2], 0.8),
      ...voice(high, [1, 0.4, 0.2], 0.7),
    ])
    const { kind, notes } = heardIn([both(two, beat)], grid)
    expect(kind).toBe('chords')
    const heard = (which: string): number[] =>
      notes.filter(({ voice }) => voice === which).map(({ note }) => Math.round(note))
    expect({ low: heard('low'), high: heard('high') }).toEqual({ low, high })
  })

  it('is chords where all their notes go up together and none of them moves by itself', () => {
    const up = [52, 54, 56, 57].flatMap((lowest, bar) =>
      [0, 4, 9].map((step): Tone => ({
        ...{ atSec: 2 * bar, endSec: 2 * bar + 1.95, note: lowest + step },
        ...{ partials: [1, 0.5, 0.25, 0.12], level: (sec) => 0.5 * Math.exp(-sec / 3) },
      })),
    )
    const { kind, chords } = heardIn([both(tones(8, up), beat)], grid)
    expect(kind).toBe('chords')
    expect(chords.map(({ atSec }) => atSec)).toEqual([0, 2, 4, 6])
  })

  it('has no chord and no bass in a bar that only the drums play, and has one that is played softly', () => {
    const thirdBar = (change: (note: Tone) => Tone[]): Playing => {
      const its = notes.flatMap((note) => (note.atSec === 4 ? change(note) : [note]))
      return heardIn([both(tones(8, its), beat)], grid)
    }
    const without = thirdBar(() => [])
    const said = without.chords.map(({ symbol, atSec, endSec }) => [symbol, atSec, endSec])
    expect(said).toEqual([
      ['Am', 0, 2],
      ['F', 2, 4],
      ['G', 6, 8],
    ])
    expect(without.notes.filter(({ atSec }) => atSec > 3.9 && atSec < 5.9)).toEqual([])
    expect(drumsIn(without)).toEqual(struck)
    const softly = thirdBar((note) => [{ ...note, level: (sec) => 0.15 * Math.exp(-sec / 3) }])
    expect(softly.chords.map(({ symbol }) => symbol)).toEqual(['Am', 'F', 'C', 'G'])
  })

  it('has its chords to the end of their bars where each is let go a little before the next', () => {
    const early = notes.map((note): Tone => ({
      ...{ ...note, endSec: note.atSec + 1.8 },
      level: (sec) => 0.6 * Math.exp(-sec / 1.5),
    }))
    const { chords: said } = heardIn([both(tones(8, early), beat)], grid)
    expect(said.map(({ symbol, atSec, endSec }) => [symbol, atSec, endSec])).toEqual([
      ['Am', 0, 2],
      ['F', 2, 4],
      ['C', 4, 6],
      ['G', 6, 8],
    ])
  })

  it('keeps the hats whose first millisecond is far over the rest of them', () => {
    const under = chords.slice()
    for (const at of eighths) {
      burst(under, at / 4, 0.1, 0.0007, at)
      burst(under, at / 4, 0.008, 0.02, 100 + at)
    }
    const { strokes } = heardIn([under], grid)
    expect(strokes.map(({ atSec }) => Math.round(4 * atSec))).toEqual(eighths)
  })

  it('has the snares of which the notes leave only the rattle, and takes no louder hat for one', () => {
    const louder = kicksAndHats(
      8,
      [],
      eighths.map((at) => ({ atSec: at / 4, level: at % 4 === 1 ? 0.08 : 0.04 })),
    )
    snares.forEach((at, i) => burst(louder, at, 0.15, 0.05, i))
    const { strokes } = heardIn([both(chords, louder)], grid)
    expect(strokes).toHaveLength(32)
    strokes.forEach(({ drums }, at) => {
      // Where a chord begins as well, its lowest note may be taken for a kick.
      if (at % 8 === 0) return
      const are = on('snare', at) ? ['hat', 'snare'] : ['hat']
      expect([...drums].sort(), `at ${at / 4} s`).toEqual(are)
    })
  })

  /** The same chords struck on every beat and let go before the next, coming in over so long and as loud as this. */
  const struckOver = (attackSec: number, loud = 0.6, dies = 0.25): Float32Array =>
    tones(
      8,
      eighths
        .filter((at) => at % 2 === 0)
        .flatMap((at) =>
          held[Math.floor(at / 8)].map((note): Tone => ({
            ...{ atSec: at / 4, endSec: at / 4 + 0.45, note, attackSec },
            partials: [1, 0.5, 0.25, 0.12],
            level: (sec) => loud * Math.exp(-sec / dies),
          })),
        ),
    )
  /** A quick line, a note on every beat. */
  const climb = [52, 55, 57, 60, 57, 55, 52, 54]
  const quick = tones(
    8,
    Array.from({ length: 16 }, (_, i): Tone => ({
      ...{ atSec: i / 2, endSec: i / 2 + 0.4, note: climb[i % 8] },
      partials: [1, 0.6, 0.4, 0.2],
      level: (sec) => 1.5 * Math.exp(-sec / 0.3),
    })),
  )
  const onBeats = kicksAndHats(
    8,
    Array.from({ length: 16 }, (_, i) => i / 2),
    [],
  )
  const onEighths = kicksAndHats(
    8,
    [],
    eighths.map((at) => ({ atSec: at / 4, level: 0.06 })),
  )

  it('has the kicks where no other drum is struck, and their tone is no bass', () => {
    const playing = heardIn([both(chords, kicksAndHats(8, [0, 2, 4, 6], []))], grid)
    expect(playing.chords.map(({ symbol }) => symbol)).toEqual(['Am', 'F', 'C', 'G'])
    const low = playing.notes.filter(({ voice }) => voice === 'low')
    expect(low.map(({ note }) => Math.round(note))).toEqual(held.map(([root]) => root))
    expect(playing.strokes.map(({ atSec, drums }) => [Math.round(atSec), ...drums])).toEqual(
      [0, 2, 4, 6].map((at) => [at, 'kick']),
    )
  })

  it('has a bass that begins with its chord, though a kick hides its pitch there', () => {
    const kicks = kicksAndHats(8, [0, 1, 2, 3, 4, 5, 6, 7], [])
    const low = heardIn([both(chords, kicks)], grid).notes.filter(({ voice }) => voice === 'low')
    const begins = held.map(([root]) => low.find(({ note }) => Math.round(note) === root)?.atSec)
    expect(begins).toEqual([0, 2, 4, 6])
  })

  it('has the kicks and the snares where no hat is struck, and tells no snare as one', () => {
    const beats = eighths.filter((at) => at % 2 === 0)
    const bare = both(
      kicksAndHats(
        8,
        beats.filter((at) => at % 4 === 0).map((at) => at / 4),
        [],
      ),
      tones(
        8,
        snares.map((at) => skin(at, 190, 5, 0.05)),
      ),
    )
    snares.forEach((at, i) => burst(bare, at, 0.4, 0.06, i))
    const playing = heardIn([both(chords, bare)], grid)
    expect(playing.chords.map(({ symbol }) => symbol)).toEqual(['Am', 'F', 'C', 'G'])
    expect(playing.strokes.map(({ atSec, drums }) => [Math.round(4 * atSec), ...drums])).toEqual(
      beats.map((at) => [at, at % 4 === 0 ? 'kick' : 'snare']),
    )
  })

  it('has the hats of a box, each of them the same, where a short chord or a kick is struck with one', () => {
    const one = kicksAndHats(0.25, [], [{ atSec: 0, level: 0.06 }])
    const hats = Float32Array.from(chords, (_, i) => one[i % one.length])
    const short = heardIn([both(hats, struckOver(0.005, 0.8, 0.05))], grid)
    expect(drumsIn(short)).toEqual(eighths.map(() => 'hat'))
    const withKicks = both(both(hats, onBeats), struckOver(0.003, 1, 0.5))
    expect(drumsIn(heardIn([withKicks], grid))).toEqual(
      eighths.map((at) => (at % 2 === 0 ? 'hat kick' : 'hat')),
    )
  })

  it('has the snares that rattle much as the hats do, and those that a chord is struck with', () => {
    const alike = both(skins, onEighths)
    const rattles = snares.map((atSec) => ({ atSec, level: 0.15, dies: 0.04 }))
    snares.forEach((at, i) => burst(alike, at, 0.06, 0.04, i))
    const beside = both(alike, kicksAndHats(8, [], rattles))
    const are = eighths.map((at) => (on('snare', at) ? 'hat snare' : 'hat'))
    expect(drumsIn(heardIn([both(chords, beside)], grid))).toEqual(are)
    expect(drumsIn(heardIn([both(struckOver(0.003, 0.8, 0.3), beat)], grid))).toEqual(struck)
  })

  it('names no hat where none is struck, neither a loud snare nor a note that is plucked', () => {
    const plucked = tones(
      8,
      eighths
        .filter((at) => at % 2 === 1)
        .map((at): Tone => ({
          ...{ atSec: at / 4, endSec: at / 4 + 0.4, note: climb[(at >> 1) % 8] - 7 },
          ...{ partials: [1, 1 / 2, 1 / 3, 1 / 4, 1 / 5, 1 / 6], attackSec: 0.002 },
          level: (sec) => 1.5 * Math.exp(-sec / 0.05),
        })),
    )
    for (const [body, noise, over] of [
      [3, 0.7, chords],
      [5, 0.4, both(chords, plucked)],
    ] as const) {
      const bare = kicksAndHats(8, [0, 1, 2, 3, 4, 5, 6, 7], [])
      const its = tones(
        8,
        snares.map((at) => skin(at, 190, body, 0.05)),
      )
      snares.forEach((at, i) => burst(its, at, noise, 0.06, i))
      const said = drumsIn(heardIn([both(over, both(bare, its))], grid))
      expect(said.join(' '), `a body of ${body}`).toMatch(/snare/)
      expect(said.join(' '), `a body of ${body}`).not.toMatch(/hat/)
    }
  })

  it('takes no dull hats for snares, also where some of them ring as long as one', () => {
    for (const longest of [0.025, 0.06]) {
      let hats = new Float32Array(chords.length)
      eighths.forEach((at) => burst(hats, at / 4, 0.4, at % 8 === 3 ? longest : 0.025, at))
      // The mean of each sample and the one before it, six times over, takes their highs.
      for (let turn = 0; turn < 6; turn += 1) {
        hats = hats.map((value, i) => (value + (hats[i - 1] ?? 0)) / 2)
      }
      const soft = chords.map((value) => value / 6)
      const said = drumsIn(heardIn([both(soft, hats)], grid))
      expect(
        said.filter((drums) => drums.includes('snare')),
        `${longest} s`,
      ).toEqual([])
    }
  })

  it('has kicks alone or hats alone over a quick line, and takes no note of it for a drum', () => {
    for (const [drum, beat, count] of [
      ['kick', onBeats, 16],
      ['hat', onEighths, 32],
    ] as const) {
      const playing = heardIn([both(quick, beat)], grid)
      expect(playing.kind, drum).toBe('line')
      expect(
        playing.notes.map(({ note }) => Math.round(note)),
        drum,
      ).toEqual([...climb, ...climb])
      expect(drumsIn(playing)).toEqual(Array.from({ length: count }, () => drum))
    }
  })

  it('takes no chord that is struck for a kick, and has those that are struck with one', () => {
    const snaresAndHats = both(onEighths, skins)
    snares.forEach((at, i) => burst(snaresAndHats, at, 0.4, 0.06, i))
    expect(drumsIn(heardIn([both(struckOver(0.01), snaresAndHats)], grid))).toEqual(
      eighths.map((at) => (on('snare', at) ? 'hat snare' : 'hat')),
    )
    const withKicks = heardIn([both(struckOver(0.02), onBeats)], grid)
    expect(withKicks.kind).toBe('chords')
    expect(drumsIn(withKicks)).toEqual(Array.from({ length: 16 }, () => 'kick'))
  })

  it('takes no electronic pluck for a kick, though each begins as the one before did', () => {
    const tune = [64, 62, 60, 57, 59, 60, 62, 64, 67, 64, 62, 60, 57, 55, 57, 60]
    const minor = tune.map((_, i) => [57, 53, 48, 55][i >> 2])
    for (const [steps, lowest, attackSec, dies] of [
      [[0], tune, 0.0005, 0.03],
      [[0, 4, 7], minor, 0.002, 0.1],
    ] as const) {
      const plucked = lowest.flatMap((note, i) =>
        steps.map((step): Tone => ({
          ...{ atSec: i / 4, endSec: i / 4 + 0.22, note: note + step, attackSec },
          ...{ partials: [1, 0.7, 0.5, 0.35, 0.25, 0.18, 0.12] },
          level: (sec) => Math.exp(-sec / dies) / steps.length,
        })),
      )
      const { kind, strokes } = heardIn([tones(4, plucked)], { ...grid, beats: 8 })
      expect({ kind, strokes }).toEqual({ kind: steps.length > 1 ? 'chords' : 'line', strokes: [] })
    }
  })

  it('takes no pluck that comes again on its note for a hat or a snare', () => {
    // It has the same partials each time, as a drum has, and these are as bright as one.
    for (const [keys, dies] of [
      [[76, 76, 79, 83, 76, 76, 81, 79, 76, 76, 79, 83, 84, 83, 79, 76], 0.05],
      [[60, 60, 67, 60, 63, 60, 60, 58, 60, 60, 67, 60, 63, 65, 63, 58], 0.08],
      [Array.from({ length: 16 }, () => 43), 0.05],
    ] as const) {
      const plucked = keys.map((note, i): Tone => ({
        ...{ atSec: i / 4, endSec: i / 4 + 0.22, note, attackSec: 0.001 },
        partials: Array.from({ length: 20 }, (_, k) => 1 / Math.sqrt(k + 1)),
        level: (sec) => Math.exp(-sec / dies),
      }))
      const { kind, strokes } = heardIn([tones(4, plucked)], { ...grid, beats: 8 })
      expect({ kind, strokes }, `from ${keys[0]}`).toEqual({ kind: 'line', strokes: [] })
    }
  })

  it('has no more strokes for a tune whose notes begin between them', () => {
    const steps = [0, 2, 4, 5, 7, 5, 4, 2]
    for (const { lowest, partials, level } of [
      { lowest: 76, partials: [1, 0.6, 0.3], level: 1.5 },
      { lowest: 81, partials: [1, 0.5, 0.2], level: 1.5 },
      { lowest: 93, partials: [1], level: 1 },
    ]) {
      const tune = tones(
        8,
        Array.from({ length: 16 }, (_, i): Tone => ({
          ...{ atSec: i / 2 + 0.125, endSec: i / 2 + 0.6, note: lowest + steps[i % 8] },
          ...{ partials, attackSec: 0.005, level: () => level },
        })),
      )
      expect(drumsIn(heardIn([both(tune, beat)], grid)), `from ${lowest}`).toEqual(struck)
    }
  })

  it('takes a low note that begins with a snare for no kick', () => {
    const over = notes.filter(({ note }) => Number(note) > 50)
    /** A snare on every beat, and nothing else that is struck. */
    const beats = eighths.filter((at) => at % 2 === 0).map((at) => at / 4)
    const bare = tones(
      8,
      beats.map((at) => skin(at, 190, 5, 0.05)),
    )
    beats.forEach((at, i) => burst(bare, at, 0.4, 0.06, i))
    const cases: [note: number, level: number, drums: Float32Array, told: string][] = [
      [36, 1.3, beat, 'hat snare'],
      [40, 1.2, beat, 'hat snare'],
      [40, 1.3, beat, 'hat snare'],
      [36, 2.2, bare, 'snare'],
    ]
    for (const [note, level, drums, told] of cases) {
      const low = snares.map((atSec): Tone => ({
        ...{ atSec, endSec: atSec + 0.9, note, partials: [1, 0.4, 0.1], attackSec: 0.005 },
        level: (sec) => level * Math.exp(-sec / 0.6),
      }))
      const { strokes } = heardIn([both(tones(8, [...over, ...low]), drums)], grid)
      const on = strokes.filter((stroke) => snares.some((at) => Math.abs(at - stroke.atSec) < 0.04))
      const said = on.map((stroke) => [...stroke.drums].sort().join(' '))
      expect(said, `${note} at ${level}`).toEqual(snares.map(() => told))
    }
  })

  it('takes the highs of a note that ring on after a hat for no open one, and has those that are', () => {
    // The highs of each note fall by 10 dB in 0.115 s, those of a shut hat in 0.03 s.
    const bright = Array.from({ length: 8 }, (_, i): Tone[] => {
      const each = { atSec: i, endSec: i + 0.9, note: climb[i] }
      const hz = 440 * 2 ** ((climb[i] - 69) / 12)
      const highs = Array.from({ length: Math.floor(16000 / hz) }, (_, k) =>
        (k + 1) * hz > 9000 ? 1 : 0,
      )
      return [
        { ...each, partials: [1, 0.6, 0.4, 0.2], level: (sec) => 1.5 * Math.exp(-sec / 0.5) },
        { ...each, partials: highs, level: (sec) => 0.06 * Math.exp(-sec / 0.1) },
      ]
    })
    const under = tones(8, bright.flat())
    for (const last of [0.025, 0.14]) {
      const hats = eighths.map((at) => ({
        ...{ atSec: at / 4, level: 0.06 },
        dies: at % 8 === 7 ? last : 0.025,
      }))
      const said = drumsIn(heardIn([both(under, kicksAndHats(8, [], hats))], grid))
      expect(said, `every eighth hat by ${last} s`).toEqual(
        eighths.map((at) => (last > 0.1 && at % 8 === 7 ? 'open hat' : 'hat')),
      )
    }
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
    const playing = heardIn([both(tune, beat)], grid)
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
