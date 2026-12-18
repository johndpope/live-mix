// Some of the parts of a phrase, made into sound and mixed as the piece has
// them: where they are in it, how loud, in which spaces, and what moves
// meanwhile. Where they are all of a layer, it is the sound of that layer.

import { type Breakpoint } from '../../core/automation/ParamLane'
import { type PlanarAudio } from '../../core/render/encode'
import { type JobRun } from '../jobs'
import { REST_SEC } from '../piece/chain'
import { scoreOf, type SetPart, type Setting, tickOf } from '../piece/compile'
import { overAt, rungOut } from '../piece/ends'
import { type Path, rounds } from '../piece/lanes'
import { type PlacedStretch, type SoundingPart } from '../piece/mix'
import { type Maker } from '../piece/render'
import { underFoot } from '../piece/ringing'
import { TAIL_SEC } from '../piece/stretches'
import { type Work, workOf } from '../piece/work'
import { bounceOnTime } from '../render'
import { type PlayedSound } from './at-rest'
import { downAlready, footFrom, type Heard, type Play, strokesUntil } from './goes-on'
import { type PhrasePart, type PlannedMusic, type Share } from './phrases'

/** A tail is over once it stays this far under the loudest of its sound, in dB. */
const OVER_DB = 80
/** What moves is heard of a sound until it stays this far under its loudest, in dB. */
const HEARD_DB = 50
/** What is held over the border of two phrases goes from one into the other over this many seconds. */
const CROSS_SEC = 0.02
/** The silence after the last sound where nothing rings on: what ends in it has rung out, and is not faded. */
const SILENCE_SEC = 0.1

export interface PhraseMixOptions extends Maker {
  readonly sampleRate: number
  readonly run: JobRun
  /** What all of the piece is turned up by on its way to the effects of its mix. */
  readonly up: number
}

/** A sound of a part, by the frame of the phrase it begins on. */
interface Placed extends PlayedSound {
  readonly source: string
}

/** Some parts of a phrase as they are heard. */
export interface MixedPhrase {
  readonly sound: PlanarAudio
  readonly heard: Heard
  /** What each of the parts plays, by its name: before its level, its group and any room. */
  readonly plays: ReadonlyMap<string, readonly PlayedSound[]>
}

/**
 * What mixes parts of a phrase. `set` is how each part stands in the mix of
 * the whole piece.
 */
