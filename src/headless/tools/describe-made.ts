// All there is to say of something that was made here: its versions and its
// files, how it is gone on with, how a piece plays it, and the whole document
// it was made from. A draft is told in the same way, as far as it goes.

import { type JsonObject, type JsonValue } from '../../core/json'
import { readReel } from '../listening/kept'
import { clock } from '../report/say'
import { cutAt } from '../say'
import { readRecipe, strokesOf } from '../sound'
import { versionsSaid } from './memory-works'
import { playedOnce, RUN, secondsSaid, STRUCK, tunePlayed, tuneSaid } from './say-entry'
import { changeTo, fileLines } from './say-work'
import {
  type Draft,
  isAnswered,
  type KeptWork,
  type ListedWork,
  MAKERS,
  readWorkName,
} from './works'

/** A document longer than this is told when it is asked for alone, and cut off when it is longer than the other. */
const BESIDE_OTHERS = 8_000
const LETTERS = 60_000

const written = (value: JsonObject): string => JSON.stringify(value)

/** How long something lasts: in seconds where it is short, and as a clock has it from a minute on. */
const lasts = (seconds: number): string => (seconds < 60 ? secondsSaid(seconds) : clock(seconds))

/** The lowest and the highest note a part can ask for of something that was made. */
export type Notes = readonly [low: number, high: number]

/** Something that was made in one line, with the notes it plays where it has any. Without `seconds` it is a draft. */
export function madeLine(
  { name, kind, title }: Pick<KeptWork, 'name' | 'kind' | 'title'>,
  seconds: number | undefined,
  notes?: Notes,
): string {
  const what = `${name} ${JSON.stringify(title)}: ${MAKERS[kind][1]}`
  return seconds === undefined
    ? `${what} that was not made yet`
    : [`${what} that was made here`, lasts(seconds), ...tuneSaid(notes)].join(', ')
}

/** How what a name means is told. */
export interface Telling {
  /** All there is, to say which versions it has. */
  readonly all: readonly ListedWork[]
  /** Whether nothing else is told beside it, so that there is room for a long document. */
  readonly isAlone: boolean
  /** Which recordings a piece goes by, where it does. */
  readonly goesBy?: string
  /** Which notes a sound plays, where it has one of its own. */
  readonly notes?: Notes
}

/** Something that was made, with all that is known of it. */
export function madeTold(work: KeptWork, { all, isAlone, goesBy, notes }: Telling): string {
  const { name, kind, from, report, files, variations } = work
  const measured = isAnswered(kind)
    ? `measure_audio with ${written({ of: name })}`
    : `${MAKERS[kind][0]} with ${written({ from: name })}`
  const { versions = [] } = all.find((each) => each.name === readWorkName(name, kind).name) ?? {}
  return [
    `${madeLine(work, report.whole.seconds)}${from === undefined ? '' : `, changed from ${from}`}`,
    ...(versions.length > 1 ? [`there are ${versionsSaid(versions)} of it`] : []),
    ...fileLines(files),
    ...(variations > 1
      ? [
          `it has ${variations} variations, ${name}-1 to ${name}-${variations}, and measure_audio measures one by its name`,
        ]
      : []),
    // What is wrong in a blind reel is for a person to find.
    ...(readReel(work)?.blind ? [] : [`what was measured of it: ${measured}`]),
    ...(goesBy === undefined ? [] : [goesBy]),
    ...(isAnswered(kind) ? [] : [changeSaid(work)]),
    ...inPiece(work, notes),
    documentSaid(work.document, isAlone, files?.document),
  ].join('\n- ')
}

/** A document that was kept without being made. */
export function draftTold(draft: Draft, isAlone: boolean): string {
  const { name, kind, document } = draft
  return [
    madeLine(draft, undefined),
    `to make it, or to be told what is wrong with it: ${MAKERS[kind][0]} with ${written({ from: name })}`,
    changeSaid(draft),
    documentSaid(document, isAlone),
  ].join('\n- ')
}

const isMap = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** How a change to it is sent, with the first thing that is in it as the example. */
function changeSaid({ name, kind, document }: Pick<Draft, 'name' | 'kind' | 'document'>): string {
  const field = kind === 'sound' ? 'layers' : 'parts'
  const its = document[field]
  const first = isMap(its) ? Object.keys(its).at(0) : undefined
  const change = first === undefined ? undefined : { [field]: { [first]: { level: -3 } } }
  return `a change to it: ${MAKERS[kind][0]} with ${change ? written({ from: name, change }) : changeTo(name)}`
}

/** Whether it is a cymbal that is struck. That rings on under its next stroke, so it is struck again however long it is. */
function isStruck(document: JsonObject): boolean {
  const { value: recipe } = readRecipe(document)
  return recipe !== null && strokesOf(recipe).length > 0
}

/** How it is played as a recording. A rehearsal, a reel and a trial are listened to, and nothing is made of them. */
function inPiece({ name, kind, document, report }: KeptWork, notes?: Notes): string[] {
  if (kind === 'rehearsal' || isAnswered(kind)) return []
  const isSound = kind === 'sound'
  const goesRound = isSound ? document.loop === true : report.piece?.loop === true
  const isOver = isSound && !goesRound
  const once = isOver && isStruck(document) ? STRUCK : playedOnce(report.whole.seconds)
  const played = isOver ? once : RUN
  const why = !goesRound && played === RUN ? ', which plays it once from its start' : ''
  return [
    `to play it in a piece: a part with ${written({ sound: name })}, and in a section ${played}${why}${tunePlayed(notes)}`,
  ]
}

function documentSaid(document: JsonObject, isAlone: boolean, file?: string): string {
  const text = written(document)
  const many = `${text.length.toLocaleString('en')} letters`
  if (!isAlone && text.length > BESIDE_OTHERS) {
    return `its document has ${many}, and is told to whoever asks for it alone`
  }
  if (text.length <= LETTERS) return `its document: ${text}`
  const where = file === undefined ? '' : `, and all of it is in ${file}`
  return `its document, of which this is the beginning. It has ${many}${where}: ${cutAt(text, LETTERS)}`
}
