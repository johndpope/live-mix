// What people call things, and what the bank calls them. Whoever asks for "a
// fiddle" or "a door bell" has not seen a list of the bank, and the bank has
// neither word. A row here says which of its words are meant.
//
// A row is what is said, and after it what is looked for:
//
//   fiddle, violin = solo strings, solo bow ~ viola ! plucked (strings)
//
// `=` the same thing by the words the bank has for it, every word of one of
// them in what is found; `*` is anything of the family. `~` what is nearest to
// it, where the bank has nothing closer. `!` words of something else that has
// the same name. Families beside the one a row is listed under stand in
// brackets. A thing is always found by what was said too, so that does not
// have to be repeated. What stands first is the nearest. A phrase in two rows
// can be either, and `?` before a row says that it seldom is this one.
//
// Some words began as somebody's number or name, and have become what people
// call a sound: "808" is a long sub bass, "909" the drums of a club, "reese" a
// bass that beats against itself, a "hang drum" a steel pan that is played by
// hand, "vhs" a worn video tape. They are read as such words. No product is
// meant by them, and none is named here.

import { HEARD } from './synonyms-effects'
import { PLAYED } from './synonyms-music'
import { type CatalogueFamily } from './types'

/** The rows of every family. */
export const THINGS: Readonly<Record<CatalogueFamily, string>> = { ...PLAYED, ...HEARD }
