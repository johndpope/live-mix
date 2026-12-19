// What a path says a sound is, where its words name several things. Every family that
// is named is kept (./name-said.ts), and rules say which of them can be meant
// (./name-rules.ts).
//
// One name can mean two things. A kick and a snare in it are a beat when the
// sound goes round and one of the two when it does not, and no name says which,
// so it is read both ways and whoever knows more takes one.

import { isCodeOfPack, isOfPack, lettersOfPack } from './name-letters'
import { type Named, type Part } from './name-parts'
import { isNoLute, meantIn, placeOf, playerOf, riseOf } from './name-rules'
import {
  arePlayedApart,
  areSeveral,
  asBlow,
  asWave,
  canBeTitle,
  groupIn,
  groupOf,
  groupSorted,
  inOrder,
  isAskedOf,
  isBreak,
  isChord,
  isDrum,
  isDrumLoop,
  isEffectByName,
  isHit,
  isLikeness,
  isOf,
  listedIn,
  MOVES,
  PLACE_SURE,
  PLACE_WEIGHT,
  type Reading,
  readingOf,
  type Said,
  saidIn,
  SCENES,
  sortedAs,
} from './name-said'
import { SOUND_FAMILIES, type SoundFamily, type SoundGroup } from './types'

/** What a path says a sound is. */
export interface NamedKind {
  readonly family: Named<SoundFamily> | null
  /** The group alone, where the name says "drums" and not which. */
  readonly group: SoundGroup | null
  /** What its folder or its own name lists, "Snares & Claps", where nothing says which of them this is. */
  readonly among: readonly SoundFamily[]
  /** True where it can be a whole beat all the same: a street is the title of one too, and more than the kick may play in a "Kick Groove". */
  readonly mayBeBeat?: true
  /**
   * What it is where the sound does not bear that out: a "top" that has a tone is no drums where
   * nothing else says so, the "Horn Rise" that is over in a moment is a horn, and "Organ Creek"
   * with no tone in it is the creek.
   */
  readonly otherwise?: NamedKind
}

/** The families of a path, with those that can be meant of what is played once and of what goes round. */
export interface Families extends Reading {
  /** The believed one first. */
  readonly once: readonly Said[]
  readonly round: readonly Said[]
  /** What the name lists, "Snares & Claps", in the order it does. */
  readonly listedOnce: readonly SoundFamily[]
  readonly listedRound: readonly SoundFamily[]
}

