// What is told of an instrument that was made here: what lies on each of its
// drums or keys, what was put right, what is weak in it still, and what a piece
// has for it. Whoever makes it, changes it or asks for it later is told the
// same, in the words that a call is written in.

import { noteName } from '../../library/entry'
import {
  countedIn,
  isKit,
  layersOf,
  type OwnInstrument,
  type OwnKey,
  recordingIn,
  type Take,
  takesIn,
} from '../../library/instruments/own'
import { inWords } from '../../library/instruments/sentences'
import { type HeardIn, playable } from '../../library/playable'
import { recordedRange, velocitiesOf } from '../../library/strength'
import { type InstrumentZone, type LibraryInstrument } from '../../library/types'
import { listed } from '../names'
import { LEAST_RANGE, MOST_RANGE } from '../piece/range'
import { amount, counted, quoted } from '../say'
import { secondsSaid, stepsOf } from './say-entry'
import { roundSaid } from './say-lasting'

/** So many drums have a line of their own, and so many of what one plays are named. */
const DRUMS = 24
const NAMES = 3
/** Of an instrument with notes each recording is told where there are no more than so many, and each key where they are no more than this. */
const TAKES = 12
const KEYS = 24
/** From the softest stroke to the hardest. What plays all of them is not told to. */
const ALL_STROKES = [1, 127] as const
/** A second note to try an instrument with that has one key, in half steps from that. */
const FIFTH = 7
/** Keys that go as far from soft to hard as each other, within so many dB, are told as one. */
const ALIKE_DB = 4

/** What it is, and out of how much: `a kit of 6 drums out of 7 recordings`. */
export function sizeSaid(instrument: OwnInstrument): string {
  const { keys } = instrument
  const what = isKit(instrument)
    ? `a kit of ${counted(keys.length, 'drum')}`
    : `an instrument of ${counted(keys.length, 'key')}`
  const takes = keys.flatMap((own) => own.takes)
  const { recordings: sounds, strokes } = countedIn(takes)
  const recordings = sounds === 1 ? 'one recording' : counted(sounds, 'recording')
  if (strokes === sounds) return `${what} out of ${recordings}`
  const whose = sounds === 1 ? `, ${quoted(recordingIn(takes[0].name))}` : ''
  return `${what} out of ${strokes} strokes of ${recordings}${whose}`
}

/** That its recordings are left alone, for whoever makes it: `, which stay where they are`. */
export function staySaid({ keys }: OwnInstrument): string {
  const sounds = new Set(keys.flatMap(({ takes }) => takes.map(({ sound }) => sound)))
  return sounds.size === 1 ? ', which stays as it is' : ', which stay where they are'
}

/** All there is to say of it, a line for each. `name` is what a piece plays it by, where there is something. */
export function instrumentLines(instrument: OwnInstrument, name?: string): string[] {
  const { right, weak, levels, note } = instrument
  return [
    ...(isKit(instrument) ? drumsSaid(instrument) : keysSaid(instrument)),
    ...right.map((sentence) => `put right: ${sentence}`),
    ...weak.map((sentence) => `weak: ${sentence}`),
    ...(levels === undefined ? [] : [`levels: ${levels}`]),
    ...(note === undefined ? [] : [`note: ${note}`]),
    ...(name === undefined
      ? []
      : [
          `to play it: a part with ${JSON.stringify({ sound: name })}, and in a section ${playedBy(instrument)}`,
        ]),
  ]
}

/** How long a note can be. What is bowed or blown stops short where it is written longer than its recording. */
export function lastsSaid(instrument: LibraryInstrument, heardIn: HeardIn): string[] {
  const { zones } = instrument
  const ending = zones.filter(({ loop }) => !loop)
  if (ending.length === 0) return ['a note lasts for as long as it is held']
  const seconds = ending.flatMap(({ sound, startFrame = 0, endFrame = Infinity }) => {
    const { seconds = 0, sampleRate = 1 } = heardIn(sound) ?? {}
    const its = Math.min(seconds, endFrame / sampleRate) - startFrame / sampleRate
    return its > 0 ? [its] : []
  })
  if (seconds.length === 0) return []
  // One by one, since a file can have more of them than a call takes.
  const [least, most] = [Math.min, Math.max]
    .map((of) => seconds.reduce((so, each) => of(so, each)))
    .map(secondsSaid)
  const long = least === most ? least : `${least} to ${most}`
  const { ends, dies } = playable(instrument, heardIn)
  // Nobody can have held what is struck. Of anything else that has hardly got softer nobody can tell.
  const where = dies === undefined ? ', where it is 6 dB softer by then' : ''
  const lasts =
    ends === 'alone' || ends === 'together'
      ? `lasts as long as its recording: ${long}. One that stops while it sounds rings on from there${where}`
      : `lasts no longer than its recording: ${long}`
  const over = new Set(ending.map(({ rootNote }) => rootNote))
  const round = new Set(zones.map(({ rootNote }) => rootNote).filter((key) => !over.has(key)))
  return round.size === 0
    ? [`a note ${lasts}`]
    : [`${roundSaid([...round].map(noteName))}. One of the others ${lasts}`]
}

