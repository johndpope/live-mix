// What a recording plays: its notes, its chords or its strokes, and when.
//
// Someone who writes music out of recordings and cannot hear them has to be
// told what each of them plays. So a sound is asked first what it is for the
// most part, a line, chords or drums, and then each is read in its own way.
// What is said of it will be built on, so what cannot be told is left out, and
// everything else says how sure it is.

import { className, usesFlats } from '../keys'
import { type HeardSound } from '../types'
import { chordStepOf } from './beats'
import { type ChordFound, chordsIn } from './chords'
import { withoutClicks } from './clicks'
import { type Ground, groundOf, mixOf } from './ground'
import { inTurn } from './in-turn'
import {
  nothingSure,
  ofNotes,
  type OfNotes,
  pitchedOf,
  severalOdds,
  signsOf,
  struck,
  underDrums,
} from './kind'
import { notesOf } from './line'
import { phrasesOf } from './phrases'
import { pitchMapOf } from './pitches'
import { type Several, severalOf, whereNotes } from './several'
import { keyHeardIn, keyOfNotes } from './spelling'
import { type Looks, looksOf, type Strike, strikesOf } from './strikes'
import { strokesOf, type ToldBy } from './strokes'
import { meanSure, oddsSure, strokesSure } from './sure'
import { type ChordHeard, type Playing, type PlayingGrid } from './types'
import { bellsIn, drumsIn, kicksIn, lowLineIn } from './under-drums'
import { apart, voiceOf, voicesOf } from './voices'

export { playingText } from './text'
export type { ChordHeard, DrumHeard, NoteHeard, Playing, PlayingGrid, StrokeHeard } from './types'

/** Raised when the same sound is read into something else than before. */
export const PLAYING_VERSION = 3

/** A rest this long or longer ends a phrase. Between two drums it may be longer. */
const REST_SEC = 0.35
const REST_OF_DRUMS_SEC = 1.5
/** Without a grid a chord may change at every one of these. */
const EDGE_SEC = 0.2
/** What a change of chord costs: the least at a bar line, less in the middle of a bar than on its other beats. */
const AT_BAR = 0
const AT_HALF = 4
const AT_BEAT = 6
const AT_ANY = 6
/** The longest a chord is asked for at once where no bars are known, in edges. */
const LONGEST = 20

/**
 * Where notes are looked for, a sound that lies over all of them leaves something
 * all the same, 50 dB and more under its own peak. That is no note.
 */
const LEFT_OVER = 10 ** (-50 / 20)

function peakOf(samples: Float32Array): number {
  let peak = 0
  for (const value of samples) peak = Math.max(peak, Math.abs(value))
  return peak
}

/** Everything that is the same whatever a sound plays. */
const answer = (is: Omit<Partial<Playing>, 'version'>): Playing => ({
  version: PLAYING_VERSION,
  kind: 'nothing',
  sure: 0,
  key: null,
  notes: [],
  chords: [],
  strokes: [],
  phrases: [],
  ...is,
})

/**
 * What a sound plays. `heard` is what was heard of it before, and `grid` the
 * beats it goes by, for one that goes round and begins on its first beat.
 */
