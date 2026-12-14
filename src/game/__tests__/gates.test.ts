import { describe, expect, it } from 'vitest'

import { createGates, type Cue, type Gates } from '../gates'

/** Lets `count` sounds of as many names in, all at time 0, and gives their voices. */
function fill(gates: Gates, count: number, how: (index: number) => Partial<Cue> = () => ({})) {
  return Array.from({ length: count }, (_, index) => {
    const answer = gates.ask({ name: `sound ${index}`, ...how(index) }, 0)
    if (!answer.play) throw new Error(`sound ${index} was dropped: ${answer.why}`)
    return answer.voice
  })
}

describe('the gap from one to the next', () => {
  it('lets the first one through, and the next when the gap is over', () => {
    const gates = createGates()
    const step = { name: 'step', gap: 0.2 }
    // Added up in binary, 0.1 and 0.2 are a hair more than 0.3.
    expect(gates.ask(step, 0.1)).toMatchObject({ play: true })
    expect(gates.ask(step, 0.2)).toEqual({ play: false, why: 'gap' })
    expect(gates.ask(step, 0.299)).toEqual({ play: false, why: 'gap' })
    expect(gates.ask(step, 0.3)).toMatchObject({ play: true })
  })

  it('counts from the last one that played, not from the last one that asked', () => {
    const gates = createGates()
    const answers = [0, 0.2, 0.4, 0.6, 0.8, 1].map(
      (at) => gates.ask({ name: 'step', gap: 0.5 }, at).play,
    )
    expect(answers).toEqual([true, false, false, true, false, false])
  })

  it('is a twentieth of a second where nothing is said of it', () => {
    const gates = createGates()
    expect(gates.ask({ name: 'tap' }, 1).play).toBe(true)
    expect(gates.ask({ name: 'tap' }, 1.04)).toEqual({ play: false, why: 'gap' })
    expect(gates.ask({ name: 'tap' }, 1.05).play).toBe(true)
  })

  it('is kept for each thing by itself, and for each name', () => {
    const gates = createGates()
    expect(gates.ask({ name: 'step', id: 'ada', gap: 1 }, 0).play).toBe(true)
    expect(gates.ask({ name: 'step', id: 'ben', gap: 1 }, 0).play).toBe(true)
    expect(gates.ask({ name: 'step', gap: 1 }, 0).play).toBe(true)
    expect(gates.ask({ name: 'door', id: 'ada', gap: 1 }, 0).play).toBe(true)
    expect(gates.ask({ name: 'step', id: 'ada', gap: 1 }, 0.5)).toEqual({ play: false, why: 'gap' })
  })

  it('is kept while a thousand other things make themselves heard', () => {
    const gates = createGates()
    gates.ask({ name: 'bell', gap: 60 }, 0)
    for (let count = 0; count < 1000; count += 1) {
      expect(gates.ask({ name: 'step', id: `${count}` }, count / 100).play).toBe(true)
    }
    expect(gates.ask({ name: 'bell', gap: 60 }, 59)).toEqual({ play: false, why: 'gap' })
    expect(gates.ask({ name: 'bell', gap: 60 }, 60).play).toBe(true)
  })

  it('is forgotten when the game begins again', () => {
    const gates = createGates()
    gates.ask({ name: 'step', gap: 30 }, 100)
    gates.reset()
    // A game that was loaded may count its time from the start again.
    expect(gates.ask({ name: 'step', gap: 30 }, 2).play).toBe(true)
  })
})

