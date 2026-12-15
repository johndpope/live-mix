// Walks through an XML text and builds nothing of it. A preset that holds a few
// thousand samples is fifty megabytes of text, and nearly all of it is of no
// use here. So each element is called out as it goes by, and what is looked for
// is gathered on the way.
//
// Whoever wrote the file wrote it for another program, and it can have been
// changed since. So nothing in it is believed: no document type is read, which
// could have a file open others or grow without end, and how deep its elements
// go has an end.

import { inWords } from '../decode/pcm'

/** What is called as a walk goes through a text. */
export interface XmlCalls {
  /**
   * An element begins. `said` is the value of one of its attributes, and answers
   * as long as this call goes on. A sentence that is given back ends the walk.
   */
  readonly begin: (
    name: string,
    said: (attribute: string) => string | undefined,
  ) => string | undefined
  readonly end: (name: string) => void
}

const DAMAGED =
  'What is written in it does not fit together: it was cut off or damaged. Copy it again.'
const TYPED = 'It begins with a document type, and no file that is read here has one.'
/** A rack inside of a rack lies four elements deeper. */
const DEEPEST = 500
const TOO_DEEP = `It goes more than ${DEEPEST} levels deep, and no file that is read here does.`

/**
 * Goes through a text from its start to its end, and says what is wrong with
 * it, or undefined. A text with no element in it is one with nothing to call.
 */
export function walkXml(text: string, { begin, end }: XmlCalls): string | undefined {
  const open: string[] = []
  let [from, to] = [0, 0]
  const said = (attribute: string): string | undefined => attributeIn(text, from, to, attribute)
  for (let at = text.indexOf('<'); at >= 0; at = text.indexOf('<', at)) {
    const after = passedOver(text, at)
    if (typeof after === 'string') return after
    if (after > at) {
      at = after
      continue
    }
    const isEnd = text[at + 1] === '/'
    from = nameEnd(text, at + (isEnd ? 2 : 1))
    to = tagEnd(text, from)
    const name = text.slice(at + (isEnd ? 2 : 1), from)
    if (to < 0 || name === '') return DAMAGED
    at = to + 1
    if (isEnd) {
      if (open.pop() !== name) return DAMAGED
      end(name)
      continue
    }
    if (open.length >= DEEPEST) return TOO_DEEP
    const wrong = begin(name, said)
    if (wrong !== undefined) return wrong
    if (text[to - 1] === '/') end(name)
    else open.push(name)
  }
  return open.length > 0 ? DAMAGED : undefined
}

/** What begins with these signs is no element, and ends with those. */
const ASIDE = [
  ['<!--', '-->'],
  ['<![CDATA[', ']]>'],
  ['<?', '?>'],
] as const

/** Where a text goes on behind what is no element, `at` itself for an element, or what is wrong with it. */
function passedOver(text: string, at: number): number | string {
  const [, close] = ASIDE.find(([open]) => text.startsWith(open, at)) ?? []
  if (close === undefined) return text[at + 1] === '!' ? TYPED : at
  const end = text.indexOf(close, at)
  return end < 0 ? DAMAGED : end + close.length
}

const isSpace = (code: number): boolean => code <= 32

/** Where the name that begins here ends. */
function nameEnd(text: string, at: number): number {
  let end = at
  while (end < text.length && !isSpace(text.charCodeAt(end)) && !'/>'.includes(text[end])) end += 1
  return end
}

/** Where a tag is closed. A value can have the sign for that in it. */
function tagEnd(text: string, at: number): number {
  let quote = ''
  for (let end = at; end < text.length; end += 1) {
    const sign = text[end]
    if (quote !== '') {
      if (sign === quote) quote = ''
    } else if (sign === '"' || sign === "'") quote = sign
    else if (sign === '>') return end
  }
  return -1
}

/** The value of an attribute that stands between two places of a text. */
function attributeIn(text: string, from: number, to: number, wanted: string): string | undefined {
  const next = (at: number, isIt: (sign: string) => boolean): number => {
    let found = at
    while (found < to && !isIt(text[found])) found += 1
    return found
  }
  const isSign = (sign: string): boolean => sign > ' '
  for (let at = next(from, isSign); at < to; at = next(at, isSign)) {
    const equals = next(at, (sign) => sign === '=')
    const open = next(equals + 1, isSign)
    const quote = text[open]
    if (open >= to || (quote !== '"' && quote !== "'")) return undefined
    const close = next(open + 1, (sign) => sign === quote)
    if (text.startsWith(wanted, at) && text.slice(at + wanted.length, equals).trim() === '') {
      return unescaped(text.slice(open + 1, close))
    }
    at = close + 1
  }
  return undefined
}

