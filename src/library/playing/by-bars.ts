// A playing that goes by beats, told in bars: its rows as a piece writes them,
// and beside them how it is played.

import { type Count, countOf, type Moment } from './beats'
import { chordRow, type Measure, noteRow, type Placed, stepRow } from './rows'
import { type Strength, strengthsOf } from './strengths'
import { kindInDoubt, meanSure } from './sure'
import { type NoteHeard, type Playing, type PlayingGrid } from './types'
import {
  chordsAre,
  counted,
  type Doubt,
  DRUMS,
  isBroken,
  listed,
  named,
  overIt,
  percent,
  placesOf,
  rangeOf,
  timing,
  type Told,
  unclear,
} from './words'

/** What is less sure than this is named as not clear. */
const CLEAR_NOTE = 0.8
const CLEAR_CHORD = 0.7
const CLEAR_STROKE = 0.6
/** A voice is written where its notes are this sure on average, and it has this share of the chords' time. */
const CLEAR_VOICE = 0.6
const HAS_VOICE = 0.5
/** A gap that is no more than this share of the way to the next note is how the note was let go, and no rest. */
const NO_REST = 0.2

/** The bars of a grid, the last of them filled up where the beats end inside it. */
const barsOf = ({ beats, beatsPerBar }: PlayingGrid): number =>
  Math.max(1, Math.ceil(beats / beatsPerBar - 1e-6))

function spanOf(grid: PlayingGrid): string {
  const { bpm, beats, beatsPerBar } = grid
  const bars = barsOf(grid)
  const tempo = `at ${Math.round(100 * bpm) / 100} BPM`
  if (bars * beatsPerBar - beats < 1e-6) {
    return `${counted(bars, 'bar')} of ${counted(beatsPerBar, 'beat')} ${tempo}`
  }
  return `${counted(beats, 'beat')} ${tempo}, filled up with a rest to ${counted(bars, 'bar')} of ${beatsPerBar}`
}

/** Where something is, as a piece counts: the first beat of the first bar is 1 of 1. */
function placeOf(beat: number, { beatsPerBar }: PlayingGrid): string {
  const bar = Math.floor(beat / beatsPerBar + 1e-6)
  const on = Math.round(100 * (beat - bar * beatsPerBar + 1)) / 100
  return `beat ${on} of bar ${bar + 1}`
}

/** What the rows that are written leave out. */
const heldTo = (parts: number, grid: PlayingGrid): string => {
  const bars = barsOf(grid)
  if (parts === bars) return ''
  return parts === 0
    ? 'There is no room for its rows here.'
    : `The rows are the first ${parts} of its ${counted(bars, 'bar')}.`
}

export function byBars(playing: Playing, grid: PlayingGrid): Told {
  switch (playing.kind) {
    case 'line':
      return lineByBars(playing, grid)
    case 'chords':
      return chordsByBars(playing, grid)
    case 'strokes':
      return strokesByBars(playing, grid)
    case 'nothing':
      throw new Error('What plays nothing has no bars to be told in.')
  }
}

/** One voice of a playing, on the steps that all of it counts in. */
interface Voice {
  readonly placed: readonly Placed[]
  /** How many notes another on their step was written in place of. */
  readonly left: number
}

function voiceOf(
  notes: readonly NoteHeard[],
  places: readonly number[],
  { step, steps }: Count,
  { bpm }: PlayingGrid,
  name: (note: number) => string,
): Voice {
  const weight = ({ atSec, endSec, sure }: NoteHeard): number => (endSec - atSec) * sure
  const best = new Map<number, NoteHeard>()
  notes.forEach((note, i) => {
    const there = best.get(places[i])
    if (!there || weight(note) > weight(there)) best.set(places[i], note)
  })
  const row = [...best].sort(([a], [b]) => a - b)
  const placed = row.map(([from, { atSec, endSec, note }], i): Placed => {
    const next = i + 1 < row.length ? row[i + 1][0] : steps
    const held = Math.max(1, Math.round(((endSec - atSec) * bpm) / 60 / step))
    const to = Math.min(next, from + held)
    return { from, to: next - to <= NO_REST * (next - from) ? next : to, name: name(note) }
  })
  return { placed, left: notes.length - row.length }
}

