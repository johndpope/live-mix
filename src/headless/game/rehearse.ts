// A bank played from a script, with no game and no browser: what a game would
// sound like that does what the script says, and all that can be said of it.
// What is asked for is made as a bake makes it, and kept in memory in the place
// of files. So it is played as it was before a file rounds it to 16 bits or
// packs it, and all of it is there from the beginning, which in a game it is not.

import { type PlanarAudio } from '../../core/render/encode'
import { GLIDE, wanted } from '../../game/dials'
import { type GameAudio } from '../../game/game-audio'
import { type BankFile, type GameBank } from '../../game/types'
import { inside } from '../fields'
import { eased } from '../listening/line-up'
import {
  creditsOf,
  gameProblems,
  type GameReport,
  type Remark,
  type Report,
  reportSound,
  withoutItsEnd,
  withoutItsSides,
} from '../report'
import { amount, quoted } from '../say'
import { type ToolRun } from '../tools/tool'
import { isAsked } from './asked'
import { bankOf } from './baked'
import { type ClashHost, clashesToMend } from './clashes'
import { gapsHeard, gapsInDoubtSaid, type MusicStrength } from './gaps'
import { happened } from './happened'
import { type HowMade, makeThings } from './make-things'
import { type Loaded, playScript } from './play-script'
import { type Call, MOST_SECONDS, type Script } from './script'
import { atRest, partOf, type Stretch } from './stretch'
import { type FoundThings } from './things'
import { type Baked, GAME_RATE } from './thing'
import { changesWithin, toMend } from './to-mend'

/** How much of the way it is when everything is made, and when the script was played. */
const MADE = 0.7
const PLAYED = 0.95
/** How much a longer rehearsal has in it of what comes after a change of the music, in seconds: enough to tell how loud it is. */
const TO_HEAR = 10
/** After this long a dial that glides is where it was set. */
const GLIDED = 5 * GLIDE
/** How long a stretch is let in and out where it is cut, in seconds. A wave that is cut off is a click. */
const EASE_SEC = 0.005

const SILENCE: PlanarAudio = { channels: [new Float32Array(1)], sampleRate: GAME_RATE }

/** What is to be rehearsed. */
export interface RehearsalOrder extends Pick<FoundThings, 'things' | 'missing'> {
  readonly bank: GameBank
  readonly script: Script
  /** Where only a stretch of it is asked for. */
  readonly stretch?: Stretch
}

export interface Rehearsal {
  readonly audio: PlanarAudio
  readonly report: Report
  /** Draws it, as the bytes of a PNG file. */
  readonly picture: () => Promise<Uint8Array>
  /** What it took: nothing that was there from an earlier round is made again. */
  readonly things: HowMade
}

