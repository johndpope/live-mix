// Several sounds in one file, each through its passage, for a person who
// chooses between them by ear. All of them are equally loud, because a louder
// sound is taken for a better one. None of them goes through a limiter,
// because a snare that is held down beside a pad that is not is no longer the
// snare. So the one whose peaks lie furthest over its loudness says how loud
// all of them can be.

import { type PlanarAudio } from '../../core/render/encode'
import { inline, type JobRun, type Workers } from '../jobs'
import { HeldRenders, type Piece, type RenderedPiece, renderPiece } from '../piece'
import { makeAll, missingOf, prepareToPlay } from '../piece/make'
import { type Work } from '../piece/work'
import { gainOf } from '../piece/series'
import { type Timeline } from '../piece/timeline'
import {
  BALANCE_BANDS,
  creditsOf,
  type Report,
  reportPiece,
  reportSound,
  withoutItsEnd,
} from '../report'
import { CLEAR_BAND, DARK, LOPSIDED, whereDark } from '../report/remarks'
import { clock, listedShort, roundedOr } from '../report/say'
import { type TrialHeard } from './kept'
import { excerpt, lineUp } from './line-up'
import { inPlainWords, type Passage, TRIED } from './passages'

/** Samples a second: as many as a piece has. */
const RATE = 48_000
/**
 * How loud a passage is made at first, in LUFS. It is so soft that no peak
 * comes near the limiter, however far that lies over the rest. How loud all of
 * them can be is known once they are there, and one gain brings each to it.
 */
const AT_FIRST = -80

/** How much of the way each step is, as it was measured on four threads: what is played, and then the mixes. The rest is measuring. */
const PLAYED = 0.35
const MIXED = 0.45

/** A passage that was read: the piece it is, the document it was read from, and what was done for its sound. */
export interface ReadPassage extends Passage {
  readonly piece: Piece
}

export interface TrialOptions extends JobRun {
  /** Who makes what is played, and measures it. Default: the calling thread. */
  readonly workers?: Workers
  /** What was made before, and is held for the next. */
  readonly held?: HeldRenders
  /** How much is done, from 0 to 1, and how many of the passages are mixed. */
  readonly onProgress?: (done: number, mixed: number) => void
}

export interface RenderedTrial {
  readonly audio: PlanarAudio
  readonly heard: TrialHeard
  /** The report on all of the file. */
  readonly report: Report
}

/** Renders passages into one file, one after another and equally loud. */
export async function renderTrial(
  title: string,
  passages: readonly ReadPassage[],
  { workers = inline, held = new HeldRenders(), onProgress, ...run }: TrialOptions = {},
): Promise<RenderedTrial> {
  const pieces = passages.map(({ piece }) => ({
    ...piece,
    mix: { ...piece.mix, loudness: AT_FIRST },
  }))
  const open = held.open()
  try {
    // What plays under them is the same for all of them, and is made once.
    const asked: Work[] = []
    for (const piece of pieces) {
      const { parts } = await prepareToPlay(piece, RATE, { open, workers, run })
      asked.push(...parts.flatMap(({ work }) => work))
    }
    const missing = missingOf(asked, open)
    const all = missing.reduce((sum, { frames }) => sum + frames, 0)
    let made = 0
    await makeAll(missing, open, workers, run, ({ frames }) => {
      made += frames
      onProgress?.((PLAYED * made) / all, 0)
    })
    const soft: RenderedPiece[] = []
    for (const piece of pieces) {
      soft.push(await renderPiece(piece, { workers, held, sampleRate: RATE, ...run }))
      onProgress?.(PLAYED + (MIXED * soft.length) / pieces.length, soft.length)
    }

    const loudness = loudestOf(soft)
    const level = soft.map((rendered) => turnedTo(rendered, loudness))
    const { audio, places } = lineUp(level.map((rendered) => rendered.audio))
    const measuring = { workers, ...run }
    const [{ report }, ...said] = await Promise.all([
      reportSound(title, { audio }, measuring),
      ...level.map(async (rendered, index) => {
        const [passage, its] = await Promise.all([
          reportPiece(rendered, passages[index].document, measuring),
          reportSound(title, { audio: aloneIn(rendered) }, measuring),
        ])
        const { said: done } = passages[index]
        const { timeline } = rendered.prepared
        const found = foundOfIt(passage.report).map((each) =>
          inPlainWords(timedIn(each, timeline, places[index].from)),
        )
        return [...done, ...found, ...balanceSaid(its.report)]
      }),
    ])
    const credits = creditsOf(soft.flatMap(({ parts }) => parts.map(({ part }) => part.sound)))
    const sounds = places.map((place, index) => ({
      ...{ ...place, overLoudness: roundedOr(soft[index].overLoudness), said: said[index] },
    }))
    return {
      audio,
      heard: { loudness: Number.isFinite(loudness) ? loudness : null, sounds },
      report: { ...withoutItsEnd(report), ...credits },
    }
  } finally {
    open.close()
  }
}

