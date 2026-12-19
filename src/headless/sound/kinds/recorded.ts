// A sound that was recorded, of the person's library or a file: played from
// somewhere in it, at a speed that moves its pitch. It is the one kind that
// cannot be made out of nothing, so whoever renders has to hand the sound in.

import { amount, quoted } from '../../say'
import { atSpeed, type Channels, edges, foldRound } from '../shape'
import { amount as share, defineKind, moving, text } from './kind'

/** The longest a sound is read for, in seconds, where its layer does not say. */
const LONG = 60
/** Seconds at each end of a recording that are looked at, to tell whether it goes on from the one to the other. */
const BESIDE = 0.02

/** Whether the end of a sound is its start, as that of a loop is: it turns no sharper there than beside it. */
export function meets(x: Float32Array, rate: number): boolean {
  const at = (i: number): number => x[(i + x.length) % x.length]
  const turn = (i: number): number => Math.abs(at(i - 1) - 2 * at(i) + at(i + 1))
  const near = Math.min(BESIDE * rate, x.length / 2)
  let most = 0
  for (let i = 1; i < near; i += 1) most = Math.max(most, turn(i), turn(-1 - i))
  return Math.max(turn(0), turn(-1)) <= 2 * most
}

export const recorded = defineKind({
  about: "A sound of the person's library, or a file.",
  handles: {
    sound: text(
      'its name in the library, the path of a file, a recipe that ships, or what you made, as in bell@1-2',
      'the reference of a sound',
      true,
      500,
    ),
    pitch: moving('how far it is moved, its speed with it', 0, {
      least: -48,
      most: 48,
      unit: 'semitones',
    }),
    start: share('where in it to begin', 0, { most: 3600, unit: 'seconds' }),
  },
  lasts: 'goes on',
  seconds: () => LONG,
  width: () => undefined,
  attack: 0.001,
  air: 0,
  detune: 1,
  async make({ take, span, shift, sounds, breathe }) {
    const { rate, frames, round } = span
    const found = sounds(take.sound)
    const [left, right] = found?.channels ?? []
    if (!found || !left) {
      throw new Error(`live-mix: a layer plays the sound ${quoted(take.sound)}, and it is not here`)
    }
    const from = Math.round(take.start * found.sampleRate)
    if (from >= left.length) {
      throw new Error(
        `live-mix: a layer begins ${amount(take.start)} s into the sound ${quoted(take.sound)}, which is ${amount(left.length / found.sampleRate)} s long`,
      )
    }
    const speedAt =
      (up: number) =>
      (share: number): number =>
        (2 ** (take.pitch(share) / 12) * up * found.sampleRate) / rate
    /** How many frames there are of it, where it is moved up so many times beside its pitch. */
    const lasts = (up: number): number => {
      const speed = speedAt(up)
      let mean = 0
      for (let i = 0; i < 64; i += 1) mean += speed((i + 0.5) / 64) / 64
      return Math.ceil((left.length - from) / mean)
    }
    // A variation that is higher is over sooner. One that would leave a hole in the loop is as much lower instead.
    const isOver = round && shift > 1 && lasts(shift) <= frames && lasts(1) >= frames
    const up = isOver ? 1 / shift : shift
    const speed = speedAt(up)
    // In a loop a little more than one round is read, to be folded over its start.
    const most = frames + (round ? Math.round(0.25 * rate) : 0)
    const all = Math.max(1, Math.min(most, lasts(up)))
    const over = round ? frames : all

    const read = async (x: Float32Array): Promise<Float32Array> => {
      const y = atSpeed(x, (share) => speed((share * all) / over), { frames: all, start: from })
      await breathe()
      return y
    }
    const made: Channels = right ? [await read(left), await read(right)] : [await read(left)]
    if (!round) return made
    // One that is a round long and goes on from its end to its start has nothing to fold, and needs no fold.
    const isRound = all === frames && made.every((x) => meets(x, rate))
    if (all > frames || isRound) return foldRound(made, frames, span)
    // Too short to go round: it is heard once in each round, and its ends are its own.
    const alone = (x: Float32Array): Float32Array => {
      const y = new Float32Array(frames)
      y.set(edges(x, rate, 0.001, 0.02))
      return y
    }
    return made[1] ? [alone(made[0]), alone(made[1])] : [alone(made[0])]
  },
})
