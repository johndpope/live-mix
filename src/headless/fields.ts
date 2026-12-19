// A document read field by field. A piece, a sound recipe and a game's bank
// are all maps a model wrote, and the same mistakes come up in each: a key
// nothing knows, a number in quotes, a level far outside its range. They are
// read here, so that each mistake is told in the same words wherever it is
// made, and so that all of them are told at once.

import { type Issue, type IssueKind } from './issues'
import { isName, listed, NAME_RULE, nearestNames, sameName } from './names'
import { amount, quotedName, shown } from './say'

/** What was made of a document, and what there is to say about it. Null when nothing could be made of it. */
export interface Checked<T> {
  readonly value: T
  readonly issues: readonly Issue[]
}

/** A map as JSON gives it. */
export type Fields = Readonly<Record<string, unknown>>

/** Whether a value is such a map: an object, and no list. */
export const isMap = (value: unknown): value is Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** What a number may be. */
export interface NumberRule {
  /** What it is, for a message: `a tempo in beats per minute`. */
  readonly what: string
  readonly least: number
  readonly most: number
  readonly whole?: boolean
  /**
   * A value outside is brought to the nearest end and said, where it is only
   * too much of something. Left out, it is wrong: a guess would change what
   * was meant.
   */
  readonly bring?: boolean
  /** What to write for what is meant by a value under the least one, as a sentence with no stop. */
  readonly under?: string
}

/** The place of a key in a document: `parts.bass`, and `form[2]` for a place in a list. */
export function inside(path: string, key: string | number): string {
  if (typeof key === 'number') return `${path}[${key}]`
  return path === '' ? key : `${path}.${key}`
}

/** How many maps and lists may lie in one another. The deepest that a document has are a dozen. */
export const DEEPEST = 100

/**
 * Where more of them do, as far as five steps lead there. What reads a document goes into each of
 * them by itself, and with thousands in one another it would run out of room.
 */
export function tooDeepAt(value: unknown, path = '', depth = 0): string | undefined {
  if (typeof value !== 'object' || value === null) return undefined
  if (depth === DEEPEST) return path
  for (const [key, held] of Object.entries(value)) {
    const place = depth < 5 ? inside(path, Array.isArray(value) ? Number(key) : key) : path
    const found = tooDeepAt(held, place, depth + 1)
    if (found !== undefined) return found
  }
  return undefined
}

/** The most that one document is told of what is wrong in it, of what was mended, and of what is as usual. */
export const MOST_ISSUES = 60

/** The names that are near to a word, or how they are found. */
export type Near = readonly string[] | (() => readonly string[])

/**
 * An issue as a reader gathers it. What is near to a word can be looked for
 * once it is told: a document can hold thousands of wrong words, and that
 * would take longer than all the rest.
 */
export interface Finding extends Omit<Issue, 'near'> {
  readonly near?: Near
  /** The end of its message where nothing is near: what there is instead. */
  readonly none?: string
  /** How many issues it stands for, where they are counted and not told. */
  readonly more?: number
}

function told({ near = [], none = '', more: _, ...issue }: Finding): Issue {
  const names = typeof near === 'function' ? near() : near
  return names.length > 0 ? { ...issue, near: names } : { ...issue, message: issue.message + none }
}

/**
 * Reads fields and gathers what there is to say. Each reader gives the value,
 * or nothing when the field is left out or could not be read, which it has
 * then said: whoever reads on can go on with what the field usually is.
 */
export class FieldReader {
  private readonly kept: Readonly<Record<IssueKind, Finding[]>> = { wrong: [], mended: [] }
  /** How many are told, and how many there were beyond those. What is as usual is counted by itself: there is a lot of it, and it takes no room from the rest. */
  private readonly count: Record<IssueKind | 'usual', number> = { wrong: 0, mended: 0, usual: 0 }
  private readonly left: Record<IssueKind | 'usual', number> = { wrong: 0, mended: 0, usual: 0 }

  /** What was found, what is wrong first and each kind in the order it was met. */
  get issues(): readonly Issue[] {
    return this.findings.map(told)
  }

  /** The same for another reader, which takes it over with `add`. */
  get findings(): readonly Finding[] {
    const { wrong, mended, usual } = this.left
    const rest = (kind: IssueKind, more: number, of = ''): Finding[] =>
      more > 0 ? [{ kind, path: '', message: `and ${more} more${of}`, more }] : []
    return [
      ...[...this.kept.wrong, ...rest('wrong', wrong)],
      ...[...this.kept.mended, ...rest('mended', mended)],
      ...rest('mended', usual, ' that repeat').map((its) => ({ ...its, usual: true as const })),
    ]
  }

  /** Whether something is wrong, so that the document cannot be used. */
  get stopped(): boolean {
    return this.kept.wrong.length > 0
  }

  /** `none` is the end of the message where nothing is near. */
  wrong(path: string, message: string, near?: Near, none?: string): void {
    this.add({ kind: 'wrong', path, message, near, none })
  }

  mended(path: string, message: string): void {
    this.add({ kind: 'mended', path, message })
  }

  /** Takes over what another reader had to say. */
  add(...findings: readonly Finding[]): void {
    for (const finding of findings) {
      const of = finding.usual ? 'usual' : finding.kind
      if (finding.more === undefined && this.count[of] < MOST_ISSUES) {
        this.count[of] += 1
        this.kept[finding.kind].push(finding)
      } else this.left[of] += finding.more ?? 1
    }
  }

