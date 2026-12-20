// What there is to say of music once it is made for a game: what of the piece
// is not in it, and where it is not what the piece was.

import { type PlanarAudio } from '../../core/render/encode'
import { BUDGET, FOR_THE_REST } from '../../game/loader'
import { listed } from '../names'
import { type Piece } from '../piece'
import { pedalIn } from '../piece/pedal'
import { recordingSaid, recordingsSaid } from '../piece/sounds'
import { Timeline } from '../piece/timeline'
import { counted, quoted, sizeSaid } from '../say'
import { isSetting, nameOf } from './goes-on'
import { type Layers } from './layers'
import { type SharedDevice } from './left-out'
import { type LiveMusic } from './live'
import { type MusicSound, type PhraseSound } from './music'

/** What is louder or softer than it was by more than this is told of, in dB: the whole of a mix, and a section or a part of it. */
const MUCH = 2
const APART = 1
/** How loud a section is that is this far under the strongest is nothing to anybody, in dB. */
const HARDLY_HEARD = 45
/** A layer that gets no louder than this is not heard, in dB under full scale. */
const SILENT = -70
/** What takes more than this share of all the sound there is, and could take less, is told of. */
const MUCH_OF_IT = 0.25

/** Everything of one piece of music, in sentences. */
export function saidOfMusic(piece: Piece, layers: Layers, made: MusicSound): string[] {
  const { leftOut, apart, changedDb, heldDb } = made
  const gone = [...leftOutSaid(leftOut), ...fadesSaid(piece)]
  const why = gone.length > 0 ? ' for that' : heldDb > 0 ? ' without the limiter at its end' : ''
  return [
    ...gone,
    ...(Math.abs(changedDb) > MUCH
      ? [`Its mix came out ${byDb(changedDb)}${why}, which the level of the music makes up for.`]
      : []),
    ...apartSaid(apart),
    ...phrasesSaid(piece, made),
    ...partsSaid(made),
    ...cutSaid(piece, made),
    ...pickupSaid(piece),
    ...jumpsSaid(piece, made),
    ...silentSaid(layers, made),
    ...largeSaid(piece, made),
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
  // Its other work, which is to make room where the music is loud, is the part that goes by level.
  const isTone = leftOut.some(({ device }) => device === 'ambient-eq')
  return [
    `Left out: ${listed(leftOut.map(deviceSaid))}. Parts of several layers go through ${it}, and what works by level does not add up where a layer is gone. It stays in a group whose parts are all in one layer, and among the effects of a part.${isTone ? ' An ambient-eq stays where it is with "clear": 0.' : ''}`,
  ]
}

function apartSaid(apart: readonly SharedDevice[]): string[] {
  if (apart.length === 0) return []
  return [
    `Each layer has one of its own of ${listed(apart.map(deviceSaid))}, which is near to one for all and not the same. A hall-reverb, a plate-reverb, a convolver-reverb or a delay is the same.`,
  ]
}

/**
 * The sections that are not as loud beside the rest as they were, each once.
 * The rest is as much of the music as is louder or softer by the same. A
 * section that comes again is one sound for all of its times, and the piece
 * plays no two of them alike: each note is struck anew, and a sound has more
 * than one take. So it is held against all of them, and nothing is told of one
 * that is as loud as any of them was.
 */
function phrasesSaid({ mix }: Piece, { phrases, leftOut, heldDb }: MusicSound): string[] {
  const heard = phrases.filter(({ underDb }) => underDb < HARDLY_HEARD)
  const lastsAt = (db: number): number =>
    sumOf(heard.map(({ louderDb, seconds }) => (Math.abs(louderDb - db) > APART ? 0 : seconds)))
  const rest = heard
    .map(({ louderDb }) => louderDb)
    .reduce((a, b) => {
      const more = lastsAt(b) - lastsAt(a) || Math.abs(a) - Math.abs(b)
      return more > 0 ? b : a
    }, 0)
  /** How far it is from every one of its times: nothing where it lies between two of them. */
  const apartBy = (phrase: PhraseSound): number => {
    const times = heard
      .filter((each) => isOneSound(each, phrase))
      .map(({ louderDb }) => louderDb - rest)
    return Math.min(Math.max(0, Math.min(...times)), Math.max(...times))
  }
  const apart = new Map<string, number>()
  for (const phrase of heard) {
    const [by, most] = [apartBy(phrase), apart.get(phrase.section) ?? 0]
    if (Math.abs(by) > Math.max(APART, Math.abs(most))) apart.set(phrase.section, by)
  }
  if (apart.size === 0) return []
  const each = [...apart].map(([section, db]) => `${quoted(section)} is ${byDb(db)}`)
  const why = leftOut.length > 0 || heldDb > 0 ? ': nothing holds the mix any more' : ''
  const said = `Beside the rest of the music, ${listed(each)} than in the piece as it was written${why}.`
  // What was left out has said already how it stays. The limiter has nothing to do in a softer piece.
  if (leftOut.length > 0 || heldDb === 0) return [said]
  const loudness = Math.floor(mix.loudness - heldDb)
  return [
    `${said} At ${quoted('loudness')} ${loudness} in its ${quoted('mix')} the piece is not held down either, and is as the game has it.`,
  ]
}

/** Whether two phrases are the same sound, each layer of them. */
const isOneSound = ({ layers }: PhraseSound, other: PhraseSound): boolean =>
  layers.size === other.layers.size &&
  [...layers].every(([name, sound]) => other.layers.get(name) === sound)

/** The parts that are not as loud as they were, for what their instruments had in them in the piece. */
function partsSaid({ partsDb }: MusicSound): string[] {
  const apart = [...partsDb].filter(([, db]) => Math.abs(db) > APART)
  if (apart.length === 0) return []
  const each = apart.map(([part, db]) => `${quoted(part)} is up to ${byDb(db)}`)
  return [
    `Each phrase begins with its instruments at rest, and in the piece they still have in them what they played before. So ${listed(each)} than there.`,
  ]
}

/** Recordings that sound past the end of their sections in the piece, and not where the music of a game stops. */
function cutSaid({ parts }: Piece, { cutOver }: MusicSound): string[] {
  if (cutOver.length === 0) return []
  const cut = parts.filter(({ name }) => cutOver.includes(name))
  const what = recordingsSaid(cut.map(({ sound }) => recordingSaid(sound)))
  const isOne = cutOver.length === 1
  const [they, are] = isOne ? ['it', 'is'] : ['they', 'are']
  return [
    `${listed(cutOver.map(quoted))} ${are} cut out of ${what} past the end of a section, and each section has ${isOne ? 'it' : 'them'} up to its own end: where the music stops or a layer leaves, ${they} ${are} gone at once. A note that an instrument plays rings on.`,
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

/** What of a pickup comes before the first beat of all, which is that of the first section or of one after it that is longer than what is before it. */
function pickupSaid({ form, loop }: Piece): string[] {
  const { places, pickup } = new Timeline(form, loop)
  const its = places.find(({ section, beat }) => pickup > 0 && section.pickup - beat === pickup)
  if (!its) return []
  const what = its.index === 0 ? 'The pickup' : 'The start of the pickup'
  return [
    `${what} of ${quoted(its.section.name)} is at the end of the last phrase, so it is heard from the second time round on.`,
  ]
}

/** What begins again with each round and is somewhere else by then, and how it does not jump there. */
function jumpsSaid({ form, moves }: Piece, { jumps }: MusicSound): string[] {
  const names = [...new Set(jumps.map(nameOf))]
  if (names.length === 0) return []
  const isLfo = (name: string): boolean =>
    moves.some(({ target, lfo }) => nameOf(target) === name && lfo !== undefined)
  const beats = form.reduce((sum, { bars, beatsPerBar }) => sum + bars * beatsPerBar, 0)
  const how = [
    ...(names.every(isLfo) ? [] : ['What ends where it begins does not.']),
    ...(names.some(isLfo)
      ? [`An LFO does not where its round goes into the ${counted(beats, 'beat')} of the piece.`]
      : []),
  ]
  const jump = names.length === 1 ? 'jumps' : 'jump'
  return [
    `What moves over the whole piece begins again with each round of it, so ${listed(names.map(quoted), 'and')} ${jump} back where the last phrase goes over into the first. ${how.join(' ')}`,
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
function largeSaid({ parts, form, moves }: Piece, { phrases, again }: MusicSound): string[] {
  /** How long the phrase of each sound is, for each sound once. */
  const sounds = new Map(
    phrases.flatMap(({ seconds, layers }) =>
      [...layers.values()].map((sound) => [sound, seconds] as const),
    ),
  )
  const bytesOf = ({ channels }: PlanarAudio, from = 0): number =>
    4 * channels.length * Math.max(0, channels[0].length - from)
  const bytes = sumOf([...sounds.keys()].map((sound) => bytesOf(sound)))
  if (bytes <= BUDGET) return []
  const rings = sumOf(
    [...sounds].map(([sound, seconds]) => bytesOf(sound, Math.round(seconds * sound.sampleRate))),
  )
  const others = sumOf(again.map((sound) => bytesOf(sound)))
  const isLong = !moves.every(isSetting)
  const isOnPedal = form.some((section) => parts.some((part) => pedalIn(part, section)))
  const reasons = [
    ...(isLong ? ['what moves over the whole piece is somewhere else by then'] : []),
    ...(isOnPedal
      ? [
          'the "pedal" comes up at another time after them, or what still rings there is moved another way',
        ]
      : []),
  ]
  const why =
    reasons.length > 0
      ? reasons.join(', and since ')
      : 'the sections around them do something else to them'
  return [
    `Decoded it is ${sizeSaid(bytes)}, and a game holds ${sizeSaid(BUDGET)} of sound unless it is made with another "budgetBytes". It plays all the same, and leaves ${sizeSaid(BUDGET * FOR_THE_REST)} to what does not play just then. It takes less with fewer layers, or with a shorter round.`,
    ...(rings > MUCH_OF_IT * bytes
      ? [
          `${sizeSaid(rings)} of that rings on after its phrase, over the next one. That is less in a shorter room, where a "pedal" is changed as a section ends, and where the "params" of an instrument have it ring for a shorter time.`,
        ]
      : []),
    ...(others > MUCH_OF_IT * bytes
      ? [
          `${sizeSaid(others)} of that is sections that come again and are another sound each time, since ${why}.`,
        ]
      : []),
  ]
}

const sumOf = (all: readonly number[]): number => all.reduce((sum, each) => sum + each, 0)
