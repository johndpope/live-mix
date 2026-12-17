// What an instrument is: a kit, or one of the families that a sound can be of.
// Its own name says so best, then what its sounds are called, then its folder,
// and last what they sound like. But what a word says has to be true of
// something that lies on the keys so: a triangle that is played over seven
// octaves is the shape of a wave, and Tom can be a singer.

import { readWords } from '../names'
import { areWide, havePitch, isWide } from '../playable'
import {
  type Fact,
  type LibraryInstrument,
  type LibrarySound,
  SOUND_FAMILIES,
  type SoundFamily,
} from '../types'
import { singular } from '../words'
import { hasNotes, notesHeard, type SoundOf } from './heard-notes'

/** What is known of an instrument before anybody has said what it is. */
export interface Unnamed extends Pick<LibraryInstrument, 'name' | 'made' | 'zones'> {
  /** The folder it lies in, as a path. */
  readonly folder: string
  readonly sounds: readonly LibrarySound[]
}

type Claim = Fact<SoundFamily>

/** How sure a word is in the instrument's own name, and how much less so in its folder, and again in each around that. */
const BY_NAME = 0.92
const BY_FOLDER = 0.75
/** How particular the word "drums" is, beside those that name a family. */
const DRUMS = 0.8
/** How sure it is that a thing is a drum of some kind where no more is said than that it is of the drums. */
const SOME_DRUM = 0.5
/** How sure a kit is by what its drums are called, and by what they were taken for. */
const KIT = { name: 0.9, sound: 0.5 } as const
/** What has notes, where nothing that can be true says more of it. */
const HAS_NOTES: Claim = { value: 'synth', from: 'sound', sure: 0.3 }
/** Drums of which one kind has a larger part of the keys than this are of that kind, and no kit. */
const MOST_KEYS = 3 / 4
/** These are of one kind: a drum and its rim, and what is struck or shaken with the hands. */
const KINDS: Partial<Record<SoundFamily, SoundFamily>> = {
  ...{ rim: 'snare', clap: 'percussion', shaker: 'percussion' },
}
/** No drum is there for so many keys. A set of timpani has two octaves, and a few keys beside them. */
const DRUMS_REACH = 27
/** What is called an upright is one of these: the first where nothing says which. */
const UPRIGHTS: readonly SoundFamily[] = ['piano', 'bass']
/** A bass that is one begins under G1 and has no recording of a note over C5. */
const OF_A_BASS = { under: 31, upTo: 72 }
/** How particular the word is where the notes tell which of the two it is, and where they leave it open. */
const UPRIGHT = { told: 0.8, open: 0.55 }
/** A drum whose skin is tuned is called one of these. A kick is none: hardly more is heard of it than one partial. */
const HAVE_SKINS: readonly SoundFamily[] = ['tom', 'percussion', 'kit']

const groupOf = ({ value }: Claim) => SOUND_FAMILIES[value]
const isOfDrums = (claim: Claim): boolean => groupOf(claim) === 'drums'
const isEffect = (claim: Claim): boolean => groupOf(claim) === 'effects'
/** Somebody said it, of most of its sounds where it is said of those. */
const isTold = ({ from, sure }: Claim): boolean =>
  (from === 'person' || from === 'model') && sure > 1 / 2
/** Nothing but the samples says it. */
const isGuessed = ({ from }: Claim): boolean => from === 'sound'
const rounded = (sure: number): number => Math.round(100 * sure) / 100

/** What a sound is as a part of an instrument: what was only heard in it counts for less than what the whole is called. */
const asPartOf = (family: Claim, sound: LibrarySound): Claim =>
  isGuessed(sound.family) && !isGuessed(family) ? family : sound.family

