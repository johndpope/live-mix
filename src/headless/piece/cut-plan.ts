// How a loop is brought to the piece where it is cut. It is run at the speed
// that is asked for, as a tape is, its pitch going with it. From there it is
// fitted to the tempo and the key of the piece as a loop that is held is.

import { beatsTake, keyToLeave, type LoopFacts, planFit } from '../../library/fit'
import { classOf } from '../../library/keys'
import { type BarShape, keyToMeet, type MusicKey } from '../music'
import { amount, counted } from '../say'
import { type FittedLoop } from './takes'

/** The furthest a recording is moved in pitch beside what its speed does, in semitones. */
export const MOST_MOVED = 7

/** How a recording is run where it is cut. */
export interface Run {
  /** How many times as fast as it was recorded, its pitch going with it. */
  readonly speed: number
  /** How far it is moved in pitch beside that. */
  readonly semitones: number
}

/** What a loop is fitted to. */
interface Into {
  readonly bpm: number
  readonly key?: MusicKey
}

/** A loop as it is fitted once it runs like that, or why it does not fit, as a clause to put after its name. */
export function planCut(
  loop: LoopFacts,
  { bpm, key }: Into,
  { speed, semitones }: Run,
): FittedLoop | { readonly refused: string } {
  const first = speed === 1 ? '' : `at ${amount(speed)} times its speed `
  const tape = 12 * Math.log2(speed)
  // Keys are whole semitones apart. What the speed leaves of one is made up for with the rest.
  const whole = Math.round(tape)
  const seconds = beatsTake(loop)
  // What is fitted is counted at half and at double its tempo and no further. A speed may be two octaves away.
  const twice = 2 ** Math.trunc(Math.log2(speed) / 1.5)
  const plan = planFit(
    {
      ...{ hits: loop.hits, beats: loop.beats && loop.beats / twice, seconds: seconds / speed },
      tempo: loop.tempo && (loop.tempo * speed) / twice,
      key: loop.key && { ...loop.key, root: classOf(loop.key.root + whole) },
      ...(loop.keyRoot !== undefined && { keyRoot: classOf(loop.keyRoot + whole) }),
    },
    { bpm, key: key ? keyToMeet(key) : null },
  )
  if ('refused' in plan) return { refused: first + plan.refused }
  const toKey = key && keyToLeave(loop, keyToMeet(key)) ? plan.semitones + whole - tape : 0
  const moved = toKey + semitones
  if (Math.abs(moved) > MOST_MOVED) {
    const [both, own] = [moved, toKey].map((by) => amount(Math.round(by * 100) / 100))
    return {
      refused: `${first}it is moved ${own} semitones to the key of the piece, and with what is asked for ${both}, where ${MOST_MOVED} is the most: a speed of 2 or 0.5 moves it by an octave`,
    }
  }
  const how = speed === 1 && moved === 0 ? plan.how : loop.hits ? 'cut' : 'stretched'
  const by = `${counted(Math.abs(semitones), 'semitone')} ${semitones > 0 ? 'up' : 'down'} `
  const said = `${first}${semitones === 0 ? '' : `${first && 'and '}${by}`}${plan.said}`
  return {
    plan: { ...plan, how, semitones: tape + moved, said },
    ...{ seconds: (plan.beats * 60) / bpm, hits: loop.hits },
    ...(seconds < loop.seconds && { of: seconds }),
  }
}

/** The speed nearest its own at which a loop fits where it is to play, and the beats it holds then. Nothing where there is none. */
export function speedFor(
  loop: LoopFacts,
  into: Into,
  semitones = 0,
): { readonly speed: number; readonly beats: number } | undefined {
  const tempo = loop.beats === undefined ? loop.tempo : (loop.beats * 60) / beatsTake(loop)
  const by = into.bpm / (tempo ?? NaN)
  // Half and double are the same beat: the nearest of them to its own speed, which is moved the least.
  const near = by / 2 ** Math.round(Math.log2(by))
  for (const speed of [1, Math.round(near * 100) / 100]) {
    const cut = planCut(loop, into, { speed, semitones })
    if (!('refused' in cut)) return { speed, beats: cut.plan.beats }
  }
  return undefined
}

/**
 * How a loop that cannot be held is played all the same, as a document says
 * it: without what rings on after its last beat, or at the speed that brings it
 * to the tempo of the piece. Nothing where neither does it.
 */
export function cutInstead(
  loop: LoopFacts,
  into: Into,
  { beatsPerBar, bars }: BarShape,
): string | undefined {
  const found = speedFor(loop, into)
  if (!found) return undefined
  const { speed, beats } = found
  // One that is no whole bars, or more than there are, goes round until the section is full.
  const all = beatsPerBar * bars
  const to = beats > all || beats % beatsPerBar > 0 ? all : beats
  return `{"cut": "0-${to}"${speed === 1 ? '' : `, "speed": ${speed}`}}`
}
