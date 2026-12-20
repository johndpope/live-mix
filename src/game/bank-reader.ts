// What every part of a bank is read with: levels, marks of dials, files, and
// names that have to be there. A bank may come from a stranger. So it is
// looked over once before anything in it is read, and what a mistyped name was
// meant to be, the one question here that takes long to answer, is asked only
// so often.

import { FieldReader, type Fields, inside, type NumberRule } from '../headless/fields'
import { isName, listed, nearestNames, REFUSED_KEYS } from '../headless/names'
import { amount, quoted, quotedName, shown } from '../headless/say'
import { type BankFile, type SoundSource, type When } from './types'

// --- The whole of it ----------------------------------------------------------------

/** No place in a bank is deeper. What a note says is at eight, and a piece brings some ten more. */
const MOST_DEEP = 32
/** Objects, lists, texts and numbers in all: about ten megabytes of JSON. */
const MOST_VALUES = 1_000_000
/** Characters in a key. Names have fewer. */
const LONGEST_KEY = 100
/** Characters in a text, which can be the notes of a whole section. */
const LONGEST_TEXT = 50_000

/**
 * Says what no bank can hold: a key that reaches into every object of the
 * program, and more of anything than there can be. Nothing is to be read of a
 * bank with any of it.
 */
export function lookOver(value: unknown, reader: FieldReader): void {
  const way: (string | number)[] = []
  let left = MOST_VALUES

  const wrong = (message: string): void => {
    const path = way.reduce<string>((so, key) => inside(so, key), '')
    reader.wrong(path, message)
  }

  const enter = (key: string | number, one: unknown): void => {
    way.push(key)
    if (typeof key === 'string' && REFUSED_KEYS.includes(key)) wrong('is a key no document can use')
    else look(one)
    way.pop()
  }

  const look = (one: unknown): void => {
    left -= 1
    if (typeof one === 'string' && one.length > LONGEST_TEXT) {
      wrong(`is ${one.length} characters long, and no text in a bank has more than ${LONGEST_TEXT}`)
    }
    if (typeof one !== 'object' || one === null) return
    if (way.length === MOST_DEEP) {
      wrong('lies deeper than anything in a bank does')
      return
    }
    if (Array.isArray(one)) {
      for (let index = 0; index < one.length && left >= 0; index += 1) enter(index, one[index])
      return
    }
    for (const key of Object.keys(one)) {
      if (left < 0) return
      if (key.length <= LONGEST_KEY) enter(key, (one as Fields)[key])
      else wrong(`has a key ${key.length} characters long, which begins ${quoted(key)}`)
    }
  }

  look(value)
  if (left < 0) reader.wrong('', `holds more than ${MOST_VALUES} values, and no bank has so many`)
}

// --- Its fields ---------------------------------------------------------------------

/**
 * How many names are held against mistyped ones in all. Past it a mistake is
 * told without its nearest.
 */
const MOST_COMPARED = 10_000

/** What a level in a bank can be. */
export const LEVEL = { what: 'a level in dB', least: -60, most: 24, bring: true }
const MARK = { what: 'a mark on a dial', least: 0, most: 1 }

/** Reads one thing of a bank. The last it is told is the name the thing stands under. */
export type Read<Thing> = (
  value: unknown,
  path: string,
  reader: BankReader,
  name: string,
) => Thing | undefined

/** The reader every document of the package has, with what a bank needs beside it. */
export class BankReader extends FieldReader {
  private compared = 0

  constructor(
    /** The names of the bank's dials, those among them whose value could not be read. */
    readonly dials: ReadonlySet<string>,
    /** The names of its sounds, in the same way. */
    readonly sounds: ReadonlySet<string>,
  ) {
    super()
  }

  /**
   * The fields of one thing, where `known` are all that can be written of it.
   * Those that are `baked` can stand there too. A bake writes them, so nobody who
   * mistyped another is told of them. `belongs` says of one that has another place
   * where that is.
   */
  open(
    value: unknown,
    path: string,
    what: string,
    known: readonly string[],
    baked: readonly string[] = [],
    belongs?: (key: string) => string | undefined,
  ): Fields | undefined {
    const map = this.map(value, path, what)
    if (map) this.only(unbaked(map, baked), path, known, belongs)
    return map
  }

  override only(
    map: Fields,
    path: string,
    known: readonly string[],
    belongs?: (key: string) => string | undefined,
  ): void {
    for (const key of Object.keys(map)) {
      if (known.includes(key)) continue
      // One key at a time: a map can hold ever so many that nothing knows.
      if (this.mayCompare(known.length)) super.only({ [key]: null }, path, known, belongs)
      else this.wrong(inside(path, key), `there is no ${quotedName(key)} here`)
    }
  }

