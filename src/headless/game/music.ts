// A piece made into the music of a game: a sound for each layer of each of its
// sections. A game puts the layers of a phrase on top of each other, and the
// phrases one after the other, so all of them together have to be the piece.
// How loud everything is in it is worked out once, from the whole of it as it
// is written. Then each section is rendered by itself, layer by layer, with
// what rings on after it, at those levels.

import { type PlanarAudio } from '../../core/render/encode'
import { inline, type JobRun, type Workers } from '../jobs'
import { truePeakOf } from '../piece/finish'
import { type Piece } from '../piece/format'
import { HeldRenders, type OpenRenders } from '../piece/held'
import { makeAll, missingOf } from '../piece/make'
import { prepare } from '../piece/prepare'
import { type Maker, renderPiece, type RenderedPiece, soundingParts } from '../piece/render'
import { dbOf, gainOf, hear, loudnessOf } from '../piece/series'
import { layerOf, type Layers, MAIN } from './layers'
import { type SharedDevice, withoutShared } from './left-out'
import { phraseMixer } from './phrase-mix'
import { planMusic, type PlannedMusic, soundOf } from './phrases'

const USUAL_RATE = 48_000
/** The highest peak of all the layers together, with what rings on from the phrase before, in dBTP. */
const PEAK = -1
/** What stands for a phrase in which nothing plays: a game leaves out one that has no sound at all. */
const SILENCE_SEC = 0.1

/** A phrase made into sound. */
export interface PhraseSound {
  /** The section of the piece it is. */
  readonly section: string
  readonly seconds: number
  /** What is heard of each layer in it, by its name. Two phrases with the same sound have one and the same. */
  readonly layers: ReadonlyMap<string, PlanarAudio>
  /** How much louder it is than in the piece as it was written, once all of the music is as loud as that was, in dB. */
  readonly louderDb: number
}

/** Music made into sound. */
export interface MusicSound {
  readonly phrases: readonly PhraseSound[]
  /** What all of it was turned up by from the levels of its mix, in dB. */
  readonly fileDb: number
  /** What is missing from there to how loud the piece is, in dB: a game turns the music up by it. */
  readonly levelDb: number
  /** Devices that the parts of several layers went through, and that are in none of these sounds. */
  readonly leftOut: readonly SharedDevice[]
  /** Rooms and echoes that each layer has one of its own of, which is not the same as one for all. */
  readonly apart: readonly SharedDevice[]
  /** How much louder the mix is without what was left out, in dB. `levelDb` has made up for it. */
  readonly changedDb: number
}

export interface RenderMusicOptions extends JobRun {
  readonly layers?: Layers
  readonly workers?: Workers
  readonly held?: HeldRenders
  readonly sampleRate?: number
}

/** Renders the phrases of a piece, each layer of them apart. */
export async function renderMusic(
  piece: Piece,
  {
    layers = {},
    workers = inline,
    held = new HeldRenders(),
    sampleRate = USUAL_RATE,
    ...run
  }: RenderMusicOptions = {},
): Promise<MusicSound> {
  const inLayer = (part: string): string => layerOf(layers, part)
  const written = await renderPiece(piece, { workers, held, sampleRate, ...run })
  const { piece: bare, ...shared } = await withoutShared(piece, inLayer, { sampleRate, ...run })
  const plan = planMusic(bare)
  const open = held.open()
  try {
    const maker = makerOf(open, workers, run)
    const set =
      shared.leftOut.length === 0
        ? written.parts
        : await soundingParts(prepare(bare, sampleRate), maker, run)
    const mixed = phraseMixer(plan, set, { ...maker, sampleRate, run })
    const made = new Map<string, PlanarAudio>()
    const silence = silent(SILENCE_SEC, sampleRate)
    const sounds: ReadonlyMap<string, PlanarAudio>[] = []
    for (const phrase of plan.phrases) {
      const its = new Map<string, PlanarAudio>()
      for (const name of new Set(phrase.parts.map(({ part }) => inLayer(part.name)))) {
        const parts = phrase.parts.filter(({ part }) => inLayer(part.name) === name)
        const key = soundOf(phrase, parts, plan)
        const sound = made.get(key) ?? (await mixed(phrase, parts))
        made.set(key, sound)
        its.set(name, sound)
      }
      sounds.push(its.size > 0 ? its : new Map([[MAIN, silence]]))
    }
    return { ...levelled(sounds, plan, written, sampleRate), ...shared }
  } finally {
    open.close()
  }
}

