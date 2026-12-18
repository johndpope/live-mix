// When a tone of a chord is heard. A reading tells how long the harmony
// stands, and no note is as long as that: a chord that is let go stands until
// the next one, and one that is struck four times is one chord. The lowest
// voice and the highest were read stroke by stroke. A tone between the two is
// followed here by a partial that no other tone of its chord has. It is struck
// where it gets louder as one of them is struck, and is over where it has died
// away.

import { type PlanarAudio } from '../../core/render/encode'
import { type NoteHeard } from '../../library/playing'
import { dB, type Partial } from './partials'
import { beginOf, type Followed, MOMENT_SEC, mostOf, type Trace, traceOf } from './traces'

/** A stretch of a recording, in seconds. */
export type Span = Pick<NoteHeard, 'atSec' | 'endSec'>

/** The first stroke of a tone comes within this of its loudest moment, in dB. */
const HEARD_DB = 12
/** Struck again it gets louder by this, in dB. Two strokes, and the last one and the end of the chord, are so many seconds apart. */
const AGAIN = { db: 6, sec: 0.1 } as const
/** After so many seconds a stroke is as loud as it gets, and so long before it another can be on its way in. */
const RISES_SEC = 0.12
const EARLY_SEC = 0.02
/** What is softer than its stroke by the first of these can be over, and by the second it is, in dB. */
const OVER_DB = { first: 20, last: 35 } as const
/** A tone that begins or ends this near to a voice does so with it, in seconds. */
const NEAR_SEC = 0.06

/**
 * When a tone is heard while its chord stands: each stroke of it, until the
 * next one or until it has died away. `others` are the partials that are not
 * its own, and `voices` the notes that were read in the chord.
 */
export function heardWhile(
  { channels, sampleRate }: PlanarAudio,
  { atSec, endSec }: Span,
  {
    tone,
    others,
    voices,
  }: {
    readonly tone: Followed
    readonly others: readonly Partial[]
    readonly voices: readonly Span[]
  },
): Span[] {
  const [from, until] = [atSec, endSec].map((sec) => Math.round(sec * sampleRate))
  const its = { channels: channels.map((channel) => channel.subarray(from, until)), sampleRate }
  const trace = traceOf(its, tone, others, endSec - atSec)
  const between = (fromSec: number, toSec: number): Trace => {
    const [first, last] = [fromSec, toSec].map((sec) => Math.round((sec - atSec) / MOMENT_SEC))
    return trace.subarray(Math.max(0, first), Math.max(0, last))
  }

  const loudest = mostOf(trace)
  const strikes = [atSec, ...voices.map((voice) => voice.atSec)]
    .filter((sec) => sec >= atSec)
    .sort((a, b) => a - b)
  const heard = atSec + trace.findIndex((power) => power * dB(HEARD_DB) >= loudest) * MOMENT_SEC
  const begins = heard + beginOf(between(heard, heard + RISES_SEC))
  const strokes = [nearestTo(begins, strikes, [begins - NEAR_SEC, begins + NEAR_SEC])]
  for (const strike of strikes) {
    if (strike < strokes[strokes.length - 1] + AGAIN.sec || strike > endSec - AGAIN.sec) continue
    const before = between(strike - AGAIN.sec, strike + EARLY_SEC)
    const least = before.reduce((soft, power) => Math.min(soft, power), Infinity)
    const most = mostOf(between(strike, strike + RISES_SEC))
    const isHeard = most * dB(OVER_DB.first) >= loudest
    if (isHeard && most >= least * dB(AGAIN.db)) strokes.push(strike)
  }
  return strokes.map((stroke, i) => {
    const next = strokes[i + 1] ?? endSec
    const rings = between(stroke, next)
    const [died, gone] = [OVER_DB.first, OVER_DB.last].map((db) => {
      const limit = mostOf(rings) / dB(db)
      let last = rings.length
      while (last > 1 && rings[last - 1] < limit) last -= 1
      return last === rings.length ? next : stroke + last * MOMENT_SEC
    })
    const ends = [...voices.map((voice) => voice.endSec), next].filter(
      (sec) => sec > stroke + NEAR_SEC && sec <= next,
    )
    return { atSec: stroke, endSec: nearestTo(died, ends, [died - NEAR_SEC, gone + NEAR_SEC]) }
  })
}

/** The one of some moments that is the nearest to another between two limits, or that other itself where none is. */
function nearestTo(
  sec: number,
  all: readonly number[],
  [from, to]: readonly [from: number, to: number],
): number {
  const near = all.filter((one) => one >= from && one <= to)
  return near.sort((a, b) => Math.abs(a - sec) - Math.abs(b - sec)).at(0) ?? sec
}
