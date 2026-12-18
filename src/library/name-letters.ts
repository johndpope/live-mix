// Which letters in a path are those of its pack, and not the short word that they are
// elsewhere: the SD of `Slow Drift/SD_96_Lantern` is no snare. Two of them are also
// what a drum machine labels a drum with, and of several such codes in one name the
// first says what the sound is, where no folder says that it is another drum.

import { type Part } from './name-parts'
import { ALSO, LISTED } from './name-pieces'
import {
  arePlayedApart,
  groupIn,
  isAmongDrums,
  isDrum,
  isDrumLoop,
  isKind,
  isMaker,
  isOf,
  isOfWhatIsCalled,
  type Reading,
  type Said,
  SCENES,
  sortedAs,
} from './name-said'
import { isKitCode } from './words'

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

/**
 * Whether the two letters of a drum that a name begins with are its pack's: another drum is named
 * after them, by a word or by what any machine is labelled with, and no folder names the first.
 */
const isBeforeDrum = (one: Said, { parts, said, own }: Reading): boolean =>
  isFirst(one, parts) &&
  said.every(({ part, family }) => part === 0 || family !== one.family) &&
  own.some(
    (other) =>
      isDrum(other) && other.family !== one.family && !(other.isCode && isKitCode(other.word)),
  )

/** Whether a name has the two letters of a drum before those of another: the first say what it is, and the rest which of them. */
const isLaterCode = (one: Said, reading: Reading): boolean =>
  reading.own.some(
    (other) => other.isCode && isDrum(other) && other.at < one.at && !isBeforeDrum(other, reading),
  )

/** Whether a folder of a sound names an instrument, or a drum that the two letters of a drum in its name are not. */
function isAgainstFolder(one: Said, reading: Reading): boolean {
  const { parts, said } = reading
  const best = sortedAs(reading)
  if (best && isMaker(best) && !isDrum(best)) return true
  // "Percussion" is a wide word, and says more than what only a kit is labelled with.
  const isNamed = (other: Said): boolean =>
    isMaker(other) || (other.family === 'percussion' && isKitCode(one.word))
  const drums = said.filter(
    (other) => other.part > 0 && isDrum(other) && isNamed(other) && isOfWhatIsCalled(other, parts),
  )
  // A hat is a cymbal, and is kept with them.
  const isOther = ({ family }: Said): boolean =>
    arePlayedApart([family, one.family]) && !(family === 'cymbal' && one.family === 'hat')
  return drums.length > 0 && drums.every(isOther)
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
      const isOther = isBeforeDrum(one, reading) || isLaterCode(one, reading)
      return file.key !== null || isOther || isAgainstFolder(one, reading)
    }
    const isInKey = file.key !== null && file.tempo !== null && !isNamed && !isAmongDrums(folders)
    return isInKey && /^\p{Lu}+$/u.test(file.pieces[at].text)
  }
  if (!isHead || isNamed) return false
  return best ? best.family !== 'synth' : folders.some((folder) => groupIn(folder))
}
