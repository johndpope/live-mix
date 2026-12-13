// How a message says what it read: the same words for a piece, a sound
// recipe, a bank and a text of notes.

/** What was read, in quotes and on one line, cut off where it is long. */
export function quoted(text: string): string {
  const line = text.slice(0, 200).trim().replace(/\s+/g, ' ')
  return JSON.stringify(line.length > 48 ? `${line.slice(0, 45)}...` : line)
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
