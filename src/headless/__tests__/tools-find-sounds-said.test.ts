// What an answer says of the sounds that it tells of. A person hears the result of what is
// decided by it, so what was only measured is told as what was measured, and what is not
// there is said first. No sentence says that something is missing which the library has.

import { describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { type Making } from '../../library/__tests__/made-sounds'
import { type SoundQuery } from '../../library/search'
import { findSoundsTool } from '../tools/find-sounds'
import { callTool } from '../tools/tool'
import { ASKED, bedOf } from './bed-support'
import { type Filed, hostOf, libraryOf, listed } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })

/** Asks a library with these files and gives the text of the answer. */
async function ask(files: readonly Filed[], args: JsonObject): Promise<string> {
  const library = libraryOf({ '/sounds': files })
  const answer = await callTool(findSoundsTool, { from: 'library', ...args }, hostOf({ library }))
  if (answer.failed) throw new Error(answer.text)
  return answer.text
}

/** Files by their paths, each heard as is written beside it, and numbered from one on. */
const filesOf = (all: readonly (readonly [path: string, making?: Making])[], from = 1): Filed[] =>
  all.map(([path, making], i) => listed(`${path}.wav`, { number: from + i, seconds: 1, ...making }))
/** One more file beside others. */
const more = (path: string, making?: Making): Filed[] => filesOf([[path, making]], 100)
/** A sound whose middle lies at so many Hz. */
const at = (brightnessHz: number, seconds = 1): Making => ({ seconds, heard: { brightnessHz } })

const headOf = (text: string): string => text.split('\n')[0]
const lineOf = (text: string, name: string): string =>
  text.split('\n').find((line) => line.includes(`"${name}"`)) ?? ''

const LOOP: Making = {
  seconds: 8,
  heard: { loop: { value: true, sure: 0.9 }, onsetsSec: [0, 1, 2, 3, 4, 5, 6, 7] },
}

/** Pianos of which each is brighter than the one before it, and nobody calls one of them soft or dark. */
const PIANOS = filesOf(
  ['Alder', 'Birch', 'Cedar', 'Dogwood', 'Elm'].map((name, i) => [
    `Pianos/Piano ${name}`,
    at(400 * (i + 1), 3),
  ]),
)

describe('what was only measured', () => {
  it('is told as what was measured, without the word that was asked for', async () => {
    const text = await ask(PIANOS, { text: 'felt piano' })
    expect(lineOf(text, 'Piano Alder')).toContain(', darker than most of its kind, ')
    expect(text).not.toContain('felt:')
    expect(lineOf(text, 'Piano Elm')).not.toContain('than most of its kind')
  })

  it('is told with a word whose meaning is that measure', async () => {
    const text = await ask(PIANOS, { text: 'dark piano' })
    expect(lineOf(text, 'Piano Alder')).toContain(', dark: darker than most of its kind, ')
    expect(headOf(text)).toBe('In the library:')
  })

  it('is told without the word where that is said of something else', async () => {
    const snares = filesOf(
      [0.2, 0.4, 0.6, 0.8].map((seconds, i) => [
        `Snares/Snare ${['Alder', 'Birch', 'Cedar', 'Elm'][i]}`,
        { seconds },
      ]),
    )
    const text = await ask(snares, { text: 'snare with a short room' })
    expect(lineOf(text, 'Snare Alder')).toContain(', shorter than most of its kind')
    expect(text).not.toContain('short:')
  })
})

