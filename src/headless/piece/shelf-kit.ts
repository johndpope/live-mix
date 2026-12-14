// The drums of a kit of a person's own: which instruments are one, and what is
// on each of their keys. A pattern says `open hat`. The file it means is called
// `OH 2`, or lies in a folder of open hats, or is called `07` in a kit that is
// laid out as every other one is.

import { readWords } from '../../library/names'
import { areWide, havePitch } from '../../library/playable'
import {
  type Fact,
  type InstrumentZone,
  type LibraryInstrument,
  type LibrarySound,
  SOUND_FAMILIES,
  type SoundFamily,
} from '../../library/types'
import { meaningOf } from '../../library/words'
import { plainName } from '../names'
import { GENERAL_MIDI } from './drums'
import { type Shelf } from './shelf'

/** The words that tell one hat, tom or conga from another, each as a drum is called by it. */
const HATS: Readonly<Record<string, string>> = {
  ...{ open: 'open', half: 'open', closed: 'closed', pedal: 'pedal', foot: 'pedal' },
}
const HEIGHTS: Readonly<Record<string, string>> = {
  ...{ floor: 'floor', low: 'low', lo: 'low', mid: 'mid', high: 'high', hi: 'high' },
}
const CYMBALS = ['crash', 'ride', 'ride bell', 'china', 'splash']

/** The keys of a kit by the names of its drums. Undefined for an instrument that is no kit. */
export function drumsOf(
  shelf: Pick<Shelf, 'get'>,
  { zones, family }: LibraryInstrument,
): Readonly<Record<string, number>> | undefined {
  const recordings = zones.flatMap((zone) => {
    const sound = shelf.get(zone.sound)
    return sound?.type === 'sound' ? [{ key: keyOf(zone), sound }] : []
  })
  const isDrum = ({ sound }: { sound: LibrarySound }): boolean =>
    // What was heard in one recording counts for less than what the whole is called.
    isOfDrums(isGuessed(sound.family) && !isGuessed(family) ? family : sound.family)
  if (recordings.filter(isDrum).length * 2 <= zones.length) return undefined
  // A kick that is laid over the keys is a bass where it is called one.
  if (isOfDrums(family) ? havePitch(zones) : areWide(zones)) return undefined

  const onKeys = new Map<number, LibrarySound>()
  for (const { key, sound } of recordings) if (!onKeys.has(key)) onKeys.set(key, sound)
  const keys = [...onKeys].sort(([a], [b]) => a - b)
  const unnamed = keys.filter(([, sound]) => isUnnamed(sound))
  const isMapped = unnamed.length * 2 > keys.length && keys.every(([key]) => GENERAL_MIDI.has(key))
  // A pattern finds a drum by the letters and digits of its name alone, so no two may have the same.
  const drums = new Map<string, readonly [name: string, key: number]>()
  for (const [key, sound] of keys) {
    const mapped = isMapped && isUnnamed(sound) ? GENERAL_MIDI.get(key) : undefined
    const name = mapped ?? drumName(sound)
    let free = name
    for (let count = 2; drums.has(plainName(free)); count += 1) free = `${name} ${count}`
    drums.set(plainName(free), [free, key])
  }
  return Object.fromEntries(drums.values())
}

/** Nothing but the samples says it. */
const isGuessed = ({ from }: Fact<SoundFamily>): boolean => from === 'sound'
const isOfDrums = ({ value }: Fact<SoundFamily>): boolean => SOUND_FAMILIES[value] === 'drums'

/** Nothing says which drum it is: a folder of percussion, or of beats, can hold any, and a number is no name. */
const isUnnamed = (sound: LibrarySound): boolean =>
  isGuessed(sound.family) ||
  (sound.family.from === 'name' &&
    !sound.loop.value &&
    readWords(sound.name).families.length === 0 &&
    /^(percussion|beat|\P{L}*)$/u.test(drumName(sound)))

/** The key a drum is played by: of those it lies on, the one that is nearest to how it was recorded. */
const keyOf = ({ rootNote, lowNote, highNote }: InstrumentZone): number =>
  Math.min(highNote, Math.max(lowNote, rootNote))

/** What a drum is called: by its family, and by the words that tell it from the others of it. */
function drumName({ name, tags, places, family: { value: family } }: LibrarySound): string {
  const own = readWords(name)
  const folders = places.flatMap(({ path }) => path.split('/').slice(0, -1).reverse())
  const around = folders.flatMap((folder) => readWords(folder).words)
  // A person can have given it its name and its tags, so these come before its folders, the nearest of them first.
  const words = [...own.words, ...tags.filter((tag) => !around.includes(tag)), ...around]
  const first = (known: Readonly<Record<string, string>>): string | undefined =>
    words.flatMap((word) => (Object.hasOwn(known, word) ? [known[word]] : [])).at(0)
  const height = first(HEIGHTS)
  const atHeight = (kind: string): string => (height === undefined ? kind : `${height} ${kind}`)
  switch (family) {
    case 'hat':
      return `${first(HATS) ?? 'closed'} hat`
    case 'cymbal': {
      // What says that it is a cymbal can say which one it is.
      const all = [...own.families.map(({ word }) => word), ...words]
      return all.find((word) => CYMBALS.includes(word)) ?? 'crash'
    }
    case 'tom':
      return atHeight(family)
    case 'percussion':
      return atHeight(words.find((word) => meaningOf(word)?.family === 'percussion') ?? family)
    default:
      return SOUND_FAMILIES[family] === 'drums' ? family : name
  }
}