  /** Whether `name` is one of `names`, which is said where it is not. */
  there(name: string, path: string, what: string, names: ReadonlySet<string>): boolean {
    if (names.has(name)) return true
    const near = this.mayCompare(names.size) ? nearestNames(name, names, 3, true) : []
    const none = names.size === 0 ? ', and no other either' : ''
    this.wrong(path, `there is no ${what} ${quotedName(name)}${none}`, near)
    return false
  }

  private mayCompare(count: number): boolean {
    this.compared += count
    return this.compared <= MOST_COMPARED
  }

  /** Says of something that cannot be left out that it is. */
  need(value: unknown, path: string, what: string): void {
    if (value === undefined) this.wrong(path, `is missing: ${what}`)
  }

  /**
   * Says of a thing that there is nothing to it: neither one of `works` to make
   * it from, nor what a bake `made`, of which an empty list is none.
   */
  needOne(map: Fields, path: string, works: readonly string[], made: string): void {
    const baked = map[made]
    const bare = baked === undefined || (Array.isArray(baked) && baked.length === 0)
    if (!bare || works.some((work) => map[work] !== undefined)) return
    const one = works.map((work) => `a ${quoted(work)}`)
    this.wrong(
      path,
      `has nothing to play: it needs ${listed(one, 'or')}, or ${quoted(made)} once it is baked`,
    )
  }

  /** Numbers by name, those of them that are there and could be read. */
  numbers<Key extends string>(
    map: Fields,
    path: string,
    rules: Readonly<Record<Key, NumberRule>>,
  ): Partial<Record<Key, number>> {
    const read: Partial<Record<Key, number>> = {}
    for (const key of Object.keys(rules) as Key[]) {
      const value = this.number(map[key], inside(path, key), rules[key])
      if (value !== undefined) read[key] = value
    }
    return read
  }

  /** Numbers by name, none of which can be left out. Nothing when one of them could not be read. */
  allNumbers<Key extends string>(
    map: Fields,
    path: string,
    rules: Readonly<Record<Key, NumberRule>>,
  ): Record<Key, number> | undefined {
    const read = this.numbers(map, path, rules)
    const keys = Object.keys(rules) as Key[]
    for (const key of keys) this.need(map[key], inside(path, key), rules[key].what)
    return keys.every((key) => read[key] !== undefined) ? (read as Record<Key, number>) : undefined
  }

  /** A level in dB. */
  level(value: unknown, path: string, rule: Partial<NumberRule> = {}): number | undefined {
    return this.number(value, path, { ...LEVEL, ...rule })
  }

  /** The least and the most of something. `such` is one that would be right: `[8, 30]`. */
  span(value: unknown, path: string, rule: NumberRule, such: string): [number, number] | undefined {
    if (value === undefined) return undefined
    if (!Array.isArray(value) || value.length !== 2) {
      this.wrong(path, `is ${shown(value)}, where the least and the most are meant, as in ${such}`)
      return undefined
    }
    const least = this.number(value[0], inside(path, 0), rule)
    const most = this.number(value[1], inside(path, 1), rule)
    if (least === undefined || most === undefined) return undefined
    if (least <= most) return [least, most]
    this.wrong(
      path,
      `goes from ${amount(least)} to ${amount(most)}, and the least has to come first`,
    )
    return undefined
  }

  /** When something is wanted. Nothing when one of its marks could not be read. */
  when(value: unknown, path: string): When | undefined {
    const map = this.map(value, path, 'a mark for each dial')
    if (!map) return undefined
    const when: When = {}
    let whole = true
    for (const [dial, mark] of Object.entries(map)) {
      const place = inside(path, dial)
      if (!this.there(dial, place, 'dial', this.dials)) {
        whole = false
        continue
      }
      const read = Array.isArray(mark)
        ? this.span(mark, place, MARK, '[0.2, 0.6]')
        : this.number(mark, place, MARK)
      if (read === undefined) whole = false
      else when[dial] = read
    }
    return whole ? when : undefined
  }

  /** Things by name, those of them that could be read. `what` is one of them: `a sound`. */
  things<Thing>(
    value: unknown,
    path: string,
    what: string,
    most: number,
    read: Read<Thing>,
  ): Record<string, Thing> | undefined {
    const map = this.map(value, path, `${what} under each name`)
    if (!map) return undefined
    const things: Record<string, Thing> = {}
    for (const [name, one] of this.named(map, path, what, most)) {
      const thing = read(one, inside(path, name), this, name)
      if (thing !== undefined) things[name] = thing
    }
    return things
  }
}

/** A map without what a bake writes in it. */
export const unbaked = (map: Fields, baked: readonly string[]): Fields =>
  Object.fromEntries(Object.entries(map).filter(([key]) => !baked.includes(key)))

