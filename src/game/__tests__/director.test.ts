import { describe, expect, it } from 'vitest'

import { createDirector, type Director, type MusicStep } from '../director'

/** Phrases of eight seconds, the first one from 0. */
const eights = (now: number): number => (Math.floor(now / 8) + 1) * 8
const unknown = (): null => null

/** What was said to do, and when. */
type Said = MusicStep & { said: number }

/** Which piece a step is of. What is let go is all that plays. */
const nameOf = (step: MusicStep): string => (step.do === 'let go' ? 'all' : step.name)

/**
 * Moves time on in steps of a tenth of a second, as a game does, and gathers
 * what is said to do. `game` is what the game does at each of them first.
 */
function run(
  director: Director,
  from: number,
  to: number,
  phraseEnd: (now: number) => number | null,
  game: (now: number) => void = () => {},
): Said[] {
  const said: Said[] = []
  for (let tenth = Math.round(from * 10); tenth < Math.round(to * 10); tenth += 1) {
    const now = tenth / 10
    game(now)
    for (const step of director.step(now, phraseEnd(now))) said.push({ ...step, said: now })
  }
  return said
}

/** Does something once, at a time. */
const once = (at: number, act: () => void) => (now: number) => {
  if (now === at) act()
}

/** A director that plays `cave` since 0.05 s. */
function inTheCave(): Director {
  const director = createDirector()
  director.wish('cave', 0)
  expect(director.step(0, null)).toEqual([{ do: 'begin', name: 'cave', at: 0.05 }])
  return director
}

describe('music that is wished for', () => {
  it('begins at once where none plays', () => {
    const director = createDirector()
    expect(director.step(5, null)).toEqual([])
    director.wish('cave', 5.2)
    expect(director.step(5.2, null)).toEqual([{ do: 'begin', name: 'cave', at: 5.25 }])
    expect(run(director, 5.3, 60, eights)).toEqual([])
  })

  it('waits for the end of the phrase that plays, and then the gap', () => {
    const director = inTheCave()
    const said = run(
      director,
      0.1,
      20,
      eights,
      once(3, () => director.wish('shore', 3)),
    )
    // The phrase ends at 8. From two and a half seconds before it, the change is fixed.
    expect(said).toEqual([
      { said: 5.5, do: 'end', name: 'cave', at: 8 },
      { said: 5.5, do: 'begin', name: 'shore', at: expect.closeTo(9.2, 9) as number },
    ])
  })

  it('has to hold for a moment before it counts', () => {
    const director = inTheCave()
    const said = run(
      director,
      0.1,
      12,
      eights,
      once(6, () => director.wish('shore', 6)),
    )
    expect(said[0]).toMatchObject({ said: 6.8, do: 'end', at: 8 })

    const tooLate = inTheCave()
    const next = run(
      tooLate,
      0.1,
      20,
      eights,
      once(7.5, () => tooLate.wish('shore', 7.5)),
    )
    expect(next[0]).toMatchObject({ said: 13.5, do: 'end', at: 16 })
  })

  it('waits for the next end where a player still names the one that is over', () => {
    const director = inTheCave()
    const said = run(
      director,
      0.1,
      20,
      (now) => eights(now - 0.2),
      // It has held at 8, where the phrase ends.
      once(7.2, () => director.wish('shore', 7.2)),
    )
    expect(said[0]).toMatchObject({ said: 13.5, do: 'end', at: 16 })
  })

  it('is called off when the wish goes back before it held', () => {
    const director = inTheCave()
    const said = run(director, 0.1, 40, eights, (now) => {
      if (now === 6) director.wish('shore', now)
      if (now === 6.7) director.wish('cave', now)
    })
    expect(said).toEqual([])
  })

  it('is called off until two and a half seconds before the end, and not after', () => {
    const there = (back: number) => {
      const director = inTheCave()
      const said = run(director, 0.1, 8, eights, (now) => {
        if (now === 1) director.wish('shore', now)
        if (now === back) director.wish('cave', now)
      })
      return said.map((step) => `${step.do} ${nameOf(step)}`)
    }
    expect(there(5.4)).toEqual([])
    expect(there(5.6)).toEqual(['end cave', 'begin shore'])
  })

  it('counts from when it was first wished for, also by a game that says it in every frame', () => {
    const director = inTheCave()
    const said = run(director, 0.1, 12, unknown, () => director.wish('cave', 1))
    expect(said).toEqual([])
    const again = run(director, 12, 40, unknown, (now) => director.wish('shore', now))
    expect(again[0]).toMatchObject({ do: 'end', name: 'cave', said: 34.8 })
  })
})