/** The family of an instrument, or that it is a kit. */
export function familyOf({ name, made, zones, folder, sounds }: Unnamed): Fact<SoundFamily> {
  const known = new Map(sounds.map((sound) => [sound.id, sound]))
  const soundOf: SoundOf = (id) => known.get(id)
  const { isFar, isTuned } = shapeOf(zones, soundOf)
  const ofSounds = familiesOf(sounds)
  const called = calledIn(ofSounds)
  const saidIn = (text: string, sure: number): Claim[] => [
    ...wordsIn(text, sure),
    ...asUpright(text, sure, zones, ofSounds),
  ]
  const inName = saidIn(name.replaceAll('/', ' '), BY_NAME)
  const inFolders = folder
    .split('/')
    .reverse()
    .flatMap((text, up) => saidIn(text, BY_NAME * BY_FOLDER ** (up + 1)))

  // The files of a set have its name, and somebody can have said of them what they are.
  const own = made === 'names' ? [...called, ...inName] : [...inName, ...called]
  const named = [...own, ...inFolders]
  // A pack is called after a place or a mood as often as not, which what has notes is none of.
  const fitting = named.filter((claim) => own.includes(claim) || !(isTuned && isEffect(claim)))
  const ofDrums = isTuned ? undefined : named.find(({ value }) => value === 'kit')
  const claims: Claim[] = [
    ...fitting,
    ...(ofDrums ? [{ ...ofDrums, value: 'percussion' as const, sure: SOME_DRUM }] : []),
    ...ofSounds.slice(called.length),
  ]

  // What most of its sounds are called says nothing of those that are called nothing.
  const asWhole = (claim: Claim): Claim =>
    ofSounds.includes(claim) ? { ...claim, from: 'sound' } : claim
  const can = claims.filter((claim) => {
    if (isTold(claim)) return true
    // That nobody knows what a sound is takes nothing away from its notes.
    if (claim.value === 'unknown') return !isTuned && !isFar
    if (claim.value === 'kit') return kitOf(zones, claim, soundOf) !== undefined
    if (!isOfDrums(claim) && !isEffect(claim)) return true
    return !isFar && !(isTuned && isGuessed(claim))
  })
  const [first = HAS_NOTES] = can
  // "Boom" says how a bass sounds, where something else says that it is one.
  const isOnlyLike = isTuned && !isTold(first) && isEffect(first)
  const other = can.find((claim) => !isGuessed(claim) && !isOfDrums(claim) && !isEffect(claim))
  const found = (isOnlyLike ? other : undefined) ?? first
  // What nobody calls drums and has its notes is none, whatever it was taken for.
  const isNoKit = isTuned && isGuessed(found)
  const family = isNoKit ? found : (kitOf(zones, asWhole(found), soundOf) ?? found)
  return { value: family.value, from: family.from, sure: rounded(family.sure) }
}

/**
 * Whether an instrument is called what a drum with a tuned skin is, by its own
 * name or else by what most of its sounds are, however far it goes.
 */
export function isCalledSkin({ name, sounds }: Pick<Unnamed, 'name' | 'sounds'>): boolean {
  const inName = wordsIn(name.replaceAll('/', ' '), BY_NAME)
  const called = [...inName, ...calledIn(familiesOf(sounds))].at(0)
  return called !== undefined && HAVE_SKINS.includes(called.value)
}

/**
 * What an upright is that is called nothing else. One with notes that no bass has is a
 * piano, and one with those of a bass alone is that. What can be both is perhaps the one
 * that its sounds were taken for, and perhaps the other.
 */
function asUpright(
  text: string,
  sure: number,
  zones: LibraryInstrument['zones'],
  ofSounds: readonly Claim[],
): Claim[] {
  const { families, group, words } = readWords(text)
  const isCalledMore = families.length > 0 || group === 'drums'
  if (isCalledMore || !words.some((word) => singular(word) === 'upright')) return []
  const claim = (value: SoundFamily, weight: number): Claim => ({
    ...{ value, from: 'name', sure: sure * weight },
  })
  const roots = zones.map(({ rootNote }) => rootNote)
  if (roots.some((root) => root > OF_A_BASS.upTo)) return [claim('piano', UPRIGHT.told)]
  if (roots.some((root) => root < OF_A_BASS.under)) return [claim('bass', UPRIGHT.told)]
  const taken = ofSounds.find(({ value }) => UPRIGHTS.includes(value))?.value
  const first = UPRIGHTS.filter((each) => each === taken)
  return [...new Set([...first, ...UPRIGHTS])].map((each) => claim(each, UPRIGHT.open))
}

/** What else an instrument may be, to be a tag of it: the piano, where an upright is perhaps a bass. */
export function perhapsAlso(
  { name, folder, zones }: Pick<Unnamed, 'name' | 'folder' | 'zones'>,
  { value, sure }: Fact<SoundFamily>,
): SoundFamily[] {
  if (sure > UPRIGHT.open || !UPRIGHTS.includes(value)) return []
  const texts = [name, ...folder.split('/')]
  const isEither = texts.some((text) => asUpright(text, 1, zones, []).length > 1)
  return isEither ? UPRIGHTS.filter((each) => each !== value) : []
}