/** Makes what the script asks for, and plays it. */
export async function rehearse(
  { bank, things, missing, script, stretch }: RehearsalOrder,
  { workers, held, ...host }: ClashHost,
  { signal, onProgress }: ToolRun = {},
): Promise<Rehearsal> {
  const { asked, over, ambience, workedFrom, ...part } = partOf(script, stretch, bank, things)
  const heard = things.filter((thing) => isAsked(asked, thing))
  const files = new Map<string, Loaded>()
  const baked = new Map<string, Baked>()
  const said = new Map<string, readonly string[]>()
  const strengths = new Map<string, MusicStrength>()
  const isSilent = new Set<string>()
  const file = (url: string, loaded: Loaded, frames = 1): BankFile => {
    files.set(url, loaded)
    return { url, start: 0, frames, sampleRate: GAME_RATE }
  }
  const howMade = await makeThings(
    heard,
    { workers, held, signal, onProgress: (done, what) => onProgress?.(done * MADE, what) },
    ({ path, kind, names: [name] }, made) => {
      // A sound can have the name that the second variation of another would get, and no number.
      const its = made.sounds.map(({ audio }, number) =>
        file(`${path} ${number}`, audio, audio.channels[0].length),
      )
      baked.set(path, made.baked(its))
      if (made.strength) strengths.set(name, made.strength)
      // Music has no figure here. It was measured as the piece that it was made from.
      if (made.loudest === null && kind !== 'music') isSilent.add(path)
      else said.set(path, made.said)
    },
  )
  for (const thing of things) {
    if (thing.kind !== 'music' || !over.has(thing.names[0])) continue
    baked.set(thing.path, atRest(thing, file(`${thing.path} at rest`, SILENCE)))
  }
  // A line that nobody has recorded yet stays in the bank, so that the engine says what it says in a game.
  for (const [name, line] of Object.entries(bank.lines ?? {})) {
    const path = inside('lines', name)
    const why = missing.get(path)
    if (why !== undefined) baked.set(path, { files: [file(line.file ?? name, { missing: why })] })
  }
  // An ambience that nobody asks for may call for sounds that were not made, and none of them is missed.
  const shipped = bankOf({ ...bank, ambience }, baked)
  const names = {
    ...Object.fromEntries(Object.entries(asked).map(([list, its]) => [list, [...its]])),
    music: [...asked.music, ...over],
  }
  const its = { bank: shipped.bank, files }
  const played = await playScript(
    { ...its, names, script: part, from: stretch?.from, workedFrom },
    {
      signal,
      onProgress: (done) => onProgress?.(MADE + done * (PLAYED - MADE), 'playing the script'),
    },
  )
  const audio = stretch ? cutTo(stretch, script, played.audio) : played.audio
  onProgress?.(PLAYED, 'measuring')
  const title = bank.title ?? 'Rehearsal'
  const how = { workers, signal, clockAt: stretch?.from }
  const { report: measured, picture } = await reportSound(title, { audio }, how)
  // Where the script ends nothing has to have come to an end, and things stand where they stand.
  const report = withoutItsSides(withoutItsEnd(measured))
  const told = happened(played, part, bank, asked, its, stretch)
  // More is made for a stretch than is heard in it, and there is nothing to say of the rest.
  const inIt = heard.filter(
    ({ kind, names: [name] }) =>
      !stretch ||
      kind === 'bed' ||
      kind === 'music' ||
      told.sounds.some((each) => each.kind === kind && each.name === name && each.played > 0),
  )
  const { seconds, calls } = part
  const { layers } = told
  const gaps = gapsHeard({
    ...{ told: played.events, calls, layers, bank, strengths, seconds, from: stretch?.from },
  })
  const { clashes } = await clashesToMend(bank, things, { workers, held, ...host }, { signal })
  const mends = await toMend(bank, things, { strengths, heard: gaps, clashes })
  const game = {
    ...{ ...told, ...(gaps.length > 0 && { gaps }), ...(mends.length > 0 && { toMend: mends }) },
    silent: inIt.map(({ path }) => path).filter((path) => isSilent.has(path)),
  }
  const remarks = inIt.flatMap(({ path, names: [name] }): Remark[] => {
    const more = shipped.said.get(path)
    const strength = path === inside('music', name) ? strengths.get(name) : undefined
    const its = strength && { name, ...bank.music?.[name], dials: bank.dials, strength }
    return [
      ...(said.get(path) ?? []),
      ...(its ? gapsInDoubtSaid(its) : []),
      ...(more === undefined ? [] : [more]),
    ].map((each) => ({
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
        ...neverCame(game, { seconds: script.seconds, stretch }),
        ...neverLeft(game, part, bank, { seconds: script.seconds, stretch }),
        ...remarks,
        ...report.remarks,
      ],
      game,
      ...creditsOf(heard.flatMap(({ uses }) => uses)),
    },
    picture,
    things: howMade,
  }
}

/** What is heard of a stretch, out of all that was played up to its end. */
function cutTo({ from, to }: Stretch, { seconds }: Script, audio: PlanarAudio): PlanarAudio {
  const channels = audio.channels.map((each) => each.subarray(Math.round(from * audio.sampleRate)))
  return eased({ ...audio, channels }, EASE_SEC, { start: from > 0, end: to < seconds })
}

// --- What would come later ------------------------------------------------------------------

/** How much of a script was heard: all of its seconds, or a stretch of them. */
interface Extent {
  readonly seconds: number
  readonly stretch?: Stretch
}

/** Music that was asked for too late to come. Where no problem is found, whoever reads that thinks that all of it was played. */
function neverCame(
  { music, passages }: Pick<GameReport, 'music' | 'passages'>,
  its: Extent,
): Remark[] {
  const takes = changesWithin(longestIn(passages))
  return music.flatMap(({ askedSec, to, why }): Remark[] => {
    if (to === null || why !== 'over') return []
    const said = `${inside('music', to)}: It was asked for at ${amount(askedSec)} s and never came, since ${whatIs(its)} over first. ${inTime(askedSec + takes, its)} it is heard.`
    return [{ code: 'as_made', said }]
  })
}

/** Layers that a dial let go too late to leave. The times alone have them in to the end, as if nothing was to come. */
function neverLeft(
  { layers, passages }: Pick<GameReport, 'layers' | 'passages'>,
  { calls, seconds: end }: Script,
  { dials, music = {} }: GameBank,
  its: Extent,
): Remark[] {
  return layers.flatMap(({ music: name, layer, toSec }): Remark[] => {
    // The times of a report are to the hundredth.
    if (toSec < end - 0.01) return []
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
    const said = `${inside(inside(inside('music', name), 'layers'), layer)}: The dial ${quoted(dial ?? '')} let it go at ${amount(at)} s, and it was still in when ${whatIs(its)} over. ${inTime(at + GLIDED + longestIn(passages), its)} it is heard to leave.`
    return [{ code: 'as_made', said }]
  })
}

/** How long the longest section of the music that played lasts. */
const longestIn = (passages: GameReport['passages']): number =>
  Math.max(0, ...passages.map(({ sectionSec }) => sectionSec?.[1] ?? 0))

const whatIs = ({ stretch }: Extent): string => `the ${stretch ? 'stretch' : 'rehearsal'} was`

/**
 * What to send to hear something that comes about at a time: a longer rehearsal, a
 * stretch that ends later, or the same earlier where no rehearsal is as long.
 */
export const inTime = (at: number, { seconds, stretch }: Partial<Extent> = {}): string => {
  const end = Math.ceil(at + TO_HEAR)
  if (end > MOST_SECONDS) {
    return `Earlier in the script, which lasts ${MOST_SECONDS} s at the most,`
  }
  const longer = `"seconds": ${end}`
  if (!stretch) return `With ${longer} beside the script`
  const later = `"stretch": [${amount(stretch.from)}, ${end}]`
  return `With ${seconds !== undefined && end > seconds ? `${longer} and ${later}` : later}`
}
