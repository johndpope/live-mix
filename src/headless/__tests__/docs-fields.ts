// A table of fields on a page, held to what reads them. Every cell is taken at
// its word and tried: `0 to 1` on both its ends and far past them, a value in
// code as it stands, a default against leaving the field out. What is not so
// comes back as sentences, so that a page is told of all of it at once.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type Issue, type IssueKind, issueLine } from '../issues'
import { listed } from '../names'
import { amount } from '../say'
import { codeIn, type PageTable, valueOf } from './docs-pages'

/** What came of a document: what was said of it, and what is made of it as a text. Nothing is where something is wrong. */
export interface Tried {
  readonly issues: readonly Issue[]
  readonly made: () => Promise<string | undefined>
}

/** What has to be known to try a field, where its row does not say it. */
export interface Way {
  /** What has to stand beside it to count for anything. */
  readonly beside?: JsonObject
  /** The ends of its range, where the page has a word for one of them. */
  readonly ends?: readonly [number, number]
  /** Numbers outside its range, where one that is far outside is something else. */
  readonly past?: readonly [number, number]
  /** How a number of its range is written. */
  readonly as?: (value: number) => JsonValue
  /** One of the things it holds. */
  readonly one?: JsonValue
  /** A value outside what it takes, where that is none anybody would guess. */
  readonly wrong?: JsonValue
  /** A value that makes something else than the one it has when it is left out. */
  readonly other?: JsonValue
}

/** A thing that a page has a table of. */
export interface Thing {
  /** The document in which it has these fields. */
  readonly within: (fields: JsonObject) => JsonObject
  /** Those it has while one of them is tried. Nothing is wrong with these. */
  readonly fields: JsonObject
  readonly read: (document: JsonObject) => Promise<Tried>
  readonly ways?: Readonly<Record<string, Way>>
  /** What can stand there as well and is on the page in another table. */
  readonly elsewhere?: readonly string[]
  /** Set where its table has examples: whoever writes one names them, and each can be a list of values. */
  readonly free?: boolean
}

const NOWHERE = 'zzzz'
const FAR = 1e10
const NUMBER = String.raw`(-?\d(?:[\d.,/]*\d)?)`
const RANGE = new RegExp(`${NUMBER} to ${NUMBER}`)
const MOST = new RegExp(`up to ${NUMBER}`)

/** A number as the pages write one: `4,000`, `1/16`. */
export const numberOf = (text: string): number => {
  const [top, under = 1] = text.replaceAll(',', '').split('/').map(Number)
  return top / under
}

const isWrong = ({ kind }: Issue): boolean => kind === 'wrong'
/** What a number is told that is outside its range: that it is, or that it was brought in. */
const OUTSIDE = /^is -?\d|was brought to/
const said = (issues: readonly Issue[]): string =>
  issues.length === 0 ? 'nothing' : issues.map(({ message }) => message).join('; ')

/** Everything a table says of a thing that is not so. */
export async function untrue({ rows }: PageTable, thing: Thing): Promise<string[]> {
  const fields = rows.map(([cell]) => codeIn(cell)[0])
  const found = thing.free ? [] : await leftOut(fields, thing)
  for (const row of rows) found.push(...(await untrueIn(row, thing)))
  return found
}

/** What can stand there and is in no table, by what is told of a field that nothing knows. */
async function leftOut(fields: readonly string[], thing: Thing): Promise<string[]> {
  const { issues } = await thing.read(thing.within({ ...thing.fields, [NOWHERE]: true }))
  const told = issues.find(({ path }) => path.endsWith(NOWHERE))?.message ?? ''
  const known = / here, where (.+) can stand$/.exec(told)?.[1].split(/, | and /)
  if (!known) return [`what can stand there is not told: ${said(issues)}`]
  const missing = known.filter((name) => ![...fields, ...(thing.elsewhere ?? [])].includes(name))
  return missing.length > 0 ? [`${listed(missing)} can stand there, and the table has none`] : []
}