describe('the longest wait', () => {
  it('meets a wish that holds by a player that never says where its phrase ends', () => {
    const director = inTheCave()
    const said = run(
      director,
      0.1,
      40,
      unknown,
      once(3, () => director.wish('shore', 3)),
    )
    // A dwell of 0.8 and a wait of 22 after it: 3 + 22.8.
    expect(said).toEqual([
      { said: 25.8, do: 'end', name: 'cave', at: expect.closeTo(25.85, 9) as number },
      { said: 25.8, do: 'begin', name: 'shore', at: expect.closeTo(27.05, 9) as number },
    ])
  })

  it('meets it by one whose phrase is always about to end', () => {
    const director = inTheCave()
    const said = run(
      director,
      0.1,
      40,
      (now) => now + 3,
      once(3, () => director.wish('shore', 3)),
    )
    expect(said.map((step) => step.do)).toEqual(['end', 'begin'])
    expect(said[0].said).toBeLessThanOrEqual(25.8)
  })

  it('meets it in the middle of a phrase that goes on for longer', () => {
    const director = inTheCave()
    const said = run(
      director,
      0.1,
      40,
      () => 60,
      once(3, () => director.wish('shore', 3)),
    )
    expect(said[0]).toEqual({
      said: 25.8,
      do: 'end',
      name: 'cave',
      at: expect.closeTo(25.85, 9) as number,
    })
  })

  it('does not cut a phrase that is about to end when it is over', () => {
    const director = inTheCave()
    const said = run(
      director,
      0.1,
      40,
      () => 28,
      once(3, () => director.wish('shore', 3)),
    )
    expect(said[0]).toMatchObject({ said: 25.5, do: 'end', at: 28 })
  })

  it('is enough for a phrase that ends within it', () => {
    const director = inTheCave()
    const said = run(
      director,
      0.1,
      40,
      () => 25,
      once(3, () => director.wish('shore', 3)),
    )
    expect(said[0]).toMatchObject({ said: 22.5, do: 'end', at: 25 })
  })
})

describe('a wish that changes every second', () => {
  const wishes = ['shore', 'mill', null, 'cave']

  it('never stops the music where no phrase is known to end', () => {
    const director = inTheCave()
    const said = run(director, 0.1, 120, unknown, (now) => {
      if (Number.isInteger(now)) director.wish(wishes[now % wishes.length], now)
    })
    expect(said).toEqual([])
    expect(director.state(120).playing).toBe('cave')
  })

  it.each([8, 21, 40])(
    'ends it only where a phrase of %i s ends, and leaves no more than the gap',
    (long) => {
      const named = ['shore', 'mill', 'cave']
      const director = inTheCave()
      const played: { from: number; to: number }[] = []
      let from = 0.05
      for (let tenth = 1; tenth < 3000; tenth += 1) {
        const now = tenth / 10
        if (Number.isInteger(now)) director.wish(named[now % named.length], now)
        // Whatever plays has phrases of that length from where it began.
        const end = now < from ? null : from + (Math.floor((now - from) / long) + 1) * long
        for (const step of director.step(now, end)) {
          if (step.do === 'end') played.push({ from, to: step.at })
          if (step.do === 'begin') from = step.at
        }
      }
      expect(played.length).toBeGreaterThan(3)
      played.forEach((music, index) => {
        const phrases = (music.to - music.from) / long
        expect(phrases).toBeCloseTo(Math.max(1, Math.round(phrases)), 6)
        if (index > 0) expect(music.from - played[index - 1].to).toBeCloseTo(1.2, 9)
      })
    },
  )
})

