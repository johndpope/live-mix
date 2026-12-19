// A name cut into pieces where signs, digits and capitals say so, and each piece
// read as a note or a key where it can be one. A letter is as often a word, a
// label or a code, so what is read here comes with where it has to stand to count.

import { type SoundKey } from './types'
import { plain } from './words'

// --- Cutting a name into pieces ---------------------------------------------------------

/** What a piece was taken for. */
export type Use = 'word' | 'tempo' | 'key' | 'note' | 'velocity' | 'take'

export interface Piece {
  readonly text: string
  /** In small letters, without accents. */
  readonly low: string
  readonly number: number | null
  /** What stood before it. Empty when it was joined to the piece before. */
  readonly gap: string
  use: Use | null
}

// A letter with its sharp, a number, a run of capitals ("FX" of "FXRiser"), a
// word with or without a capital, and letters of scripts that have no capitals.
const PIECE =
  /[A-Ga-g]#|\d{2,3}\.\d{1,2}(?!\d)|\d+|\p{Lu}+(?!\p{Ll})|\p{Lu}?\p{Ll}+|[\p{L}\p{M}]+/gu
/** "Bassloop" is two words, and "bloop" is one. */
const JOINED_LOOP = /^(.{2,})(loops?)$/i

/** What stands between two things that are listed: "Snares & Claps", "Bass, Drums". The slash of "Snare/Clap" is kept as a colon in the name of a file. */
export const LISTED = /[&+,:\u2044\u2215\uFF0F]|_{3}/
/** And the words that do. */
export const ALSO = new Set(['and', 'n'])

/** The words, numbers and letters of a text, in order. */
export function piecesOf(text: string): Piece[] {
  const source = text.replaceAll('♯', '#').replaceAll('♭', 'b')
  const found: Piece[] = []
  let from = 0
  for (const match of source.matchAll(PIECE)) {
    const [whole] = match
    // No shorter word ends in "loop" and has another in front of it.
    const [, front, loop] = whole.length < 6 ? [] : (JOINED_LOOP.exec(whole) ?? [])
    const cut = front ? [front, loop] : [whole]
    cut.forEach((piece, i) => {
      const digits = /^\d/.test(piece)
      found.push({
        text: piece,
        low: digits ? piece : plain(piece),
        number: digits ? Number(piece) : null,
        gap: i === 0 ? source.slice(from, match.index) : '',
        use: null,
      })
    })
    from = match.index + whole.length
  }
  return found
}

/** The words and numbers of a text as they are compared with others: small letters, no accents. */
export function wordsOf(text: string): string[] {
  return piecesOf(text).map(({ low }) => low)
}

/** Where the last piece is for which `holds` is true, or -1. */
export function lastWhere(all: readonly Piece[], holds: (piece: Piece) => boolean): number {
  return all.reduce((last, piece, i) => (holds(piece) ? i : last), -1)
}

/** Marks pieces as taken, from the first to one past the last. */
export function use(all: readonly Piece[], from: number, to: number, as: Use): void {
  for (let i = from; i < to; i += 1) all[i].use = as
}

// --- Notes and keys -----------------------------------------------------------------------

