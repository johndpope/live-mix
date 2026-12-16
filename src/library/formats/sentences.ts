// What came out of a file or a name, as a sentence about it can have it: short,
// and no more of it than a person reads.

import { cleaned, quoted } from '../words'

/** A text that came out of a file or a name, short enough for a sentence. */
export const short = (text: string): string => cleaned(text, 80)

/** The first of some texts, and how many more there are. */
export const listed = (all: readonly string[], most: number): string =>
  all.length > most
    ? `${all.slice(0, most).join(', ')} and ${all.length - most} more`
    : all.join(', ')

/** The first of some names that a file gives, each in quotation marks. */
export const namesListed = (names: readonly string[], most: number): string =>
  listed(
    names.map((name) => quoted(short(name))),
    most,
  )
