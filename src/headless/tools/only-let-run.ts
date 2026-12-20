// What is told of a take of single notes that a piece only lets run. Somebody played it
// to have those notes, with a rest behind each, and by no beat. So they come where they
// came in the recording, and the last are cut off where the piece is over first. Where each
// of them is cut out and stands where the piece wants it, they still come in the order in
// which they were recorded. That can be meant and is no fault, but nobody who wants a tune
// gets one so, and the call that gives it stands beside it.
//
// What the take plays was read for the sheet of the piece, and only that decides. A tune
// that somebody played is best let run as it is. It goes from note to note, and where each
// of its notes stands alone it still gets on, and turns up and down, as a row of single
// notes does not.

import { type Playing } from '../../library/playing'
import { listed } from '../names'
import { type PlayedPart, semitonesFor } from '../piece/perform'
import { type ToMend } from '../report/game'
import { median } from '../report/median'
import { rounded } from '../report/say'
import { quoted } from '../say'
import { LONG_SEC, type PieceRead } from '../sheet'
import { calledBy, goesByBeat, madeOf, standsApart } from './as-instrument'
import { type ToolLibrary } from './library'

/** Notes for an instrument are of so many keys at the least. One bell that is struck five times is none. */
const KEYS = 3
/** They go up or down, once or in rounds: at most one step of so many goes the other way. */
const STEPS = 4
/** Each is waited for: where one comes sooner than this after another, in seconds, they are one call or one tune. */
const WAITED = 1.5
/** What comes this near to a beat is on it, in beats, and a take is by the beat where so much of it is. */
const NEAR = 0.15
const BY_THE_BEAT = 0.75
/** One note of a take that is let run is a tone that rings, and nothing in it can come at a wrong time. */
const HEARD = 2
/** A stretch was not cut for its one note where that begins so long after it, in seconds. */
const BEHIND = 0.5
/** So many places are told. */
const TOLD = 3
/** Less than this of a note is missed by nobody, in seconds. */
const MISSED = 0.1

/** Whether notes that stand alone are a row for an instrument, and no tune. */
function isRow({ notes }: Playing): boolean {
  const keys = notes.map(({ note }) => Math.round(note))
  const steps = keys.slice(1).map((key, i) => key - keys[i])
  const [up, down] = [steps.filter((step) => step > 0), steps.filter((step) => step < 0)]
  const back = Math.min(up.length, down.length)
  const waits = notes.slice(1).map(({ atSec }, i) => atSec - notes[i].atSec)
  return (
    new Set(keys).size >= KEYS && back * STEPS <= up.length + down.length && median(waits) >= WAITED
  )
}

/**
 * What is said of the takes of single notes that a piece lets run, a line for each. It is
 * told of each version that does so, as every problem is: whoever does the first line of an
 * answer alone would hear that the next version has no fault.
 */
export function onlyLetRun(
  { parts, timeline }: PieceRead,
  library?: Pick<ToolLibrary, 'get'>,
): ToMend[] {
  const running = parts.filter(({ played }) => {
    const { plays } = played.part.sound
    return plays.kind === 'recording' && !plays.loop && runsOf(played).length > 0
  })
  return [...new Set(running.map(({ played }) => played.part.sound.id))].flatMap((id) => {
    const its = library?.get(id)
    const all = running.filter(({ played }) => played.part.sound.id === id)
    const [{ takes }] = all
    if (its?.type !== 'sound' || goesByBeat(its) || takes.length === 0) return []
    const [{ playing, seconds }] = takes
    if (!standsApart(playing) || !isRow(playing)) return []
    const names = all.map(({ played }) => played.part.name)
    const runs = all.flatMap(({ played }) => runsOf(played))
    const isHeld = all.some(({ played: { held } }) => held.length > 0)
    const startsIn = (run: Run) => playing.notes.filter(({ atSec }) => beginsIn(run, atSec))
    // A stretch that begins with its one note stands where the piece wants that note.
    const long = runs.filter((run) => {
      const its = startsIn(run)
      return its.length >= HEARD || its.some(({ atSec }) => atSec - run.fromSec > BEHIND)
    })
    const [have, part, play] =
      names.length > 1 ? ['have', 'each part', 'play'] : ['has', 'the part', 'plays']
    const line = (why: string, offBeat: boolean): ToMend => ({
      said: `${listed(names.map(quoted))} ${have} no tune yet. ${why}`,
      ...{ tool: 'make_instrument', change: madeOf(its), ...(offBeat && { offBeat: names }) },
      how: `Then write the tune: give ${part} {"sound":${JSON.stringify(calledBy(its))}} and notes in place of "${isHeld ? 'hold' : 'cut'}".`,
    })
    if (long.length === 0 && isInTurn(playing, runs)) {
      const one = names.length > 1 ? 'They' : 'It'
      // What is heard as a stroke in such a part is a note that swells, and none that comes late.
      return [
        line(
          `${one} ${play} the notes of a take one by one, in the order in which they were recorded.`,
          true,
        ),
      ]
    }
    const beats = long.flatMap((run) =>
      startsIn(run).map((note) =>
        timeline.beatAt(run.atSec + (note.atSec - run.fromSec) / run.speed),
      ),
    )
    if (beats.length < HEARD) return []
    const near = beats.filter((beat) => Math.abs(beat - Math.round(beat)) <= NEAR)
    const isOff = near.length < BY_THE_BEAT * beats.length
    const inBars = beats
      .sort((a, b) => a - b)
      .map((beat) => String(rounded(timeline.barAt(rounded(beat)).beat)))
    const places = [...new Set(inBars)].slice(0, TOLD)
    const { lost, left } = isHeld
      ? { lost: cutAtEnd(playing, seconds, runs), left: [] }
      : cutInside(playing, seconds, runs)
    const comes = [
      ...(isOff
        ? [
            `its notes come where they came in the recording, and not by the beat of this piece (the first at beat${places.length > 1 ? 's' : ''} ${listed(places)} of their bars)`,
          ]
        : []),
      ...lost,
    ]
    // What is only in no stretch was left out by whoever chose the stretches.
    if (comes.length === 0) return []
    return [
      line(`A take of single notes just runs there: ${[...comes, ...left].join(', and ')}.`, isOff),
    ]
  })
}

