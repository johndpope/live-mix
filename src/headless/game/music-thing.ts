// The music of a bank, found and made: a sound for each layer of each phrase,
// or the notes of each phrase where it is played live.

import { type JsonObject, type JsonValue } from '../../core/json'
import { clampParam } from '../../core/params'
import { MOST_PHRASES } from '../../game/bank-music'
import { type BankMusic, type BankPart, type BankPhrase } from '../../game/types'
import { inside } from '../fields'
import { type Issue, stops } from '../issues'
import { type JobRun } from '../jobs'
import { nearestNames } from '../names'
import { type Piece, type PiecePart } from '../piece'
import { STOCK_DEVICES } from '../piece/sounds'
import { amount, counted, quoted, quotedName } from '../say'
import { type ToolHost } from '../tools/host'
import { fileNames } from './file-names'
import { strengthLive, strengthOf } from './gaps'
import { layerOf, MAIN } from './layers'
import { liveMusic, patchOf, whyNotLive } from './live'
import { renderMusic } from './music'
import { saidOfLive, saidOfMusic } from './music-said'
import { phraseLengths } from './phrases'
import { contentOf, pieceOf, usedIn } from './piece-source'
import { type Baked, type FoundThing, inDb, type MadeSound, type MadeThing } from './thing'

/** Music that is to be made from a piece. */
type Written = BankMusic & Required<Pick<BankMusic, 'piece'>>

/** Finds the music of this name, and says what is wrong with it. */
export async function musicThing(
  name: string,
  music: Written,
  host: ToolHost,
): Promise<FoundThing> {
  const path = inside('music', name)
  const { live = false, layers = {}, parts } = music
  const found = await pieceOf(music.piece as string | JsonObject, name, host)
  const { piece, kept } = found
  const issues = [
    ...found.issues.map((issue) => ({ ...issue, path: within(path, 'piece', issue.path) })),
    ...(found.isToEnd ? [goesRound(path)] : []),
    ...(piece
      ? [
          ...formIssues(piece, path),
          ...layerIssues(piece, music, path),
          ...partIssues(piece, music, path),
        ]
      : []),
  ]
  const changed = found.changed && { kind: 'music' as const, names: [name], kept: found.changed }
  if (!piece || stops(issues)) return { issues, changed }
  const inLayers = piece.parts.map((part) => [part.name, layerOf(layers, part.name)])
  return {
    ...{ issues, changed },
    thing: {
      ...{ path, kind: 'music', names: [name], goesOn: false, uses: usedIn(piece), kept },
      content: {
        ...{ piece: contentOf(piece), layers: inLayers, live },
        parts: live ? ((parts ?? null) as unknown as JsonValue) : null,
      },
      phrases: () => phraseLengths(piece),
      layers: Object.keys(layers),
      written: found.written,
      make: (run) => (live ? madeLive : madeToFiles)(piece, music, host, run),
    },
  }
}

/** A place that was counted from a field, counted from the bank. */
export const within = (path: string, field: string, place: string): string =>
  place === '' ? inside(path, field) : inside(inside(path, field), place)

// --- What is wrong -----------------------------------------------------------------------

/** Who writes that a piece does not go round means it to end, and in a game no music does by itself. */
const goesRound = (path: string): Issue => ({
  kind: 'mended',
  path: within(path, 'piece', 'loop'),
  message:
    'is false, and a game plays its music round and round: after the last section comes the first. For one that is to end, write a section with nothing in it at its end, as long as the last notes ring, and ask for no music there',
})

/** Each section of the form is a phrase, and a game plays nothing of music that has too many. */
function formIssues({ form }: Piece, path: string): Issue[] {
  if (form.length <= MOST_PHRASES) return []
  const message = `has ${form.length} sections in its form, and music of a game has ${MOST_PHRASES} at most: write fewer that are longer`
  return [{ kind: 'wrong', path: inside(path, 'piece'), message }]
}

function layerIssues({ parts }: Piece, { layers = {} }: Written, path: string): Issue[] {
  const names = parts.map(({ name }) => name)
  return Object.entries(layers).flatMap(([layer, its]) =>
    (its.parts ?? []).flatMap((part, index): Issue[] => {
      const place = `${path}.layers.${layer}.parts[${index}]`
      if (!names.includes(part)) return [noPart(place, part, names)]
      const first = layerOf(layers, part)
      if (first === layer) return []
      const message = `${quoted(part)} is in the layer ${quoted(first)} already, and stays in that one alone`
      return [{ kind: 'mended', path: place, message }]
    }),
  )
}

const noPart = (path: string, part: string, names: readonly string[]): Issue => ({
  ...{ kind: 'wrong', path, message: `the piece has no part ${quotedName(part)}` },
  near: nearestNames(part, names, 3, true),
})

