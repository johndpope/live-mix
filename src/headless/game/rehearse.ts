// A bank played from a script, with no game and no browser: what a game would
// sound like that does what the script says, and all that can be said of it.
// What is asked for is made as a bake makes it, and kept in memory in the place
// of files. So it is played as it was before a file rounds it to 16 bits or
// packs it, and all of it is there from the beginning, which in a game it is not.

import { type PlanarAudio } from '../../core/render/encode'
import { type BankFile, type GameBank } from '../../game/types'
import { inside } from '../fields'
import {
  creditsOf,
  gameProblems,
  type Remark,
  type Report,
  reportSound,
  withoutItsEnd,
} from '../report'
import { type ToolHost } from '../tools/host'
import { type ToolRun } from '../tools/tool'
import { askedIn, isAsked } from './asked'
import { bankOf } from './baked'
import { happened } from './happened'
import { makeThings } from './make-things'
import { type Loaded, playScript } from './play-script'
import { type Script } from './script'
import { type FoundThings } from './things'
import { type Baked, GAME_RATE } from './thing'

/** How much of the way it is when everything is made, and when the script was played. */
const MADE = 0.7
const PLAYED = 0.95

/** What is to be rehearsed. */
export interface RehearsalOrder extends Pick<FoundThings, 'things' | 'missing'> {
  readonly bank: GameBank
  readonly script: Script
}

export interface Rehearsal {
  readonly audio: PlanarAudio
  readonly report: Report
  /** Draws it, as the bytes of a PNG file. */
  readonly picture: () => Promise<Uint8Array>
}

/** Makes what the script asks for, and plays it. */
export async function rehearse(
  { bank, things, missing, script }: RehearsalOrder,
  { workers }: Pick<ToolHost, 'workers'>,
  { signal, onProgress }: ToolRun = {},
): Promise<Rehearsal> {
  const asked = askedIn(script.calls, bank)
  const heard = things.filter((thing) => isAsked(asked, thing))
  const files = new Map<string, Loaded>()
  const baked = new Map<string, Baked>()
  const said = new Map<string, readonly string[]>()
  const isSilent = new Set<string>()
  const file = (url: string, loaded: Loaded, frames = 1): BankFile => {
    files.set(url, loaded)
    return { url, start: 0, frames, sampleRate: GAME_RATE }
  }
  await makeThings(
    heard,
    { workers, signal, onProgress: (done, what) => onProgress?.(done * MADE, what) },
    ({ path, kind }, made) => {
      // A sound can have the name that the second variation of another would get, and no number.
      const its = made.sounds.map(({ audio }, number) =>
        file(`${path} ${number}`, audio, audio.channels[0].length),
      )
      baked.set(path, made.baked(its))
      // Music has no figure here. It was measured as the piece that it was made from.
      if (made.loudest === null && kind !== 'music') isSilent.add(path)
      else said.set(path, made.said)
    },
  )
  // A line that nobody has recorded yet stays in the bank, so that the engine says what it says in a game.
  for (const [name, line] of Object.entries(bank.lines ?? {})) {
    const path = inside('lines', name)
    const why = missing.get(path)
    if (why !== undefined) baked.set(path, { files: [file(line.file ?? name, { missing: why })] })
  }
  // One that nobody asks for may call for sounds that were not made, and none of them is missed.
  const ambience = Object.entries(bank.ambience ?? {}).filter(([name]) => asked.ambience.has(name))
  const shipped = bankOf({ ...bank, ambience: Object.fromEntries(ambience) }, baked)
  const names = Object.fromEntries(Object.entries(asked).map(([list, its]) => [list, [...its]]))
  const played = await playScript(
    { bank: shipped.bank, files, names, script },
    {
      signal,
      onProgress: (done) => onProgress?.(MADE + done * (PLAYED - MADE), 'playing the script'),
    },
  )
  const { audio } = played
  onProgress?.(PLAYED, 'measuring')
  const title = bank.title ?? 'Rehearsal'
  const { report: measured, picture } = await reportSound(title, { audio }, { workers, signal })
  // Where the script ends nothing has to have come to an end.
  const report = withoutItsEnd(measured)
  const game = {
    ...happened(played, script, bank, asked, shipped.bank),
    silent: heard.map(({ path }) => path).filter((path) => isSilent.has(path)),
  }
  const remarks = heard.flatMap(({ path }): Remark[] => {
    const more = shipped.said.get(path)
    return [...(said.get(path) ?? []), ...(more === undefined ? [] : [more])].map((each) => ({
      code: 'as_made',
      said: `${path}: ${each}`,
    }))
  })
  return {
    audio,
    report: {
      ...report,
      problems: [...gameProblems(game, bank.mix), ...report.problems],
      remarks: [...remarks, ...report.remarks],
      game,
      ...creditsOf(heard.flatMap(({ uses }) => uses)),
    },
    picture,
  }
}
