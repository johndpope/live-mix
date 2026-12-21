// A library that a page or a program brings for itself. What came to the type
// later on it need not have. How much is in a folder takes a look at every sound
// that there is, and one that can say which folders were named without that is
// asked for no more by whoever only has to know where something lies.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { tone } from '../../library/__tests__/fixtures/made-audio'
import { addSounds } from '../tools/add-sounds'
import { describeSoundsTool } from '../tools/describe-sounds'
import { fetchSounds } from '../tools/fetch-sounds'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { labelSound } from '../tools/label-sound'
import {
  type LibraryFolder,
  type LibraryRoot,
  type OwnInstruments,
  type ToolLibrary,
} from '../tools/library'
import { makeInstrument } from '../tools/make-instrument'
import { makeMusic } from '../tools/make-music'
import { Making } from '../tools/making'
import { memoryRecords } from '../tools/records'
import { callTool, type HeadlessTool } from '../tools/tool'
import { trySounds } from '../tools/try-sounds'
import { answerOf, beep, DISK, MORE, PACKS, pieceOf } from './rejections-support'
import { type Disk, filed, hostOf, libraryOf } from './tools-support'

const LONE = 'Lone Kick'
const FILES: Disk = {
  ...DISK,
  [PACKS]: [...DISK[PACKS], filed(`${LONE}.wav`, beep(50))],
  [MORE]: [
    ...DISK[MORE],
    filed('Fetched/Rain.wav', { channels: [tone(0.3, 300)], sampleRate: 8000 }),
  ],
}

/** A folder with no word of what is in it. */
const rootOf = (folder: LibraryFolder): LibraryRoot => {
  const { id, path, name, there, lookedMs, scanning, waiting } = folder
  return { id, path, name, there, lookedMs, scanning, waiting }
}

const NONE_MADE: OwnInstruments = {
  folder: '/home/me/instruments',
  named: () => undefined,
  byId: () => undefined,
  text: () => Promise.reject(new Error('none was made')),
  keep: () => Promise.reject(new Error('none is made here')),
}

/** One who turned down a folder, a series and a sound, with a library that is changed so. */
async function hostWith(changed: (plain: ToolLibrary) => ToolLibrary): Promise<ToolHost> {
  const library = { ...libraryOf(FILES), instruments: NONE_MADE }
  const host: ToolHost = {
    ...hostOf({ library: changed(library), records: memoryRecords() }),
    fetchSounds: () =>
      Promise.resolve({ folder: MORE, file: `${MORE}/Fetched/Rain.wav`, bytes: 900, left: [] }),
  }
  await answerOf(keepVerdict, { reject: ['Hits/808'], whole: 'folder', said: 'too much' }, host)
  await answerOf(keepVerdict, { reject: ['Packs/Kicks/Kick 1'], whole: 'series' }, host)
  await answerOf(keepVerdict, { reject: ['Soft Upright'], said: 'dull' }, host)
  return host
}

const CALLS: readonly (readonly [what: string, tool: HeadlessTool, args: JsonObject])[] = [
  ['a search', findSoundsTool, { text: 'kick', from: 'library' }],
  ['a search in a folder', findSoundsTool, { text: 'kick', in: 'More Packs/Kicks' }],
  ['a search in a folder that is not there', findSoundsTool, { text: 'kick', in: 'Kiks' }],
  ['what is told of one by its path', describeSoundsTool, { sounds: ['Packs/Kicks/Kick 2'] }],
  ['what is told of one in the named folder', describeSoundsTool, { sounds: [LONE] }],
  ['a piece', makeMusic, { piece: pieceOf({ hit: { sound: 'Packs/Kicks/Kick 2' } }), check: true }],
  ['a trial', trySounds, { sounds: [LONE] }],
  ['a no', keepVerdict, { reject: ['More Packs/Kicks/Kick 2'], whole: 'folder' }],
  ['what was turned down', keepVerdict, {}],
  ['a label', labelSound, { sound: LONE, family: 'snare' }],
  ['what was fetched', fetchSounds, { link: 'https://sounds.example/rain.wav', name: 'Rain' }],
  ['an instrument', makeInstrument, { name: 'lone', drums: { kick: LONE }, check: true }],
  ['a folder that is looked through again', addSounds, { folder: PACKS }],
  ['a folder that is taken out', addSounds, { folder: MORE, forget: true }],
]

describe('a library of a program itself', () => {
  it.each(CALLS)('is not asked how much is in a folder for %s', async (_, tool, args) => {
    let counted = 0
    const host = await hostWith((plain) => ({
      ...plain,
      folders: () => {
        counted += 1
        return plain.folders()
      },
      roots: () => plain.folders().map(rootOf),
    }))
    counted = 0
    const answer = await callTool(tool, args, host)
    expect(answer).toEqual(await callTool(tool, args, await hostWith((plain) => plain)))
    expect(counted).toBe(0)
  })

  it('is not asked how much is in a folder for how far it is with one', async () => {
    const plain = libraryOf(FILES)
    const askedFor = async (isThere: boolean): Promise<string> => {
      const library: ToolLibrary = {
        ...plain,
        add: () => new Promise(() => undefined),
        folders: () => {
          throw new Error('nobody has to count')
        },
        roots: () =>
          plain.folders().map((folder) => ({
            ...rootOf(folder),
            ...(folder.path === MORE && { scanning: true, waiting: 12 }),
            ...(folder.path === PACKS && { there: isThere }),
          })),
      }
      const host = hostOf({ library, making: new Making(1) })
      return (await callTool(addSounds, { folder: PACKS }, host)).text
    }
    const text = await askedFor(true)
    expect(text).toContain(`"${PACKS}" is in the library, and is not looked through again yet:`)
    expect(text).toContain(`"${MORE}" is read before it, with 12 files left.`)
    expect(text).toContain('can be played')
    // What lies on a disk that is not connected is in the library as well, and nobody can play it.
    const away = await askedFor(false)
    expect(away).toContain(`"${PACKS}" is not looked through yet:`)
    expect(away).not.toContain('can be played')
  })

  it.each(CALLS)('is opened before it is asked for %s', async (_, tool, args) => {
    const host = await hostWith((plain) => plain)
    // Nothing is known of it until then.
    const library = { ...libraryOf(FILES, []), instruments: NONE_MADE }
    const refresh = async (): Promise<void> => {
      for (const folder of Object.keys(FILES)) await library.add(folder)
    }
    const answer = await callTool(tool, args, { ...host, library: { ...library, refresh } })
    expect(answer).toEqual(await callTool(tool, args, await hostWith((plain) => plain)))
  })

  it.each(CALLS)('need not say what was rejected in it for %s', async (_, tool, args) => {
    const host = await hostWith(({ rejected: _rejected, ...before }) => before)
    const answer = await callTool(tool, args, host)
    expect(answer).toEqual(await callTool(tool, args, await hostWith((plain) => plain)))
  })
})
