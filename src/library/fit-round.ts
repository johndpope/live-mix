// What the ways of fitting a loop have in common: a loop goes round, and where
// one sound gives way to another it does so with no corner.

/** `at` as a frame of a loop of `frames`, which goes round. */
export const around = (at: number, frames: number): number => ((at % frames) + frames) % frames

/** How far one sound has given way to the next at frame `i` of a crossfade of `frames`, 0 to 1. */
export const crossed = (i: number, frames: number): number =>
  0.5 - 0.5 * Math.cos((Math.PI * (i + 0.5)) / frames)
