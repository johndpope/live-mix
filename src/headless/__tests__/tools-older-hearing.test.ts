// What a person hears of an update: the version before has read their folders,
// and nothing is read again by itself. Whoever looks at the folders sees which
// they are, and whoever searches is told once.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { findSoundsTool } from '../tools/find-sounds'
import { type LibraryFolder, type ToolLibrary } from '../tools/library'
import { soundFoldersTool } from '../tools/sound-folders'
import { callTool, type HeadlessTool } from '../tools/tool'
import { type Disk, hostOf, libraryOf, listed } from './tools-support'

const PACK = '/home/me/Sunday Pack'
const OTHER = '/home/me/Umbrella Rain'
const DISK: Disk = {
  [PACK]: [1, 2, 3].map((number) => listed(`Hits/Crumb Kick ${number}.wav`, { number })),
  [OTHER]: [listed('Umbrella Rain.wav', { number: 9, seconds: 40 })],
}

/** The library with so much of its folders read by an older version, which it tells a search of once. */
function readByOlder(older: Readonly<Record<string, LibraryFolder['older']>>): ToolLibrary {
  const library = libraryOf(DISK)
  const folders = () =>
    library.folders().map((folder) => ({ ...folder, older: older[folder.path] }))
  let isTold = false
  return {
    ...{ ...library, folders },
    newlyOlder: () => {
      const newly = isTold ? [] : folders().filter((folder) => folder.older)
      isTold = true
      return Promise.resolve(newly)
    },
  }
}

const textOf = async (
  tool: HeadlessTool,
  args: JsonObject,
  library: ToolLibrary,
): Promise<string> => (await callTool(tool, args, hostOf({ library }))).text

describe('the folders that an older version has read', () => {
  it('are told with how much of them it is, what reads them again, and about how long that takes', async () => {
    const library = readByOlder({ [PACK]: { files: 1204, seconds: 170 } })
    const all = await textOf(soundFoldersTool, {}, library)
    const said =
      '1204 files in it were read by an older live-mix, in another way than now. add_sounds with it reads them again, in about 3 minutes.'
    expect(all).toContain(`"${PACK}" has 3 sounds: kick 3. ${said}`)
    expect(all).toContain(`"${OTHER}" has 1 sound: ambience 1.\n`)
    expect(all.split('older live-mix')).toHaveLength(2)
    expect(await textOf(soundFoldersTool, { in: PACK }, library)).toContain(said)
    expect(await textOf(soundFoldersTool, { in: OTHER }, library)).not.toContain('older')
  })

  it.each([
    [1, 'less than a minute'],
    [61, 'about 2 minutes'],
    [7000, 'about 2 hours'],
  ])('take so long that %i s are %s', async (seconds, said) => {
    const library = readByOlder({ [OTHER]: { files: 1, seconds } })
    expect(await textOf(soundFoldersTool, { in: OTHER }, library)).toContain(
      `1 file in it was read by an older live-mix, in another way than now. add_sounds with it reads it again, in ${said}.`,
    )
  })

  it('are told to whoever searches in one line, and only in the first answer', async () => {
    const library = readByOlder({
      [PACK]: { files: 1204, seconds: 170 },
      [OTHER]: { files: 1, seconds: 0.2 },
    })
    const first = await textOf(findSoundsTool, { text: 'kick' }, library)
    const told = first.split('\n').filter((line) => line.includes('older live-mix'))
    expect(told).toEqual([
      `An older live-mix has read "${PACK}" and "${OTHER}", so what is said of their sounds can be another thing today. add_sounds with each of them hears them again, in about 3 minutes for all.`,
    ])
    const next = await textOf(findSoundsTool, { text: 'kick' }, library)
    expect(next).toBe(first.replace(`${told[0]}\n\n`, ''))
  })

  it('are told by a search that looks through them, and not by one that looks elsewhere', async () => {
    const library = readByOlder({ [PACK]: { files: 8, seconds: 1 } })
    const elsewhere = await textOf(findSoundsTool, { text: 'kick', from: 'built-in' }, library)
    expect(elsewhere).not.toContain('older')
    expect(await textOf(findSoundsTool, { text: 'kick' }, library)).toContain(
      `An older live-mix has read "${PACK}", so what is said of its sounds can be another thing today. add_sounds with it hears them again, in less than a minute.`,
    )
  })
})
