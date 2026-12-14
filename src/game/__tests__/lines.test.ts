import { describe, expect, it } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { createLines, type Lines, type LineStep } from '../lines'

const near = (value: number) => expect.closeTo(value, 6) as number

/** Asks for a line whose file is there already. */
function say(
  lines: Lines,
  line: string,
  seconds: number,
  now: number,
  how: { who?: string; urgent?: boolean } = {},
): void {
  lines.say(line, how, now)
  lines.ready(line, seconds)
}

/** Moves time on in steps of a tenth of a second, up to `to`, and gathers what is said to do. */
function run(
  lines: Lines,
  from: number,
  to: number,
  game: (now: number) => void = () => {},
): LineStep[] {
  const said: LineStep[] = []
  for (let tenth = Math.round(from * 10); tenth < Math.round(to * 10); tenth += 1) {
    game(tenth / 10)
    said.push(...lines.step(tenth / 10))
  }
  return said
}

const spoken = (steps: readonly LineStep[]) => steps.filter((step) => step.do === 'say')

describe('a spoken line', () => {
  it('begins a moment after it was asked for, and lasts as long as its file', () => {
    const lines = createLines()
    say(lines, 'hello', 2, 5)
    expect(lines.step(5)).toEqual([{ do: 'say', line: 'hello', at: near(5.1), until: near(7.1) }])
    expect(run(lines, 5.1, 20)).toEqual([])
  })

  it('is one line when it is asked for twice, and can be said again when it is over', () => {
    const lines = createLines()
    const asks = [0, 0.1, 1, 3]
    const said = run(lines, 0, 10, (now) => {
      if (asks.includes(now)) say(lines, 'hello', 2, now)
    })
    expect(spoken(said).map((step) => step.at)).toEqual([near(0.1), near(3.1)])
  })
})

describe('several lines', () => {
  it('are said one after the other, closer within one speaker than between two', () => {
    const lines = createLines()
    say(lines, 'one', 2, 0, { who: 'ada' })
    say(lines, 'two', 1.5, 0, { who: 'ada' })
    say(lines, 'three', 1, 0, { who: 'ben' })
    // 0.1 and 2 s, 0.35 between, 1.5 s, 0.6 between, 1 s.
    expect(run(lines, 0, 20)).toEqual([
      { do: 'say', line: 'one', at: near(0.1), until: near(2.1) },
      { do: 'say', line: 'two', at: near(2.45), until: near(3.95) },
      { do: 'say', line: 'three', at: near(4.55), until: near(5.55) },
    ])
  })

  it('are handed over a little ahead, so that each begins on its moment', () => {
    const lines = createLines()
    say(lines, 'one', 2, 0)
    say(lines, 'two', 1, 0)
    lines.step(0)
    expect(lines.step(2.14)).toEqual([])
    expect(lines.step(2.16)).toMatchObject([{ do: 'say', line: 'two', at: near(2.45) }])
  })

  it('keep their order, and none is forgotten, while six wait behind the one that is said', () => {
    const lines = createLines()
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g']
    say(lines, names[0], 1, 0)
    lines.step(0)
    for (const name of names.slice(1)) say(lines, name, 1, 0.1)
    expect(lines.waiting(0.2)).toEqual(['b', 'c', 'd', 'e', 'f', 'g'])
    expect(spoken(run(lines, 0.2, 20)).map((step) => step.line)).toEqual(names.slice(1))
  })

  it('refuse a seventh that would wait, and say why', () => {
    const lines = createLines()
    for (const name of ['a', 'b', 'c', 'd', 'e', 'f']) say(lines, name, 1, 0)
    say(lines, 'g', 1, 0)
    expect(lines.step(0).filter((step) => step.do === 'drop')).toEqual([
      { do: 'drop', line: 'g', why: 'priority' },
    ])
    expect(spoken(run(lines, 0.1, 20)).map((step) => step.line)).toEqual(['b', 'c', 'd', 'e', 'f'])
  })
})

