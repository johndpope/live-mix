// The pieces that a recording is cut into, as they are written: `0-4 0-2 2-4`.
// Each goes from one place in the recording to another, and is played backwards
// where the second comes first. A place in a loop is a beat. It is counted as
// the loop is heard in the piece, so one that holds eight beats holds sixteen
// at half its speed. A recording with no beat has its places in seconds.

import { type Word, type Words } from '../music'
import { NEAR } from '../music/bars'
import { amount, quoted } from '../say'

/** From where to where a recording is played, in beats of a loop or seconds of any other. */
export interface Span {
  readonly from: number
  /** Left out where none is written: it is played on from there until its time is up. */
  readonly to?: number
}

/** A recording as it is cut. */
export interface Cutting {
  /** What it is called, in quotes. */
  readonly name: string
  readonly seconds: number
  /** How many beats of the piece go by in one of those seconds. */
  readonly perSecond: number
  /** It has a beat and goes round. */
  readonly loop: boolean
}

/** With more digits than this it is no place: no recording is a million beats long. */
const NUMBER = String.raw`\d{1,6}\/\d{1,6}|\d{1,6}(?:\.\d+)?|\.\d+`
const SEC = 's(?:ec(?:ond)?s?)?'
const PLACE = `(${NUMBER})(${SEC})?`
const TO = String.raw`(?:-|–|—|…|\.{2,3})`
const WRITTEN = new RegExp(`^${PLACE}(?:${TO}${PLACE})?$`, 'i')
/** What stands before a word and after one. */
const BEFORE = String.raw`(^|[\s,|(])`
const AFTER = String.raw`(?=$|[\s,|):@~*])`
const HELD = new RegExp(`${BEFORE}${PLACE}${TO}${PLACE}${AFTER}`, 'i')
const ALONE = new RegExp(String.raw`^\s*${PLACE}${TO}${PLACE}(?:[:@]\S*)?\s*$`, 'i')
const SECONDS = new RegExp(String.raw`\d\s*m?${SEC}(?![a-z])`, 'i')
/** One that may be in more than one word, with its line apart or the sign of its seconds. */
const LOOSE = String.raw`(${NUMBER})(?:\s*(${SEC}))?`
const APART = new RegExp(String.raw`${BEFORE}${LOOSE}\s*(?:${TO}|to)\s*${LOOSE}${AFTER}`, 'gi')

/** A place this far past the end of a recording is meant for its end, in seconds. */
const OVER_SEC = 0.05

