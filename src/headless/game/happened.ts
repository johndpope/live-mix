// What happened in a rehearsal: what the script asked for set beside what the
// engine told while it played, and beside how loud each group was then. The
// engine tells what it does and never what for. So why the music changed when it
// did is read here from what was asked before.

import { loudnessFromMeanSquare } from '../../core/analysis/loudness'
import { MUSIC } from '../../game/director'
import { swellOf } from '../../game/layers'
import { isBaked } from '../../game/pieces'
import { type Dropped, type GameBank, type GameEvent } from '../../game/types'
import { hear, HOP_SEC, loudnessOf } from '../piece/series'
import {
  type CueReport,
  type GameReport,
  type LayerReport,
  type LineReport,
  type MusicReport,
  type MusicWhy,
  type Under,
} from '../report/game'
import { rounded, roundedOr } from '../report/say'
import { type Asked, unaskedIn } from './asked'
import { heldDownIn } from './held-down'
import { loudestIn } from './loudest'
import { longestOf, passagesIn } from './passages'
import { HEARD, type Heard, type Played, type ToldEvent, type ToPlay } from './play-script'
import { roundsIn } from './rounds'
import { type Call, type Script } from './script'
import { type Stretch } from './stretch'

/** Softer than this nothing is heard, in LUFS. */
const SILENT = -70
/** Two times this close are one, in seconds. */
const HAIR = 1e-6

const inSec = (seconds: number): number => rounded(seconds, 2)

/**
 * `made` is the bank with what was made of its things, and `files` that. Of a
 * stretch of a script only that is told which is heard in it.
 */
export function happened(
  { audio, events, heard, peaks, missing }: Played,
  { calls, seconds }: Script,
  bank: GameBank,
  asked: Asked,
  { bank: made, files }: Pick<ToPlay, 'bank' | 'files'>,
  stretch?: Stretch,
): Omit<GameReport, 'silent'> {
  const { from = 0 } = stretch ?? {}
  // Music is told of before its time, and what was to come after the end never came.
  const told = cameAbout(events.filter(({ at }) => at < seconds))
  const moments = inTime(calls, told)
  const music = musicIn(moments, seconds, missing, made)
  const lines = linesIn(moments, seconds).filter(({ toSec }) => toSec > from)
  const counts = countsOf(stretch ? soundingFrom(from, told, made) : told, bank, asked)
  const rounds = roundsIn({ told, calls, made, seconds })
  const sounding = { told, calls, layers: music.layers, lines, rounds, made, files, seconds }
  return {
    ...(stretch ? { ...musicFrom(from, music), stretch: [from, stretch.to] } : music),
    passages: passagesIn(heard.music, { told, layers: music.layers, lines, made, seconds, from }),
    // What is asked for in the script and not in the stretch is no matter of it.
    sounds: stretch ? counts.filter((each) => each.played > 0 || hasDropped(each)) : counts,
    lines: lines.flatMap((line) => {
      const passing = passingIn(line, calls, told, made)
      return measured(line, heard, from).map((each) => ({ ...each, ...passing }))
    }),
    groups: Object.fromEntries(
      HEARD.map((name) => [name, roundedOr(loudnessOf(heard[name]))]),
    ) as GameReport['groups'],
    heldDown: heldDownIn(peaks, sounding, bank),
    loudest: loudestIn(hear(audio).power, heard, sounding, from),
    rounds: rounds.filter(({ toSec }) => toSec > from),
    missing,
    unasked: stretch ? [] : unaskedIn(asked, bank),
  }
}

/** Something that the script asked for, or that the engine told. */
type Moment = { readonly call: Call } | { readonly event: ToldEvent }

/** Both in the order they came. What is asked for comes before what is told at that time, since a game is told after it asked. */
function inTime(calls: readonly Call[], events: readonly ToldEvent[]): Moment[] {
  const moments: Moment[] = []
  let next = 0
  for (const event of events) {
    while (next < calls.length && calls[next].at <= event.toldSec + HAIR) {
      moments.push({ call: calls[next] })
      next += 1
    }
    moments.push({ event })
  }
  return [...moments, ...calls.slice(next).map((call) => ({ call }))]
}

