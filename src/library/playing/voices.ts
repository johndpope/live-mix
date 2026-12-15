// The lowest voice and the highest of several at once.
//
// Of notes that sound together the ones in the middle hide behind each other,
// but the lowest has nothing under it and the highest nothing over it. So those
// two are followed through the recording: at each look the note that is there
// with none beyond it, and from one look to the next no change of note without a
// reason for it. The highest is the harder of the two, since the partials of the
// others lie where it does. Where three or more notes are struck together it
// cannot be told from them, and it is said to be unsure.
//
// Two things are worked out of each: how sure it is that the note is struck
// there, and how sure it is that none lies beyond it. Where one voice rests,
// both find the same note, and it is said of the one that it is surer of.

import { type Ground } from './ground'
import { hzOf } from './pitches'
import { FRAME_SEC, FROM_NOTE, NOTES, type Several } from './several'
import { type NoteHeard } from './types'

/** A note is as likely there as not at this share of the strongest one, and how fast it gets likelier. */
const THERE = { low: 0.35, high: 0.4 } as const
const STEEP = 3
/** What a change of note costs, as a log of odds. */
const CHANGE = 2.5
/** A look with less than this share of the loudest one holds no note. */
const QUIET = 0.03
/** What a rest has to be better by than a note, and what a note costs where it is quiet. */
const REST = 2
const IN_QUIET = 3
/** A note beside a stronger one is most of the time a part of it. */
const BESIDE = 0.3
/** Semitones from a note to its partials, and how much of the note each of them is taken to be at most. */
const PARTIALS = [
  [12, 0.3],
  [19, 0.3],
  [24, 0.2],
  [28, 0.1],
  [31, 0.1],
  [36, 0.15],
] as const

/** For each look the note of one of the two voices, or -1 where it rests. */
export function voiceOf(several: Several, which: 'low' | 'high'): Int16Array {
  const { frames, amount, level } = several
  const states = NOTES + 1
  let loudest = 0
  for (const value of level) loudest = Math.max(loudest, value)
  const best = new Float64Array(states)
  const next = new Float64Array(states)
  const gives = new Float64Array(states)
  const own = new Float64Array(NOTES)
  const from = new Uint8Array(frames * states)
  for (let f = 0; f < frames; f += 1) {
    const most = ownOf(amount.subarray(f * NOTES, (f + 1) * NOTES), which, own)
    let none = 0
    for (let i = 0; i < NOTES; i += 1) {
      const n = which === 'low' ? i : NOTES - 1 - i
      const odds = STEEP * Math.log((own[n] / (most || 1) + 1e-3) / THERE[which])
      const not = Math.log(1 + Math.exp(odds))
      gives[n] = none + odds - not
      none -= not
    }
    gives[NOTES] = none - REST
    if (level[f] < QUIET * loudest) gives.fill(-IN_QUIET).fill(0, NOTES)
    let top = 0
    for (let n = 1; n < states; n += 1) if (best[n] > best[top]) top = n
    for (let n = 0; n < states; n += 1) {
      const stays = best[n] >= best[top] - CHANGE
      from[f * states + n] = stays ? n : top
      next[n] = gives[n] + (stays ? best[n] : best[top] - CHANGE)
    }
    best.set(next)
  }
  let at = 0
  for (let n = 1; n < states; n += 1) if (best[n] > best[at]) at = n
  const out = new Int16Array(frames)
  for (let f = frames - 1; f >= 0; f -= 1) {
    out[f] = at === NOTES ? -1 : FROM_NOTE + at
    at = from[f * states + at]
  }
  return out
}

/** What each note has of its own: less than it seems beside a stronger one, or over one it may be a partial of. */
function ownOf(amount: Float32Array, which: 'low' | 'high', own: Float64Array): number {
  let most = 0
  for (let n = 0; n < NOTES; n += 1) {
    let value = amount[n]
    if (which === 'high') {
      for (const [over, share] of PARTIALS) {
        if (n >= over) value = Math.min(value, Math.max(0, amount[n] - share * amount[n - over]))
      }
    }
    own[n] = value
    most = Math.max(most, value)
  }
  let before = 0
  for (let n = 0; n < NOTES; n += 1) {
    const here = own[n]
    if (before > here || (n + 1 < NOTES && own[n + 1] > here)) own[n] = BESIDE * here
    before = here
  }
  return most
}

/** Time between two readings of how loud a note is, how long each is, and how many partials are read. */
const STEP_SEC = 0.01
const READ_SEC = 0.1
const READ = 4
/** How far from where a look finds a note its start may be. */
const REACH = 15
/** A note that gets louder by this much is struck again. Two strokes of it are this far apart at least. */
const AGAIN_DB = 9
const APART = 12
/** A start is where a note gets louder by this much at least. */
const START_DB = 3
/** With the grid known, a note this near to a change of chord begins with it. */
const WITH_CHORD_SEC = 0.2

