// A bank played from a script, with no game and no browser: what a game would
// sound like that does what the script says, and all that can be said of it.
// What is asked for is made as a bake makes it, and kept in memory in the place
// of files. So it is played as it was before a file rounds it to 16 bits or
// packs it, and all of it is there from the beginning, which in a game it is not.

import { type PlanarAudio } from '../../core/render/encode'
import { GLIDE, wanted } from '../../game/dials'
import { MUSIC } from '../../game/director'
import { type GameAudio } from '../../game/game-audio'
import { type BankFile, type GameBank } from '../../game/types'
import { inside } from '../fields'
import {
  creditsOf,
  gameProblems,
  type GameReport,
  type Remark,
  type Report,
  reportSound,
  withoutItsEnd,
} from '../report'
import { amount, quoted } from '../say'
import { type ToolHost } from '../tools/host'
import { type ToolRun } from '../tools/tool'
import { askedIn, isAsked } from './asked'
import { bankOf } from './baked'
import { happened } from './happened'
import { makeThings } from './make-things'
import { type Loaded, playScript } from './play-script'
import { type Call, MOST_SECONDS, type Script } from './script'
import { type FoundThings } from './things'
import { type Baked, GAME_RATE } from './thing'

/** How much of the way it is when everything is made, and when the script was played. */
const MADE = 0.7
const PLAYED = 0.95
/** How much a longer rehearsal has in it of what comes after a change of the music, in seconds: enough to tell how loud it is. */
const TO_HEAR = 10
/** After this long a dial that glides is where it was set. */
const GLIDED = 5 * GLIDE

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
      remarks: [
        ...neverCame(game),
        ...neverLeft(game, script, bank),
        ...remarks,
        ...report.remarks,
      ],
      game,
      ...creditsOf(heard.flatMap(({ uses }) => uses)),
    },
    picture,
  }
}

/** Music that was asked for too late to come. Where no problem is found, whoever reads that thinks that all of it was played. */
function neverCame({ music, passages }: Pick<GameReport, 'music' | 'passages'>): Remark[] {
  const takes = MUSIC.dwell + Math.min(longestIn(passages), MUSIC.wait) + MUSIC.gap
  return music.flatMap(({ askedSec, to, why }): Remark[] => {
    if (to === null || why !== 'over') return []
    const said = `${inside('music', to)}: It was asked for at ${amount(askedSec)} s and never came, since the rehearsal was over first. ${inTime(askedSec + takes)} it is heard.`
    return [{ code: 'as_made', said }]
  })
}

/** Layers that a dial let go too late to leave. The times alone have them in to the end, as if nothing was to come. */
function neverLeft(
  { layers, passages }: Pick<GameReport, 'layers' | 'passages'>,
  { calls, seconds }: Script,
  { dials, music = {} }: GameBank,
): Remark[] {
  return layers.flatMap(({ music: name, layer, toSec }): Remark[] => {
    // The times of a report are to the hundredth.
    if (toSec < seconds - 0.01) return []
    const set = { ...dials }
    let lets: Call | undefined
    for (const call of calls) {
      if (call.what !== 'dial') continue
      // What it is set to is known to the call alone, which tells it to a game.
      call.run({ dial: (dial, to) => void (set[dial] = to) } as GameAudio)
      lets = wanted(music[name]?.layers?.[layer].when, set, true) ? undefined : (lets ?? call)
    }
    if (!lets) return []
    const { name: dial, at } = lets
    const said = `${inside(inside(inside('music', name), 'layers'), layer)}: The dial ${quoted(dial ?? '')} let it go at ${amount(at)} s, and it was still in when the rehearsal was over. ${inTime(at + GLIDED + longestIn(passages))} it is heard to leave.`
    return [{ code: 'as_made', said }]
  })
}

/** How long the longest section of the music that played lasts. */
const longestIn = (passages: GameReport['passages']): number =>
  Math.max(0, ...passages.map(({ sectionSec }) => sectionSec?.[1] ?? 0))

/** What to send to hear something that comes about at a time: a longer rehearsal, or the same earlier where none is as long. */
export const inTime = (at: number): string => {
  const seconds = Math.ceil(at + TO_HEAR)
  return seconds > MOST_SECONDS
    ? `Earlier in the script, which lasts ${MOST_SECONDS} s at the most,`
    : `With "seconds": ${seconds} beside the script`
}