/** Whether `value` is an object, and no list. */
export function isMap(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/**
 * The names there are in a map, those of things that cannot be read as well: to
 * call on one is no second mistake.
 */
export function namesIn(value: unknown): ReadonlySet<string> {
  return new Set(Object.keys(isMap(value) ? value : {}).filter(isName))
}

/** `fields` without those that were left out, so that a good bank is read as it was written. */
export function given<Thing extends object>(fields: Thing): Thing {
  const all = Object.entries(fields) as [string, unknown][]
  return Object.fromEntries(all.filter(([, value]) => value !== undefined)) as Thing
}

/**
 * A list, or nothing where it is empty: whoever plays a bank then has only to
 * ask whether there are files, and not whether there is one among them.
 */
export function filled<Thing>(list: Thing[] | undefined): Thing[] | undefined {
  return list !== undefined && list.length > 0 ? list : undefined
}

/** Whether something was written that could not be read. */
export function unread(written: unknown, read: unknown): boolean {
  return written !== undefined && read === undefined
}

// --- Files and what they are made from ----------------------------------------------

const PATH = `the path of a file inside the bank's own folder`

/**
 * A path from the folder the bank is in. It has to stay in there: whoever
 * plays a bank fetches what it names, whoever bakes one reads it from disk,
 * and a stranger's bank is not to choose what else that could be.
 */
export function readPath(value: unknown, path: string, reader: FieldReader): string | undefined {
  const url = reader.text(value, path, PATH, 500)
  if (url === undefined || staysInside(url)) return url
  reader.wrong(path, `is ${quoted(url)}, where ${PATH} is meant, as in "sounds/door.wav"`)
  return undefined
}

function staysInside(url: string): boolean {
  // Where a path is read as an address, spaces around it and line ends in it are left out, %2e is
  // a dot, and what follows ? or # is no part of it. Many a server reads %2f and %5c as slashes.
  if (url.trim() !== url || !/^[^/\\:?#\p{Cc}][^\\:?#\p{Cc}]*$/u.test(url)) return false
  const steps = url.replace(/%2e/gi, '.').split(/\/|%2f|%5c/i)
  return !steps.includes('..')
}

const FILE = {
  start: { what: 'the first frame of the sound', least: 0, most: 1e9, whole: true },
  frames: { what: 'the number of frames the sound has', least: 1, most: 1e9, whole: true },
  sampleRate: { what: 'the rate its frames are counted at', least: 3000, most: 768_000 },
}

/** A file of a bank that was baked. */
export const readFile: Read<BankFile> = (value, path, reader) => {
  const map = reader.open(value, path, 'a file', ['url', ...Object.keys(FILE), 'made'])
  if (!map) return undefined
  reader.need(map.url, inside(path, 'url'), PATH)
  const url = readPath(map.url, inside(path, 'url'), reader)
  const place = reader.allNumbers(map, path, FILE)
  const made = reader.text(map.made, inside(path, 'made'), 'a hash of what it was made from')
  return url === undefined || !place ? undefined : given({ url, ...place, made })
}

/** The most sounds one name can stand for. */
const MOST_VARIATIONS = 32

/** The files of one thing, those of them that could be read. There is one at least, or nothing. */
export function readFiles(
  value: unknown,
  path: string,
  reader: BankReader,
): BankFile[] | undefined {
  const list = reader.list(value, path, 'files', MOST_VARIATIONS)
  return filled(list?.flatMap((one, index) => readFile(one, inside(path, index), reader, '') ?? []))
}

/**
 * What is made elsewhere, by its name or as the whole document of it, which its
 * own reader reads.
 */
export function readWork(
  value: unknown,
  path: string,
  what: string,
  reader: FieldReader,
): string | Record<string, unknown> | undefined {
  return isMap(value) ? value : reader.text(value, path, what, 500)
}

/** The fields of a `SoundSource`, which several things of a bank are. */
export const SOURCE = ['sound', 'variations'] as const
/** What a bake makes of it. */
export const FILES = ['files'] as const

/** What `map`, a sound or a bed or a sting, is made from and what a bake made of it. */
export function readSource(map: Fields, path: string, reader: BankReader): SoundSource {
  return {
    sound: readWork(map.sound, inside(path, 'sound'), 'the name of a sound or a recipe', reader),
    variations: reader.number(map.variations, inside(path, 'variations'), {
      what: 'how many variations there are',
      least: 1,
      most: MOST_VARIATIONS,
      whole: true,
      bring: true,
    }),
    files: readFiles(map.files, inside(path, 'files'), reader),
  }
}

/**
 * Whether anything of a thing could be read that can be heard: something to
 * make it from, or what a bake made.
 */
export function canBeHeard(...sources: readonly unknown[]): boolean {
  return sources.some((source) => source !== undefined)
}
