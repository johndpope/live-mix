import { describe, expect, it } from 'vitest'
import { stops } from '../issues'
import { readRhythm, readSteps } from '../music/steps'
import { type BarShape, type Reading, type StepHit, VELOCITY } from '../music/types'

const section = (bars: number, beatsPerBar = 4, pickup = 0): BarShape => ({
  beatsPerBar,
  bars,
  pickup,
})

/** When one voice is hit, in beats. */
const hitsOf = ({ value }: Reading<StepHit[]>, voice: string): number[] =>
  value.filter((hit) => hit.voice === voice).map(({ beat }) => beat)

const said = ({ issues }: Reading<unknown>): string[] => issues.map(({ message }) => message)

describe('steps', () => {
  it('are a sixteenth each, with a sign for a hit, an accent, a soft hit and two for a rest', () => {
    const { value, issues } = readSteps({ kick: 'x.X-o.-.........' }, section(1))
    expect(issues).toEqual([])
    expect(value).toEqual([
      { voice: 'kick', beat: 0, beats: 0.25, velocity: VELOCITY.plain },
      { voice: 'kick', beat: 0.5, beats: 0.25, velocity: VELOCITY.accent },
      { voice: 'kick', beat: 1, beats: 0.25, velocity: VELOCITY.soft },
    ])
    expect(value[1].velocity).toBeGreaterThan(value[0].velocity)
    expect(value[2].velocity).toBeLessThan(value[0].velocity)
  })

  it('come out in order of time, then of the rows', () => {
    const { value } = readSteps({ hat: 'x.x.', kick: 'x...', snare: '..x.' }, section(1))
    expect(value.slice(0, 5).map(({ voice, beat }) => [voice, beat])).toEqual([
      ['hat', 0],
      ['kick', 0],
      ['hat', 0.5],
      ['snare', 0.5],
      ['hat', 1],
    ])
    // Also in thirds, where two rows reach one place by different sums.
    const thirds = readSteps({ a: 'x.', b: 'xxx' }, section(4), { step: 1 / 3 }).value
    for (let i = 1; i < thirds.length; i += 1) {
      const [before, after] = [thirds[i - 1], thirds[i]]
      const inOrder = before.beat < after.beat || (before.voice === 'a' && after.voice === 'b')
      expect(inOrder, `${before.voice} at ${before.beat}, ${after.voice} at ${after.beat}`).toBe(
        true,
      )
    }
  })

  it('may be longer or shorter than a sixteenth, where they go into the bar evenly', () => {
    expect(hitsOf(readSteps({ hat: 'x.xx' }, section(1), { step: 1 }), 'hat')).toEqual([0, 2, 3])
    expect(hitsOf(readSteps({ hat: 'xx.x.x.' }, section(1, 3.5), { step: 0.5 }), 'hat')).toEqual([
      0, 0.5, 1.5, 2.5,
    ])
    // A document cannot write a third to its end.
    const third = readSteps({ hat: 'x.xx.xx.xx.x' }, section(1), { step: 0.3333 })
    expect(third.issues).toEqual([])
    expect(hitsOf(third, 'hat')[7]).toBe(11 / 3)
    for (const step of [0.3, 3, 8, 0, -1, NaN, Infinity, '1/4' as unknown as number]) {
      const { value, issues } = readSteps({ hat: 'x' }, section(1), { step })
      expect(value).toEqual([])
      expect(issues.map(({ kind }) => kind)).toEqual(['wrong'])
      expect(issues[0].message).toContain('0.25')
    }
  })

  it('that do not go into the bar are answered with the usual ones nearest to them that do', () => {
    const near = (step: number, beatsPerBar: number): readonly string[] | undefined =>
      readSteps({ hat: 'x.' }, section(1, beatsPerBar), { step }).issues[0].near
    // Twelve of 0.33 fall short of four beats by 0.04, and twelve thirds do not.
    expect(near(0.33, 4)?.[0]).toBe('0.333333')
    expect(near(0.17, 4)?.[0]).toBe('0.166667')
    expect(near(0.24, 4)?.[0]).toBe('0.25')
    // Into a bar of three and a half beats go no thirds and no whole beats.
    expect(near(0.33, 3.5)?.[0]).toBe('0.25')
    expect(near(1, 3.5)?.[0]).toBe('0.5')
    for (const beatsPerBar of [4, 3.5]) {
      const steps = near(0.3, beatsPerBar) ?? []
      expect(steps).toHaveLength(3)
      for (const step of steps) {
        const { issues } = readSteps({ hat: 'x' }, section(1, beatsPerBar), { step: Number(step) })
        expect(issues, `${step} in ${beatsPerBar}`).toEqual([])
      }
    }
    expect(near(NaN, 4)).toBeUndefined()
  })

  it('that go into a bar evenly repeat within it, with nothing to say', () => {
    const reading = readSteps({ kick: 'x...', hat: 'x.', clap: '....x...' }, section(1))
    expect(reading.issues).toEqual([])
    expect(hitsOf(reading, 'kick')).toEqual([0, 1, 2, 3])
    expect(hitsOf(reading, 'hat')).toEqual([0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5])
    expect(hitsOf(reading, 'clap')).toEqual([1, 3])
  })

  it('that do not go into a bar are filled up with rests, and that is said', () => {
    const one = readSteps({ kick: 'x..x..x..x..x..' }, section(1))
    expect(one.issues.map(({ kind }) => kind)).toEqual(['mended'])
    expect(said(one)[0]).toMatch(/kick has 15 steps.*a bar has 16.*a rest was added/)
    expect(hitsOf(one, 'kick')).toEqual([0, 0.75, 1.5, 2.25, 3])
    const two = readSteps({ kick: 'x......x......x......x' }, section(2))
    expect(said(two)).toHaveLength(1)
    expect(said(two)[0]).toMatch(/kick has 22 steps.*2 bars have 32.*10 rests were added/)
  })

  it('are told of by the name of their row as it is, in any writing', () => {
    for (const name of ['kick 2', 'ढोल', 'cl\u00e9'.normalize('NFD')]) {
      const [line] = said(readSteps({ [name]: 'x...'.repeat(9) }, section(2)))
      expect(line.startsWith(`${name} has 36 steps`), line).toBe(true)
    }
    expect(said(readSteps({ 'a/b': 'x...'.repeat(9) }, section(2)))[0]).toMatch(/^"a\/b" has 36/)
  })

  it('may not be more than the section has', () => {
    const { issues } = readSteps({ kick: 'x...'.repeat(9), hat: 'x...'.repeat(8) }, section(2))
    expect(issues.map(({ kind }) => kind)).toEqual(['wrong'])
    expect(issues[0].message).toMatch(/kick has 36 steps.*32/)
  })

  it('repeat to fill the section, the rows that do it alike in one issue', () => {
    const reading = readSteps(
      { kick: 'x...x...x...x...', hat: 'x.', tom: `${'....'.repeat(7)}xxxx`, ride: 'x'.repeat(64) },
      section(4),
    )
    expect(reading.issues.map(({ kind }) => kind)).toEqual(['mended', 'mended'])
    expect(said(reading)[0]).toMatch(/1 bar of kick and hat repeats to fill 4/)
    expect(said(reading)[1]).toMatch(/2 bars of tom repeat to fill 4/)
    expect(hitsOf(reading, 'kick')).toEqual(Array.from({ length: 16 }, (_, i) => i))
    expect(hitsOf(reading, 'tom')).toEqual([7, 7.25, 7.5, 7.75, 15, 15.25, 15.5, 15.75])
  })
})