// --- The music ---------------------------------------------------------------------------

const OF_MUSIC: readonly GameEvent['what'][] = ['music', 'music over', 'layer in', 'layer out']

/** What was told, without what the music was still to do when a change with a time of its own came first. */
function cameAbout(told: readonly ToldEvent[]): ToldEvent[] {
  const its: ToldEvent[] = []
  let over = Infinity
  for (let index = told.length - 1; index >= 0; index -= 1) {
    const event = told[index]
    if (OF_MUSIC.includes(event.what) && event.at > over + HAIR) continue
    if (event.what === 'music over') over = event.at
    its.push(event)
  }
  return its.reverse()
}

function musicIn(
  moments: readonly Moment[],
  seconds: number,
  missing: readonly string[],
  { music: made = {} }: GameBank,
): Pick<GameReport, 'music' | 'layers' | 'neverIn'> {
  const music: MusicReport[] = []
  let layers: LayerReport[] = []
  const played = new Set<string>()
  /** What was asked for last, and what plays or is fixed to begin. */
  let wished: string | null = null
  let plays: string | null = null
  let began = 0
  /** Whether what was asked for last has a time of its own. */
  let isGiven = false
  /** When the last one that played ends, and why then. */
  let last: Pick<MusicReport, 'endedSec' | 'why'> = { endedSec: null, why: 'free' }
  /** A change that has not come about yet. */
  let open: Omit<MusicReport, 'beganSec'> | null = null
  const close = (beganSec: number | null, why: MusicWhy): void => {
    if (open) music.push({ ...open, beganSec, why })
    open = null
  }
  /** What did not come about by then. */
  const giveUp = (why: 'replaced' | 'over'): void => {
    const called = `The music "${open?.to ?? ''}" `
    close(null, missing.some((said) => said.startsWith(called)) ? 'missing' : why)
  }

  for (const moment of moments) {
    if ('call' in moment) {
      const { what, name = null, at, over } = moment.call
      if (what !== 'music') continue
      // A game may say again what it said before, and means nothing by it but a time that it gives now.
      isGiven = over !== undefined || (isGiven && name === wished)
      if (name === wished) continue
      giveUp('replaced')
      wished = name
      // With nothing after it, what was to end in any case is still heard, and is waited for.
      const isLeaving = plays === null && last.endedSec !== null && last.endedSec > at
      const before = isLeaving ? last : { endedSec: null, why: 'free' as const }
      open = { askedSec: inSec(at), to: name, ...before }
      if (name === plays) close(null, 'same')
      continue
    }
    const { what, name, at, toldSec } = moment.event
    if (what === 'music') {
      plays = name
      began = at
      played.add(name)
      if (open?.to === name) close(inSec(at), open.why)
    } else if (what === 'music over') {
      // A phrase that was fixed and then never came had its layers told already.
      layers = layers.flatMap((layer) =>
        layer.fromSec >= at ? [] : [{ ...layer, toSec: Math.min(layer.toSec, at) }],
      )
      plays = null
      // Where it goes to the end of a phrase, that was further away than this.
      const isCut = at - toldSec <= MUSIC.lead + HAIR
      const why = isGiven ? 'given' : isCut ? 'cut' : 'phrase'
      last = { endedSec: inSec(at), why }
      if (open) open = { ...open, ...last }
      if (open?.to === null) close(null, why)
    } else if (what === 'layer in' && plays !== null) {
      const { [plays]: its } = made
      // With the first phrase of its music it is there at once, and so it is where that is played from notes.
      const swellSec = at > began + HAIR && isBaked(its) ? swellOf(its.layers?.[name]) : 0
      const swells = swellSec > 0 && { swellSec }
      layers.push({ music: plays, layer: name, fromSec: at, toSec: Infinity, ...swells })
    } else if (what === 'layer out') {
      const its = layers.findIndex((each) => each.layer === name && each.toSec === Infinity)
      if (its >= 0) layers[its] = { ...layers[its], toSec: at }
    }
  }
  giveUp('over')
  return {
    music,
    layers: layers.map(({ fromSec, toSec, ...its }) => ({
      ...{ ...its, fromSec: inSec(fromSec), toSec: inSec(Math.min(toSec, seconds)) },
    })),
    neverIn: [...played].flatMap((name) =>
      Object.keys(made[name].layers ?? {})
        .filter((layer) => !layers.some((each) => each.music === name && each.layer === layer))
        .map((layer) => `music.${name}.layers.${layer}`),
    ),
  }
}