/** The highest loudness at which none of them has a peak over the one it may have, rounded down to a tenth. */
function loudestOf(rendered: readonly RenderedPiece[]): number {
  const most = rendered.map(({ prepared, overLoudness }) =>
    overLoudness === null ? Infinity : prepared.piece.mix.peak - overLoudness,
  )
  return Math.floor(10 * Math.min(...most)) / 10
}

/** A passage at a loudness, by one gain. One that makes no sound is as it is. */
function turnedTo(rendered: RenderedPiece, loudness: number): RenderedPiece {
  const { audio, prepared, overLoudness, gainDb, peak } = rendered
  if (overLoudness === null) return rendered
  const { piece } = prepared
  const more = loudness - rendered.loudness
  const gain = gainOf(more)
  return {
    ...{ ...rendered, loudness, gainDb: gainDb + more, peak: peak + more },
    audio: { ...audio, channels: audio.channels.map((channel) => channel.map((x) => x * gain)) },
    prepared: { ...prepared, piece: { ...piece, mix: { ...piece.mix, loudness } } },
  }
}

// --- What is said of each -------------------------------------------------------------------

/** The start of a passage, for as long as nothing is heard but the sound that is tried. The others come in before their bar. */
function aloneIn({ audio, prepared }: RenderedPiece): PlanarAudio {
  const { timeline, parts, sampleRate } = prepared
  const others = parts.filter(({ played }) => played.part.name !== TRIED)
  const begin = others.flatMap(({ work }) => work.map(({ stretch }) => stretch.at / sampleRate))
  return excerpt(audio, 0, Math.min(timeline.places[0].endSec, ...begin))
}

/** What a report on a passage found of the sound that is tried. What it found of the others is nothing to choose by. */
function foundOfIt({ problems }: Report): string[] {
  return problems.flatMap(({ code, said, parts = [] }) => {
    // Where it is all there is to hear, the report is on the piece and names no part.
    if (code === 'silent') return ['It plays and makes no sound that can be heard.']
    return parts.includes(TRIED) ? [said] : []
  })
}

/** A place of a passage as its report names one: `together, bar 2, beat 1 (0:06)`. */
const PLACE = /\b(\w+), bar (\d+), beat ([\d.]+) \(\d+:\d\d\)/g

/** The same words with the time that each place has in the file, where a passage begins at `from`: who only hears it can count no bars. */
const timedIn = (said: string, timeline: Timeline, from: number): string =>
  said.replace(PLACE, (_, name: string, bar: string, beat: string) => {
    const place = timeline.places.find(({ section }) => section.name === name)
    if (!place) return name
    const inside = (Number(bar) - 1) * place.section.beatsPerBar + Number(beat) - 1
    return `${name}, at ${clock(Math.floor(from + timeline.secondsAt(place.beat + inside)))}`
  })

const EVEN = 'an even mix that is as loud'

/** How a sound that is heard alone is spread from low to high, where that is as far from an even mix as a report speaks of. */
function balanceSaid({ whole: { balance } }: Report): string[] {
  if (balance.every((each) => each === null)) return []
  const over = balance.flatMap((each, band) =>
    each !== null && each > LOPSIDED ? [`${BALANCE_BANDS[band][0]} (${each} dB)`] : [],
  )
  const clear = balance[CLEAR_BAND]
  const isDark = clear === null || clear < DARK
  const less = clear === null ? '' : ` (${-clear} dB less)`
  if (over.length > 0) {
    const dark = isDark ? `, and little ${whereDark(balance)}${less}` : ''
    return [`By itself it has far more ${listedShort(over)} than ${EVEN}${dark}.`]
  }
  return isDark ? [`By itself it has little over 4 kHz beside ${EVEN}${less}.`] : []
}