const measureOf = (count: Count, bars: number): Measure => ({
  step: count.step,
  perBar: count.perBar,
  bars,
})

/** Rows of notes, how they count, and what of them is not clear. */
interface Rows {
  readonly rows: (parts: number) => readonly string[]
  readonly counts: string
  readonly doubtful: readonly Doubt[]
}

/** Notes that follow one another. */
function inARow({ notes }: Playing, grid: PlayingGrid, name: (note: number) => string): Rows {
  const count = countOf(notes, grid)
  const { placed, left } = voiceOf(notes, count.places, count, grid, name)
  const without =
    left > 0
      ? `; ${counted(left, 'note')} between its steps ${left === 1 ? 'is' : 'are'} left out`
      : ''
  return {
    rows: (parts) => [`notes: ${noteRow(placed, measureOf(count, parts))}`],
    counts: `${timing('It counts', count)}${without}.`,
    doubtful: notes.flatMap(({ note, sure }, i) =>
      sure < CLEAR_NOTE
        ? [{ what: `${name(note)} on ${placeOf(count.places[i] * count.step, grid)}`, sure }]
        : [],
    ),
  }
}

function lineByBars(playing: Playing, grid: PlayingGrid): Told {
  const { notes } = playing
  const { name, said } = named(playing)
  const { rows, counts, doubtful } = inARow(playing, grid, name)
  const drums = drumRows(playing, grid, 'The drums count')
  return {
    head: `One note at a time: ${counted(notes.length, 'note')}, ${rangeOf(notes, name)}, in ${spanOf(grid)}, ${percent(playing.sure)} sure${overIt(playing)}.`,
    parts: barsOf(grid),
    rows: (parts) => (parts > 0 ? [...rows(parts), ...drums.rows(parts)] : []),
    after: (parts) => [
      heldTo(parts, grid),
      counts,
      drums.counts,
      ...said,
      unclear([...kindInDoubt(playing), ...placesOf(doubtful), ...placesOf(drums.doubtful)]),
    ],
  }
}

/** The lowest voice and the highest of chords, each where it is clear. */
function outerVoices(
  { chords, notes }: Playing,
  grid: PlayingGrid,
  name: (note: number) => string,
): Rows {
  const long = chords.reduce((sum, { atSec, endSec }) => sum + endSec - atSec, 0)
  const count = countOf(notes, grid)
  const doubtful: Doubt[] = []
  const voices = (['low', 'high'] as const).flatMap((which) => {
    const its = notes.flatMap((note, i) => (note.voice === which ? [i] : []))
    const voice = its.map((i) => notes[i])
    const sounds = voice.reduce((sum, { atSec, endSec }) => sum + endSec - atSec, 0)
    const sure = meanSure(voice)
    if (sounds < HAS_VOICE * long || sure < CLEAR_VOICE) {
      doubtful.push({ what: `the ${which}est voice`, sure })
      return []
    }
    const places = its.map((i) => count.places[i])
    return [{ which, placed: voiceOf(voice, places, count, grid, name).placed }]
  })
  const [one] = voices
  const what = voices.length > 1 ? 'Its two voices count' : `Its ${one?.which}est voice counts`
  return {
    rows: (parts) =>
      voices.map(({ which, placed }) => `${which}: ${noteRow(placed, measureOf(count, parts))}`),
    counts: voices.length > 0 ? `${timing(what, count)}.` : '',
    doubtful,
  }
}

