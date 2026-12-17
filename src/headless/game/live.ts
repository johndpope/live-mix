// Music that a game plays note by note while it runs. None of it is made into
// sound: each phrase has the notes of its parts, and each part what plays
// them. So a dial can turn a control inside of a phrase, and a layer that
// leaves rings out. It is less than the piece that it comes from, since a
// game has one room for all of its music, and neither a mix nor groups with
// effects of their own. What is lost with that is told.

import { type Patch, type PatchDevice } from '../../core/devices/patch'
import { type BankNote, type BankPart, type BankPhrase } from '../../game/types'
import { inline, type JobRun, type Workers } from '../jobs'
import { type MoveTarget, type Piece, type PiecePart } from '../piece/format'
import { HeldRenders } from '../piece/held'
import { levelInGroup } from '../piece/levels'
import { struckOn } from '../piece/make'
import { HELD_GAIN } from '../piece/perform'
import { renderPiece } from '../piece/render'
import { dbOf, gainOf, loudnessOf } from '../piece/series'
import { STOCK_DEVICES } from '../piece/sounds'
import { listed } from '../names'
import { quoted } from '../say'
import { layerOf, type Layers, MAIN } from './layers'
import { type PhrasePart, planMusic } from './phrases'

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
export function whyNotLive({ sound: { name, plays } }: PiecePart): string | undefined {
  const why =
    plays.kind === 'recording'
      ? `plays the recording ${quoted(name)}`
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
  const written = await renderPiece(piece, { workers, held, sampleRate, ...run })
  const open = held.open()
  const plan = await planMusic(piece, struckOn(sampleRate, { open, workers, run })).finally(() => {
    open.close()
  })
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

  const loud = new Float64Array(written.parts[0]?.power.length ?? 0)
  const parts = written.parts.map(({ part, gain, power }) => {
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
  return { phrases, parts: Object.fromEntries(parts), levelDb, without: lostOf(piece) }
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
    if (!isAlwaysThere) {
      return span.held.map((each) => ({
        ...{ ...each, atSec: 0 },
        durSec: goesOn ? lasts : span.seconds - fromSec,
      }))
    }
    return fromSec > 0 ? [] : span.held.map((each) => ({ ...each, atSec: 0, durSec: span.seconds }))
  })
  return [
    ...notes,
    ...[...held, ...through].map((each) => ({ ...each, gain: each.gain ?? HELD_GAIN })),
  ]
    .sort((a, b) => a.atSec - b.atSec || a.note - b.note)
    .map(({ atSec, durSec, note, gain }) => ({
      ...{ at: rounded(atSec, 5), seconds: rounded(durSec, 5) },
      ...{ note, velocity: rounded(gain, 4) },
    }))
}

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
function lostOf({ parts, groups, spaces, mix, form }: Piece): string[] {
  const named = (devices: readonly PatchDevice[]): string =>
    listed(
      devices.map(({ deviceId }) => `the ${deviceId}`),
      'and',
    )
  const moved = new Map<string, Set<string>>()
  for (const { name, moves } of form) {
    for (const { target } of moves) {
      // How hard a part plays is in its notes.
      if (target.kind === 'dynamics') continue
      const sections = moved.get(nameOf(target)) ?? new Set()
      moved.set(nameOf(target), sections.add(name))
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
      duck ? [`how ${quoted(name)} steps back for ${quoted(duck.by)}`] : [],
    ),
    ...[...moved].map(
      ([target, sections]) =>
        `what ${quoted(target)} does in ${listed([...sections].map(quoted), 'and')}`,
    ),
  ]
}

const nameOf = (target: MoveTarget): string =>
  `${target.of}.${target.kind === 'control' ? target.control : target.kind}`