/** What is wrong with what the bank says of single parts, and with parts that cannot be played live. */
function partIssues({ parts }: Piece, music: Written, path: string): Issue[] {
  const { live = false, parts: said = {} } = music
  if (!live) {
    if (Object.keys(said).length === 0) return []
    const message =
      'is for music that is played live, and this is made into files: a dial can bring a layer of it in, and turn nothing inside of a part. It was left out'
    return [{ kind: 'mended', path: inside(path, 'parts'), message }]
  }
  const names = parts.map(({ name }) => name)
  return [
    ...parts.flatMap((part): Issue[] => {
      const why = whyNotLive(part)
      if (why === undefined) return []
      const message = `cannot be, since ${quoted(part.name)} ${why}`
      return [{ kind: 'wrong', path: inside(path, 'live'), message }]
    }),
    ...Object.entries(said).flatMap(([name, its]) => {
      const place = inside(inside(path, 'parts'), name)
      const part = parts.find((each) => each.name === name)
      return part ? turnIssues(part, its, place) : [noPart(place, name, names)]
    }),
  ]
}

/** What a dial is to turn and is not there: the game would turn nothing, and say nothing of it. */
function turnIssues(part: PiecePart, { patch, turns = [] }: BankPart, path: string): Issue[] {
  if (whyNotLive(part) !== undefined) return []
  const { instrument, effects } = patch ?? patchOf(part)
  const devices = [...(instrument ? [instrument] : []), ...effects].map(({ deviceId }) => deviceId)
  return turns.flatMap(({ param, device = 0, from, to }, index): Issue[] => {
    const place = `${path}.turns[${index}]`
    const id = devices.at(device)
    if (id === undefined) {
      const there = devices.map((each, n) => `${n} is ${each}`).join(', ')
      const message = `is ${device}, and the part has ${counted(devices.length, 'device')}: ${there}`
      return [{ kind: 'wrong', path: inside(place, 'device'), message }]
    }
    const controls = STOCK_DEVICES.describe(id)?.params ?? {}
    if (!Object.hasOwn(controls, param)) {
      const message = `${id} has no control ${quotedName(param)}`
      const near = nearestNames(param, Object.keys(controls), 3, true)
      return [{ kind: 'wrong', path: inside(place, 'param'), message, near }]
    }
    const spec = controls[param]
    return Object.entries({ from, to }).flatMap(([end, value]): Issue[] => {
      const nearest = clampParam(spec, value)
      if (nearest === value) return []
      const message = `is ${amount(value)}, and ${param} of ${id} goes from ${amount(spec.min)} to ${amount(spec.max)}, so it is turned to ${amount(nearest)}`
      return [{ kind: 'mended', path: inside(place, end), message }]
    })
  })
}

// --- The making --------------------------------------------------------------------------

async function madeToFiles(
  piece: Piece,
  { layers = {} }: Written,
  { workers, held }: ToolHost,
  run?: JobRun,
): Promise<MadeThing> {
  const made = await renderMusic(piece, { layers, workers, held, ...run })
  const called = fileNames(Object.keys(layers))
  const sounds: MadeSound[] = []
  /** For each phrase, where the sound of each of its layers is among those. */
  const places = made.phrases.map(({ section, layers: its }, index) => {
    const [title] = fileNames([section]).values()
    return [...its].map(([layer, audio]) => {
      const at = sounds.findIndex((each) => each.audio === audio)
      if (at >= 0) return [layer, at] as const
      const end = layer === MAIN ? '' : `_${called.get(layer) ?? ''}`
      sounds.push({ audio, round: false, end: `/${index + 1}-${title}${end}` })
      return [layer, sounds.length - 1] as const
    })
  })
  const phrases = made.phrases.map(({ section, seconds }, index) => {
    return { section, seconds, its: places[index] }
  })
  const baked = inFiles(phrases, inDb(made.levelDb))
  const strength = strengthOf(piece, layers, made)
  return { sounds, said: saidOfMusic(piece, layers, made), baked, strength }
}

/** A phrase, and for each of its layers where the sound of it is among all. */
interface Placed extends Pick<BankPhrase, 'section' | 'seconds'> {
  readonly its: readonly (readonly [layer: string, at: number])[]
}

/** What a bank has of music in files. Made here, it holds on to nothing else that the making had at hand. */
const inFiles =
  (phrases: readonly Placed[], levelDb: number): MadeThing['baked'] =>
  (files) => ({
    levelDb,
    phrases: phrases.map(({ its, ...phrase }) => ({
      ...phrase,
      files: Object.fromEntries(its.map(([layer, at]) => [layer, files[at]])),
    })),
  })

async function madeLive(
  piece: Piece,
  { layers = {}, parts: said }: Written,
  { workers, held }: ToolHost,
  run?: JobRun,
): Promise<MadeThing> {
  const made = await liveMusic(piece, { layers, parts: said, workers, held, ...run })
  const { phrases, parts, levelDb } = made
  return {
    sounds: [],
    said: saidOfLive(made),
    strength: strengthLive(piece, layers, phrases),
    baked: asNotes({ phrases, parts, levelDb: inDb(levelDb) }),
  }
}

/** The same of music that is written as notes. */
const asNotes = (its: Baked) => (): Baked => its