/** What makes the sounds that are asked for, and holds them for as long as `open` is. */
function makerOf(open: OpenRenders, workers: Workers, run: JobRun): Maker {
  return {
    make: (asked) => makeAll(missingOf(asked, open), open, workers, run, () => undefined),
    made: ({ key }) => {
      const render = open.take(key)
      if (!render) throw new Error('live-mix: a sound was lost while its phrase was made')
      return render
    },
  }
}

/**
 * All of it turned up by one gain: as loud as the piece was where its peaks
 * allow for that, and else as near to it as they do.
 */
function levelled(
  sounds: readonly ReadonlyMap<string, PlanarAudio>[],
  { phrases, seconds, piece }: PlannedMusic,
  written: RenderedPiece,
  sampleRate: number,
): Omit<MusicSound, 'leftOut' | 'apart'> {
  const frameOf = (sec: number): number => Math.round(sec * sampleRate)
  const first = phrases[0].place.startSec
  const starts = phrases.map(({ place }) => frameOf(place.startSec - first))
  const round = inARow(sounds, starts, silent(seconds, sampleRate), true)
  const all = [...new Set(sounds.flatMap((each) => [...each.values()]))]
  const peak = Math.max(truePeakOf(round, true), ...all.map((sound) => truePeakOf(sound, false)))
  const own = loudnessOf(hear(round).power)
  const isHeard = peak > 0 && own > -Infinity
  const wanted = isHeard ? written.loudness - own : 0
  const fileDb = isHeard ? Math.min(wanted, PEAK - dbOf(peak)) : 0
  const gain = gainOf(fileDb)
  for (const { channels } of all) {
    for (const channel of channels) for (let i = 0; i < channel.length; i += 1) channel[i] *= gain
  }
  // The piece had nothing before its first section, unless it looped.
  const once = piece.loop ? round : inARow(sounds, starts, silent(seconds, sampleRate), false)
  const up = piece.loop ? wanted : wanted - fileDb
  return {
    ...{ fileDb, levelDb: wanted - fileDb },
    changedDb: isHeard ? own - (written.loudness - written.gainDb) : 0,
    phrases: phrases.map(({ section, place, seconds: lasts }, index) => {
      const before = loudnessIn(written.audio, frameOf(place.startSec), frameOf(lasts))
      const now = loudnessIn(once, starts[index], frameOf(lasts)) + up
      return {
        ...{ section, seconds: lasts, layers: sounds[index] },
        louderDb: Number.isFinite(now - before) ? now - before : 0,
      }
    }),
  }
}

const silent = (seconds: number, sampleRate: number): PlanarAudio => {
  const frames = Math.round(seconds * sampleRate)
  return { channels: [new Float32Array(frames), new Float32Array(frames)], sampleRate }
}

const loudnessIn = ({ channels, sampleRate }: PlanarAudio, from: number, frames: number): number =>
  loudnessOf(
    hear({ sampleRate, channels: channels.map((each) => each.subarray(from, from + frames)) })
      .power,
  )

/**
 * All the layers of all the phrases one after the other, in `row`. Where they
 * go `round`, what rings on after the last of them is heard over the first.
 */
function inARow(
  sounds: readonly ReadonlyMap<string, PlanarAudio>[],
  starts: readonly number[],
  row: PlanarAudio,
  round: boolean,
): PlanarAudio {
  const frames = row.channels[0].length
  sounds.forEach((layers, index) => {
    for (const sound of layers.values()) {
      row.channels.forEach((channel, side) => {
        const its = sound.channels[side]
        const end = round ? its.length : Math.min(its.length, frames - starts[index])
        for (let i = 0; i < end; i += 1) channel[(starts[index] + i) % frames] += its[i]
      })
    }
  })
  return row
}
