// One part of a path, or a request, with everything in it read: the families,
// the words, whether it goes round, the note, the key, the tempo. Letters and
// numbers that could be anything are settled last, by what stands around them.

import { kitCodeAt, phraseAt, phraseOf, refusedAt } from './name-phrases'
import {
  codedNoteAt,
  DYNAMICS,
  KEY_FOLLOWS,
  LABELS,
  lastWhere,
  type Letter,
  letterAt,
  type Piece,
  piecesOf,
  sayChord,
  SECTIONS,
  use,
} from './name-pieces'
import { type SoundFamily, type SoundGroup, type SoundKey } from './types'
import { meaningOf, meaningsIn } from './words'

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

// --- One part of a path -------------------------------------------------------------------

/** A word or a phrase of a part that the table has. */
interface Word {
  /** In small letters. */
  readonly word: string
  /** How particular it is, 0 to 1. */
  readonly weight: number
  /** The piece it begins at, and the one after its last. */
  readonly at: number
  readonly end: number
}

/** A family that a word names. */
export interface SaidFamily extends Word {
  readonly family: SoundFamily
  /** The word to keep, when it says more than the family does. */
  readonly tag: string | undefined
  /** Whether it is a code of two capitals, as drum machines label their drums. */
  readonly isCode: boolean
  /** What plays in the front of a word that it is only the end of: the flute of "fluteguitar". */
  readonly front?: SoundFamily
}

/** A group that a word names, and not which of it. */
export interface SaidGroup extends Word {
  readonly group: SoundGroup
}

/** What one part says by itself. What it says nothing of is null. */
export interface Part {
  readonly pieces: readonly Piece[]
  readonly families: SaidFamily[]
  readonly groups: SaidGroup[]
  readonly tags: { word: string; at: number }[]
  /** Letters that are a note or a key only where the rest of the name lets them be. */
  readonly letters: { letter: Letter; at: number }[]
  /** Letters that nothing in the name speaks for, and that are its note where the sound has that. */
  readonly loose: NamedNote[]
  loop: Named<boolean> | null
  key: Named<SoundKey> | null
  note: Named<NamedNote> | null
  tempo: Named<number> | null
  velocity: Named<number> | null
  take: Named<number> | null
}

/** What makes the number before it no tempo: 96k, 24 bit, 90's. */
export const UNITS = new Set(
  'k khz hz bit bits rpm db ms s sec secs seconds minute minutes bar bars'.split(' '),
)

/** The surer of two readings, the second on a tie. */
export function surer<T>(a: Named<T> | null, b: Named<T> | null): Named<T> | null {
  if (!a || !b) return a ?? b
  return b.sure >= a.sure ? b : a
}

/**
 * A part of a path, or a request, with everything read that needs no other part.
 * Only the front of a file's name is held against the folders it lies in.
 */
export function readPart(text: string, folders: readonly Part[] = [], asked = false): Part {
  const part: Part = {
    pieces: piecesOf(text),
    families: [],
    groups: [],
    tags: [],
    letters: [],
    loose: [],
    loop: null,
    key: null,
    note: null,
    tempo: null,
    velocity: null,
    take: null,
  }
  readTempo(part)
  readLetters(part, folders)
  if (!asked) readLayers(part)
  readPhrases(part, folders)
  return part
}

/** Whether a number can be a tempo. A number that nothing says is one has to be from 60 to 200. */
const isTempo = (number: number | null | undefined, least = 60, most = 200): number is number =>
  number != null && number >= least && number <= most

/**
 * Whether a folder is for all the tempos between two, as "90-99 BPM" and "120 to 128"
 * are. "70-140" is one beat counted twice, and in `Loop-90-120` each stands for itself.
 */
const hasSpan = (all: readonly Piece[]): boolean =>
  all.some(({ number: most, gap }, i) => {
    if (!isTempo(most)) return false
    const isWord = all[i - 1]?.low === 'to'
    const first = all[isWord ? i - 2 : i - 1]
    const least = first?.number
    const isJoined = isWord || (/^ ?[-\u2013] ?$/.test(gap) && first?.gap !== gap)
    return isJoined && isTempo(least) && least < most && most < 2 * least
  })

