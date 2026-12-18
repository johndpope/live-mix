// Ready chains for the whole of a piece, one for each kind of music. Each is
// all that "mix" says but its fades: the loudness, the peak, what the mix goes
// through and how loud it comes there. Their numbers are measured and no taste:
// they were set on seven mixes and then held against 38, from a logo of two
// seconds to a piece of three minutes, at the level at which a mix meets its
// effects (`INTO_EFFECTS`). What the last effect cuts off belongs to the peak
// beside it: with another peak it has to be set again.

import { type JsonObject } from '../../core/json'
import { listed, sameName } from '../names'
import { quoted } from '../say'
import { INTO_EFFECTS } from './levels'

/** A chain for the mix that comes with the package. */
export interface MixPreset {
  readonly name: string
  /** What it is for, and what comes out of it. */
  readonly about: string
  /** What it stands for, as a document writes it. */
  readonly mix: {
    readonly loudness: number
    readonly peak: number
    readonly into: number
    readonly effects: JsonObject[]
  }
}

/** What cuts peaks off where it is driven, before the limiter comes to them. */
export const CLIP = 'saturator'

/** The numbers in which the five differ. */
interface Numbers {
  readonly tone: { lowCut: number; low: number; body: number; presence: number; air: number }
  readonly glue: { threshold: number; ratio: number; attack: number; release: number; knee: number }
  readonly tape: number
  /** What the peaks are driven into a hard clip by, in dB. It takes them in place of the limiter, at less cost. */
  readonly clip?: number
}

/** Rumble away and four small moves, glue, colour, the sides of the bass 3 dB down, and a clip for the peaks. */
const chainOf = ({ tone, glue, tape, clip }: Numbers): JsonObject[] => [
  { device: 'ambient-eq', params: { ...tone, clear: 0 } },
  { device: 'compressor', params: { ...glue } },
  { device: 'tape', preset: 'Mastering deck', params: { drive: tape, hiss: 0, tone: 0.65 } },
  { device: 'stereo-widener', params: { width: 0.5 } },
  ...(clip === undefined
    ? []
    : [{ device: CLIP, params: { curve: 'Hard', driveDb: clip, outputDb: -clip } }]),
]

const LOUDNESS = -14

/** The chains there are, the most open first. */
export const MIX_PRESETS: readonly MixPreset[] = [
  {
    name: 'Quiet acoustic',
    about:
      'For a piano, a guitar or a few players with no drums: hardly compressed and with no clip, so where more than 3 dB are held down it takes a lower "loudness".',
    mix: {
      ...{ loudness: LOUDNESS, peak: -1, into: INTO_EFFECTS },
      effects: chainOf({
        tone: { lowCut: 20, low: 1.5, body: -3, presence: -2, air: 4 },
        glue: { threshold: -26, ratio: 1.2, attack: 0.01, release: 0.3, knee: 14 },
        tape: 0.2,
      }),
    },
  },
  {
    name: 'Slow and wide',
    about:
      'For slow scenes of pads, strings and long rooms: open, with peaks up to 13 dB over the loudness.',
    mix: {
      ...{ loudness: LOUDNESS, peak: -1, into: INTO_EFFECTS },
      effects: chainOf({
        tone: { lowCut: 28, low: 2, body: -3.5, presence: -4, air: 2.5 },
        glue: { threshold: -19, ratio: 2, attack: 0.03, release: 0.2, knee: 10 },
        ...{ tape: 0.35, clip: 10 },
      }),
    },
  },
  {
    name: 'Breaks with strings',
    about:
      'For broken beats under strings and other long sounds, and for a small band with drums: lively, with peaks up to 13 dB over the loudness.',
    mix: {
      ...{ loudness: LOUDNESS, peak: -1, into: INTO_EFFECTS },
      effects: chainOf({
        tone: { lowCut: 28, low: 2, body: -2.5, presence: -3, air: 1.5 },
        glue: { threshold: -18, ratio: 2, attack: 0.03, release: 0.15, knee: 10 },
        ...{ tape: 0.3, clip: 9 },
      }),
    },
  },
  {
    name: 'House and garage',
    about:
      'For house, garage and other music to dance to: dense, with peaks up to 10 dB over the loudness.',
    mix: {
      ...{ loudness: LOUDNESS, peak: -4, into: INTO_EFFECTS },
      effects: chainOf({
        tone: { lowCut: 28, low: 2, body: -2.5, presence: -1, air: 1 },
        glue: { threshold: -18, ratio: 2, attack: 0.03, release: 0.1, knee: 10 },
        ...{ tape: 0.25, clip: 12 },
      }),
    },
  },
  {
    name: 'Bright and short',
    about:
      'For a spot, a jingle or a sound logo: bright, with peaks up to 11 dB over the loudness.',
    mix: {
      ...{ loudness: LOUDNESS, peak: -3, into: INTO_EFFECTS },
      effects: chainOf({
        tone: { lowCut: 30, low: 1.5, body: -2.5, presence: -1.5, air: 2.5 },
        glue: { threshold: -18, ratio: 2, attack: 0.03, release: 0.1, knee: 10 },
        ...{ tape: 0.2, clip: 11 },
      }),
    },
  },
]

/** The names of all of them, as a sentence gives them. */
export const MIX_PRESETS_SAID = listed(
  MIX_PRESETS.map(({ name }) => quoted(name)),
  'or',
)

/** The chain of this name, however it is spelled in capitals and signs. */
export const mixPresetNamed = (asked: string): MixPreset | undefined =>
  MIX_PRESETS.find(({ name }) => sameName(asked, [name]) !== undefined)

/** What is told where a chain is named anywhere but in its one place. */
export const placeOfChain = ({ name }: MixPreset): string =>
  `${quoted(name)} is a chain for the whole mix of a piece, and stands there: "mix": {"preset": ${quoted(name)}}`
