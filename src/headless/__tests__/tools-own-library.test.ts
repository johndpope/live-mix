// A library that a page or a program brings for itself. What came to the type
// later on it need not have. How much is in a folder takes a look at every sound
// that there is, and one that can say which folders were named without that is
// asked for no more by whoever only has to know where something lies.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { tone } from '../../library/__tests__/fixtures/made-audio'
import { describeSoundsTool } from '../tools/describe-sounds'
import { fetchSounds } from '../tools/fetch-sounds'
import { findSoundsTool } from '../tools/find-sounds'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { labelSound } from '../tools/label-sound'
import { type ToolLibrary } from '../tools/library'
import { makeMusic } from '../tools/make-music'
import { memoryRecords } from '../tools/records'
import { callTool, type HeadlessTool } from '../tools/tool'
import { trySounds } from '../tools/try-sounds'
import { answerOf, beep, DISK, MORE, PACKS, pieceOf } from './rejections-support'
import { type Disk, filed, hostOf, libraryOf, listed } from './tools-support'

const LONE = 'Lone Kick'
const FILES: Disk = {
  ...DISK,
  [PACKS]: [...DISK[PACKS], filed(`${LONE}.wav`, beep(50))],
  [MORE]: [
    ...DISK[MORE],
    filed('Fetched/Rain.wav', { channels: [tone(0.3, 300)], sampleRate: 8000 }),
  ],
}

/** One who turned down a folder, a series and a sound, with a library that is changed so. */
async function hostWith(changed: (plain: ToolLibrary) => ToolLibrary): Promise<ToolHost> {
  const host: ToolHost = {
    ...hostOf({ library: changed(libraryOf(FILES)), records: memoryRecords() }),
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
      roots: () => plain.folders().map(({ id, path, name }) => ({ id, path, name })),
    }))
    counted = 0
    const answer = await callTool(tool, args, host)
    expect(answer).toEqual(await callTool(tool, args, await hostWith((plain) => plain)))
    expect(counted).toBe(0)
  })

  it.each(CALLS)('need not say what was rejected in it for %s', async (_, tool, args) => {
    const host = await hostWith(({ rejected: _rejected, ...before }) => before)
    const answer = await callTool(tool, args, host)
    expect(answer).toEqual(await callTool(tool, args, await hostWith((plain) => plain)))
  })
})
