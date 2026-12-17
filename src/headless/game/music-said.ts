// What there is to say of music once it is made for a game: what of the piece
// is not in it, and where it is not what the piece was.

import { BUDGET, FOR_THE_REST } from '../../game/loader'
import { listed } from '../names'
import { type Piece } from '../piece'
import { counted, quoted, sizeSaid } from '../say'
import { type Layers } from './layers'
import { type SharedDevice } from './left-out'
import { type LiveMusic } from './live'
import { type MusicSound } from './music'

/** What is louder or softer than it was by more than this is told of, in dB. */
const MUCH = 2
/** A layer that gets no louder than this is not heard, in dB under full scale. */
const SILENT = -70

/** Everything of one piece of music, in sentences. */
export function saidOfMusic(piece: Piece, layers: Layers, made: MusicSound): string[] {
  const { leftOut, apart, changedDb } = made
  const gone = [...leftOutSaid(leftOut), ...fadesSaid(piece)]
  const why = gone.length > 0 ? 'for that' : 'without the limiter at its end'
  return [
    ...gone,
    ...(Math.abs(changedDb) > MUCH
      ? [`Its mix came out ${byDb(changedDb)} ${why}, which the level of the music makes up for.`]
      : []),
    ...apartSaid(apart),
    ...phrasesSaid(made),
    ...pickupSaid(piece),
    ...silentSaid(layers, made),
    ...largeSaid(made),
  ]
}

/** The same of music that is played live. */
export function saidOfLive({ without }: LiveMusic): string[] {
  return without.length === 0
    ? []
    : [`It is played live, so it is without ${listed(without, 'and')}.`]
}

const byDb = (db: number): string => `${Math.abs(db).toFixed(1)} dB ${db > 0 ? 'louder' : 'softer'}`

/** `the compressor of the mix`, `the tape of the group "strings"`. */
const deviceSaid = ({ device, where, of }: SharedDevice): string =>
  `the ${device} of the ${where}${of === undefined ? '' : ` ${quoted(of)}`}`

function leftOutSaid(leftOut: readonly SharedDevice[]): string[] {
  if (leftOut.length === 0) return []
  const it = leftOut.length === 1 ? 'it' : 'them'
  return [
    `Left out: ${listed(leftOut.map(deviceSaid))}. Parts of several layers go through ${it}, and what works by level does not add up where a layer is gone. It stays in a group whose parts are all in one layer, and among the effects of a part.`,
  ]
}

function apartSaid(apart: readonly SharedDevice[]): string[] {
  if (apart.length === 0) return []
  return [
    `Each layer has one of its own of ${listed(apart.map(deviceSaid))}, which is near to one for all and not the same. A hall-reverb, a plate-reverb, a convolver-reverb or a delay is the same.`,
  ]
}

/** The sections that are not as loud beside each other as they were, each once. */
function phrasesSaid({ phrases }: MusicSound): string[] {
  const apart = new Map<string, number>()
  for (const { section, louderDb } of phrases) {
    const most = apart.get(section) ?? 0
    if (Math.abs(louderDb) > Math.max(MUCH, Math.abs(most))) apart.set(section, louderDb)
  }
  if (apart.size === 0) return []
  const each = [...apart].map(([section, db]) => `${quoted(section)} is ${byDb(db)}`)
  return [
    `Beside the rest of the music, ${listed(each)} than in the piece as it was written: nothing holds the mix any more.`,
  ]
}

function fadesSaid({ mix: { fadeIn, fadeOut } }: Piece): string[] {
  const fades = [
    ...(fadeIn > 0 ? [`comes in over ${counted(fadeIn, 'beat')}`] : []),
    ...(fadeOut > 0 ? [`goes out over ${counted(fadeOut, 'beat')}`] : []),
  ]
  return fades.length === 0
    ? []
    : [
        `The piece ${listed(fades)}. A game plays its phrases round and round, so that was left out.`,
      ]
}

function pickupSaid({ form: [first], loop }: Piece): string[] {
  return loop || first.pickup === 0
    ? []
    : [
        `The pickup of ${quoted(first.name)} is at the end of the last phrase, so it is heard from the second time round on.`,
      ]
}

function silentSaid(layers: Layers, { phrases }: MusicSound): string[] {
  return Object.entries(layers).flatMap(([layer, { parts = [] }]) => {
    const heard = phrases.some(({ layers: its }) => {
      const sound = its.get(layer)
      return sound !== undefined && 20 * Math.log10(loudestOf(sound.channels)) > SILENT
    })
    if (heard) return []
    const why = parts.length === 0 ? ': no part of the piece is named in it' : ' in every phrase'
    return [`The layer ${quoted(layer)} is silent${why}.`]
  })
}

function loudestOf(channels: readonly Float32Array[]): number {
  let most = 0
  for (const channel of channels) for (const x of channel) most = Math.max(most, Math.abs(x))
  return most
}

/** All of the music that plays is held at once, each sound of it as it is decoded. */
function largeSaid({ phrases }: MusicSound): string[] {
  const sounds = new Set(phrases.flatMap(({ layers }) => [...layers.values()]))
  const bytes = [...sounds].reduce(
    (sum, { channels }) => sum + 4 * channels.length * channels[0].length,
    0,
  )
  if (bytes <= BUDGET) return []
  return [
    `Decoded it is ${sizeSaid(bytes)}, and a game holds ${sizeSaid(BUDGET)} of sound unless it is made with another "budgetBytes". It plays all the same, and leaves ${sizeSaid(BUDGET * FOR_THE_REST)} to what does not play just then. It takes less with fewer layers, or with a shorter round.`,
  ]
}
