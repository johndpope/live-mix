// The sheet of one recording: what it plays by itself, as long and as high as
// it is. One that goes by beats has bars, so it lines up with whatever is
// written to it. Of any other no beat is known, and a second stands for one.

import { type PlanarAudio } from '../../core/render/encode'
import { beatsTake, type LoopFacts } from '../../library/fit'
import { type Playing, type PlayingGrid } from '../../library/playing'
import { inline } from '../jobs'
import { type Section } from '../piece/format'
import { planLoop } from '../piece/takes'
import { Timeline } from '../piece/timeline'
import { asCymbal, strokesOfCymbal, surelyPlays, withoutNotes } from './cymbals'
import { type SheetOptions } from './piece'
import { gridOf } from './readings'
import { wholeTake } from './recorded'
import { type Sheet, type SheetPart } from './types'

/** A recording, and what is known of it before it is read. */
export interface RecordingAsked {
  readonly id: string
  readonly title: string
  readonly audio: PlanarAudio
  /** How it goes round, where it does. */
  readonly loop?: LoopFacts | 'bed'
  /** The key it lies on, for one that is played by keys. */
  readonly note?: number
  /** It is known to be a cymbal, which has no note: by how it was made, or by its name where nothing else is surely read in it. */
  readonly isCymbal?: boolean
}

/** A recording that was read. */
export interface RecordingRead {
  readonly sheet: Sheet
  readonly playing: Playing
  /** The beats it goes by. Absent where it goes by none, or by none that are known. */
  readonly grid?: PlayingGrid
}

/** Bars of so many beats are what most music has. */
const USUAL = 4
/** The tempo at which a beat is a second. */
const BY_SECONDS = 60

/** Everything that one recording plays, from its start to its end. */
export async function sheetOfRecording(
  { id, title, audio, loop, note, isCymbal: isCalled = false }: RecordingAsked,
  { workers = inline, signal }: Pick<SheetOptions, 'workers' | 'signal'> = {},
): Promise<RecordingRead> {
  const { channels, sampleRate } = audio
  const round = loop && loop !== 'bed' ? roundOf(loop) : undefined
  const grid = round && gridOf(round, USUAL)
  const until = round && Math.round(round.seconds * sampleRate)
  const its = { channels: channels.map((channel) => channel.subarray(0, until)), sampleRate }
  const heard = await workers.run('read', { audio: its, grid, note }, { signal })
  const isCymbal = isCalled && !surelyPlays(heard.playing)
  const take = isCymbal ? { ...heard, playing: strokesOfCymbal(heard.playing, title) } : heard

  const { bpm = BY_SECONDS, beats = take.seconds, beatsPerBar = USUAL } = grid ?? {}
  const section: Section = {
    ...{ name: title, bars: beats / beatsPerBar, beatsPerBar, pickup: 0 },
    ...{ tempo: [bpm, bpm], chords: [], lines: new Map(), moves: [] },
  }
  const timeline = new Timeline([section], grid !== undefined)
  const { seconds } = timeline
  const part: SheetPart = {
    ...{ name: title, sound: { id, name: title }, ...wholeTake(take, timeline) },
    ...(take.struck && { struck: [take.struck] }),
  }
  const cymbal = isCymbal ? 'known' : take.isCymbal ? 'heard' : undefined
  return {
    sheet: {
      ...{ title, seconds, beats, pickup: 0, loop: timeline.loop },
      sections: timeline.places.map(({ bar, beat, startSec, endSec }) => ({
        ...{ name: title, bar, bars: section.bars, beat, beats, beatsPerBar },
        ...{ atSec: startSec, durSec: endSec - startSec, tempo: section.tempo, chords: [] },
      })),
      parts: [cymbal ? asCymbal(part, cymbal) : part],
    },
    playing: cymbal ? withoutNotes(take.playing) : take.playing,
    ...(grid && { grid }),
  }
}

/** How many beats a loop has and the seconds they take. Nothing where its tempo gives no whole number of them. */
function roundOf(
  loop: LoopFacts,
): { readonly beats: number; readonly seconds: number } | undefined {
  const seconds = beatsTake(loop)
  const tempo = loop.tempo ?? (loop.beats && (loop.beats * 60) / seconds)
  const plan = tempo === undefined ? undefined : planLoop({ ...loop, seconds }, tempo, undefined)
  return plan && !('refused' in plan) ? { beats: plan.beats, seconds } : undefined
}
