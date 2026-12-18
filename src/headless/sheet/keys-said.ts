// What the keys of a part sound, in words. A sound that is struck by a key is
// meant to be one note, and it can be another one, or two, or come late, or be
// a phrase. Whoever writes for it and cannot hear that writes a wrong note
// under each right one. So it is said, and of a key that is what it is meant
// to be there is nothing to say.

import { pitchName } from '../music'
import { listed } from '../names'
import { listedShort, rounded } from '../report/say'
import { amount, counted } from '../say'
import { type KeyStruck, type KeyTone, type SheetPart } from './types'
import { heardAs } from './written'

export interface KeysSaidOptions {
  /** What a note is called. Default: with sharps. */
  readonly nameOf?: (note: number) => string
  /** Nothing else is told of the sound, so a key that sounds its own note alone is said to. */
  readonly isAlone?: boolean
}

/** So little is no other pitch, in semitones. */
const SAME = 0.1
/** What comes in no later than this after another is not said to be late, in seconds. */
const LATE_SEC = 0.05
/** What is louder or softer by less than this is as loud, in dB. */
const AS_LOUD_DB = 1.5
/** What loses more than the first of these where left and right are added is said to, and more than the second is all of it, in dB. */
const LOST_DB = { some: 6, all: 20 } as const
/** Keys that sound the same are told together, and no more than so many such lots. */
const MOST_KINDS = 3

/** A tone of a key that is a note of its own. */
interface Told extends KeyTone {
  /** How far it is from the key's own note, in semitones, without what all of the key is out of tune. */
  readonly by: number
}

/** A key, how often it is struck, and the notes it sounds, the one it is heard as first. */
interface Key {
  readonly key: number
  readonly strokes: number
  readonly notes: readonly Told[]
}

/** Names some of the keys of a part: `its key C4`, `its keys C4 and E4`, or `its keys` for all of them. */
type Which = (some: readonly Key[]) => string

/** What the keys that a part strikes sound, where that is not their own note alone, struck once and heard on one speaker too. */
export function struckSaid(
  { struck = [], notes, reading }: SheetPart,
  { nameOf = pitchName, isAlone = false }: KeysSaidOptions = {},
): string {
  const keys = struck.filter(({ tones }) => tones.length > 0).map(keyOf)
  if (keys.length === 0) {
    const isWritten = notes.some(({ from }) => from.is === 'written' || from.is === 'made')
    return struck.length > 0 && isWritten ? 'What its keys sound could not be told.' : ''
  }
  const which: Which = (some) => {
    const names = some.map(({ key }) => nameOf(key))
    if (some.length === 1) return `its key ${names[0]}`
    return some.length === keys.length ? 'its keys' : `its keys ${listedShort(names)}`
  }
  const said = [
    ...notesSaid(keys, which, nameOf),
    lostSaid(keys, which),
    // The notes of a phrase that was read are counted there.
    strokesSaid(
      keys.filter(({ strokes }) => strokes > (reading?.aStroke ?? 1)),
      which,
    ),
  ].filter((sentence) => sentence !== '')
  if (said.length > 0 || !isAlone) return said.join(' ')
  const once = keys[0].strokes === 1 ? ', struck once' : ''
  return sentence(`${which(keys)} sounds its own note alone${once}`)
}

/** A key as it is told: its notes in half steps from it, where all of them are as much out of tune as the first is. */
function keyOf({ key, tones, strokes }: KeyStruck): Key {
  const all = heardAs(tones)
  const own = Math.round(all[0].semitones)
  const notes = all.map((tone, i) => {
    const by = own + tone.semitones - all[0].semitones
    const isNear = i === 0 || Math.abs(by - Math.round(by)) <= SAME
    return { ...tone, by: (isNear ? Math.round(by) : rounded(by)) + 0 }
  })
  return { key: Math.round(key), strokes, notes }
}

const sentence = (text: string): string => `${text[0].toUpperCase()}${text.slice(1)}.`

/** What sounds for each kind of key, but for those that sound their own note alone. */
function notesSaid(keys: readonly Key[], which: Which, nameOf: (note: number) => string): string[] {
  const kinds = new Map<string, Key[]>()
  for (const one of keys) {
    const kind = one.notes.map(({ by }) => by).join()
    if (kind !== '0') kinds.set(kind, [...(kinds.get(kind) ?? []), one])
  }
  const all = [...kinds.values()]
  const more = all.slice(MOST_KINDS).flat().length
  return [
    ...all.slice(0, MOST_KINDS).map((some) => kindSaid(some, which, nameOf)),
    ...(more > 0
      ? [
          `${counted(more, 'more key')} of it ${more === 1 ? 'sounds' : 'sound'} something else than ${more === 1 ? 'its' : 'their'} own note alone.`,
        ]
      : []),
  ]
}

