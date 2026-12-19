// What the tool that finds sounds says beside them: no more than two takes of one sound
// stand among the first five where something else is nearly as much what was asked for, and
// how many more there are and how to get them is said. So is how much a field of the call
// left out, and that a note goes into any key.

import { describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { findSoundsTool } from '../tools/find-sounds'
import { takesOf } from '../tools/takes'
import { callTool } from '../tools/tool'
import { type Filed, hostOf, libraryOf, listed } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })

/** Asks a library with these files, and gives the names of what was told of and what was said. */
async function ask(
  files: readonly Filed[],
  args: JsonObject,
): Promise<{ text: string; own: string[] }> {
  const library = libraryOf({ '/sounds': files })
  const answer = await callTool(findSoundsTool, { from: 'library', ...args }, hostOf({ library }))
  if (answer.failed) throw new Error(answer.text)
  const { library: own } = answer.data as unknown as { library: { name: string }[] }
  return { text: answer.text, own: own.map(({ name }) => name) }
}

const lineOf = (text: string, name: string): string =>
  text.split('\n').find((line) => line.includes(`"${name}"`)) ?? ''

const filesOf = (paths: readonly string[], seconds: number): Filed[] =>
  paths.map((path, i) => listed(`${path}.wav`, { number: 1 + i, seconds }))

const TAKES = Array.from({ length: 8 }, (_, i) => `Kick Dusty ${i + 1}`)
const OTHERS = ['Kick Alder', 'Kick Birch', 'Kick Cedar']
const KICKS = filesOf(
  [...TAKES, ...OTHERS].map((name) => `Kicks/${name}`),
  0.4,
)
const isTake = (name: string): boolean => TAKES.includes(name)
/** The takes, and others that are dusty by the folder they lie in. */
const dustyWith = (others: readonly string[], takes: readonly string[] = TAKES): Filed[] =>
  filesOf(
    [...takes.map((name) => `Kicks/${name}`), ...others.map((name) => `Dusty Kicks/${name}`)],
    0.4,
  )

