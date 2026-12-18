// What the words of a path are to each other: which of them say what makes a sound,
// which what it does, how it is made or where it is from, and which are as often the
// words of a title. With it is what each folder says of all that lies in it, and what
// a name lists. ./name-rules.ts goes by this to tell which of them can be meant.

import { type Part, type SaidFamily, type SaidGroup } from './name-parts'
import { ALSO, LISTED, type Piece } from './name-pieces'
import { SOUND_FAMILIES, type SoundFamily, type SoundGroup } from './types'
import { meaningOf } from './words'

/** A family named in a path. */
export interface Said extends SaidFamily {
  /** Which part of the path it stands in: 0 for the name, 1 for the folder it is in. */
  readonly part: number
  /** How particular the word is, with all the others there for the same family. */
  readonly strength: number
}

/** A folder that says it holds several things. */
interface List {
  readonly part: number
  readonly said: readonly Said[]
  /** Their group, when they have one between them. */
  readonly group: SoundGroup | null
}

/** The nearest folder that says what is in it. */
interface Folder {
  readonly part: number
  /** The word there that says most. */
  readonly best: Said | undefined
  /** Whether the file lies in it, or in no more than folders for a tempo or a key in it. */
  readonly isNear: boolean
  /** Whether it says that and nothing else, as `01 Vocals` does. */
  readonly isPlain: boolean
  /** Whether it ends in the word for it, as "Live Guitars" does and a title such as "Drone Silk" does not. */
  readonly isCalled: boolean
}

/** Everything that the parts of a path say a sound could be. */
export interface Reading {
  readonly parts: readonly Part[]
  readonly said: readonly Said[]
  /** What the name of the file says of it. */
  readonly own: readonly Said[]
  readonly folder: Folder | null
  readonly list: List | null
}

/** What a word in the file's name counts for, then in its folder, then in the one above, and no farther than these. */
export const PLACE_WEIGHT = [1, 0.75, 0.4, 0.3, 0.25, 0.2, 0.15]
/** The same for how sure it is. */
export const PLACE_SURE = [1, 0.92, 0.8, 0.7, 0.6, 0.5, 0.45]

// --- What the words are to each other ----------------------------------------------------------

/** What a sound is made with. Not bells, which are as often what a tone is like. */
const INSTRUMENTS: readonly SoundFamily[] = [
  ...(['bass', 'piano', 'keys', 'organ', 'guitar', 'strings', 'brass', 'winds', 'mallet'] as const),
]
/** What a sound does in a piece, or how it is made, as any instrument can. */
export const ROLES: readonly SoundFamily[] = ['lead', 'pluck', 'stab', 'pad', 'synth']
/** Where a sound is from and what it is like. */
export const SCENES: readonly SoundFamily[] = ['ambience', 'texture', 'noise', 'foley', 'effect']
/** What leads from one part of a piece to the next. */
export const MOVES: readonly SoundFamily[] = ['riser', 'fall', 'whoosh', 'impact']
/** Drums whose words are as often the words of a song: a beat, a clap, a ride. */
const SUNG: readonly SoundFamily[] = ['beat', 'clap', 'cymbal']

// The same in the lists that are asked for with every word of every name, so each is made once.
/** Where a sound is from, what it is like and what it leads to: all that an effect can be. */
export const EFFECTS = [...SCENES, ...MOVES]
/** What titles are made of, by a word that is not particular. */
const TITLES: readonly SoundFamily[] = ['ambience', 'texture', 'effect', ...MOVES]
const HAPPENING = [...SUNG, ...MOVES]
const NO_KIND: readonly SoundFamily[] = [...ROLES, ...SCENES, 'beat']
const PLAYERS: readonly SoundFamily[] = [...INSTRUMENTS, ...ROLES, 'bell', 'cymbal']
/** What is a word of a song where a voice sings it. */
export const OF_SONGS = [...SUNG, ...ROLES, ...SCENES]

export type Word = Pick<SaidFamily, 'family' | 'weight' | 'tag'>

export const isOf = (families: readonly SoundFamily[], { family }: Word): boolean =>
  families.includes(family)
export const groupOf = ({ family }: Word): SoundGroup => SOUND_FAMILIES[family]
export const isDrum = (word: Word): boolean => groupOf(word) === 'drums'
export const isVoice = (word: Word): boolean => groupOf(word) === 'voice'

