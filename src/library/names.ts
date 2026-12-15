// What a path says of the sound in it. People name their samples for what they
// are, each in a style of their own: `Kick_Deep_01`, `DUSTY_hat-loop_92bpm`,
// `Pad Warm Am 120`, a folder called Snares. The name is cut where signs, digits
// and capitals say so, each piece is looked up in a table of words or read as a
// note, a key or a tempo, and what is left becomes tags.
//
// A name is text a stranger wrote. It is cut to length and looked at, and that
// is all that is done with it.
//
// The number of an octave is read with C4 as middle C. Some makers count from
// C3, and no name says which, so the pitch heard settles it (./judge.ts).

import { SOUND_FAMILIES, type SoundFamily, type SoundGroup, type SoundKey } from './types'
import { cleaned, longestFrom, meaningOf, meaningOfCode, plain, type WordMeaning } from './words'

/** Something a name says, and how sure it is that it says that, 0 to 1. */
export interface Named<T> {
  readonly value: T
  readonly sure: number
}

/** A note in a name: with the number of an octave, or the letter alone. */
export interface NamedNote {
  /** 0 for C to 11 for B. */
  readonly pitchClass: number
  /** As a MIDI note with C4 at 60, when the name numbers the octave. */
  readonly midi: number | null
}

/** What a path says. What it says nothing of is null. */
export interface NamedFacts {
  /** The file's own name without its ending, to show. */
  readonly name: string
  readonly family: Named<SoundFamily> | null
  /** The group alone, where the name says "drums" and not which. */
  readonly group: SoundGroup | null
  /** True for a loop, false for a one-shot. */
  readonly loop: Named<boolean> | null
  readonly note: Named<NamedNote> | null
  readonly key: Named<SoundKey> | null
  readonly tempo: Named<number> | null
  /**
   * How hard it was played, as the name counts it: the number of a layer, a
   * velocity, or 1 for ppp to 8 for fff. It puts the files of one set in order.
   */
  readonly velocity: Named<number> | null
  readonly take: Named<number> | null
  /** The words left over, the file's own before its folders'. */
  readonly tags: readonly string[]
  /** The file's name with its note, its velocity and its take out: what the files of one instrument share. */
  readonly base: string
  /** The same without a number that may count the files, or be the note again. */
  readonly bare: string
}

/** What a person asks for, read as a name is. */
export interface SearchWords {
  /** The families asked for, the one that is meant most first, each with the words that named it. */
  readonly families: readonly { family: SoundFamily; weight: number; word: string }[]
  readonly group: SoundGroup | null
  readonly loop: boolean | null
  readonly note: NamedNote | null
  readonly key: SoundKey | null
  readonly tempo: number | null
  /** Words to look for in names and tags. */
  readonly words: readonly string[]
}

const LONGEST_NAME = 120
const LONGEST_PART = 200
const LONGEST_TAG = 24
const MOST_TAGS = 24

/** What a word in the file's name counts for, then in its folder, then in the one above, and no farther than these. */
const PLACE_WEIGHT = [1, 0.75, 0.4, 0.3, 0.25, 0.2, 0.15]
/** The same for how sure it is. */
const PLACE_SURE = [1, 0.92, 0.8, 0.7, 0.6, 0.5, 0.45]

const ENDING =
  /\.(?:wav|wave|bwf|w64|rf64|aif|aiff|aifc|flac|sfz|dspreset|mp3|ogg|opus|m4a|aac|caf|wma)$/i

// --- Cutting a name into pieces ---------------------------------------------------------

type Use = 'word' | 'tempo' | 'key' | 'note' | 'velocity' | 'take'

