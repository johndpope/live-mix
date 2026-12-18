// The four tools that only read. A client may let a model call these without asking the
// person, since they say of themselves that they change nothing. Here they are called on
// a host that has a library, works and records, and on which only reading can be done:
// whatever else one of them asks for is written down, and refused.

import { expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type ToolHost } from '../tools/host'
import { type OwnInstruments } from '../tools/library'
import { HEADLESS_TOOLS } from '../tools/list'
import { Making } from '../tools/making'
import { memoryWorks } from '../tools/memory-works'
import { memoryRecords } from '../tools/records'
import { callTool } from '../tools/tool'
import { hostOf, kitOf, libraryOf, listed } from './tools-support'
import { soundOf, workOf } from './works-cases'

const LIBRARY = libraryOf({
  '/home/me/Sounds': [
    listed('Drums/Dusty Break 92bpm.wav', { number: 1, seconds: (8 * 60) / 92 }),
    listed('Drums/Kick 1.wav', { number: 2, seconds: 0.5 }),
    listed('Drums/Snare 1.wav', { number: 3, seconds: 0.5 }),
    kitOf('Drums/Small Kit.sfz', [
      [36, 2],
      [38, 3],
    ]),
  ],
})

/** The host, and a list of what was asked of it beside what can be read. */
async function readable(): Promise<{ host: ToolHost; asked: string[] }> {
  const asked: string[] = []
  const refuse = (name: string) => (): never => {
    asked.push(name)
    throw new Error(`"${name}" was asked of a host that can only be read`)
  }
  // What is not named is refused, so that whatever a host can do later counts as writing until it is.
  const only = <T extends object>(part: T, ...names: readonly (keyof T & string)[]): T =>
    new Proxy(part, {
      get: (its, name) => {
        const value: unknown = Reflect.get(its, name)
        if (typeof value !== 'function') return value
        return names.some((each) => each === name)
          ? (value.bind(its) as unknown)
          : refuse(String(name))
      },
    })

  const works = memoryWorks()
  await works.keep(workOf('Harbour at six'), [soundOf(1)])
  await works.draft({ kind: 'piece', title: 'Not made yet', document: { title: 'Not made yet' } })
  const instruments: OwnInstruments = {
    ...{ folder: '/home/me/.live-mix/instruments', named: () => undefined, byId: () => undefined },
    ...{ text: refuse('text'), keep: refuse('keep') },
  }
  return {
    asked,
    host: hostOf({
      library: only(
        { ...LIBRARY, instruments },
        ...(['refresh', 'folders', 'search', 'get', 'rejected', 'missing', 'audio'] as const),
        'credit',
      ),
      works: only(works, 'open', 'newest', 'all', 'audio', 'picture'),
      records: only(memoryRecords(), 'all', 'get'),
      making: only(new Making(Infinity), 'has', 'names', 'hasOrder', 'join'),
      games: { folder: refuse('folder') },
      ...{ openFile: refuse('openFile'), hearFile: refuse('hearFile') },
      ...{ openFolder: refuse('openFolder'), fetchSounds: refuse('fetchSounds') },
    }),
  }
}

const CALLS: Readonly<Record<string, readonly JsonObject[]>> = {
  music_guide: [{}, { topic: 'mixing' }],
  find_sounds: [
    { text: 'a dusty kick' },
    { text: 'drums', kind: 'loop', from: 'library', tempo: 88, key: 'A minor' },
    { like: 'Kick 1' },
    { text: 'harbour', from: 'made' },
  ],
  sound_folders: [{}, { in: 'Drums' }],
  describe_sounds: [
    { sounds: ['Dusty Break 92bpm', 'Kick 1', 'Small Kit'], tempo: 88, key: 'A minor' },
    { sounds: ['harbour-at-six', 'not-made-yet@draft', 'felt-piano', 'tape: Hot glue', 'owl'] },
  ],
}

it('are these, and each of them answers', () => {
  const reading = HEADLESS_TOOLS.filter(({ reach }) => reach === 'read')
  expect(reading.map(({ name }) => name)).toEqual(Object.keys(CALLS))
})

it.each(Object.entries(CALLS))(
  '%s writes nothing, opens no file and asks nobody',
  async (name, sent) => {
    const tool = HEADLESS_TOOLS.find((each) => each.name === name)
    if (!tool) throw new Error(`there is no tool ${name}`)
    const { host, asked } = await readable()
    for (const args of sent) {
      const { text, failed } = await callTool(tool, args, host)
      expect(failed, `${JSON.stringify(args)}: ${text}`).toBeUndefined()
    }
    expect(asked).toEqual([])
  },
)