const ENTITIES: Readonly<Record<string, string>> = {
  ...{ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" },
}

/** No name and no number is longer than this, and to replace signs in what is would take seconds. */
const LONGEST_VALUE = 100_000

/** A value as it was before it was written into XML. What stands for nothing stays as it is. */
const unescaped = (value: string): string =>
  value.includes('&') && value.length <= LONGEST_VALUE
    ? value.replace(/&(?:(amp|lt|gt|quot|apos)|#(\d{1,7})|#x([\da-f]{1,6}));/gi, replacement)
    : ownText(value)

function replacement(written: string, name?: string, number?: string, hex?: string): string {
  if (name !== undefined) return ENTITIES[name] ?? written
  const code = number === undefined ? parseInt(hex ?? '', 16) : Number(number)
  const isSign = code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
  return isSign ? String.fromCodePoint(code) : written
}

/**
 * The same text with nothing behind it. What is cut out of a long text can keep
 * all of that in memory for as long as it is kept itself.
 */
const ownText = (text: string): string => ` ${text}`.slice(1)

// --- What is gathered on the way ------------------------------------------------------------

/**
 * What is looked for in an element, by the names of the elements in it: a value,
 * an element with more in it, or a list. A list is of elements with one name, or
 * of what one attribute of them says. Under `*` is a list of those by any name.
 *
 * A value stands on its element, or on one by the name of `Manual` inside of it
 * where a person can move it.
 */
export interface Shape {
  readonly [child: string]: keyof Values | Shape | readonly [Shape | string]
}

interface Values {
  text: string
  number: number
  truth: boolean
}

/** What was found of what was looked for. Everything in it can be missing. */
export type Found<S> = {
  /** What the element itself says, where it has others in it. */
  Value?: string
} & {
  -readonly [K in keyof S]?: K extends '*'
    ? ({ is: string } & Found<S[K]>)[]
    : S[K] extends keyof Values
      ? Values[S[K]]
      : S[K] extends readonly [infer Item]
        ? (Item extends string ? string : Found<Item>)[]
        : Found<S[K]>
}

/**
 * More than any file has, and few enough that one made to fill the memory does
 * not. The folders of a path are not counted: they take about as much room as
 * their text did, and older files have a dozen of them for each sample.
 */
const MOST_ITEMS = 100_000
const TOO_MANY = `It has more than ${inWords(MOST_ITEMS)} samples, chains and devices in it, and no file that is read here has so many.`

/** An element that is open and that something is looked for in. */
interface Looked {
  readonly shape: Shape
  readonly into: Record<string, unknown>
  /** What the value of its `Manual` is kept as. */
  readonly as?: string
}

/** Gathers what is looked for from an XML text, or says what is wrong with it. */
export function gather<S extends Shape>(
  text: string,
  shape: S,
): { readonly found: Found<S> } | { readonly wrong: string } {
  const found: Record<string, unknown> = {}
  const open: Looked[] = [{ shape, into: found }]
  /** How deep the walk is in what nobody looks for. */
  let aside = 0
  let items = 0
  const add = (into: Record<string, unknown>, name: string, item: unknown): void => {
    const list = (into[name] ??= []) as unknown[]
    list.push(item)
  }
  const wrong = walkXml(text, {
    begin: (name, said) => {
      const around = open[open.length - 1]
      const key = Object.hasOwn(around.shape, name) ? name : '*'
      if (aside > 0 || !Object.hasOwn(around.shape, key)) {
        aside += 1
        return undefined
      }
      const looked = around.shape[key]
      const { into, as = name } = around
      if (typeof looked === 'string') {
        const value = said('Value')
        if (value === undefined) open.push({ shape: { Manual: looked }, into, as })
        else {
          aside = 1
          into[as] = valueOf(looked, value)
        }
      } else if (Array.isArray(looked) && typeof looked[0] === 'string') {
        aside = 1
        const value = said(looked[0])
        if (value !== undefined) add(into, name, value)
      } else {
        const its: Record<string, unknown> = key === '*' ? { is: ownText(name) } : {}
        const isItem = key === '*' || Array.isArray(looked)
        if (isItem) {
          add(into, key, its)
          items += 1
        }
        const kept = isItem ? its : ((into[name] ??= its) as Record<string, unknown>)
        const value = said('Value')
        if (value !== undefined) kept.Value = value
        open.push({ shape: (Array.isArray(looked) ? looked[0] : looked) as Shape, into: kept })
      }
      return items > MOST_ITEMS ? TOO_MANY : undefined
    },
    end: () => {
      if (aside > 0) aside -= 1
      else open.pop()
    },
  })
  return wrong === undefined ? { found: found as Found<S> } : { wrong }
}

/** A value as what it is looked for as, or undefined where it is none such. */
function valueOf(kind: keyof Values, value: string): Values[keyof Values] | undefined {
  switch (kind) {
    case 'text':
      return value
    case 'number': {
      const number = value.trim() === '' ? NaN : Number(value)
      return Number.isFinite(number) ? number : undefined
    }
    case 'truth':
      return value === 'true' ? true : value === 'false' ? false : undefined
  }
}