export function playingOf(
  audio: readonly Float32Array[],
  sampleRate: number,
  heard: HeardSound,
  grid?: PlayingGrid,
): Playing {
  const mix = withoutClicks(mixOf(audio), sampleRate)
  const seconds = mix.length / sampleRate
  if (heard.silent || mix.length === 0) return answer({ sure: 1 })
  const ground = groundOf(mix, sampleRate, grid !== undefined)
  const looks = looksOf(mix, sampleRate, ground.round)
  const strikes = strikesOf(looks)
  const {
    played,
    by,
    several: all,
    has,
    odds: notesOdds,
  } = notesUnder(mix, sampleRate, ground, looks, strikes)
  if (notesOdds <= 0) return drumsOf(ground, looks, strikes, has, oddsSure(notesOdds))
  if (peakOf(ground.samples) < LEFT_OVER * peakOf(mix)) {
    return drumsOf(ground, looks, strikes, has, oddsSure(0))
  }
  const drums = by !== undefined
  const strokes = drums ? strokesOf(ground, looks, played, by) : []

  const edges = edgesOf(seconds, grid)
  const several = drums && grid ? whereNotes(all, looks, edges) : all
  const bar = grid ? grid.beatsPerBar / chordStepOf(grid) : 0
  const price = (edge: number): number => {
    if (!grid) return AT_ANY
    if (edge % bar === 0) return AT_BAR
    return 2 * (edge % bar) === bar ? AT_HALF : AT_BEAT
  }
  const longest = grid ? Math.ceil(bar) : LONGEST
  const found = chordsIn(several, edges, price, longest)
  const [low, high] = [voiceOf(several, 'low'), voiceOf(several, 'high')]
  const signs = signsOf(several, ground.round, found, edges, low, high)
  const odds = severalOdds(signs, drums)
  const kindSure = oddsSure(odds)
  // Where there may be no notes at all, none of them is surer than that there are any.
  const there = oddsSure(notesOdds)
  const sureAs = <T extends { readonly sure: number }>(its: readonly T[]): T[] =>
    its.map((each) => ({ ...each, sure: there * each.sure }))
  const phrases = phrasesOf(ground, REST_SEC)
  if (odds < 0) {
    const notes = sureAs(notesOf(ground, pitchMapOf(ground), drums, grid))
    if (notes.length === 0) return drumsOf(ground, looks, strikes, has, 1 - there)
    const sure = kindSure * meanSure(notes)
    const long = notes.map(({ note, atSec, endSec }) => ({ note, seconds: endSec - atSec }))
    // That another key was heard is no doubt of the line: of 19 that were told as one without a
    // doubt, and whose notes are in another key than the one that was heard, 15 are one.
    const key = keyOfNotes(long) ?? keyHeardIn(long, heard.key?.value)
    return answer({ kind: 'line', sure, key, notes, strokes, phrases })
  }
  const spelled = (its: readonly ChordFound[]): Pick<Playing, 'key' | 'chords'> => {
    const tones = its.flatMap(({ from, to, root, tones }) =>
      tones.map((tone) => ({ note: root + tone, seconds: edges[to] - edges[from] })),
    )
    const key = keyOfNotes(tones) ?? keyHeardIn(tones, heard.key?.value)
    const flats = key !== null && usesFlats(key)
    return { key, chords: sureAs(chordsOf(its, edges, flats)) }
  }
  const struckAtOnce = spelled(found)
  // What a loop begins with is seen coming at its end, but it begins at its start.
  const changes = grid ? [...struckAtOnce.chords.map(({ atSec }) => atSec), seconds] : []
  const voices = voicesOf(ground, several, signs.together, changes, drums)
  const row = inTurn(voices, struckAtOnce.chords.length)
  const { key, chords } =
    row && grid ? spelled(chordsIn(several, edges, price, longest, true)) : struckAtOnce
  const sure = kindSure * meanSure(chords)
  return answer({
    kind: 'chords',
    sure,
    key,
    notes: sureAs(row ?? apart(voices)),
    chords,
    strokes,
    phrases,
  })
}

/** What there is of notes, beside the strokes that are played over them. */
interface Under {
  readonly played: readonly Strike[]
  /** What these are told by, where there are any. */
  readonly by?: ToldBy
  readonly several: Several
  readonly has: OfNotes
  /** What speaks for there being any notes, as a log of odds. */
  readonly odds: number
}

/** The notes of a sound, with the drums that are over them taken off. */
function notesUnder(
  mix: Float32Array,
  rate: number,
  ground: Ground,
  looks: Looks,
  strikes: readonly Strike[],
): Under {
  const under = (played: readonly Strike[], by?: ToldBy): Under => {
    const several = severalOf(ground, played)
    const has = ofNotes(several, ground.round)
    const areNotes = (): boolean => bellsIn(mix, rate, looks, strikes) || lowLineIn(ground, strikes)
    const odds = by ? underDrums(has) : pitchedOf(has, strikes, areNotes())
    return { played, by, several, has, odds }
  }
  const toldBy = drumsIn(mix, rate, looks, strikes)
  if (toldBy) return under(strikes, toldBy)
  const kicks = kicksIn(ground, looks, strikes)
  const beside = kicks.length > 0 ? under(kicks, 'kicks') : undefined
  return beside && beside.odds > 0 ? beside : under([])
}

/** Where a chord may change: at every beat, or every so often where none are known. */
function edgesOf(seconds: number, grid: PlayingGrid | undefined): number[] {
  const each = grid ? (60 / grid.bpm) * chordStepOf(grid) : EDGE_SEC
  const count = Math.max(1, Math.round(seconds / each))
  return Array.from({ length: count + 1 }, (_, i) => (i === count ? seconds : i * each))
}

/** The chords by name, one that goes on over a place where it was asked again as one. */
function chordsOf(
  found: readonly ChordFound[],
  edges: readonly number[],
  flats: boolean,
): ChordHeard[] {
  const chords: ChordHeard[] = []
  for (const { from, to, root, kind, bass, sure } of found) {
    const under = bass === root ? '' : `/${className(bass, flats)}`
    const symbol = `${className(root, flats)}${kind}${under}`
    const chord = { atSec: edges[from], endSec: edges[to], symbol, sure }
    const last = chords[chords.length - 1]
    if (last?.symbol !== symbol || last.endSec !== chord.atSec) chords.push(chord)
    else chords[chords.length - 1] = { ...chord, atSec: last.atSec, sure: meanSure([last, chord]) }
  }
  return chords
}

/** What has no pitch: drums, or nothing that can be said. */
function drumsOf(
  ground: Ground,
  looks: Looks,
  strikes: readonly Strike[],
  has: OfNotes,
  kindSure: number,
): Playing {
  const phrases = phrasesOf(ground, REST_OF_DRUMS_SEC)
  if (!struck(strikes, looks)) return answer({ sure: nothingSure(has), phrases })
  const strokes = strokesOf(ground, looks, strikes)
  return answer({ kind: 'strokes', sure: kindSure * strokesSure(strokes), strokes, phrases })
}