describe('takes of one sound', () => {
  it('are two of the first five at most, where there is something else that was asked for', async () => {
    const { own } = await ask(dustyWith(OTHERS), { text: 'dusty kick', limit: 5 })
    expect(own.filter(isTake)).toHaveLength(2)
    expect(own.filter((name) => OTHERS.includes(name))).toHaveLength(3)
  })

  it('are no more of them where the others are a little less surely that', async () => {
    const takes = ['A', 'B', 'C', 'D', 'E', 'F'].map((letter) => `Kick Dusty ${letter}`)
    const files = dustyWith(['Alder', 'Birch', 'Cedar'], takes)
    const { own } = await ask(files, { text: 'dusty kick', limit: 5 })
    expect(own.filter((name) => takes.includes(name))).toHaveLength(2)
  })

  it('are told before what is only half of what was asked for', async () => {
    const { own } = await ask(KICKS, { text: 'dusty kick', limit: 5 })
    expect(own.filter(isTake)).toHaveLength(5)
  })

  /** Six numbers of one sound, and three others of a folder and a name of their own. */
  const beside = (series: string, others: string, seconds: number): Filed[] =>
    filesOf(
      [
        ...[1, 2, 3, 4, 5, 6].map((number) => `${series} ${number}`),
        ...['Alder', 'Birch', 'Cedar'].map((tree) => `${others} ${tree}`),
      ],
      seconds,
    )
  const ofSeries = (own: readonly string[], series: string): number =>
    own.filter((name) => name.startsWith(series)).length

  it.each([
    ['another word of it', 'warm analog pad', 'Pads/Pad Analog', 'Warm/Pad Warm', 8],
    ['another word for one of it', 'vinyl chords', 'Vinyl/Vinyl Chord', 'Dusty/Dusty Chord', 2],
    [
      'one word of it less',
      'short metal hit with a dark tail',
      'Hits/Metal Hit Dark Tail',
      'Others/Metal Hit Dark',
      0.6,
    ],
  ])('make place for what has %s', async (_, text, series, others, seconds) => {
    const { own } = await ask(beside(series, others, seconds), { text, limit: 5 })
    expect(own).toHaveLength(5)
    expect(ofSeries(own, series.split('/')[1])).toBe(2)
  })

  it('make no place for what lacks two words of it, but the last for the words nothing else has', async () => {
    const files = beside('Pads/Pad Dusty Analog', 'Others/Pad Warm Tape', 8)
    const { own } = await ask(files, { text: 'warm dusty analog tape pad', limit: 5 })
    expect(ofSeries(own.slice(0, 4), 'Pad Dusty Analog')).toBe(4)
  })

  it('make no place for what is a good deal less surely that', async () => {
    const files = beside('Stabs/Vinyl Chord Stab', 'Others/Chord Stab', 0.6)
    const { own } = await ask(files, { text: 'vinyl chord stab', limit: 5 })
    expect(ofSeries(own, 'Vinyl Chord Stab')).toBe(5)
  })

  it('make no place for what has the word only as the half of a longer one', async () => {
    const takes = Array.from({ length: 5 }, (_, i) => `Breath Alder ${i + 1}`)
    const names = [...takes, 'Vocal Breathtaking Birch']
    const files = filesOf(
      names.map((name) => `Voices/${name}`),
      1,
    )
    const { own } = await ask(files, { text: 'breath', limit: 5 })
    expect(own.filter((name) => takes.includes(name))).toHaveLength(5)
  })

  it('make no place for a short one where a long one was asked for', async () => {
    const long = filesOf(
      [1, 2, 3, 4, 5].map((number) => `Pads/Pad Long ${number}`),
      12,
    )
    const short = ['Alder', 'Birch', 'Cedar'].map((tree, i) =>
      listed(`Pads/Pad ${tree}.wav`, { number: 20 + i, seconds: 1 }),
    )
    const { own } = await ask([...long, ...short], { text: 'long pad', limit: 5 })
    expect(ofSeries(own, 'Pad Long')).toBe(5)
  })

  it('make no place for a loop where one stroke was asked for', async () => {
    const loops = ['Alder', 'Birch', 'Cedar'].map((tree, i) =>
      listed(`Loops/Kick Dusty ${tree} Loop 120bpm.wav`, {
        ...{ number: 20 + i, seconds: 8, heard: { onsetsSec: [0, 0.5, 1, 1.5] } },
      }),
    )
    const { own } = await ask([...KICKS.slice(0, 5), ...loops], { text: 'dusty kick', limit: 5 })
    expect(own.filter(isTake)).toHaveLength(5)
  })

  it('are all told with a higher limit, and the line of the last one says that there are more', async () => {
    const five = await ask(KICKS, { text: 'kick', limit: 5 })
    const last = five.own.filter(isTake)[1]
    expect(lineOf(five.text, last)).toMatch(/, 6 more takes with a higher "limit"$/)
    expect(five.text.match(/more take/g)).toHaveLength(1)

    const all = await ask(KICKS, { text: 'kick', limit: 40 })
    expect([...all.own].sort()).toEqual([...TAKES, ...OTHERS].sort())
    expect(all.text).not.toContain('more take')
  })

  it('wait no longer than until the first five are told', async () => {
    // Each of the eight is a little more surely a kick than any of the others is.
    const others = ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm', 'Fir', 'Hazel', 'Ivy']
    const { own } = await ask(dustyWith(others), { text: 'dusty kick', limit: 12 })
    expect(own.slice(0, 5).filter(isTake)).toHaveLength(2)
    expect(own.slice(5).filter(isTake)).toHaveLength(2)
    // The third is told before the last of the others.
    const last = Math.max(...others.map((name) => own.indexOf(name)))
    expect(own.filter(isTake).map((name) => own.indexOf(name))[2]).toBeLessThan(last)
  })

  it('stand together where there is nothing else', async () => {
    const { own } = await ask(KICKS.slice(0, 4), { text: 'dusty kick', limit: 5 })
    expect(own).toEqual(TAKES.slice(0, 4))
  })

  it.each([
    ['Kick 01', 'Kick 12'],
    ['Kick A', 'Kick B'],
    ['KickA', 'KickB'],
    ['Cello Run_Am', 'Cello Run_F#m'],
    ['Cello Run_Am', 'Cello Run_D_2'],
    ['Cello C3', 'Cello F#4'],
  ])('are those whose names differ in the last number or letter alone: %s, %s', (one, other) => {
    expect(takesOf('Cellos', one)).toBe(takesOf('Cellos', other))
    // Those of another folder are others.
    expect(takesOf('Cellos', one)).not.toBe(takesOf('Basses', one))
  })

  it.each([
    ['Kick Alder', 'Kick Birch'],
    ['Piano', 'Pian'],
    ['808', '909'],
  ])('are none where a word differs: %s, %s', (one, other) => {
    expect(takesOf('Drums', one)).not.toBe(takesOf('Drums', other))
  })
})

