// Which levels are tried to make room for a hidden part, one pair after the
// other: the level of the part, and that of what covers it. The first pair that
// answers the problem is the one that is named, so the likeliest comes first.

/** How far a part is turned up at most, and what covers it down, in dB from where their roles put them. */
export const MOST_UP = 6
export const MOST_DOWN = -6

export type Levels = readonly [mine: number, its: number]

/**
 * A part that was turned down goes back up, what was turned up goes back down,
 * and only then is either of them moved from where its role has it. Where one
 * of them cannot be written it stays, and the other goes all the way.
 */
export function* levels(
  mine: number,
  its: number,
  most: number,
  canUp: boolean,
  canDown: boolean,
): Generator<Levels> {
  const isBoth = canUp && canDown
  const back = isBoth ? Math.min(0, most) : most
  for (let level = Math.floor(mine) + 1; canUp && level <= back; level += 1) yield [level, its]
  for (let level = Math.ceil(its) - 1; canDown && level >= (isBoth ? 0 : MOST_DOWN); level -= 1) {
    yield [mine, level]
  }
  if (!isBoth) return
  const [up, down] = [Math.max(mine, back), Math.min(its, 0)]
  yield [up, down]
  for (let level = Math.floor(up) + 1; level <= most; level += 1) yield [level, down]
  for (let level = Math.ceil(down) - 1; level >= MOST_DOWN; level -= 1) {
    yield [Math.max(up, most), level]
  }
}

/**
 * The same where what covers it leads or keeps the figure. That is as loud as
 * it is for a reason, so it stays, and the hidden part comes up beside it. What
 * stands higher than any part is turned up here is too loud all the same: it
 * goes back first, to its place at the lowest, and where that is not enough it
 * stays at that most with the other one up beside it.
 */
export function* levelsBeside(
  mine: number,
  its: number,
  most: number,
  canUp: boolean,
  canDown: boolean,
): Generator<Levels> {
  const isTooLoud = canDown && its > MOST_UP
  for (let level = Math.ceil(its) - 1; isTooLoud && level >= 0; level -= 1) yield [mine, level]
  const beside = isTooLoud ? MOST_UP : its
  for (let level = Math.floor(mine) + 1; canUp && level <= most; level += 1) yield [level, beside]
}