  /** A map. `what` says what stands there: `a part`. */
  map(value: unknown, path: string, what: string): Fields | undefined {
    if (value === undefined) return undefined
    if (isMap(value)) return value
    this.wrong(path, `is ${shown(value)}, where ${what} is meant, written as an object`)
    return undefined
  }

  /** Says which keys of a map nothing here knows. `belongs` says of one that has another place where that is. */
  only(
    map: Fields,
    path: string,
    known: readonly string[],
    belongs?: (key: string) => string | undefined,
  ): void {
    const there = `, where ${listed(known)} can stand`
    for (const key of Object.keys(map)) {
      if (known.includes(key)) continue
      const elsewhere = belongs?.(key)
      if (elsewhere !== undefined) {
        this.wrong(inside(path, key), elsewhere)
        continue
      }
      const near = () => nearestNames(key, known)
      this.wrong(inside(path, key), `there is no ${quotedName(key)} here`, near, there)
    }
  }

  /** The entries of a map whose keys are names the writer chose. Those that are no name are said and left out. */
  named(map: Fields, path: string, what: string, most: number): [string, unknown][] {
    const entries = Object.entries(map)
    if (entries.length > most) {
      this.wrong(path, `holds ${entries.length} of them, and ${most} is the most there can be`)
      return []
    }
    return entries.filter(([name]) => {
      if (isName(name)) return true
      this.wrong(path, `${quotedName(name)} cannot name ${what}: ${NAME_RULE}`)
      return false
    })
  }

  /** A text. */
  text(value: unknown, path: string, what: string, most = 200): string | undefined {
    if (value === undefined) return undefined
    if (typeof value !== 'string') {
      this.wrong(path, `is ${shown(value)}, where ${what} is meant`)
      return undefined
    }
    if (value.length <= most) return value
    this.wrong(path, `is ${value.length} characters long, and ${what} has ${most} at most`)
    return undefined
  }

  /** A number, which is read from a text as well. */
  number(value: unknown, path: string, rule: NumberRule): number | undefined {
    if (value === undefined) return undefined
    const read = typeof value === 'string' && value.trim() !== '' ? Number(value) : value
    if (typeof read !== 'number' || !Number.isFinite(read)) {
      this.wrong(path, `is ${shown(value)}, where ${rule.what} is meant, ${range(rule)}`)
      return undefined
    }
    if (rule.whole && !Number.isInteger(read)) {
      this.wrong(path, `is ${amount(read)}, where ${rule.what} is meant, a whole number`)
      return undefined
    }
    if (read < rule.least || read > rule.most) {
      if (!rule.bring) {
        this.wrong(path, `is ${amount(read)}, and ${rule.what} goes ${range(rule)}`)
        return undefined
      }
      const near = Math.min(rule.most, Math.max(rule.least, read))
      const instead = read < rule.least && rule.under !== undefined ? `. ${rule.under}` : ''
      this.mended(
        path,
        `${rule.what} goes ${range(rule)}: ${amount(read)} was brought to ${amount(near)}${instead}`,
      )
      return near
    }
    return read
  }

  /** Yes or no. */
  flag(value: unknown, path: string): boolean | undefined {
    if (value === undefined) return undefined
    if (value === true || value === 'true') return true
    if (value === false || value === 'false') return false
    this.wrong(path, `is ${shown(value)}, where true or false is meant`)
    return undefined
  }

  /** One of the words there are, however it is spelled in capitals and signs. */
  word<Word extends string>(
    value: unknown,
    path: string,
    what: string,
    words: readonly Word[],
  ): Word | undefined {
    if (value === undefined) return undefined
    const text = typeof value === 'string' ? value : undefined
    const found =
      text === undefined
        ? undefined
        : (words.find((word) => word === text) ?? sameName(text, words))
    if (found !== undefined) return found
    this.wrong(
      path,
      `${shown(value)} is not ${what}`,
      () => (text === undefined ? [] : nearestNames(text, words)),
      `, which is one of ${listed(words, 'or')}`,
    )
    return undefined
  }

  /** A list. One thing alone is read as a list of it. */
  list(value: unknown, path: string, what: string, most: number): readonly unknown[] | undefined {
    if (value === undefined) return undefined
    const list: readonly unknown[] = Array.isArray(value) ? value : [value]
    if (list.length <= most) return list
    this.wrong(path, `holds ${list.length} ${what}, and ${most} is the most there can be`)
    return undefined
  }
}

function range({ least, most }: NumberRule): string {
  return `from ${amount(least)} to ${amount(most)}`
}

/**
 * The names in a map of a document that are none of those that were `read`.
 * What stands there and could not be read has been told of. That it is not
 * there would be told of it as well, wherever its name is used.
 */
export function unreadIn(written: unknown, read: Iterable<string>): ReadonlySet<string> {
  const names = new Set(isMap(written) ? Object.keys(written) : [])
  for (const name of read) names.delete(name)
  return names
}

/** Up to here a share over 1 was meant as a little more than all there is. */
const A_LITTLE_OVER = 2

/**
 * What a share over 1 was meant as, and how that is told. One like 40 is in
 * percent. Nobody writes so little as 1.2 in percent: whoever asks for that
 * wants more than there is, and gets all of it.
 */
export function shareOver(asked: number): { readonly share: number; readonly said: string } {
  const [written, percent] = [amount(asked), asked / 100]
  if (Math.abs(asked) > A_LITTLE_OVER) {
    return { share: percent, said: `${written} was read as ${written} percent` }
  }
  const share = Math.sign(asked)
  const said = `${written} was brought to ${share}, and ${written} percent is written ${amount(percent)}`
  return { share, said }
}
