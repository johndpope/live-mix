// The pieces that a recording is cut into, laid out in time. Where a stroke
// begins is seldom right on a beat, and a cut there would take its start off
// or leave a click of it at the end of the piece before. So a piece that is cut
// by a stroke begins with the whole of that stroke, as early or as late as it
// was played, and ends before the next one is heard. Where one piece takes over
// from another the two are crossed just before that, over what led up to it in
// the recording: there is no hole between them then, and nothing of it is lost.

import { type PlanarAudio } from '../../core/render/encode'
import { crossed } from '../../library/fit-round'
import { type PlayedCut } from './play-cut'
import { type Channels, HAIR_SEC, roundOf, runOf, type Tape } from './takes'

/** A piece of a recording. Its place and its length are in frames of the render. */
export interface RecordedCut extends PlayedCut {
  readonly at: number
  readonly frames: number
  readonly gain: number
}

/** A stroke that was played this near to where a piece is cut is the one that is meant. */
const NEAR_SEC = 0.025
/** The slowest a recording is run, beside how it was played: at a quarter of its speed, and 7 semitones under that. */
const SLOWEST = 6
/** What has strokes is eased over this where it is cut beside them, and what is held over this. */
const EASED_SEC = { strokes: 0.005, held: 0.012 } as const
/** What nothing takes over from goes on for so long at the most while it goes out: a loop, and a recording with no beat. */
const GOES_SEC = { loop: 0.03, free: 0.15 } as const
/** The shortest it can be, where the recording is over. */
const ENDS_SEC = 0.002
/** One that begins this near the end of another takes over from it. */
const FOLLOWS_SEC = 1e-4
/** How much of a piece can be heard before its time. */
export const LEADS_SEC = NEAR_SEC * SLOWEST + EASED_SEC.held

/** What a piece is read from, on or back from frame `start` of its tape, which lies on frame `at` of the render. */
interface Placed {
  readonly start: number
  readonly at: number
  readonly frames: number
}

/** What of a tape can be heard for a piece, in frames of the render. */
interface Heard {
  /** Where it is whole: at its time, or where the stroke begins that it is cut by. */
  readonly first: number
  readonly isStruck: boolean
  /** What leads up to that can be heard from here on, and nothing after the other. Beyond them other strokes may be. */
  readonly since: number
  readonly until: number
  /** Where the stroke is that it ends with, up to which it is whole. */
  readonly strikes?: number
  /** The recording is over where it has to be gone. */
  readonly isOver?: boolean
}

type Span = readonly [from: number, to: number]

/** A piece as it is laid: it comes over one span, goes over another and is whole between them. */
interface Voice extends Placed, Heard {
  readonly isBack: boolean
  readonly gain: number
  /** How long it is eased where it is cut, and how long it goes on where nothing takes over from it. */
  readonly ease: number
  readonly rings: number
  comes: Span
  goes: Span
}

/** Adds the pieces of a take to two channels. */
export function layCuts(
  out: readonly Float32Array[],
  cuts: readonly RecordedCut[],
  take: PlanarAudio,
  onsetsSec: readonly number[],
  sampleRate: number,
): void {
  const tapes = new Map<string, { tape: Tape; voices: Voice[] }>()
  const all: Voice[] = []
  // Of those that begin at once the longest is the first, so that it takes over from the longest that ends there.
  for (const cut of [...cuts].sort((a, b) => a.at - b.at || b.frames - a.frames)) {
    const { loop, semitones } = cut
    const name = JSON.stringify(loop ?? semitones)
    const those = tapes.get(name) ?? {
      tape: loop
        ? roundOf(take, loop, onsetsSec, sampleRate)
        : runOf(take, semitones, onsetsSec, sampleRate),
      voices: [],
    }
    tapes.set(name, those)
    const voices = voicesOf(those.tape, cut, sampleRate)
    those.voices.push(...voices)
    all.push(...voices)
  }
  const heard = new Set(takingTurns(all, sampleRate))
  for (const { tape, voices } of tapes.values()) {
    const read = tape.sounding()
    for (const alike of alikeIn(voices.filter((voice) => heard.has(voice)))) {
      const parts = alike.map((voice) => partOf(voice, out[0].length))
      const from = Math.min(...parts.map(([first]) => first))
      const to = Math.max(...parts.map(([, last]) => last))
      if (from >= to) continue
      const sound = read(from, to - from)
      for (const voice of alike) lay(out, sound, from, voice)
    }
  }
}

// --- Where a piece begins and ends ---------------------------------------------------