/** A number with `bpm` by it. With one on each side, as in `24 BPM 120`, the usual one of the two. */
function readTempo(part: Part): void {
  const all = part.pieces
  const beside = (at: number) => [at - 1, at + 1].filter((i) => isTempo(all[i]?.number, 20, 400))
  const at = all.findIndex(({ low }, i) => low === 'bpm' && beside(i).length > 0)
  if (at < 0) return
  if (hasSpan(all)) return use(all, at, at + 1, 'tempo')
  const sides = beside(at)
  const from = sides.find((i) => isTempo(all[i].number)) ?? sides[0]
  part.tempo = { value: all[from].number ?? 0, sure: 0.95 }
  use(all, Math.min(at, from), Math.max(at, from) + 1, 'tempo')
}

/** Whether pieces of a name say what the sound is, by a word that is at least so particular. */
const saysKind = (all: readonly Piece[], least = 0): boolean =>
  all.some(({ low }) => {
    const { family, group, weight = 1 } = meaningOf(low) ?? {}
    return (family ?? group) !== undefined && weight >= least
  })

/**
 * Whether what looks like a note at the front of a name is the code of its pack,
 * as the DS6 of `DS6_Wav/DS6_Slow_Bass` is: a folder begins with it as well, and
 * goes on in another way. The A2 of `A2 Long/A2_Cello_Long` is a note, and so is
 * the CS2 of `CS2 Long/CS2_Cello_Long`: a folder for one note says how it was
 * played, as the names in it do, and one of a pack says what is in it. A folder
 * can also have the words that a code stands for, as "Deep Space Vol 6" has.
 */
function isCode(all: readonly Piece[], folders: readonly Part[]): boolean {
  if (!/^\p{Lu}{2}$/u.test(all[0].text) || !saysKind(all)) return false
  const isInName = ({ low }: Piece) => all.some((piece) => piece.low === low)
  return folders.some(({ pieces }) => {
    const other = pieces.findIndex(({ low }, i) => low !== all[i]?.low)
    if (other === 2 && (!pieces.every(isInName) || saysKind(pieces, 0.5))) return true
    const initials = pieces.map(({ low }) => low[0]).join('')
    return initials.startsWith(all[0].low) && pieces.some(({ text }) => text === all[1].text)
  })
}

