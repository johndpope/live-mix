// What a person said before, as whoever makes a piece is told it: what the
// piece does again that they called wrong, what they said of this very piece and
// of others, and what they liked. It is told while the piece is read, before
// anybody listens, and it never stops the piece being made.

import { issueLine } from '../issues'
import { likedFor, lessonsFor, type InHand } from '../listening/for-piece'
import { lessonsOf } from '../listening/lessons'
import { makerLine } from '../listening/say-lesson'
import { type Liked, verdictsOrNone } from '../listening/verdicts'
import { type Piece } from '../piece'
import { holdsBroken, isHeld } from '../piece/holds'
import { quoted, quotedUpTo } from '../say'
import { type ToolHost } from './host'
import { nameOfTitle } from './works'

/** How many are told of what they said of this very piece, and how many of what they said of others. */
const MOST_OWN = 8
const MOST_OTHERS = 5
/** How many are told of what they liked, in this piece and in others. */
const MOST_LIKED = 3
/** How much of their words on this very piece a line holds, in characters. Those on others are cut shorter. */
const LETTERS = 160
const LETTERS_LIKED = 100

const listed = (head: string, all: readonly string[], most: number): string[] => [
  ...(all.length > 0 ? [head] : []),
  ...all.slice(0, most).map((line) => `- ${line}`),
  ...(all.length > most ? [`- and ${all.length - most} more`] : []),
]

const likedLine = ({ of, sound, as, words }: Liked): string => {
  const what = sound === undefined || as === undefined ? of : `${quoted(sound)}, as ${as}, in ${of}`
  return `${what}${words === undefined ? '' : `: ${quotedUpTo(words, LETTERS_LIKED)}`}`
}

/** All of it in lines, and none where they said nothing yet. */
export async function saidBefore(piece: Piece, host: Pick<ToolHost, 'records'>): Promise<string[]> {
  const verdicts = await verdictsOrNone(host)
  if (verdicts.length === 0) return []
  const lessons = lessonsOf(verdicts)
  const inHand: InHand = {
    name: nameOfTitle(piece.title, 'piece'),
    roles: piece.parts.map(({ role }) => role),
  }
  const broken = holdsBroken(piece, lessons).map(issueLine)
  // One that can be measured is told where the piece breaks it, and has been kept where it does not.
  const said = lessonsFor(
    lessons.filter((lesson) => !isHeld(lesson)),
    inHand,
  )
  const liked = likedFor(verdicts, inHand)
  const isToldWrong = broken.length + said.own.length + said.others.length > 0
  return [
    ...listed('This piece does again what they called wrong:', broken, broken.length),
    ...listed(
      'What they called wrong in this piece before:',
      said.own.map((lesson) => makerLine(lesson, LETTERS)),
      MOST_OWN,
    ),
    ...listed(
      'What they called wrong in others, the nearest to this one first:',
      said.others.map((lesson) => makerLine(lesson)),
      MOST_OTHERS,
    ),
    ...listed('What they liked in this piece, to be kept:', liked.own.map(likedLine), MOST_LIKED),
    ...listed('What they liked in others:', liked.others.map(likedLine), MOST_LIKED),
    ...(isToldWrong
      ? [
          'Nothing here measures what has no figure beside it, so act on their words. Not said again means they were silent on it, and not that it is mended. Only their own word takes one off. keep_verdict with a name in "of" tells all they said of it.',
        ]
      : []),
  ]
}
