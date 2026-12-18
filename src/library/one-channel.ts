// The channels of a sound as one, for all that is heard in a single row of
// samples: its hits, its note, its key and what it plays. Two things would
// spoil it. A sample that is no number makes every sum it is in none either, and
// a side that is the other turned over leaves silence where the two are added.

/** No recording holds a sample this far over full scale. What is, or is no number at all, is broken. */
const BROKEN = 1e6
/** A mix of the channels with less than this of their power has lost them: one is the other turned over. */
const CANCELLED = 0.1

/** A channel with silence for what is broken: one such sample would spoil every sum it is in. */
export function counted(channel: Float32Array): Float32Array {
  // Every sound that is heard comes through here, and nearly all of them have nothing broken.
  for (const sample of channel) {
    if (!(Math.abs(sample) < BROKEN)) {
      return channel.map((value) => (Math.abs(value) < BROKEN ? value : 0))
    }
  }
  return channel
}

export interface OneChannel {
  readonly samples: Float32Array
  /** The channels that are in it: all of them, or the loudest alone where together they cancel. */
  readonly of: readonly Float32Array[]
}

/** All channels as one, or the loudest of them where together they cancel. */
export function oneChannel(audio: readonly Float32Array[]): OneChannel {
  if (audio.length === 0) return { samples: new Float32Array(0), of: audio }
  if (audio.length === 1) return { samples: audio[0], of: audio }
  const frames = audio.reduce((least, { length }) => Math.min(least, length), Infinity)
  const mix = new Float32Array(frames)
  let loudest = audio[0]
  let most = -1
  let all = 0
  for (const channel of audio) {
    let power = 0
    for (let i = 0; i < frames; i += 1) {
      const value = channel[i]
      power += value * value
      mix[i] += value / audio.length
    }
    all += power / audio.length
    if (power > most) {
      most = power
      loudest = channel
    }
  }
  let mixed = 0
  for (let i = 0; i < frames; i += 1) mixed += mix[i] * mix[i]
  if (mixed < CANCELLED * all) {
    const samples = loudest.subarray(0, frames)
    return { samples, of: [samples] }
  }
  return { samples: mix, of: audio }
}