const PITCH_CLASS: Readonly<Record<string, number>> = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 }
const SHIFT: Readonly<Record<string, number>> = { '': 0, '#': 1, s: 1, sharp: 1, b: -1, flat: -1 }
const MODES: ReadonlyMap<string, SoundKey['mode']> = new Map([
  ['m', 'minor'],
  ['min', 'minor'],
  ['minor', 'minor'],
  ['mnr', 'minor'],
  ['maj', 'major'],
  ['major', 'major'],
  ['mjr', 'major'],
])
const LETTER = /^([a-g])(#|b|s|sharp|flat)?(m|min|minor|mnr|maj|major|mjr)?$/
/** Whether a word is a key, or the mode of one: "Emin", "minor". */
export const isOfKey = (word: string): boolean => LETTER.test(word) || MODES.has(word)
/** Numbers written against a chord: Dm7, Gmaj9. */
const CHORD_NUMBERS = new Set(['6', '7', '9', '11', '13'])
/** How hard a note was played, as written in music: 1 for ppp to 8 for fff. */
export const DYNAMICS: ReadonlyMap<string, number> = new Map([
  ['ppp', 1],
  ['pp', 2],
  ['pianissimo', 2],
  ['p', 3],
  ['mp', 4],
  ['mezzo piano', 4],
  ['mf', 5],
  ['mezzo forte', 5],
  ['f', 6],
  ['forte', 6],
  ['ff', 7],
  ['fortissimo', 7],
  ['fff', 8],
])
/** What may be joined to the number of an octave: C4v2, C4rr1. `B2B` is no note. */
const AFTER_OCTAVE = new Set(['v', 'vel', 'velocity', 'rr', ...DYNAMICS.keys()])
/** What stands before a letter that is meant as a note or a key. */
export const KEY_FOLLOWS = new Set(['in', 'key', 'of', 'root'])
/** Words before a letter or a number that make it the label of a version. */
export const LABELS = new Set(
  (
    'part pt section side verse version ver var variation take tk mix type group set bank layer ' +
    'pattern kit vol volume no nr number track disc cd step chorus'
  ).split(' '),
)

/** The same words after a letter: "B Part", "A Side". A verse has its key before it as often. */
export const SECTIONS = new Set(['part', 'section', 'side'])

/** A piece read as a note or a key. */
export interface Letter {
  readonly pitchClass: number
  readonly mode: SoundKey['mode'] | null
  readonly midi: number | null
  readonly sure: number
  /**
   * Where it has to stand to count. A letter alone, `am` and `AM` are words
   * and labels as often as notes, and count at the end of a name, beside a
   * tempo or after "in". A small letter alone counts after "in" only.
   */
  readonly where: 'anywhere' | 'end' | 'asked'
  /** The piece after it. */
  readonly next: number
}

/**
 * The number of an octave after a letter: the 3 of C3, but not of C3PO. Makers
 * who count from C3 call the lowest keys of a piano A-1 to B-1, which is read
 * where `-` is not what the name puts between its words.
 */
function octaveAt(all: readonly Piece[], at: number): number | null {
  const digit = all[at + 1]
  if (digit?.number == null || digit.text.length !== 1) return null
  const after = all[at + 2]
  if (after?.gap === '' && !AFTER_OCTAVE.has(after.low)) return null
  if (digit.gap === '') return digit.number
  return digit.text === '1' && digit.gap === '-' && all[at].gap !== '-' ? -1 : null
}

/** What is written right behind the number of a chord, as in `G9sus4`. */
const CHORD_WORDS = new Set(['sus', 'add', 'dim', 'aug', ...MODES.keys()])

/** The note with its octave that is joined to other codes at a piece, the E1 of "1E1X04", or null. Only the sound can tell that it is one. */
export function codedNoteAt(
  all: readonly Piece[],
  at: number,
): { pitchClass: number; midi: number } | null {
  const [, name, sign] = /^([A-G])(#)?$/.exec(all[at].text) ?? []
  const digit = all[at + 1]
  if (!name || digit?.number == null || digit.gap !== '' || digit.text.length > 1) return null
  const after = all[at + 2]
  if (after?.gap === '' && CHORD_WORDS.has(after.low)) return null
  const midi = (digit.number + 1) * 12 + PITCH_CLASS[name.toLowerCase()] + (sign ? 1 : 0)
  return midi > 127 ? null : { pitchClass: midi % 12, midi }
}

/** Words for a chord. Beside one the 7 of "C7" is what the chord is called, and no octave far up. */
const CHORDS = new Set(['chord', 'chords', 'chrd', 'chrds'])
const SEVENTHS = new Set(['7', '9'])

/** Whether some pieces of a name say that it is of a chord. */
export const sayChord = (all: readonly Piece[]): boolean => all.some(({ low }) => CHORDS.has(low))

/** Whether the number behind a letter is that of a chord, as in "Chord C7" and in "E7#9". */
function isOfChord(all: readonly Piece[], at: number, isAmongChords: boolean): boolean {
  const number = all[at + 1]
  if (number?.gap !== '' || !SEVENTHS.has(number.text)) return false
  const after = all[at + 2]
  const isSigned = after?.number != null && after.gap.endsWith('#')
  const isFlat = after?.low === 'b' && all[at + 3]?.number != null && all[at + 3].gap === ''
  return isAmongChords || isSigned || isFlat || sayChord(all)
}

/**
 * The note or the key that begins at a piece, or null. `isAmongChords` is whether a folder says
 * that chords lie there.
 */
export function letterAt(all: readonly Piece[], at: number, isAmongChords = false): Letter | null {
  const piece = all[at]
  const match = LETTER.exec(piece.low)
  if (!match) return null
  const [, name, joinedSign = '', joinedMode = ''] = match
  // Nobody writes B sharp or E sharp with an s: BS6 and ES4 are codes.
  if (joinedSign === 's' && (name === 'b' || name === 'e')) return null
  // A letter with an accent begins with neither, and is no capital because of that.
  const capital = piece.text.startsWith(name.toUpperCase())
  const shouted = capital && /\p{Lu}/u.test(piece.text.slice(1))
  let sign = joinedSign
  let next = at + 1
  const read = (rest: Partial<Letter> & Pick<Letter, 'sure'>): Letter => ({
    pitchClass: (PITCH_CLASS[name] + SHIFT[sign] + 12) % 12,
    mode: null,
    midi: null,
    where: 'anywhere',
    next,
    ...rest,
  })
  const withMode = (mode: SoundKey['mode'], sure: number, where: Letter['where']): Letter => {
    if (all[next]?.gap === '' && CHORD_NUMBERS.has(all[next].text)) next += 1
    return read({ mode, sure, where, next })
  }

  const joined = MODES.get(joinedMode)
  if (joined) {
    if (joinedMode !== 'm') return withMode(joined, 0.92, 'anywhere')
    const before = all[at - 1]
    if (!capital || shouted) {
      // The AM of "10.32.11 AM" and of "6am" is the morning.
      const clock =
        before?.number != null &&
        (piece.gap === ''
          ? before.number <= 12
          : before.number < 60 && (before.gap + before.text).includes('.'))
      return clock ? null : withMode(joined, 0.6, 'end')
    }
    // "Am I" and "I Am" are English, and so is the "Em" of "LetEmWalk".
    const { text, gap } = piece
    const after = all[next]
    if (text === 'Am' && (before?.low === 'i' || after?.low === 'i')) return null
    const isInside = [before?.number, after?.number].every((number) => number === null)
    if ((text === 'Am' || text === 'Em') && isInside && gap === '' && after.gap === '') return null
    return withMode(joined, 0.88, 'anywhere')
  }

  // "a sharp snare" is no A sharp, and "a flat minor pad" is in A flat minor.
  const signWord = all[next]?.low
  if (sign === '' && (signWord === 'sharp' || signWord === 'flat')) {
    const article = piece.text === 'a' && !KEY_FOLLOWS.has(all[at - 1]?.low)
    if (!article || MODES.has(all[next + 1]?.low)) {
      sign = signWord
      next += 1
    }
  }
  const mode = MODES.get(all[next]?.low)
  // "In a minor key" is English.
  if (mode && !(piece.text === 'a' && all[next + 1]?.low === 'key')) {
    next += 1
    return withMode(mode, 0.92, 'anywhere')
  }

  // Joined to a number before it, or to a long one, a letter is part of a code: 3D, 7f3a9c4, B12.
  if (piece.gap === '' && all[at - 1]?.number != null) return null
  const octave = octaveAt(all, at)
  if (octave !== null && isOfChord(all, at, isAmongChords)) return null
  if (octave !== null) {
    // B#3 is C4 and Cb4 is B3: the sign goes over the edge of the octave.
    const midi = (octave + 1) * 12 + PITCH_CLASS[name] + SHIFT[sign]
    const sure = octave < 0 ? 0.55 : 0.9
    return read({ midi: midi >= 0 && midi <= 127 ? midi : null, sure, next: at + 2 })
  }
  const after = all[next]
  if (after?.gap === '' && after.number !== null) return null
  // "E-Guitar" and "G-House" are words, where `-` is not what the name puts between its words.
  if (after?.gap === '-' && after.number === null && piece.gap !== '-') return null
  if (sign === '') return read({ sure: 0.45, where: capital ? 'end' : 'asked' })
  // `Fs`, `bb` and `AB` are a sharp and a flat only with something after them, or after "in".
  if (joinedSign === 'b' && !capital) return read({ sure: 0.45, where: 'asked' })
  if (joinedSign === 's' || (joinedSign === 'b' && shouted)) return null
  return read({ sure: 0.65 })
}
