// A piece made into the music of a game: a sound for each layer of each of its
// sections. A game puts the layers of a phrase on top of each other, and the
// phrases one after the other, so all of them together have to be the piece.
// How loud everything is in it is worked out once, from the whole of it as it
// is written. Then each section is rendered by itself, layer by layer, with
// what rings on after it, at those levels.

import { type PlanarAudio } from '../../core/render/encode'
import { inline, type JobRun, type Workers } from '../jobs'
import { truePeakOf } from '../piece/finish'
import { type MoveTarget, type Piece } from '../piece/format'
import { HeldRenders } from '../piece/held'
import { makeAll, type MakingWith, madeOf, missingOf, prepareToPlay, struckOn } from '../piece/make'
import { type Maker, renderEndless, type RenderedPiece, soundingParts } from '../piece/render'
import { dbOf, gainOf, hear, loudnessOf } from '../piece/series'
import { partsBeside, type PlayedSound } from './at-rest'
import { isAlike, jumpsOf, type Play } from './goes-on'
import { layerOf, type Layers, MAIN } from './layers'
import { type SharedDevice, withoutShared } from './left-out'
import { type MixedPhrase, phraseMixer } from './phrase-mix'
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
  /** The parts that play something in it. */
  readonly parts: readonly string[]
  /** What is heard of each layer in it, by its name. Two phrases with the same sound have one and the same. */
  readonly layers: ReadonlyMap<string, PlanarAudio>
  /** How much louder it is than in the piece as it was written, once all of the music is as loud as that was, in dB. */
  readonly louderDb: number
  /** How far it is under the strongest of them in the piece, in dB: Infinity for a silent one. */
  readonly underDb: number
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
  /** How far the limiter at the end of the piece held its peaks down, in dB: a game has none. */
  readonly heldDb: number
  /** How much louder each part is in a phrase than in the piece, in dB, where that is most: by its name. */
  readonly partsDb: ReadonlyMap<string, number>
  /** What moves over the whole piece and is not where it began once that is over: it jumps with each round. */
  readonly jumps: readonly MoveTarget[]
  /** Those of the sounds that play what one before them does, and are another one for where they stand in the piece. */
  readonly again: readonly PlanarAudio[]
  /** The parts whose recordings are cut past the end of a section: each section has them up to where it ends. */
  readonly cutOver: readonly string[]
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
  const written = await renderEndless(piece, { workers, held, sampleRate, onlySound: true, ...run })
  const { piece: bare, ...shared } = await withoutShared(piece, inLayer, { sampleRate, ...run })
  const open = held.open()
  try {
    const how = { open, workers, run }
    const plan = await planMusic(bare, struckOn(sampleRate, how))
    const maker = makerOf(how)
    const set =
      shared.leftOut.length === 0
        ? written.parts
        : await soundingParts(
            await prepareToPlay(bare, sampleRate, how, written.prepared.timeline),
            maker,
            run,
          )
    const mixed = phraseMixer(plan, set, { ...maker, sampleRate, run, up: written.up })
    const made = new Map<string, (MixedPhrase & { readonly play: Play })[]>()
    const silence = silent(SILENCE_SEC, sampleRate)
    const sounds: ReadonlyMap<string, PlanarAudio>[] = []
    const plays: MixedPhrase['plays'][] = []
    for (const phrase of plan.phrases) {
      const its = new Map<string, PlanarAudio>()
      const played: [string, readonly PlayedSound[]][] = []
      for (const name of new Set(phrase.parts.map(({ part }) => inLayer(part.name)))) {
        const parts = phrase.parts.filter(({ part }) => inLayer(part.name) === name)
        const play = { phrase, parts }
        const key = soundOf(phrase, parts, plan)
        const known = made.get(key) ?? []
        const same = known.find((each) => isAlike(each.play, play, each.heard, plan))
        const own = same ?? { play, ...(await mixed(play)) }
        if (!same) made.set(key, [...known, own])
        its.set(name, own.sound)
        played.push(...own.plays)
      }
      sounds.push(its.size > 0 ? its : new Map([[MAIN, silence]]))
      plays.push(new Map(played))
    }
    const again = [...made.values()].flatMap((known) => known.slice(1).map(({ sound }) => sound))
    const levels = levelled(sounds, plan, written, sampleRate)
    const partsDb = partsBeside(plays, plan, set, sampleRate)
    return { ...levels, ...shared, partsDb, jumps: jumpsOf(plan), again, cutOver: cutOverOf(plan) }
  } finally {
    open.close()
  }
}

