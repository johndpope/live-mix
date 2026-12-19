// What an answer says where nothing is what was asked for, and what it then shows. Songs are
// called after trains and walks and doors, and a loop of a guitar is not near to a train for
// that. Who asks for steps in the snow is told that there are none, and is shown another walk
// that somebody recorded, but no beat whose title has the word.

import { describe, expect, it, vi } from 'vitest'
import { type JsonObject } from '../../core/json'
import { type Making } from '../../library/__tests__/made-sounds'
import { findSoundsTool } from '../tools/find-sounds'
import { callTool } from '../tools/tool'
import { hostOf, libraryOf, listed } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })

type File = readonly [path: string, making?: Making]

/** Asks a library with these files, and gives what was said and the names of what was told of. */
async function ask(
  files: readonly File[],
  text: string,
  args: JsonObject = { from: 'library' },
  rejected?: string,
): Promise<{ text: string; own: string[] }> {
  const all = files.map(([path, making], i) =>
    listed(`${path}.wav`, { number: 1 + i, seconds: 1, ...making }),
  )
  const library = libraryOf({ '/sounds': all })
  for (const { found } of all) {
    if (found.place.path !== `${rejected}.wav`) continue
    await library.correct(found.id, { by: 'person', rejected: 'dull' })
  }
  const answer = await callTool(findSoundsTool, { text, ...args }, hostOf({ library }))
  if (answer.failed) throw new Error(answer.text)
  const { library: own } = answer.data as unknown as { library: { name: string }[] }
  return { text: answer.text, own: own.map(({ name }) => name) }
}
const paragraphsOf = (text: string): string[] => text.split('\n\n')
const NEAR = 'Nothing in the library comes near to it.'

/** Eight seconds of music with a stroke on every second of it. */
const LOOP: Making = {
  seconds: 8,
  heard: { onsetsSec: [0, 1, 2, 3, 4, 5, 6, 7], loop: { value: true, sure: 0.9 } },
}
/** Music whose names say what each is played on, or at which tempo it goes. */
const SONGS: readonly File[] = [
  ['Hazel Songs/Loops/HZS_90_Walking In Amber_Am', LOOP],
  ['Hazel Songs/Loops/HZS_90_Late Train_C', LOOP],
  ['Hazel Songs/Guitar Loops/Copper Train Guitar 100bpm', LOOP],
  ['Hazel Songs/Keys/Clock Tower Keys 90bpm', LOOP],
  ['Hazel Songs/Loops/Door Policy Drum Loop 124bpm', LOOP],
  ['Hazel Songs/Synths/Garden Gate Stab'],
  ['Hazel Songs/Drums/Kick Knock 01'],
]

describe('a thing that only the title of some music says', () => {
  it('is not in the library, and what comes with the package is told', async () => {
    const { text, own } = await ask(SONGS, 'footsteps', {})
    expect(own).toEqual([])
    expect(paragraphsOf(text)[0]).toBe('Nothing in the library is that.')
    expect(paragraphsOf(text)[1]).toMatch(/^What comes with Live Mix:\n- /)
  })

  it.each([
    ['a train', 'Copper Train Guitar 100bpm'],
    ['a ticking clock', 'Clock Tower Keys 90bpm'],
    ['a door closing', 'Door Policy Drum Loop 124bpm'],
  ])('is no such thing: "%s"', async (asked, title) => {
    const { text, own } = await ask(SONGS, asked)
    expect(own).toEqual([])
    expect(text).not.toContain('In the library')
    expect(text).not.toContain('The nearest')
    // Whoever meant the title finds it all the same.
    const titles = paragraphsOf(text).find((part) => part.startsWith('Only called so'))
    expect(titles).toContain(`"${title}"`)
  })

  it.each([
    ['a wolf howling', 'Wolf In Amber'],
    ['frogs', 'Frog Parade'],
    ['an elephant', 'Slow Elephant'],
    ['an ambulance', 'Late Ambulance'],
    ['a lawnmower', 'Lawnmower Street'],
    ['a sword', 'Copper Sword'],
    ['a sneeze', 'Sneeze Again'],
  ])('is no animal, no machine and nothing that somebody does: "%s"', async (asked, title) => {
    const files: readonly File[] = [...SONGS, [`Hazel Songs/Loops/HZS_90_${title}_Am`, LOOP]]
    const { text, own } = await ask(files, asked)
    expect(own).toEqual([])
    expect(text).not.toContain('In the library')
    // What was recorded of it is found.
    const recorded = await ask([...files, [`Outside/${title} 03`, { seconds: 5 }]], asked)
    expect(recorded.own[0]).toBe(`${title} 03`)
  })

  it.each([
    ...['somebody walking', 'walking through snow', 'a horse walking', 'a man walking on gravel'],
    'a person who walks down the stairs',
  ])('is not near for what somebody does in it: "%s"', async (asked) => {
    const { text, own } = await ask(SONGS, asked)
    expect(own).toEqual([])
    expect(text).not.toContain('Walking In Amber')
    expect(paragraphsOf(text)[0]).toMatch(`Nothing is really that. ${NEAR} `)
  })

  it('is found by more words of the title, and by one that is no thing of the world', async () => {
    expect((await ask(SONGS, 'late train')).own).toContain('HZS_90_Late Train_C')
    expect((await ask(SONGS, 'clock tower')).own).toContain('Clock Tower Keys 90bpm')
    expect((await ask(SONGS, 'amber')).own).toEqual(['HZS_90_Walking In Amber_Am'])
    expect((await ask(SONGS, 'walking in amber')).own).toEqual(['HZS_90_Walking In Amber_Am'])
  })
})