describe('a change that is fixed', () => {
  it('is gone through with, and a new wish waits for the phrase of the new music', () => {
    const director = inTheCave()
    // The shore begins at 9.2 and has phrases of eight seconds from there.
    const ends = (now: number) => (now < 9.2 ? 8 : 9.2 + eights(now - 9.2))
    const said = run(director, 0.1, 30, ends, (now) => {
      if (now === 3) director.wish('shore', now)
      if (now === 5.6) director.wish('mill', now)
    })
    expect(said.map((step) => [step.do, nameOf(step), Number(step.at.toFixed(3))])).toEqual([
      ['end', 'cave', 8],
      ['begin', 'shore', 9.2],
      ['end', 'shore', 17.2],
      ['begin', 'mill', 18.4],
    ])
  })
})

describe('silence that is wished for', () => {
  it('comes at the end of the phrase, and lasts until something is wished for', () => {
    const director = inTheCave()
    const said = run(
      director,
      0.1,
      60,
      eights,
      once(3, () => director.wish(null, 3)),
    )
    expect(said).toEqual([{ said: 5.5, do: 'end', name: 'cave', at: 8 }])
    director.wish('shore', 60)
    expect(director.step(60, null)).toEqual([
      { do: 'begin', name: 'shore', at: expect.closeTo(60.05, 9) as number },
    ])
  })

  it('still has its gap before what is wished for soon after', () => {
    const director = inTheCave()
    const said = run(director, 0.1, 20, eights, (now) => {
      if (now === 3) director.wish(null, now)
      if (now === 7) director.wish('cave', now)
    })
    expect(said[0]).toMatchObject({ do: 'end', name: 'cave', at: 8 })
    expect(said[1]).toMatchObject({ do: 'begin', name: 'cave' })
    expect(said[1].at).toBeGreaterThanOrEqual(9.2)
    expect(said[1].at).toBeLessThan(9.4)
  })
})

describe('how the music stands', () => {
  it('is said for any time, by what was fixed', () => {
    const director = createDirector()
    const silent = { phase: 'silent', playing: null, wished: null, sting: null }
    expect(director.state(0)).toEqual(silent)
    director.wish('cave', 0)
    director.step(0, null)
    expect(director.state(1)).toEqual({
      ...silent,
      phase: 'playing',
      playing: 'cave',
      wished: 'cave',
    })
    director.wish('shore', 3)
    expect(director.state(3)).toMatchObject({ phase: 'wished', playing: 'cave', wished: 'shore' })
    run(director, 3, 5.6, eights)
    expect(director.state(7.9)).toMatchObject({ phase: 'ending', playing: 'cave', wished: 'shore' })
    expect(director.state(8.5)).toMatchObject({ phase: 'gap', playing: null, wished: 'shore' })
    expect(director.state(9.3)).toMatchObject({ phase: 'playing', playing: 'shore' })
  })
})

describe('music that cannot be had', () => {
  it('leaves silence, which the next wish need not wait for', () => {
    const director = inTheCave()
    director.gone('cave')
    expect(director.state(1)).toMatchObject({ phase: 'silent', playing: null, wished: 'cave' })
    expect(run(director, 1, 3, unknown)).toEqual([])
    director.wish('shore', 3)
    expect(director.step(3, null)).toMatchObject([{ do: 'begin', name: 'shore' }])
    // That one is another, and plays on.
    director.gone('cave')
    expect(run(director, 3.1, 60, unknown)).toEqual([])
    expect(director.state(60).playing).toBe('shore')
  })

  it('is not tried again by a game that says its wish in every frame', () => {
    const director = createDirector()
    const said = run(director, 0, 10, unknown, (now) => {
      director.wish('cave', now)
      if (now === 1) director.gone('cave')
    })
    expect(said).toMatchObject([{ do: 'begin', name: 'cave', said: 0 }])
    // It is when the game has wished for something else meanwhile.
    director.wish(null, 10)
    director.wish('cave', 10.1)
    expect(director.step(10.1, null)).toMatchObject([{ do: 'begin', name: 'cave' }])
  })

  it('is not begun where that is known before: what plays ends as it was wished to', () => {
    const director = inTheCave()
    const said = run(director, 0.1, 20, eights, (now) => {
      if (now === 3) director.wish('shore', now)
      if (now === 4) director.gone('shore')
    })
    expect(said).toEqual([{ said: 5.5, do: 'end', name: 'cave', at: 8 }])
  })
})