describe('patience', () => {
  it('lets go of a line that waited half a minute', () => {
    const lines = createLines()
    say(lines, 'speech', 40, 0)
    lines.step(0)
    say(lines, 'joke', 1, 5)
    expect(run(lines, 5, 35)).toEqual([])
    expect(run(lines, 35, 35.2)).toEqual([{ do: 'drop', line: 'joke', why: 'late' }])
    expect(lines.waiting(35.2)).toEqual([])
  })

  it('waits two and a half seconds for a file, and then goes on to the next line', () => {
    const lines = createLines()
    lines.say('lost', {}, 0)
    say(lines, 'found', 1, 0)
    expect(run(lines, 0, 2.5)).toEqual([])
    expect(lines.step(2.5)).toEqual([
      { do: 'drop', line: 'lost', why: 'missing' },
      { do: 'say', line: 'found', at: near(2.6), until: near(3.6) },
    ])
  })

  it('says a line whose file came in time', () => {
    const lines = createLines()
    lines.say('slow', {}, 0)
    const said = run(lines, 0, 5, (now) => {
      if (now === 2) lines.ready('slow', 1)
    })
    expect(said).toEqual([{ do: 'say', line: 'slow', at: near(2.1), until: near(3.1) }])
  })

  it('waits no longer for a file while somebody speaks', () => {
    const lines = createLines()
    say(lines, 'speech', 20, 0)
    lines.step(0)
    lines.say('lost', {}, 1)
    expect(run(lines, 1, 3.5)).toEqual([])
    expect(lines.step(3.5)).toEqual([{ do: 'drop', line: 'lost', why: 'missing' }])
  })

  it('keeps no place among the six for a line whose file does not come', () => {
    const lines = createLines()
    say(lines, 'speech', 20, 0)
    lines.step(0)
    for (const name of ['a', 'b', 'c', 'd', 'e', 'f']) lines.say(name, {}, 1)
    lines.missing('a')
    expect(lines.step(1.1)).toEqual([{ do: 'drop', line: 'a', why: 'missing' }])
    expect(run(lines, 1.2, 4).map((step) => step.line)).toEqual(['b', 'c', 'd', 'e', 'f'])
    say(lines, 'found', 1, 4)
    expect(lines.step(4)).toEqual([])
    expect(lines.waiting(4)).toEqual(['found'])
  })

  it('is not asked for where a file is known to be missing', () => {
    const lines = createLines()
    lines.say('lost', {}, 0)
    say(lines, 'found', 1, 0)
    lines.missing('lost')
    expect(lines.step(0)).toEqual([
      { do: 'drop', line: 'lost', why: 'missing' },
      { do: 'say', line: 'found', at: near(0.1), until: near(1.1) },
    ])
  })
})

