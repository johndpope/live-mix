// What there is to say of an instrument that was put together: what was put
// right in its recordings, and what is weak in it still, with what would mend it
// where something does. Its file has these sentences, so whoever asks for it
// later is told the same. What is said of a kit alone is in ./told-kit.ts.

import { noteName } from '../entry'
import {
  ANOTHER_NOTE,
  broughtTo,
  type Measured,
  type MeasuredKey,
  noteIn,
  offIn,
  offTogether,
} from './even'
import { LEAST_HELD_SEC } from './let-go'
import { octavesInWords, octavesOff } from './octaves'
import { layerOf, MOST_TUNE, type OwnInstrument, recordingIn, type Stops } from './own'
import {
  allCalled,
  called,
  hundredth,
  inWords,
  median,
  nameOf,
  notNone,
  range,
  tenth,
  theseAre,
} from './sentences'
import { HARDEST, SOFTEST } from './strengths'
import { type Ending } from './struck'
import { alone, broughtTogether, isOne, levelsSaid, noteSaid } from './told-kit'

/** So many places are told, or keys with one and the same fault. */
const PLACES = 3
/** Silence before a stroke is told from here on, in milliseconds. */
const LATE_MS = 5
/** A note rings short that rings for less than this share of the ones beside it, and by so many seconds. */
const SHORT_SHARE = 0.6
const SHORT_BY_SEC = 0.5
/** One that was cut is cut while it rings where it is not 30 dB down so many seconds before. */
const LAST_SEC = 0.05
/** From here on a recording that is turned up brings its noise up with it, in dB. */
const SOFT_DB = 6
/** Keys that lie further apart than this have notes between them that are far from both, in half steps. */
const APART = 9

/** What is said of an instrument. */
export type Told = Pick<OwnInstrument, 'right' | 'weak' | 'levels' | 'note'>

/** What is known of an instrument beside its keys. */
export interface Known extends Ending {
  /** The drums that a stroke of another ends. */
  readonly stops?: Stops
}

/**
 * What there is to say of the keys of an instrument as they were put right, with
 * how they were before.
 */
export function told(
  keys: readonly MeasuredKey[],
  before: readonly MeasuredKey[],
  { stops = {}, ...ending }: Known = {},
): Told {
  const isKit = keys.every(({ drum }) => drum !== undefined)
  const takes = keys.flatMap((own) => own.takes)
  const [levels, note] = isKit ? [levelsSaid(keys, stops), noteSaid(keys)] : []
  return {
    ...(levels !== undefined && { levels }),
    ...(note !== undefined && { note }),
    right: [
      ...(isKit ? broughtTogether(keys) : [...tuned(takes), ...levelled(takes)]),
      ...begun(takes),
      ...faded(takes),
      ...turnedOver(takes),
      ...layered(keys, before),
    ],
    weak: [
      ...away(takes),
      ...(isKit
        ? alone(keys)
        : [
            ...stopDead(keys, ending),
            ...letGo(keys, ending),
            ...octavesAway(keys),
            ...ofAnotherNote(keys),
            ...ofNoNote(keys),
            ...neverAlone(keys),
            ...struckSoftly(keys),
            ...ringShort(keys),
            ...ringUnevenly(keys),
            ...farApart(keys),
            ...onlyOne(takes),
          ]),
    ],
  }
}

// --- What was put right -------------------------------------------------------------------

/** Which of the recordings something was done to, and by how much. */
function changedBy(
  takes: readonly Measured[],
  of: (one: Measured) => number | undefined,
  [what, unit]: readonly [what: string, unit: 'cents' | 'dB'],
): string[] {
  const those = takes.filter((one) => notNone(of(one)).length > 0)
  if (those.length === 0) return []
  const values = those.flatMap((one) => notNone(of(one)))
  return [`${theseAre(those, takes)} ${what}, by ${range(values, unit)}.`]
}

