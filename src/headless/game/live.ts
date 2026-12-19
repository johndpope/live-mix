// Music that a game plays note by note while it runs. None of it is made into
// sound: each phrase has the notes of its parts, and each part what plays
// them. So a dial can turn a control inside of a phrase, and a layer that
// leaves rings out. It is less than the piece that it comes from, since a
// game has one room for all of its music, and neither a mix nor groups with
// effects of their own. What is lost with that is told.

import { type Patch, type PatchDevice } from '../../core/devices/patch'
import { type BankNote, type BankPart, type BankPhrase } from '../../game/types'
import { inline, type JobRun, type Workers } from '../jobs'
import { type Move, type MoveTarget, type Piece, type PiecePart } from '../piece/format'
import { HeldRenders } from '../piece/held'
import { leadersOf } from '../piece/lanes'
import { levelInGroup } from '../piece/levels'
import { type MakingWith, struckOn } from '../piece/make'
import { type MadePart, madeInto } from '../piece/mix'
import { pedalControl } from '../piece/pedal'
import { HELD_GAIN, type PlayedPart } from '../piece/perform'
import { type PreparedPiece } from '../piece/prepare'
import { renderEndless } from '../piece/render'
import { type Key, ringsIn, underFoot } from '../piece/ringing'
import { dbOf, gainOf, loudnessOf } from '../piece/series'
import { recordingSaid, STOCK_DEVICES } from '../piece/sounds'
import { workOf } from '../piece/work'
import { listed } from '../names'
import { quoted } from '../say'
import { isSetting, nameOf, withSettings } from './goes-on'
import { layerOf, type Layers, MAIN } from './layers'
import { makerOf } from './music'
import { type PhrasePart, planMusic, type PlannedMusic } from './phrases'

const USUAL_RATE = 48_000

/** Music written as notes. */
export interface LiveMusic {
  readonly phrases: BankPhrase[]
  readonly parts: Record<string, BankPart>
  /** What is missing to how loud the piece is, in dB: a game turns the music up by it. */
  readonly levelDb: number
  /** What the piece has that a game does not play, each in a few words. */
  readonly without: readonly string[]
}

export interface LiveMusicOptions extends JobRun {
  readonly layers?: Layers
  /** What the bank says of parts of the piece. A level counts from where the piece has the part. */
  readonly parts?: Readonly<Record<string, BankPart>>
  readonly workers?: Workers
  readonly held?: HeldRenders
  readonly sampleRate?: number
}

/** Why a game can not play a part while it runs, and what to do then. Nothing for one that it can. */
export function whyNotLive({ sound }: PiecePart): string | undefined {
  const { name, plays } = sound
  const why =
    plays.kind === 'recording'
      ? `plays the ${recordingSaid(sound)} ${quoted(name)}`
      : plays.zones || plays.ready
        ? `plays the recordings of ${quoted(name)}`
        : plays.patch.maker
          ? `plays ${quoted(name)}, which has a note maker before it`
          : undefined
  if (why === undefined) return undefined
  return `${why}, and while a game runs it can only play instruments of the engine: take "live" off this music, so that it is baked to files, or give the part an instrument`
}

/** The phrases of a piece as notes. Every part of it has to be one that a game can play. */
export async function liveMusic(
  piece: Piece,
  {
    layers = {},
    parts: said = {},
    workers = inline,
    held = new HeldRenders(),
    sampleRate = USUAL_RATE,
    ...run
  }: LiveMusicOptions = {},
): Promise<LiveMusic> {
  const written = await renderEndless(piece, { workers, held, sampleRate, onlySound: true, ...run })
  const open = held.open()
  const { plan, heard } = await inGame(written.prepared, { open, workers, run }).finally(() =>
    open.close(),
  )
  const phrases = plan.phrases.map(({ section, seconds, parts }): BankPhrase => {
    const notes = parts.map((each) => {
      const inAll = layerOf(layers, each.part.name) === MAIN
      return [each.part.name, notesOf(each, seconds, inAll)] as const
    })
    return {
      ...{ section, seconds },
      notes: Object.fromEntries(notes.filter(([, its]) => its.length > 0)),
    }
  })

  const loud = new Float64Array(heard[0]?.power.length ?? 0)
  const parts = heard.map(({ part, gain, power }) => {
    const level = dbOf(gain) + levelInGroup(part, piece.groups)
    power.forEach((each, n) => (loud[n] += each * gainOf(level) ** 2))
    const layer = layerOf(layers, part.name)
    const own = Object.hasOwn(said, part.name) ? said[part.name] : {}
    const made: BankPart = {
      ...{ patch: patchOf(part), pan: part.pan, room: intoRooms(part, piece) },
      ...(layer !== MAIN && { layer }),
      ...own,
      level: rounded(level + (own.level ?? 0), 2),
    }
    if (made.room === undefined) delete made.room
    return [part.name, made] as const
  })
  const own = loudnessOf(loud)
  const levelDb = Number.isFinite(own) ? written.loudness - own : 0
  return { phrases, parts: Object.fromEntries(parts), levelDb, without: lostOf(piece, plan) }
}

