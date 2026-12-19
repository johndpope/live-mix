// How long each note takes to go, where one instrument plays them all. It lets
// go of everything that rings at once, in the time it is set to take. So its
// `release` moves: right before a note ends it is set to what that note takes,
// and once that is gone it is set back. An instrument of its own for each of
// those times would count recordings that are taken in turn anew in each, and
// one take would be heard twice in a row.

import { type PatchMove } from '../../dsp/patch-render'
import { type Sounding, type Stretch } from './stretches'

/** A control is set anew within this long. */
const SETS_SEC = 0.006
/** Two notes of which one ends no later than this after the other begins are not held together. */
const NOT_BESIDE_SEC = 0.002

/** The end of a note: what rings from then on goes in `release` seconds, and is left at that for so many. */
export interface End {
  readonly sec: number
  readonly release: number
  readonly forSec: number
}

/** The course of a `release` that is `usual` but for what these ends take. Without any it does not move. */
export function lettingGo(ends: readonly End[], usual: number): PatchMove['points'] {
  const points: PatchMove['points'][number][] = []
  let now = usual
  let backSec = -Infinity
  for (const { sec, release, forSec } of [...ends].sort((a, b) => a.sec - b.sec)) {
    // Where what ended before is not gone yet, it is not set back before this ends as well.
    if (backSec >= sec - SETS_SEC) points.length -= 2
    else now = usual
    if (release !== now) {
      const since = points.at(-1)?.timeSec ?? -Infinity
      points.push({ timeSec: Math.max(since, sec - SETS_SEC), value: now })
      points.push({ timeSec: Math.max(since, sec), value: release })
      now = release
    }
    backSec = release === usual ? -Infinity : sec + forSec + SETS_SEC
    if (release === usual) continue
    points.push({ timeSec: sec + forSec, value: release }, { timeSec: backSec, value: usual })
  }
  return points
}

/**
 * What of a stretch goes as its instrument has it and is held beside other notes, as a chord is and a
 * note under a line, and still rings when one of those is let go sooner. That would take it along, so
 * it is not for the same instrument. A note that stands alone never is such a one.
 */
export function withBeside(stretch: Stretch, usual: number, sampleRate: number): Stretch {
  const { sounds } = stretch
  const near = NOT_BESIDE_SEC * sampleRate
  const endOf = ({ at, frames }: Sounding): number => at + frames
  const sooner = sounds.flatMap((each) =>
    each.fadeSec === undefined ? [] : [{ from: endOf(each), frames: each.fadeSec * sampleRate }],
  )
  const beside = new Set<Sounding>()
  let longest: Sounding | undefined
  for (const one of [...sounds].sort((a, b) => a.at - b.at)) {
    if (longest && endOf(longest) > one.at + near) beside.add(longest).add(one)
    if (!longest || endOf(one) > endOf(longest)) longest = one
  }
  const isBeside = (one: Sounding): boolean => {
    if (one.fadeSec !== undefined || !beside.has(one)) return false
    const [ends, isGone] = [endOf(one), endOf(one) + usual * sampleRate]
    return sooner.some(({ from, frames }) => from < isGone && from + frames > ends)
  }
  return {
    ...stretch,
    sounds: sounds.map((one) => (isBeside(one) ? { ...one, beside: true } : one)),
  }
}
