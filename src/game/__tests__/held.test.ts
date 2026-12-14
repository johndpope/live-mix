import { describe, expect, it } from 'vitest'

import { createGates } from '../gates'
import { createHeld } from '../held'

describe('a sound that is held', () => {
  it('begins with the first word of it and follows the ones after', () => {
    const held = createHeld()
    expect(held.hold('engine', 'cart', { x: -0.5, strength: 0.4 }, 0)).toEqual({
      do: 'begin',
      name: 'engine',
      id: 'cart',
      spot: { x: -0.5, strength: 0.4 },
    })
    expect(held.hold('engine', 'cart', { x: 0.2, distance: 3, strength: 0.9 }, 0.5)).toEqual({
      do: 'follow',
      name: 'engine',
      id: 'cart',
      spot: { x: 0.2, distance: 3, strength: 0.9 },
    })
  })

  it('stays where it was when a word says nothing of where it is', () => {
    const held = createHeld()
    held.hold('engine', 'cart', { x: -0.5, behind: true }, 0)
    expect(held.hold('engine', 'cart', undefined, 1)).toMatchObject({
      do: 'follow',
      spot: { x: -0.5, behind: true },
    })
    // A word that says something of it says all of it: the wall is gone.
    expect(held.hold('engine', 'cart', { x: -0.4 }, 1.5)?.spot).toEqual({ x: -0.4 })
  })

  it('stays there too when the game says the next thing with the same object, written over', () => {
    const held = createHeld()
    const spot = { x: -0.5, distance: 2 }
    held.hold('engine', 'cart', spot, 0)
    spot.x = 0.9
    spot.distance = 30
    held.hold('engine', 'mill', spot, 0)
    expect(held.hold('engine', 'cart', undefined, 1)?.spot).toEqual({ x: -0.5, distance: 2 })
    expect(held.hold('engine', 'mill', undefined, 1)?.spot).toEqual({ x: 0.9, distance: 30 })
  })

  it('is one voice for each thing that has one, however many words come', () => {
    const held = createHeld()
    const begun = [0, 0.1, 0.2, 0.3].flatMap((now) =>
      ['cart', 'mill'].map((id) => held.hold('engine', id, {}, now)?.do),
    )
    expect(begun).toEqual(['begin', 'begin', ...Array<string>(6).fill('follow')])
    expect(held.hold('rain', 'cart', {}, 0.4)?.do).toBe('begin')
  })

  it('ends when it is told to, once', () => {
    const held = createHeld()
    held.hold('engine', 'cart', { x: 0.3 }, 0)
    expect(held.letGo('engine', 'mill')).toBeNull()
    expect(held.letGo('engine', 'cart')).toEqual({
      do: 'let go',
      name: 'engine',
      id: 'cart',
      spot: { x: 0.3 },
    })
    expect(held.letGo('engine', 'cart')).toBeNull()
    expect(held.step(10)).toEqual([])
    expect(held.hold('engine', 'cart', {}, 11)?.do).toBe('begin')
  })

  it('is let go 1.6 seconds after the last word of it', () => {
    const held = createHeld()
    held.hold('engine', 'cart', {}, 10)
    held.hold('engine', 'mill', {}, 10.5)
    held.hold('engine', 'cart', {}, 11)
    expect(held.step(12.09)).toEqual([])
    expect(held.step(12.1)).toEqual([{ do: 'let go', name: 'engine', id: 'mill', spot: {} }])
    expect(held.step(12.59)).toEqual([])
    expect(held.step(12.6)).toEqual([{ do: 'let go', name: 'engine', id: 'cart', spot: {} }])
    expect(held.step(60)).toEqual([])
  })

  it('ends at a strength of none, and does not begin at it', () => {
    const held = createHeld()
    expect(held.hold('wind', 'hill', { strength: 0 }, 0)).toBeNull()
    expect(held.hold('wind', 'hill', { strength: 0.2 }, 0.1)?.do).toBe('begin')
    expect(held.hold('wind', 'hill', { strength: 0 }, 0.2)?.do).toBe('let go')
    expect(held.hold('wind', 'hill', { strength: 0 }, 0.3)).toBeNull()
    expect(held.hold('wind', 'hill', { strength: 0.1 }, 0.4)?.do).toBe('begin')
  })

  it('ends when it has all but faded, for a game that lets it fade and never says none', () => {
    const held = createHeld()
    expect(held.hold('wind', 'hill', { strength: 0.001 }, 0)).toBeNull()
    // Each word of it is a tenth weaker than the one before. At the 60th it is at 0.002.
    const words = Array.from({ length: 60 }, (_, word) => {
      const strength = 0.9 ** word
      return { strength, does: held.hold('wind', 'hill', { strength }, word / 10)?.do }
    })
    const ends = words.findIndex(({ does }) => does === 'let go')
    expect(words[ends]?.strength).toBeLessThan(0.01)
    expect(words.slice(1, ends).every(({ does }) => does === 'follow')).toBe(true)
    expect(words.slice(ends + 1).every(({ does }) => does === undefined)).toBe(true)
  })
})

describe('a held sound that has no voice', () => {
  it('asks again with the next word, and says only once that it was refused', () => {
    const held = createHeld()
    held.hold('engine', 'cart', {}, 0)
    expect(held.refused('engine', 'cart')).toBe(true)
    expect(held.hold('engine', 'cart', {}, 0.1)?.do).toBe('begin')
    expect(held.refused('engine', 'cart')).toBe(false)
    // This time it is let in, and loses its voice later: that is news again.
    expect(held.hold('engine', 'cart', {}, 0.2)?.do).toBe('begin')
    expect(held.hold('engine', 'cart', {}, 0.3)?.do).toBe('follow')
    expect(held.refused('engine', 'cart')).toBe(true)
    expect(held.hold('engine', 'cart', {}, 0.4)?.do).toBe('begin')
  })

  it('has nothing to end', () => {
    const held = createHeld()
    held.hold('engine', 'cart', {}, 0)
    held.hold('engine', 'mill', {}, 0)
    held.refused('engine', 'cart')
    held.refused('engine', 'mill')
    expect(held.letGo('engine', 'cart')).toBeNull()
    expect(held.step(5)).toEqual([])
  })

  it('does not take turns with the others when more are held than may sound', () => {
    const held = createHeld()
    const gates = createGates()
    const voices = new Map<number, string>()
    const heard = new Set<string>()
    for (let frame = 0; frame < 100; frame += 1) {
      for (const id of ['a', 'b', 'c', 'd', 'e', 'f']) {
        const step = held.hold('torch', id, {}, frame / 10)
        if (step?.do !== 'begin') continue
        const answer = gates.ask({ name: 'torch', id, held: true }, frame / 10)
        if (!answer.play) {
          held.refused('torch', id)
          continue
        }
        const lost = voices.get(answer.instead ?? 0)
        if (lost !== undefined) held.refused('torch', lost)
        voices.set(answer.voice, id)
        heard.add(id)
      }
    }
    // Four may sound. The four that came first keep their places.
    expect([...heard]).toEqual(['a', 'b', 'c', 'd'])
  })
})
