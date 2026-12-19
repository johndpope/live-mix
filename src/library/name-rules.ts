// Which of the families that a path names can be meant, where it names several: a
// guitar and a lead, a clap in a folder of vocals, a street in the title of a melody.
// Each rule here takes out the words that only say what a sound is like, what it does
// or what it is called, and says why, so that what is left is what the sound is.

import { type Part } from './name-parts'
import { type Piece } from './name-pieces'
import {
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

/** Whether a folder of a file, whatever else that is called, names what plays it as its own name does. */
const isPlayedIn = (reading: Reading): boolean => {
  const best = saidTwice(reading, isOfWhatIsCalled)
  return best !== undefined && isPlayer(best)
}

/** Whether it is kept under a wider word: hand drums with the toms, `Toms/Tom_Conga`, rims with the snares, a glockenspiel with the percussion. */
const isKeptUnder = (one: Said, { family }: Said): boolean =>
  (family === 'tom' && isNamedPercussion(one)) ||
  (family === 'snare' && one.family === 'rim') ||
  (family === 'percussion' && one.family === 'mallet')

/**
 * A tar is a lute, and a drum with a frame, and what a road is made of. It is the lute at the end
 * of a name, and where nothing else says what the sound is. Elsewhere it names nothing, and a
 * folder of hits holds hits.
 */
export const isNoLute = (one: Said, parts: readonly Part[], said: readonly Said[]): boolean =>
  one.word === 'tar' &&
  (isAmongDrums(parts) ||
    said.some((other) => other.family !== one.family && !canBeTitle(other)) ||
    parts[one.part].pieces.slice(one.end).some(isOfTitle))

/**
 * What a name says and a folder of it says too is what the sound is, and any other word is of
 * its title: a drum, an instrument, an impact. Somebody sings of a guitar or like one, and a
 * synth can rise. But a riser that a guitar plays is a riser, and "keys" and "percussion"
 * leave open which of them it is.
 */
const isBesides: Rule = (one, reading) => {
  if (DOES.has(one.tag) && isPlayedIn(reading)) return true
  const best = saidTwice(reading)
  if (!best) return false
  if (isMoveByName(one) || isKeptUnder(one, best)) return false
  const isSungBy = (other: Said) => isVoice(other) && isMaker(other)
  if (isSungBy(best) && reading.own.some(isSungBy) && groupOf(one) === 'tuned') return true
  if (!isKind(best)) return false
  return best.weight < 0.85 ? groupOf(one) !== groupOf(best) : one.family !== best.family
}

const CREATURES = new Set<string | undefined>('robot alien zombie monster creature'.split(' '))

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

/** What plays by itself and is no part that anything can play: an instrument, and a synth that is called one. */
const isInstrument = (word: Said): boolean =>
  groupOf(word) === 'tuned' &&
  (!isOf(ROLES, word) || (word.family === 'synth' && word.weight >= 0.6))

/**
 * A word for a voice says what an instrument sounds like, where the name has a word for that
 * too and lies in a folder of what plays notes: the vox of `Synth Loops/Vox Synth`. A choir is
 * one wherever it lies.
 */
const isLikeVoice: Rule = (one, reading) => {
  if (one.part > 0 || one.family !== 'voice' || !reading.own.some(isInstrument)) return false
  const best = sortedAs(reading)
  return best !== undefined && groupOf(best) === 'tuned'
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
  ...[isOfFolderOfLoops, isOnDrum, isStruck, isHandDrum, isLikeBoth, isPartOfSong],
  ...[isFirstName, isLikeVoice],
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
  if (isPlayedIn(reading)) return false
  const [{ key, tempo, note, pieces }] = reading.parts
  const isTune = isRound && (key !== null || tempo !== null)
  return !isTune && note?.value.midi == null && !pieces.slice(end).some(isOfTitle)
}

/**
 * What plays a rise, a fall or a sweep where nothing but the name of a file says that it is one.
 * A sound that is over too soon to lead anywhere is a note of that.
 */
export function playerOf(one: Said, reading: Reading): Said | undefined {
  if (!DOES.has(one.tag) || isAmongEffects(one, reading)) return undefined
  if (saidTwice(reading)?.family === one.family) return undefined
  return inOrder(reading.own.filter(isPlayer)).at(0)
}

/** The rise that the name of a file says of what plays it: that is what it is after all where the sound does nothing else. */
export const riseOf = (one: Said, { own }: Reading): Said | undefined =>
  isPlayer(one) ? own.find(({ family, tag }) => family === 'riser' && DOES.has(tag)) : undefined

/**
 * The folder of recordings of places in which an instrument is named. A rock and a creek are called
 * after one too, and after no pad, and neither has a key or a note.
 */
export function placeOf(one: Said, reading: Reading): Said | undefined {
  const place = sortedAs(reading)
  const { key, note } = reading.parts[0]
  const isPlayed = key !== null || note?.value.midi != null
  const isTitle = groupOf(one) === 'tuned' && !isOf(ROLES, one) && !isPlayed
  return isTitle && place && isRecorded(place) ? place : undefined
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
