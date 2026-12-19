import { describe, expect, it } from 'vitest'

import { createLineup, type Lineup } from '../layers'
import { type BankLayer } from '../types'

const DRUMS: Record<string, BankLayer> = { drums: { when: { danger: 0.6 } } }

/** Asks at phrases of eight seconds, one for each reading of `danger`, and gives who is in each. */
function through(lineup: Lineup, danger: readonly number[], from = 0): string[][] {
  return danger.map((value, index) => [
    ...lineup.phrase((from + index) * 8, { danger: value }).layers,
  ])
}

describe('a layer that a dial brings in', () => {
  it('comes in at the phrase after its dial passed the mark, and leaves at the one after it fell', () => {
    const lineup = createLineup('cave', DRUMS, 1)
    expect(lineup.phrase(0, { danger: 0.2 })).toEqual({ layers: new Set(), came: [], left: [] })
    expect(lineup.phrase(8, { danger: 0.6 })).toEqual({
      layers: new Set(['drums']),
      came: ['drums'],
      left: [],
    })
    // Under the mark by less than the margin of a twentieth: it stays.
    expect(lineup.phrase(16, { danger: 0.56 })).toEqual({
      layers: new Set(['drums']),
      came: [],
      left: [],
    })
    expect(lineup.phrase(24, { danger: 0.54 })).toEqual({
      layers: new Set(),
      came: [],
      left: ['drums'],
    })
  })

  it('stays for as long as it is wanted, and comes back as soon as it is', () => {
    const lineup = createLineup('cave', DRUMS, 1)
    expect(through(lineup, Array<number>(20).fill(0.8))).toEqual(
      Array<string[]>(20).fill(['drums']),
    )
    expect(through(lineup, [0, 0.8, 0, 0.8], 20)).toEqual([[], ['drums'], [], ['drums']])
  })

  it('does not come and go with a dial that trembles on the mark', () => {
    const lineup = createLineup('cave', DRUMS, 1)
    const under = [0.59, 0.57, 0.595, 0.56]
    expect(through(lineup, under).flat()).toEqual([])
    const around = [0.61, 0.58, 0.6, 0.555, 0.62, 0.57]
    expect(through(lineup, around, 4)).toEqual(Array<string[]>(6).fill(['drums']))
  })

  it('leaves when its dial is down, however near to that its mark is', () => {
    const lineup = createLineup('cave', { drops: { when: { danger: 0.02 } } }, 1)
    expect(through(lineup, [0, 0.5, 0.02, 0, 0])).toEqual([[], ['drops'], ['drops'], [], []])
  })

  it('is there from the first phrase on where it asks for nothing', () => {
    const lineup = createLineup('cave', { bass: {} }, 1)
    expect(through(lineup, [0, 0, 0])).toEqual([['bass'], ['bass'], ['bass']])
  })
})

describe('a phrase', () => {
  it('is decided once, however often it is asked about', () => {
    const lineup = createLineup('cave', DRUMS, 1)
    lineup.phrase(8, { danger: 0.1 })
    // The dial passes its mark while the phrase that was decided has not begun yet.
    const again = lineup.phrase(8, { danger: 0.9 })
    expect(again).toEqual({ layers: new Set(), came: [], left: [] })
    expect(lineup.phrase(16, { danger: 0.9 }).came).toEqual(['drums'])
    expect(lineup.phrase(16, { danger: 0.9 })).toEqual({
      layers: new Set(['drums']),
      came: [],
      left: [],
    })
  })

  it('brings two new layers at most', () => {
    const when = { danger: 0.5 }
    const layers = { a: { when }, b: { when }, c: { when }, d: { when }, e: { when } }
    const lineup = createLineup('cave', layers, 1)
    const came = [0, 8, 16, 24].map((at) => lineup.phrase(at, { danger: 1 }).came.length)
    expect(came).toEqual([2, 2, 1, 0])
    // They all leave together: only coming in is done by twos.
    expect(lineup.phrase(32, { danger: 0 }).left).toHaveLength(5)
  })

  it('brings first whoever has been away longest', () => {
    const layers: Record<string, BankLayer> = {
      a: { when: { one: 0.5 } },
      b: { when: { two: 0.5 } },
      c: { when: { three: 0.5 } },
    }
    const lineup = createLineup('cave', layers, 1)
    const all = { one: 1, two: 1, three: 1 }
    expect(lineup.phrase(0, { one: 1, two: 1, three: 0 }).came).toEqual(['a', 'b'])
    expect(lineup.phrase(8, { one: 1, two: 0, three: 0 }).left).toEqual(['b'])
    expect(lineup.phrase(16, { one: 0, two: 0, three: 0 }).left).toEqual(['a'])
    // c was never there, b left before a did.
    expect(lineup.phrase(24, all).came).toEqual(['c', 'b'])
    expect(lineup.phrase(32, all).came).toEqual(['a'])
  })

  it('brings what the game asks for before what is left to chance', () => {
    const layers = { bells: { chance: 0.999 }, harp: { chance: 0.999 }, ...DRUMS }
    const lineup = createLineup('cave', layers, 1)
    expect(lineup.phrase(0, { danger: 0.8 }).came).toEqual(['drums', 'bells'])
    expect(lineup.phrase(8, { danger: 0.8 }).came).toEqual(['harp'])
  })

  it('that is shorter than a swell changes nothing in the middle of it', () => {
    const lineup = createLineup('cave', DRUMS, 1)
    const at = (seconds: number, danger: number) => [...lineup.phrase(seconds, { danger }).layers]
    expect(at(0, 0)).toEqual([])
    expect(at(0.5, 1)).toEqual(['drums'])
    // It takes a second and a half to come in, so at 1.5 s it is still on its way.
    expect(at(1.5, 0)).toEqual(['drums'])
    expect(at(2.5, 0)).toEqual([])
    expect(at(3.5, 1)).toEqual([])
    expect(at(4.5, 1)).toEqual(['drums'])
  })

  it('leaves a layer alone that has a longer swell of its own, until that is over', () => {
    const drums = { ...DRUMS.drums, swell: 4 }
    const lineup = createLineup('cave', { drums }, 1)
    const at = (seconds: number, danger: number) => [...lineup.phrase(seconds, { danger }).layers]
    expect([at(0, 1), at(3, 0), at(5, 0)]).toEqual([['drums'], ['drums'], []])
    // It goes as fast as any other.
    expect(at(7, 1)).toEqual(['drums'])
  })
})

