// A document read field by field. A piece, a sound recipe and a game's bank
// are all maps a model wrote, and the same mistakes come up in each: a key
// nothing knows, a number in quotes, a level far outside its range. They are
// read here, so that each mistake is told in the same words wherever it is
// made, and so that all of them are told at once.

import { type Issue, type IssueKind } from './issues'
import { isName, listed, NAME_RULE, nearestNames, plainName } from './names'
import { amount, quoted, shown } from './say'

/** What was made of a document, and what there is to say about it. Null when nothing could be made of it. */
export interface Checked<T> {
  readonly value: T
  readonly issues: readonly Issue[]
}

/** A map as JSON gives it. */
export type Fields = Readonly<Record<string, unknown>>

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
}

/** The place of a key in a document: `parts.bass`, and `form[2]` for a place in a list. */
export function inside(path: string, key: string | number): string {
  if (typeof key === 'number') return `${path}[${key}]`
  return path === '' ? key : `${path}.${key}`
}

/** The most that one document is told of what is wrong in it, and of what was mended. */
const MOST_ISSUES = 60

/**
 * Reads fields and gathers what there is to say. Each reader gives the value,
 * or nothing when the field is left out or could not be read, which it has
 * then said: whoever reads on can go on with what the field usually is.
 */
export class FieldReader {
  private readonly found: Readonly<Record<IssueKind, Issue[]>> = { wrong: [], mended: [] }
  /** How many there were beyond those that are told. */
  private readonly left: Record<IssueKind, number> = { wrong: 0, mended: 0 }

  /** What was found, what is wrong first and each kind in the order it was met. */
  get issues(): readonly Issue[] {
    return (['wrong', 'mended'] as const).flatMap((kind) => [
      ...this.found[kind],
      ...(this.left[kind] > 0 ? [{ kind, path: '', message: `and ${this.left[kind]} more` }] : []),
    ])
  }

  /** Whether something is wrong, so that the document cannot be used. */
  get stopped(): boolean {
    return this.found.wrong.length > 0
  }

  wrong(path: string, message: string, near: readonly string[] = []): void {
    this.add({ kind: 'wrong', path, message, ...(near.length > 0 ? { near } : {}) })
  }

  mended(path: string, message: string): void {
    this.add({ kind: 'mended', path, message })
  }

  /** Takes over what another reader had to say. */
  add(...issues: readonly Issue[]): void {
    for (const issue of issues) {
      const found = this.found[issue.kind]
      if (found.length < MOST_ISSUES) found.push(issue)
      else this.left[issue.kind] += 1
    }
  }

  /** A map. `what` says what stands there: `a part`. */
  map(value: unknown, path: string, what: string): Fields | undefined {
    if (value === undefined) return undefined
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value as Fields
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
    for (const key of Object.keys(map)) {
      if (known.includes(key)) continue
      const elsewhere = belongs?.(key)
      if (elsewhere !== undefined) {
        this.wrong(inside(path, key), elsewhere)
        continue
      }
      const near = nearestNames(key, known)
      this.wrong(
        inside(path, key),
        `there is no ${quoted(key)} here${near.length > 0 ? '' : `, where ${listed(known)} can stand`}`,
        near,
      )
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
      this.wrong(path, `${quoted(name)} cannot name ${what}: ${NAME_RULE}`)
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
      this.mended(
        path,
        `${rule.what} goes ${range(rule)}: ${amount(read)} was brought to ${amount(near)}`,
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
    const found =
      typeof value === 'string'
        ? (words.find((word) => word === value) ??
          words.find((word) => plainName(word) === plainName(value)))
        : undefined
    if (found !== undefined) return found
    const near = typeof value === 'string' ? nearestNames(value, words) : []
    this.wrong(
      path,
      `${shown(value)} is not ${what}${near.length > 0 ? '' : `, which is one of ${listed(words, 'or')}`}`,
      near,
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