/** The families that the parts of a path name, the file's own name first. */
export function familiesIn(parts: readonly Part[]): Families {
  const words = parts.map(saidIn)
  // A folder of subs or of drops is of blows where it lies among effects, as they are.
  const all = words.flatMap((some, i) => some.map((one) => asBlow(one, words.at(i + 1) ?? [])))
  const letters = lettersOfPack(parts, all)
  const others = letters ? all.filter((one) => !isOfPack(one, letters, parts)) : all
  const named = others.filter((one) => !isNoLute(one, parts, others))
  const read = readingOf(parts, named)
  const best = sortedAs(read)
  const around = best ? [best] : (read.list?.said ?? [])
  const said = read.said
    .filter((one) => !isCodeOfPack(one, read))
    .map((one, _, all) => asWave(asBlow(one, around), parts, all))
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
  return {
    ...{ ...reading, once: inOrder(meantIn(reading, false)), round: inOrder(meantIn(tuned, true)) },
    ...{ listedOnce: listedIn(reading, false), listedRound: listedIn(tuned, !isTuned) },
  }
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
/** What is called a chord, and has a key in full in its name. Without one the word is as often of a title. */
const IN_KEY = 0.7
/** The first of several that a name lists, where nothing says which of them it is. */
const LISTED = 0.55
/** What plays above the kick and the snare of a groove: one hit of its tops is one of these. */
const TOPS: readonly SoundFamily[] = ['hat', 'cymbal', 'shaker', 'percussion']
/** Something that plays chords, which would be named if it were a piano or a guitar. */
const CHORDS = { family: { value: 'synth', sure: 0.4 }, group: 'tuned', among: [] } as const

/** Packs of music whose chords are struck, however long the loop of them is. */
const STRUCK_THERE = new Set(['house', 'techno'])

/** Whether what goes round is chords by its path and nothing says what plays them, in a pack of such music. */
export const areStabs = (going: NamedKind, parts: readonly Part[]): boolean =>
  going.family === CHORDS.family &&
  parts.some(({ pieces }) => pieces.some(({ low }) => STRUCK_THERE.has(low)))

/** How sure a path is of a family by one of its words. */
const sureOf = ({ strength, part }: Said): number =>
  Math.round(92 * Math.pow(strength, 0.7) * PLACE_SURE[part]) / 100

const kind = (value: SoundFamily, sure: number): NamedKind => ({
  ...{ family: { value, sure }, group: null, among: [] },
})
const kindFrom = (one: Said): NamedKind => kind(one.family, sureOf(one))

/** What the families of a path say that the sound is, and what it is where the sound does not bear that out. */
export function kindOf(families: Families, about: About): NamedKind {
  const found = kindBy(families, about)
  const best = (about.isRound ? families.round : families.once).at(0)
  if (!best) return found
  const other = playerOf(best, families) ?? riseOf(best, families) ?? placeOf(best, families)
  if (other) return { ...found, otherwise: kindFrom(other) }
  if (best.word !== 'top') return found
  const without = (some: readonly Said[]) => some.filter((one) => one !== best)
  const { once, round } = families
  const others = { ...families, once: without(once), round: without(round) }
  return { ...found, otherwise: kindBy(others, about) }
}

/** What is over within a few seconds each time that it is struck, the room it rings in with it. */
export const STROKES: readonly SoundFamily[] = ['kick', 'snare', 'clap', 'hat', 'stab']

/**
 * What a path says beside the stroke that it calls a sound, for one that lasts longer than any
 * of them does: the build of a "Clap Build", also in a folder of claps. Null where it calls it none.
 */
export function lastingOf(families: Families, kind: NamedKind): NamedKind | null {
  const named = kind.family?.value
  if (named === undefined || !STROKES.includes(named)) return null
  const others = families.once.filter((one) => !isOf(STROKES, one))
  const does = families.own.filter((one) => isOf(MOVES, one) && !isHit(one))
  const [best] = others.length > 0 ? others : inOrder(does)
  if (best) return kindFrom(best)
  // Something that plays notes, and nobody says which.
  return named === 'stab' ? CHORDS : { family: null, group: 'drums', among: [] }
}

function kindBy(families: Families, about: About): NamedKind {
  const { isRound, hasKey, isInKey, hasTempo } = about
  const { parts, list } = families
  const meant = isRound ? families.round : families.once
  const best = meant.at(0)
  const beat = isRound ? beatOf(families) : null
  if (beat !== null) return kind('beat', beat)
  const listed = isRound ? families.listedRound : families.listedOnce
  if (listed.length > 1) {
    // Several drums that go round are a beat, and one alone is any of them.
    const areDrums = listed.every((family) => SOUND_FAMILIES[family] === 'drums')
    const isBeat = isRound && areDrums && arePlayedApart(listed)
    return isBeat ? kind('beat', BEAT) : { ...kind(listed[0], LISTED), among: listed }
  }
  if (best?.tag === 'top' && !isRound) return { family: null, group: 'drums', among: TOPS }
  if (best) {
    // A "top" in a folder of drum loops is as sure to be of drums as they are.
    const same = meant.filter(({ family }) => family === best.family).map(sureOf)
    if (best.family === 'beat' && groupIn(parts[0])?.group === 'drums') same.push(BEAT)
    if (isChord(best) && isInKey) same.push(IN_KEY)
    const found = kind(isHit(best) && hasKey ? 'stab' : best.family, Math.max(...same))
    return mayBeBeat(best, families, isRound) ? { ...found, mayBeBeat: true } : found
  }
  // These would be struck if it were played once.
  if (families.once.some(isChord)) return CHORDS
  const labelled = list && labelOf(parts[0], list.said)
  if (labelled) return kind(labelled.family, LABELLED)
  if (list) {
    const each = list.said.flatMap(({ family, tag }) => (tag === 'top' && !isRound ? TOPS : family))
    return { family: null, group: list.group, among: [...new Set(each)] }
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
 * and so is a break and all that lies in a folder of them, whatever leads it.
 */
function beatOf(families: Families): number | null {
  const { own, folder, round } = families
  const called = own.find(isBreak) ?? (folder?.isNear ? folder.best : undefined)
  const isLed = round.every((one) => isDrum(one) || isOf(SCENES, one))
  if (called && isBreak(called) && round.includes(called) && isLed) return sureOf(called)
  return areSeveral(own.filter((one) => round.includes(one))) ? BEAT : null
}

/** Words for drums that speak of several where one is named beside them. "Kit" alone is as often the title of a set. */
const WHOLE = new Set(['drums', 'drum kit'])
/** Drums that have nothing low in them, so that a bass drum heard in a loop of one is of the whole kit. */
const HIGH: readonly SoundFamily[] = ['hat', 'cymbal', 'shaker']
/** And the one that says so of a loop, and of all that lies in a folder, as in "Full Loops". */
const FULL = 'full'

/**
 * Whether what goes round can be a whole beat although its name says something else:
 * a place or a thing that may be its title, where nothing calls it an effect, or one
 * drum that a groove, a fill or the drums are named with. The top of a snare is a
 * snare, and a "Top Kick" is what plays on top, with a kick.
 */
function mayBeBeat(best: Said, families: Families, isRound: boolean): boolean {
  const { said, own, folder, parts } = families
  if (!isDrum(best)) {
    // What lies among hits is struck once, however many strokes are heard in it.
    const isStruck = !isRound && said.some((one) => isHit(one) && one.word.endsWith('s'))
    return canBeTitle(best) && !isStruck && !said.some(isEffectByName)
  }
  if (best.part > 0 || best.family === 'beat') return false
  const isWhole = (one: Said) =>
    one.family === 'beat' &&
    !isDrumLoop(one) &&
    !one.word.startsWith('topper') &&
    (one.word !== 'top' || one.at < best.at)
  const isAmong = folder?.isNear && folder.best && !isBreak(folder.best)
  const around = isAmong ? [...own, folder.best] : own
  const isFull = ({ pieces }: Part): boolean => pieces.some(({ low }) => low === FULL)
  // The sets of a pack have a number, and one that is called something is as often what plays.
  const isOfKit =
    isOf(HIGH, best) &&
    parts[0].pieces.some(({ low }, i, all) => low === 'kit' && all[i + 1]?.number === null)
  return (
    isOfKit ||
    around.some(isWhole) ||
    parts[0].groups.some(({ word }) => WHOLE.has(word)) ||
    isFull(parts[0]) ||
    (folder?.isNear === true && isFull(parts[folder.part]))
  )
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

/**
 * The families that a request names, the one that is meant first: the organ of an "organ
 * stab" before the way it is played, and what says only what it is like last.
 */
export function familiesAsked(part: Part): Said[] {
  const said = part.families.map((each) => ({ ...each, part: 0, strength: each.weight }))
  const isLike = (one: Said) => isLikeness(one, said)
  const isPlayedSo = (one: Said) => !isLike(one) && isAskedOf(one, said)
  return [
    ...inOrder(said.filter((one) => !isLike(one) && !isPlayedSo(one))),
    ...inOrder(said.filter(isPlayedSo)),
    ...inOrder(said.filter(isLike)),
  ]
}