describe('a bar line in a row', () => {
  it('is a check, whatever the spaces', () => {
    const reading = readSteps({ kick: '| x... x... x... x... | x.......x....... |' }, section(2))
    expect(reading.issues).toEqual([])
    expect(hitsOf(reading, 'kick')).toEqual([0, 1, 2, 3, 4, 6])
    const long = readSteps({ kick: `${'x...'.repeat(4)} | ${'x...'.repeat(4)}x` }, section(2))
    expect(long.issues).toHaveLength(1)
    expect(long.issues[0]).toMatchObject({ kind: 'wrong', bar: 2 })
    expect(long.issues[0].message).toMatch(/kick holds 17 steps where 16 fit/)
    // The step too many is not a second hit on the first step of the next bar.
    const over = readSteps({ kick: `${'x...'.repeat(4)}x | ${'x...'.repeat(4)}` }, section(2))
    expect(hitsOf(over, 'kick')).toEqual([0, 1, 2, 3, 4, 5, 6, 7])
    const short = readSteps({ kick: `x...x...x...x.. | | ${'x...'.repeat(4)}` }, section(3))
    expect(short.issues).toHaveLength(1)
    expect(short.issues[0]).toMatchObject({ kind: 'mended', bar: 1 })
    expect(short.issues[0].message).toMatch(/kick holds 15 steps where 16 fit/)
    // The bar with nothing in it is a rest.
    expect(hitsOf(short, 'kick')).toEqual([0, 1, 2, 3, 8, 9, 10, 11])
  })

  it('that ends a line of text and one that begins the next are one', () => {
    const bar = 'x...'.repeat(4)
    const rows = { kick: `| ${bar} | ${bar} |\n| ${bar} | ${bar} |` }
    const reading = readSteps(rows, section(4))
    expect(reading.issues).toEqual([])
    expect(hitsOf(reading, 'kick')).toEqual(Array.from({ length: 16 }, (_, i) => i))
  })

  it('counts the bars, which may not be more than the section has', () => {
    const bar = 'x...............'
    const { issues } = readSteps({ kick: [bar, bar, bar].join('|') }, section(2))
    expect(issues.map(({ kind }) => kind)).toEqual(['wrong'])
    expect(issues[0].message).toMatch(/kick holds 3 bars.*2$/)
    // One that is left empty is counted too.
    const empty = readSteps({ kick: [bar, ' ', bar].join('|') }, section(2))
    expect(said(empty)).toEqual([
      'kick holds 3 bars where the section has 2, and an empty one is a rest',
    ])
  })

  it('sets a pickup apart, which stands before the section once', () => {
    const reading = readSteps({ snare: 'xo | x......' }, section(2, 3.5, 1), { step: 0.5 })
    expect(reading.issues.map(({ kind }) => kind)).toEqual(['mended'])
    expect(hitsOf(reading, 'snare')).toEqual([-1, -0.5, 0, 3.5])
    const long = readSteps({ snare: 'xox | x......' }, section(2, 3.5, 1), { step: 0.5 })
    expect(hitsOf(long, 'snare')).toEqual([0, 0.5, 1, 3.5])
    // Bars are numbered as they are written, so the pickup is the first of them.
    const short = readSteps({ snare: 'xo|x......|x.....' }, section(2, 3.5, 1), { step: 0.5 })
    expect(short.issues.map(({ kind, bar }) => [kind, bar])).toEqual([['mended', 3]])
  })
})