const tuned = (takes: readonly Measured[]): string[] =>
  changedBy(takes, ({ take }) => take.cents, ['tuned', 'cents'])

function levelled(takes: readonly Measured[]): string[] {
  // The ones that it was brought to the level of were taken away since, and it stays as it was.
  const [gainDb] = isOne(takes) ? notNone(takes[0].take.gainDb) : []
  return gainDb === undefined
    ? changedBy(takes, ({ take }) => take.gainDb, ['brought to the level of the others', 'dB'])
    : [`Its one recording is as loud as it was beside others, by ${range([gainDb], 'dB')}.`]
}

/** Of a recording that is played to its end: a part of one was cut where it was asked for. */
const isWhole = ({ take }: Measured): boolean => take.to === undefined

/** And from its start on. What lies before a place that was asked for need not be silent. */
const isFromStart = (one: Measured): boolean =>
  isWhole(one) && recordingIn(one.take.name) === one.take.name

/** The silence that lies before some strokes. */
function begun(takes: readonly Measured[]): string[] {
  const late = takes
    .filter(isFromStart)
    .map((one) => ({ one, ms: (1000 * (one.take.from ?? 0)) / (one.sampleRate ?? 48_000) }))
    .filter(({ ms }) => ms > LATE_MS)
    .sort((a, b) => b.ms - a.ms)
    .map(({ one, ms }) => [`${Math.round(ms)} ms`, called(one)] as const)
  if (late.length === 0) return []
  if (late.length === 1) return [`${late[0][0]} of silence before ${late[0][1]} is left out.`]
  const those = inWords(late.map(([ms, name]) => `${ms} of ${name}`))
  return [`Silence before the stroke is left out: ${those}.`]
}

/** Those that stop while they still sound, and those that end with a step, since they come to rest beside zero. */
function faded(takes: readonly Measured[]): string[] {
  const those = takes.filter((one) => isWhole(one) && one.take.fade !== undefined)
  const isBeside = ({ stroke }: Measured): boolean => stroke?.restsAt !== undefined
  const cut = allCalled(those.filter((one) => !isBeside(one)))
  const beside = allCalled(those.filter(isBeside))
  const [stop, sound] =
    cut.length === 1 ? ['stops', 'it still sounds'] : ['stop', 'they still sound']
  const endsOf = (names: readonly string[]): string =>
    names.length === 1 ? 'its end is' : 'their ends are'
  const come = beside.length === 1 ? 'does not come' : 'do not come'
  return [
    ...(cut.length === 0
      ? []
      : [`${inWords(cut)} ${stop} while ${sound}, so ${endsOf(cut)} faded.`]),
    ...(beside.length === 0
      ? []
      : [`${inWords(beside)} ${come} to rest at zero, so ${endsOf(beside)} faded.`]),
  ]
}

function turnedOver(takes: readonly Measured[]): string[] {
  const those = allCalled(takes.filter(({ take }) => take.turned !== undefined))
  if (those.length === 0) return []
  return [
    `The two sides of ${inWords(those)} cancel each other, so one of them is played turned over.`,
  ]
}

/** Keys whose soft and hard recordings were told apart here, since nobody had said which is which. */
function layered(keys: readonly MeasuredKey[], before: readonly MeasuredKey[]): string[] {
  const those = keys.filter((own, i) =>
    own.takes.some(({ take }, n) => take.strength && !before.at(i)?.takes.at(n)?.take.strength),
  )
  if (those.length === 0) return []
  // Between them there can be more, each for its own strokes.
  const apart = those.map(({ takes }) => {
    const level = (end: number, stroke: number): number => {
      const its = takes.filter(({ take }) => take.strength?.at(end) === stroke)
      return its.reduce((sum, { stroke: heard }) => sum + (heard?.loudestDb ?? 0), 0) / its.length
    }
    return Math.round(level(1, HARDEST) - level(0, SOFTEST))
  })
  return [
    `On ${inWords(those.map(nameOf))} the softer recordings are for soft strokes and the harder ones for hard strokes, ${range(apart, 'dB')} apart as they were played. With "strength":[1,127] on each they are played in turn.`,
  ]
}

