// What a sound is, told from its samples alone: how loud and how bright, how
// it starts and ends, where it is hit, and then what takes judgement: its
// note, its key, its tempo, whether it goes round, and what it most likely is.
// Each of these has a file of its own, and each says how sure it is.
//
// A library has thousands of files, so nothing here goes over a long sound
// more than a few times. Loudness and hits are measured over all of it, the
// rest at a number of places that does not grow with its length.

import { LoudnessAnalyzer } from '../../core/analysis/loudness'
import { counted, oneChannel } from '../one-channel'
import { type HeardSound } from '../types'
import { familyOf } from './family'
import { keyOf, type Notes, notesOf } from './key'
import { atRest, levelsOf, loudestPower, shapeOf } from './level'
import { loopOf } from './loop'
import { pitchOf } from './pitch'
import { peaksIn, type Place, placesIn } from './places'
import { spectrumOf } from './spectrum'
import { hitsOf, roundOf, tempoOf } from './tempo'

/** Goes up when a figure's meaning or method changes, so that what was kept is heard again. */
export const HEARING_VERSION = 5

/** A sound that never gets over this is silent: 80 dB under full scale, or three steps of 16 bits. */
const SILENT_PEAK = 1e-4
/** Loudness is not defined for less than one of its blocks. */
const LOUDNESS_SEC = 0.4
/** How many places of a sound are asked for its note, and how many for its key. */
const NOTE_PLACES = 8
const KEY_PLACES = 24
/** Noise has about this share of its power in what stands out as peaks. */
const NOISE_IN_PEAKS = 0.15
/** A sound with less than this share in its peaks has no key. */
const KEY_CLEAR = 0.75
/** Among this many hits one drum may have a note that is not the sound's, unless hardly anything else sounds. */
const SEVERAL_HITS = 4
const NOTE_CLEAR = 0.85
/** A note that is less sure can be one of several. */
const ONE_NOTE = 0.6

const inDb = (power: number): number => 10 * Math.log10(power)

/** Hears a sound: its channels, each -1 to 1, and its rate. Every figure is a number or null. */
export function hearSound(audio: readonly Float32Array[], sampleRate: number): HeardSound {
  const frames = audio.reduce((least, { length }) => Math.min(least, length), audio[0]?.length ?? 0)
  const seconds = frames / sampleRate
  const about = { version: HEARING_VERSION, seconds, channels: audio.length, sampleRate }
  const channels = audio.map((channel) => atRest(counted(channel), sampleRate))
  const peak = peakOf(channels, frames)
  if (peak < SILENT_PEAK) {
    return {
      ...about,
      silent: true,
      lufs: null,
      loudestDb: null,
      peakDb: null,
      brightnessHz: null,
      shares: [0, 0, 0, 0],
      tonal: 0,
      beginSec: 0,
      speaksSec: 0,
      attackSec: 0,
      tailSec: 0,
      onsetsSec: [],
      pitch: null,
      key: null,
      tempo: null,
      loop: { value: false, sure: 1 },
      family: { value: 'unknown', sure: 1 },
    }
  }

  const isAsGiven = channels.every((channel, i) => channel === audio[i])
  const { samples, of: sides } = oneChannel(channels)
  const levels = levelsOf(channels, frames, sampleRate)
  const shape = shapeOf(levels, seconds)
  // Silence before and after would count for nothing, but of a long sound only so many moments are
  // looked at, and none of them should be spent on it.
  const sounding = samples.subarray(
    Math.floor(shape.beginSec * sampleRate),
    Math.ceil(shape.goneSec * sampleRate),
  )
  const spectrum = spectrumOf(sounding, sampleRate)
  const where = [samples, sampleRate, levels, shape.beginSec, shape.goneSec] as const
  const places = placesIn(...where, NOTE_PLACES)
  const clear = places.reduce((sum, { inPeaks }) => sum + inPeaks, 0) / Math.max(1, places.length)

  // They are looked for in the sum of what is handed on, so not in sides that cancel.
  const hits = hitsOf(sides, sampleRate)
  const round = roundOf(hits, seconds)
  const loop = loopOf(samples, sampleRate, levels, seconds, round)
  const tempo = tempoOf(hits, seconds, loop.value ? round : undefined)
  const pitch =
    hits.length >= SEVERAL_HITS && clear < NOTE_CLEAR ? null : pitchOf(places, sampleRate)
  const keyed = !pitch && clear >= KEY_CLEAR ? notesOf(peaksIn(...where, KEY_PLACES)) : null
  const key = keyed && keyOf(keyed)
  // What is not clearly one note can have several, also where no key is told: under drums, beside a
  // note that comes again and again, over one that is held. They are then those of the places at
  // hand, and so cost nothing.
  const isOneNote = hits.length < 2 && pitch !== null && pitch.sure >= ONE_NOTE
  const notes = keyed ?? (!isOneNote && clear > NOISE_IN_PEAKS ? notesOf(places) : null)

  const heard = {
    ...about,
    silent: false,
    lufs: seconds < LOUDNESS_SEC ? null : loudnessOf(channels, frames, sampleRate),
    loudestDb: inDb(loudestPower(levels)),
    // As the file has it: this is what a gain would bring over full scale.
    peakDb: inDb((isAsGiven ? peak : peakOf(audio, frames)) ** 2),
    brightnessHz: spectrum.brightnessHz,
    shares: spectrum.shares,
    tonal: tonalOf(places),
    beginSec: shape.beginSec,
    speaksSec: shape.speaksSec,
    attackSec: shape.fullSec - shape.beginSec,
    tailSec: shape.goneSec - shape.fullSec,
    onsetsSec: hits.map(({ sec }) => sec),
    pitch,
    key,
    ...(notes && { noteShares: sharesOf(notes) }),
    tempo,
    loop,
  }
  return { ...heard, family: familyOf(heard) }
}

/** The shares of the twelve notes to three digits: they are kept for every loop of a library. */
const sharesOf = ({ shares }: Notes): number[] =>
  Array.from(shares, (share) => Math.round(1000 * share) / 1000)

/** The largest sample of any channel, of those that are a number. */
function peakOf(channels: readonly Float32Array[], frames: number): number {
  let peak = 0
  for (const channel of channels) {
    for (let i = 0; i < frames; i += 1) {
      const size = Math.abs(channel[i])
      if (size > peak && size < Infinity) peak = size
    }
  }
  return peak
}

/** The loudness of the whole in LUFS, or null where all of it is under the gate of the standard. */
function loudnessOf(
  audio: readonly Float32Array[],
  frames: number,
  sampleRate: number,
): number | null {
  const analyzer = new LoudnessAnalyzer(sampleRate)
  // One channel is one speaker, and of more than two the first two are the front ones.
  const [left, right = new Float32Array(frames)] = audio
  analyzer.process(left, right, frames)
  const { integrated } = analyzer
  return Number.isFinite(integrated) ? integrated : null
}

/** 0 for noise, 1 for a clear tone: how much of the power lies in peaks, over what it does in noise. */
function tonalOf(places: readonly Place[]): number {
  let held = 0
  let all = 0
  for (const { power, inPeaks } of places) {
    held += power * inPeaks
    all += power
  }
  const share = all > 0 ? held / all : 0
  return Math.max(0, (share - NOISE_IN_PEAKS) / (1 - NOISE_IN_PEAKS))
}