/** Whether a word says what makes the sound, and can hardly mean anything else. */
export const isMaker = (word: Word): boolean =>
  word.weight >= 0.85 &&
  (isOf(INSTRUMENTS, word) || isVoice(word) || (isDrum(word) && word.family !== 'beat'))

/** Whether it is a word for a place, a mood or a thing, which titles are made of too. "FX" is none, nor is a hiss. */
export const canBeTitle = (word: Word): boolean =>
  word.tag !== undefined && (word.family === 'foley' || (word.weight <= 0.8 && isOf(TITLES, word)))

/** Whether it says that a place was recorded, which no title does. */
export const isRecorded = ({ family, weight }: Word): boolean =>
  family === 'ambience' && weight >= 0.85
/** Whether it is as often the word for something that happens: a ride, a crash, a fall. */
export const canHappen = (word: Word): boolean => word.weight < 1 && isOf(HAPPENING, word)

/** Whether it is a word for nothing else than what leads to another part, as "riser" and "whoosh" are, and "drop" is not. */
export const isMoveByName = (word: Word): boolean => isOf(MOVES, word) && word.tag === undefined

/** Whether it says what a sound is, and not who sings it, what it does, how it is made or where it is from. */
export const isKind = (word: Word): boolean =>
  word.weight >= 0.8 &&
  !isVoice(word) &&
  !isOf(NO_KIND, word) &&
  (isMoveByName(word) || !isOf(MOVES, word))

/** "Chord" alone, which is a stab only when it is hit once. */
export const isChord = ({ tag, weight }: Word): boolean => tag === 'chord' && weight < 0.5
/** "Hit" alone. */
export const isHit = ({ tag }: Word): boolean => tag === 'hit'
export const isBreak = ({ tag }: Word): boolean => tag === 'break' || tag === 'amen'
/** "Drum loop", "drum break", `drlp`. */
export const isDrumLoop = ({ family, word }: SaidFamily): boolean =>
  family === 'beat' && word.startsWith('dr')

/** A percussion instrument that has a name of its own: a conga, a gong. */
export const isNamedPercussion = ({ family, weight }: Word): boolean =>
  family === 'percussion' && weight === 1

/** Whether it says of a sound that it is an effect, and is no word of a title: "FX", "Risers", "Atmos". "Hits" can be of anything. */
export const isEffectByName = (one: SaidFamily): boolean =>
  groupOf(one) === 'effects' &&
  !isHit(one) &&
  (!canBeTitle(one) || one.tag === 'atmosphere' || (isOf(MOVES, one) && one.word.endsWith('s')))

/** What plays a sound, and is not a drum that is hit: an instrument, a voice, a synth, a cymbal that rings. */
export const isPlayer = (word: Word): boolean => isVoice(word) || isOf(PLAYERS, word)

/**
 * Whether drums are several. One that is played in two ways is one, and so is what one
 * player has in two hands.
 */
export function arePlayedApart(families: readonly SoundFamily[]): boolean {
  const drums = new Set(families)
  if (drums.has('rim')) drums.delete('snare')
  if (drums.has('shaker')) drums.delete('percussion')
  return drums.size > 1
}

/** Whether several different drums are named. */
export const areSeveral = (said: readonly Word[]): boolean =>
  arePlayedApart(said.filter((one) => isDrum(one) && isMaker(one)).map(({ family }) => family))

/** Whether a part of a path has a word for drums and not for which: "Drum Machine". */
export const isAmongDrums = (parts: readonly Part[]): boolean =>
  parts.some(({ groups }) => groups.some(({ group }) => group === 'drums'))

// --- What one part says ----------------------------------------------------------------------------

const isAlone = ({ word }: SaidFamily): boolean => /^(?:sub|drop)s?$/.test(word)
/** Whether it says how deep a sound is or that it drops, and not what makes it: "sub", "sub drop". */
export const isDeep = (one: SaidFamily): boolean =>
  isAlone(one) || (one.family === 'fall' && one.tag === 'drop')

/**
 * A "sub" or a "drop" that is called an effect, or lies among effects, is a deep blow. A
 * "sub bass" is a bass there too, and a "sub drop" falls, but where a blow is named with it
 * or is what its folder is of. `around` is what else is said there.
 */