/** How loud a note is, its first partials together, from `fromSec` on. Every other sample is read. */
function loudnessOf(ground: Ground, note: number, fromSec: number, count: number): Float32Array {
  const { samples, rate, round } = ground
  const size = Math.round(READ_SEC * rate)
  const reads = size >> 1
  const n = samples.length
  const out = new Float32Array(count)
  const cos = new Float64Array(reads)
  const sin = new Float64Array(reads)
  for (let h = 1; h <= READ; h += 1) {
    const turn = (2 * Math.PI * h * hzOf(note)) / rate
    if (turn > Math.PI * 0.95) break
    for (let k = 0; k < reads; k += 1) {
      const windowed = (0.5 - 0.5 * Math.cos((2 * Math.PI * (2 * k + 0.5)) / size)) * (4 / size)
      cos[k] = windowed * Math.cos(turn * 2 * k)
      sin[k] = windowed * Math.sin(turn * 2 * k)
    }
    for (let i = 0; i < count; i += 1) {
      const from = Math.round((fromSec + i * STEP_SEC) * rate) - reads
      let re = 0
      let im = 0
      for (let k = 0; k < reads; k += 1) {
        const at = from + 2 * k
        const value = at >= 0 && at < n ? samples[at] : round ? samples[((at % n) + n) % n] : 0
        re += value * cos[k]
        im += value * sin[k]
      }
      out[i] += Math.hypot(re, im)
    }
  }
  return out
}

/** Where a note begins and where it is struck again, as places in its loudness, and by how much it rises there. */
function strokesOf(loudness: Float32Array, expected: number): { at: number; rise: number }[] {
  const count = loudness.length
  let most = 0
  for (const value of loudness) most = Math.max(most, value)
  const db = loudness.map((value) => 20 * Math.log10(value + 0.003 * most + 1e-12))
  const rise = (i: number): number => db[Math.min(count - 1, i + 5)] - db[Math.max(0, i - 5)]
  let first = 0
  for (let i = 0; i < Math.min(count, 2 * REACH); i += 1) if (rise(i) > rise(first)) first = i
  if (rise(first) <= START_DB) first = Math.min(expected, count - 1)
  const out = [{ at: first, rise: rise(first) }]
  for (let i = first + APART; i < count - 8; i += 1) {
    if (rise(i) < AGAIN_DB || i - out[out.length - 1].at < APART) continue
    let highest = true
    for (let k = i - 8; highest && k <= i + 8; k += 1) highest = rise(k) <= rise(i)
    if (highest) out.push({ at: i, rise: rise(i) })
  }
  return out
}

/** What is seen of a note that one of the two voices found. */
interface Signs {
  /** How much of it there is, as a share of the strongest note, and how much of the strongest one beyond it. */
  readonly own: number
  readonly beyond: number
  /** By how much it gets louder where it begins, in dB, and how long it lasts, as a log of seconds. */
  readonly rise: number
  readonly long: number
  /** How many notes of the whole recording begin at once. */
  readonly together: number
  /** For how much of it the other voice finds the same note. */
  readonly twin: number
}

/**
 * What speaks for a note, as a log of odds: that it is the lowest there, that it
 * is the highest, and that it is struck there at all. Found by holding 3,500 of
 * them against what was written.
 */
const WEIGHTS = {
  low: {
    always: -0.54,
    own: 5.61,
    beyond: -9.97,
    rise: 0,
    long: 1.38,
    together: -2.25,
    twin: -1.85,
  },
  high: {
    always: -2.44,
    own: 3.87,
    beyond: -4.52,
    rise: 0.11,
    long: 0.26,
    together: -2.26,
    twin: -2.27,
  },
  struck: { always: -8.98, own: 6.17, beyond: 0, rise: 0.58, long: 0, together: 0, twin: 1.43 },
} as const
/** A rise of more than this says no more. */
const RISE_DB = 12
/** A note less sure than this is not said. */
const LEAST_SURE = 0.35
/** Under drums all of them are less sure by so much, as a log of odds. */
const UNDER_DRUMS = 0.7

function sureOf(
  signs: Signs,
  { always, ...weights }: (typeof WEIGHTS)[keyof typeof WEIGHTS],
  less: number,
): number {
  let odds = always - less
  for (const sign of ['own', 'beyond', 'rise', 'long', 'together', 'twin'] as const) {
    odds += weights[sign] * signs[sign]
  }
  return 1 / (1 + Math.exp(-odds))
}

/** A note as one of the two voices found it. `sure` is for none lying beyond it, and `struck` for its being struck there. */
export interface VoiceNote extends NoteHeard {
  readonly struck: number
}

