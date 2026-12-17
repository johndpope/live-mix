// Some of the parts of a phrase, made into sound and mixed as the piece has
// them: where they are in it, how loud, in which spaces, and what moves
// meanwhile. Where they are all of a layer, it is the sound of that layer.

import { type Breakpoint } from '../../core/automation/ParamLane'
import { type PlanarAudio } from '../../core/render/encode'
import { type JobRun } from '../jobs'
import { REST_SEC } from '../piece/chain'
import { scoreOf, type SetPart, type Setting } from '../piece/compile'
import { rungOut } from '../piece/ends'
import { coursesOf, type DuckingStroke, type Path, rounds, strokesFor } from '../piece/lanes'
import { type PlacedStretch, type SoundingPart } from '../piece/mix'
import { type Maker } from '../piece/render'
import { STOCK_DEVICES } from '../piece/sounds'
import { TAIL_SEC } from '../piece/stretches'
import { type Work, workOf } from '../piece/work'
import { bounceOnTime } from '../render'
import { type PhrasePart, type PlannedMusic, type PlannedPhrase, type Share } from './phrases'

/** A tail is over once it stays this far under the loudest of its sound, in dB. */
const OVER_DB = 80
/** What is held over the border of two phrases goes from one into the other over this many seconds. */
const CROSS_SEC = 0.02
/** The silence after the last sound where nothing rings on: what ends in it has rung out, and is not faded. */
const SILENCE_SEC = 0.1

export interface PhraseMixOptions extends Maker {
  readonly sampleRate: number
  readonly run: JobRun
}

/** A sound of a part, by the frame of the phrase it begins on. */
interface Placed {
  readonly at: number
  readonly source: string
  readonly audio: PlanarAudio
}

/**
 * What mixes parts of a phrase. `set` is how each part stands in the mix of
 * the whole piece.
 */
export function phraseMixer(
  { piece, timeline, seconds, played }: PlannedMusic,
  set: readonly SoundingPart[],
  { make, made, sampleRate, run }: PhraseMixOptions,
): (phrase: PlannedPhrase, parts: readonly PhrasePart[]) => Promise<PlanarAudio> {
  const { seed } = piece
  const lapSec = piece.loop ? seconds : undefined
  const courses = coursesOf(piece, timeline, STOCK_DEVICES)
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

  /** What has to be made of something a part plays that begins at a second of the piece. */
  const workAt = (
    startSec: number,
    { part, notes, held }: Pick<PhrasePart, 'part' | 'notes' | 'held'>,
    round: boolean,
  ): Work[] => {
    const swell = playedBy(part.name)?.swell ?? []
    const ends = [...notes, ...held].map(({ atSec, durSec }) => atSec + durSec)
    const lasts = ends.reduce((most, end) => Math.max(most, end), 0) + 2 * TAIL_SEC
    const its = round
      ? { courses, swell }
      : {
          courses: courses.map((each) => ({
            ...each,
            points: onFrom(each.points, startSec, lasts),
          })),
          swell: onFrom(swell, startSec, lasts),
        }
    const how = { sampleRate, seed, lapSec: round ? lapSec : undefined }
    const into = intoAt(setOf(part.name).sounds, frameOf(startSec), lapSec && frameOf(lapSec))
    return workOf({ part, notes, held, swell: its.swell }, its.courses, how).map((work) =>
      into === undefined
        ? work
        : {
            ...work,
            key: `${into} ${work.key}`,
            job: async () => ({ ...(await work.job()), into }),
          },
    )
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

  return async ({ place: { startSec }, seconds: lasts }, parts) => {
    const work = parts.map((each) => ({
      each,
      own: workAt(startSec, each, false),
      shares: each.shares.map((share) => ({
        share,
        work: workAt(share.span.startSec, { part: each.part, ...share.span }, share.span.round),
      })),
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
          strokes: part.duck
            ? inRounds(
                strokesFor(part.duck, playedBy(part.duck.by)?.notes ?? [], timeline),
                span[0] + span[1],
                lapSec,
              )
            : [],
        }
      }),
      groups: [...groups.values()].map((each) => ({ ...each, back: going(each.back) })),
      spaces,
      effects: piece.mix.effects,
    }
    const audio = new Map(sounds.flat().map((each) => [each.source, each.audio]))
    const { channels } = await bounceOnTime(scoreOf(setting, courses.map(going), window), {
      ...{ ...run, sampleRate, seed, durationSec: window.frames / sampleRate },
      sources: ({ id }) => audio.get(id),
    })
    const heard = channels.map((channel) => channel.subarray(lead))
    return { sampleRate, channels: rungOut(heard, sampleRate, OVER_DB) }
  }
}

/** The gain at which a part's own effects hear it at a frame of the piece, as it was heard whole. Nothing for one that has none. */
function intoAt(sounds: readonly PlacedStretch[], frame: number, lap = 0): number | undefined {
  const there = sounds.find(({ at, made: { audio } }) =>
    [frame, frame + lap].some((each) => each >= at && each < at + audio.channels[0].length),
  )
  return (there ?? sounds.at(0))?.made.into
}

/** Strokes that come again with each round of a piece that loops, from the round before it on. */
function inRounds(
  strokes: readonly DuckingStroke[],
  untilSec: number,
  lapSec: number | undefined,
): readonly DuckingStroke[] {
  if (lapSec === undefined) return strokes
  const laps = Array.from({ length: Math.ceil(untilSec / lapSec) + 1 }, (_, lap) => lap - 1)
  return laps.flatMap((lap) =>
    strokes.map((each) => ({ ...each, atSec: each.atSec + lap * lapSec })),
  )
}