describe('an urgent line', () => {
  it('lets somebody finish who is nearly done', () => {
    const lines = createLines()
    say(lines, 'speech', 6, 0, { who: 'ada' })
    const said = run(lines, 0, 20, (now) => {
      if (now === 4) say(lines, 'look out', 1, now, { who: 'ben', urgent: true })
    })
    // The speech ends at 6.1, in 2.1 s.
    expect(said).toEqual([
      { do: 'say', line: 'speech', at: near(0.1), until: near(6.1) },
      { do: 'say', line: 'look out', at: near(6.7), until: near(7.7) },
    ])
  })

  it('takes the word from somebody who is not', () => {
    const lines = createLines()
    say(lines, 'speech', 6, 0, { who: 'ada' })
    const said = run(lines, 0, 20, (now) => {
      if (now === 3) say(lines, 'look out', 1, now, { who: 'ben', urgent: true })
    })
    // It fades over 0.15 s, and the gap between two speakers is kept.
    expect(said.slice(1)).toEqual([
      { do: 'cut', line: 'speech', at: 3, until: near(3.15) },
      { do: 'say', line: 'look out', at: near(3.75), until: near(4.75) },
    ])
  })

  it('goes ahead of those that wait, behind another that is urgent', () => {
    const lines = createLines()
    for (const name of ['a', 'b', 'c']) say(lines, name, 1, 0)
    lines.step(0)
    say(lines, 'fire', 1, 0.1, { urgent: true })
    say(lines, 'flood', 1, 0.2, { urgent: true })
    expect(lines.waiting(0.2)).toEqual(['fire', 'flood', 'b', 'c'])
    const said = run(lines, 0.2, 20)
    expect(said.map((step) => `${step.do} ${step.line}`)).toEqual([
      'say fire',
      'say flood',
      'say b',
      'say c',
    ])
  })

  it('does not take the word from another that is urgent', () => {
    const lines = createLines()
    say(lines, 'fire', 6, 0, { urgent: true })
    const said = run(lines, 0, 20, (now) => {
      if (now === 1) say(lines, 'flood', 1, now, { urgent: true })
    })
    expect(said.map((step) => [step.do, step.line, 'at' in step ? step.at : 0])).toEqual([
      ['say', 'fire', near(0.1)],
      ['say', 'flood', near(6.45)],
    ])
  })

  it('takes nobody’s word before its file is there', () => {
    const lines = createLines()
    say(lines, 'speech', 8, 0)
    const said = run(lines, 0, 20, (now) => {
      if (now === 1) lines.say('look out', { urgent: true }, now)
    })
    expect(said.map((step) => `${step.do} ${step.line}`)).toEqual(['say speech', 'drop look out'])
  })

  it('is not held up by another whose file does not come', () => {
    const order = (told: boolean) => {
      const lines = createLines()
      say(lines, 'speech', 20, 0, { who: 'ada' })
      return run(lines, 0, 10, (now) => {
        if (now === 1) lines.say('lost', { urgent: true }, now)
        if (now === 1 && told) lines.missing('lost')
        if (now === 2) say(lines, 'look out', 1, now, { who: 'ben', urgent: true })
      }).slice(1)
    }
    // Two and a half seconds after it was asked for nobody waits for the lost one any more.
    expect(order(false)).toEqual([
      { do: 'drop', line: 'lost', why: 'missing' },
      { do: 'cut', line: 'speech', at: 3.5, until: near(3.65) },
      { do: 'say', line: 'look out', at: near(4.25), until: near(5.25) },
    ])
    // And where it is known to be lost, nobody waits at all.
    expect(order(true)).toEqual([
      { do: 'drop', line: 'lost', why: 'missing' },
      { do: 'cut', line: 'speech', at: 2, until: near(2.15) },
      { do: 'say', line: 'look out', at: near(2.75), until: near(3.75) },
    ])
  })

  it('has room made for it where six wait: the oldest that is not urgent goes', () => {
    const lines = createLines()
    say(lines, 'speech', 2, 0)
    lines.step(0)
    for (const name of ['a', 'b', 'c', 'd', 'e', 'f']) say(lines, name, 1, 0.1)
    say(lines, 'fire', 1, 0.2, { urgent: true })
    expect(lines.step(0.2)).toEqual([{ do: 'drop', line: 'a', why: 'priority' }])
    expect(lines.waiting(0.2)).toEqual(['fire', 'b', 'c', 'd', 'e', 'f'])
  })

  it('can be one that waits already', () => {
    const lines = createLines()
    for (const name of ['a', 'b', 'help']) say(lines, name, 1, 0)
    lines.step(0)
    lines.say('help', { urgent: true }, 0.1)
    expect(lines.waiting(0.1)).toEqual(['help', 'b'])
    // Its file was there already, and nobody says so again.
    const said = run(lines, 0.1, 10)
    expect(said.map((step) => `${step.do} ${step.line}`)).toEqual(['say help', 'say b'])
  })

  it('goes before a line that was handed over and has not begun, which is said after it', () => {
    const lines = createLines()
    say(lines, 'one', 2, 0)
    say(lines, 'two', 5, 0)
    lines.step(0)
    expect(lines.step(2.2)).toMatchObject([{ do: 'say', line: 'two', at: near(2.45) }])
    expect(lines.saying(2.2)).toBeNull()
    expect(lines.waiting(2.2)).toEqual(['two'])
    say(lines, 'fire', 1, 2.3, { urgent: true })
    expect(lines.step(2.3)).toEqual([
      { do: 'cut', line: 'two', at: 2.3, until: 2.3 },
      { do: 'say', line: 'fire', at: near(2.45), until: near(3.45) },
    ])
    expect(run(lines, 2.4, 20)).toEqual([
      { do: 'say', line: 'two', at: near(3.8), until: near(8.8) },
    ])
  })
})