// --- What is weak -------------------------------------------------------------------------

/** Those that were not there, so that nothing was measured of them. They can be back when this is read. */
function away(takes: readonly Measured[]): string[] {
  const those = allCalled(takes.filter(({ stroke }) => stroke === undefined))
  if (those.length === 0) return []
  const [was, it, as] =
    those.length === 1
      ? ['was', 'it was', 'is as it was']
      : ['were', 'they were', 'are as they were']
  return [
    `${inWords(those)} ${was} away when this was made, so ${it} not measured and ${as} before.`,
  ]
}

/** An instrument of one recording. One with several borrows from the keys beside a key. */
const onlyOne = (takes: readonly Measured[]): string[] =>
  isOne(takes)
    ? [
        'It is one recording, so every note of it is the same one, higher or lower. A list on a key is taken in turn.',
      ]
    : []

/** Each recording of notes with its key and with what was heard of its note. */
const notesOf = (keys: readonly MeasuredKey[]) =>
  keys.flatMap(({ key, takes }) =>
    takes.flatMap((one) => (one.stroke ? [{ key, one, note: one.stroke.note }] : [])),
  )

/** What is heard octaves from its key, as recordings are that lie on the keys of their names. */
function octavesAway(keys: readonly MeasuredKey[]): string[] {
  const all = notesOf(keys).map(({ key, one, note }) => ({
    ...{ ...one, note: key },
    heard: note && { ...note, value: broughtTo(key, note.value, one.take) },
  }))
  const { by, those } = octavesOff(all) ?? {}
  if (!by || !those) return []
  const [{ note }] = those
  const such = `such as ${noteName(note + by)} on ${noteName(note)}`
  return [
    `${theseAre(those, all)} heard ${octavesInWords(by)} their keys, ${such}, so a part sounds as far from what it says. A plain list of them as "notes" puts each where it is heard.`,
  ]
}

function ofAnotherNote(keys: readonly MeasuredKey[]): string[] {
  const those = notesOf(keys).flatMap(({ key, one, note }) => {
    const off = offIn(one, key)
    if (!note || off === undefined || Math.abs(off) <= ANOTHER_NOTE) return []
    const heard = Math.round(note.value)
    const tune = key - heard
    const or = Math.abs(tune) > MOST_TUNE ? '' : `, or give it "tune": ${tune}`
    return [
      `${called(one)} on ${noteName(key)} was heard as ${noteName(heard)}. Put it there${or}.`,
    ]
  })
  const more = those.length - PLACES
  return more > 0
    ? [
        ...those.slice(0, PLACES),
        `${more} more ${more === 1 ? 'was' : 'were'} heard as another note than that of the key.`,
      ]
    : those
}

/** Those that nobody can tell how far they are off. One that others of its string share the key with is tuned as they are. */
function ofNoNote(keys: readonly MeasuredKey[]): string[] {
  const unsure = keys.flatMap((own) => {
    const others = offTogether(own)
    return own.takes.flatMap((one) =>
      one.stroke && noteIn(one) === undefined
        ? [{ by: one.take.cents, others, name: `${called(one)} on ${noteName(own.key)}` }]
        : [],
    )
  })
  const asRecorded = unsure.filter(({ by }) => by === undefined)
  const asOthers = unsure.filter(({ by = NaN, others = NaN }) => Math.abs(by + others) < 0.1)
  return [
    ...noNoteSaid(
      asRecorded,
      'it is played as it was recorded',
      'they are played as they were recorded',
    ),
    ...noNoteSaid(
      asOthers,
      'it is tuned as the others on its key are',
      'they are tuned as the others on their keys are',
    ),
  ]
}