describe('what a row cannot hold', () => {
  it('is wrong, and the signs there are are listed', () => {
    const { issues } = readSteps({ kick: 'x..O', hat: `${'x.'.repeat(8)} | x^x*x^x^x` }, section(2))
    expect(issues.map(({ kind }) => kind).slice(0, 2)).toEqual(['wrong', 'wrong'])
    expect(issues[0].message).toMatch(/kick.*"O"/)
    expect(issues[1].message).toMatch(/hat.*"\^".*"\*"/)
    expect(issues[1].bar).toBe(2)
    for (const sign of ['x', 'X', 'o', '.', '-']) expect(issues[0].message).toContain(` ${sign} `)
  })

  it('is said as well where the step does not go into the bar', () => {
    const rows = { kick: 'x..O', hat: `${'x.'.repeat(8)} | x#x.`, tom: 7 as unknown as string }
    const { value, issues } = readSteps(rows, section(2), { step: 0.3 })
    expect(value).toEqual([])
    expect(issues.map(({ kind }) => kind)).toEqual(['wrong', 'wrong', 'wrong', 'wrong'])
    for (const what of [/step of 0\.3/, /kick.*"O"/, /hat.*"#"/, /tom is 7/]) {
      expect(said({ value, issues }).filter((message) => what.test(message))).toHaveLength(1)
    }
    // Which bar a sign is in can be told by a line before it, and not by steps nobody can count.
    expect(issues.find(({ message }) => message.startsWith('hat'))?.bar).toBe(2)
    expect(issues.find(({ message }) => message.startsWith('kick'))?.bar).toBeUndefined()
  })

  it('is mended for 1 and 0, once for all the rows', () => {
    const reading = readSteps({ kick: '1000', snare: '0010', hat: 'x.x.' }, section(1))
    expect(reading.issues.map(({ kind }) => kind)).toEqual(['mended'])
    expect(said(reading)[0]).toMatch(/kick and snare/)
    expect(hitsOf(reading, 'kick')).toEqual([0, 1, 2, 3])
    expect(hitsOf(reading, 'snare')).toEqual([0.5, 1.5, 2.5, 3.5])
  })

  it('is said of a row with nothing in it, and of none at all', () => {
    const { value, issues } = readSteps({ kick: ' ', hat: 'x...' }, section(1))
    expect(value).toHaveLength(4)
    expect(issues.map(({ kind }) => kind)).toEqual(['mended'])
    expect(issues[0].message).toContain('kick')
    expect(readSteps({}, section(1)).issues.map(({ kind }) => kind)).toEqual(['mended'])
  })

  it('is answered in words when it is no text', () => {
    for (const rows of [null, undefined, 7, 'x.x.', ['x.x.'], { kick: 7 }, { kick: null }]) {
      const { value, issues } = readSteps(rows as unknown as Record<string, string>, section(1))
      expect(value).toEqual([])
      expect(stops(issues)).toBe(true)
      expect(issues[0].message).toContain('x')
    }
  })

  it('is refused at once when it comes to more than 20,000 hits', () => {
    const began = process.cpuUsage()
    for (const row of ['x', '.', 'x.']) {
      const { issues } = readSteps({ kick: row }, section(400), { step: 1 / 4096 })
      expect(stops(issues), row).toBe(row !== '.')
    }
    // What this process worked, whatever else the machine was doing.
    const { user, system } = process.cpuUsage(began)
    expect((user + system) / 1e6).toBeLessThan(0.5)
  })
})

describe('a rhythm to follow', () => {
  it('is one row, read the same way', () => {
    expect(readRhythm('x.X.', section(1), { step: 1 })).toEqual({
      value: [
        { beat: 0, beats: 1, velocity: VELOCITY.plain },
        { beat: 2, beats: 1, velocity: VELOCITY.accent },
      ],
      issues: [],
    })
    const reading = readRhythm('x..x..x..x..x..', section(2))
    expect(said(reading)[0]).toMatch(/rhythm has 15 steps.*16/)
    expect(said(reading)[1]).toMatch(/1 bar of the rhythm repeats to fill 2/)
    expect(reading.value.map(({ beat }) => beat)).toEqual([
      ...[0, 0.75, 1.5, 2.25, 3, 4, 4.75, 5.5, 6.25, 7],
    ])
    expect(stops(readRhythm('x..y', section(1)).issues)).toBe(true)
    expect(stops(readRhythm(7 as unknown as string, section(1)).issues)).toBe(true)
  })
})