describe('a hush', () => {
  it('fades what is said and forgets what waits', () => {
    const lines = createLines()
    say(lines, 'speech', 6, 0)
    say(lines, 'more', 6, 0)
    lines.step(0)
    expect(lines.saying(1)).toBe('speech')
    lines.hush()
    expect(lines.waiting(1)).toEqual([])
    expect(lines.step(1)).toEqual([{ do: 'cut', line: 'speech', at: 1, until: near(1.4) }])
    expect(lines.saying(1.3)).toBe('speech')
    expect(run(lines, 1.4, 20)).toEqual([])
    expect(lines.saying(1.5)).toBeNull()
  })

  // At once, and while it fades.
  it.each([1, 1.3])(
    'leaves what is asked for after it, also the same line again: at %d s',
    (at) => {
      const lines = createLines()
      say(lines, 'speech', 6, 0)
      lines.step(0)
      lines.hush()
      const said = run(lines, 1, 10, (now) => {
        if (now === at) say(lines, 'speech', 6, now)
      })
      expect(said).toEqual([
        { do: 'cut', line: 'speech', at: 1, until: near(1.4) },
        { do: 'say', line: 'speech', at: near(1.75), until: near(7.75) },
      ])
    },
  )

  it('keeps no line going that is over sooner than it would have faded', () => {
    const lines = createLines()
    say(lines, 'hello', 2, 0)
    lines.step(0)
    lines.hush()
    expect(lines.step(2)).toEqual([{ do: 'cut', line: 'hello', at: 2, until: near(2.1) }])
  })

  it('takes back a line that was handed over and has not begun', () => {
    const lines = createLines()
    say(lines, 'one', 2, 0)
    lines.step(0)
    lines.hush()
    expect(lines.step(0.05)).toEqual([{ do: 'cut', line: 'one', at: 0.05, until: 0.05 }])
    expect(run(lines, 0.1, 10)).toEqual([])
  })
})

describe('whatever is asked for', () => {
  it('never has two lines at once, nor two closer than their gap', () => {
    const random = seededRandom(5, 'lines')
    const lines = createLines()
    const all: { line: string; at: number; until: number }[] = []
    let count = 0
    for (let tenth = 0; tenth < 6000; tenth += 1) {
      const now = tenth / 10
      if (random() < 0.06) {
        const line = `line ${count}`
        count += 1
        lines.say(line, { who: random() < 0.5 ? 'ada' : 'ben', urgent: random() < 0.2 }, now)
        if (random() < 0.9) lines.ready(line, 0.5 + 5 * random())
      }
      if (random() < 0.004) lines.hush()
      for (const step of lines.step(now)) {
        if (step.do === 'say') all.push({ ...step })
        if (step.do === 'cut') {
          const cut = [...all].reverse().find((each) => each.line === step.line)
          if (cut) cut.until = Math.max(cut.at, step.until)
          if (cut && step.until <= cut.at) all.splice(all.indexOf(cut), 1)
        }
      }
    }
    expect(all.length).toBeGreaterThan(60)
    all.slice(1).forEach((line, index) => {
      expect(line.at - all[index].until).toBeGreaterThanOrEqual(0.35 - 1e-6)
    })
  })
})