/** A piece as it would be heard alone. One whose first stroke has no time before it is two. */
function voicesOf(tape: Tape, cut: RecordedCut, sampleRate: number): Voice[] {
  const frames = (seconds: number): number => Math.round(seconds * sampleRate)
  const { loop, gain } = cut
  const isBack = cut.to < cut.from
  const [near, hair] = [frames(NEAR_SEC * tape.slower), frames(HAIR_SEC)]
  const [ease, most] = [loop?.hits ? EASED_SEC.strokes : EASED_SEC.held, GOES_SEC.free].map(frames)
  const voice = (placed: Placed): Voice => {
    // Nothing takes longer to come or to go than it lasts, or rests between short pieces are none.
    const rings = Math.min(placed.frames, loop ? frames(GOES_SEC.loop) : most)
    const heard = (isBack ? backwards : forwards)(tape, placed, { near, ease, most })
    // Where the render begins nothing has led up to it, and what is held has to be eased in after that.
    const since = placed.at < 0 || heard.isStruck ? heard.since : Math.max(0, heard.since)
    const alone: Voice = {
      ...{ ...placed, ...heard, since, isBack, gain, ease, rings },
      ...{ comes: [0, 0], goes: [0, 0] },
    }
    const over = heard.isStruck ? 0 : Math.min(placed.frames, ease)
    return { ...alone, comes: comingBy(alone, wholeBy(alone), over, hair) }
  }

  const start = Math.round(tape.frameOf(cut.from))
  const whole = voice({ start, at: cut.at, frames: cut.frames })
  if (cut.at < 0 || whole.first >= -hair) return [whole]
  // The render begins with the stroke, as no more than the hair before it can be missed. From the next one on it is in time.
  const stroke = start + whole.first - cut.at
  const end = cut.at + cut.frames
  const next = tape.strokes(stroke + 1, start + cut.frames - near)[0]
  const then = next === undefined ? end : cut.at + next - start
  const late = voice({ start: stroke, at: -hair, frames: then + hair })
  return next === undefined ? [late] : [late, voice({ start: next, at: then, frames: end - then })]
}

/** The one of them that is nearest to a frame. */
const nearest = (strokes: readonly number[], to: number): number | undefined =>
  strokes.length === 0
    ? undefined
    : strokes.reduce((best, at) => (Math.abs(at - to) < Math.abs(best - to) ? at : best))

/** How far from a cut its stroke may be, how long a piece is eased there, and how long it can go on past its end. */
type Lengths = Readonly<Record<'near' | 'ease' | 'most', number>>

function forwards(tape: Tape, { start, at, frames }: Placed, { near, ease, most }: Lengths): Heard {
  const end = start + frames
  // A stroke in a piece that is shorter than that belongs to the one of its ends that it is nearer to.
  const inside = Math.min(near, frames >> 1)
  const stroke = nearest(tape.strokes(start - near, start + inside), start)
  const first = stroke ?? start
  // The one before it can be over as soon as a stroke can come early.
  const leads = start - near - ease
  const before = tape.strokes(leads, first).at(-1) ?? leads
  const next = tape.strokes(end - inside, end + most)[0] ?? end + most
  const until = Math.min(tape.end, next)
  return {
    ...{ first: at + first - start, isStruck: stroke !== undefined },
    ...{ since: at + Math.max(tape.start, before) - start, until: at + until - start },
    isOver: until === tape.end,
  }
}

/**
 * Backwards what a stroke leaves is heard before the stroke is. So a piece
 * begins under the start of one that lies there, and ends with the start of
 * one, which is the loudest of it. What leads up to a piece comes after it in
 * the recording, as far as the next stroke there.
 */
function backwards(
  tape: Tape,
  { start, at, frames }: Placed,
  { near, ease, most }: Lengths,
): Heard {
  const end = start - frames
  const inside = Math.min(near, frames >> 1)
  const under = tape.strokes(start - inside, start).at(-1)
  const first = Math.min(tape.end, under ?? start)
  const leads = start + near + ease
  const above = under ?? tape.strokes(start, leads)[0] ?? leads
  const stroke = nearest(tape.strokes(end - Math.min(near, frames), end + inside), end)
  // After it comes what led up to it, for a moment. Where it ends on none it is gone before it comes to one.
  const lowest = end - near - most
  const before = tape.strokes(lowest, end).at(-1) ?? lowest
  const last = stroke === undefined ? Math.min(end, before + near) : stroke - ease
  return {
    ...{ first: at + start - first, isStruck: false },
    since: at + start - Math.min(tape.end, above),
    until: at + start - Math.max(tape.start, last),
    ...(stroke !== undefined && { strikes: at + start - stroke }),
  }
}