describe('what somebody recorded', () => {
  const RECORDED: readonly File[] = [
    ...SONGS,
    ['Outside/Slow Train 03', { seconds: 20 }],
    ['Outside/Walking On Gravel 02', { seconds: 12 }],
    // Steps are as even as a beat, and a tempo that was only measured makes no music of them.
    [
      'Outside/Somebody Walking 04',
      { ...LOOP, heard: { ...LOOP.heard, tempo: { value: { bpm: 112, beats: 15 }, sure: 0.8 } } },
    ],
  ]

  it('is the thing', async () => {
    expect((await ask(RECORDED, 'a train')).own).toEqual(['Slow Train 03'])
    expect((await ask(RECORDED, 'footsteps')).own.sort()).toEqual([
      'Somebody Walking 04',
      'Walking On Gravel 02',
    ])
  })

  it('is near where it is the like of that', async () => {
    const { text } = await ask(RECORDED, 'walking through snow')
    const nearest = paragraphsOf(text).find((part) => part.startsWith('The nearest'))
    expect(nearest).toContain('"Walking On Gravel 02"')
    expect(nearest).not.toContain('Amber')
  })

  it('is told without what is only called so, also where something else was rejected', async () => {
    const files: readonly File[] = [...SONGS, ['Outside/Passing By 02', { seconds: 12 }]]
    for (const rejected of [undefined, 'Hazel Songs/Drums/Kick Knock 01']) {
      const { text } = await ask(files, 'a passing train', { from: 'library' }, rejected)
      expect(text).toContain('The nearest in the library:\n- lib:')
      expect(text).toContain('"Passing By 02"')
      expect(text).not.toMatch(/Only called so|Late Train/)
    }
  })
})

describe('a thing that is asked for by what happens to it', () => {
  it('is not said to be there and not to tell which one it is', async () => {
    const files: readonly File[] = [
      ['Foley/Glass Clink 02'],
      ['Foley/Wood Creak 01'],
      ['Drums/Kick Alder'],
      ['Pads/Warm Pad Birch'],
    ]
    const { text } = await ask(files, 'breaking glass')
    expect(paragraphsOf(text)[0]).toMatch(/^There is no "breaking glass" in the library\./)
    expect(text).not.toContain('does not tell which one it is')
  })
})

describe('where nothing is near', () => {
  it('that is said', async () => {
    const door = await ask([['Drums/Kick Knock 01'], ['Synths/Garden Gate Stab']], 'a door closing')
    expect(paragraphsOf(door.text)[0]).toBe(
      `There is no "door" in the library. ${NEAR} sound_folders tells what there is in the library.`,
    )
    expect(door.text).not.toMatch(/Kick Knock|Garden Gate/)
    expect(paragraphsOf((await ask(SONGS, 'a train')).text)[0]).toMatch(
      `Nothing is really that. ${NEAR} `,
    )
  })

  it('nothing is told that only does not say whose voice it is', async () => {
    const { text } = await ask([['Drums/Kick Alder'], ['Drums/Snare Birch']], 'male vocal')
    expect(paragraphsOf(text)[0]).toMatch('There is no "vocal" in the library. ')
    expect(text).not.toMatch(/The nearest|Kick Alder|Snare Birch/)
  })

  it('that is left out where something is, and where no word of it is known at all', async () => {
    const trumpet = await ask([['Pads/Warm Pad Alder'], ['Bass/Sub Birch']], 'trumpet')
    expect(trumpet.text).toContain('The nearest in the library:')
    expect(trumpet.text).not.toContain(NEAR)
    expect((await ask(SONGS, 'qwertzuiop')).text).not.toContain(NEAR)
  })
})
