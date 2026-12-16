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

import {
  familiesAsked,
  familiesIn,
  groupIn,
  kindOf,
  type NamedKind,
  PLACE_SURE,
  PLACE_WEIGHT,
  type Said,
} from './name-family'
import {
  BESIDE,
  looseNumbers,
  type Named,
  type NamedNote,
  type Part,
  readPart,
  settleLetters,
  settleRepeated,
  settleTake,
  settleTempo,
  surer,
  WRITTEN,
} from './name-parts'
import { SOUND_FAMILIES, type SoundFamily, type SoundGroup, type SoundKey } from './types'
import { cleaned } from './words'

export { type NamedKind } from './name-family'
export { type Named, type NamedNote } from './name-parts'
export { wordsOf } from './name-pieces'

/** What a path says. What it says nothing of is null. The family is that of the way to play it that the name itself speaks for. */
export interface NamedFacts extends NamedKind {
  /** The file's own name without its ending, to show. */
  readonly name: string
  /** What it is when it is played once. */
  readonly once: NamedKind
  /** What it is when it goes round: a kick and a snare in one name are a beat then. */
  readonly round: NamedKind
  /** True for a loop, false for a one-shot. */
  readonly loop: Named<boolean> | null
  readonly note: Named<NamedNote> | null
  readonly key: Named<SoundKey> | null
  /** The key beside the tempo of a folder, which is that of the kit in it: in full, or as its letter alone in `Lantern_B_124`. */
  readonly kit: { readonly root: number; readonly mode: SoundKey['mode'] | null } | null
  readonly tempo: Named<number> | null
  /**
   * Other numbers that could be its tempo, and tempos of folders farther off.
   * They may as well count the files or be a code, so only how long the sound
   * is can bear one out.
   */
  readonly numbers: readonly Named<number>[]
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
  /** The word for that group and how particular it is, where it is one to look for as well: a melody is one, and "drums" is none. */
  readonly groupWord?: { readonly word: string; readonly weight: number }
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

const ENDING =
  /\.(?:wav|wave|bwf|w64|rf64|aif|aiff|aifc|flac|sfz|dspreset|mp3|ogg|opus|m4a|aac|caf|wma)$/i

// --- The whole path -------------------------------------------------------------------------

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

/** The letter of a part that has a tempo beside it, or a sign. One at its end alone may tell two of them apart. */
const letterBeside = ({ note }: Part): number | undefined =>
  note?.value.midi === null && note.sure >= BESIDE ? note.value.pitchClass : undefined

/** The letters that are written with a sign, as no label is. */
const SIGNED = new Set<number | undefined>([1, 3, 6, 8, 10])

/** The key of the kit that the nearest folder with a tempo and a key holds. */
function kitIn(folders: readonly Part[]): NamedFacts['kit'] {
  for (const part of folders) {
    if (part.key && part.tempo) return part.key.value
    const root = letterBeside(part)
    if (root !== undefined) return { root, mode: null }
  }
  return null
}

/** How sure a word is that the sound itself has to bear out. */
const GUESSED = 0.45

/** How sure a number is to be a tempo when only the length can say so: standing alone, or joined to letters. */
const LOOSE = 0.5
const JOINED = 0.3

/** Every number that the length may bear out, the nearest first, but for the one that was taken for the tempo. */
function otherNumbers(parts: readonly Part[]): Named<number>[] {
  // What is named for a key of an instrument is a note of it, and its numbers are of the set.
  if (parts[0].note?.value.midi != null) return []
  const taken = parts.find((part) => part.tempo !== null)
  return parts.flatMap((part, i) =>
    [
      ...(part.tempo && part !== taken ? [part.tempo] : []),
      ...looseNumbers(part).map(({ value, joined }) => ({ value, sure: joined ? JOINED : LOOSE })),
    ].map(({ value, sure }) => ({ value, sure: rounded(sure * PLACE_SURE[i]) })),
  )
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
  const folders = near.map((text) => readPart(cleaned(text, LONGEST_PART)))
  const file = readPart(own, folders)
  const parts = [file, ...folders]

  const said = nearest(parts, (part) => part.loop)
  const looping = said?.value === true
  // Its tempo comes before its families: a door or a street that has one is a title.
  settleTempo(file, looping)
  settleRepeated(file, folders)
  const families = familiesIn(parts)
  // A "hit" in a folder of loops is a word of a title, unless it is heard to end. And a break is
  // played on drums: where none are named it is a word of a title too, or the part of a song.
  const isHit =
    file.loop?.value === false &&
    file.loop.sure < WRITTEN &&
    folders.some((part) => part.loop?.value && part.loop.sure > WRITTEN)
  const calling = parts.find((part) => part.loop)?.loop
  const [round] = families.round
  const isBreak =
    calling?.value && calling.sure <= WRITTEN && round && SOUND_FAMILIES[round.family] !== 'drums'
  const loop = said && (isHit || isBreak) ? { ...said, sure: GUESSED } : said
  for (const part of folders) {
    settleTempo(part, looping && part.pieces.length === 1)
    settleLetters(part, undefined)
  }
  settleLetters(file, families.once.at(0)?.family, folders)
  // A letter that was taken for a key speaks for a number beside it in turn.
  settleTempo(file, looping)
  settleTake(file)

  const tempo = nearest(parts, (part) => part.tempo)
  const isInKey = file.key !== null
  const about = { hasKey: isInKey || file.note !== null, hasTempo: tempo !== null }
  const once = kindOf(families, { ...about, isRound: false, isInKey })
  const letter = letterBeside(file)
  const isSigned = SIGNED.has(letter)
  const going = kindOf(families, { ...about, isRound: true, isInKey: isInKey || isSigned })
  const kind = looping ? going : once
  // Also of what goes round: chords that nobody strikes are what is in a folder of chords. And
  // where a folder lists several things, what lies in it can be found by each.
  const believed = families.once.at(0)?.part ?? families.list?.part
  // The key of a kit is not the key of its hats, nor that of what has another letter by its tempo.
  const drums = (kind.family ? SOUND_FAMILIES[kind.family.value] : kind.group) === 'drums'
  const keyIn = (part: Part): Part['key'] =>
    part === file || letter === undefined || part.key?.value.root === letter ? part.key : null
  // A folder of drum loops often holds the single drums they were made of, with no tempo to
  // their names. It only guesses then, and how the sound ends has to tell.
  const single = once.family?.value
  const guessed =
    looping &&
    !file.loop &&
    single !== undefined &&
    single !== 'beat' &&
    SOUND_FAMILIES[single] === 'drums' &&
    (tempo?.sure ?? 0) < WRITTEN
  return {
    name: cleaned(own, LONGEST_NAME) || 'unnamed',
    ...kind,
    once,
    round: going,
    loop: loop && guessed ? { ...loop, sure: rounded(loop.sure / 2) } : loop,
    note: nearest([file], (part) => part.note),
    key: nearest(drums ? [file] : parts, keyIn),
    kit: kitIn(folders),
    tempo,
    numbers: otherNumbers(parts),
    velocity: file.velocity,
    take: file.take,
    tags: tagsOf(parts, families.said, believed, kind.family?.value).slice(0, MOST_TAGS),
    base: sharedOf(file, false),
    bare: sharedOf(file, true),
  }
}

/**
 * The words of a path that were not used up: kinds of the family, families that
 * were not believed, and the rest. The families of one folder are among them:
 * `believed`, the part that the family was read in, or that lists several.
 */
function tagsOf(
  parts: readonly Part[],
  named: readonly Said[],
  believed: number | undefined,
  family: SoundFamily | undefined,
): string[] {
  const all = parts.flatMap((part, index) => {
    // That `eb` is a note is found out after the words were read.
    const words = part.tags.filter(({ at }) => part.pieces[at].use !== 'note')
    for (const { family: other, tag, part: from, at } of named) {
      if (from !== index || (index > 0 && from !== believed)) continue
      const word = tag ?? other
      if (word !== family) words.push({ word, at })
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
  const mergeKinds = (merged: NamedKind, next: NamedKind): NamedKind => ({
    family: surer(next.family, merged.family),
    group: merged.group ?? next.group,
    among: merged.among.length > 0 ? merged.among : next.among,
  })
  return all.reduce((merged, next) => ({
    ...merged,
    ...mergeKinds(merged, next),
    once: mergeKinds(merged.once, next.once),
    round: mergeKinds(merged.round, next.round),
    loop: surer(next.loop, merged.loop),
    note: surer(next.note, merged.note),
    key: surer(next.key, merged.key),
    kit: merged.kit ?? next.kit,
    tempo: surer(next.tempo, merged.tempo),
    numbers: [...merged.numbers, ...next.numbers],
    tags: [...new Set([...merged.tags, ...next.tags])].slice(0, MOST_TAGS),
  }))
}

/** What a person asks for in a search, read with the same table and the same rules as a name. */
export function readWords(text: string): SearchWords {
  const part = readPart(text, [], true)
  const named = familiesAsked(part)
  settleTempo(part, false)
  settleLetters(part, undefined)
  settleTempo(part, false)
  const families = named.map(({ family, weight, word }) => ({ family, weight, word }))
  const called = groupIn(part)
  const group = called?.group ?? null
  const groupWord = part.tags.find(({ at }) => at === called?.at)?.word
  const beat = group === 'drums' && part.loop?.value === true
  const numbers = part.pieces.flatMap(({ text: word, number, use: used }, at) =>
    number !== null && !used ? [{ word, at }] : [],
  )
  return {
    families:
      families.length === 0 && beat ? [{ family: 'beat', weight: 0.8, word: 'drums' }] : families,
    group,
    ...(called && groupWord && { groupWord: { word: groupWord, weight: called.weight } }),
    loop: part.loop?.value ?? null,
    note: part.note?.value ?? null,
    key: part.key?.value ?? null,
    tempo: part.tempo?.value ?? null,
    words: tagsOf([{ ...part, tags: [...part.tags, ...numbers] }], named, 0, named.at(0)?.family),
  }
}