/** How far an instrument goes from soft to hard as it was made, which a part has only where it asks for that. */
export function rangeSaid(
  { zones, rangeDb = 0 }: Pick<LibraryInstrument, 'zones' | 'rangeDb'>,
  heardIn: HeardIn,
  each = '',
): string[] {
  const db = Math.round(recordedRange(zones, heardIn) + rangeDb)
  if (db < LEAST_RANGE) return []
  const by = `by its recordings${rangeDb === 0 ? '' : ' and its file'}${each}`
  const range = Math.min(MOST_RANGE, db)
  return [`from pp to ff: ${db} dB ${by}. A part plays it so with "range":${range}`]
}

/**
 * The same of one that was made here, by those of its keys that have a soft and
 * a hard recording: of the others nobody heard it. Its file says nothing of it.
 */
export function ownRangeSaid(zones: readonly InstrumentZone[], heardIn: HeardIn): string[] {
  const layers = zones.filter((zone) => {
    const [low, high] = velocitiesOf(zone)
    return low > 1 || high < 127
  })
  const keys = [...new Set(layers.map(({ rootNote }) => rootNote))].map((key) => {
    const its = layers.filter(({ rootNote }) => rootNote === key)
    return Math.round(recordedRange(its, heardIn))
  })
  const [least, most] = [Math.min(...keys), Math.max(...keys)]
  const each = most - least > ALIKE_DB ? `, ${least} to ${most} dB key by key` : ''
  return rangeSaid({ zones: layers }, heardIn, each)
}

const drumOf = ({ key, drum }: OwnKey): string => drum ?? noteName(key)

function drumsSaid({ keys, stops }: OwnInstrument): string[] {
  const lines = keys.slice(0, DRUMS).map((own) => {
    const drum = drumOf(own)
    const ended = Object.hasOwn(stops, drum) ? stops[drum] : []
    const ends = ended.length === 0 ? '' : `. It stops the ${listed(ended)}`
    return `${drum}: ${takesSaid(own.takes)}${ends}`
  })
  const more = keys.slice(DRUMS).map(drumOf)
  return more.length === 0
    ? lines
    : [...lines, `${counted(more.length, 'more drum')}: ${more.join(', ')}`]
}

function keysSaid(instrument: OwnInstrument): string[] {
  const { keys } = instrument
  if (keys.length === 0) return []
  const played = `it is played from ${noteName(keys[0].low)} to ${noteName(keys[keys.length - 1].high)}`
  const sounds = new Set(keys.flatMap(({ takes }) => takes.map(({ sound }) => sound)))
  if (sounds.size > 1 && takesIn(instrument) <= TAKES) {
    return [...keys.map((own) => `${noteName(own.key)}: ${takesSaid(own.takes)}`), played]
  }
  return [
    `keys: ${keys.length > KEYS ? countOf(keys) : keys.map(keySaid).join(', ')}. I${played.slice(1)}`,
  ]
}

/** A key with how many recordings it has, where these are more than one. */
function keySaid({ key, takes }: OwnKey): string {
  const layers = layersOf(takes)
  if (takes.length === 1) return noteName(key)
  if (layers.length === 1) return `${noteName(key)} (${takes.length} in turn)`
  const isPair = layers.length === 2 && takes.length === 2
  return `${noteName(key)} (${isPair ? 'soft and hard' : `${takes.length} from soft to hard`})`
}

function countOf(keys: readonly OwnKey[]): string {
  const counts = keys.map(({ takes }) => takes.length)
  const [least, most] = [Math.min(...counts), Math.max(...counts)]
  const each = least === most ? counted(most, 'recording') : `${least} to ${most} recordings`
  return `${keys.length} from ${noteName(keys[0].key)} to ${noteName(keys[keys.length - 1].key)}, with ${each} each`
}

/** What a drum or a key plays: those of one strength in turn, and each lot with the strokes it is for. */
function takesSaid(takes: readonly Take[]): string {
  const layers = layersOf(takes)
  return layers
    .map((layer, i) => {
      const names = inWords(layer.map(takeSaid), NAMES)
      const turn = layer.length > 1 ? ' in turn' : ''
      const [{ strength: [low, high] = ALL_STROKES }] = layer
      if (low <= ALL_STROKES[0] && high >= ALL_STROKES[1]) return `${names}${turn}`
      return `${names}${turn} for ${i === 0 ? 'strokes of ' : ''}${low} to ${high}`
    })
    .join(', ')
}

/** A recording, with what was asked for of it. */
function takeSaid({ name, level = 0, tune = 0, pan = 0, loop }: Take): string {
  const asked = Object.entries({ level, tune, pan }).flatMap(([field, value]) =>
    value === 0 ? [] : [`${field} ${amount(value)}`],
  )
  if (loop === false) asked.push('loop false')
  return asked.length === 0 ? quoted(name) : `${quoted(name)} (${asked.join(', ')})`
}

/** What a section has for it. */
function playedBy(instrument: OwnInstrument): string {
  const { keys } = instrument
  if (isKit(instrument)) return stepsOf(keys.map(drumOf))
  const [first = 60, second = first + FIFTH] = keys.map(({ key }) => key)
  return JSON.stringify({ notes: `${noteName(first)}:1 ${noteName(second)}:1` })
}