/** The strongest of the notes that lie further out than a semitone beyond this one. */
function beyondOf(own: Float64Array, note: number, which: 'low' | 'high'): number {
  const beyond = which === 'low' ? own.subarray(0, Math.max(0, note - 1)) : own.subarray(note + 2)
  return beyond.reduce((most, value) => Math.max(most, value), 0)
}

/** For how much of a time a voice finds a note. */
function shareOf(track: Int16Array, note: number, fromSec: number, toSec: number): number {
  const from = Math.round(fromSec / FRAME_SEC)
  const its = track.subarray(from, Math.max(from + 1, Math.round(toSec / FRAME_SEC)))
  return its.reduce((count, each) => count + (each === note ? 1 : 0), 0) / Math.max(1, its.length)
}

/**
 * The notes of the two voices, with how sure each is in both ways. `together` is
 * how many notes begin at once, `changes` are the moments, in seconds, where one
 * chord takes the place of another, and `drums` says whether drums are over them.
 */
export function voicesOf(
  ground: Ground,
  several: Several,
  tracks: Readonly<Record<'low' | 'high', Int16Array>>,
  together: number,
  changes: readonly number[],
  drums: boolean,
): VoiceNote[] {
  const { frames, amount, tuning } = several
  const { seconds } = ground
  const own = new Float64Array(NOTES)
  const found: (VoiceNote & { level: number })[] = []
  for (const voice of ['low', 'high'] as const) {
    const track = tracks[voice]
    const other = tracks[voice === 'low' ? 'high' : 'low']
    for (let from = 0, to = 0; from < frames; from = to) {
      const note = track[from]
      let mine = 0
      let beyond = 0
      for (to = from; to < frames && track[to] === note; to += 1) {
        if (note < 0) continue
        const most = ownOf(amount.subarray(to * NOTES, (to + 1) * NOTES), voice, own) || 1
        mine += own[note - FROM_NOTE] / most
        beyond += beyondOf(own, note - FROM_NOTE, voice) / most
      }
      if (note < 0 || to - from < 2) continue
      const start = Math.max(0, from * FRAME_SEC - REACH * STEP_SEC)
      const count = Math.max(1, Math.round((Math.min(seconds, to * FRAME_SEC) - start) / STEP_SEC))
      const loudness = loudnessOf(ground, note + tuning, start, count)
      const strokes = strokesOf(loudness, Math.round((from * FRAME_SEC - start) / STEP_SEC))
      strokes.forEach(({ at, rise }, i) => {
        const until = strokes[i + 1]?.at ?? count
        const began = start + at * STEP_SEC
        const endSec = Math.min(seconds, start + until * STEP_SEC)
        const signs: Signs = {
          own: mine / (to - from),
          beyond: beyond / (to - from),
          rise: Math.min(RISE_DB, Math.max(0, rise)),
          long: Math.log(Math.max(0.05, (until - at) * STEP_SEC)),
          together,
          twin: shareOf(other, note, began, endSec),
        }
        const less = drums ? UNDER_DRUMS : 0
        const sure = sureOf(signs, WEIGHTS[voice], less)
        const isStruck = sureOf(signs, WEIGHTS.struck, less)
        let level = 0
        for (let k = at; k < until; k += 1) level = Math.max(level, loudness[k])
        const atSec = changes.find((change) => Math.abs(change - began) < WITH_CHORD_SEC) ?? began
        if (endSec <= atSec || Math.max(sure, isStruck) < LEAST_SURE) return
        found.push({
          atSec,
          endSec,
          note: note + tuning,
          levelDb: 0,
          sure,
          voice,
          struck: isStruck,
          level,
        })
      })
    }
  }
  const loudest = found.reduce((most, { level }) => Math.max(most, level), 1e-12)
  return found
    .map(({ level, ...note }) => ({ ...note, levelDb: 20 * Math.log10(level / loudest + 1e-6) }))
    .sort((a, b) => a.atSec - b.atSec || a.note - b.note)
}

/**
 * What is said of the two as two voices. Where one of them rests both have the
 * same note, and it is said of the one that is surer of it.
 */
export function apart(notes: readonly VoiceNote[]): NoteHeard[] {
  const said = notes.filter(({ sure }) => sure >= LEAST_SURE)
  const same = (a: VoiceNote, b: VoiceNote): boolean => {
    const both = Math.min(a.endSec, b.endSec) - Math.max(a.atSec, b.atSec)
    const shorter = Math.min(a.endSec - a.atSec, b.endSec - b.atSec)
    return a.voice !== b.voice && a.note === b.note && 2 * both > shorter
  }
  return said
    .filter((note) => !said.some((other) => other.sure > note.sure && same(note, other)))
    .map(({ struck: _, ...note }) => note)
}