function chordsByBars(playing: Playing, grid: PlayingGrid): Told {
  const { chords } = playing
  const { name, said } = named(playing)
  // A chord changes on a beat, or between two where a bar has half a beat too many.
  const unit = Number.isInteger(grid.beatsPerBar) ? 1 : 0.5
  const unitsOf = (seconds: number): number => Math.round((seconds * grid.bpm) / 60 / unit)
  const placed = chords.map(({ atSec, endSec, symbol }) => ({
    from: unitsOf(atSec),
    to: unitsOf(endSec),
    name: symbol,
  }))
  const perBar = Math.round(grid.beatsPerBar / unit)
  const doubtful = chords.flatMap(({ atSec, symbol, sure }) =>
    sure < CLEAR_CHORD
      ? [{ what: `${symbol} in bar ${Math.floor(unitsOf(atSec) / perBar) + 1}`, sure }]
      : [],
  )
  const thirds = chords.flatMap(({ symbol }) => (/^[A-G][#b]?5/.test(symbol) ? [symbol] : []))
  const without = [...new Set(thirds)].map(
    (symbol) => `the third of ${symbol}, which may be minor or major`,
  )
  const under = (isBroken(playing) ? inARow : outerVoices)(playing, grid, name)
  const drums = drumRows(playing, grid, 'The drums count')
  return {
    head: `${chordsAre(playing)}: ${counted(chords.length, 'chord')} in ${spanOf(grid)}, ${percent(playing.sure)} sure${overIt(playing)}.`,
    parts: barsOf(grid),
    rows: (parts) =>
      parts > 0
        ? [
            `chords: ${chordRow(placed, { step: unit, perBar, bars: parts })}`,
            ...under.rows(parts),
            ...drums.rows(parts),
          ]
        : [],
    after: (parts) => [
      heldTo(parts, grid),
      under.counts,
      drums.counts,
      ...said,
      unclear([
        ...kindInDoubt(playing),
        ...without,
        ...placesOf(doubtful),
        ...placesOf(under.doubtful),
        ...placesOf(drums.doubtful),
      ]),
    ],
  }
}

/** Drums, a row for each of them. */
function drumRows({ strokes }: Playing, grid: PlayingGrid, what: string): Rows {
  if (strokes.length === 0) return { rows: () => [], counts: '', doubtful: [] }
  const count = countOf(strokes satisfies readonly Moment[], grid)
  const rows = DRUMS.flatMap((drum) => {
    const its = strokes.flatMap(({ drums, drumsDb }, i) => {
      const at = drums.indexOf(drum)
      return at < 0 ? [] : [{ place: count.places[i], level: drumsDb[at] }]
    })
    if (its.length === 0) return []
    const signs = new Map<number, Strength>()
    const levels = new Map<number, number>()
    strengthsOf(
      its.map(({ level }) => level),
      drum,
    ).forEach((sign, i) => {
      const { place, level } = its[i]
      if (level <= (levels.get(place) ?? -Infinity)) return
      signs.set(place, sign)
      levels.set(place, level)
    })
    return [{ drum, signs }]
  })
  const step = Math.round(10000 * count.step) / 10000
  return {
    rows: (parts) =>
      rows.map(({ drum, signs }) => `${drum}: ${stepRow(signs, measureOf(count, parts))}`),
    counts: `${timing(what, count)}; each sign is one of them (step ${step}).`,
    doubtful: strokes.flatMap(({ drums, sure }, i) =>
      sure < CLEAR_STROKE
        ? [{ what: `${listed(drums)} on ${placeOf(count.places[i] * count.step, grid)}`, sure }]
        : [],
    ),
  }
}

function strokesByBars(playing: Playing, grid: PlayingGrid): Told {
  const { rows, counts, doubtful } = drumRows(playing, grid, 'It counts')
  return {
    head: `Drums: ${counted(playing.strokes.length, 'stroke')} in ${spanOf(grid)}, ${percent(playing.sure)} sure.`,
    parts: barsOf(grid),
    rows: (parts) => (parts > 0 ? rows(parts) : []),
    after: (parts) => [
      heldTo(parts, grid),
      counts,
      unclear([...kindInDoubt(playing), ...placesOf(doubtful)]),
    ],
  }
}