export function asBlow<One extends SaidFamily>(one: One, around: readonly SaidFamily[]): One {
  if (!isDeep(one)) return one
  const isBlow = around.some(
    (other) =>
      (other.family === 'impact' && !isHit(other)) ||
      (isAlone(one) && other.family === 'effect' && isEffectByName(other)),
  )
  return isBlow ? { ...one, family: 'impact' } : one
}

/** What is struck, and is a wave of a synth as well, as a saw and a square are. */
const WAVE = 'triangle'

/**
 * A triangle is a wave in a folder of synths, or beside "synth" where no drums are named, and so
 * it is where it has a note with its octave: what is struck has none.
 */
export function asWave(one: Said, parts: readonly Part[], said: readonly Said[]): Said {
  if (one.tag !== WAVE || one.family !== 'percussion') return one
  const synths = said.filter((other) => other.family === 'synth' && isOfWhatIsCalled(other, parts))
  if (synths.length === 0 && parts[0].note?.value.midi == null) return one
  const folder = synths.find(({ part }) => part > 0)?.part ?? parts.length
  const isStruck =
    said.some((other) => other.part <= folder && other.tag !== WAVE && isDrum(other)) ||
    isAmongDrums(parts.slice(0, folder + 1))
  return isStruck ? one : { ...one, family: 'synth', weight: 0.5, strength: 0.5 }
}

/** The families that a part names. Words for the same one add up: one for a place can be a title, and five are a place. */
export function saidIn({ families: named, groups, pieces }: Part, part: number): Said[] {
  const families = named.map((one) => asBlow(one, named))
  return families.flatMap((said): Said[] => {
    const { family, weight, tag, at, end, isCode } = said
    // A pack of single drums is called a drum kit, and none of them is one.
    if (family === 'kit') return []
    // Two capitals can be the code of a pack where more is said than that: in the title of a
    // folder, and at the front of a name with a number joined to them, unless they are a drum's.
    const isNumbered = at === 0 && pieces[end]?.number != null && pieces[end].gap === ''
    const isAlone = pieces.every(({ number }, i) => number !== null || (i >= at && i < end))
    if (isCode && !isAlone && (part > 0 || (isNumbered && weight < 0.8))) return []
    // "Vinyl kit" says what they were recorded from, and "synth drums" what they were made of.
    if (!isDrum(said) && weight < 0.85 && pieces[end]?.low === 'kit') return []
    const isBeforeDrums =
      groups.some((one) => one.group === 'drums' && one.at === end) ||
      // A drum loop of a voice is sung.
      (!isVoice(said) && families.some((one) => isDrumLoop(one) && one.at === end))
    const isMadeOf =
      !isDrum(said) && !isChord(said) && isBeforeDrums && !LISTED.test(pieces[end].gap)
    // The title of a pack is made of such words.
    if (part > 1 && isOf(SCENES, said) && weight <= 0.5 && tag !== undefined) return []
    const others = families.reduce(
      (left, one) => (one.family === family ? left * (1 - one.weight) : left),
      1,
    )
    return [{ ...said, part, strength: isMadeOf ? 0 : 1 - others }]
  })
}

/** Whether two words that follow each other in a name are listed there: "Snares & Claps", "Bass and Keys". */
const areJoined = (pieces: readonly Piece[], end: number, at: number): boolean =>
  pieces.slice(end, at + 1).some(({ gap, low }) => LISTED.test(gap) || ALSO.has(low))

/** What a folder says it holds, when that is several things: "Snares & Claps", or drums one after another. */
function listIn({ pieces, groups }: Part, part: number, said: readonly Said[]): List | null {
  const words: (Said | SaidGroup)[] = [...said, ...groups].sort((a, b) => a.at - b.at)
  const things = new Set(words.map((word) => ('family' in word ? word.family : word.group)))
  const isListed = words.some((word, i) => i > 0 && areJoined(pieces, words[i - 1].end, word.at))
  if (things.size < 2 || !(isListed || areSeveral(said))) return null
  const kinds = words.map((word) => ('family' in word ? groupOf(word) : word.group))
  return {
    part,
    // "Synths & Drums" leaves open which of the drums.
    said: groups.length > 0 ? [] : said,
    group: kinds.every((kind) => kind === kinds[0]) ? kinds[0] : null,
  }
}