function noNoteSaid(
  those: readonly { readonly name: string }[],
  one: string,
  several: string,
): string[] {
  if (those.length === 0) return []
  const [so, moves] = those.length === 1 ? [one, 'it'] : [several, 'one']
  const names = inWords(those.map(({ name }) => name))
  return [`No sure note was heard in ${names}, so ${so}. "tune" moves ${moves} where it is off.`]
}

/** Keys that had to be turned up by far. */
function struckSoftly(keys: readonly MeasuredKey[]): string[] {
  const those = keys.flatMap((own) => {
    const gains = own.takes.map(({ take }) => take.gainDb ?? 0)
    const least = Math.min(...gains)
    return least >= SOFT_DB ? [{ name: nameOf(own), db: Math.round(least) }] : []
  })
  if (those.length === 0) return []
  const by = range(
    those.map(({ db }) => db),
    'dB',
  )
  const were = those.length === 1 ? 'was' : 'were'
  return [
    `${inWords(those.map(({ name }) => name))} ${were} struck ${by} softer than the others, so ${those.length === 1 ? 'its' : 'their'} noise comes up by as much.`,
  ]
}

/** Whether a recording is over at some time: one that goes round is not. */
const ends = ({ take }: Measured): boolean => typeof take.loop !== 'object'

/**
 * Keys with a recording that is cut before it is softer. The player makes a
 * string ring on where it was cut, but not what can have been held. A bow that
 * came off its string ended the note itself, and only the room is cut after it.
 */
function stopDead(keys: readonly MeasuredKey[], { isStruck = false, isHeld }: Ending): string[] {
  const those = keys.flatMap((own) => {
    const seconds = own.takes
      .filter(ends)
      .flatMap(({ stroke }) =>
        stroke?.ringsOn === false && !(isStruck ? stroke.held : isHeld && stroke.letGo)
          ? [stroke.ringsSec]
          : [],
      )
    return seconds.length > 0 ? [`${nameOf(own)} (${hundredth(Math.min(...seconds))} s)`] : []
  })
  if (those.length === 0) return []
  const [are, it, they] =
    those.length === 1
      ? ['is cut while it sounds', 'it', 'It']
      : ['are cut while they sound', 'them', 'They']
  // In a take the next stroke often begins right there, and then nothing but a short note will do.
  const orNone =
    keys.length > those.length ? `, or none: the keys beside ${it} play the note then` : ''
  return [
    `${inWords(those)} ${are}, and a longer note stops dead there. ${they} would ring on from an end that is 6 dB softer, or under a name that says what is struck or plucked, such as "evening guitar". Write ${it} short, or take a longer part of ${it}${orNone}.`,
  ]
}

/** Keys with a recording that was let go while it rang. What a bow or a breath keeps going is let go in the end, and is to be over there. */
function letGo(keys: readonly MeasuredKey[], { isStruck = false, isHeld }: Ending): string[] {
  if (isHeld) return []
  const those = keys.flatMap((own) => {
    const its = own.takes.flatMap(({ stroke, sampleRate = 48_000 }) =>
      stroke?.letGo && (isStruck || stroke.letGo.ringsOn)
        ? [{ to: stroke.letGo.at / sampleRate, sec: (stroke.letGo.at - stroke.from) / sampleRate }]
        : [],
    )
    const [first] = its.sort((a, b) => a.sec - b.sec)
    return first ? [{ ...first, name: nameOf(own) }] : []
  })
  if (those.length === 0) return []
  const [it, there] = those.length === 1 ? ['it', 'It'] : ['them', 'Each']
  const said = `On ${inWords(those.map(({ name, sec }) => `${name} (${hundredth(sec)} s)`))} the note was let go while it rang, and a longer one is over there.`
  const long = those.find(({ sec }) => sec >= LEAST_HELD_SEC)
  if (!long) return [`${said} Write ${it} short, or hold ${it} longer in another recording.`]
  const { name, to } = long
  const change = JSON.stringify({ [name]: { to: Math.floor(100 * to) / 100 } })
  return [`${said} ${there} rings on from an end right before that: ${change} in a change.`]
}