describe('a word that none of a kind is called by', () => {
  it('is named in the first line, and nowhere else', async () => {
    const text = await ask(PIANOS, { text: 'felt piano' })
    expect(headOf(text)).toBe(
      'No "piano" in the library is called "felt" or anything like it. The nearest in it:',
    )
    expect(text.match(/felt/g)).toHaveLength(1)
  })

  it('is named beside others like it, and without those that something is called by', async () => {
    const files = [...PIANOS, ...more('Pianos/Piano Dusty Hazel')]
    expect(headOf(await ask(files, { text: 'warm dusty felt piano' }))).toBe(
      'No "piano" in the library is called "warm" or "felt", or anything like that. The nearest in it:',
    )
  })

  it('is told apart from one that nothing at all has to do with', async () => {
    const text = await ask(PIANOS, { text: 'felt piano with a swing' })
    expect(headOf(text)).toBe(
      'Nothing has to do with "swing". No "piano" in the library is called "felt" or anything like it. The nearest in it:',
    )
    expect(text.match(/swing/g)).toHaveLength(1)
    const alone = await ask(PIANOS, { text: 'piano with a swing' })
    expect(headOf(alone)).toBe('Nothing has to do with "swing". In the library:')
  })

  it.each([
    ['by the word itself', 'Pianos/Piano Felt Hazel'],
    ['by one that says the same', 'Pianos/Piano Felted Hazel'],
    ['by its folder', 'Felt Pianos/Piano Hazel'],
  ])('is not said to be missing where one of them is called so %s', async (_, path) => {
    const files = [...PIANOS, ...more(path)]
    expect(headOf(await ask(files, { text: 'felt piano' }))).toBe('In the library:')
  })

  it('is not said to be missing where one is called by a word that is near to it', async () => {
    const trumpets = filesOf([
      ['Brass/Trumpet Alder', at(900)],
      ['Brass/Trumpet Birch', at(300)],
    ])
    expect(headOf(await ask(trumpets, { text: 'warm trumpet' }))).toBe(
      'No "trumpet" in the library is called "warm" or anything like it. The nearest in it:',
    )
    // What was made with analog circuits is said to be near to that.
    const files = [...trumpets, ...more('Brass/Trumpet Analog Cedar')]
    expect(headOf(await ask(files, { text: 'warm trumpet' }))).toBe('In the library:')
  })

  it('is said of those that are told of alone, where a field leaves out one that is called so', async () => {
    const files = [...PIANOS.slice(0, 3), ...more('Loops/Piano Felt Hazel 120bpm loop', LOOP)]
    const text = await ask(files, { text: 'felt piano', kind: 'one-shot' })
    expect(headOf(text)).toBe('None of these is called "felt" or anything like it. In the library:')
    expect(text).toContain('"kind" leaves out 1 more that fits.')
  })

  it('is no word for what the sound is for or does', async () => {
    const claps = filesOf([
      ['Claps/Clap Alder', at(900)],
      ['Claps/Clap Birch', at(300)],
    ])
    expect(headOf(await ask(claps, { text: 'clap for a warm track' }))).toBe('In the library:')
    expect(headOf(await ask(claps, { text: 'clap that rings' }))).toBe('In the library:')
  })

  it('is named as it was typed', async () => {
    const guitars = filesOf([['Guitars/Guitar Alder', { ...LOOP, seconds: 8 }]])
    const arps = more('Synths/Synth Arp Birch 120bpm loop', LOOP)
    const text = await ask([...guitars, ...arps], { text: 'guitar arpeggio' })
    expect(headOf(text)).toMatch(
      /^No "guitar" in the library is called "arpeggio" or anything like/,
    )
  })

  it('is named with a number as it was typed', async () => {
    const risers = filesOf([['FX/Riser Alder', { seconds: 4 }]])
    expect(headOf(await ask(risers, { text: 'riser of eight bars' }))).toBe(
      'Nothing has to do with "eight bars". In the library:',
    )
    expect(headOf(await ask(risers, { text: 'riser of 8 bars' }))).toBe(
      'Nothing has to do with "8 bars". In the library:',
    )
  })

  it('is told where it only says which of a family is meant, of which there are others', async () => {
    const voices = filesOf([['Vocals/Vocal Alder'], ['Vocals/Vocal Birch']])
    expect(headOf(await ask(voices, { text: 'male voice' }))).toBe(
      'Nothing has to do with "male". In the library:',
    )
    // A riser that is called so is none of the voices that are told of.
    expect(headOf(await ask([...voices, ...more('FX/Male Riser')], { text: 'male voice' }))).toBe(
      'None of these is called "male" or anything like it. In the library:',
    )
    const own = await ask([...voices, ...more('Vocals/Male Vocal Cedar')], { text: 'male voice' })
    expect(headOf(own)).toBe('In the library:')
  })

  it('is said of more than one, where more than one was asked for', async () => {
    expect(headOf(await ask(PIANOS, { text: 'felt pianos' }))).toBe(
      'None of the "pianos" in the library is called "felt" or anything like it. The nearest in it:',
    )
    expect(headOf(await ask(PIANOS, { text: 'congas' }))).toMatch(
      /^There are no "congas" in the library\./,
    )
    expect(headOf(await ask(PIANOS, { text: 'glass bass' }))).toMatch(
      /^There is no "(glass )?bass" in the library\./,
    )
  })

  it('is said of anything, where no thing was asked for', async () => {
    const files = filesOf([
      ['Pads/Pad Alder', at(200)],
      ['Pads/Pad Birch', at(900)],
      ['Pads/Pad Cedar', at(2000)],
    ])
    expect(headOf(await ask(files, { text: 'warm' }))).toBe(
      'Nothing in the library is called "warm" or anything like it. The nearest in it:',
    )
  })
})

