// The words of an answer about what is not there. Whoever reads it typed them, so each is told
// as it was typed and told once, and none is said to be missing that something is called by, in
// the same words or in others. Of a library whose names tell nothing nobody can say that it has
// none of something.

import { describe, expect, it, vi } from 'vitest'
import { type Making } from '../../library/__tests__/made-sounds'
import { findSoundsTool } from '../tools/find-sounds'
import { callTool } from '../tools/tool'
import { hostOf, libraryOf, listed } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })

type Made = string | readonly [path: string, making: Making]

/** Asks a library with these files and gives the text of the answer. */
async function ask(text: string, files: readonly Made[]): Promise<string> {
  const library = libraryOf({
    '/sounds': files.map((file, i) => {
      const [path, making] = typeof file === 'string' ? [file, {}] : file
      return listed(`${path}.wav`, { number: 1 + i, seconds: 1, ...making })
    }),
  })
  const answer = await callTool(findSoundsTool, { from: 'library', text }, hostOf({ library }))
  if (answer.failed) throw new Error(answer.text)
  return answer.text
}

/** What an answer says beside the sounds that it tells of, and how those are used. */
const saidIn = (text: string): string =>
  text
    .split('\n')
    .filter((line) => !line.startsWith('- ') && !line.includes('{'))
    .join('\n')

const VOICES = ['Vocals/Vocal Alder', 'Vocals/Vocal Birch']
const DRUMS = ['Drums/Kick Alder', 'Drums/Snare Birch', 'Drums/Hat Cedar']
const LOOP: Making = {
  seconds: 8,
  heard: { loop: { value: true, sure: 0.9 }, onsetsSec: [0, 1, 2, 3, 4, 5, 6, 7] },
}

describe('a word that is told to be missing', () => {
  it.each([
    ['vocal adlibs', 'adlibs', VOICES],
    ['girl singing', 'girl', VOICES],
    ['whispered vocals', 'whispered', VOICES],
    ['synthesiser', 'synthesiser', DRUMS],
    ['hand drum', 'hand drum', ['Pianos/Piano Alder']],
    ['wood block', 'wood block', ['Pianos/Piano Alder']],
    ['footsteps', 'footsteps', ['Pianos/Piano Alder']],
    ['snare roll', 'snare roll', ['Pianos/Piano Alder']],
    ['glass breaking', 'glass breaking', ['Pianos/Piano Alder']],
  ])('is told as it was typed, and once: "%s"', async (text, word, files) => {
    const said = saidIn(await ask(text, files))
    expect(said).toContain(`"${word}"`)
    // No other word stands in quotes that the person did not type, and none of theirs twice.
    const quoted = [...said.matchAll(/"([^"]+)"/g)].map(([, each]) => each)
    expect(new Set(quoted).size).toBe(quoted.length)
    for (const each of quoted) expect(text).toContain(each)
  })
})

describe('a word that is not missing', () => {
  it('is one that a sound says in another word of the request', async () => {
    const said = await ask('hey shout', ['Vocals/Hey Alder', 'Vocals/Vocal Birch'])
    expect(said).not.toContain('There is no')
    expect(said.split('\n')[1]).toContain('"Hey Alder"')
    expect(await ask('dusty lofi kick', ['Drums/Kick Lofi Alder', ...DRUMS])).not.toMatch(
      /is called "dusty"/,
    )
  })

  it('is the hit that any drum is', async () => {
    const said = await ask('metal hit', DRUMS)
    expect(said).not.toContain('"hit"')
    expect(said).toContain('Nothing has to do with "metal".')
  })
})

describe('how many there are', () => {
  const violins = Array.from({ length: 12 }, (_, i): Made => [
    `Violins/Violin ${i + 1}`,
    { seconds: 3 },
  ])
  const all: readonly Made[] = [
    ...['Alder', 'Birch'].map((name): Made => [`Violins/Violin pizz ${name}`, { seconds: 1 }]),
    ...violins,
  ]

  it('counts none as plucked that nobody says so of', async () => {
    const [first] = (await ask('strings', all)).split('\n')
    expect(first).toMatch(/^In the library, 8 of 14:/)
    const [plucked, best, second] = (await ask('pizzicato strings', all)).split('\n')
    expect(plucked).toBe('In the library:')
    expect(best + second).toMatch(/Violin pizz[^]*Violin pizz/)
  })
})

describe('the nearest', () => {
  it('are none that only do not say that they are something else', async () => {
    const files = ['Basses/Bass Alder', 'Strings/Cello Birch']
    expect(await ask('talking', files)).not.toContain('The nearest')
    // A viola is of the strings as well, and is near to a cello.
    expect(await ask('viola', files)).toMatch(/The nearest[^]*"Cello Birch"/)
  })
})

describe('a library whose names tell nothing', () => {
  const known = ['Drums/Kick Alder', 'Drums/Snare Birch']
  const unknown = ['Zorb 01', 'Zorb 02', 'Zorb 03'].map((name): Made => [`Neu/${name}`, LOOP])

  it('is not said to have none of a thing without that being told', async () => {
    const [first] = (await ask('piano', [...known, ...unknown])).split('\n')
    expect(first).toMatch(
      /^There is no "piano" in the library as far as is known: nothing tells what 3 of its 5 sounds are\./,
    )
  })

  it('is one where that is so of many, and not of one among a hundred', async () => {
    const many = Array.from({ length: 30 }, (_, i) => `Drums/Kick ${i + 1}`)
    const [first] = (await ask('piano', [...many, unknown[0]])).split('\n')
    expect(first).toMatch(/^There is no "piano" in the library\./)
  })
})