/** What one row says that is not so. */
async function untrueIn(
  [cell, takes, left, outside]: readonly string[],
  thing: Thing,
): Promise<string[]> {
  const [field] = codeIn(cell)
  const way = thing.ways?.[field] ?? {}
  const beside: JsonObject = { ...thing.fields, ...way.beside }
  delete beside[field]
  const kind: IssueKind = outside === 'refused' ? 'wrong' : 'mended'
  const codes = codeIn(takes).map(valueOf)

  const found: string[] = []
  const claim = (holds: boolean, what: string): void => {
    if (!holds) found.push(`${field} ${what}`)
  }
  const tried = (fields: JsonObject): Promise<Tried> =>
    thing.read(thing.within({ ...beside, ...fields }))
  const without = await tried({})
  const before = new Set(without.issues.map(issueLine))
  /** What is said of this value, and is not when the field is left out. */
  const told = async (value: JsonValue): Promise<Issue[]> => {
    const { issues } = await tried({ [field]: value })
    return issues.filter((issue) => !before.has(issueLine(issue)))
  }

  const isThere = !(await told(true)).some(({ message }) =>
    message.startsWith(`there is no "${field}" here`),
  )
  claim(isThere, 'cannot stand there')
  for (const value of codes) {
    const issues = (await told(value)).filter(isWrong)
    claim(issues.length === 0, `does not take ${JSON.stringify(value)}: ${said(issues)}`)
  }

  const [, least, most] = RANGE.exec(takes) ?? []
  const ends = way.ends ?? (least === undefined ? undefined : [numberOf(least), numberOf(most)])
  if (ends) {
    const { past = [-FAR, FAR], as = (value) => value } = way
    const range = `from ${amount(ends[0])} to ${amount(ends[1])}`
    const isOutside = (issue: Issue): boolean =>
      issue.kind === kind && issue.message.includes(range) && OUTSIDE.test(issue.message)
    for (const [i, end] of ends.entries()) {
      const over = await told(as(past[i]))
      claim(over.some(isOutside), `is not "${outside}" at ${past[i]}, ${range}: ${said(over)}`)
      const within = await told(as(end))
      claim(!within.some(isOutside), `does not go as far as ${end}: ${said(within)}`)
    }
    const broken = await told(as(ends[0] + 0.5))
    const isWhole = broken.some(({ message }) => message.includes('a whole number'))
    claim(isWhole === takes.includes('a whole number'), `is whole or not: ${said(broken)}`)
    if (!way.as && !thing.free) {
      const several = await told([...ends])
      const takesSeveral = !several.some(isWrong)
      claim(takesSeveral === /move|list/.test(takes), `takes several or not: ${said(several)}`)
    }
  } else if (outside !== '') {
    const guesses = [true, NOWHERE].filter((value) =>
      value === true ? !codes.includes(true) : !takes.startsWith('text'),
    )
    for (const value of way.wrong === undefined ? guesses : [way.wrong]) {
      const issues = await told(value)
      const isOut = issues.some((issue) => issue.kind === kind)
      claim(isOut, `is not told of ${JSON.stringify(value)}, "${outside}": ${said(issues)}`)
    }
  }

  const count = MOST.exec(takes)?.[1]
  if (count !== undefined) {
    const { one = 'x' } = way
    const several = (length: number): JsonValue => {
      if (takes.startsWith('text, up to')) return 'x'.repeat(length)
      const all = Array.from({ length }, () => one)
      return takes.startsWith('names') ? { ...all } : all
    }
    const isTooMany = ({ message }: Issue): boolean =>
      message.includes(`has ${numberOf(count)} at most`) ||
      message.includes(`${numberOf(count)} is the most there can be`)
    const over = await told(several(numberOf(count) + 1))
    claim(over.filter(isWrong).some(isTooMany), `can hold more than ${count}: ${said(over)}`)
    const full = await told(several(numberOf(count)))
    claim(!full.some(isTooMany), `cannot hold ${count}: ${said(full)}`)
  }

  const isNeeded = without.issues.some(isWrong)
  claim(isNeeded === (left === 'needed'), `is needed or not: ${said(without.issues)}`)
  if (!isNeeded && /^`[^`]+`$/.test(left)) {
    const usual = valueOf(codeIn(left)[0])
    const made = await without.made()
    const isUsual = (await (await tried({ [field]: usual })).made()) === made
    claim(isUsual, `is not ${JSON.stringify(usual)} when it is left out`)
    const { other = otherThan(usual, ends, codes) } = way
    if (other !== undefined) {
      const counts = (await (await tried({ [field]: other })).made()) !== made
      claim(counts, `makes no difference at ${JSON.stringify(other)}, so its default is not held`)
    }
  }
  return found
}

/** Another value than the usual one, out of what the row says. None where it says no other. */
function otherThan(
  usual: JsonValue,
  ends: readonly number[] | undefined,
  codes: readonly JsonValue[],
): JsonValue | undefined {
  if (typeof usual === 'boolean') return !usual
  return [...(ends ?? []), ...codes].reverse().find((value) => value !== usual)
}
