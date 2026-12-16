// What a path says a sound is, where its words name several things: a guitar and
// a lead, a clap in a folder of vocals, a street in the title of a melody. Every
// family that is named is kept, and the rules here say which of them can be
// meant and which only say what it is like, what it does or what it is called.
//
// One name can mean two things. A kick and a snare in it are a beat when the
// sound goes round and one of the two when it does not, and no name says which,
// so it is read both ways and whoever knows more takes one.

import { type Named, type Part, type SaidFamily, type SaidGroup } from './name-parts'
import { LISTED, type Piece } from './name-pieces'
import { SOUND_FAMILIES, type SoundFamily, type SoundGroup } from './types'
import { meaningOf } from './words'

/** What a path says a sound is. */
export interface NamedKind {
  readonly family: Named<SoundFamily> | null
  /** The group alone, where the name says "drums" and not which. */
  readonly group: SoundGroup | null
  /** What its folder says it holds, "Snares & Claps", where nothing says which of them this is. */
  readonly among: readonly SoundFamily[]
}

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
interface Reading {
  readonly parts: readonly Part[]
  readonly said: readonly Said[]
  /** What the name of the file says of it. */
  readonly own: readonly Said[]
  readonly folder: Folder | null
  readonly list: List | null
}

/** The families of a path, with those that can be meant of what is played once and of what goes round. */
export interface Families extends Reading {
  /** The believed one first. */
  readonly once: readonly Said[]
  readonly round: readonly Said[]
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
const ROLES: readonly SoundFamily[] = ['lead', 'pluck', 'stab', 'pad', 'synth']
/** Where a sound is from and what it is like. */
const SCENES: readonly SoundFamily[] = ['ambience', 'texture', 'noise', 'foley', 'effect']
/** What leads from one part of a piece to the next. */
export const MOVES: readonly SoundFamily[] = ['riser', 'fall', 'whoosh', 'impact']
/** Drums whose words are as often the words of a song: a beat, a clap, a ride. */
const SUNG: readonly SoundFamily[] = ['beat', 'clap', 'cymbal']

type Word = Pick<SaidFamily, 'family' | 'weight' | 'tag'>

const isOf = (families: readonly SoundFamily[], { family }: Word): boolean =>
  families.includes(family)
const groupOf = ({ family }: Word): SoundGroup => SOUND_FAMILIES[family]
const isDrum = (word: Word): boolean => groupOf(word) === 'drums'
const isVoice = (word: Word): boolean => groupOf(word) === 'voice'

/** Whether a word says what makes the sound, and can hardly mean anything else. */
const isMaker = (word: Word): boolean =>
  word.weight >= 0.85 &&
  (isOf(INSTRUMENTS, word) || isVoice(word) || (isDrum(word) && word.family !== 'beat'))

/** Whether it is a word for a place, a mood or a thing, which titles are made of too. "FX" is none, nor is a hiss. */
const canBeTitle = (word: Word): boolean =>
  word.tag !== undefined &&
  (word.family === 'foley' ||
    (isOf(['ambience', 'texture', 'effect', ...MOVES], word) && word.weight <= 0.8))

/** Whether it says that a place was recorded, which no title does. */
const isRecorded = ({ family, weight }: Word): boolean => family === 'ambience' && weight >= 0.85
/** Whether it is as often the word for something that happens: a ride, a crash, a fall. */
const canHappen = (word: Word): boolean => word.weight < 1 && isOf([...SUNG, ...MOVES], word)

/** Whether it is a word for nothing else than what leads to another part, as "riser" and "whoosh" are, and "drop" is not. */
const isMoveByName = (word: Word): boolean => isOf(MOVES, word) && word.tag === undefined

/** Whether it says what a sound is, and not who sings it, what it does, how it is made or where it is from. */
const isKind = (word: Word): boolean =>
  word.weight >= 0.8 &&
  !isVoice(word) &&
  !isOf([...ROLES, ...SCENES, 'beat'], word) &&
  (isMoveByName(word) || !isOf(MOVES, word))

/** "Chord" alone, which is a stab only when it is hit once. */
const isChord = ({ tag, weight }: Word): boolean => tag === 'chord' && weight < 0.5
/** "Hit" alone. */
const isHit = ({ tag }: Word): boolean => tag === 'hit'
const isBreak = ({ tag }: Word): boolean => tag === 'break' || tag === 'amen'
/** "Drum loop", "drum break", `drlp`. */
const isDrumLoop = ({ family, word }: SaidFamily): boolean =>
  family === 'beat' && word.startsWith('dr')

/**
 * Whether several different drums are named. One that is played in two ways is
 * one, and so is what one player has in two hands.
 */
function areSeveral(said: readonly Word[]): boolean {
  const drums = new Set(said.filter((one) => isDrum(one) && isMaker(one)).map((one) => one.family))
  if (drums.has('rim')) drums.delete('snare')
  if (drums.has('shaker')) drums.delete('percussion')
  return drums.size > 1
}

// --- What one part says ----------------------------------------------------------------------------

/** The families that a part names. Words for the same one add up: one for a place can be a title, and five are a place. */
function saidIn({ families, groups, pieces }: Part, part: number): Said[] {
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

/** What a folder says it holds, when that is several things: "Snares & Claps", or drums one after another. */
function listIn({ pieces, groups }: Part, part: number, said: readonly Said[]): List | null {
  const words: (Said | SaidGroup)[] = [...said, ...groups].sort((a, b) => a.at - b.at)
  const things = new Set(words.map((word) => ('family' in word ? word.family : word.group)))
  const isListed = words.some((word, i) => {
    const from = words[i - 1]?.end
    const between = from === undefined ? [] : pieces.slice(from, word.at + 1)
    return between.some(({ gap, low }) => LISTED.test(gap) || low === 'and')
  })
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
const isLikeness = (one: Said, said: readonly Said[]): boolean =>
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
const isRoleOf = (one: Said, said: readonly Said[]): boolean =>
  isOf(ROLES, one) &&
  said.some((other) => other.part === one.part && isMaker(other) && !canHappen(other))

/** Whether a piece of a name is a number, a tempo or a key, and no word as the 808 is. */
const isFigure = ({ number, use }: Piece): boolean =>
  use === null ? number !== null : use !== 'word'

/** Of each word in the name of a folder whether it says what is in there. Figures and words such as "samples" are left out. */
function wordsOf({ pieces, families, groups }: Part, best: Said | undefined): boolean[] {
  const kinds = best ? families.filter(({ family }) => family === best.family) : groups
  return pieces.flatMap((piece, i) =>
    isFigure(piece) || meaningOf(piece.low)?.nothing
      ? []
      : [kinds.some(({ at, end }) => i >= at && i < end)],
  )
}

function readingOf(parts: readonly Part[], said: readonly Said[]): Reading {
  const of = (part: number) => said.filter((one) => one.part === part)
  const found = { parts, said, own: of(0) }
  // A folder of "Hits" says no more than one of "One Shots" does.
  const says = (i: number) => of(i).some((one) => !isHit(one)) || parts[i].groups.length > 0
  const part = parts.findIndex((_, i) => i > 0 && says(i))
  if (part < 0) return { ...found, folder: null, list: null }
  const list = listIn(parts[part], part, of(part))
  if (list) return { ...found, folder: null, list }
  const others = of(part).filter((one) => !isLikeness(one, said) && !isRoleOf(one, said))
  const best = inOrder(others).at(0)
  const words = wordsOf(parts[part], best)
  const folder: Folder = {
    ...{ part, best, isNear: parts.slice(1, part).every(({ pieces }) => pieces.every(isFigure)) },
    ...{ isPlain: words.every(Boolean), isCalled: words.at(-1) === true },
  }
  return { ...found, folder, list: null }
}

// --- Which of them can be meant --------------------------------------------------------------------

/** How much a word counts for, by how particular it is and by where it stands. */
const rankOf = ({ strength, part }: Said): number => strength * PLACE_WEIGHT[part]

/** The group that a part names. Of two the one that says more, and then the later. */
export const groupIn = ({ groups }: Part): SaidGroup | undefined =>
  [...groups].sort((a, b) => b.weight - a.weight || b.at - a.at).at(0)

/**
 * Whether a folder is one that sounds were sorted into: the one they lie in, or
 * one farther up that says that it holds loops or hits. Any other is the title
 * of a pack.
 */
const isSorted = ({ parts, folder }: Reading): boolean =>
  folder !== null && (folder.isNear || parts[folder.part].loop !== null || folder.isPlain)

/** What says most in the folder that a sound was sorted into. */
const sortedAs = (reading: Reading): Said | undefined =>
  isSorted(reading) ? reading.folder?.best : undefined

/**
 * The group of what lies in the folder that a sound was sorted into, where that is called after
 * it alone or says that it holds loops: "Keys", "Melody Loops". An instrument or a voice is also
 * believed at the end of a longer name, "Live Vocals", and the "Slow Bell" of a title is not.
 */
function groupSorted(reading: Reading): SoundGroup | undefined {
  const { parts, folder } = reading
  if (!folder || !isSorted(reading)) return undefined
  const { best, part, isPlain, isCalled } = folder
  const isCalledSo = isPlain || (isCalled && best !== undefined && isMaker(best))
  if (!isCalledSo && parts[part].loop === null) return undefined
  if (best) return groupOf(best)
  const named = groupIn(parts[part])
  return named && named.weight >= 0.5 ? named.group : undefined
}

/** Says of a family that is named that it is not what is meant, but what that is like or what it is called. */
type Rule = (said: Said, reading: Reading, isRound: boolean) => boolean

/**
 * A street or a paper lantern is the name of a tune, or what a drum or an impact
 * was made of: beside a melody, chords, a synth or an 808, in a folder of music, of
 * one drum or of impacts, on a loop that has a key or a tempo, and in a kit that is
 * called after it. Among drums of all kinds and beats it can be what plays once, and
 * in a folder of such things it is one of them.
 */
const isTitle: Rule = (one, reading, isRound) => {
  const { parts, own, folder } = reading
  if (!canBeTitle(one)) return false
  if (own.some(isChord) || (groupIn(parts[0])?.weight ?? 0) >= 0.5) return true
  const isThing = isOf(['ambience', 'foley'], one)
  // Beside an 808 any such word is a title, and beside "synth" or "arp" a place or a thing: an
  // effect or a rumble may be what the synth makes. "Keys" and "stab" stand in titles too, and
  // "8 bit" can be what a recording has.
  const isBesideMachine = own.some(
    ({ family, weight, tag }) => tag === '808' || (family === 'synth' && weight >= 0.6 && isThing),
  )
  if (isBesideMachine) return true
  // A pack called after a thing holds what its files are called: the 808 of `Cedar Planes/808_C`.
  const isCalled = own.some((other) => !isOf([...SCENES, ...MOVES], other))
  if (one.part > 0 && isCalled) return true
  const isTuned = folder !== null && groupIn(parts[folder.part])?.group === 'tuned'
  const best = folder?.best
  // "Sweeps" are what lies in a folder, and "Fall" is a season.
  const isKindOf = (said: Said): boolean =>
    !isOf(SCENES, said) && (!canBeTitle(said) || said.word.endsWith('s'))
  const isOfKind = best
    ? isKindOf(best) && best.family !== one.family && (isRound || best.family !== 'beat')
    : isTuned || isRound
  const isKept = isSorted(reading) || folder?.isCalled === true
  // An effect or a hiss may go round at a tempo, and a door or a street does not, but for what
  // the name says and its folder is called after too: the rain of `Rain Loops/Rain 96`.
  const isOfFolder =
    folder !== null &&
    (folder.isPlain || parts[folder.part].loop !== null) &&
    best?.family === one.family &&
    own.some(({ family }) => family === one.family)
  const isInTime = isRound && parts[0].tempo !== null && !isOfFolder
  const isOfKit = parts.some(
    ({ key, families }, i) =>
      i > 0 && key !== null && families.some(({ word }) => word === one.word),
  )
  return (
    (isKept && isOfKind) || (isRound && parts[0].key !== null) || (isThing && (isInTime || isOfKit))
  )
}

/** A lead or a stab is of the instrument that is named with it, or that its folder is of. */
const isRole: Rule = (one, reading) => {
  if (isRoleOf(one, reading.said)) return true
  const best = sortedAs(reading)
  return isOf(ROLES, one) && best !== undefined && isMaker(best)
}

/**
 * A drum, an instrument or an impact that a name says and its folder says too is what
 * the sound is, and any other word is of its title. But a riser that a guitar plays is
 * a riser, and "keys" and "percussion" leave open which of them it is.
 */
const isBesides: Rule = (one, reading) => {
  const best = sortedAs(reading)
  const isSaid = best && isKind(best) && reading.own.some(({ family }) => family === best.family)
  if (!isSaid || isMoveByName(one)) return false
  return best.weight < 0.85 ? groupOf(one) !== groupOf(best) : one.family !== best.family
}

/**
 * A folder says no more than which, of a file or of a nearer folder that says
 * "drums" or "melody", and nothing that is not in a list of several.
 */
const isOfAnother: Rule = (one, reading, isRound) => {
  const { parts, own, list } = reading
  if (one.part === 0) return false
  if (list) {
    return one.part === list.part || !list.said.some(({ family }) => family === one.family)
  }
  const groups = parts.slice(0, one.part).map((part, i) => {
    const called = groupIn(part)
    return called && called.weight >= (i === 0 ? 0.9 : 1) ? called.group : undefined
  })
  // "Chords" says that it is music, and more than "FX" on the folder or a title farther up.
  const chord = own.find((other) => isChord(other) && !isRole(other, reading, isRound))
  if (chord && (isDrum(one) || rankOf(one) <= rankOf(chord))) groups[0] = 'tuned'
  const group = groups.find((each) => each !== undefined)
  if (group === 'drums') return !isDrum(one)
  return group === 'tuned' && (isDrum(one) || isOf([...SCENES, ...MOVES], one))
}

/** A clap, a lead or a drop in a folder of voices is sung, and so is a break or an "ohh" that a voice is named with. */
const isSung: Rule = (one, reading) => {
  const { own, folder } = reading
  const best = isDrum(one) ? sortedAs(reading) : folder?.best
  // Among drums this is an open hat.
  const isOhh = one.word === 'ohh'
  const isEvent = isOf(MOVES, one) && !isMoveByName(one)
  const isSong = isOhh || isEvent || isOf([...SUNG, ...ROLES, ...SCENES], one)
  if (isSong && !isDrumLoop(one) && best && isVoice(best) && isMaker(best)) return true
  const isWord = isOhh || one.family === 'beat'
  return isWord && own.some((other) => isVoice(other) && isMaker(other))
}

/**
 * A break, a fill or a groove is of the synth or the whoosh that is named with it, where
 * neither it nor its folder says that it is of drums. Those of an 808 can be of the machine.
 */
const isBreakOfOther: Rule = (one, reading) =>
  one.family === 'beat' &&
  one.tag !== undefined &&
  !isDrumLoop(one) &&
  sortedAs(reading)?.family !== 'beat' &&
  reading.own.some(
    (other) => (groupOf(other) === 'tuned' && other.tag !== '808') || isMoveByName(other),
  )

/** A ride, a crash or a fall in a recording of a place, or among them, is what happened there. */
const isOfPlace: Rule = (one, { said, folder }) => {
  const isAmong = folder?.best !== undefined && isOf(SCENES, folder.best)
  return (
    canHappen(one) &&
    said.some((place) => isRecorded(place) && (place.part === one.part || isAmong))
  )
}

/** An impact says how hard a drum is hit that is named with it, or that its folder is of, and bells are on one. */
const isOnDrum: Rule = (one, reading) => {
  if (!isOf(['impact', 'bell'], one)) return false
  const best = sortedAs(reading)
  if (best?.family === one.family) return false
  const others = best ? [...reading.own, best] : reading.own
  return others.some(
    (other) =>
      (isDrum(other) && isMaker(other)) ||
      // A boom is what a long sub bass makes.
      (other.tag === '808' && one.weight < 1),
  )
}

/** Nothing that goes round is a hit or a chord that is struck, and drums that build up are those drums. */
const isStruck: Rule = (one, { own }, isRound) =>
  isRound && (isChord(one) || isHit(one) || (one.tag === 'build' && own.some(isDrum)))

/**
 * Beside "drums" in the name of a file any other word is of its title, or says what is
 * in them too: the organ of `Organ Lantern Drums`. An effect or a riser is one that drums
 * play, and what is listed with them or has a key is no part of a title.
 */
const isBesideDrums: Rule = (one, { parts: [file], own }) =>
  !isDrum(one) &&
  !isMoveByName(one) &&
  one.family !== 'effect' &&
  groupIn(file)?.word === 'drums' &&
  file.key === null &&
  file.note === null &&
  listIn(file, 0, own) === null &&
  !file.pieces.some(({ low }) => low === 'with')

const RULES: readonly Rule[] = [
  isBesideDrums,
  (one, { said }) => isLikeness(one, said),
  ...[isBesides, isTitle, isOfAnother, isSung, isBreakOfOther, isOfPlace, isRole],
  ...[isOnDrum, isStruck],
]

/** The believed one first: the most particular and nearest, and of two the later. */
function inOrder(said: readonly Said[]): Said[] {
  return [...said].sort((a, b) => rankOf(b) - rankOf(a) || b.at - a.at)
}

/**
 * Two capitals that label a drum are the code of a pack beside a key, and in a
 * folder of an instrument or of voices: the CP of `Strings/CP3_90` is no clap.
 * Two letters that stand for a drum everywhere, as SD does, are one only where
 * that folder begins with them too.
 */
function isCodeOfPack({ part, word, isCode, ...one }: Said, reading: Reading): boolean {
  const [file, ...folders] = reading.parts
  if (part > 0 || !isDrum(one)) return false
  if (isCode && file.key !== null) return true
  const isShared = word.length === 2 && folders.some(({ pieces }) => pieces[0]?.low === word)
  const best = sortedAs(reading)
  return (isCode || isShared) && best !== undefined && isMaker(best) && !isDrum(best)
}

/** The families that the parts of a path name, the file's own name first. */
export function familiesIn(parts: readonly Part[]): Families {
  const read = readingOf(parts, parts.flatMap(saidIn))
  const said = read.said.filter((one) => !isCodeOfPack(one, read))
  const reading = { ...read, said, own: said.filter(({ part }) => part === 0) }
  // What goes round and has a key is no drum where something in its name plays notes: the ride
  // of `Ride_Home_Lead_Cm` is of its title, and so is the hat of the folder it lies in. Nor is
  // it one in a folder of what plays notes, or is sung.
  const hasKey = parts[0].key !== null || parts[0].note?.value.midi === null
  const { own } = reading
  const sorted = groupSorted(reading)
  const isOfNotes =
    own.some((one) => groupOf(one) === 'tuned') || sorted === 'tuned' || sorted === 'voice'
  const isTuned = hasKey && isOfNotes && !own.some(isDrumLoop)
  const tuned = isTuned
    ? readingOf(
        parts,
        said.filter((one) => !isDrum(one)),
      )
    : reading
  const meant = (from: Reading, isRound: boolean) =>
    inOrder(from.said.filter((one) => !RULES.some((isOut) => isOut(one, from, isRound))))
  return { ...reading, once: meant(reading, false), round: meant(tuned, true) }
}

// --- What it is, once and round ----------------------------------------------------------------------

/** What else is known of a name that tells what its families mean. */
interface About {
  /** Whether the sound goes round. */
  readonly isRound: boolean
  /** Whether the name has a key or a letter, as a chord has and a blow has not. */
  readonly hasKey: boolean
  /** Whether it has a key in full, or goes round and has a letter with its sign: no drum has either that does not say what it is. */
  readonly isInKey: boolean
  /** Whether it has a tempo, as a beat has and a single drum has not. */
  readonly hasTempo: boolean
}

/** Several drums together, by a word for them all or by one for each. */
const BEAT = 0.8
/** One of the things in a folder, by the first letters of it. */
const LABELLED = 0.75
/** What plays above the kick and the snare of a groove: one hit of its tops is one of these. */
const TOPS: readonly SoundFamily[] = ['hat', 'cymbal', 'shaker', 'percussion']
/** Something that plays chords, which would be named if it were a piano or a guitar. */
const CHORDS = { family: { value: 'synth', sure: 0.4 }, group: 'tuned', among: [] } as const

/** How sure a path is of a family by one of its words. */
const sureOf = ({ strength, part }: Said): number =>
  Math.round(92 * Math.pow(strength, 0.7) * PLACE_SURE[part]) / 100

const kind = (value: SoundFamily, sure: number): NamedKind => ({
  ...{ family: { value, sure }, group: null, among: [] },
})

/** What the families of a path say that the sound is. */
export function kindOf(families: Families, about: About): NamedKind {
  const { isRound, hasKey, isInKey, hasTempo } = about
  const { parts, list } = families
  const best = (isRound ? families.round : families.once).at(0)
  const beat = isRound ? beatOf(families) : null
  if (beat !== null) return kind('beat', beat)
  if (best?.tag === 'top' && !isRound) return { family: null, group: 'drums', among: TOPS }
  if (best) return kind(isHit(best) && hasKey ? 'stab' : best.family, sureOf(best))
  // These would be struck if it were played once.
  if (families.once.some(isChord)) return CHORDS
  const labelled = list && labelOf(parts[0], list.said)
  if (labelled) return kind(labelled.family, LABELLED)
  if (list) {
    const among = [...new Set(list.said.map(({ family }) => family))]
    return { family: null, group: list.group, among }
  }
  const [group] = parts
    .flatMap((each, i) => {
      const found = groupIn(each)
      return found ? [{ group: found.group, rank: found.weight * PLACE_WEIGHT[i] }] : []
    })
    .sort((a, b) => b.rank - a.rank)
    .map((each) => each.group)
  if (group === 'drums' && (isRound || hasTempo)) return kind('beat', BEAT)
  return { family: null, group: group ?? (isInKey ? 'tuned' : null), among: [] }
}

/**
 * How sure it is that what goes round is a beat, or null: several drums are one,
 * and so is a break and all that lies in a folder of them, whatever leads it, but
 * for what is called the loop of one drum.
 */
function beatOf({ parts: [{ pieces }], own, folder, round }: Families): number | null {
  const isOfOne = own.some(({ end }) => pieces[end]?.low === 'loop')
  const called = own.find(isBreak) ?? (folder?.isNear && !isOfOne ? folder.best : undefined)
  const isLed = round.every((one) => isDrum(one) || isOf(SCENES, one))
  if (called && isBreak(called) && round.includes(called) && isLed) return sureOf(called)
  return areSeveral(own.filter((one) => round.includes(one))) ? BEAT : null
}

/** Which of the things in a folder a file is by the first letters of one of them: `CL 4` among snares and claps. */
function labelOf({ pieces }: Part, listed: readonly Said[]): Said | undefined {
  for (const { low, number, use } of pieces) {
    if (number !== null || use !== null || low.length < 2) continue
    const found = listed.filter(({ word }) => word.startsWith(low))
    if (found.length === 1) return found[0]
  }
  return undefined
}

/** The families that a request names, the one that is meant first, and those that say what it is like last. */
export function familiesAsked(part: Part): Said[] {
  const said = part.families.map((each) => ({ ...each, part: 0, strength: each.weight }))
  const isLike = (one: Said) => isLikeness(one, said)
  const others = said.filter((one) => !isLike(one))
  return [...inOrder(others), ...inOrder(said.filter(isLike))]
}
