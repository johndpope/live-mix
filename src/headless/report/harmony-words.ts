// What the text of a report says of the tones of a piece: how many of its
// wrong ones are told in full, the row of the twelve notes, and what of both
// is another in the next version.

import { type MusicKey, pitchName, readKey, usesFlats } from '../music'
import { quoted } from '../say'
import { TONE_CODES } from './harmony-groups'
import { belongs } from './notes'
import { listedShort } from './say'
import { type PieceReport, type Problem, type RemarkCode, type Report } from './types'

/** How many problems of the tones are told in full, whatever else is wrong. */
const TONES_IN_FULL = 5
/** A note is heard from so many hundredths of the time on. */
const HEARD = 1
/** A note is heard more or less where it is by so many of them, and one outside the key where it is by so few. */
const MOVED = { any: 5, outside: 2 } as const

export const isOfTones = ({ code }: Problem): boolean => TONE_CODES.some((each) => each === code)

/** Whether the tones of a piece were held against each other. A report from before that was done says nothing of them. */
export const hasTones = ({ piece }: Report): boolean => piece?.twelve !== undefined

/** The problems that are told in full: `most` of any kind, and those of the tones beside them. */
export const toldInFull = (problems: readonly Problem[], most: number): Problem[] => [
  ...problems.filter((each) => !isOfTones(each)).slice(0, most),
  ...problems.filter(isOfTones).slice(0, TONES_IN_FULL),
]

const named = (note: number, key: MusicKey | undefined): string =>
  pitchName(note, key ? usesFlats(key) : false).replace(/-?\d+$/, '')

/** How often each of the twelve notes is heard, in one row: one that stands out of the key is a wrong one somewhere. */
export function twelveLine({ twelve = [], key: keyed }: PieceReport): string[] {
  const key = keyed === null ? undefined : readKey(keyed)
  const heard = twelve.flatMap((percent, note) => (percent >= HEARD ? [{ percent, note }] : []))
  if (heard.length === 0) return []
  const row = heard.map(({ percent, note }) => `${named(note, key)} ${percent}`).join(', ')
  const outside = heard.filter(({ note }) => key && !belongs(key, note))
  const strange =
    outside.length === 0
      ? ''
      : `; outside ${keyed}: ${outside.map(({ note }) => named(note, key)).join(', ')}`
  return ['', `notes heard, in % of the time: ${row}${strange}`]
}

/** What is worth a look in the notes of a part, for as long as it is no problem between its tones. */
const MILDER: readonly RemarkCode[] = ['wrong_notes', 'rubbing_notes', 'low_thirds', 'muddy_pedal']

/**
 * Whether what was worth a look in the notes of a part is a problem of its
 * tones in the second of two versions. It is told as new there, and is not gone.
 */
export function isWorseNow(
  before: Report,
  after: Report,
): (code: RemarkCode, part: string) => boolean {
  const was = new Set(before.problems.map(({ code, parts = [] }) => `${code} ${parts[0]}`))
  const worse = new Set(
    after.problems
      .filter((each) => isOfTones(each) && !was.has(`${each.code} ${each.parts?.[0]}`))
      .flatMap(({ parts = [] }) => parts),
  )
  return (code, part) => MILDER.includes(code) && worse.has(part)
}

/**
 * What is another in the tones of the second of two versions: the notes that
 * are heard more or less, and how much is left of what was wrong. `there` says
 * where the first one is: "before" of two versions of one piece.
 */
export function tonesApart(before: Report, after: Report, there: string): string[] {
  const [notes, still] = [notesApart(before, after), stillWrong(before, after, there)]
  return [
    ...(notes.length > 0 ? [`notes heard: ${notes.join(', ')}`] : []),
    ...(still.length > 0 ? [`still: ${listedShort(still)}`] : []),
  ]
}

function notesApart({ piece: was }: Report, { piece: is }: Report): string[] {
  if (!was?.twelve || !is?.twelve) return []
  const { twelve } = was
  const key = is.key === null ? undefined : readKey(is.key)
  return is.twelve.flatMap((percent, note) => {
    const by = percent - twelve[note]
    const isOutside = key !== undefined && !belongs(key, note)
    if (Math.abs(by) < MOVED.any && !(isOutside && by >= MOVED.outside)) return []
    const where = isOutside && by > 0 ? ` (outside ${is.key})` : ''
    return [`${named(note, key)} ${twelve[note]} to ${percent}%${where}`]
  })
}

/** What was measured of a problem, in words, for each of those that can be a little better. */
const MEASURED: Partial<Readonly<Record<Problem['code'], (measured: number) => string>>> = {
  clash: (places) => `in ${places} place${places === 1 ? '' : 's'}`,
  clash_in_part: (places) => `in ${places} place${places === 1 ? '' : 's'}`,
  chord_rings_on: (db) => `by ${db} dB`,
  overtone_clash: (places) => `in ${places} place${places === 1 ? '' : 's'}`,
  out_of_tune: (cents) => `by ${cents} cents`,
  tone_outside: (places) => `in ${places} place${places === 1 ? '' : 's'}`,
  gone_in_mono: (db) => `by ${db} dB`,
  one_sided: (db) => `by ${db} dB`,
}

function stillWrong(before: Report, after: Report, there: string): string[] {
  // One side can be as far under the other as it was, and be the other one.
  const [first, second] = [before, after].map(({ whole: { lean } }) => Math.sign(lean ?? 0))
  const side = (code: Problem['code'], its: number): string =>
    code === 'one_sided' && first * second < 0 ? ` to the ${its < 0 ? 'left' : 'right'}` : ''
  return after.problems.flatMap(({ code, parts = [], measured }) => {
    const said = MEASURED[code]
    const was = before.problems.find((each) => each.code === code && each.parts?.[0] === parts[0])
    if (!said || measured === undefined || was?.measured === undefined) return []
    const [then, now] = [side(code, first), side(code, second)]
    if (was.measured === measured && then === now) return []
    const its = [code, ...parts.slice(0, 1).map(quoted)].join(' ')
    return [`${its} ${said(measured)}${now} (${there} ${was.measured}${then})`]
  })
}