/**
 * The phrases of a piece as a game plays them, and its parts, each at the level
 * that has it as loud as it is there. What a game leaves out of a part, such as
 * its range, a control that moves or a pedal that goes down, made it louder or
 * softer in the piece. One of which it leaves out nothing is not made again.
 */
async function inGame(
  prepared: PreparedPiece,
  how: MakingWith,
): Promise<{ readonly plan: PlannedMusic; readonly heard: readonly MadePart[] }> {
  const { sampleRate, lap, piece, timeline } = prepared
  const strikes = struckOn(sampleRate, how)
  const plan = await planMusic(piece, strikes, ringing)
  const lapSec = lap === undefined ? undefined : lap / sampleRate
  // As hard as its instrument is struck in the piece, and not as hard as a hand means it.
  const parts = (await strikes(piece, timeline)).map((each) => {
    const { part, notes, held } = footed(each.part, plan) ?? each
    const played = { part: { ...damped(part, plan), rangeDb: undefined }, notes, held }
    return { played, work: workOf(played, [], { sampleRate, seed: piece.seed, lapSec }) }
  })
  const { make, made } = makerOf(how)
  await make(parts.flatMap(({ work }) => work))
  return { plan, heard: madeInto({ ...prepared, courses: [], parts }, made) }
}

// --- The pedal ------------------------------------------------------------------------

/** What a part plays that has its foot on a pedal, as the phrases have it. */
const footed = ({ name }: PiecePart, { played }: PlannedMusic): PlayedPart | undefined =>
  played.find(({ part, pedal }) => part.name === name && pedal !== undefined)

/**
 * What a part plays where its instrument has a pedal of its own. Nobody moves
 * that while the game runs, so each key is held for as long as a foot has its
 * string ring on: until the dampers are back, or until it is struck again,
 * which is a round later at the latest.
 */
function ringing(played: PlayedPart, roundSec: number): PlayedPart {
  const { part, notes, held, pedal } = played
  if (!pedal || pedalControl(part.sound) === undefined) return played
  const rings = ringsIn(played, [...notes, ...held], { loop: true, seconds: roundSec })
  const withRings = <T extends Key>(all: readonly T[], from: number): T[] =>
    all.map((key, i) => ({ ...key, ringsSec: rings[from + i] }))
  return { ...played, notes: withRings(notes, 0), held: withRings(held, notes.length) }
}

/** What plays a part that has a pedal: it ends no note faster than a damper does, and leaves its own up. */
function damped(part: PiecePart, plan: PlannedMusic): PiecePart {
  const played = footed(part, plan)
  if (!played) return part
  const its = { ...part, sound: underFoot(played, [])[0].part.sound }
  const own = pedalControl(part.sound)
  return own === undefined ? its : withSettings(its, { [own]: 0 })
}

/**
 * The notes of a part in a phrase. What is held through several is struck
 * once where the part is always there. In a layer it is struck in each, since
 * the layer may not have been in before.
 */
function notesOf(
  { notes, held, shares }: PhrasePart,
  lasts: number,
  isAlwaysThere: boolean,
): BankNote[] {
  const through = shares.flatMap(({ span, fromSec, goesOn }) => {
    if (isAlwaysThere && fromSec > 0) return []
    const isLast = isAlwaysThere || !goesOn
    return span.held.map((each) => ({
      ...{ ...each, atSec: 0 },
      ...(isLast
        ? { durSec: span.seconds - fromSec, ringsSec: ringsOf(each) - fromSec }
        : { durSec: lasts, ringsSec: lasts }),
    }))
  })
  return [
    ...notes,
    ...[...held, ...through].map((each) => ({ ...each, gain: each.gain ?? HELD_GAIN })),
  ]
    .sort((a, b) => a.atSec - b.atSec || a.note - b.note)
    .map((each) => ({
      ...{ at: rounded(each.atSec, 5), seconds: rounded(ringsOf(each), 5) },
      ...{ note: each.note, velocity: rounded(each.gain, 4) },
    }))
}

