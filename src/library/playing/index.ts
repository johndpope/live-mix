// What a recording plays: its notes, its chords or its strokes, and when.
//
// Someone who writes music out of recordings and cannot hear them has to be
// told what each of them plays. So a sound is asked first what it is for the
// most part, a line, chords or drums, and then each is read in its own way.
// What is said of it will be built on, so what cannot be told is left out, and
// everything else says how sure it is.

import { type HeardSound } from '../types'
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
import { type Several, severalOf } from './several'
import { className, keyOfNotes, usesFlats } from './spelling'
import { type Looks, looksOf, type Strike, strikesOf } from './strikes'
import { strokesOf } from './strokes'
import { meanSure, oddsSure, strokesSure } from './sure'
import { type ChordHeard, type Playing, type PlayingGrid } from './types'
import { drumsIn } from './under-drums'
import { apart, voiceOf, voicesOf } from './voices'

export { playingText } from './text'
export type { ChordHeard, DrumHeard, NoteHeard, Playing, PlayingGrid, StrokeHeard } from './types'

/** Raised when the same sound is read into something else than before. */
export const PLAYING_VERSION = 1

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
/** Where chords are broken into their notes it costs so many times as much: no beat has all of one. */
const BROKEN = 3
/** The longest a chord is asked for at once where no bars are known, in edges. */
const LONGEST = 20
/**
 * How sure a chord is grows with what it is better by than any other: so much for
 * each of that, as a log of odds, from where it is no better. Found by holding
 * 324 chords by themselves and 616 under drums against what was written.
 */
const FOR_EACH = { alone: 0.42, underDrums: 0.27 } as const
const NO_BETTER = -0.5
/** A chord over less than this share of the loudest moment is none. */
const QUIET = 0.02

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
  const drums = drumsIn(strikes)
  const several = severalOf(ground, drums ? strikes : [])
  const has = ofNotes(several, ground.round)
  const notesOdds = drums ? underDrums(has) : pitchedOf(has, strikes) ? Infinity : -Infinity
  if (notesOdds <= 0) return drumsOf(ground, looks, strikes, has, oddsSure(notesOdds))
  const strokes = drums ? strokesOf(ground, looks, strikes, true) : []

  const edges = edgesOf(seconds, grid)
  const bar = grid?.beatsPerBar ?? 0
  const price = (edge: number): number => {
    if (!grid) return AT_ANY
    if (edge % bar === 0) return AT_BAR
    return 2 * (edge % bar) === bar ? AT_HALF : AT_BEAT
  }
  const longest = grid ? Math.ceil(bar) : LONGEST
  const found = chordsIn(several, edges, price, longest)
  const tracks = { low: voiceOf(several, 'low'), high: voiceOf(several, 'high') }
  const signs = signsOf(several, ground.round, found, edges, tracks.low, tracks.high)
  const odds = severalOdds(signs, drums)
  const kindSure = oddsSure(odds)
  // Where there may be no notes at all, none of them is surer than that there are any.
  const there = oddsSure(notesOdds)
  const sureAs = <T extends { readonly sure: number }>(its: readonly T[]): T[] =>
    its.map((each) => ({ ...each, sure: there * each.sure }))
  const phrases = phrasesOf(ground, REST_SEC)
  if (odds < 0) {
    const notes = sureAs(notesOf(ground, pitchMapOf(ground), drums, grid))
    if (notes.length === 0) {
      return drums
        ? drumsOf(ground, looks, strikes, has, 1 - there)
        : answer({ sure: 0.5, phrases })
    }
    const sure = kindSure * meanSure(notes)
    const long = notes.map(({ note, atSec, endSec }) => ({ note, seconds: endSec - atSec }))
    const key = keyOfNotes(long) ?? heard.key?.value ?? null
    return answer({ kind: 'line', sure, key, notes, strokes, phrases })
  }
  const spelled = (its: readonly ChordFound[]): Pick<Playing, 'key' | 'chords'> => {
    const tones = its.flatMap(({ from, to, root, tones }) =>
      tones.map((tone) => ({ note: root + tone, seconds: edges[to] - edges[from] })),
    )
    const key = keyOfNotes(tones) ?? heard.key?.value ?? null
    const flats = key !== null && usesFlats(key)
    const forEach = drums ? FOR_EACH.underDrums : FOR_EACH.alone
    return { key, chords: sureAs(chordsOf(its, edges, several, flats, forEach)) }
  }
  const struckAtOnce = spelled(found)
  // What a loop begins with is seen coming at its end, but it begins at its start.
  const changes = grid ? [...struckAtOnce.chords.map(({ atSec }) => atSec), seconds] : []
  const voices = voicesOf(ground, several, tracks, signs.together, changes, drums)
  const row = inTurn(voices, struckAtOnce.chords.length)
  const { key, chords } =
    row && grid
      ? spelled(chordsIn(several, edges, (edge) => BROKEN * price(edge), longest, true))
      : struckAtOnce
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

/** Where a chord may change: at every beat, or every so often where none are known. */
function edgesOf(seconds: number, grid: PlayingGrid | undefined): number[] {
  const each = grid ? 60 / grid.bpm : EDGE_SEC
  const count = Math.max(1, Math.round(seconds / each))
  return Array.from({ length: count + 1 }, (_, i) => (i === count ? seconds : i * each))
}

/** The chords by name, one that goes on over a place where it was asked again as one. */
function chordsOf(
  found: readonly ChordFound[],
  edges: readonly number[],
  { level }: Several,
  flats: boolean,
  forEach: number,
): ChordHeard[] {
  let loudest = 0
  for (const value of level) loudest = Math.max(loudest, value)
  const seconds = edges[edges.length - 1]
  const chords: ChordHeard[] = []
  for (const { from, to, root, kind, bass, margin } of found) {
    const until = Math.ceil((edges[to] / seconds) * level.length)
    let most = 0
    for (let f = Math.floor((edges[from] / seconds) * level.length); f < until; f += 1) {
      most = Math.max(most, level[f])
    }
    if (most < QUIET * loudest) continue
    const under = bass === root ? '' : `/${className(bass, flats)}`
    const symbol = `${className(root, flats)}${kind}${under}`
    const sure = 1 / (1 + Math.exp(-NO_BETTER - forEach * Math.max(0, margin)))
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
  const strokes = strokesOf(ground, looks, strikes, false)
  return answer({ kind: 'strokes', sure: kindSure * strokesSure(strokes), strokes, phrases })
}
