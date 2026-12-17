// What the examples of a game's sound are done with. A bank is looked through
// to the last thing that it names, and nothing of it is made. The code of a
// page is run on the files that were baked before it, with stand-ins for what
// a browser has: no sound comes out of it, and every name and every file that
// it asks for has to be there.
//
// And what a bank and a script can say is looked for on the pages that tell it.

import { runInNewContext } from 'node:vm'

import { type JsonValue } from '../../core/json'
import {
  createGameAudio,
  type GameAudio,
  type GameAudioOptions,
  type GameBank,
  readBank,
} from '../../game'
import { decode } from '../../game/__tests__/support'
import { asAudioContext } from '../context'
import { thingsOf } from '../game/things'
import { type Issue } from '../issues'
import { GUIDE_PAGES } from '../tools/guide/pages.gen'
import { type ToolHost } from '../tools/host'
import { contextOf, RATE } from './context-support'
import { type HeldGames, loaderOf } from './game-support'

/** A bank as the tools read it, with all that is wrong with it and with what it names. */
export async function readWhole(
  written: JsonValue,
  host: ToolHost,
): Promise<{ readonly bank?: GameBank; readonly issues: readonly Issue[] }> {
  const { value, issues } = readBank(written)
  if (!value) return { issues }
  const { issues: inside, missing } = await thingsOf(value, host)
  const unheard = [...missing].map(([path, message]): Issue => ({ kind: 'wrong', path, message }))
  return { bank: value, issues: [...issues, ...inside, ...unheard] }
}

/**
 * What these pages of the guide do not tell, of all that can be written in a
 * place. A reader names that itself where something stands that it does not know.
 */
export function untoldIn(topics: readonly string[], issues: readonly Issue[]): string[] {
  const pages = GUIDE_PAGES.filter(({ topic }) => topics.includes(topic))
  const told = pages.map(({ text }) => text).join('\n')
  const fields = issues.flatMap(({ message }) => {
    const [, known = ''] = /, where (.+) can stand/.exec(message) ?? []
    return known.split(/, | and /)
  })
  return [...new Set(fields)].filter(
    (field) => !told.includes(`"${field}"`) && !told.includes(`\`${field}\``),
  )
}

/** What the code of a page begins with, which here is handed to it. */
const IMPORT = "import { createGameAudio } from '@kieranklaassen/live-mix/game'\n"
/** Where a page finds the folders of `bake_game_audio`, once they lie beside it. */
const FOLDERS = '/game_audio/'

/** Runs the code of a page on what was baked, and answers with what it asked for and did not get. */
export async function lackedBy(code: string, files: HeldGames['files']): Promise<string[]> {
  if (!code.startsWith(IMPORT)) return [`does not begin with ${IMPORT.trim()}`]
  /** Where in the folders a page finds what it asks for at an address. */
  const placeOf = (address: string): string => {
    const place = address.replace(FOLDERS, '')
    if (!address.startsWith(FOLDERS) || !files.has(place)) {
      throw new Error(`there is no file ${address}`)
    }
    return place
  }
  const made: GameAudio[] = []
  const load = loaderOf(files)
  const context = asAudioContext(contextOf(RATE, { decode }))
  await runInNewContext(`(async () => {${code.slice(IMPORT.length)}})()`, {
    createGameAudio(options: GameAudioOptions) {
      const audio = createGameAudio({
        ...options,
        context: () => context,
        clock: { now: () => 0, every: () => () => undefined },
        load: async (address) => load(placeOf(address)),
      })
      made.push(audio)
      return audio
    },
    fetch: (address: string) =>
      new Promise((resolve) => {
        const text = String(files.get(placeOf(address)))
        resolve({ json: () => JSON.parse(text) as unknown })
      }),
    /** Somebody presses as soon as it is listened for, and every button as soon as it is there. */
    addEventListener: (_: string, press: () => void) => press(),
    document: {
      createElement: () => ({}),
      body: { append: ({ onclick }: { onclick?: () => void }) => onclick?.() },
    },
  })
  if (made.length === 0) return ['makes no sound of a game']
  return made.flatMap((audio) => audio.state().missing)
}
