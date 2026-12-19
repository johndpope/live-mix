// What is wrong in a blind reel is for a person to find. Whatever plays one is
// measured, and that tells it as well as measuring the reel would. So none of
// the tools that make something plays one, by its name or by its file, and
// none reads its notes.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { noise } from '../../library/__tests__/fixtures/made-audio'
import { asDocument } from '../listening/kept'
import { BLIND_QUESTION } from '../listening/questions'
import { bakeGameAudio } from '../tools/bake-game-audio'
import { type ToolHost } from '../tools/host'
import { makeMusic } from '../tools/make-music'
import { makeProfile } from '../tools/make-profile'
import { makeSound } from '../tools/make-sound'
import { readNotes } from '../tools/read-notes'
import { rehearseGameAudio } from '../tools/rehearse-game-audio'
import { callTool, type HeadlessTool, type ToolAnswer } from '../tools/tool'
import { trySounds } from '../tools/try-sounds'
import { heldGames, withFiles } from './game-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'
import { workOf } from './works-cases'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const PLAIN = 'reel-of-in-doubt@1'
const BLIND = 'reel-of-in-doubt@2'
const fileOf = (name: string): string => `/out/reel-of-in-doubt/${name}.wav`
/** A file of somebody's own, which has the title of such a reel for its name and no version of it. */
const OWN = '/home/me/reel-of-in-doubt.wav'
const SAID = `${BLIND} is a blind reel, and is not measured: what is wrong in it is for the person to find. Once every place of it has an answer, keep_verdict {"of":"${BLIND}"} tells what each was.`

let host: ToolHost
beforeEach(async () => {
  const audio = { channels: [noise(3, 0.3)], sampleRate: 44_100 }
  const files = { [fileOf(PLAIN)]: audio, [fileOf(BLIND)]: audio, [OWN]: audio }
  host = hostOf({ ...withFiles(files), games: heldGames().games })
  const title = 'Reel of In doubt'
  const its = { title, of: 'in-doubt@1', places: [{ number: 1, question: BLIND_QUESTION }] }
  for (const document of [its, { ...its, blind: true as const }]) {
    const { report, ...work } = workOf(title, 1, 'reel')
    const whole = { ...report.whole, ...{ loudness: -20, peak: -6, range: 3, seconds: 12 } }
    await host.works.keep(
      { ...work, document: asDocument(document), report: { ...report, whole } },
      [audio],
    )
  }
})

const bankOf = (sound: string): JsonObject => ({ title: 'Quay', sounds: { it: { sound } } })

/** What can play a sound that a call names, the field that names it, and the call. */
const WAYS: readonly [string, HeadlessTool, string, (sound: string) => JsonObject][] = [
  [
    'a layer of a sound',
    makeSound,
    'layers.it.sound: ',
    (sound) => ({
      sound: { title: 'Cut', seconds: 1, layers: { it: { kind: 'recorded', sound, start: 1 } } },
    }),
  ],
  [
    'a part of a piece',
    makeMusic,
    'parts.it.sound: ',
    (sound) => ({
      piece: {
        ...{ title: 'Held', tempo: 120, form: 'A', parts: { it: { sound } } },
        sections: { A: { bars: 1, play: { it: { hold: true } } } },
      },
    }),
  ],
  ['a trial', trySounds, '', (sound) => ({ sounds: [sound, 'sub-bass'] })],
  [
    'a rehearsal of a game',
    rehearseGameAudio,
    'sounds.it.sound: ',
    (sound) => ({ bank: bankOf(sound), script: [{ at: 0, play: 'it' }] }),
  ],
  ['the files of a game', bakeGameAudio, 'sounds.it.sound: ', (sound) => ({ bank: bankOf(sound) })],
]

describe('a blind reel', () => {
  describe.each(WAYS)('is not played by %s', (_, tool, field, args) => {
    const call = (sound: string): Promise<ToolAnswer> => callTool(tool, args(sound), host)

    it.each([
      ['its name', BLIND],
      ['its only variation', `${BLIND}-1`],
      ['its file', fileOf(BLIND)],
      ['its file, as a disk has it that does not tell capitals apart', fileOf(BLIND).toUpperCase()],
    ])('by %s', async (_, sound) => {
      const { text, failed } = await call(sound)
      expect(failed, text).toBe(true)
      expect(text).toContain(`: one thing is wrong.\n- ${field}${SAID}`)
    })

    it('and a plain one is, and a file that only has its title', async () => {
      for (const sound of [PLAIN, fileOf(PLAIN), OWN]) {
        const { text, failed } = await call(sound)
        expect(failed, text).toBeUndefined()
      }
    })
  })

  it('has no notes to read, by its name, its title or its file', async () => {
    const itsOnly = `${BLIND}-1`
    for (const of of [BLIND, itsOnly, 'reel-of-in-doubt', 'Reel of In doubt', fileOf(BLIND)]) {
      expect(await callTool(readNotes, { of }, host), of).toEqual({ text: SAID, failed: true })
    }
    // A plain one has, and so has a file that only has its title.
    for (const of of [PLAIN, fileOf(PLAIN), OWN]) {
      const { text, failed } = await callTool(readNotes, { of }, host)
      expect(failed, text).toBeUndefined()
    }
  })

  it('is no layer by its title either, which means the newest', async () => {
    const [, tool, field, args] = WAYS[0]
    const { text } = await callTool(tool, args('Reel of In doubt'), host)
    expect(text).toContain(`: one thing is wrong.\n- ${field}${SAID}`)
  })

  it('goes into a profile, by its name and by its file, as figures of all of it', async () => {
    for (const [name, sound] of [
      ['by name', BLIND],
      ['by file', fileOf(BLIND)],
    ]) {
      const { text, failed } = await callTool(makeProfile, { name, of: [sound] }, host)
      expect(failed, text).toBeUndefined()
    }
    const kept = (await host.records?.all('profiles'))?.map(({ record }) => record.tracks)
    expect(kept).toHaveLength(2)
    expect(kept?.[1]).toEqual(kept?.[0])
  })

  it('is no spoken line of a game', async () => {
    const lines = { hello: { file: `${BLIND}.wav` }, bye: { file: `${PLAIN}.wav` } }
    const args = { bank: { title: 'Quay', lines }, folder: '/out/reel-of-in-doubt' }
    const { text } = await callTool(bakeGameAudio, args, host)
    expect(text).toContain('made: lines.bye\n')
    expect(text).toContain(`- lines.hello: It is not in there. ${SAID}`)
  })
})
