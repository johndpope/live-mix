// What a recording plays, told in words and in the notation of a piece.
//
// Whoever reads this cannot hear the recording and is about to write something
// to it. So what it plays stands in rows that can be copied into a piece as
// they are, and the sentences beside them say what a row cannot: how late it is
// played, how it is swung and tuned, and what was not clear. It is told in
// bars where it goes by beats (./by-bars.ts) and by its phrases where it does
// not (./by-phrases.ts).

import { byBars } from './by-bars'
import { byPhrases } from './by-phrases'
import { type Playing, type PlayingGrid } from './types'
import { counted, listed, percent, type Told } from './words'

/** A text is no longer than this unless it is said. */
const MOST = 1600
/** So many places where something sounds are named. */
const NAMED = 4

/**
 * What it plays in words and in the notation of a piece, at most `most`
 * characters (1,600 unless it is said). Where that is too little for all of it,
 * as many whole bars or phrases are written as there is room for.
 */
export function playingText(
  playing: Playing,
  grid?: PlayingGrid,
  { most = MOST }: { readonly most?: number } = {},
): string {
  const { head, parts, rows, after } = toldOf(playing, grid)
  const text = (count: number): string =>
    [head, ...rows(count), ...after(count)].filter((line) => line !== '').join('\n')
  const all = text(parts)
  if (all.length <= most) return all
  // The most that fit: more of them never take less room.
  let fit = 0
  let over = parts
  while (over - fit > 1) {
    const half = (fit + over) >> 1
    if (text(half).length <= most) fit = half
    else over = half
  }
  const some = text(fit)
  if (some.length <= most) return some
  if (head.length <= most) return head
  return head.slice(0, head.lastIndexOf(' ', most)).slice(0, Math.max(0, most))
}

const toldOf = (playing: Playing, grid: PlayingGrid | undefined): Told => {
  if (playing.kind === 'nothing') return nothing(playing)
  return grid ? byBars(playing, grid) : byPhrases(playing)
}

/** A sound that has no notes, chords or strokes, or none that could be told. */
function nothing({ phrases, sure }: Playing): Told {
  const places = phrases.map(
    ({ fromSec, toSec }) => `${fromSec.toFixed(1)} s to ${toSec.toFixed(1)} s`,
  )
  const more = places.length - NAMED
  if (more > 0) places.splice(NAMED, more, `${counted(more, 'stretch').replace(/hs$/, 'hes')} more`)
  // Only silence is told for certain: a click alone has no phrase either, and can be heard.
  const head =
    phrases.length === 0 && sure === 1
      ? 'It is silent.'
      : `It has no notes, chords or strokes that can be told, ${percent(sure)} sure.`
  const where = places.length > 0 ? ` It sounds from ${listed(places)}.` : ''
  return { head: head + where, parts: 0, rows: () => [], after: () => [] }
}