describe('a sting', () => {
  it('puts the music back for as long as it lasts', () => {
    const director = inTheCave()
    director.sting('found', 4)
    expect(director.step(10, 16)).toEqual([
      {
        do: 'step back',
        name: 'found',
        at: expect.closeTo(10.05, 9) as number,
        until: expect.closeTo(14.05, 9) as number,
      },
    ])
    expect(director.step(10.1, 16)).toEqual([])
    expect(director.state(12)).toMatchObject({ phase: 'playing', playing: 'cave', sting: 'found' })
    expect(director.state(14.1).sting).toBeNull()
  })

  it('leaves the music where it would have been', () => {
    const changes = (stings: readonly number[]) => {
      const director = inTheCave()
      const said = run(director, 0.1, 40, eights, (now) => {
        if (now === 3) director.wish('shore', now)
        if (stings.includes(now)) director.sting('found', 5)
      })
      return said.filter((step) => step.do !== 'step back')
    }
    expect(changes([2, 6, 8.5])).toEqual(changes([]))
  })

  it('that comes over another keeps the music back until both are over', () => {
    const director = inTheCave()
    director.sting('found', 6)
    director.step(10, 16)
    director.sting('lost', 1)
    expect(director.step(12, 16)).toEqual([
      {
        do: 'step back',
        name: 'lost',
        at: expect.closeTo(12.05, 9) as number,
        until: expect.closeTo(16.05, 9) as number,
      },
    ])
    // The second is over at 13.05 and the first at 16.05.
    const heard = [13, 14, 17].map((now) => director.state(now).sting)
    expect(heard).toEqual(['lost', 'found', null])
  })

  it('plays where there is no music', () => {
    const director = createDirector()
    director.sting('found', 2)
    expect(director.step(0, null)).toMatchObject([{ do: 'step back', name: 'found', at: 0.05 }])
    expect(director.state(1)).toMatchObject({ phase: 'silent', sting: 'found' })
  })
})

describe('a wish with a time of its own', () => {
  it('waits for no phrase, no moment and no gap', () => {
    const director = inTheCave()
    director.wish('shore', 3, 2)
    expect(director.step(3, 8)).toEqual([
      { do: 'let go', at: 3, over: 2 },
      { do: 'begin', name: 'shore', at: 5, isWhole: true },
    ])
    // Said again with every picture it is the same wish.
    const said = run(director, 3.1, 12, eights, (now) => director.wish('shore', now, 2))
    expect(said).toEqual([])
  })

  it('has what comes after it begin no sooner than it can be put on a timeline', () => {
    const director = inTheCave()
    director.wish('shore', 3, 0.01)
    expect(director.step(3, 8).at(-1)).toEqual({
      ...{ do: 'begin', name: 'shore', isWhole: true },
      at: expect.closeTo(3.05, 9) as number,
    })
  })

  it('takes back a change that is fixed and is to come later', () => {
    const director = inTheCave()
    director.wish('shore', 3)
    // From half past five on it ends at eight, and the next one begins at a quarter past nine.
    expect(run(director, 3.1, 6, eights).map((each) => each.do)).toEqual(['end', 'begin'])
    director.wish('shore', 6, 0.5)
    expect(director.step(6, 8)).toEqual([
      { do: 'let go', at: 6, over: 0.5 },
      { do: 'begin', name: 'shore', at: 6.5, isWhole: true },
    ])
    expect(director.state(6.2)).toMatchObject({ phase: 'ending', playing: 'cave' })
    expect(director.state(6.6)).toMatchObject({ phase: 'playing', playing: 'shore' })
    expect(director.step(6.6, 14.5)).toEqual([])
  })

  it('does nothing where what plays ends sooner by itself', () => {
    const director = inTheCave()
    director.wish(null, 3)
    expect(run(director, 3.1, 6, eights)).toMatchObject([{ do: 'end', at: 8 }])
    director.wish(null, 6, 5)
    expect(run(director, 6, 12, eights)).toEqual([])
  })

  it('is over with the next one, which waits as it always does', () => {
    const director = inTheCave()
    director.wish('shore', 3, 0.5)
    expect(director.step(3, 8)).toHaveLength(2)
    director.wish('cave', 5)
    const said = run(director, 5, 13, (now) => (Math.floor((now - 3.5) / 8) + 1) * 8 + 3.5)
    expect(said).toMatchObject([
      { said: 9, do: 'end', name: 'shore', at: 11.5 },
      { do: 'begin', name: 'cave', at: 12.7 },
    ])
  })
})
