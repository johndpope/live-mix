// Which of the families that a path names can be meant, where it names several: a
// guitar and a lead, a clap in a folder of vocals, a street in the title of a melody.
// Each rule here takes out the words that only say what a sound is like, what it does
// or what it is called, and says why, so that what is left is what the sound is.

import { type Part } from './name-parts'
import { ALSO, LISTED, type Piece } from './name-pieces'
import {
  arePlayedApart,
  canBeTitle,
  canHappen,
  EFFECTS,
  groupIn,
  groupOf,
  inOrder,
  isAmongDrums,
  isBreak,
  isChord,
  isDrum,
  isDrumLoop,
  isEffectByName,
  isFigure,
  isHit,
  isKind,
  isLikeness,
  isMaker,
  isMoveByName,
  isNamedPercussion,
  isOf,
  isOfWhatIsCalled,
  isPlayer,
  isRecorded,
  isRoleOf,
  isSorted,
  isVoice,
  listedIn,
  MOVES,
  OF_SONGS,
  rankOf,
  type Reading,
  ROLES,
  type Said,
  saidTwice,
  SCENES,
  sortedAs,
} from './name-said'
import { type SoundFamily } from './types'
import { characterOf, meaningOf } from './words'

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
  const isCalled = own.some((other) => !isOf(EFFECTS, other))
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

/** Words for what a sound does that a title has as well: a rise, a fall. "Drop" and "lift" are more often of a title. */
const DOES = new Set<string | undefined>(['rise', 'fall', 'sweep'])

/** Whether it is kept under a wider word: hand drums with the toms, `Toms/Tom_Conga`, rims with the snares, a glockenspiel with the percussion. */
const isKeptUnder = (one: Said, { family }: Said): boolean =>
  (family === 'tom' && isNamedPercussion(one)) ||
  (family === 'snare' && one.family === 'rim') ||
  (family === 'percussion' && one.family === 'mallet' && one.weight === 1)

/**
 * What a name says and a folder of it says too is what the sound is, and any other word is of
 * its title: a drum, an instrument, an impact. Somebody sings of a guitar or like one, and a
 * synth can rise. But a riser that a guitar plays is a riser, and "keys" and "percussion"
 * leave open which of them it is.
 */
const isBesides: Rule = (one, reading) => {
  const best = saidTwice(reading)
  if (!best || isMoveByName(one) || isKeptUnder(one, best)) return false
  const isSungBy = (other: Said) => isVoice(other) && isMaker(other)
  if (isSungBy(best) && reading.own.some(isSungBy) && groupOf(one) === 'tuned') return true
  if (isPlayer(best) && DOES.has(one.tag)) return true
  if (!isKind(best)) return false
  return best.weight < 0.85 ? groupOf(one) !== groupOf(best) : one.family !== best.family
}

const CREATURES = new Set<string | undefined>(
  'robot alien zombie monster creature beast'.split(' '),
)

/**
 * A monster is what an instrument is like, wherever one is named and nothing says that it is an
 * effect, and so is a laser that has a note with its octave. A growl names no instrument.
 */
const isCreature: Rule = (one, { parts, said }) => {
  const isNamed = (other: Said) =>
    isPlayer(other) && (other.tag === undefined || other.weight >= 0.85)
  return (
    (CREATURES.has(one.tag) || (canBeTitle(one) && parts[0].note?.value.midi != null)) &&
    !said.some(isEffectByName) &&
    said.some((other) => isNamed(other) && isOfWhatIsCalled(other, parts))
  )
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
  return group === 'tuned' && (isDrum(one) || isOf(EFFECTS, one))
}

