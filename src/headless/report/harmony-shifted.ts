// Tones that lie a half step off together. A tone beside a wrong one of its own
// part may have a reason of its own: it leads to the next one, or the scale has
// it. Where the same half step puts both of them into the chord, all of that
// stretch was moved, and what looks like a reason is chance.

import { type ChordHeard } from './harmony-chords'
import { type Fault } from './harmony-rubs'
import { type PlacedTone, type Scene, TOGETHER } from './harmony-scene'

/**
 * The tones that are off with a wrong one, itself among them. `faults` has what
 * is wrong and what is meant. Only a chord that is written says so: one that
 * is read of what sounds has what is wrong in it as well.
 */
export function shiftedIn(scene: Scene, faults: readonly Fault[]): ReadonlySet<PlacedTone> {
  const shifted = new Set<PlacedTone>()
  const wrong = new Set(
    faults.flatMap(({ kind, meant, one, other }) =>
      meant || kind === 'out of tune' ? [] : [one, ...(other ? [other] : [])],
    ),
  )
  const parts = new Map<string, PlacedTone[]>()
  for (const { part } of wrong) parts.set(part, [])
  for (const tone of scene.tones) parts.get(tone.part)?.push(tone)
  for (const tones of parts.values()) tones.sort((a, b) => a.from - b.from)
  for (const tone of wrong) {
    const line = parts.get(tone.part) ?? []
    for (const by of [-1, 1]) {
      const moved = movedWith(scene, line, tone, by)
      // A colour of the chord lies a half step under a tone of it as well. It was moved where two others were.
      const sure = moved.filter((each) => !isColour(scene, each))
      for (const each of sure.length > 1 ? moved : sure) shifted.add(each)
    }
  }
  return shifted
}

/**
 * The tones around one that the same half step puts into their chords with it,
 * itself among them, up to where its part strikes one that is right as it is.
 */
function movedWith(
  scene: Scene,
  line: readonly PlacedTone[],
  tone: PlacedTone,
  by: number,
): PlacedTone[] {
  const isRight = (asked: PlacedTone): boolean =>
    line.some(
      (each) =>
        Math.abs(each.from - asked.from) <= TOGETHER && fitOf(scene, each, by) === 'as it is',
    )
  if (fitOf(scene, tone, by) !== 'moved') return []
  const moved = [tone]
  if (isRight(tone)) return moved
  const at = line.indexOf(tone)
  for (const step of [-1, 1]) {
    let last = tone
    for (let i = at + step; i >= 0 && i < line.length; i += step) {
      const next = line[i]
      const [sooner, later] = step > 0 ? [last, next] : [next, last]
      if (later.from - sooner.to > scene.beatFrom(sooner.to) || isRight(next)) break
      if (fitOf(scene, next, by) === 'moved') moved.push(next)
      last = next
    }
  }
  return moved
}

/** Whether a tone is no tone of its chord, and goes with it all the same. */
const isColour = (scene: Scene, tone: PlacedTone): boolean =>
  chordOf(scene, tone).colours.has(tone.pitchClass)

/** The chord that a tone is heard in. */
const chordOf = (scene: Scene, { from, to, length }: PlacedTone): ChordHeard =>
  scene.chordAt(from + Math.trunc(Math.min(length, to - from) / 2))

/** Whether a tone is one of its chord as it is and not moved by a half step, or the other way round. */
function fitOf(scene: Scene, tone: PlacedTone, by: number): 'as it is' | 'moved' | undefined {
  const { has, isWritten } = chordOf(scene, tone)
  const [is, was] = [has.has(tone.pitchClass), has.has((tone.pitchClass + by + 12) % 12)]
  return is === was || !isWritten ? undefined : is ? 'as it is' : 'moved'
}