/** The parts of which a piece of a recording goes over the end of a section. What is held to go through them is meant to. */
const cutOverOf = ({ phrases }: PlannedMusic): string[] => {
  const over = phrases.flatMap(({ parts }) =>
    parts.filter(({ shares }) =>
      shares.some(({ span, goesOn }) => goesOn && span.notes.length > 0),
    ),
  )
  return [...new Set(over.map(({ part }) => part.name))]
}

/** What makes the sounds that are asked for, and holds them for as long as `open` is. */
export function makerOf({ open, workers, run }: MakingWith): Maker {
  return {
    make: (asked) => makeAll(missingOf(asked, open), open, workers, run, () => undefined),
    made: (one) => madeOf(one, open),
  }
}

/**
 * All of it turned up by one gain: as loud as the piece was where its peaks
 * allow for that, and else as near to it as they do.
 */
function levelled(
  sounds: readonly ReadonlyMap<string, PlanarAudio>[],
  { phrases, seconds, piece, played }: PlannedMusic,
  written: RenderedPiece,
  sampleRate: number,
): Pick<MusicSound, 'phrases' | 'fileDb' | 'levelDb' | 'changedDb' | 'heldDb'> {
  const frameOf = (sec: number): number => Math.round(sec * sampleRate)
  const first = phrases[0].place.startSec
  const starts = phrases.map(({ place }) => frameOf(place.startSec - first))
  const round = inARow(sounds, starts, silent(seconds, sampleRate), true)
  const all = [...new Set(sounds.flatMap((each) => [...each.values()]))]
  const peak = Math.max(truePeakOf(round, true), ...all.map((sound) => truePeakOf(sound, false)))
  const own = loudnessOf(hear(round).power)
  const isHeard = peak > 0 && own > -Infinity
  // What a foot holds at the end of a piece rings for long after its last bar. A game goes round there.
  const endsLate = !piece.loop && played.some(({ pedal }) => pedal !== undefined)
  const loudness = endsLate
    ? loudnessOf(hear(cutOf(written.audio, 0, frameOf(first + seconds))).power)
    : written.loudness
  const wanted = isHeard ? loudness - own : 0
  const fileDb = isHeard ? Math.min(wanted, PEAK - dbOf(peak)) : 0
  const gain = gainOf(fileDb)
  for (const { channels } of all) {
    for (const channel of channels) for (let i = 0; i < channel.length; i += 1) channel[i] *= gain
  }
  // The piece had nothing before its first section, unless it looped.
  const once = piece.loop ? round : inARow(sounds, starts, silent(seconds, sampleRate), false)
  const up = piece.loop ? wanted : wanted - fileDb
  const before = phrases.map(({ place, seconds: lasts }) =>
    strengthOf(cutOf(written.audio, frameOf(place.startSec), frameOf(lasts))),
  )
  const strongest = before.reduce((a, b) => Math.max(a, b), -Infinity)
  return {
    ...{ fileDb, levelDb: wanted - fileDb, heldDb: written.heldDb },
    changedDb: isHeard ? own - (loudness - written.gainDb) : 0,
    phrases: phrases.map(({ section, seconds: lasts, parts }, index) => {
      const was = before[index]
      const now = strengthOf(cutOf(once, starts[index], frameOf(lasts))) + up
      return {
        ...{ section, seconds: lasts, layers: sounds[index] },
        parts: parts.map(({ part }) => part.name),
        louderDb: Number.isFinite(now - was) ? now - was : 0,
        underDb: was > -Infinity ? strongest - was : Infinity,
      }
    }),
  }
}

const silent = (seconds: number, sampleRate: number): PlanarAudio => {
  const frames = Math.round(seconds * sampleRate)
  return { channels: [new Float32Array(frames), new Float32Array(frames)], sampleRate }
}

const cutOf = (
  { channels, sampleRate }: PlanarAudio,
  from: number,
  frames: number,
): PlanarAudio => ({
  sampleRate,
  channels: channels.map((each) => each.subarray(from, from + frames)),
})

/** How strong all of a sound is as the ear weighs it, in dB. Its loudness is that of what is loudest in it. */
const strengthOf = (audio: PlanarAudio): number => {
  const { power } = hear(audio)
  return 10 * Math.log10(power.reduce((sum, each) => sum + each, 0) / power.length)
}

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