/**
 * Whether a take is played note by note as it was recorded: each stretch has one note of it, and
 * what comes after that note is the next one. It can come more than once before that, the row can
 * begin anew, and its last note can be any. One that turns back on its way is a tune.
 */
function isInTurn({ notes }: Playing, runs: readonly Run[]): boolean {
  const each = [...runs]
    .sort((a, b) => a.atSec - b.atSec)
    .map((run) => notes.flatMap(({ atSec }, i) => (beginsIn(run, atSec) ? [i] : [])))
  if (each.some(({ length }) => length !== 1)) return false
  const order = each.flat().filter((at, i, all) => at !== all[i - 1])
  const steps = order.length - 1
  const others = order.flatMap((at, i) => (i === 0 || at === order[i - 1] + 1 ? [] : [i]))
  const isTurned = others.some((i) => order[i] !== order[0] && i < steps)
  return new Set(order).size >= KEYS && !isTurned && others.length * STEPS < steps
}

/** A stretch of a take that runs as it was played: when it begins in the piece, how fast it goes, and from where to where. */
interface Run {
  readonly atSec: number
  readonly speed: number
  readonly fromSec: number
  readonly untilSec: number
}

/** Whether a note of the recording begins in a stretch of it, and there is enough of it to be heard. */
const beginsIn = ({ fromSec, untilSec }: Run, atSec: number): boolean =>
  atSec >= fromSec - MISSED && atSec < untilSec - MISSED

/** What a part lets run of its recording. Stretches of it that go on one after another are one note of the piece already. */
function runsOf({ held, notes, part }: PlayedPart): Run[] {
  const whole = held.map(({ atSec, durSec, note }): Run => {
    const speed = 2 ** (semitonesFor(part.sound, note) / 12)
    return { atSec, speed, fromSec: 0, untilSec: durSec * speed }
  })
  const cuts = notes.flatMap(({ atSec, durSec, cut }): Run[] =>
    // What is played backwards is no more what somebody played.
    !cut || cut.loop || cut.to <= cut.from
      ? []
      : [{ atSec, speed: (cut.to - cut.from) / durSec, fromSec: cut.from, untilSec: cut.to }],
  )
  return [...whole, ...cuts]
}

/** What is lost of a take that is let run from its start, where the piece is over first. */
function cutAtEnd({ notes }: Playing, seconds: number, runs: readonly Run[]): string[] {
  const longest = Math.max(...runs.map(({ untilSec }) => untilSec))
  const cut = notes.filter(({ endSec }) => endSec > longest + MISSED)
  if (cut.length === 0) return []
  // Of a long one only what is heard was read, so how many come after that is not known.
  const of = `after ${rounded(longest)} of its ${rounded(seconds)} s`
  return [
    seconds > LONG_SEC
      ? `all ${of} is cut off`
      : `the last ${cut.length > 1 ? `${cut.length} are` : 'is'} cut off, ${of}`,
  ]
}

/** The same of one that is cut into stretches: notes that go on over the end of each they are in, and those that are `left` in none. */
function cutInside(
  { notes }: Playing,
  seconds: number,
  runs: readonly Run[],
): { readonly lost: string[]; readonly left: string[] } {
  const heard = notes.map(({ atSec, endSec }) =>
    runs.filter((run) => beginsIn(run, atSec)).map(({ untilSec }) => endSec <= untilSec + MISSED),
  )
  const cut = heard.filter((its) => its.length > 0 && !its.includes(true)).length
  const none = seconds > LONG_SEC ? 0 : heard.filter((its) => its.length === 0).length
  const are = (count: number): string => (count === 1 ? 'is' : 'are')
  return {
    lost: cut > 0 ? [`${cut} of them ${are(cut)} cut off where a stretch ends`] : [],
    left: none > 0 ? [`${none} of its ${notes.length} ${are(none)} in no stretch`] : [],
  }
}
