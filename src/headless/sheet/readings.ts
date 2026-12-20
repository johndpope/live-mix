// What the recordings of a piece play. Nothing in the document says it, so
// each of them is read once, at its own speed and as a whole, or where it is
// played if it is a long one. Where a piece cuts, stretches and moves it, what
// was read is carried along (`recorded.ts`), and nothing has to be read again.

import { type PlanarAudio } from '../../core/render/encode'
import { hearSound } from '../../library/hear'
import { type Playing, type PlayingGrid, playingOf } from '../../library/playing'
import { type HeardSound } from '../../library/types'
import { type PartSound } from '../piece/format'
import { type PlayedPart, semitonesFor } from '../piece/perform'
import { type Timeline } from '../piece/timeline'
import { readInCrowd, thinnedTo, TONE_FRAME } from '../report/tones'
import { classesIn, withTones } from './chord-tones'
import { surelyPlays, withoutNotes } from './cymbals'
import { type Ask, type ListenOptions } from './listen'
import { sectionAt } from './place'
import { roundIn, type TakeRead } from './recorded'
import { isAtOnce, struckBy } from './strikes'
import { type KeyStruck } from './types'
import { heardAs } from './written'

/** A take of a recording, and what is known of it before it is read. */
export interface ReadJob {
  readonly audio: PlanarAudio
  /** The beats it goes by, for one that goes round and begins on its first beat. */
  readonly grid?: PlayingGrid
  /** The note it is struck at, for one that is played by keys. */
  readonly note?: number
}

/** A recording that is longer than this and does not go round is read where it is played and nowhere else, in seconds. */
export const LONG_SEC = 60
/** What sounds in a place is told by what is around it: so much before and after it is read too, in seconds. */
const AROUND_SEC = 2
/** So many notes of a chord have to be there for it to keep its name. */
const LEAST_OF_CHORD = 3
/** What is read begins and ends on a multiple of this, so that the next version of a piece asks for the same. */
const STEP_SEC = 10

/**
 * Reads what a take plays, and what a key that strikes it sounds. Of what rings
 * as a cymbal does no note is told, but for that of a low drum under it. The
 * high lines of a cymbal are gone first, and what is left of it can read as a
 * note. So each note is looked at from the stroke on that it rings on from.
 */
export function readTake(job: ReadJob): TakeRead {
  const { channels, sampleRate } = job.audio
  const heard = hearSound(channels, sampleRate)
  const read = readIn(job, heard)
  const { notes } = read.playing
  if (notes.length === 0 || surelyPlays(read.playing)) return read
  const its = notes.map(({ atSec, endSec, note }) => {
    const strokes = heard.onsetsSec.filter((sec) => sec <= atSec + TONE_FRAME)
    const sinceSec = strokes.at(-1) ?? heard.beginSec ?? atSec
    const [from, to] = [sinceSec, endSec].map((sec) => Math.round(sec / TONE_FRAME))
    return { from, to, note }
  })
  const areNone = readInCrowd(thinnedTo(job.audio), its)
  if (!areNone.includes(true)) return read
  const playing = withoutNotes(
    read.playing,
    notes.filter((_, i) => !areNone[i]),
  )
  return { ...read, playing, ...(playing.notes.length === 0 && { isCymbal: true }) }
}

function readIn({ audio, grid, note }: ReadJob, heard: HeardSound): TakeRead {
  const { channels, sampleRate } = audio
  const beginSec = heard.beginSec ?? 0
  const playing = playingOf(channels, sampleRate, heard, grid)
  const seconds = channels[0].length / sampleRate
  if (note === undefined) return { playing: withTones(audio, playing), seconds }

  const from = Math.round(beginSec * sampleRate)
  const its = { channels: channels.map((channel) => channel.subarray(from)), sampleRate }
  const struck = struckBy(its, note)
  return {
    playing: isAtOnce(struck)
      ? strokeOf(playing, struck, { beginSec, seconds })
      : withTones(audio, playing),
    ...{ seconds, struck },
  }
}

/**
 * What a sound of one stroke plays, where that is several notes at once. A
 * reading follows one voice, or the lowest and the highest of several, and of
 * two notes that are struck together it often has one. Taken apart into their
 * partials all of them are known, so those take the place of what was read. A
 * chord keeps its name where they bear it out.
 */
function strokeOf(
  playing: Playing,
  { key, tones }: KeyStruck,
  { beginSec, seconds }: { readonly beginSec: number; readonly seconds: number },
): Playing {
  const ends = [...playing.notes, ...playing.chords].map(({ endSec }) => endSec)
  const endSec = ends.length > 0 ? Math.max(...ends) : seconds
  const its = heardAs(tones).sort((a, b) => a.semitones - b.semitones)
  const notes = its.map(({ semitones, strength, sure, late }, i) => ({
    ...{ atSec: beginSec + late, endSec, note: key + semitones, sure },
    levelDb: 40 * Math.log10(strength),
    ...(i === 0 && { voice: 'low' as const }),
    ...(i === its.length - 1 && { voice: 'high' as const }),
  }))
  const classes = notes.map(({ note }) => ((Math.round(note) % 12) + 12) % 12)
  const chords = playing.chords.filter(({ symbol }) => {
    const own = classesIn(symbol)
    return classes.length >= LEAST_OF_CHORD && classes.every((one) => own.includes(one))
  })
  return {
    ...playing,
    kind: 'chords',
    sure: Math.min(...its.map(({ sure }) => sure)),
    notes,
    chords,
  }
}

