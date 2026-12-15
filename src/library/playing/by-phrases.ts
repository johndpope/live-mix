// A playing with no beat, told by its phrases: from when to when each of them
// sounds, and what it plays. A long recording has more of them than there is
// room for, so the ones that are long and clear come first when they are chosen.

import { kindInDoubt, meanSure } from './sure'
import { type Playing } from './types'
import {
  chordsAre,
  counted,
  drumsOver,
  named,
  percent,
  placesOf,
  rangeOf,
  type Told,
  unclear,
} from './words'

/** A phrase with more than this in it is told in rows of so many. */
const IN_A_ROW = 24
/** What is less sure than this is named as not clear. */
const CLEAR = { line: 0.8, chords: 0.7, strokes: 0.6 } as const

/** A thing that is played: how it is written, and how it is named where it is not clear. */
interface Thing {
  readonly atSec: number
  readonly endSec: number
  readonly sure: number
  readonly word: string
  readonly what: string
}

/** A row: a phrase, or a part of a long one. */
interface Stretch {
  readonly phrase: number
  readonly fromSec: number
  readonly toSec: number
  readonly words: readonly string[]
}

const seconds = (sec: number): string => `${sec.toFixed(1)}s`

export function byPhrases(playing: Playing): Told {
  const { kind, phrases, notes } = playing
  if (kind === 'nothing') throw new Error('What plays nothing has no phrases to be told by.')
  const { things, what, head, range, said, between } = thingsOf(playing)
  const groups = phrases.map((): Thing[] => [])
  for (const thing of things) groups[nearest(phrases, thing)]?.push(thing)

  const lengths = phrases.map(({ fromSec, toSec }) => toSec - fromSec)
  const order = groups
    .map((group, phrase) => ({ phrase, worth: lengths[phrase] * meanSure(group) }))
    .sort((a, b) => b.worth - a.worth)
  const stretches = order.flatMap(({ phrase }) =>
    stretchesOf(groups[phrase], phrase, phrases[phrase]),
  )

  const loud = kind === 'strokes' ? playing.strokes : notes
  const levels = phrases.map(() => ({ power: 0, all: 0 }))
  for (const { atSec, endSec, levelDb } of loud) {
    const level = levels[nearest(phrases, { atSec, endSec })]
    if (!level) continue
    level.power += 10 ** (levelDb / 10)
    level.all += 1
  }
  const from = (phrase: number): string => `from ${phrases[phrase].fromSec.toFixed(1)} s`
  const longest = most(lengths)
  const loudest = most(levels.map(({ power, all }) => power / Math.max(1, all)))
  const which = (): string => {
    if (phrases.length < 2) return ''
    if (loud.length === 0) return `The longest phrase is the one ${from(longest)}.`
    if (longest === loudest) return `The phrase ${from(longest)} is the longest and the loudest.`
    return `The longest phrase is the one ${from(longest)}, and the loudest the one ${from(loudest)}.`
  }

  const written = (parts: number): readonly Stretch[] =>
    stretches.slice(0, parts).sort((a, b) => a.fromSec - b.fromSec)
  const left = (parts: number): string => {
    if (parts === stretches.length) return ''
    if (parts === 0) return 'There is no room for its phrases here.'
    const rows = written(parts)
    const count = rows.reduce((sum, { words }) => sum + words.length, 0)
    const among = new Set(rows.map(({ phrase }) => phrase)).size
    const chosen =
      phrases.length > 1 ? `${among} of them, those that are long and clear, with ` : ''
    return `Written here are ${chosen}${count} of its ${counted(things.length, what)}.`
  }
  const doubtful = things.filter(({ sure }) => sure < CLEAR[kind])
  return {
    head: `${head} with no beat given: ${counted(things.length, what)}${range} in ${counted(phrases.length, 'phrase')}, ${percent(playing.sure)} sure.`,
    parts: stretches.length,
    rows: (parts) =>
      written(parts).map(
        ({ fromSec, toSec, words }) =>
          `${seconds(fromSec)}-${seconds(toSec)}: ${words.join(between)}`,
      ),
    after: (parts) => [
      left(parts),
      which(),
      kind === 'strokes' ? '' : drumsOver(playing),
      ...said,
      unclear([...kindInDoubt(playing), ...placesOf(doubtful)]),
    ],
  }
}

/** Where the largest of some values is. */
const most = (values: readonly number[]): number =>
  values.reduce((best, value, i) => (value > values[best] ? i : best), 0)

/** What is played, one thing after another, with how it is spoken of. */
function thingsOf(playing: Playing): {
  things: readonly Thing[]
  what: string
  head: string
  range: string
  said: readonly string[]
  between: string
} {
  if (playing.kind === 'strokes') {
    const things = playing.strokes.map(({ atSec, endSec, sure, drums }) => {
      const at = atSec.toFixed(2)
      const word = drums.join('+')
      return { atSec, endSec, sure, word: `${at} ${word}`, what: `${word} at ${at} s` }
    })
    return { things, what: 'stroke', head: 'Drums', range: '', said: [], between: ', ' }
  }
  const { name, said } = named(playing)
  if (playing.kind === 'chords') {
    const things = playing.chords.map(({ symbol, ...chord }) => {
      return { ...chord, word: symbol, what: `${symbol} at ${chord.atSec.toFixed(1)} s` }
    })
    return { things, what: 'chord', head: chordsAre(playing), range: '', said, between: ' ' }
  }
  const things = playing.notes.map(({ atSec, endSec, sure, note }) => {
    const word = name(note)
    return { atSec, endSec, sure, word, what: `${word} at ${atSec.toFixed(1)} s` }
  })
  const range = `, ${rangeOf(playing.notes, name)},`
  return { things, what: 'note', head: 'One note at a time,', range, said, between: ' ' }
}

/** The phrase that something sounds in for the most part, or begins nearest to. */
function nearest(
  phrases: Playing['phrases'],
  { atSec, endSec }: { readonly atSec: number; readonly endSec: number },
): number {
  let best = 0
  let most = -Infinity
  phrases.forEach(({ fromSec, toSec }, i) => {
    const both = Math.min(toSec, endSec) - Math.max(fromSec, atSec)
    if (both > most) {
      most = both
      best = i
    }
  })
  return best
}

/** A phrase in rows: one, or as many as it takes. */
function stretchesOf(
  things: readonly Thing[],
  phrase: number,
  { fromSec, toSec }: Playing['phrases'][number],
): Stretch[] {
  const rows = Math.ceil(things.length / IN_A_ROW)
  return Array.from({ length: rows }, (_, row) => {
    const its = things.slice(row * IN_A_ROW, (row + 1) * IN_A_ROW)
    const next = things[(row + 1) * IN_A_ROW]
    return {
      phrase,
      fromSec: row === 0 ? fromSec : its[0].atSec,
      toSec: next ? next.atSec : toSec,
      words: its.map(({ word }) => word),
    }
  })
}