/** What there is to say of music from a time on: what plays then, and what comes after it. */
function musicFrom(
  from: number,
  { music, layers }: ReturnType<typeof musicIn>,
): ReturnType<typeof musicIn> {
  const plays = music.filter(({ beganSec, endedSec }) => (beganSec ?? endedSec ?? from) < from)
  return {
    music: music.slice(plays.length > 0 ? music.indexOf(plays[plays.length - 1]) : 0),
    layers: layers.filter(({ toSec }) => toSec > from),
    // It can come in at any other time of the script.
    neverIn: [],
  }
}

// --- The sounds ---------------------------------------------------------------------------

/** The lists that are asked for sounds, what one of each is called, and what the engine tells when one is heard. */
const CUES = [
  { list: 'sounds', kind: 'sound', told: 'played' },
  { list: 'stings', kind: 'sting', told: 'sting' },
  { list: 'lines', kind: 'line', told: 'line' },
] as const

function countsOf(events: readonly ToldEvent[], bank: GameBank, asked: Asked): CueReport[] {
  /** What was dropped is told by its name alone, which is nearly always in one list. Only a line is ever late. */
  const kindOf = (name: string, why: Dropped | undefined): CueReport['kind'] | undefined =>
    why === 'late' ? 'line' : CUES.find(({ list }) => asked[list].has(name))?.kind
  /** What an ambience plays by itself, at times that nobody wrote. */
  const byItself = Object.values(bank.ambience ?? {}).flatMap(({ now_and_then = {} }) =>
    Object.keys(now_and_then),
  )
  return CUES.flatMap(({ list, kind, told }) =>
    Object.keys(bank[list] ?? {})
      .filter((name) => asked[list].has(name))
      .map((name): CueReport => {
        const its = events.filter((event) => event.name === name)
        const dropped: Partial<Record<Dropped, number>> = {}
        for (const { what, why } of its) {
          if (what !== 'dropped' || why === undefined || kindOf(name, why) !== kind) continue
          dropped[why] = (dropped[why] ?? 0) + 1
        }
        const times = its.flatMap(({ what, at }) => (what === told ? [inSec(at)] : []))
        const isCalled = kind === 'sound' && byItself.includes(name)
        return { name, kind, played: times.length, dropped, ...(isCalled && { atSec: times }) }
      }),
  )
}

const hasDropped = ({ dropped }: CueReport): boolean => Object.keys(dropped).length > 0

/** What was told from a time on, and before it what still sounds then. */
function soundingFrom(
  from: number,
  told: readonly ToldEvent[],
  { sounds = {}, stings = {} }: GameBank,
): ToldEvent[] {
  return told.filter(({ what, name, at }, index) => {
    if (at >= from) return true
    const isOverBy = (end: GameEvent['what']): boolean =>
      told.slice(index).some((each) => each.what === end && each.name === name && each.at <= from)
    if (what === 'line') return !isOverBy('line over')
    if (what === 'played' && sounds[name]?.held) return !isOverBy('let go')
    const its = { played: sounds[name], sting: stings[name] }[what as string]
    return its !== undefined && at + longestOf(its) > from
  })
}

// --- The lines ----------------------------------------------------------------------------

interface Said extends Pick<LineReport, 'name' | 'askedSec' | 'fromSec' | 'toSec'> {
  /** Whether the script says where it is spoken. The rooms give back some of it then. */
  readonly placed: boolean
}

