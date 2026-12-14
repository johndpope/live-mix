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

const NUMBER = String.raw`\d+\/\d+|\d+(?:\.\d+)?|\.\d+`
const PLACE = `(${NUMBER})(s(?:ec)?)?`
const TO = String.raw`(?:-|–|—|\.\.)`
const WRITTEN = new RegExp(`^${PLACE}(?:${TO}${PLACE})?$`, 'i')
/** What stands before a word and after one. */
const BEFORE = String.raw`(^|[\s,|(])`
const AFTER = String.raw`(?=$|[\s,|):@~*])`
const HELD = new RegExp(`${BEFORE}${PLACE}${TO}${PLACE}${AFTER}`, 'i')
/** One whose line stands by itself, as the sign of a rest does. */
const APART = new RegExp(String.raw`${BEFORE}${PLACE}\s+(?:${TO}|to)\s+${PLACE}${AFTER}`, 'gi')

/** A place this far past the end of a recording is meant for its end, in seconds. */
const OVER_SEC = 0.05

/** Whether a text that stands alone holds a piece of a recording, which no note looks like. */
export const holdsSpan = (text: string): boolean => HELD.test(text)

/** A text with each piece in one word, and what is to be said where it was not. */
export function inOneWord(text: string): { text: string; said?: string } {
  let said: string | undefined
  const whole = text.replace(
    APART,
    (all: string, before: string, a: string, aSec = '', b: string, bSec = '') => {
      const word = `${a}${aSec}-${b}${bSec}`
      said ??= `${quoted(all.slice(before.length))} was read as ${word}, from one place to the other: a rest is written r`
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
  const [one, next, both] = loop ? ['0-4', '4-8', '0-8'] : ['1.5s-4s', '6s-9s', '1.5s-9s']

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
      const places = loop ? 'beat 0 to beat 4 of it' : '1.5 to 4 seconds into it'
      return {
        wrong: `${quoted(word)} is no piece of ${name}: ${one} is the one from ${places}, and r is a rest`,
      }
    }
    const inSeconds = aSec !== undefined || bSec !== undefined
    if (!loop && !inSeconds) {
      const meant = b === undefined ? `${a}s` : `${a}s-${b}s`
      return {
        wrong: `${quoted(word)} counts beats, and ${name} has none: in seconds it is written ${meant}`,
      }
    }
    const by = loop && inSeconds ? perSecond : 1
    const span: Span = { from: from * by, ...(to !== undefined && { to: to * by }) }
    if (to === from) return { wrong: `${quoted(word)} has no length: it ends where it begins` }
    const wrong = loop ? undefined : outside(word, span)
    if (wrong !== undefined) return { wrong }
    if (loop && said.length === 0 && Math.max(span.from, span.to ?? 0) > beats + NEAR) {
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
      together: `pieces that sound together are rows of their own in a list, as in ["${one}", "${next}"]`,
      longer: `a piece that goes on is written as one, as in ${both}`,
      takes: loop
        ? 'a piece takes the beats it holds, 4 for 0-4, unless a length stands after it, as in 0-4:2'
        : 'a piece takes the whole beats it lasts for, unless a length stands after it, as in 1.5s-4s:4',
    },
    spans,
    said,
  }
}
