// What is wrong with a document and what was mended in it, as the lines of an
// answer. A list that is cut must not hide what matters. So what is said of
// several parts or bars is one line, what the music is without or has
// otherwise comes first, how something was read comes after it, and what only
// comes again until its section is full is one line at the end.

import { type Issue, issueLine, type Repeats } from '../issues'
import { listed } from '../names'

/** So many lines there are at most, and so many places are named in one of them. */
const WRONG = { lines: 24, places: 24 }
const MENDED = { lines: 12, places: 4 }
/** So many sections are named with what repeats in them. */
const MOST_SECTIONS = 8

/** What says how something was read, and not that anything is heard otherwise than it was written. */
const HOW_IT_WAS_READ = /\b(?:was|were) read as\b|\bis kept as what it stands for\b/
/** `sections.A.play.kick.steps` is the kick of A, and `sections.A.chords` its chords. */
const IN_A_SECTION = /^sections\.(.+?)\.(?:play\.(.+?)|(chords))(?:\.(?:steps|notes|cut))?$/

/** Each of them once: what is said of a change is often said of the whole that it comes to as well. */
export const onceEach = (issues: readonly Issue[]): Issue[] => [
  ...new Map(issues.map((issue) => [`${issue.kind} ${issueLine(issue)}`, issue])).values(),
]

/** What is wrong, in the order it was found in, each at its place. Only a list that would be cut tells what is the same once. */
export function wrongLines(issues: readonly Issue[]): string[] {
  const wrong = issues.filter(({ kind }) => kind === 'wrong')
  return wrong.length > WRONG.lines
    ? listOf(wrong, WRONG)
    : wrong.map((issue) => `- ${issueLine(issue)}`)
}

/** What was filled in or mended, with a line before it and an empty one after it. */
export function mendedLines(issues: readonly Issue[]): string[] {
  const mended = issues.filter(({ kind }) => kind === 'mended')
  if (mended.length === 0) return []
  const matters = mended.filter((issue) => !issue.usual)
  const isRead = ({ message }: Issue): boolean => HOW_IT_WAS_READ.test(message)
  const inOrder = [...matters.filter((issue) => !isRead(issue)), ...matters.filter(isRead)]
  const usual = mended.filter((issue) => issue.usual)
  return ['filled in or mended:', ...listOf(inOrder, MENDED), ...repeatLines(usual), '']
}

/** Issues as lines, those that say the same as one, and how many more there are. */
function listOf(issues: readonly Issue[], most: { lines: number; places: number }): string[] {
  const alike = new Map<string, Issue[]>()
  for (const issue of issues) {
    const said = issueLine({ ...issue, path: '', bar: undefined })
    alike.set(said, [...(alike.get(said) ?? []), issue])
  }
  const all = [...alike.values()]
  const more = all.slice(most.lines).flat().length
  return [
    ...all.slice(0, most.lines).map((its) => `- ${sameSaid(its, most.places)}`),
    ...(more > 0 ? [`- and ${more} more`] : []),
  ]
}

/** `parts.a.level and parts.b.level: is loud`, or with bars `sections.A.play.keys, bars 2 and 4; sections.B.play.keys, bar 1: …`. */
function sameSaid(alike: readonly Issue[], most: number): string {
  if (alike.length === 1) return issueLine(alike[0])
  const shown = alike.length > most + 1 ? alike.slice(0, most) : alike
  const more = alike.length > shown.length ? [`${alike.length - shown.length} more`] : []
  const paths = [...new Set(shown.map(({ path }) => path))]
  const barsOf = (path: string): string[] =>
    shown.flatMap((issue) =>
      issue.path === path && issue.bar !== undefined ? [String(issue.bar)] : [],
    )
  const withBars = (path: string, bars: readonly string[]): string =>
    bars.length === 0 ? path : `${path}, ${bars.length > 1 ? 'bars' : 'bar'} ${listed(bars)}`
  const places =
    paths.length === 1
      ? withBars(paths[0], [...barsOf(paths[0]), ...more])
      : shown.some(({ bar }) => bar !== undefined)
        ? [...paths.map((path) => withBars(path, barsOf(path))), ...more].join('; ')
        : listed([...paths, ...more])
  return issueLine({ ...alike[0], path: places, bar: undefined })
}

/** What is as usual. One of it is told as it is, and more of it section by section, with the bars that each part has of its own. */
function repeatLines(usual: readonly Issue[]): string[] {
  const all = usual.map((issue) => ({ issue, its: repeatingIn(issue) }))
  const repeating = all.flatMap(({ its }) => its ?? [])
  if (repeating.length < 2) return listOf(usual, MENDED)
  const sections = [...new Set(repeating.map(({ section }) => section))].map((section) => {
    const here = repeating.filter((each) => each.section === section)
    const parts = [...new Set(here.map(({ part }) => part))].map((part) => {
      const own = here.filter((each) => each.part === part)
      // Which rows of a part are meant is told only where some of them are longer than others.
      const bars = own.length === 1 ? own[0].bars : listed(own.map((each) => each.bars + each.what))
      return `${part} ${bars}`
    })
    return `in ${section} (${here[0].of} bars) ${parts.join(', ')}`
  })
  const more = sections.length - MOST_SECTIONS
  const told =
    more > 1 ? [...sections.slice(0, MOST_SECTIONS), `in ${more} more sections`] : sections
  return [
    `- what is shorter than its section repeats to fill it, with this many bars of its own: ${told.join('; ')}`,
    ...listOf(
      all.flatMap(({ issue, its }) => (its ? [] : [issue])),
      MENDED,
    ),
  ]
}

/** What an issue says to repeat, and where. Nothing where it is of no part of a section. */
function repeatingIn({
  path,
  repeats,
}: Issue): (Required<Repeats> & { section: string; part: string }) | undefined {
  const [, section, part, chords] = IN_A_SECTION.exec(path) ?? []
  return repeats && section !== undefined
    ? { what: '', ...repeats, section, part: part ?? chords }
    : undefined
}