interface Piece {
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

function piecesOf(text: string): Piece[] {
  const source = text.replaceAll('♯', '#').replaceAll('♭', 'b')
  const found: Piece[] = []
  let from = 0
  for (const match of source.matchAll(PIECE)) {
    const [whole] = match
    const [, front, loop] = JOINED_LOOP.exec(whole) ?? []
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
function lastWhere(all: readonly Piece[], holds: (piece: Piece) => boolean): number {
  return all.reduce((last, piece, i) => (holds(piece) ? i : last), -1)
}

function use(all: readonly Piece[], from: number, to: number, as: Use): void {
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
/** Numbers written against a chord: Dm7, Gmaj9. */
const CHORD_NUMBERS = new Set(['6', '7', '9', '11', '13'])
const DYNAMICS: ReadonlyMap<string, number> = new Map([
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
const KEY_FOLLOWS = new Set(['in', 'key', 'of', 'root'])
/** Words before a letter or a number that make it the label of a version. */
const LABELS = new Set(
  (
    'part pt section side verse version ver var variation take tk mix type group set bank layer ' +
    'pattern kit vol volume no nr number track disc cd step chorus'
  ).split(' '),
)

interface Letter {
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

function letterAt(all: readonly Piece[], at: number): Letter | null {
  const piece = all[at]
  const match = LETTER.exec(piece.low)
  if (!match) return null
  const [, name, joinedSign = '', joinedMode = ''] = match
  const capital = !piece.text.startsWith(name)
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
    // "Am I" and "I Am" are English.
    if (before?.low === 'i' || all[next]?.low === 'i') return null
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
  if (octave !== null) {
    // B#3 is C4 and Cb4 is B3: the sign goes over the edge of the octave.
    const midi = (octave + 1) * 12 + PITCH_CLASS[name] + SHIFT[sign]
    const sure = octave < 0 ? 0.55 : 0.9
    return read({ midi: midi >= 0 && midi <= 127 ? midi : null, sure, next: at + 2 })
  }
  if (all[next]?.gap === '' && all[next].number !== null) return null
  if (sign === '') return read({ sure: 0.45, where: capital ? 'end' : 'asked' })
  // `Fs`, `bb` and `AB` are a sharp and a flat only with something after them, or after "in".
  if (joinedSign === 'b' && !capital) return read({ sure: 0.45, where: 'asked' })
  if (joinedSign === 's' || (joinedSign === 'b' && shouted)) return null
  return read({ sure: 0.65 })
}

// --- One part of a path -------------------------------------------------------------------

interface Part {
  readonly pieces: readonly Piece[]
  readonly families: { meaning: WordMeaning; word: string; at: number }[]
  readonly tags: { word: string; at: number }[]
  /** Letters that are a note or a key only where the rest of the name lets them be. */
  readonly letters: { letter: Letter; at: number }[]
  group: SoundGroup | null
  loop: Named<boolean> | null
  key: Named<SoundKey> | null
  note: Named<NamedNote> | null
  tempo: Named<number> | null
  velocity: Named<number> | null
  take: Named<number> | null
}

/** What makes the number before it no tempo: 96k, 24 bit, 90's. */
const UNITS = new Set('k khz hz bit bits rpm db ms s sec secs bar bars'.split(' '))

function surer<T>(a: Named<T> | null, b: Named<T> | null): Named<T> | null {
  if (!a || !b) return a ?? b
  return b.sure >= a.sure ? b : a
}

/** A part of a path, or a request, with everything read that needs no other part. */
function readPart(text: string, asked = false): Part {
  const part: Part = {
    pieces: piecesOf(text),
    families: [],
    tags: [],
    letters: [],
    group: null,
    loop: null,
    key: null,
    note: null,
    tempo: null,
    velocity: null,
    take: null,
  }
  readTempo(part)
  readLetters(part)
  if (!asked) readLayers(part)
  readPhrases(part)
  return part
}

/** Whether a number can be a tempo. A number that nothing says is one has to be from 60 to 200. */
const isTempo = (number: number | null | undefined, least = 60, most = 200): number is number =>
  number != null && number >= least && number <= most

/** A number with `bpm` by it. With one on each side, as in `24 BPM 120`, the usual one of the two. */
function readTempo(part: Part): void {
  const all = part.pieces
  const beside = (at: number) => [at - 1, at + 1].filter((i) => isTempo(all[i]?.number, 20, 400))
  const at = all.findIndex(({ low }, i) => low === 'bpm' && beside(i).length > 0)
  if (at < 0) return
  const sides = beside(at)
  const from = sides.find((i) => isTempo(all[i].number)) ?? sides[0]
  part.tempo = { value: all[from].number ?? 0, sure: 0.95 }
  use(all, Math.min(at, from), Math.max(at, from) + 1, 'tempo')
}

function readLetters(part: Part): void {
  const all = part.pieces
  for (let i = 0; i < all.length; i += 1) {
    const letter = all[i].use ? null : letterAt(all, i)
    if (!letter) continue
    if (letter.where === 'anywhere') {
      takeLetter(part, letter, i, letter.sure)
      i = letter.next - 1
    } else {
      part.letters.push({ letter, at: i })
    }
  }
}

function takeLetter(part: Part, letter: Letter, at: number, sure: number): void {
  const { pitchClass, midi, mode } = letter
  if (mode === null) part.note = surer(part.note, { value: { pitchClass, midi }, sure })
  else part.key = surer(part.key, { value: { root: pitchClass, mode }, sure })
  use(part.pieces, at, letter.next, mode === null ? 'note' : 'key')
}

/** Nobody records more layers or takes than this, so a higher number is a velocity. */
const LAYERS = 16

/**
 * Whether the word "piano" is how softly a note was played, as it is in
 * `flute_A4_05_piano`: another instrument stands before it, and between the two
 * the note or a count.
 */
function isSoftly(all: readonly Piece[], at: number): boolean {
  if (all[at].low !== 'piano') return false
  const other = all.findIndex(({ low }) => (meaningOf(low)?.family ?? 'piano') !== 'piano')
  return other >= 0 && all.slice(other + 1, at).some(({ number }) => number !== null && number < 60)
}

/** How hard it was played and which take it is: v2, vel100, pp, rr3, take 2. */
function readLayers(part: Part): void {
  const all = part.pieces
  const numbered = part.note?.value.midi != null
  all.forEach((piece, i) => {
    if (piece.use) return
    const { low } = piece
    const next = all[i + 1]
    const number = next?.use === null ? next.number : null
    const two = DYNAMICS.get(`${low} ${next?.low}`)
    const dynamic = two ?? DYNAMICS.get(isSoftly(all, i) ? 'p' : low)
    if (number !== null && (low === 'v' || low === 'vel' || low === 'velocity')) {
      part.velocity = { value: number, sure: 0.9 }
      use(all, i, i + 2, 'velocity')
    } else if (number !== null && (low === 'rr' || low === 'take' || low === 'tk')) {
      part.take = { value: number, sure: 0.9 }
      use(all, i, i + 2, 'take')
    } else if (dynamic !== undefined && (low.length > 1 || numbered)) {
      part.velocity = { value: dynamic, sure: 0.9 }
      use(all, i, two ? i + 2 : i + 1, 'velocity')
    }
  })
}

/** What the phrase of the table that begins at a piece says, or the piece alone. */
function phraseAt(all: readonly Piece[], at: number): { meaning: WordMeaning; end: number } | null {
  const { text, low } = all[at]
  let phrase = low
  for (let end = at + 1; end < Math.min(all.length, at + longestFrom(low)); end += 1) {
    phrase += ` ${all[end].low}`
    const meaning = meaningOf(phrase)
    if (meaning) return { meaning, end: end + 1 }
  }
  const meaning = meaningOfCode(text) ?? meaningOf(low)
  return meaning ? { meaning, end: at + 1 } : null
}

const REFUSALS = new Set(['no', 'not', 'without', 'less'])
/** What can stand between one of those and the word it refuses: "without much sub". */
const PASSED_OVER = new Set(
  'a an the any be have want too so very really quite that like as much many lot of'.split(' '),
)

/** Where the word is that a "no" or a "not" refuses, or -1. */
function refusedAt(all: readonly Piece[], at: number): number {
  if (!REFUSALS.has(all[at].low)) return -1
  let found = at + 1
  while (PASSED_OVER.has(all[found]?.low)) found += 1
  // "No 5" is a number, and `Without You Vocal` is a vocal.
  return all[found]?.number === null && !meaningOf(all[found].low)?.nothing ? found : -1
}

function readPhrases(part: Part): void {
  const all = part.pieces
  const words = (from: number, to: number) =>
    all
      .slice(from, to)
      .map((piece) => piece.low)
      .join(' ')
  all.forEach(({ low, number, use: used }, i) => {
    if (used) return
    const refused = refusedAt(all, i)
    if (refused > 0) {
      // "Drum Loop No Kick" is not a kick, and says so to whoever looks for one without.
      const end = phraseAt(all, refused)?.end ?? refused + 1
      part.tags.push({ word: `no ${words(refused, end)}`, at: i })
      use(all, i, end, 'word')
      return
    }
    const found = phraseAt(all, i)
    if (!found) {
      // One letter is a label, but in a script where one sign is a word.
      const isWord = number === null && (low.length > 1 || /\p{Lo}/u.test(low))
      if (isWord) part.tags.push({ word: low, at: i })
      return
    }
    const { meaning, end } = found
    // A word that says nothing stays open: "a" can be the note at the end.
    if (meaning.nothing) return
    if (meaning.family) part.families.push({ meaning, word: words(i, end), at: i })
    else if (meaning.tag) part.tags.push({ word: meaning.tag, at: i })
    if (meaning.group) part.group = meaning.group
    if (meaning.loop) {
      const { value, sure } = meaning.loop
      // "Loops & One Shots" says neither.
      const both = part.loop?.sure === sure && part.loop.value !== value
      part.loop = both ? null : surer(part.loop, meaning.loop)
    }
    use(all, i, end, 'word')
  })
}

// --- Letters and numbers that need the rest of the name -------------------------------------

/** Drums with no pitch to speak of: a letter by one tells two of them apart. */
const NO_PITCH = new Set<SoundFamily>(['snare', 'clap', 'rim', 'hat', 'cymbal', 'shaker'])

/**
 * Whether the "a" after "in" or "of" is that of "in a hallway", and not the note
 * of "in A" or `In A (Wet)`.
 */
function isArticle(all: readonly Piece[], at: number): boolean {
  const { text, low, gap } = all[at]
  const before = all[at - 1]
  if (low !== 'a' || (before.low !== 'in' && before.low !== 'of')) return false
  if ((before.text === before.low) !== (text === low) || all[at + 1]?.gap !== gap) return false
  let next = at + 1
  while (all[next]?.number != null && !looksLikeTempo(all, next)) next += 1
  return all[next]?.number === null && all[next].use !== 'tempo'
}

/** Takes the letters that stand where a note or a key would. */
function settleLetters(part: Part, family: SoundFamily | undefined): void {
  if (family && NO_PITCH.has(family)) return
  const all = part.pieces
  const last = lastWhere(
    all,
    ({ number, use: used }) => number === null && used !== 'velocity' && used !== 'take',
  )
  for (const { letter, at } of part.letters) {
    const before = all[at - 1]
    const asked = KEY_FOLLOWS.has(before?.low) && !isArticle(all, at)
    const beside = before?.use === 'tempo' || all[letter.next]?.use === 'tempo'
    if (all[at].use || (!asked && (letter.where === 'asked' || LABELS.has(before?.low)))) continue
    if (!asked && !beside && letter.next - 1 !== last) continue
    takeLetter(part, letter, at, asked || beside ? 0.6 : letter.sure)
  }
}

/** Whether a number can be a tempo, by itself and by what is beside it: not 01, Part 80 or 90s. */
function looksLikeTempo(all: readonly Piece[], at: number): boolean {
  const { text, number } = all[at]
  const after = all[at + 1]
  return (
    isTempo(number) &&
    !text.startsWith('0') &&
    // `strings_group_100_Em` is played by a group, at 100 in E minor.
    (!LABELS.has(all[at - 1]?.low) || after?.use === 'key') &&
    !UNITS.has(after?.low)
  )
}

/** How sure a number is to be a tempo in the name of a loop, or beside a key. */
const WRITTEN = 0.8

/** A number alone is a tempo when it can be one and something else speaks for it. */
function settleTempo(part: Part, loopAround: boolean): void {
  if (part.tempo) return
  const all = part.pieces
  const letter = part.note !== null && part.note.value.midi === null
  const spoken = part.loop?.value === true || part.key
  const sure = spoken ? WRITTEN : loopAround ? 0.6 : letter ? 0.5 : 0
  if (sure === 0) return
  const at = all.findIndex(({ use: used }, i) => !used && looksLikeTempo(all, i))
  if (at < 0) return
  part.tempo = { value: all[at].number ?? 0, sure }
  all[at].use = 'tempo'
}

/** A number after a note counts its takes, `Cello A2 1`, or is how hard it was played, `Cello A2 100`. */
function settleTake(part: Part): void {
  if (!part.note) return
  const all = part.pieces
  const note = lastWhere(all, (piece) => piece.use === 'note')
  const at = all.findIndex((piece, i) => i > note && piece.number !== null && !piece.use)
  const number = all[at]?.number
  if (number == null || number > 127) return
  const hard = number > LAYERS
  if (hard ? part.velocity : part.take) return
  if (hard) part.velocity = { value: number, sure: 0.6 }
  else part.take = { value: number, sure: 0.6 }
  all[at].use = hard ? 'velocity' : 'take'
}

// --- The whole path -------------------------------------------------------------------------

interface Candidate {
  readonly family: SoundFamily
  readonly rank: number
  readonly sure: number
  /** The word to keep when another family is believed, or when it says more than the family. */
  readonly tag: string | undefined
  readonly part: number
  readonly at: number
}

/** Every family named, the one believed first: the most particular, then the nearest, then the later. */
function candidates(parts: readonly Part[]): Candidate[] {
  // A file that says "drums" lets its folders say no more than which.
  const { group } = parts[0]
  const all = parts.flatMap((part, index) =>
    part.families.flatMap(({ meaning: { family, weight = 1, tag }, at }) => {
      if (!family) return []
      if (index > 0 && group && (SOUND_FAMILIES[family] === 'drums') !== (group === 'drums')) {
        return []
      }
      const sure = 0.92 * Math.pow(weight, 0.7) * PLACE_SURE[index]
      return [{ family, rank: weight * PLACE_WEIGHT[index], sure, tag, part: index, at }]
    }),
  )
  return all.sort((a, b) => b.rank - a.rank || b.at - a.at)
}

function rounded(sure: number): number {
  return Math.round(sure * 100) / 100
}

/** What the nearest part that says something says. */
function nearest<T>(
  parts: readonly Part[],
  read: (part: Part) => Named<T> | null,
): Named<T> | null {
  for (const [i, part] of parts.entries()) {
    const found = read(part)
    if (found) return { value: found.value, sure: rounded(found.sure * PLACE_SURE[i]) }
  }
  return null
}

/**
 * What the path of a sound says of it. `path` is relative to the folder the
 * person named, with `/` between its parts. The file's own name counts for
 * more than its folder, and a nearer folder for more than a farther one.
 */
export function readName(path: string): NamedFacts {
  const texts = path.split('/').filter((text) => text.trim() !== '')
  const own = cleaned(texts.pop() ?? '', LONGEST_PART)
    .replace(ENDING, '')
    .trim()
  const near = texts.slice(1 - PLACE_WEIGHT.length).reverse()
  const file = readPart(own)
  const parts = [file, ...near.map((text) => readPart(cleaned(text, LONGEST_PART)))]

  // A pack of single drums is called a drum kit, and none of them is one.
  const named = candidates(parts).filter(({ family }) => family !== 'kit')
  const best = named.at(0)
  const loop = nearest(parts, (part) => part.loop)
  const looping = loop?.value === true
  settleTempo(file, looping)
  settleLetters(file, best?.family)
  // A letter that was taken for a key speaks for a number beside it in turn.
  settleTempo(file, looping)
  settleTake(file)
  for (const part of parts.slice(1)) settleTempo(part, looping && part.pieces.length === 1)

  const tempo = nearest(parts, (part) => part.tempo)
  const group = parts.find((part) => part.group !== null)?.group ?? null
  const beat =
    group === 'drums' && (looping || tempo) ? { value: 'beat' as const, sure: 0.8 } : null
  const family = best ? { value: best.family, sure: rounded(best.sure) } : beat
  // The key of a kit is not the key of its hats.
  const drums = (family ? SOUND_FAMILIES[family.value] : group) === 'drums'
  // A folder of drum loops often holds the single drums they were made of, with no tempo to
  // their names. It only guesses then, and how the sound ends has to tell.
  const guessed =
    looping && !file.loop && drums && family?.value !== 'beat' && (tempo?.sure ?? 0) < WRITTEN
  return {
    name: cleaned(own, LONGEST_NAME) || 'unnamed',
    family,
    group: family ? null : group,
    loop: loop && guessed ? { ...loop, sure: rounded(loop.sure / 2) } : loop,
    note: nearest([file], (part) => part.note),
    key: nearest(drums ? [file] : parts, (part) => part.key),
    tempo,
    velocity: file.velocity,
    take: file.take,
    tags: tagsOf(parts, named).slice(0, MOST_TAGS),
    base: sharedOf(file, false),
    bare: sharedOf(file, true),
  }
}

/** The words of a path that were not used up: kinds of the family, families that were not believed, and the rest. */
function tagsOf(parts: readonly Part[], named: readonly Candidate[]): string[] {
  const best = named.at(0)
  const all = parts.flatMap((part, index) => {
    // That `eb` is a note is found out after the words were read.
    const words = part.tags.filter(({ at }) => part.pieces[at].use !== 'note')
    for (const { family, tag, part: from, at } of named) {
      if (from !== index || (index > 0 && from !== best?.part)) continue
      const word = tag ?? (family === best?.family ? undefined : family)
      if (word !== undefined) words.push({ word, at })
    }
    return words.sort((a, b) => a.at - b.at).map(({ word }) => word.slice(0, LONGEST_TAG))
  })
  return [...new Set(all)]
}

/** The name without what tells the files of one instrument apart. */
function sharedOf({ pieces: all, note }: Part, bare: boolean): string {
  const midi = note?.value.midi
  let shared = ''
  all.forEach(({ text, number, gap, use: used }, i) => {
    // The `060` of `060_C4` is the note again, and is an octave off it where octaves are counted from C3 or C5.
    const again = number !== null && midi != null && [-12, 0, 12].includes(number - midi)
    const loose = bare && number !== null && used === null && (i === 0 || again)
    const out = used === 'note' || used === 'velocity' || used === 'take' || loose
    if ((out || gap !== '') && shared !== '' && !shared.endsWith(' ')) shared += ' '
    if (!out) shared += text
  })
  return shared.trim()
}

/**
 * What several names of one sound say together, for copies of it in several
 * places: each fact from the name that is surest of it, the first on a tie.
 */
export function mergeNames(all: readonly [NamedFacts, ...NamedFacts[]]): NamedFacts {
  return all.reduce((merged, next) => ({
    ...merged,
    family: surer(next.family, merged.family),
    group: merged.group ?? next.group,
    loop: surer(next.loop, merged.loop),
    note: surer(next.note, merged.note),
    key: surer(next.key, merged.key),
    tempo: surer(next.tempo, merged.tempo),
    tags: [...new Set([...merged.tags, ...next.tags])].slice(0, MOST_TAGS),
  }))
}

/** What a person asks for in a search, read with the same table and the same rules as a name. */
export function readWords(text: string): SearchWords {
  const part = readPart(text, true)
  const named = candidates([part])
  settleTempo(part, false)
  settleLetters(part, undefined)
  settleTempo(part, false)
  const families = named.map(({ family, rank, at }) => ({
    family,
    weight: rank,
    word: part.families.find((each) => each.at === at)?.word ?? family,
  }))
  const beat = part.group === 'drums' && part.loop?.value === true
  const numbers = part.pieces.flatMap(({ text: word, number, use: used }, at) =>
    number !== null && !used ? [{ word, at }] : [],
  )
  return {
    families:
      families.length === 0 && beat ? [{ family: 'beat', weight: 0.8, word: 'drums' }] : families,
    group: part.group,
    loop: part.loop?.value ?? null,
    note: part.note?.value ?? null,
    key: part.key?.value ?? null,
    tempo: part.tempo?.value ?? null,
    words: tagsOf([{ ...part, tags: [...part.tags, ...numbers] }], named),
  }
}
