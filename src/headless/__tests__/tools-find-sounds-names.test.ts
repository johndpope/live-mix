// One thing that has several names, and one name that several things have. A maker writes
// "Atmos" where another writes "Ambience", and a library with either has both. A horn in a
// folder of orchestral sounds may be a French one, and an answer that there is none says more
// than is known. And of forty voices that do not say what they do, none counts as a spoken one.

import { describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { type Making } from '../../library/__tests__/made-sounds'
import { findSoundsTool } from '../tools/find-sounds'
import { callTool } from '../tools/tool'
import { hostOf, libraryOf, listed } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })

type File = readonly [path: string, making?: Making]

/** Asks a library with these files, and gives the first line and the names of what was told of. */
async function ask(
  files: readonly File[],
  text: string,
  args: JsonObject = {},
): Promise<{ head: string; text: string; own: string[] }> {
  const all = files.map(([path, making], i) =>
    listed(`${path}.wav`, { number: 1 + i, seconds: 1, ...making }),
  )
  const host = hostOf({ library: libraryOf({ '/sounds': all }) })
  const answer = await callTool(findSoundsTool, { from: 'library', text, ...args }, host)
  if (answer.failed) throw new Error(answer.text)
  const { library: own } = answer.data as unknown as { library: { name: string }[] }
  return { head: answer.text.split('\n')[0], text: answer.text, own: own.map(({ name }) => name) }
}

const PLAYED: readonly File[] = [
  ['Pads/Warm Pad Alder'],
  ['Strings/Cello Birch'],
  ['Kicks/Kick Cedar'],
  ['Synths/Synth Hazel'],
]

describe('another name for the same thing', () => {
  it('is that thing: what is called atmos is an ambience', async () => {
    const files: readonly File[] = [...PLAYED, ['Outside/Copper Atmos 02', { seconds: 30 }]]
    const { head, own } = await ask(files, 'ambience')
    expect(head).toBe('In the library:')
    expect(own).toEqual(['Copper Atmos 02'])
  })

  it('is not denied of something else that is called so', async () => {
    const { text, own } = await ask([...PLAYED, ['Pads/Copper Atmos Pad']], 'ambience')
    expect(text).not.toContain('There is no "ambience"')
    expect(own).toEqual([])
    expect(text).toContain('Only called so in the library:\n- ')
    expect(text).toContain('"Copper Atmos Pad"')
    // There is a word for each animal, and one that is called after another is not it.
    const dog = await ask([...PLAYED, ['Pads/Copper Wolf Pad']], 'dog')
    expect(dog.head).toMatch(/^There is no "dog" in the library\./)
  })

  it.each([
    ['double bass', 'Strings/Contrabass Elm'],
    ['upright bass', 'Strings/Contrabass Elm'],
    ['contrabass', 'Basses/Double Bass Elm'],
    ['recorder', 'Winds/Blockflute Elm'],
    ['blockflute', 'Winds/Recorder Elm'],
  ])('is it on whichever shelf it stands: "%s" and %s', async (text, path) => {
    const { head, own } = await ask([...PLAYED, ['Basses/Synth Bass Fir'], [path]], text)
    expect(head).toBe('In the library:')
    expect(own[0]).toBe(path.split('/')[1])
  })
})

describe('what does not tell which of several it is', () => {
  it('is shown, and not said to be none', async () => {
    const files: readonly File[] = [
      ...PLAYED,
      ['Orchestral Colours/Brass Alder'],
      ['Orchestral Colours/Trumpet Elm'],
      ['Orchestral Colours/Horn Fir'],
    ]
    const { head, own } = await ask(files, 'french horn')
    expect(head).toBe(
      'Nothing in the library is called "french horn", and what is called "horn" does not tell which one it is. The nearest in it:',
    )
    expect(own[0]).toBe('Horn Fir')
    const known = await ask([...files, ['Orchestral Colours/French Horn Ivy']], 'french horn')
    expect(known.head).toBe('In the library:')
    expect(known.own[0]).toBe('French Horn Ivy')
  })

  it('is no horn of a ship, and no bass that says which it is', async () => {
    const ship = await ask([...PLAYED, ['Outside/Ship Horn Elm']], 'french horn')
    expect(ship.head).toMatch(/^There is no "french horn" in the library\./)
    const synth = await ask([...PLAYED, ['Basses/Synth Bass Fir']], 'double bass')
    expect(synth.head).toMatch(/^There is no "double bass" in the library\./)
    const bass = await ask([...PLAYED, ['Basses/Bass Fir']], 'double bass')
    expect(bass.head).toMatch(/^Nothing in the library is called "double bass", and what is /)
  })
})

describe('one whose folder says one thing and whose name another', () => {
  it('is not said to be called nothing like what its folder says', async () => {
    const files: readonly File[] = [
      ...PLAYED,
      ['Strings/Violin Alder'],
      ['Strings/Violin Birch'],
      ['Pizzicato/Violin Legato Cedar'],
    ]
    const { text, own } = await ask(files, 'pizzicato violin')
    expect(own).toContain('Violin Legato Cedar')
    expect(text).not.toContain('is called "pizzicato"')
    // Without that folder there is nothing of the kind, and that is said.
    const none = await ask(files.slice(0, -1), 'pizzicato violin')
    expect(none.head).toBe('Nothing has to do with "pizzicato". In the library:')
  })
})

describe('how many are the very thing', () => {
  const named = (path: string, count: number): File[] =>
    Array.from({ length: count }, (_, i) => [`${path} ${String.fromCharCode(65 + i)}${i}x`])

  it.each([
    ['spoken vocal', 'Spoken'],
    ['singing vocal', 'Singing'],
  ])('is how many say so, and not all that say nothing of it: "%s"', async (text, word) => {
    const files = [...named(`Voices/Vocal ${word}`, 7), ...named('Voices/Vocal Plain', 30)]
    const { head } = await ask(files, text, { limit: 5 })
    expect(head).toBe('In the library, 5 of 7:')
    // Any of them is a voice.
    expect((await ask(files, 'vocal', { limit: 5 })).head).toBe('In the library, 5 of 37:')
  })

  it.each([
    ['closed hat', 'Closed Hat', 'Open Hat'],
    ['plucked violin', 'Violin Pluck', 'Violin Long'],
  ])('is no more than say what all that is told of says: "%s"', async (text, word, other) => {
    const files = [...named(`Kit/${word}`, 9), ...named(`Kit/${other}`, 20)]
    const { head, own } = await ask(files, text, { limit: 5 })
    expect(own.every((name) => name.startsWith(word))).toBe(true)
    expect(head).toBe('In the library, 5 of 9:')
    // Where others are told of as well, those count too.
    expect((await ask(files, text, { limit: 12 })).head).toBe('In the library, 12 of 29:')
  })
})
