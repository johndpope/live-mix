// How a message says what it read: the same words for a piece, a sound
// recipe, a bank and a text of notes.

/** Where there is nothing but these, each of them is a sign by itself. */
const PLAIN = /^[ -~]*$/
let signs: Intl.Segmenter | undefined

/** A text up to this many characters, cut off between two signs: one that is read as one can be several characters. */
export function cutAt(text: string, most: number): string {
  if (text.length <= most) return text
  // Whether a sign ends somewhere is told by what stands right behind that, in two characters at the most.
  const looked = text.slice(0, most + 2)
  if (PLAIN.test(looked)) return text.slice(0, most)
  signs ??= new Intl.Segmenter(undefined, { granularity: 'grapheme' })
  let end = 0
  for (const { index, segment } of signs.segment(looked)) {
    if (index + segment.length > most) break
    end = index + segment.length
  }
  return text.slice(0, end)
}

/** How long a text is between its quotes, where a quotation mark in it is written as two signs. */
export const lengthQuoted = (text: string): number => JSON.stringify(text).length - 2

/**
 * A link of any kind but to a file here, and what in it can open what it leads
 * to: a password before the name of the computer, and what stands behind its
 * question mark or its #, which often is a signature.
 */
const LINK = /\b((?!file:)[a-z][a-z\d+.-]+:\/\/)([^\s/?#@]*@)?([^\s?#]*)(?:([?#])\S+)?/gi

/** The same link without that. */
const openLink = (_: string, start: string, who = '', where: string, sign = ''): string =>
  `${start}${who && '...@'}${where}${sign && `${sign}...`}`

/** What was read, in quotes and on one line, cut off where it is long. A link in it has nothing in it that opens it. */
export function quoted(text: string): string {
  const line = cutAt(text, 200).trim().replace(/\s+/g, ' ').replace(LINK, openLink)
  return JSON.stringify(line.length > 48 ? `${cutAt(line, 45)}...` : line)
}

/** The same with room for this many characters, and cut off behind a whole word. */
export function quotedUpTo(text: string, most: number): string {
  const line = text.trim().replace(/\s+/g, ' ')
  if (lengthQuoted(line) <= most) return JSON.stringify(line)
  let [fits, room] = [0, most]
  for (const sign of line) {
    room -= lengthQuoted(sign)
    if (room < 0) break
    fits += sign.length
  }
  const cut = cutAt(line, fits)
  const end = line[cut.length] === ' ' ? cut.length : cut.lastIndexOf(' ')
  // There are languages that set no space between their words.
  return JSON.stringify(`${end > 0 ? cut.slice(0, end) : cut}...`)
}

/** A name in quotes. A space at an end of it is left there to be seen: it can be all that is wrong with it. */
export function quotedName(name: string): string {
  return name === name.trim() || name.length > 48 ? quoted(name) : JSON.stringify(name)
}

/** What is told apart by its id, with what it is called beside that. */
export const idAndName = ({ id, name }: { readonly id: string; readonly name: string }): string =>
  `${id} (${quoted(name)})`

/** How many more there are than were told, as the last line of a list. `what` is one of them, where that has to be said. */
export const tailOf = (more: number, what?: string): string[] => {
  const which = what === undefined ? '' : ` ${what}${more === 1 ? '' : 's'}`
  return more > 0 ? [`- and ${more} more${which}`] : []
}

/** A value that stands where another should, as a message names it. */
export function shown(value: unknown): string {
  if (typeof value === 'string') return quoted(value)
  if (Array.isArray(value)) return `a list of ${value.length}`
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  if (value === null) return 'null'
  return value === undefined ? 'nothing' : 'an object'
}

/**
 * A number as a message says it: six decimals at most. With fewer, what is
 * refused for a hair would be said to hold just what fits, and a limit
 * written as it was said would be refused again.
 */
export function amount(value: number): string {
  return String(Number(value.toFixed(6)))
}

/** A count with its word: `1 bar`, `2 bars`, `0.5 beats`. */
export function counted(count: number, what: string): string {
  const said = amount(count)
  return `${said} ${what}${said === '1' ? '' : 's'}`
}

/** A size as a person says it: `12 KB`, `1.4 MB`. */
export const sizeSaid = (bytes: number): string =>
  bytes < 2 ** 20 ? `${Math.ceil(bytes / 2 ** 10)} KB` : `${(bytes / 2 ** 20).toFixed(1)} MB`

/** What went wrong, in the words of the error. What is thrown need not be one. */
export const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)