/** Opens a file when no other is being opened. */
export type Opening = <T>(open: () => Promise<T>) => Promise<T>

/**
 * Opens the files of a piece one after another, however many listen. While it
 * is opened a file takes several times the room of what is read of it.
 */
export function oneByOne(): Opening {
  let last: Promise<unknown> = Promise.resolve()
  return (open) => {
    const opened = last.then(open, open)
    last = opened
    return opened
  }
}

export interface TakesOptions extends ListenOptions {
  /** The parts of the piece: those that play the same recording ask for the same. */
  readonly all: readonly PlayedPart[]
  readonly opening: Opening
}

/**
 * A part that plays a recording asks for its takes. Any other asks for
 * nothing, and so does one that rests.
 */
export function takesOf(
  played: PlayedPart,
  timeline: Timeline,
  { workers, signal, all, opening }: TakesOptions,
): Ask<readonly TakeRead[]>[] {
  const { id, content = null, plays } = played.part.sound
  const [first] = [...played.notes, ...played.held].sort((a, b) => a.atSec - b.atSec)
  if (plays.kind !== 'recording' || !first) return []
  const round = roundIn(played)
  const { beatsPerBar = 4 } = sectionAt(timeline, timeline.beatAt(first.atSec))?.section ?? {}
  const how = {
    ...(round && { grid: gridOf(round, beatsPerBar) }),
    ...(plays.note !== null && !plays.loop && { note: plays.note }),
  }
  const window = windowOf(played.part.sound, all)
  const { fromSec, toSec } = window ?? { fromSec: 0, toSec: round?.seconds ?? Infinity }
  return [
    {
      key: JSON.stringify([id, content, round?.seconds ?? null, how, window ?? null]),
      find: async () => {
        const takes = (await opening(() => plays.takes())).map((take) => ({
          audio: between(take, fromSec, toSec),
          seconds: take.channels[0].length / take.sampleRate,
        }))
        const reads: TakeRead[] = []
        for (const { audio, seconds } of takes) {
          signal?.throwIfAborted()
          const read = await workers.run('read', { audio, ...how }, { signal })
          reads.push(window ? inFile(read, fromSec, seconds) : read)
        }
        return reads
      },
    },
  ]
}

interface Window {
  readonly fromSec: number
  readonly toSec: number
}

/** What the parts of a piece play of a long recording, with what is around it. Undefined where all of it is read. */
function windowOf(sound: PartSound, all: readonly PlayedPart[]): Window | undefined {
  const { id, content, plays } = sound
  if (plays.kind !== 'recording' || plays.loop || plays.seconds <= LONG_SEC) return undefined
  const spans = all
    .filter(({ part }) => part.sound.id === id && part.sound.content === content)
    .flatMap(({ notes, held }) => [...notes, ...held])
    .map((one) =>
      'cut' in one && one.cut
        ? [one.cut.from, one.cut.to]
        : [0, (one.ringsSec ?? one.durSec) * 2 ** (semitonesFor(sound, one.note) / 12)],
    )
  const [from, to] = spans.reduce(
    ([least, most], [a, b]) => [Math.min(least, a, b), Math.max(most, a, b)],
    [Infinity, 0],
  )
  return {
    fromSec: Math.max(0, STEP_SEC * Math.floor((from - AROUND_SEC) / STEP_SEC)),
    toSec: Math.min(plays.seconds, STEP_SEC * Math.ceil((to + AROUND_SEC) / STEP_SEC)),
  }
}

/** A stretch of a sound. A copy of its own, since what is given to a worker goes there with all that lies in the same memory. */
function between(
  { channels, sampleRate }: PlanarAudio,
  fromSec: number,
  toSec: number,
): PlanarAudio {
  const [from, to] = [fromSec, toSec].map((sec) => Math.round(sec * sampleRate))
  const isAll = from === 0 && to >= channels[0].length
  return { channels: isAll ? channels : channels.map((each) => each.slice(from, to)), sampleRate }
}

/** What was read of a stretch that begins at a second of a file, by the seconds of that file. */
function inFile(
  { playing, struck, isCymbal }: TakeRead,
  fromSec: number,
  seconds: number,
): TakeRead {
  const later = <T extends { readonly atSec: number; readonly endSec: number }>(
    all: readonly T[],
  ): T[] => all.map((one) => ({ ...one, atSec: one.atSec + fromSec, endSec: one.endSec + fromSec }))
  const { notes, chords, strokes, phrases } = playing
  return {
    ...{ seconds, ...(struck && { struck }), ...(isCymbal && { isCymbal }) },
    playing: {
      ...{ ...playing, notes: later(notes), chords: later(chords), strokes: later(strokes) },
      phrases: phrases.map((one) => ({
        fromSec: one.fromSec + fromSec,
        toSec: one.toSec + fromSec,
      })),
    },
  }
}

/** The beats of a round of so many seconds, in bars like those around it where it has whole ones. */
export function gridOf(
  { beats, seconds }: { readonly beats: number; readonly seconds: number },
  around: number,
): PlayingGrid {
  const beatsPerBar = [around, 4, 3].find((bar) => Number.isInteger(beats / bar)) ?? around
  return { bpm: (beats * 60) / seconds, beats, beatsPerBar }
}
