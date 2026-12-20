// What is weak in single keys of an instrument that somebody's playing was made
// into: which ones other notes sound in, which slide into their note, which are a
// roll, which stand to one side, and which notes are played far from where any of
// them was recorded, with the one more recording that would help the most. The rest
// is said in ./told.ts.

import { noteName } from '../entry'
import { mean, type MeasuredKey } from './even'
import { inWords, nameOf, range } from './sentences'
import { SLIDES_CENTS } from './starts'
import { MOST_LEAN } from './stroke'

/** All keys with a fault are named, up to so many: whoever writes for the instrument goes round them. */
const NAMED = 12
/** Keys that lie further apart than this have notes between them that are far from both, in half steps. */
const APART = 9
/** A note is far from a key that is so many half steps away, or more. */
export const FAR = 5
/** So many places between keys are told. */
const PLACES = 3
/** From so much on a key leans to one side, in dB, and a tune jumps to it from one beside it that leans so differently. */
const LEANS_DB = 9
/** It is told where such keys are so much of all of them. */
const LEAN_SHARE = 1 / 4
/** What mends it, as it is written. */
const TO_THE_MIDDLE =
  '{"device":"utility","params":{"width":0}} among the "effects" of its part puts all of it in the middle.'

/** The one of some values that is the furthest from zero, or the highest. */
const worst = (values: readonly number[]): number | undefined =>
  values.length === 0
    ? undefined
    : values.reduce((most, one) => (Math.abs(one) > Math.abs(most) ? one : most))

/** Keys that have only strokes in which others still sound. How loud they are is known while an instrument is made. */
export function neverAlone(keys: readonly MeasuredKey[]): string[] {
  const those = keys.filter(({ takes }) => takes.every(({ take }) => take.rung))
  if (those.length === 0) return []
  const were = those.length === 1 ? 'it was' : 'they were'
  const under = those.flatMap(({ takes }) => {
    const all = takes.flatMap(({ restDb }) => restDb ?? [])
    return all.length > 0 ? [Math.round(-Math.max(...all))] : []
  })
  if (under.length < those.length) {
    return [
      `On ${inWords(those.map(nameOf))} the notes before still sound, softer: ${were} never struck alone.`,
    ]
  }
  const names = those.map(
    (own, i) => `${nameOf(own)} (${under[i]} dB${i === 0 ? ' under it' : ''})`,
  )
  const [it, that] = those.length === 1 ? ['it', 'it'] : ['them', 'each']
  return [
    `On ${inWords(names, NAMED)} another note still sounds: ${were} never struck alone, so what is played on ${it} has notes in it that nobody wrote. Struck by itself in another recording, ${that} would be clean.`,
  ]
}

/** Keys that begin beside their note in each of their strokes, and come to it from there. */
export function slideIn(keys: readonly MeasuredKey[]): string[] {
  const those = keys.flatMap((own) => {
    const all = own.takes.flatMap(({ startsOff }) => startsOff ?? [])
    const by = worst(all)
    if (by === undefined || Math.abs(by) <= SLIDES_CENTS) return []
    return [`${nameOf(own)} (${Math.round(Math.abs(by))} cents ${by < 0 ? 'low' : 'high'})`]
  })
  if (those.length === 0) return []
  return [
    those.length === 1
      ? `${those[0]} slides into its note, each time that it is played.`
      : `${inWords(those, NAMED)} slide into their notes, each time that they are played.`,
  ]
}

/** Keys whose note is struck again and again in each of their strokes. */
export function rolled(keys: readonly MeasuredKey[]): string[] {
  const those = keys.filter(({ takes }) => takes.every(({ isRolled }) => isRolled))
  if (those.length === 0) return []
  const [there, that] = those.length === 1 ? ['on it', 'it'] : ['there', 'each']
  return [
    `On ${inWords(those.map(nameOf), NAMED)} the note is struck again and again, so one note that is played ${there} is a roll. Struck once and left to ring in another recording, ${that} would be a single note.`,
  ]
}

/** Keys that lie so far apart that what is between them is far from both, with the one that is missed the most. */
export function farApart(keys: readonly MeasuredKey[]): string[] {
  const those = keys.flatMap((own, i) => {
    const next = keys.at(i + 1)
    return next && next.key - own.key > APART ? [{ low: own, high: next }] : []
  })
  if (those.length === 0) return []
  const told = those.slice(0, PLACES)
  const gaps = told.map(({ low, high }) => `between ${nameOf(low)} and ${nameOf(high)}`)
  const far = told.map(({ low, high }) => {
    const [from, to] = [low.key + FAR, high.key - FAR].map(noteName)
    return from === to ? from : `the notes from ${from} to ${to}`
  })
  const is = far.length === 1 && !far[0].includes(' ') ? 'is' : 'are'
  const [{ low, high }] = [...those].sort(
    (a, b) => b.high.key - b.low.key - (a.high.key - a.low.key),
  )
  return [
    `There is no recording ${gaps.join(', and ')}, so ${inWords(far)} ${is} played ${FAR} half steps or more away from the nearest one, and ${is} less like it. One more recording helps the most at ${noteName(Math.round((low.key + high.key) / 2))}.`,
  ]
}

/**
 * Keys that stand to one side, where a tune jumps there and back, or all of
 * them. A piano goes across the room from its lowest key to its highest, and
 * little of the way from one key to the next. And between two microphones a
 * room takes some tones away from one of them, so one or two keys of a good
 * recording lean as far. A key that was given a place of its own stands there
 * on purpose, and what has one channel is in the middle.
 */
export function leaning(keys: readonly MeasuredKey[]): string[] {
  const placed = keys.flatMap((own) => {
    const leans = own.takes.flatMap(({ stroke }) => (stroke ? [stroke.lean ?? 0] : []))
    const isGiven = own.takes.some(({ take }) => take.pan)
    return isGiven || leans.length === 0 ? [] : [{ name: nameOf(own), lean: mean(leans) }]
  })
  // As it is told, in whole dB.
  const leansTo = (side: number) => placed.filter(({ lean }) => Math.round(side * lean) >= LEANS_DB)
  const sides = [-1, 1].flatMap((side) => {
    const those = leansTo(side)
    if (those.length === 0) return []
    const by = leansBy(those.map(({ lean }) => side * lean))
    return [{ those, where: `to the ${side < 0 ? 'left' : 'right'} by ${by}` }]
  })
  const [first] = sides
  const isWhole = first?.those.length === keys.length
  if (isWhole) return [`All of it leans ${first.where}. ${TO_THE_MIDDLE}`]
  const lean = sides.flatMap(({ those }) => those)
  const isJump = placed.some((own, i) => {
    const before = placed[i - 1] ?? own
    return (
      (lean.includes(own) || lean.includes(before)) && Math.abs(own.lean - before.lean) >= LEANS_DB
    )
  })
  if (!isJump || lean.length < LEAN_SHARE * placed.length) return []
  const said = sides.map(({ those, where }, i) => {
    const names = those.map(({ name }) => name)
    const verb = i > 0 ? '' : names.length === 1 ? 'leans ' : 'lean '
    return `${inWords(names, NAMED)} ${verb}${where}`
  })
  return [`${said.join(' and ')}, so a tune jumps sideways there. ${TO_THE_MIDDLE}`]
}

/** By how much some keys lean to one side. Where the other side has nothing on it, nobody can tell. */
function leansBy(those: readonly number[]): string {
  const by = those.map(Math.round)
  return Math.max(...by) < MOST_LEAN ? range(by, 'dB') : `${Math.min(...by)} dB or more`
}