describe('how many of one sound there can be', () => {
  it('puts one more in the place of the quietest of its own', () => {
    const gates = createGates()
    const play = (level: number, at: number) =>
      gates.ask({ name: 'coin', gap: 0, voices: 3, level }, at)
    expect([play(-2, 0), play(-9, 1), play(-4, 2)]).toEqual([
      { play: true, voice: 1 },
      { play: true, voice: 2 },
      { play: true, voice: 3 },
    ])
    expect(play(-6, 3)).toEqual({ play: true, voice: 4, instead: 2 })
    // The one at -9 is gone, so the quietest is now the one at -6.
    expect(play(0, 4)).toEqual({ play: true, voice: 5, instead: 4 })
  })

  it('drops one that is quieter than all of its own', () => {
    const gates = createGates()
    gates.ask({ name: 'coin', gap: 0, voices: 2, level: -3 }, 0)
    gates.ask({ name: 'coin', gap: 0, voices: 2, level: -6 }, 0)
    expect(gates.ask({ name: 'coin', gap: 5, voices: 2, level: -7 }, 1)).toEqual({
      play: false,
      why: 'voices',
    })
    // It did not play, so the one after it waits for no gap.
    expect(gates.ask({ name: 'coin', gap: 5, voices: 2, level: -6 }, 1).play).toBe(true)
  })

  it('is four where nothing is said of it, and the oldest goes where all are as loud', () => {
    const gates = createGates()
    const answers = [0, 1, 2, 3, 4].map((at) => gates.ask({ name: 'coin' }, at))
    expect(answers.slice(0, 4).every((answer) => answer.play && answer.instead === undefined)).toBe(
      true,
    )
    expect(answers[4]).toEqual({ play: true, voice: 5, instead: 1 })
  })

  it('makes room when one has ended', () => {
    const gates = createGates()
    gates.ask({ name: 'coin', voices: 1 }, 0)
    gates.ended(1)
    expect(gates.ask({ name: 'coin', voices: 1 }, 1)).toEqual({ play: true, voice: 2 })
  })

  it('lets one that is held take a place only where it is clearly louder', () => {
    const gates = createGates()
    const torch = (id: string, level: number, at: number) =>
      gates.ask({ name: 'torch', id, gap: 0, voices: 2, level, held: true }, at)
    torch('a', -10, 0)
    torch('b', -6, 0)
    // It asks with every word of it. As loud as the one it would replace, it would be replaced in
    // turn.
    expect(torch('c', -10, 1)).toEqual({ play: false, why: 'voices' })
    expect(torch('c', -7.1, 2)).toEqual({ play: false, why: 'voices' })
    expect(torch('c', -7, 3)).toEqual({ play: true, voice: 3, instead: 1 })
  })

  it('goes by how loud one is now, for one that came nearer while it sounded', () => {
    const gates = createGates()
    gates.ask({ name: 'cart', gap: 0, voices: 2, level: -12 }, 0)
    gates.ask({ name: 'cart', gap: 0, voices: 2, level: -5 }, 0)
    gates.level(1, 0)
    expect(gates.ask({ name: 'cart', gap: 0, voices: 2, level: -3 }, 1)).toMatchObject({
      instead: 2,
    })
  })
})

describe('when thirty-two sound at once', () => {
  it('puts one that matters more in the place of the one that matters least', () => {
    const gates = createGates()
    const voices = fill(gates, 32, (index) => ({ priority: index === 20 ? 3 : 5 }))
    expect(gates.ask({ name: 'alarm', priority: 8 }, 1)).toEqual({
      play: true,
      voice: 33,
      instead: voices[20],
    })
  })

  it('drops one that matters less than all of them, and says so', () => {
    const gates = createGates()
    fill(gates, 32)
    expect(gates.ask({ name: 'leaf', priority: 4, level: 12 }, 1)).toEqual({
      play: false,
      why: 'priority',
    })
  })

  it('takes one that says nothing of how much it matters for a five', () => {
    const plays = (priority: number) => {
      const gates = createGates()
      fill(gates, 32)
      // It is quieter than all of them, so it plays only where it matters more.
      return gates.ask({ name: 'leaf', priority, level: -20 }, 1).play
    }
    expect([4, 5, 6].map(plays)).toEqual([false, false, true])
  })

  it('lets the quietest of those that matter least go', () => {
    const gates = createGates()
    const voices = fill(gates, 32, (index) => ({
      priority: index < 10 ? 2 : 5,
      // The quietest of all matters more, and stays.
      level: index === 4 ? -10 : index === 15 ? -30 : 0,
    }))
    expect(gates.ask({ name: 'alarm', priority: 8 }, 1)).toMatchObject({ instead: voices[4] })
  })

  it('goes by how loud it is among those that matter as much', () => {
    const gates = createGates()
    const voices = fill(gates, 32, (index) => (index === 7 ? { level: -8 } : {}))
    expect(gates.ask({ name: 'leaf', level: -9 }, 1)).toEqual({ play: false, why: 'priority' })
    expect(gates.ask({ name: 'leaf', level: -8 }, 1)).toMatchObject({ instead: voices[7] })
  })

  it('never lets more than that sound, whatever asks', () => {
    const gates = createGates()
    const sounding = new Set<number>()
    for (let count = 0; count < 500; count += 1) {
      const answer = gates.ask(
        { name: `sound ${count % 90}`, priority: count % 11, level: -(count % 17) },
        count / 10,
      )
      if (!answer.play) continue
      if (answer.instead !== undefined) sounding.delete(answer.instead)
      sounding.add(answer.voice)
      expect(sounding.size).toBeLessThanOrEqual(32)
    }
    expect(sounding.size).toBe(32)
  })

  it('still counts what sounds when the game begins again', () => {
    const gates = createGates()
    const voices = fill(gates, 32)
    gates.reset()
    expect(gates.ask({ name: 'leaf', priority: 1 }, 0)).toEqual({ play: false, why: 'priority' })
    gates.ended(voices[0])
    expect(gates.ask({ name: 'leaf', priority: 1 }, 0)).toEqual({ play: true, voice: 33 })
  })
})