describe('a layer that is left to chance', () => {
  /** Whether it is in, phrase by phrase. */
  const heard = (chance: number, seed: number, phrases = 600, music = 'cave', name = 'bells') => {
    const lineup = createLineup(music, { [name]: { chance } }, seed)
    return Array.from({ length: phrases }, (_, index) =>
      lineup.phrase(index * 8, {}).layers.has(name),
    )
  }

  /**
   * How many phrases it is in or out in one go, without the first and the last,
   * which are cut off.
   */
  const runs = (phrases: readonly boolean[]) => {
    const all: { in: boolean; phrases: number }[] = []
    for (const here of phrases) {
      const last = all.at(-1)
      if (last?.in === here) last.phrases += 1
      else all.push({ in: here, phrases: 1 })
    }
    const whole = all.slice(1, -1)
    return {
      stays: whole.filter((run) => run.in).map((run) => run.phrases),
      away: whole.filter((run) => !run.in).map((run) => run.phrases),
    }
  }

  it('stays two to four phrases, and then stays away two at least', () => {
    const { stays, away } = runs(heard(0.6, 3))
    expect(new Set(stays)).toEqual(new Set([2, 3, 4]))
    expect(Math.min(...away)).toBe(2)
    expect(Math.max(...away)).toBeGreaterThan(2)
  })

  it('comes in as often as its chance says, of the phrases it could come in at', () => {
    const { away } = runs(heard(0.25, 5, 4000))
    // Of each time away two phrases are set. In every one after those it could have come, and in
    // the next it did.
    const asked = away.reduce((sum, phrases) => sum + phrases - 2 + 1, 0)
    expect(away.length / asked).toBeGreaterThan(0.2)
    expect(away.length / asked).toBeLessThan(0.3)
  })

  it('never comes at a chance of none', () => {
    expect(heard(0, 1).some(Boolean)).toBe(false)
  })

  it('leaves before its time when it is no longer wanted', () => {
    const lineup = createLineup('cave', { bells: { chance: 0.9, when: { night: 0.5 } } }, 1)
    let at = 0
    const phrase = (night: number) => lineup.phrase((at += 8), { night })
    for (let count = 0; count < 40; count += 1) {
      while (!phrase(1).layers.has('bells'));
      // It came in at this phrase, and no visit is shorter than two.
      expect(phrase(0).left).toEqual(['bells'])
    }
  })

  it('is drawn the same with the same seed, and otherwise with another', () => {
    expect(heard(0.5, 11, 100)).toEqual(heard(0.5, 11, 100))
    expect(heard(0.5, 11, 100)).not.toEqual(heard(0.5, 12, 100))
    // When it comes and how long it stays are two draws, and both go by the seed.
    const seeds = Array.from({ length: 20 }, (_, seed) => seed)
    const comes = seeds.map((seed) => heard(0.5, seed, 20).indexOf(true))
    expect(new Set(comes).size).toBeGreaterThan(1)
    // As good as certain, it comes with the first phrase whatever the seed.
    const stays = seeds.map((seed) => heard(0.999, seed, 20).indexOf(false))
    expect(new Set(stays)).toEqual(new Set([2, 3, 4]))
  })

  it('comes by itself, and not whenever another does that is as likely', () => {
    const first = (music: string, name: string) =>
      Array.from({ length: 20 }, (_, seed) => heard(0.3, seed, 40, music, name).indexOf(true))
    expect(first('cave', 'harp')).not.toEqual(first('cave', 'bells'))
    expect(first('shore', 'bells')).not.toEqual(first('cave', 'bells'))
  })
})

describe('music that ended and begins again', () => {
  it('begins with none of its layers, and they come in as they did', () => {
    const lineup = createLineup('cave', DRUMS, 1)
    // A phrase is asked about before it begins. This one never does.
    lineup.phrase(16, { danger: 1 })
    lineup.clear()
    expect([...lineup.layers]).toEqual([])
    expect(lineup.phrase(15, { danger: 1 })).toEqual({
      layers: new Set(['drums']),
      came: ['drums'],
      left: [],
    })
  })

  it('has a visitor that was there stay away for its two phrases', () => {
    const lineup = createLineup('cave', { bells: { chance: 0.999 } }, 1)
    const bells = (at: number) => lineup.phrase(at, {}).layers.has('bells')
    expect(bells(0)).toBe(true)
    lineup.clear()
    expect([8, 16].map(bells)).toEqual([false, true])
  })
})