/** How long a key sounds: for as long as it is held, or as a foot has it ring on after that. */
const ringsOf = ({ durSec, ringsSec = durSec }: Key & { readonly ringsSec?: number }): number =>
  ringsSec

const rounded = (value: number, places: number): number => Number(value.toFixed(places))

/** What plays a part that `whyNotLive` has nothing to say of, and the effects after it. */
export function patchOf({ sound, effects }: PiecePart): Patch {
  if (sound.plays.kind !== 'instrument')
    throw new Error(`live-mix: "${sound.name}" is no instrument`)
  // A preset says more of itself, such as what its preview plays, and a bank has no place for that.
  const { id, name, category, description, instrument, effects: own } = sound.plays.patch
  return { id, name, category, description, instrument, effects: [...own, ...effects] }
}

const isRoom = ({ deviceId }: PatchDevice): boolean =>
  STOCK_DEVICES.describe(deviceId)?.category === 'reverb'

/** What a part sends to the rooms of its piece together, in dB. Nothing where it sends to none. */
function intoRooms({ sends }: PiecePart, { spaces }: Piece): number | undefined {
  const power = spaces.reduce((sum, { name, devices, level }) => {
    const send = devices.some(isRoom) ? sends.get(name) : undefined
    return send === undefined ? sum : sum + gainOf(send + level) ** 2
  }, 0)
  return power > 0 ? rounded(dbOf(Math.sqrt(power)), 2) : undefined
}

/** What a game does not play of a piece, in the order in which a piece says it. */
function lostOf(
  { parts, groups, spaces, mix, form, moves: long }: Piece,
  { played }: PlannedMusic,
): string[] {
  const named = (devices: readonly PatchDevice[]): string =>
    listed(
      devices.map(({ deviceId }) => `the ${deviceId}`),
      'and',
    )
  /** How hard a part strikes its notes is in them. How it grows and falls while they sound is not. */
  const isKept = ({ kind, of }: MoveTarget): boolean =>
    kind === 'dynamics' && !played.some(({ part, swell }) => part.name === of && swell)
  const namesIn = (moves: readonly Move[]): string[] =>
    moves.flatMap(({ target }) => (isKept(target) ? [] : [nameOf(target)]))
  /** What an effect of the mix, a group or a space is set to is gone with that effect, which is told already. */
  const isToldOf = (move: Move): boolean =>
    isSetting(move) &&
    move.target.kind === 'control' &&
    !parts.some(({ name }) => name === move.target.of)
  const moved = new Map<string, Set<string>>()
  for (const { name, moves } of form) {
    for (const target of namesIn(moves)) {
      moved.set(target, (moved.get(target) ?? new Set()).add(name))
    }
  }
  return [
    ...(mix.effects.length > 0 ? [`${named(mix.effects)} of the mix`] : []),
    ...groups.flatMap(({ name, effects }) =>
      effects.length > 0 ? [`${named(effects)} of the group ${quoted(name)}`] : [],
    ),
    ...spaces.map(({ name, devices }) =>
      devices.some(isRoom)
        ? `the space ${quoted(name)}, for which the room the game is in is heard`
        : `the space ${quoted(name)}`,
    ),
    ...parts.flatMap(({ name, duck }) =>
      duck ? [`how ${quoted(name)} steps back for ${leadersOf(duck)}`] : [],
    ),
    ...parts.flatMap(({ name, rangeDb }) =>
      rangeDb === undefined ? [] : [`the "range" of ${quoted(name)}`],
    ),
    ...[...moved].map(
      ([target, sections]) =>
        `what ${quoted(target)} does in ${listed([...sections].map(quoted), 'and')}`,
    ),
    ...[...new Set(namesIn(long.filter((move) => !isToldOf(move))))].map(
      (target) => `what ${quoted(target)} does over the whole piece`,
    ),
  ]
}