describe('a thing that a person has none of', () => {
  const STRINGS = filesOf([['Strings/Cello Alder'], ['Strings/Violin Birch']])

  it('is said to be missing first, with the nearest', async () => {
    const text = await ask(STRINGS, { text: 'harp glissando' })
    expect(headOf(text)).toMatch(/^There is no "harp" in the library\./)
    expect(text).toContain('The nearest in ')
    // Said once is enough.
    expect(text.match(/harp/g)).toHaveLength(1)
    expect(text).toContain('Nothing has to do with "glissando".')
  })

  it.each([
    ['is called so', 'Strings/Harp Cedar'],
    ['lies in a folder that is', 'Harps/C3'],
    ['is another kind of sound that is called so', 'Pads/Harp Pad Cedar'],
  ])('is not said to be missing where something %s', async (_, path) => {
    const files = [...STRINGS, ...more(path)]
    expect(await ask(files, { text: 'harp' })).not.toContain('There is no')
  })

  it('is not said to be missing where only a field leaves it out', async () => {
    const files = filesOf([
      ['Hits/Tambourine Alder', { seconds: 0.3 }],
      ['Loops/Shaker Birch 120bpm loop', LOOP],
      ['Loops/Percussion Cedar 120bpm loop', LOOP],
    ])
    const text = await ask(files, { text: 'tambourine loop', kind: 'loop' })
    expect(headOf(text)).toMatch(/^No "tambourine" in the library is a loop\./)
    expect(text).not.toContain('There is no "')
    expect(text).not.toContain('Nothing has to do with')
    // And where they are told of, the same is said of them.
    const all = await ask(files, { text: 'tambourine loop' })
    expect(headOf(all)).toMatch(/^No "tambourine" in the library is a loop\./)
    expect(all).toContain('"Tambourine Alder"')
  })

  it('is not there for what is called by another word for it and can be none', async () => {
    const files = filesOf([['Foley/Footstep Alder'], ['Synths/Synth Stab Gate Birch']])
    expect(headOf(await ask(files, { text: 'a door closing' }))).toMatch(
      /^There is no "door" in the library\./,
    )
    const own = await ask([...files, ...more('Foley/Gate Slam Cedar')], { text: 'door' })
    expect(headOf(own)).not.toContain('There is no')
  })

  it('is not said to be no loop where a phrase was asked for, which is spoken once', async () => {
    const files = filesOf([['Vocals/Spoken Alder', { seconds: 4 }]])
    expect(headOf(await ask(files, { text: 'spoken phrase' }))).toBe('In the library:')
    expect(headOf(await ask(files, { text: 'spoken loop' }))).toMatch(
      /^No "spoken" in the library is a loop\./,
    )
  })

  it('is there only where all of its name is', async () => {
    const files = filesOf([['FX/Reverse Vocal Alder'], ['FX/Riser Birch'], ['Cymbals/Crash Cedar']])
    expect(headOf(await ask(files, { text: 'reverse cymbal' }))).toMatch(
      /^There is no "reverse cymbal" in the library\./,
    )
    const own = await ask([...files, ...more('FX/Reverse Crash Dogwood')], {
      text: 'reverse cymbal',
    })
    expect(headOf(own)).toBe('In the library:')
  })

  it('is said to be missing once, before what comes with the package is told', async () => {
    const library = libraryOf({ '/sounds': STRINGS })
    const { text } = await callTool(findSoundsTool, { text: 'didgeridoo' }, hostOf({ library }))
    expect(text).toMatch(/^Nothing in the library is that\.\n\nWhat comes with Live Mix:\n- /)
    expect(text).not.toMatch(/There is no "didgeridoo"|Nothing has to do with/)
  })
})