/** A note by its name, and a rest, with what may be said of them. */
const NOTE = /^[a-g][#♯b♭x]{0,2}-?\d+(?=$|[:@~*])/i
const REST = /^(?:r|rest|z|[-._])(?=$|[:@*])/i

const wordsOf = (text: string): string[] => text.split(/[\s,|()[\]]+/).filter((word) => word !== '')

export const namesNote = (text: string): boolean => wordsOf(text).some((word) => NOTE.test(word))

/**
 * Whether a text that stands alone is meant as pieces of a recording: it goes
 * from one place to another, or says seconds and names no note. A loop plays
 * no note, so there any text that names none is meant so too.
 */
export function holdsSpan(text: string, isLoop = false): boolean {
  if (HELD.test(text)) return true
  if (namesNote(text)) return false
  return SECONDS.test(text) || (isLoop && wordsOf(text).some((word) => !REST.test(word)))
}

/** Whether a text has places in seconds. */
export const saysSeconds = (text: unknown): boolean =>
  typeof text === 'string' && SECONDS.test(text)

/** Whether it is the text of one piece, and nothing beside it. */
export const isOnePiece = (text: unknown): text is string =>
  typeof text === 'string' && ALONE.test(text)

/** A text with each piece in one word, and what is to be said where it was not. */
export function inOneWord(text: string): { text: string; said?: string } {
  let said: string | undefined
  const whole = text.replace(
    APART,
    (
      all: string,
      before: string,
      a: string,
      aSec: string | undefined,
      b: string,
      bSec?: string,
    ) => {
      const written = all.slice(before.length)
      if (!/\s|to/i.test(written)) return all
      const word = `${a}${aSec ? 's' : ''}-${b}${bSec ? 's' : ''}`
      said ??= `${quoted(written)} was read as ${word}, from one place to the other: a rest is written r`
      return before + word
    },
  )
  return { text: whole, ...(said !== undefined && { said }) }
}

/** A piece as it is written, with its places to the hundredth. */
export const writtenAs = ({ from, to }: Required<Span>, loop: boolean): string =>
  [from, to].map((at) => `${amount(Math.round(at * 100) / 100)}${loop ? '' : 's'}`).join('-')

/** A number as it is written, or nothing where it comes to none. */
function numberOf(text: string): number | undefined {
  const [over, under = '1'] = text.split('/')
  const number = Number(over) / Number(under)
  return Number.isFinite(number) ? number : undefined
}

/**
 * Pieces for examples: one, the same backwards, another after it, and both as
 * one. Those of a recording with no beat lie within it, however short it is.
 */
function examplesOf({ seconds, loop }: Cutting): readonly string[] {
  if (loop) return ['0-4', '4-0', '4-8', '0-8']
  if (seconds >= 9) return ['1.5s-4s', '4s-1.5s', '6s-9s', '1.5s-9s']
  const [half, end] = [seconds / 2, seconds].map((sec) => amount(Math.floor(sec * 1000) / 1000))
  return [`0s-${half}s`, `${half}s-0s`, `${half}s-${end}s`, `0s-${end}s`]
}

/**
 * How the pieces of a recording are read. The note of each word is its place
 * in `spans`. What is read in another way than it stands there is in `said`.
 */
export function spanWords(cutting: Cutting): {
  words: Words
  spans: readonly Span[]
  said: readonly string[]
} {
  const { name, seconds, perSecond, loop } = cutting
  const spans: Span[] = []
  const said: string[] = []
  const beats = seconds * perSecond
  const [one, back, next, both] = examplesOf(cutting)

  /** Where a recording with no beat cannot be cut there. */
  const outside = (word: string, { from, to = from }: Span): string | undefined => {
    const [first, last] = [Math.min(from, to), Math.max(from, to)]
    const ends = `${name} is ${amount(Math.round(seconds * 100) / 100)} s long`
    if (first >= seconds) return `${quoted(word)} begins after the end: ${ends}`
    return last > seconds + OVER_SEC ? `${quoted(word)} goes past the end: ${ends}` : undefined
  }

  const read = (word: string): Word | { wrong: string } => {
    const [, a, aSec, b, bSec] = WRITTEN.exec(word) ?? []
    const from = a === undefined ? undefined : numberOf(a)
    const to = b === undefined ? undefined : numberOf(b)
    if (from === undefined || (b !== undefined && to === undefined)) {
      const [first, last] = one.replaceAll('s', '').split('-')
      const places = loop ? 'beat 0 to beat 4 of it' : `${first} to ${last} seconds into it`
      return {
        wrong: `${quoted(word)} is no piece of ${name}: ${one} is the one from ${places}, ${back} the same backwards, and r:2 a rest of two beats`,
      }
    }
    const inSeconds = aSec !== undefined || bSec !== undefined
    if (!loop && !inSeconds) {
      const meant = b === undefined ? `${a}s` : `${a}s-${b}s`
      const how =
        outside(word, { from, to }) === undefined
          ? `in seconds it is written ${meant}`
          : `a piece of it is written in seconds, as in ${one}`
      return { wrong: `${quoted(word)} counts beats, and ${name} has none: ${how}` }
    }
    const by = loop && inSeconds ? perSecond : 1
    const span: Span = { from: from * by, ...(to !== undefined && { to: to * by }) }
    if (to === from) return { wrong: `${quoted(word)} has no length: it ends where it begins` }
    const wrong = loop ? undefined : outside(word, span)
    if (wrong !== undefined) return { wrong }
    // One that is as long as the loop is all of it, from wherever it begins.
    const isWhole = span.from < beats && Math.abs((span.to ?? 0) - span.from - beats) < NEAR
    const isPast = Math.max(span.from, span.to ?? 0) > beats + NEAR && !isWhole
    if (loop && said.length === 0 && isPast) {
      said.push(
        `${quoted(word)} goes past the end of ${name}, which holds ${amount(beats)} beats, and goes round there`,
      )
    }
    const note = spans.push(span) - 1
    if (span.to === undefined) return { note, beats: 1 }
    const lasts = Math.abs(span.to - span.from)
    if (loop) return { note, beats: lasts }
    return { note, beats: Math.ceil(lasts * perSecond - NEAR), loose: true }
  }

  return {
    words: {
      ...{ thing: 'piece', one, row: `${one} ${next}`, bars: `${one} | ${next}`, read },
      together: `pieces one after the other are written without any, as in ${one} ${next}, and those that sound together are rows of their own in a list, as in ["${one}", "${next}"]`,
      longer: `a piece that goes on is written as one, as in ${both}`,
      takes: `${
        loop
          ? 'a piece takes the beats it holds, 4 for 0-4, unless a length stands after it, as in 0-4:2'
          : `a piece takes the whole beats it lasts for, unless a length stands after it, as in ${one}:4`
      }. With no bar lines they follow each other as they are`,
    },
    spans,
    said,
  }
}