/** What keys sound that all have the same notes over or under their own. */
function kindSaid(some: readonly Key[], which: Which, nameOf: (note: number) => string): string {
  const [{ key, notes }] = some
  const isOne = some.length === 1
  const [own, sounds] = isOne ? ['its own', 'sounds'] : ['their own', 'sound']
  const off = (by: number): string =>
    `${counted(Math.abs(by), 'semitone')} ${by > 0 ? 'over' : 'under'}`
  const nameAt = (by: number): string | undefined =>
    isOne && Number.isInteger(by) ? nameOf(key + by) : undefined
  if (notes.length === 1) {
    const [{ by }] = notes
    const name = nameAt(by)
    const what = name === undefined ? `a note ${off(by)}` : `${name}, ${off(by)}`
    return sentence(`${which(some)} ${sounds} ${what} ${own}`)
  }
  const each = notes.map(({ by }, i) => {
    const name = by === 0 ? own : nameAt(by)
    const beside = some.map((one) => dbOf(one.notes[i]) - dbOf(one.notes[0]))
    const more = [
      ...(by !== 0 && name !== undefined ? [`${off(by)} it`] : []),
      ...(i === 0 ? [] : [loudSaid(beside)]),
      ...lateSaid(some.map((one) => one.notes[i].late)),
    ]
    return `${name ?? `one ${off(by)} it`}${more.length > 0 ? ` (${more.join(', ')})` : ''}`
  })
  const hasOwn = notes.some(({ by }) => by === 0)
  const count = `${notes.length} notes at once${hasOwn ? '' : ` and not ${own}`}`
  return sentence(`${which(some)} ${sounds} ${count}: ${listed(each)}`)
}

/** How loud a tone is, in dB beside the loudest of its key. */
const dbOf = ({ strength }: KeyTone): number => 40 * Math.log10(strength)

/** A stretch between two whole numbers, or the one number that both are. */
const between = (from: number, to: number): string =>
  Math.round(from) === Math.round(to)
    ? amount(Math.round(from))
    : `${amount(Math.round(from))} to ${amount(Math.round(to))}`

const spanOf = (values: readonly number[]): [least: number, most: number] => [
  Math.min(...values),
  Math.max(...values),
]

function loudSaid(dbs: readonly number[]): string {
  const [least, most] = spanOf(dbs)
  if (Math.max(-least, most) < AS_LOUD_DB) return 'as loud'
  if (most <= 0) return `${between(-most, -least)} dB softer`
  if (least >= 0) return `${between(least, most)} dB louder`
  return `from ${Math.round(-least)} dB softer to ${Math.round(most)} dB louder`
}

/** How late something comes, where it is late, in words of ten milliseconds. */
function lateSaid(secs: readonly number[]): string[] {
  const [least, most] = spanOf(secs).map((sec) => 10 * Math.round(100 * sec))
  if (most < 1000 * LATE_SEC) return []
  return [
    `${least < 1000 * LATE_SEC && least < most ? `up to ${most}` : between(least, most)} ms late`,
  ]
}

/** What is not there on one speaker, of the notes that keys are heard as. */
function lostSaid(keys: readonly Key[], which: Which): string {
  const some = keys.filter(({ notes: [first] }) => first.lost > LOST_DB.some)
  if (some.length === 0) return ''
  const [least, most] = spanOf(some.map(({ notes: [first] }) => first.lost))
  const softer = `${between(least, Math.min(most, LOST_DB.all))} dB softer`
  const how = least > LOST_DB.all ? 'gone' : most > LOST_DB.all ? `${softer} or gone` : softer
  const are = some.length === 1 ? 'is' : 'are'
  return sentence(`On one speaker, where left and right are added, ${which(some)} ${are} ${how}`)
}

/** That what is struck once is several strokes. */
function strokesSaid(some: readonly Key[], which: Which): string {
  if (some.length === 0) return ''
  const [least, most] = spanOf(some.map(({ strokes }) => strokes))
  const [plays, it] = some.length === 1 ? ['plays', 'it is'] : ['play', 'one is']
  return sentence(
    `${which(some)} ${plays} at least ${between(least, most)} strokes each time ${it} struck`,
  )
}
