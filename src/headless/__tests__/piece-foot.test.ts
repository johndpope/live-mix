// What a foot does over a piece: when the dampers are on the strings and when
// they are off them. A beat is half a second here where nothing else is said.

import { afterEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import * as performing from '../music/performing'
import { type FootPoint } from '../piece/foot'
import { played, STRICT } from './piece-support'

vi.mock('../music/performing', { spy: true })
afterEach(() => {
  vi.restoreAllMocks()
})

/** The foot of a part `keys` that plays `play` with this pedal. */
async function footOf(
  pedal: JsonValue,
  section: JsonObject,
  more: JsonObject = {},
): Promise<readonly FootPoint[]> {
  const parts = await played({
    parts: { keys: { sound: 'tine-piano', pedal } },
    sections: { A: section },
    ...more,
  })
  return parts.keys.pedal ?? []
}

/** The changes: when the pedal comes up and goes down again. */
const changes = (foot: readonly FootPoint[]): { atSec: number; gap: number; depth: number }[] =>
  foot.flatMap(({ atSec, depth }, i) => {
    const next = foot[i + 1]
    return depth === 0 && next ? [{ atSec, gap: next.atSec - atSec, depth: next.depth }] : []
  })

const secondsOf = (foot: readonly FootPoint[]): number[] => changes(foot).map(({ atSec }) => atSec)

/** Four notes in each of so many bars. */
const quarters = (bars: number, bar = 'C3:1 E3:1 G3:1 C4:1'): JsonObject => ({
  bars,
  play: { keys: Array.from({ length: bars }, () => bar).join(' | ') },
})

describe('a change of the pedal', () => {
  it('goes up with a stroke and down again a little later, on a way that takes a tenth of a second', async () => {
    const foot = changes(await footOf('bars', quarters(4)))
    expect(foot.map(({ atSec }) => atSec)).toEqual([0, 2, 4, 6])
    for (const { gap, depth } of foot) {
      // The foot is 70 ms behind the stroke, and the dampers let go when most of its way is done.
      expect(gap).toBeCloseTo(0.07 + 0.08, 6)
      expect(depth).toBe(1)
    }
  })

  it('is the same each time where the part is strict, and strays where it is loose', async () => {
    const gapsOf = async (loose: number, seed = 1): Promise<number[]> => {
      const foot = await footOf('bars', quarters(64), { seed, feel: { ...STRICT, loose } })
      return changes(foot).map(({ gap }) => Math.round(gap * 1e6) / 1e6)
    }
    const strict = await gapsOf(0)
    expect(Math.max(...strict) - Math.min(...strict)).toBeLessThan(1e-9)

    const loose = (await gapsOf(1)).sort((a, b) => a - b)
    expect(new Set(loose.map((gap) => gap.toFixed(4))).size).toBeGreaterThan(50)
    // As often sooner as later, and never so soon that nothing is damped.
    expect(loose[32]).toBeCloseTo(strict[0], 1)
    expect(Math.abs(loose[32] - strict[0])).toBeLessThan(0.012)
    expect(loose[0]).toBeGreaterThan(0.09)
    expect(loose[63]).toBeLessThan(0.25)

    expect(await gapsOf(1)).toEqual(await gapsOf(1))
    expect(await gapsOf(1)).not.toEqual(await gapsOf(1, 2))
  })

  it('waits for the stroke that is late, and for the first of a chord', async () => {
    const late = await footOf('bars', quarters(2), { feel: { ...STRICT, late: 30 } })
    expect(secondsOf(late)).toEqual([0.03, 2.03])
    const chords = { bars: 2, play: { keys: '[C3 E3 G3]:4 | [C3 E3 G3]:4' } }
    const rolled = await footOf('bars', chords, { feel: { ...STRICT, roll: 90 } })
    expect(secondsOf(rolled)).toEqual([0, 2])
  })

  it('goes with whoever performs the part', async () => {
    vi.spyOn(performing, 'performNotes').mockImplementation((notes) =>
      notes.map((note) => ({ ...note, atSec: note.atSec + (note.beat === 4 ? 0.11 : 0.02) })),
    )
    const parts = { keys: { sound: 'tine-piano', pedal: 'bars', performing: true } }
    expect(secondsOf(await footOf('bars', quarters(2), { parts }))).toEqual([0.02, 2.11])
  })

  it('is as deep as it is said to be', async () => {
    const foot = await footOf({ change: 'bars', depth: 0.5 }, quarters(2))
    expect(changes(foot).map(({ depth }) => depth)).toEqual([0.5, 0.5])
  })

  it('stands on the beat where nothing is struck on it, as the tempo has it', async () => {
    const section = { bars: 2, tempo: [120, 60], play: { keys: 'C3:2 r:2 | r:1 C3:3' } }
    // Eight beats from 120 to 60: the fourth is where the logarithm of the tempo has it.
    const fourth = (60 / (-60 / 8)) * Math.log((120 - (60 / 8) * 4) / 120)
    expect(secondsOf(await footOf('bars', section))[1]).toBeCloseTo(fourth, 6)
  })
})

describe('how often it is changed', () => {
  it.each<[JsonValue, number[]]>([
    ['bars', [0, 2, 4, 6]],
    ['beats', Array.from({ length: 16 }, (_, beat) => beat / 2)],
    [1.5, Array.from({ length: 11 }, (_, i) => i * 0.75)],
    [8, [0, 4]],
  ])('%j', async (pedal, seconds) => {
    expect(secondsOf(await footOf(pedal, quarters(4)))).toEqual(seconds)
  })

  it('is not down before it is up again where that is too often for a foot', async () => {
    // A tenth of a second from each to the next.
    const quick = { ...quarters(1), tempo: 300 }
    const foot = await footOf(0.5, quick)
    expect(foot.slice(0, 2).map(({ depth }) => depth)).toEqual([0, 1])
    expect(foot[1].atSec).toBeCloseTo(0.7 + 0.15, 6)
    expect(foot).toHaveLength(2)
    expect(await footOf(0.5, quick, { loop: true })).toEqual([{ atSec: 0, depth: 0 }])
  })

  it('begins anew with each section', async () => {
    const sections = { A: { ...quarters(1), meter: '3/4', play: { keys: 'C3:1 E3:1 G3:1' } } }
    const foot = await footOf(2, {}, { sections, form: 'A A' })
    expect(secondsOf(foot)).toEqual([0, 1, 1.5, 2.5])
  })
})

describe('a pedal that is changed with the chords', () => {
  const over = async (chords: string, play: JsonValue, bars: number): Promise<number[]> =>
    secondsOf(await footOf('chords', { bars, chords, play: { keys: play } })).map((sec) => sec * 2)

  it('is changed at each of them', async () => {
    const bars = 'C3:1 E3:1 G3:1 C4:1 | F3:1 A3:1 G3:1 B3:1 | C3:1 E3:1 G3:1 C4:1'
    expect(await over('| C | F G | C |', bars, 3)).toEqual([0, 4, 6, 8])
  })

  it('is changed at least once every two bars, on a bar line', async () => {
    const bar = 'C3:1 E3:1 G3:1 C4:1'
    const beats = await over(
      '| C | % | % | % | % | F |',
      Array.from({ length: 6 }, () => bar).join(' | '),
      6,
    )
    expect(beats).toEqual([0, 8, 16, 20])
  })

  it('is changed on a bar line for a chord that stands long from the middle of a bar on', async () => {
    const bar = 'C3:1 E3:1 G3:1 C4:1'
    const play = Array.from({ length: 6 }, () => bar).join(' | ')
    // The last bar line that is no more than two bars after the sixth beat is on the twelfth.
    expect(await over('| C | F G | % | % | % | % |', play, 6)).toEqual([0, 4, 6, 12, 20])
  })

  it('is changed where a section begins, also where its part does not yet play', async () => {
    const sections = {
      A: { bars: 1, play: { keys: '[C3 E3 G3]:4' } },
      B: { bars: 2, play: { keys: 'r | [F3 A3 C4]:4' } },
    }
    const foot = await footOf('chords', {}, { sections, form: 'A B' })
    expect(foot.slice(2, 4)).toEqual([
      { atSec: 2, depth: 0 },
      { atSec: 4.15, depth: 1 },
    ])
  })

  it('is never changed twice within half a second, and then for the chord that stands longer', async () => {
    const quick = { tempo: 200, chords: '| C F G Am | Dm |', bars: 2 }
    const play = { keys: 'C3:1 F3:1 G3:1 A3:1 | D3:4' }
    const foot = secondsOf(await footOf('chords', { ...quick, play }))
    foot.slice(1).forEach((sec, i) => {
      expect(sec - foot[i]).toBeGreaterThanOrEqual(0.5)
    })
    // The fifth chord is there for a bar, and the ones before it for a beat of 0.3 s each.
    expect(foot).toContain(1.2)
    // A chord of 0.3 s goes by under the pedal of the one before, and the one after it is clean.
    const passing = { tempo: 200, chords: '| C | G:1 Am:3 |', bars: 2 }
    const over = { keys: '[C3 E3 G3]:4 | [B2 D3 G3]:1 [A2 C3 E3]:3' }
    expect(secondsOf(await footOf('chords', { ...passing, play: over }))).toEqual([0, 1.5])
  })

  it('is changed at each of a row as soon as half a second lies between them', async () => {
    const play = { keys: 'C3:1 F3:1 G3:1 A3:1 | D3:4' }
    const changedAt = async (beatSec: number): Promise<number> => {
      const section = { tempo: 60 / beatSec, chords: '| C F G Am | Dm |', bars: 2, play }
      return secondsOf(await footOf('chords', section)).length
    }
    expect(await changedAt(0.51)).toBe(5)
    expect(await changedAt(0.49)).toBeLessThan(5)
  })

  it('goes by the beats in that and not by the strokes, which are never quite on them', async () => {
    // Half a second from each to the next, but for some that come 20 ms sooner or later.
    const bars = (bar: string): string => Array.from({ length: 4 }, () => bar).join(' | ')
    const play = { keys: bars('C3:1 F3:1 G3:1 A3:1') }
    const section = { tempo: 120, bars: 4, chords: bars('C F G Am'), play }
    const footAt = async (more: JsonObject): Promise<readonly FootPoint[]> =>
      footOf('chords', section, { feel: { ...STRICT, loose: 1 }, ...more })
    expect(changes(await footAt({}))).toHaveLength(16)
    expect(changes(await footAt({ loop: true }))).toHaveLength(16)
  })

  it('stays down where the same chord stands again and nothing is struck in it', async () => {
    const chord = '[C3 E3 G3]:4'
    const footOver = (chords: string, keys: string, hold = 1): Promise<readonly FootPoint[]> =>
      footOf('chords', {
        ...{ bars: B(keys), ...(chords && { chords }) },
        play: { keys: { notes: keys, hold } },
      })
    const rings = [
      { atSec: 0, depth: 0 },
      { atSec: expect.closeTo(0.15, 6), depth: 1 },
    ]
    expect(await footOver('C | C | C', `${chord} | r | r`)).toEqual(rings)
    // It is no other where the fingers are a little late.
    expect(await footOver('C | C | C', `${chord} | r | r`, 1.02)).toEqual(rings)
    // Nor is it changed there for how long it stands.
    expect(await footOver('C | % | % | % | %', `${chord} | r | r | r | r`)).toEqual(rings)
    expect(await footOver('', `${chord} | r | r | r | r`)).toEqual(rings)
    // Another chord ends what rang, though nothing is struck in it.
    expect((await footOver('C | C | F | F', `${chord} | r | r | r`)).slice(2)).toEqual([
      { atSec: 4, depth: 0 },
    ])
    // What is struck in it begins anew, as at any chord.
    expect(secondsOf(await footOver('C | C | C', `${chord} | r:2 C3:2 | r`))).toEqual([0, 2])
  })

  it('takes no change from a chord for one that is the same', async () => {
    const at = async (chords: string, keys: string): Promise<number[]> =>
      secondsOf(await footOf('chords', { bars: 2, tempo: 200, chords, play: { keys } }))
    const [C, F, G] = ['[C3 E3 G3]', '[C3 F3 A3]', '[B2 D3 G3]']
    // A beat is 0.3 s. It is changed for the first of two that are the same.
    expect(await at('C | G:1 G:3', `${C}:4 | ${G}:1 ${G}:3`)).toEqual([0, 1.2])
    // Two that nobody named are not taken for the same, so it is changed for the later one.
    const heard = { bars: 2, tempo: 200, play: { keys: `${C}:4 | ${F}:1 ${G}:3` } }
    expect(secondsOf(await footOf('chords', heard))).toEqual([0, 1.5])
    // And for the one that stands longer, however often that is written.
    const quick = await at('C | F:1 G:1 G:1 G:1', `${C}:4 | ${F}:1 ${G}:1 ${G}:1 ${G}:1`)
    expect(quick.slice(0, 2)).toEqual([0, 1.5])
  })

  const B = (text: string): number => text.split('|').length
  it.each<[string, string, number[]]>([
    ['chords in blocks', '[C3 E3 G3]:2 [A2 C3 E3]:2 | [F2 A2 C3]:4', [0, 2, 4]],
    ['one chord over and over', '[C3 E3 G3]:1 [C3 E3 G3]:1 [C3 E3 G3]:2 | [C3 E3 G3]:4', [0]],
    [
      'broken chords that turn in the middle of a bar',
      'C3:0.5 G3:0.5 E3:0.5 G3:0.5 B2:0.5 G3:0.5 D3:0.5 G3:0.5 | A2:0.5 E3:0.5 C3:0.5 E3:0.5 A2:0.5 E3:0.5 C3:0.5 E3:0.5',
      [0, 2, 4],
    ],
    [
      'one chord that goes up to its ninth',
      'C2:0.5 G2:0.5 E3:0.5 B3:0.5 D4:0.5 G4:0.5 E4:0.5 B3:0.5 | F2:0.5 C3:0.5 A3:0.5 E4:0.5 G4:0.5 C5:0.5 A4:0.5 E4:0.5',
      [0, 4],
    ],
    [
      'one chord that comes down',
      'C5:0.5 G4:0.5 E4:0.5 C4:0.5 G3:0.5 E3:0.5 C3:0.5 G2:0.5 | A4:0.5 F4:0.5 C4:0.5 A3:0.5 F3:0.5 C3:0.5 A2:0.5 F2:0.5',
      [0, 4],
    ],
    [
      'a low tone and its chord after it',
      'C2:1 [E3 G3]:1 [E3 G3]:2 | F2:1 [A3 C4]:1 [A3 C4]:2',
      [0, 4],
    ],
    [
      'a tune over broken chords',
      '[C3 E5]:0.5 G3:0.5 [E3 F5]:0.5 G3:0.5 [C3 D5]:0.5 G3:0.5 [E3 A5]:0.5 G3:0.5 | [F2 A5]:0.5 C3:0.5 [A2 G5]:0.5 C3:0.5 [F2 B5]:0.5 C3:0.5 [A2 C6]:0.5 C3:0.5',
      [0, 4],
    ],
  ])('is changed where what it plays changes, with no chords written: %s', async (_, keys, at) => {
    const foot = await footOf('chords', { bars: B(keys), play: { keys } })
    expect(secondsOf(foot).map((sec) => sec * 2)).toEqual(at)
  })
})

describe('a pedal that is down', () => {
  it('never comes up', async () => {
    expect(await footOf('down', quarters(8))).toEqual([{ atSec: 0, depth: 1 }])
  })

  it('is changed where a section with it follows another', async () => {
    const sections = {
      A: { ...quarters(2), pedal: { keys: 'bars' } },
      B: quarters(2),
    }
    const foot = await footOf('down', {}, { sections, form: 'A B B' })
    expect(secondsOf(foot)).toEqual([0, 2, 4])
  })
})

describe('a pedal set by hand', () => {
  it('is changed at each beat it names', async () => {
    const foot = changes(await footOf([0, 4, 6], quarters(2)))
    expect(foot.map(({ atSec }) => atSec)).toEqual([0, 2, 3])
    expect(foot.every(({ gap }) => gap > 0.07 && gap <= 0.17)).toBe(true)
  })

  it('is changed at them also where the part rests', async () => {
    const section = { bars: 3, play: { keys: 'C3:1 r:3 | r | C3:4' } }
    const downIn = async (pedal: JsonValue): Promise<number[]> =>
      (await footOf(pedal, section)).flatMap(({ atSec, depth }) =>
        depth > 0 ? [Math.floor(atSec / 2)] : [],
      )
    expect(await downIn([0, 4, 8])).toEqual([0, 1, 2])
    expect(await downIn('bars')).toEqual([0, 2])
  })

  it('leaves out what is past the end of a section, and not what is on it', async () => {
    expect(secondsOf(await footOf([0, 4, 8, 12], quarters(2)))).toEqual([0, 2, 4])
  })

  it('goes on in time where a stroke comes before what is marked before it', async () => {
    const marks = [
      [0, 1],
      [3.9, 0],
      [3.95, 0.5],
      [4, 1],
    ]
    const foot = await footOf(marks, quarters(2), { feel: { ...STRICT, late: -60 } })
    // The fourth beat is struck at 1.94 s.
    expect(foot.slice(0, 3)).toEqual([
      { atSec: 0, depth: 1 },
      { atSec: 1.95, depth: 0 },
      { atSec: 1.975, depth: 1 },
    ])
  })

  it('goes where it is put, at once, and stays until the next', async () => {
    const marks = [
      [0, 1],
      [3.5, 0],
      [4, 0.5],
    ]
    const foot = await footOf(marks, quarters(2))
    expect(foot.slice(0, 3)).toEqual([
      { atSec: 0, depth: 1 },
      { atSec: 1.75, depth: 0 },
      { atSec: 2, depth: 0.5 },
    ])
  })

  it('lifts and goes down again where a mark says "change"', async () => {
    const marks = [
      [0, 0.5],
      [4, 'change'],
    ]
    const foot = await footOf(marks, quarters(2))
    expect(foot.slice(0, 2)).toEqual([
      { atSec: 0, depth: 0.5 },
      { atSec: 2, depth: 0 },
    ])
    expect(foot[2].depth).toBe(0.5)
    expect(foot[2].atSec).toBeGreaterThan(2.07)
  })

  it('stays as it was in the section before until its first mark', async () => {
    const sections = {
      A: { ...quarters(1), pedal: { keys: [[0, 1]] } },
      B: { ...quarters(1), pedal: { keys: [[2, 0]] } },
    }
    const foot = await footOf('off', {}, { sections, form: 'A B' })
    expect(foot).toEqual([
      { atSec: 0, depth: 1 },
      { atSec: 3, depth: 0 },
    ])
  })

  it('is up until a first mark that puts it down, whatever came before', async () => {
    const marks = [
      [4, 1],
      [6, 0],
    ]
    const [up, down, upAgain] = [
      { atSec: 2, depth: 0 },
      { atSec: 4, depth: 1 },
      { atSec: 5, depth: 0 },
    ]
    const sections = {
      A: { ...quarters(1), pedal: { keys: 'down' } },
      B: { ...quarters(2), pedal: { keys: marks } },
    }
    const after = await footOf('off', {}, { sections, form: 'A B' })
    expect(after).toEqual([{ atSec: 0, depth: 1 }, up, down, upAgain])
    // It is what it is where nothing came before, and in each round of a loop.
    expect(await footOf(marks, quarters(2))).toEqual([
      { atSec: 2, depth: 1 },
      { atSec: 3, depth: 0 },
    ])
    expect(await footOf([[2, 1]], quarters(1), { loop: true })).toEqual([
      { atSec: 0, depth: 0 },
      { atSec: 1, depth: 1 },
    ])
  })
})

describe('where there is no pedal', () => {
  it('has no foot', async () => {
    expect(await footOf('off', quarters(2))).toEqual([])
  })

  it('comes up at the first stroke of a section without one, which is as it comes', async () => {
    const sections = { A: { ...quarters(1), pedal: { keys: 'down' } }, B: quarters(1) }
    const feel = { ...STRICT, late: 20 }
    const foot = await footOf('off', {}, { sections, form: 'A B A', feel })
    expect(foot.slice(0, 3)).toEqual([
      { atSec: 0.02, depth: 1 },
      { atSec: 2.02, depth: 0, idle: true },
      { atSec: 4.02, depth: 0 },
    ])
  })

  it('is as it comes to the end where the last section has none', async () => {
    const sections = { A: { ...quarters(1), pedal: { keys: 'down' } }, B: quarters(1) }
    expect(await footOf('off', {}, { sections, form: 'A B' })).toEqual([
      { atSec: 0, depth: 1 },
      { atSec: 2, depth: 0, idle: true },
    ])
  })

  it('takes the foot off while the part rests', async () => {
    const section = { bars: 6, play: { keys: 'C3:4 | C3:4 | r | r | r | C3:4' } }
    const foot = await footOf('bars', section)
    expect(foot.filter(({ depth }) => depth > 0).map(({ atSec }) => Math.floor(atSec))).toEqual([
      0, 2, 10,
    ])
  })
})

describe('both ends of a piece', () => {
  it('leaves the foot down for the last that is struck, unless its part rests after that', async () => {
    expect((await footOf('bars', quarters(2))).at(-1)).toEqual({ atSec: 2.15, depth: 1 })
    const rests = await footOf('bars', { bars: 3, play: { keys: 'C3:4 | C3:4 | r' } })
    expect(rests.at(-1)).toEqual({ atSec: 4, depth: 0 })
  })

  it('begins with a change on a pickup', async () => {
    const section = { bars: 1, pickup: 1, play: { keys: 'G3:1 | C3:1 E3:1 G3:1 C4:1' } }
    expect(secondsOf(await footOf('bars', section))).toEqual([0, 0.5])
  })

  it('goes round with a piece that loops', async () => {
    const foot = await footOf('bars', quarters(2), { loop: true })
    expect(secondsOf(foot)).toEqual([0, 2])
    expect(foot.at(-1)?.depth).toBe(1)
  })

  it('goes with a stroke that is so late that it is heard at the start of the next round', async () => {
    const play = { keys: 'C3:1 E3:1 G3:1 C4:1 | C3:1 E3:1 G3:1 C4:0.9 G2:0.1' }
    const feel = { ...STRICT, late: 60 }
    const foot = await footOf([4, 7.9], { bars: 2, play }, { loop: true, feel })
    expect(foot.map(({ depth }) => depth)).toEqual([1, 0, 1, 0, 1])
    // It is written at 3.95 s of four.
    const at = [0, 0.01, 0.16, 2.06, 2.21]
    foot.forEach(({ atSec }, i) => expect(atSec).toBeCloseTo(at[i], 6))
  })

  it('is down from the start of a loop to its end where it never comes up', async () => {
    expect(await footOf('down', quarters(2), { loop: true })).toEqual([{ atSec: 0, depth: 1 }])
  })

  it('goes on over the end of a loop as it was', async () => {
    const marks = [
      [2, 0],
      [6, 0.5],
    ]
    expect(await footOf(marks, quarters(2), { loop: true })).toEqual([
      { atSec: 0, depth: 0.5 },
      { atSec: 1, depth: 0 },
      { atSec: 3, depth: 0.5 },
    ])
  })
})