describe('a field that leaves out what was asked for', () => {
  const STABS = [
    ...filesOf(['Stabs/Chord Stab Alder', 'Stabs/Chord Stab Birch', 'Stabs/Chord Stab Cedar'], 0.5),
    listed('Loops/Chord Stab Dogwood 120bpm loop.wav', {
      ...{ number: 9, seconds: 8, heard: { onsetsSec: [0, 0.5, 1, 1.5] } },
    }),
  ]

  it('is named with how many it leaves out, where there are fewer than were wanted', async () => {
    const { own, text } = await ask(STABS, { text: 'chord stab', kind: 'loop' })
    expect(own).toEqual(['Chord Stab Dogwood 120bpm loop'])
    expect(text).toContain('"kind" leaves out 3 more that fit.')
  })

  it('is named with each other one that does so by itself', async () => {
    const { text } = await ask(STABS, { text: 'chord stab', in: 'Stabs', seconds: [0.4, 0.6] })
    // The loop lies in another folder and is too long, so neither field alone leaves it out.
    expect(text).not.toContain('leaves out')
    const both = await ask(
      [...STABS, listed('Stabs/Chord Stab Elm.wav', { number: 10, seconds: 3 })],
      {
        ...{ text: 'chord stab', in: 'Stabs', seconds: [0.4, 0.6] },
      },
    )
    expect(both.text).toContain('"seconds" leaves out 1 more that fits.')
  })

  it('is not named where as many were found as were wanted, nor where it leaves out nothing', async () => {
    const enough = await ask(STABS, { text: 'chord stab', kind: 'one-shot', limit: 2 })
    expect(enough.text).not.toContain('leaves out')
    const none = await ask(STABS.slice(0, 3), { text: 'chord stab', kind: 'one-shot' })
    expect(none.text).not.toContain('leaves out')
  })

  it('is not named for what would have been told first, where as many were found as were wanted', async () => {
    const its = [...STABS, listed('Others/Chord Stab.wav', { number: 10, seconds: 0.5 })]
    const without = await ask(its, { text: 'chord stab', limit: 2 })
    expect(without.own).toContain('Chord Stab')
    const { own, text } = await ask(its, { text: 'chord stab', in: 'Stabs', limit: 2 })
    expect(own).toHaveLength(2)
    expect(text).not.toContain('leaves out')
  })
})

describe('the key of a piece', () => {
  const heard = { pitch: { value: 48, sure: 0.9 } }

  it('is said to matter nothing to one note, which can be played as any other', async () => {
    const files = [listed('Cellos/Cello Held C3.wav', { number: 1, seconds: 4, heard })]
    const { text } = await ask(files, { text: 'cello', key: 'E minor' })
    expect(lineOf(text, 'Cello Held C3')).toContain(', goes into any key, ')
    // Nobody asks for that without a key.
    expect((await ask(files, { text: 'cello' })).text).not.toContain('any key')
  })

  it('is not spoken of with a drum, whatever that is at', async () => {
    const files = [listed('Kicks/Kick Alder C3.wav', { number: 1, seconds: 0.4, heard })]
    const { text } = await ask(files, { text: 'kick', key: 'E minor' })
    expect(lineOf(text, 'Kick Alder C3')).not.toBe('')
    expect(text).not.toContain('any key')
  })
})
