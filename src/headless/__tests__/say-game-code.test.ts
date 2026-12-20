// The code that the answer of a bake ends with, for whoever builds the game. It says what
// the page of the guide says, with the names of the bank that was baked, and it runs.

import { transform } from 'esbuild'
import { describe, expect, it } from 'vitest'
import { readBank } from '../../game'
import { type GameBank } from '../../game/types'
import { GUIDE_PAGES } from '../tools/guide/pages.gen'
import { baseOf, codeLines, gameCode } from '../tools/say-game-code'

const pageOf = (topic: string): string =>
  GUIDE_PAGES.find((page) => page.topic === topic)?.text ?? ''

/** The bank that the code of the page is of. */
const station = (): GameBank => {
  const [, sent] = /```json rehearse_game_audio\n([^]*?)```/.exec(pageOf('make-game-audio')) ?? []
  const { bank } = JSON.parse(sent) as { bank: GameBank }
  const { value } = readBank(bank)
  if (!value) throw new Error('The bank of the guide cannot be read.')
  return value
}

describe('the code that a bake answers with', () => {
  it('says what the page of the guide says, line by line', () => {
    const page = pageOf('game-code')
    const lines = codeLines('/game_audio/small-station/', station())
    const [, install] = /```sh install\n(.*)\n/.exec(page) ?? []
    expect(lines).toContain(install)
    const [, code] = /```js\n([^]*?)```/.exec(page) ?? []
    const there = code.split('\n')
    const said = gameCode('/game_audio/small-station/', station()).split('\n')
    // The page has more behind the name in a call.
    const upTo = (line: string): string => /^audio\.\w+\('[^']*'/.exec(line)?.[0] ?? line
    const untold = said.filter((line) => !there.some((each) => each.startsWith(upTo(line))))
    expect(untold).toEqual([])
    for (const call of ['music', 'ambience', 'room', 'dial', 'hold', 'play', 'sting', 'say']) {
      expect(said.filter((line) => line.startsWith(`audio.${call}(`))).toHaveLength(1)
    }
  })

  it('has every name of the bank, the first in a call and the others behind it', () => {
    const its = { files: [] }
    const bank = {
      dials: { danger: 0.2, night: 0 },
      sounds: { step: its, "keeper's bell": its, sea: { ...its, held: true } },
      music: { watch: {} },
    } as unknown as GameBank
    expect(gameCode('/a/', bank).split('\n').slice(7)).toEqual([
      '',
      '// How things are. Say it as often as you like, with null for none, and a dial from 0 to 1.',
      "audio.music('watch')",
      "audio.dial('danger', 0.2) // or 'night'",
      'await audio.prepare()',
      '',
      '// What goes on. Say it with every picture: 1.6 seconds after the last word of it, it ends.',
      "audio.hold('sea', 'sea')",
      '',
      '// What happens once.',
      "audio.play('step') // or \"keeper's bell\"",
    ])
  })

  it('names twelve of a kind behind the first and counts the rest', () => {
    const names = Array.from({ length: 16 }, (_, i) => `step ${i + 1}`)
    const sounds = Object.fromEntries(names.map((name) => [name, { files: [] }]))
    const code = gameCode('/a/', { sounds } as unknown as GameBank)
    const [, others] = /^audio\.play\('step 1'\) \/\/ or (.*)$/m.exec(code) ?? []
    expect(others.split(', ')).toEqual([...names.slice(1, 13).map((name) => `'${name}'`), '3 more'])
  })

  it('can be read as code whatever is in the bank, and hands in what the bank needs', async () => {
    const music = { radio: { player: 'radio' }, hurry: { parts: {} } }
    for (const bank of [{}, station(), { music }] as unknown as GameBank[]) {
      const { warnings } = await transform(gameCode('/a/', bank), { loader: 'js', format: 'esm' })
      expect(warnings).toEqual([])
    }
    expect(gameCode('/a/', { music } as unknown as GameBank)).toContain(
      'createGameAudio({ bank, base, players, device })',
    )
  })

  it('has all that it hands in, so it runs as it stands', async () => {
    const live = { hurry: { parts: { bass: {} } } }
    const own = { 'old radio': { player: 'old radio' }, 'wind harp': { player: "wind's harp" } }
    for (const music of [{ watch: {} }, live, own, { ...live, ...own }]) {
      const code = gameCode('/a/', { music } as unknown as GameBank)
      const [, handed = ''] = /createGameAudio\(\{ (.*) \}\)/.exec(code) ?? []
      for (const name of handed.split(', '))
        expect(code).toMatch(new RegExp(`^const ${name} = `, 'm'))
      const { warnings } = await transform(code, { loader: 'js', format: 'esm' })
      expect(warnings).toEqual([])
    }
    const code = gameCode('/a/', { music: live } as unknown as GameBank)
    expect(code).toContain("import { NODE_DEVICES } from '@kieranklaassen/live-mix'")
    expect(code).toContain("import { describeStockWasmDevice } from '@kieranklaassen/live-mix/dsp'")
    const players = gameCode('/a/', { music: own } as unknown as GameBank)
    expect(players).toContain(`'old radio': null, "wind's harp": null`)
  })

  it('finds the folder where the page of the game has it', () => {
    expect(baseOf('/home/me/game/public/game_audio/harbour', 'harbour')).toBe(
      '/game_audio/harbour/',
    )
    expect(baseOf('C:\\game\\game_audio\\harbour', 'harbour')).toBe('/game_audio/harbour/')
    expect(baseOf('/games/harbour', 'harbour')).toBe('/harbour/')
  })
})