function linesIn(moments: readonly Moment[], seconds: number): Said[] {
  const lines: Said[] = []
  /** Those that were asked for and are not over. Asking again for one of them changes nothing. */
  const asked = new Map<string, { at: number; placed: boolean; line?: number }>()
  for (const moment of moments) {
    if ('call' in moment) {
      const { what, name, at, placed = false } = moment.call
      if (what === 'say' && name && !asked.has(name)) asked.set(name, { at, placed })
      if (what !== 'hush' && what !== 'reset') continue
      for (const [waits, { line }] of asked) if (line === undefined) asked.delete(waits)
      continue
    }
    const { what, name, at } = moment.event
    const its = asked.get(name) ?? { at, placed: false }
    if (what === 'line') {
      asked.set(name, { ...its, line: lines.length })
      lines.push({ name, askedSec: its.at, fromSec: at, toSec: seconds, placed: its.placed })
    } else if (what === 'line over' || what === 'dropped') {
      const { line } = its
      if (line !== undefined) lines[line] = { ...lines[line], toSec: Math.min(at, seconds) }
      asked.delete(name)
    }
  }
  return lines
}

type Passing = 'effects' | 'stings'

/** What was heard for a moment during a line. A sound that is held is told of once, where it begins, and called for again and again. */
function passingIn(
  { fromSec, toSec }: Said,
  calls: readonly Call[],
  events: readonly ToldEvent[],
  made: GameBank,
): Pick<LineReport, Passing> {
  const held = calls.filter(({ what, at }) => what === 'hold' && at > fromSec && at < toSec)
  const toldOf = (what: GameEvent['what'], list: 'sounds' | 'stings'): ToldEvent[] =>
    events.filter(
      (event) =>
        event.what === what &&
        event.at < toSec &&
        event.at + longestOf(made[list]?.[event.name]) > fromSec,
    )
  const namesOf = (its: readonly { readonly name?: string | null }[]): string[] =>
    [...new Set(its.flatMap(({ name }) => name ?? []))].sort()
  return {
    effects: namesOf([...held, ...toldOf('played', 'sounds')]),
    stings: namesOf(toldOf('sting', 'stings')),
  }
}

/** How far everything else lies under a line while it is spoken and heard. Nothing lies under one that is silent. */
function measured(
  { name, askedSec, fromSec, toSec, placed }: Said,
  heard: Readonly<Record<Heard, Float32Array>>,
  heardFrom: number,
): Omit<LineReport, Passing>[] {
  const startSec = Math.max(fromSec, heardFrom)
  // The tenths of a second that it fills. One that fills none is taken by those it is in.
  const [first, last] = [Math.ceil(startSec / HOP_SEC), Math.floor(toSec / HOP_SEC)]
  const [from, to] =
    last > first ? [first, last] : [Math.floor(startSec / HOP_SEC), Math.ceil(toSec / HOP_SEC)]
  const voice = loudnessOf(heard.voice, from, to)
  if (voice === -Infinity) return []
  const mean = (group: Heard): number =>
    heard[group].subarray(from, to).reduce((sum, each) => sum + each, 0) / Math.max(1, to - from)
  const groups: readonly (readonly [Under, number])[] = [
    ['music', mean('music')],
    ['ambience', mean('ambience')],
    // What the rooms give back of a line that is placed is the line, and no measure parts it from the rest.
    ['effects', mean('effects') + (placed ? 0 : mean('rooms'))],
  ]
  const underOf = (power: number): number | null => {
    const loudness = loudnessFromMeanSquare(power)
    return loudness > SILENT ? roundedOr(voice - loudness) : null
  }
  return [
    {
      ...{ name, askedSec: inSec(askedSec), fromSec: inSec(fromSec), toSec: inSec(toSec) },
      underDb: underOf(groups.reduce((sum, [, power]) => sum + power, 0)),
      under: Object.fromEntries(
        groups.flatMap(([group, power]) => {
          const under = underOf(power)
          return under === null ? [] : [[group, under]]
        }),
      ),
    },
  ]
}