function readLetters(part: Part, folders: readonly Part[]): void {
  const all = part.pieces
  const isAmongChords = folders.some(({ pieces }) => sayChord(pieces))
  for (let i = 0; i < all.length; i += 1) {
    const letter = letterAt(all, i, isAmongChords)
    const coded = codedNoteAt(all, i)
    if (coded) part.loose.push(coded)
    if (!letter || (i === 0 && letter.midi !== null && isCode(all, folders))) continue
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
    const two = low === 'mezzo' ? DYNAMICS.get(`mezzo ${next?.low}`) : undefined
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

/** Whether something says that a sound is of a kit or a machine of drums: a folder of it, or what its name said before. */
const isOfKit = (part: Part, folders: readonly Part[]): boolean =>
  part.families.some(({ tag }) => tag === '808') ||
  [part, ...folders].some(({ groups }) => groups.some(({ group }) => group === 'drums'))

function readPhrases(part: Part, folders: readonly Part[]): void {
  const all = part.pieces
  all.forEach(({ low, number, use: used }, i) => {
    if (used) return
    const refused = refusedAt(all, i)
    if (refused) {
      for (const word of refused.words) {
        const { family, group, loop } = meaningOf(word) ?? {}
        // "Not a loop" is a sound that plays once. What has no kick says so to whoever looks for one
        // without.
        const isLoop = loop !== undefined && (family ?? group) === undefined
        if (isLoop) part.loop = { ...loop, value: !loop.value }
        else part.tags.push({ word: `no ${word}`, at: i })
      }
      use(all, i, refused.end, 'word')
      return
    }
    const found = phraseAt(all, i) ?? (isOfKit(part, folders) ? kitCodeAt(all, i) : null)
    if (!found) {
      // One letter is a label, but in a script where one sign is a word.
      const isWord = number === null && (low.length > 1 || /\p{Lo}/u.test(low))
      if (isWord) part.tags.push({ word: low, at: i })
      for (const { family, tag = family } of meaningsIn(low)) {
        if (tag) part.tags.push({ word: tag, at: i })
      }
      return
    }
    const { meaning, end, isCode, isPart } = found
    // A word that says nothing stays open: "a" can be the note at the end. What follows it in its
    // phrase says nothing either: the chop of "to chop".
    if (meaning.nothing) {
      use(all, i + 1, end, 'word')
      return
    }
    const { family, group, tag, weight = 1 } = meaning
    const word = { word: phraseOf(all, i, end), weight, at: i, end }
    // Whoever asks for the moondrone wants what is called so before any other drone.
    if (isPart) part.tags.push({ word: low, at: i })
    const [front] = isPart ? meaningsIn(low) : []
    if (front?.family) part.tags.push({ word: front.tag ?? front.family, at: i })
    if (family) part.families.push({ ...word, family, tag, isCode, front: front?.family })
    else if (tag) part.tags.push({ word: tag, at: i })
    if (group) part.groups.push({ ...word, group })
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

/** Whether what is before a word for a part of a song is the letter of it: not in `A Part 2`, which the number tells. */
const isSection = (all: readonly Piece[], at: number): boolean =>
  SECTIONS.has(all[at]?.low) && all[at + 1]?.number == null

/** How sure a letter is to be a note or a key beside a tempo, or after "in". */
export const BESIDE = 0.6
/** Words of a folder by which every sound in it has a note. */
const TUNED = new Set(['tuned', 'keyed'])

/**
 * Whether a longer name of a folder begins as the name of the sound does, with what its maker marks
 * everything with: `DS3_LOOPS/DS3_104_C_Slow`.
 */
const isMarkedAs = ({ pieces }: Part, all: readonly Piece[]): boolean =>
  pieces.length > 2 && pieces.slice(0, 2).every(({ low }, i) => low === all[i]?.low)

/** Takes the letters that stand where a note or a key would: anywhere, in a folder that says that its sounds are tuned. */
export function settleLetters(
  part: Part,
  family: SoundFamily | undefined,
  folders: readonly Part[] = [],
): void {
  if (part.letters.length === 0 || (family && NO_PITCH.has(family))) return
  const isTuned = folders.some(({ pieces }) => pieces.some(({ low }) => TUNED.has(low)))
  const all = part.pieces
  const last = lastWhere(
    all,
    ({ number, use: used }) => number === null && used !== 'velocity' && used !== 'take',
  )
  // `94_E_Lantern` is a tempo and its key, and `94 A Day` is English.
  const isBeside = (at: number, letterAt: number): boolean =>
    all[at]?.use === 'tempo' ||
    (all[at]?.use === null &&
      looksLikeTempo(all, at) &&
      !isJoined(all, at) &&
      !(all[letterAt].low === 'a' && all[letterAt].gap === ' '))
  for (const { letter, at } of part.letters) {
    const before = all[at - 1]
    const asked = KEY_FOLLOWS.has(before?.low) && !isArticle(all, at)
    const beside = isBeside(at - 1, at) || isBeside(letter.next, at)
    const isLabel = LABELS.has(before?.low) || isSection(all, letter.next)
    if (all[at].use || (!asked && (letter.where === 'asked' || isLabel))) continue
    if (!asked && !beside && !isTuned && letter.next - 1 !== last) {
      if (letter.mode === null) part.loose.push(letter)
      continue
    }
    // With a tempo and its key in the name, a note it begins with is a code too: `DS6_104_C_Slow_Bass`.
    const isNumbered = part.note?.value.midi != null && all[0].use === 'note'
    const isCode = saysKind(all) || folders.some((folder) => isMarkedAs(folder, all))
    if (beside && isNumbered && isCode) part.note = null
    takeLetter(part, letter, at, asked || beside || isTuned ? BESIDE : letter.sure)
  }
}

/** A tempo under 60 is as often a running number. With a key right after it, or the length for it, it can be this slow. */
const SLOWEST = 40

/** Whether a key begins at a piece, in full or as a letter with its sign: not the `D` of `Mix 96 D`. */
const isKey = (all: readonly Piece[], at: number): boolean =>
  all[at]?.use === 'key' || (all[at]?.use === 'note' && all[at].low.length > 1)

/** Thousands of samples in a second, which nobody counts beats in. */
const RATES = new Set(['44.1', '88.2'])

/**
 * Whether a number is that of a model, with letters on both sides: the 140 of `zq140b`. A key
 * or "bpm" after it is none of those, nor is the capital of a key behind a word in full:
 * `Lantern120E`, `Pad120E`.
 */
function isModel(all: readonly Piece[], at: number): boolean {
  const before = all[at - 1]
  const after = all[at + 1]
  if (before?.number !== null || after?.number !== null) return false
  if (all[at].gap !== '' || after.gap !== '') return false
  const isWord = before.low.length > 3 || saysKind([before])
  const isKeyed = isWord && /^[A-G][#b]?$/.test(after.text)
  return after.use !== 'key' && !after.low.startsWith('bpm') && !isKeyed
}

/** Whether a number can be a tempo, by itself and by what is beside it: not 01, Part 80, 90s or '98. */
function looksLikeTempo(all: readonly Piece[], at: number, least?: number): boolean {
  const { text, number, gap } = all[at]
  const after = all[at + 1]
  return (
    isTempo(number, least ?? (after?.use === 'key' ? SLOWEST : undefined)) &&
    !isModel(all, at) &&
    !text.startsWith('0') &&
    !RATES.has(text) &&
    !/['\u2019]$/.test(gap) &&
    // `Horns Group 96 Dm` is played by a group, at 96 in D minor, and `Set 96 Db` is no loudness.
    (isKey(all, at + 1) || !(LABELS.has(all[at - 1]?.low) || UNITS.has(after?.low)))
  )
}

/**
 * Whether a number is joined to letters. The 74 of `HAT74` counts the files and
 * the 73 of `73K` is a code, as a rule, but for the 120 of `Lead120Gm`.
 */
function isJoined(all: readonly Piece[], at: number): boolean {
  const after = all[at + 1]
  if (after?.use === 'key' || after?.use === 'tempo') return false
  return (at > 0 && all[at].gap === '') || after?.gap === ''
}

/** Whether a number may be such a rate too, after the bits of a sample: the 96 of `24-96`. */
const isRate = (all: readonly Piece[], at: number): boolean =>
  ['16', '24', '32'].includes(all[at - 1]?.text) && ['48', '96'].includes(all[at].text)

/** How sure a number is to be a tempo in the name of a loop, or beside a key. */
export const WRITTEN = 0.8
/** The same of one that stands in the name and again in a folder: the files were sorted by it. */
const REPEATED = 0.9

/** A number alone is a tempo when it can be one and something else speaks for it. */
export function settleTempo(part: Part, loopAround: boolean): void {
  const all = part.pieces
  const letter = part.note !== null && part.note.value.midi === null
  const spoken = part.loop?.value === true || part.key
  const sure = spoken ? WRITTEN : loopAround ? 0.6 : letter ? 0.5 : 0
  if (part.tempo || sure === 0 || hasSpan(all)) return
  const at = all.findIndex(
    ({ use: used }, i) => !used && !isJoined(all, i) && !isRate(all, i) && looksLikeTempo(all, i),
  )
  if (at < 0) return
  part.tempo = { value: all[at].number ?? 0, sure }
  all[at].use = 'tempo'
}

/** The numbers of a part that nothing calls a tempo, and that may be one. */
export function looseNumbers({
  pieces: all,
}: Part): { at: number; value: number; joined: boolean }[] {
  return all.flatMap(({ number, use: used }, at) =>
    number !== null && !used && looksLikeTempo(all, at, SLOWEST)
      ? [{ at, value: number, joined: isJoined(all, at) }]
      : [],
  )
}

/**
 * A number of the name that stands alone in one of its folders is the tempo that
 * the files were sorted by, unless the same word is beside it in both: then it is a
 * title that has a number in it, written twice. One that is joined to a word in the
 * name may still count the files, so the length has to bear it out.
 */
export function settleRepeated(file: Part, folders: readonly Part[]): void {
  if (file.note?.value.midi != null || (file.tempo?.sure ?? 0) >= REPEATED) return
  const found = file.pieces.findIndex(({ number, use: used }, at) => {
    if ((used && used !== 'tempo') || !looksLikeTempo(file.pieces, at)) return false
    return folders.some(({ pieces: all }) =>
      all.some(
        (other, i) =>
          other.number === number &&
          !isJoined(all, i) &&
          ![-1, 1].some((side) => {
            const beside = file.pieces[at + side]
            return beside?.number === null && beside.low === all[i + side]?.low
          }),
      ),
    )
  })
  if (found < 0) return
  const sure = isJoined(file.pieces, found) ? WRITTEN : REPEATED
  file.tempo = { value: file.pieces[found].number ?? 0, sure }
  file.pieces[found].use = 'tempo'
}

/** A number after a note counts its takes, `Cello A2 1`, or is how hard it was played, `Cello A2 100`. */
export function settleTake(part: Part): void {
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