/** When a voice is whole at the soonest: what is no stroke is eased in, after its start where there is nothing before it. */
const wholeBy = ({ first, isStruck, since, ease }: Voice): number =>
  isStruck ? first : Math.max(first, since + ease)

/** How a voice comes to be whole `by` a frame, `over` so many. A stroke that nothing leads up to comes in over the hair before it. */
function comingBy({ since, first, isStruck }: Voice, by: number, over: number, hair: number): Span {
  const from = Math.max(since, by - over)
  return isStruck && from >= first ? [first, first + hair] : [from, Math.max(by, from + hair)]
}

// --- Taking turns -------------------------------------------------------------------

/** The voices that are heard, each of which gives way to the one that takes over from it. */
function takingTurns(voices: readonly Voice[], sampleRate: number): Voice[] {
  const [hair, shortest, beside] = [HAIR_SEC, ENDS_SEC, FOLLOWS_SEC].map((seconds) =>
    Math.round(seconds * sampleRate),
  )
  const after = new Map<Voice, Voice>()
  const open: Voice[] = []
  for (const voice of voices) {
    const index = open.findIndex(({ at, frames }) => Math.abs(at + frames - voice.at) <= beside)
    if (index >= 0) after.set(open.splice(index, 1)[0], voice)
    open.push(voice)
  }
  const heard = new Set<Voice>()
  for (const voice of [...voices].reverse()) {
    let next = after.get(voice)
    // One that begins so early that the one before it has not begun by then is heard in its place.
    while (next && !heard.has(next)) next = after.get(next)
    // Crossed over less than a hair the next would come as a click.
    if (next && voice.until - next.since >= hair) giveWay(voice, next, hair)
    else goOut(voice, shortest)
    if (voice.goes[1] - voice.first >= hair) heard.add(voice)
  }
  return voices.filter((voice) => heard.has(voice))
}

/** Crosses a voice with the next. A stroke that the one ends with is not eased, and neither is one that the other begins with. */
function giveWay(voice: Voice, next: Voice, hair: number): void {
  const { first, until, strikes, ease } = voice
  const by = Math.min(until, wholeBy(next))
  const over = Math.min(ease, next.ease, by - first)
  voice.goes = strikes === undefined ? [by - over, by] : [strikes, until]
  // One that has nothing to be heard up to there leaves the next as it is alone.
  if (over >= hair) next.comes = comingBy(next, by, over, hair)
}

/** Lets a voice go where nothing takes over from it. */
function goOut(voice: Voice, shortest: number): void {
  const { at, frames, first, until, strikes, isOver, ease, rings } = voice
  const gone = strikes === undefined ? Math.min(until, at + frames + rings) : until
  const over = isOver && gone === until ? shortest : Math.min(frames, ease)
  voice.goes = [strikes ?? Math.max(first, Math.min(at + frames, gone - over)), gone]
}

// --- Laying them out ----------------------------------------------------------------

/** Voices that are the same piece of a tape, which is then read once. */
function alikeIn(voices: readonly Voice[]): Voice[][] {
  const alike = new Map<string, Voice[]>()
  for (const voice of voices) {
    const name = `${voice.start} ${voice.frames} ${voice.isBack}`
    const those = alike.get(name) ?? []
    alike.set(name, [...those, voice])
  }
  return [...alike.values()]
}

/** The frames of its tape that are heard of a voice in a render of so many. */
function partOf(voice: Voice, total: number): Span {
  const { start, at, isBack, since, comes, goes } = voice
  const [from, to] = [Math.max(0, since, comes[0]) - at, Math.min(total, goes[1]) - at]
  return isBack ? [start - to, start - from] : [start + from, start + to]
}

/** Adds a voice to two channels from what was read of its tape from a frame of that on. */
function lay(out: readonly Float32Array[], sound: Channels, begins: number, voice: Voice): void {
  const { start, at, isBack, gain, since } = voice
  const {
    comes: [from, whole],
    goes: [leaves, gone],
  } = voice
  out.forEach((channel, c) => {
    const x = sound[c] ?? sound[0]
    const last = Math.min(gone, channel.length)
    for (let i = Math.max(0, since, from); i < last; i += 1) {
      let share = gain
      if (i < whole) share *= crossed(i - from, whole - from)
      if (i >= leaves) share *= 1 - crossed(i - leaves, gone - leaves)
      channel[i] += share * x[(isBack ? start - 1 - i + at : start + i - at) - begins]
    }
  })
}
