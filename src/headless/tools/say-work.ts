// How a work is told: where its files are, what each of its sounds is called, how a
// change to it is sent, and what a program is handed of it.

import { type JsonObject } from '../../core/json'
import { counted } from '../say'
import { levelsSaid } from './variations-report'
import { type KeptWork, type WorkFiles } from './works'

/** So many files of a work are named. */
const MOST_FILES = 6

export const isSameIfSaid = (one: string | undefined, other: string | undefined): boolean =>
  one === undefined || other === undefined || one === other

/** Whether its sound is all there. A person may have deleted a file of it, and then it can be made again. */
export const isWhole = ({ files, variations }: KeptWork): boolean =>
  files === undefined || files.audio.length === variations

/** What a call is sent with, as an answer writes it. */
export const asCall = (args: JsonObject): string => JSON.stringify(args)

/** The next call for something, with what is to be sent beside its name. */
export const nextOf = (name: string, ...fields: readonly string[]): string =>
  `{${[`"from": "${name}"`, ...fields].join(', ')}}`
export const CHANGE = '"change": {…}'

/** How a change to something is sent. */
export const changeTo = (name: string): string => nextOf(name, CHANGE)

/**
 * What there is to know of a report that another live-mix has written, which
 * can be silent of what is found today. Nothing where it is of this one, and
 * where nobody knows of which it is.
 */
export const olderReport = (
  { name, liveMix: its }: Pick<KeptWork, 'name' | 'liveMix'>,
  liveMix: string | undefined,
): string[] =>
  isSameIfSaid(its, liveMix)
    ? []
    : [
        `Its report is that of live-mix ${its}, and this is ${liveMix}: ${asCall({ from: name, change: {} })} makes it anew, with what is known today.`,
      ]

/** A work for a program: where it is, and all that was measured of it. */
export const dataOf = ({
  name,
  files,
  report,
}: Pick<KeptWork, 'name' | 'files' | 'report'>): JsonObject => ({
  name,
  ...(files
    ? {
        files: {
          audio: [...files.audio],
          document: files.document,
          ...(files.midi === undefined ? {} : { midi: files.midi }),
          ...(files.picture === undefined ? {} : { picture: files.picture }),
        },
      }
    : {}),
  report: report as unknown as JsonObject,
})

/** What each of its sounds is called, where there are several, and which of them its report is on. */
export const variationLines = ({ name, variations, report }: KeptWork): string[] =>
  variations > 1
    ? [
        `It has ${variations} variations, ${name}-1 to ${name}-${variations}. The figures here are of the first, and measure_audio measures another by its name.`,
        ...levelsSaid(report),
      ]
    : []

/** Where a work is, for the person it was made for. */
export function fileLines(files: WorkFiles | undefined): string[] {
  if (!files) return []
  const { audio, midi, picture } = files
  return [
    ...audio.slice(0, MOST_FILES).map((path) => `file: ${path}`),
    ...(audio.length > MOST_FILES
      ? [`and ${counted(audio.length - MOST_FILES, 'more file')} beside them`]
      : []),
    ...(midi === undefined ? [] : [`midi: ${midi}`]),
    ...(picture === undefined ? [] : [`picture: ${picture}`]),
  ]
}