/** A clap, a lead or a drop in a folder of voices is sung, and so is a break or an "ohh" that a voice is named with. */
const isSung: Rule = (one, reading) => {
  const { own, folder } = reading
  const best = isDrum(one) ? sortedAs(reading) : folder?.best
  // Among drums this is an open hat.
  const isOhh = one.word === 'ohh'
  const isEvent = isOf(MOVES, one) && !isMoveByName(one)
  const isSong = isOhh || isEvent || isOf(OF_SONGS, one)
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

/** What stands after the word for a drum where it is all that plays: a loop of it, or what is put on top of a beat. */
const OF_ONE = new Set('loop loops topper toppers layer layers'.split(' '))

/** Whether a name calls a sound the loop of one drum: `Hat Loop`, and the `Claps57 Topper` that has a number between. */
const isLoopOfOne = ({ parts: [{ pieces }], own }: Reading): boolean =>
  own.some(({ end }) =>
    OF_ONE.has(pieces.slice(end).find(({ number }) => number === null)?.low ?? ''),
  )

/**
 * A folder of drum loops holds those of single drums as well, and their names say of which.
 * What lies in one of breaks is a break, whatever leads it, but for the loop of one drum.
 */
const isOfFolderOfLoops: Rule = (one, reading) =>
  one.part > 0 &&
  one.family === 'beat' &&
  (!isBreak(one) || isLoopOfOne(reading)) &&
  reading.own.some((other) => isDrum(other) && other.family !== 'beat' && other.weight >= 0.7)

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
  listedIn({ parts: [file], own }, true).length === 0 &&
  !file.pieces.some(({ low }) => low === 'with')

/** "Tom" beside a conga or a djembe says how that is used. */
const isHandDrum: Rule = (one, { own }) => one.family === 'tom' && own.some(isNamedPercussion)

/** What plays as low as a bass where that is said in front of it: a bass clarinet. */
const PLAYS_LOW: readonly SoundFamily[] = ['winds', 'brass']

/** Two instruments in one word are what a synth is like, in a folder of synths: the flute and the guitar of "fluteguitar". */
const isLikeBoth: Rule = (one, reading) =>
  one.front !== undefined &&
  !(one.front === 'bass' && isOf(PLAYS_LOW, one)) &&
  !isOf(ROLES, { family: one.front, weight: 1, tag: undefined }) &&
  sortedAs(reading)?.family === 'synth'

/** The drop that goes round among basses is a part of a song, and the bass that is played there. */
const isPartOfSong: Rule = (one, reading, isRound) =>
  isRound && one.family === 'fall' && one.tag === 'drop' && sortedAs(reading)?.family === 'bass'

/** "Tom" in the title of a pack is the first name of who made it, where a word follows that says nothing of a sound. */
const isFirstName: Rule = (one, { parts }) => {
  const next = parts[one.part].pieces.at(one.end)
  const isName = next !== undefined && isOfTitle(next) && !meaningOf(next.low)
  return one.part > 1 && one.word === 'tom' && isName
}

const RULES: readonly Rule[] = [
  isBesideDrums,
  (one, { said }) => isLikeness(one, said),
  ...[isBesides, isCreature, isTitle, isOfAnother, isSung, isBreakOfOther, isOfPlace, isRole],
  ...[isOfFolderOfLoops, isOnDrum, isStruck, isHandDrum, isLikeBoth, isPartOfSong, isFirstName],
]

/** Whether a piece of a name can go on with a title: no figure, and not how long or how dark a sound is, nor that it is an effect. */
function isOfTitle(piece: Piece): boolean {
  if (isFigure(piece) || piece.low.length < 2 || characterOf(piece.low).length > 0) return false
  const { family, nothing, loop } = meaningOf(piece.low) ?? {}
  return !nothing && !loop && family !== 'effect'
}

const isAmongEffects = (one: Said, { said }: Reading): boolean =>
  said.some((other) => other !== one && isOf(['effect', ...MOVES], other) && isEffectByName(other))

/**
 * Whether the name of a file says of a sound what it does: by a word for nothing else, as in
 * "Vocal Riser" and "Reverse Cymbal", or by one that stands right after what plays it, as in
 * "String Rise". What a trumpet calls a fall is the end of a note, and an 808 falls by itself.
 * Where neither its folder nor another word says that it is an effect, such a word is of the
 * title in a folder of what plays it, where more words follow, where the name has a note with
 * its octave, and on what goes round at a tempo or in a key.
 */
function isDone(one: Said, reading: Reading, isRound: boolean): boolean {
  const { own } = reading
  if (one.part > 0 || one.family === 'impact' || !isOf(MOVES, one)) return false
  const { tag, at, end } = one
  if (tag === undefined || tag === 'reverse') return true
  const falls = (other: Said) => isOf(['brass', 'winds'], other) || other.tag === '808'
  const isPlayed = own.some(
    (other) =>
      other.end === at &&
      isPlayer(other) &&
      other.weight >= 0.6 &&
      !(tag === 'fall' && falls(other)),
  )
  if (!DOES.has(tag) || !isPlayed) return false
  if (isAmongEffects(one, reading)) return true
  const best = saidTwice(reading)
  if (best && isPlayer(best)) return false
  const [{ key, tempo, note, pieces }] = reading.parts
  const isTune = isRound && (key !== null || tempo !== null)
  return !isTune && note?.value.midi == null && !pieces.slice(end).some(isOfTitle)
}

/**
 * What plays a rise, a fall or a sweep where nothing but the name of a file says that it is one.
 * A sound that is over too soon to lead anywhere is a note of that.
 */
export function playerOf(one: Said, reading: Reading): Said | undefined {
  if (one.part > 0 || !DOES.has(one.tag) || isAmongEffects(one, reading)) return undefined
  if (saidTwice(reading)?.family === one.family) return undefined
  return inOrder(reading.own.filter(isPlayer)).at(0)
}

/**
 * The families named that can be what is meant. What a sound does says more than what it is
 * made of and than all that its folders say.
 */
export function meantIn(reading: Reading, isRound: boolean): Said[] {
  const does = reading.own.filter((one) => isDone(one, reading, isRound))
  return reading.said.filter(
    (one) =>
      does.includes(one) ||
      (!(does.length > 0 && isPlayer(one)) && !RULES.some((isOut) => isOut(one, reading, isRound))),
  )
}

// --- The letters of a pack -------------------------------------------------------------------

/** No pack puts more letters than this in front of its names. */
const MOST_LETTERS = 3

/** Whether a word is the first of its part, but for numbers. */
const isFirst = ({ part, at }: Said, parts: readonly Part[]): boolean =>
  parts[part].pieces.slice(0, at).every(({ number }) => number !== null)

/** Whether letters are the first of a folder's words, SD for "Slow Drift" and "SD - Slow Drift". "HHs" is one word. */
function areInitials(letters: string, { pieces }: Part): boolean {
  const words = pieces.filter(
    ({ low, number }, i) =>
      number === null && low !== letters && (low.length > 1 || pieces[i + 1]?.gap !== ''),
  )
  const initials = words.map(({ low }) => low[0]).join('')
  return initials.startsWith(letters)
}

/** Whether letters are written as a word is: "Gtr" is short for one, where those of a pack are all in capitals or all small. */
const isWord = ({ part, at }: Said, parts: readonly Part[]): boolean =>
  /^\p{Lu}\p{Ll}/u.test(parts[part].pieces[at].text)

/**
 * The letters that a pack puts in front of all its names, where they are short for a sound
 * elsewhere: the SD of `Slow Drift/SD_96_Lantern`, which is no snare. A folder tells. Its own
 * words begin with them, or it begins with them itself and goes on to name another thing, as
 * `SD_Drum_Loops` does. Where a folder names what they are short for, or is of drums and says
 * no more than that, they are what they are elsewhere. A pack can also have them in front of
 * its folders alone.
 */
export const lettersOfPack = (
  parts: readonly Part[],
  said: readonly Said[],
): Pick<Said, 'word'> | undefined => said.find((one) => areOfPack(one, parts, said))

function areOfPack(letters: Said, parts: readonly Part[], said: readonly Said[]): boolean {
  const { word, family, tag, part } = letters
  const isShort = word.length < MOST_LETTERS
  const isOwn = part === 0
  if (word.length > MOST_LETTERS || family === 'effect' || isWord(letters, parts)) return false
  if (!isOwn && !isShort) return false
  const others = said.filter((one) => !isOfPack(one, letters, parts))
  if (others.some((one) => one.family === family)) return false
  // Three can be a word in full: vocal effects are of a voice, and "Hat Strings" are a title.
  const isInFull = !isShort && (word === family || word === 'vox' || tag !== undefined)
  // The rest of such a folder is in words. `BD_SD_Loops` has two drums in it, and so has
  // "HH Shaker Loops" where the name in it does not begin with the letters too.
  const isOther = (one: Said): boolean => {
    if (one.word.length <= MOST_LETTERS) return false
    if (isDrumLoop(one)) return true
    const isNamed = isMaker(one) || isKind(one)
    return isDrum(one) && isDrum(letters) ? isOwn && isNamed : isShort || isNamed
  }
  // Among drums the letters of one are that drum, where nothing else is named.
  const canBeInitials = others.length > 0 || !(isDrum(letters) && isAmongDrums(parts))
  for (const [i, folder] of parts.slice(1).entries()) {
    const [first, next] = folder.pieces.filter(({ number }) => number === null)
    // A folder that is called by them and nothing else holds what they are short for.
    if (first?.low === word && !next) return false
    if (canBeInitials && areInitials(word, folder)) return true
    // "HH & Shaker" are two things.
    const isListed = next && (LISTED.test(next.gap) || ALSO.has(next.low))
    if (first?.low !== word || isListed || isInFull) continue
    if (others.some((one) => one.part === i + 1 && isOther(one))) return true
    const isNothing = others.length === 0 && !isDrum(letters)
    if (isShort && (folder.groups.length > 0 || isNothing)) return true
  }
  return false
}

/** Whether a word is the letters of its pack, in front of a name or of a folder, or beside the words that they stand for. */
export const isOfPack = (
  one: Said,
  letters: Pick<Said, 'word'> | undefined,
  parts: readonly Part[],
): boolean =>
  one.word === letters?.word &&
  (isFirst(one, parts) || (one.part > 0 && areInitials(one.word, parts[one.part])))

/** Whether a name has the two letters of a drum before those of another: the first say what it is, and the rest which of them. */
const isLaterCode = (one: Said, { own }: Reading): boolean =>
  own.some((other) => other.isCode && isDrum(other) && other.at < one.at)

/** Whether a folder of a sound names an instrument, or a drum that the two letters of a drum in its name are not. */
function isAgainstFolder(one: Said, reading: Reading): boolean {
  const { parts, said } = reading
  const best = sortedAs(reading)
  if (best && isMaker(best) && !isDrum(best)) return true
  const drums = said.filter(
    (other) => other.part > 0 && isDrum(other) && isMaker(other) && isOfWhatIsCalled(other, parts),
  )
  const nearest = drums.filter(({ part }) => part === drums[0].part)
  return nearest.length > 0 && nearest.every(({ family }) => arePlayedApart([family, one.family]))
}

/**
 * Whether two letters in the name of a file are a code of its pack, though no folder begins
 * with them, and not the word that they are short for elsewhere. In front of a name they are
 * where a folder says that the sound is another thing. Those of a drum are a drum's among
 * drums, and wherever nothing else is named, but beside a key: a kick can be tuned to a note,
 * and has no key in full at a tempo.
 */
export function isCodeOfPack(one: Said, reading: Reading): boolean {
  const { part, word, at, isCode } = one
  const { parts, said } = reading
  const [file, ...folders] = parts
  if (part > 0 || word.length !== 2 || isOf(SCENES, one)) return false
  const isHead = isFirst(one, parts)
  if (!isHead && !isCode) return false
  const best = sortedAs(reading)
  const isNamed = said.some((other) => other.part > 0 && other.family === one.family)
  if (isDrum(one)) {
    // The machines that are labelled so have these two for a clap or a rim, and any drummer the others.
    if (isCode) {
      return file.key !== null || isLaterCode(one, reading) || isAgainstFolder(one, reading)
    }
    const isInKey = file.key !== null && file.tempo !== null && !isNamed && !isAmongDrums(folders)
    return isInKey && /^\p{Lu}+$/u.test(file.pieces[at].text)
  }
  if (!isHead || isNamed) return false
  return best ? best.family !== 'synth' : folders.some((folder) => groupIn(folder))
}
