// How loud a space gives back what a part sends it. One gives back twice as
// much and another a tenth, and a hall that short strokes hardly wake builds
// up under held chords until it is louder than they are. So a `send` says
// nothing about what will be heard until the two were heard together. Every
// part is tried in each space it is sent to, with the part of its own sound
// that has the most in it, and is turned up or down there by what is missing.
// A part that is sent to a space at -12 dB then has it 12 dB under itself,
// whichever space it is and whatever the part plays.

import { canonicalJson, type JsonValue } from '../../core/json'
import { fade } from './ends'
import { type PieceSpace } from './format'
import { gainOf, type Heard, HOP_SEC, loudnessOf } from './series'
import { type RenderedStretch } from './stretch-job'
import { type Asked, seedFor } from './work'

/** How much of a part is tried, and how long the space may ring after it. */
const TRIED_SEC = 12
const RINGS_SEC = 4
/** The most that is rendered of a part in a space. */
export const TRIAL_SEC = TRIED_SEC + RINGS_SEC
/** How loud a part is when it is tried, in LUFS: some spaces give back less of what is loud. */
const TRIED_AT = -30
const EDGE_SEC = 0.01
/** The most it is turned up or down by, in dB. What gives back less than that is no space. */
const MOST_DB = 24

/** A part in a space, to be heard. */
export interface Trial extends Asked {
  /** How much of the part goes in: the sum of its power. */
  readonly sent: number
}

const sumOf = (power: Float32Array): number => power.reduce((sum, each) => sum + each, 0)

/** What has to be rendered to hear a part, made into `sounds`, in a space. Nothing for a part that is silent. */
export function trialOf(
  { devices }: PieceSpace,
  sounds: readonly { readonly key: string; readonly made: RenderedStretch }[],
  sampleRate: number,
  seed: number,
): Trial | undefined {
  const most = fullest(sounds)
  if (!most) return undefined
  const { key: of, made, from, to } = most
  const power = made.power.subarray(from, to)
  const gain = gainOf(TRIED_AT - loudnessOf(power))
  const sent = sumOf(power) * gain * gain
  if (!Number.isFinite(sent)) return undefined
  const hop = Math.round(HOP_SEC * sampleRate)
  const start = from * hop
  const end = Math.min(to * hop, made.audio.channels[0].length)
  const [frames, tail] = [end - start, RINGS_SEC * sampleRate]
  const drawn = seedFor(devices, seed)
  const tried = { space: devices, of, from, sampleRate, seed: drawn }
  return {
    sent,
    key: JSON.stringify(canonicalJson(tried as unknown as JsonValue)),
    frames: frames + tail,
    job: () => {
      const channels = made.audio.channels.map((channel) => channel.slice(start, end))
      fade(channels, EDGE_SEC * sampleRate, EDGE_SEC * sampleRate)
      return Promise.resolve({
        ...{ sampleRate, frames, tail, seed: drawn, moves: [], onlyHeard: true },
        patch: { id: 'space', name: '', category: '', description: '', effects: devices },
        recordings: {
          takes: [{ channels, sampleRate }],
          hits: [{ at: 0, frames, turn: 0, semitones: 0, gain }],
          held: [],
        },
      })
    },
  }
}

/** The stretch of `TRIED_SEC` of a part that has the most in it, in tenths of a second of one of its sounds. */
function fullest<Sound extends { readonly made: RenderedStretch }>(
  sounds: readonly Sound[],
): (Sound & { readonly from: number; readonly to: number }) | undefined {
  const width = Math.round(TRIED_SEC / HOP_SEC)
  let best: { sound: Sound; from: number; to: number; sum: number } | undefined
  for (const sound of sounds) {
    const { power } = sound.made
    let sum = 0
    for (let n = 0; n < power.length; n += 1) {
      sum += power[n] - (n < width ? 0 : power[n - width])
      if (!best || sum > best.sum)
        best = { sound, from: Math.max(0, n + 1 - width), to: n + 1, sum }
    }
  }
  return best && { ...best.sound, from: best.from, to: best.to }
}

/** What a part is turned up by in a space so that it gets back as much as it sends, in dB. */
export function correctionOf({ sent }: Trial, { power }: Heard): number {
  const missing = 10 * Math.log10(sent / sumOf(power))
  // One that gives back nothing at all is left as it is: there is nothing to turn up.
  return Number.isFinite(missing) ? Math.max(-MOST_DB, Math.min(MOST_DB, missing)) : 0
}