/** "Percussion", "perc": it leaves open which, and not that it is one. */
const isPercussion = ({ family, tag }: Word): boolean =>
  family === 'percussion' && tag === undefined

/** The synth in "synth drums", and what is beside a guitar, percussion or a drum loop that is named: a texture, or foley. */
export const isLikeness = (one: Said, said: readonly Said[]): boolean =>
  one.strength === 0 ||
  (isOf(SCENES, one) &&
    said.some(
      (other) =>
        other.part === one.part &&
        (isPercussion(other) ||
          (other.weight > 0.9 && (isMaker(other) || other.family === 'beat'))) &&
        !(isRecorded(one) && canHappen(other)),
    ))

/** A lead or a stab is of the instrument that is named with it. Nothing is a pad of a ride, which is where a title goes. */
export const isRoleOf = (one: Said, said: readonly Said[]): boolean =>
  isOf(ROLES, one) &&
  said.some((other) => other.part === one.part && isMaker(other) && !canHappen(other))

/** The same in a request. In a name "keys" and "mallet" can be other words, and whoever asks for them means what plays. */
export const isAskedOf = (one: Said, said: readonly Said[]): boolean =>
  isRoleOf(one, said) ||
  (isOf(ROLES, one) && said.some((other) => isOf(INSTRUMENTS, other) && other.tag === undefined))

/**
 * What the name of a file lists, "Snares & Claps", in the order it does, or nothing. The
 * "drums" of "Bass & Drums" are one of them where they go round, and what a sound is
 * like is none.
 */
export function listedIn(
  { parts: [{ pieces, groups }], own }: Pick<Reading, 'parts' | 'own'>,
  isRound: boolean,
): SoundFamily[] {
  if (own.length + (isRound ? groups.length : 0) < 2) return []
  const drums = isRound ? groups.filter(({ group }) => group === 'drums') : []
  const words = [
    ...own.filter((one) => !isLikeness(one, own)),
    ...drums.map(({ at, end }) => ({ at, end, family: 'beat' as const })),
  ].sort((a, b) => a.at - b.at)
  const from = words.findIndex(({ end }, i) => {
    const next = words.at(i + 1)
    return next !== undefined && areJoined(pieces, end, next.at)
  })
  if (from < 0) return []
  const rest = words.slice(from + 1)
  const until = rest.findIndex(({ at }, i) => !areJoined(pieces, words[from + i].end, at))
  const listed = [words[from], ...(until < 0 ? rest : rest.slice(0, until))]
  const families = [...new Set(listed.map(({ family }) => family))]
  return families.length > 1 ? families : []
}

/** Whether a piece of a name is a number, a tempo or a key, and no word as the 808 is. */
export const isFigure = ({ number, use }: Piece): boolean =>
  use === null ? number !== null : use !== 'word'

/**
 * Of each word in the name of a folder whether it says what is in there. Figures and words such as
 * "samples" are left out, and what is made with a synth can be called after what it plays as well.
 */
function wordsOf({ pieces, families, groups }: Part, best: Said | undefined): boolean[] {
  const isSame = (one: SaidFamily): boolean =>
    one.family === best?.family || (best !== undefined && isOf(ROLES, best) && isOf(ROLES, one))
  const kinds = best ? families.filter(isSame) : groups
  return pieces.flatMap((piece, i) =>
    isFigure(piece) || meaningOf(piece.low)?.nothing
      ? []
      : [kinds.some(({ at, end }) => i >= at && i < end)],
  )
}

/** What a folder says of all that lies in it, by the word there that says most. */
function folderAt(parts: readonly Part[], part: number, best: Said | undefined): Folder {
  const words = wordsOf(parts[part], best)
  return {
    ...{ part, best, isNear: parts.slice(1, part).every(({ pieces }) => pieces.every(isFigure)) },
    ...{ isPlain: words.every(Boolean), isCalled: words.at(-1) === true },
  }
}

/**
 * Whether a word is of the file, or of a folder that sounds were sorted into by it: the one that
 * the file lies in, and one farther up that is called so and nothing else, or says that it holds
 * loops. Any other is the title of a pack.
 */
