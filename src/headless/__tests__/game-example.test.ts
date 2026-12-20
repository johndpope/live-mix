// The banks under `examples/banks`, each with a script of its name under
// `examples/scripts`. Whoever writes a bank reads one of them first and copies
// from it, so each has to be right as it stands: nothing in it is mended,
// nothing is to be put right or worth a look, and a game has all of it. What
// the script does asks for everything in its bank, and nothing is wrong with
// how that sounds.

import { readdirSync, readFileSync } from 'node:fs'

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type GameBank, readBank } from '../../game'
import { gameOf } from '../../game/__tests__/support'
import { type Report } from '../report'
import { bakeGameAudio } from '../tools/bake-game-audio'
import { rehearseGameAudio } from '../tools/rehearse-game-audio'
import { callTool } from '../tools/tool'
import { heldGames, loaderOf, UNPACKED } from './game-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

vi.setConfig({ testTimeout: 120_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const EXAMPLES = new URL('../../../examples/', import.meta.url)

const read = (path: string): JsonValue =>
  JSON.parse(readFileSync(new URL(path, EXAMPLES), 'utf8')) as JsonValue

describe.each(readdirSync(new URL('banks/', EXAMPLES)))('the example %s', (file) => {
  const bank = read(`banks/${file}`)
  /** The layers that come in now and then, which may be not once in so short a time. */
  const byChance = Object.entries(readBank(bank).value?.music ?? {}).flatMap(
    ([music, { layers = {} }]) =>
      Object.entries(layers).flatMap(([layer, { chance = 1 }]) =>
        chance < 1 ? [`music.${music}.layers.${layer}`] : [],
      ),
  )
  const { games, files } = heldGames(UNPACKED)
  const host = hostOf({ games })

  it('is rehearsed as it stands, with all that is in it and nothing to put right', async () => {
    const asked = { bank, script: read(`scripts/${file}`), seconds: 42 }
    const { text, data, failed } = await callTool(rehearseGameAudio, asked, host)
    if (failed) throw new Error(text)
    expect(text).toContain('no problem found')
    for (const word of ['mended', 'worth a look', 'missing']) expect(text).not.toContain(word)
    const { game } = (data as unknown as { readonly report: Report }).report
    const silent = game?.sounds.filter(({ played }) => played === 0)
    expect(silent).toEqual([])
    expect(game?.layers).not.toEqual([])
    expect(game?.neverIn.filter((path) => !byChance.includes(path))).toEqual([])
  })

  it('is baked as it stands, and a game has all that is in it', async () => {
    const { text, failed } = await callTool(bakeGameAudio, { bank }, host)
    if (failed) throw new Error(text)
    for (const word of ['mended', 'did not come with', 'worth a look', 'to put right']) {
      expect(text).not.toContain(word)
    }

    const folder = [...files.keys()][0].split('/')[0]
    const baked = JSON.parse(String(files.get(`${folder}/bank.json`))) as GameBank
    const { music = {}, ambience = {}, sounds = {}, stings = {}, lines = {} } = baked
    const names = { music, ambience, sounds, stings, lines }
    const { audio, at, render } = await gameOf(1, baked, {
      ...{ base: `${folder}/`, load: loaderOf(files) },
      names: Object.fromEntries(
        Object.entries(names).map(([kind, its]) => [kind, Object.keys(its)]),
      ),
    })
    at(0, (game) => game.music(Object.keys(music)[0]))
    await render()
    expect(audio.state()).toMatchObject({ missing: [], music: { playing: Object.keys(music)[0] } })
  })
})