/** What some sounds are called, that of the most of them first, up to the first that was only guessed. */
function calledIn(ofSounds: readonly Claim[]): readonly Claim[] {
  const guessed = ofSounds.findIndex(isGuessed)
  return guessed < 0 ? ofSounds : ofSounds.slice(0, guessed)
}

/** What the words of a name say of an instrument, the most particular first. "Drums" are a kit, where it can be one. */
function wordsIn(text: string, sure: number): Claim[] {
  const { families, group } = readWords(text)
  const drums = group === 'drums' ? [{ family: 'kit', weight: DRUMS } as const] : []
  return [...families, ...drums]
    .sort((a, b) => b.weight - a.weight)
    .map(({ family, weight }) => ({ value: family, from: 'name', sure: sure * weight }))
}

/** The families of some sounds, that of the most of them first. Each is as sure as they are of it together. */
function familiesOf(sounds: readonly LibrarySound[]): Claim[] {
  const all = new Map<SoundFamily, { sure: number; surest: Claim }>()
  for (const { family } of sounds) {
    const so = all.get(family.value)
    all.set(family.value, {
      sure: (so?.sure ?? 0) + family.sure,
      surest: so && so.surest.sure >= family.sure ? so.surest : family,
    })
  }
  return [...all.values()]
    .sort((a, b) => b.sure - a.sure)
    .map(({ sure, surest }) => ({ ...surest, sure: sure / sounds.length }))
}

/**
 * How an instrument is played by what lies on its keys and what was heard of
 * it: whether it has its notes, and whether those go further than any drum's.
 */
function shapeOf(
  zones: LibraryInstrument['zones'],
  soundOf: SoundOf,
): { readonly isFar: boolean; readonly isTuned: boolean } {
  const areNotes = notesHeard(zones, soundOf)?.areNotes === true
  const roots = [
    ...new Set(zones.flatMap(({ pitchTrack = 1, rootNote }) => (pitchTrack > 0 ? [rootNote] : []))),
  ]
  const span =
    roots.reduce((most, root) => Math.max(most, root), 0) -
    roots.reduce((least, root) => Math.min(least, root), 127)
  // Each is there for the keys as far as halfway to the next one.
  const reach = span + span / (roots.length - 1)
  const wide = zones.filter(isWide)
  return {
    isFar: (areNotes || havePitch(zones)) && reach > DRUMS_REACH,
    isTuned: areNotes || (2 * wide.length >= zones.length && hasNotes(wide, soundOf)),
  }
}

/**
 * The kit that an instrument is when it is called so, or undefined for one that
 * has no different drums on its keys. Of two that nobody has called anything
 * nobody knows that they are the same.
 */
function kitOf(
  zones: LibraryInstrument['zones'],
  called: Claim,
  soundOf: SoundOf,
): Claim | undefined {
  const drums = zones.filter((zone) => {
    const sound = soundOf(zone.sound)
    return sound !== undefined && isOfDrums(asPartOf(called, sound))
  })
  if (2 * drums.length <= zones.length) return undefined
  // A kick that is laid over the keys is a bass where it is called one.
  if (isOfDrums(called) ? havePitch(zones) : areWide(zones)) return undefined
  const onKeys = new Map<number, SoundFamily | null>()
  for (const { sound: id, rootNote, lowNote, highNote } of zones) {
    const sound = soundOf(id)
    const key = Math.min(highNote, Math.max(lowNote, rootNote))
    if (!sound || onKeys.has(key)) continue
    const family = asPartOf(called, sound)
    const isUnnamed = isGuessed(family) || family.value === 'kit'
    onKeys.set(key, isUnnamed ? null : (KINDS[family.value] ?? family.value))
  }
  const kinds = [...onKeys.values()].filter((kind) => kind !== null)
  const keysOf = (kind: SoundFamily): number => kinds.filter((other) => other === kind).length
  const most = kinds.reduce((so, kind) => Math.max(so, keysOf(kind)), 1)
  if (most > MOST_KEYS * onKeys.size) return undefined
  if (called.value === 'kit') return called
  const from = 2 * kinds.length >= onKeys.size ? 'name' : 'sound'
  return { value: 'kit', from, sure: KIT[from] }
}