function isOfWhatLiesIn(one: Said, parts: readonly Part[]): boolean {
  if (one.part === 0 || parts[one.part].loop !== null) return true
  const { isNear, isPlain } = folderAt(parts, one.part, one)
  return isNear || isPlain
}

/** Whether a word is for more than one thing. "Percussion" is, and has no other form. */
const isOfMany = ({ word }: Said): boolean => word.endsWith('s') || word === 'percussion'

/**
 * The same, or that a folder farther up ends in it, as "Old Claps" and "Live Brass" do. That can be
 * a title too, so it is enough only against what names nothing that sounds: a code of two letters,
 * a rise, a monster, a wave.
 */
export const isOfWhatIsCalled = (one: Said, parts: readonly Part[]): boolean =>
  isOfWhatLiesIn(one, parts) || (isOfMany(one) && folderAt(parts, one.part, one).isCalled)

/**
 * What the name of a file says and a folder of it says too, by the word of the nearest folder that
 * does. One that says two things of its name says neither: it lists them, or has the same title.
 */
export function saidTwice({ parts, said, own }: Reading, isIn = isOfWhatLiesIn): Said | undefined {
  const twice = said.filter(
    (one) =>
      one.part > 0 &&
      own.some(({ family }) => family === one.family) &&
      !isLikeness(one, said) &&
      isIn(one, parts),
  )
  // The stabs of "Brass Stabs" are no second thing.
  const isAlone = (one: Said): boolean =>
    twice.every(
      (other) => other.part !== one.part || other.family === one.family || isRoleOf(other, said),
    )
  return inOrder(twice.filter(isAlone)).at(0)
}

export function readingOf(parts: readonly Part[], said: readonly Said[]): Reading {
  const of = (part: number) => said.filter((one) => one.part === part)
  const found = { parts, said, own: of(0) }
  // A folder of "Hits" says no more than one of "One Shots" does.
  const says = (i: number) => of(i).some((one) => !isHit(one)) || parts[i].groups.length > 0
  const part = parts.findIndex((_, i) => i > 0 && says(i))
  if (part < 0) return { ...found, folder: null, list: null }
  const list = listIn(parts[part], part, of(part))
  if (list) return { ...found, folder: null, list }
  const others = of(part).filter((one) => !isLikeness(one, said) && !isRoleOf(one, said))
  return { ...found, folder: folderAt(parts, part, inOrder(others).at(0)), list: null }
}

/** How much a word counts for, by how particular it is and by where it stands. */
export const rankOf = ({ strength, part }: Said): number => strength * PLACE_WEIGHT[part]

/** The group that a part names. Of two the one that says more, and then the later. */
export const groupIn = ({ groups }: Part): SaidGroup | undefined =>
  [...groups].sort((a, b) => b.weight - a.weight || b.at - a.at).at(0)

/**
 * Whether a folder is one that sounds were sorted into: the one they lie in, or
 * one farther up that says that it holds loops or hits. Any other is the title
 * of a pack.
 */
export const isSorted = ({ parts, folder }: Reading): boolean =>
  folder !== null && (folder.isNear || parts[folder.part].loop !== null || folder.isPlain)

/** What says most in the folder that a sound was sorted into. */
export const sortedAs = (reading: Reading): Said | undefined =>
  isSorted(reading) ? reading.folder?.best : undefined

/**
 * The group of what lies in the folder that a sound was sorted into, where that is called after
 * it alone or says that it holds loops: "Keys", "Melody Loops". An instrument or a voice is also
 * believed at the end of a longer name, "Live Vocals", and the "Slow Bell" of a title is not.
 */
export function groupSorted(reading: Reading): SoundGroup | undefined {
  const { parts, folder } = reading
  if (!folder || !isSorted(reading)) return undefined
  const { best, part, isPlain, isCalled } = folder
  const isCalledSo = isPlain || (isCalled && best !== undefined && isMaker(best))
  if (!isCalledSo && parts[part].loop === null) return undefined
  if (best) return groupOf(best)
  const named = groupIn(parts[part])
  return named && named.weight >= 0.5 ? named.group : undefined
}

/** The believed one first: the most particular and nearest, and of two the later. */
export function inOrder(said: readonly Said[]): Said[] {
  return [...said].sort((a, b) => rankOf(b) - rankOf(a) || b.at - a.at)
}