describe('while a folder is still being read', () => {
  const scan = { folder: '/sounds', doing: 'reading', done: 5, total: 9000 } as const
  const headWhile = async (files: readonly Filed[], text: string): Promise<string> => {
    const library = libraryOf({ '/sounds': files })
    const read = {
      ...library,
      search: async (query: SoundQuery) => ({ ...(await library.search(query)), scan }),
    }
    const asked = { text, from: 'library' }
    return headOf((await callTool(findSoundsTool, asked, hostOf({ library: read }))).text)
  }

  it.each([
    ['harp', 'There is no "harp" in what was read of the library so far.'],
    [
      'felt piano',
      'No "piano" in what was read of the library so far is called "felt" or anything like it.',
    ],
    ['piano one shot with a swing', 'Nothing that was read so far has to do with "swing".'],
    [
      'warm',
      'Nothing in what was read of the library so far is called "warm" or anything like it.',
    ],
  ])('nothing is said of what nobody has read: %s', async (text, said) => {
    const head = await headWhile(PIANOS, text)
    expect(head.slice(0, said.length)).toBe(said)
  })

  it('says no more than before of what is there', async () => {
    expect(await headWhile(PIANOS, 'dark piano')).toBe('In the library:')
  })

  it('says of that alone that nothing in it comes near', async () => {
    const songs = [listed('Loops/Copper Train Guitar 100bpm.wav', { number: 1, seconds: 8 })]
    expect(await headWhile(songs, 'a train')).toMatch(
      'Nothing is really that. Nothing in what was read of the library so far comes near to it. ',
    )
  })
})

describe('sixty answers', () => {
  const { disk } = bedOf()
  const library = libraryOf(disk)
  const host = hostOf({ library })
  const wordsOf = (text: string): string[] =>
    [...text.matchAll(/"([^"]+)"/g)].map(([, word]) => word.toLowerCase())

  it('say of nothing that it is missing which a name or a folder of the library has', async () => {
    const { hits } = await library.search({ limit: Infinity })
    // The words of each path as anybody would read them, with no help of the program.
    const paths = hits.map(({ entry }) =>
      [entry.name, ...entry.places.map(({ path }) => path)]
        .join('/')
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .toLowerCase()
        .replace(/[^a-z]+/g, ' '),
    )
    const isThere = (...words: readonly string[]): boolean =>
      paths.some((path) => words.every((word) => new RegExp(`\\b${word}s?\\b`).test(path)))
    const said: string[] = []
    for (const { text } of ASKED) {
      for (const kind of [undefined, 'loop', 'one-shot']) {
        const asked = { text, from: 'library', limit: 5, ...(kind && { kind }) }
        const head = headOf((await callTool(findSoundsTool, asked, host)).text)
        const none = /^There is no ("[^"]+") in the library/.exec(head)?.[1]
        if (none && isThere(...wordsOf(none))) said.push(`${text}: ${head}`)
        const [, thing = '', words = ''] =
          /^(No "[^"]+"|Nothing) in the library is called (.*?),? or anything like/.exec(head) ?? []
        for (const word of wordsOf(words)) {
          if (isThere(...wordsOf(thing), word)) said.push(`${text}: ${head}`)
        }
      }
    }
    expect(said).toEqual([])
  })
})