/** Keys that have only strokes in which others still sound. */
function neverAlone(keys: readonly MeasuredKey[]): string[] {
  const those = keys.filter(({ takes }) => takes.every(({ take }) => take.rung)).map(nameOf)
  if (those.length === 0) return []
  const were = those.length === 1 ? 'it was' : 'they were'
  return [`On ${inWords(those)} the notes before still sound, softer: ${were} never struck alone.`]
}

/** How long a recording rings, in seconds. Of one that was cut while it rings nobody can tell: it rings on from there. */
function ringOf(one: Measured): number | undefined {
  const { stroke, sampleRate = 48_000 } = one
  if (!stroke || !ends(one)) return undefined
  const { ringsOn, ringsSec, from, to } = stroke
  const isCut = ringsOn !== undefined && ringsSec > (to - from) / sampleRate - LAST_SEC
  return isCut ? undefined : ringsSec
}

/** Whether something that rings for so long is over long before what rings for as long as another. */
const isShort = (its: number, usual: number): boolean =>
  its < SHORT_SHARE * usual && usual - its > SHORT_BY_SEC

/** Keys whose notes are over long before those of the keys beside them. */
function ringShort(keys: readonly MeasuredKey[]): string[] {
  const rings = keys.map(({ takes }) => {
    const seconds = takes.flatMap((one) => ringOf(one) ?? [])
    return seconds.length > 0 ? median(seconds) : undefined
  })
  const those = keys.flatMap((own, i) => {
    const its = rings[i]
    const beside = [i - 2, i - 1, i + 1, i + 2].flatMap((n) => (n < 0 ? [] : (rings.at(n) ?? [])))
    if (its === undefined || beside.length === 0) return []
    const usual = median(beside)
    return isShort(its, usual)
      ? [`${nameOf(own)} rings ${tenth(its)} s, and the keys beside it ${tenth(usual)} s.`]
      : []
  })
  const more = those.length - PLACES
  return more > 0
    ? [
        ...those.slice(0, PLACES),
        `${more} more ${more === 1 ? 'key rings' : 'keys ring'} as much shorter than those beside ${more === 1 ? 'it' : 'them'}.`,
      ]
    : those
}

/** Recordings that are over long before those that come in turn with them. */
function ringUnevenly(keys: readonly MeasuredKey[]): string[] {
  const those = keys.flatMap((own) =>
    own.takes.flatMap((one) => {
      const others = own.takes.flatMap((other) =>
        other.take !== one.take && layerOf(other.take) === layerOf(one.take)
          ? (ringOf(other) ?? [])
          : [],
      )
      const its = ringOf(one)
      if (its === undefined || others.length === 0 || !isShort(its, median(others))) return []
      return [
        `On ${nameOf(own)} ${called(one)} rings ${tenth(its)} s, and what comes in turn with it ${tenth(median(others))} s.`,
      ]
    }),
  )
  const more = those.length - PLACES
  return more > 0
    ? [
        ...those.slice(0, PLACES),
        `${more} more ${more === 1 ? 'recording rings' : 'recordings ring'} as much shorter than what comes in turn with ${more === 1 ? 'it' : 'them'}.`,
      ]
    : those
}

function farApart(keys: readonly MeasuredKey[]): string[] {
  const those = keys.flatMap((own, i) => {
    const next = keys.at(i + 1)
    return next && next.key - own.key > APART ? [`${nameOf(own)} and ${nameOf(next)}`] : []
  })
  if (those.length === 0) return []
  const between =
    those.length > 1 ? `, between ${those.slice(1, PLACES).join(', and between ')}` : ''
  return [
    `There is no recording between ${those[0]}${between}, so notes far from both are less like it.`,
  ]
}