export function phraseMixer(
  plan: PlannedMusic,
  set: readonly SoundingPart[],
  { make, made, sampleRate, run, up }: PhraseMixOptions,
): (play: Play) => Promise<MixedPhrase> {
  const { piece, courses, seconds, played } = plan
  const { seed } = piece
  const lapSec = piece.loop ? seconds : undefined
  const frameOf = (sec: number): number => Math.round(sec * sampleRate)
  const playedBy = (name: string | undefined) => played.find(({ part }) => part.name === name)
  const setOf = (name: string): SoundingPart => {
    const part = set.find((each) => each.part.name === name)
    if (!part) throw new Error(`live-mix: the part "${name}" was not heard in its piece`)
    return part
  }

  /** Where something goes from a second of the piece on, in seconds from there. A piece that loops goes round. */
  const onFrom = (points: readonly Breakpoint[], fromSec: number, lasts: number): Breakpoint[] =>
    rounds(points, fromSec, fromSec + lasts, lapSec).map((each) => ({
      ...each,
      timeSec: each.timeSec - fromSec,
    }))

  /**
   * What has to be made of something a part plays that begins at a second of
   * the piece, and goes over so many seconds of it.
   */
  const workAt = (
    startSec: number,
    { part, notes, held }: Pick<PhrasePart, 'part' | 'notes' | 'held'>,
    overSec: number,
    round: boolean,
  ): Work[] => {
    const { swell = [], pedal } = playedBy(part.name) ?? {}
    const keys = [...notes, ...held]
    const ends = keys.map(({ atSec, durSec, ringsSec = durSec }) => atSec + ringsSec)
    const lasts = ends.reduce((most, end) => Math.max(most, end), 0) + 2 * TAIL_SEC
    const its = round
      ? { courses, swell, pedal }
      : {
          courses: courses.map((each) => ({
            ...each,
            points: onFrom(each.points, startSec, lasts),
          })),
          swell: onFrom(swell, startSec, lasts),
          pedal: pedal && footFrom(pedal, keys, [startSec, overSec], seconds),
        }
    const how = { sampleRate, seed, lapSec: round ? lapSec : undefined }
    const all = { part, notes, held, swell: its.swell, pedal: its.pedal }
    const playing = round ? ([all, courses] as const) : downAlready(all, its.courses, piece.moves)
    const { sounds } = setOf(part.name)
    return workOf(...underFoot(...playing, how.lapSec), how).map((work) => {
      // One frame into it, since both of them are to the nearest.
      const from = frameOf(startSec) + work.stretch.at + 1
      const into = intoAt(sounds, from, lapSec && frameOf(lapSec))
      if (into === undefined) return work
      return {
        ...work,
        key: `${into} ${work.key}`,
        job: async () => ({ ...(await work.job()), into }),
      }
    })
  }

  /** What a phrase has of something that goes over its borders. All that the phrases have of it adds up to it. */
  const shared = (
    { span, fromSec, goesOn }: Share,
    work: readonly Work[],
    lasts: number,
  ): PlanarAudio => {
    const from = frameOf(fromSec)
    const frames = frameOf(lasts)
    const cross = frameOf(CROSS_SEC)
    const sounds = work.map((one) => ({ at: one.stretch.at - from, audio: made(one).audio }))
    const ends = sounds.map(({ at, audio }) => at + audio.channels[0].length)
    const total = goesOn ? frames + cross : ends.reduce((most, end) => Math.max(most, end), 1)
    const channels = [new Float32Array(total), new Float32Array(total)]
    const lap = span.round ? frameOf(seconds) : 0
    for (const { at, audio } of sounds) {
      // Of what goes round there is another one a round before and after each.
      for (const start of lap > 0 ? [at - lap, at, at + lap, at + 2 * lap] : [at]) {
        channels.forEach((channel, side) => {
          const its = audio.channels[side]
          const end = Math.min(its.length, total - start)
          for (let i = Math.max(0, -start); i < end; i += 1) channel[start + i] += its[i]
        })
      }
    }
    for (const channel of channels) {
      for (let i = 0; i < Math.min(cross, total); i += 1) {
        const rise = (i + 0.5) / cross
        if (from > 0 || span.round) channel[i] *= rise
        if (goesOn) channel[frames + i] *= 1 - rise
      }
    }
    return { channels, sampleRate }
  }

  /** Until when a sound is heard, in seconds from its start. */
  const untilOf = ({ channels }: PlanarAudio): number =>
    overAt(channels, sampleRate, HEARD_DB) / sampleRate

  return async ({ phrase: { place, seconds: lasts }, parts }) => {
    const { startSec } = place
    const work = parts.map((each) => ({
      each,
      own: workAt(startSec, each, lasts, false),
      shares: each.shares.map((share) => {
        const { span } = share
        const work = workAt(span.startSec, { part: each.part, ...span }, span.seconds, span.round)
        return { share, work }
      }),
    }))
    await make(
      work.flatMap(({ own, shares }) => [...own, ...shares.flatMap((share) => share.work)]),
    )
    const sounds = work.map(({ each, own, shares }): Placed[] => [
      ...own.map((one) => ({ at: one.stretch.at, source: one.key, audio: made(one).audio })),
      ...shares.map(({ share, work: its }, index) => ({
        ...{ at: 0, source: `${each.part.name} ${index}` },
        audio: shared(share, its, lasts),
      })),
    ])
    const ends = sounds.flat().map(({ at, audio }) => at + audio.channels[0].length)
    const last = ends.reduce((most, end) => Math.max(most, end), 1)

    const spaces = piece.spaces.filter(({ name }) => parts.some(({ part }) => part.sends.has(name)))
    const groups = new Map(
      parts.flatMap(({ part }) => {
        const { within } = setOf(part.name)
        return within ? [[within.group.name, within] as const] : []
      }),
    )
    const rings =
      spaces.length +
        piece.mix.effects.length +
        [...groups.values()].flatMap(({ group }) => group.effects).length >
      0
    const [lead, tail] = (rings ? [REST_SEC, TAIL_SEC] : [0, SILENCE_SEC]).map(frameOf)
    const start = frameOf(startSec)
    const window = { sampleRate, from: start - lead, frames: lead + last + tail }
    const span = [window.from / sampleRate, window.frames / sampleRate] as const
    /** The same way round after round, as far as this phrase is heard. */
    const going = <P extends Path>(path: P): P => ({
      ...path,
      points: rounds(path.points, span[0], span[0] + span[1], lapSec),
    })
    const setting: Setting = {
      parts: parts.map(({ part }, index): SetPart => {
        const { gain, wet } = setOf(part.name)
        return {
          ...{ part, gain, wet },
          sounds: sounds[index].map(({ at, source, audio }) => ({
            ...{ at: start + at, source, frames: audio.channels[0].length },
          })),
          strokes: part.duck ? strokesUntil(part.duck, span[0] + span[1], plan) : [],
        }
      }),
      groups: [...groups.values()].map((each) => ({ ...each, back: going(each.back) })),
      spaces,
      ...{ effects: piece.mix.effects, up },
    }
    const audio = new Map(sounds.flat().map((each) => [each.source, each.audio]))
    const { channels } = await bounceOnTime(scoreOf(setting, courses.map(going), window), {
      ...{ ...run, sampleRate, seed, durationSec: window.frames / sampleRate },
      tickSec: tickOf(setting, courses),
      sources: ({ id }) => audio.get(id),
    })
    const its = channels.map((channel) => channel.subarray(lead))
    const sound = { sampleRate, channels: rungOut(its, sampleRate, OVER_DB) }
    const ofParts = parts.map(({ part }, index) => {
      const each = sounds[index].map(({ at, audio }) => at / sampleRate + untilOf(audio))
      return [part.name, mostOf(each)] as const
    })
    const untilSec = mostOf([untilOf(sound), ...ofParts.map(([, sec]) => sec)])
    const plays = new Map(parts.map(({ part }, index) => [part.name, sounds[index]]))
    return { sound, heard: { untilSec, parts: new Map(ofParts) }, plays }
  }
}

const mostOf = (all: readonly number[]): number => all.reduce((a, b) => Math.max(a, b), 0)

/**
 * The gain at which a part's own effects hear what it plays at a frame of the
 * piece, as it was heard whole. After a long rest that is another one. Nothing
 * for a part that has none.
 */
function intoAt(sounds: readonly PlacedStretch[], frame: number, lap = 0): number | undefined {
  const there = [frame, frame + lap, frame - lap].flatMap((each) =>
    sounds.filter(({ at, made: { audio } }) => each >= at && each < at + audio.channels[0].length),
  )
  return (there.at(0) ?? sounds.at(0))?.made.into
}
