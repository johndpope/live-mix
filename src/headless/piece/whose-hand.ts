// Whose hand plays a sound: the two of a pianist, those of a section with its
// bows, one breath. For the engine's own, what the instrument is says that,
// whatever one of its presets calls itself: the flutes of an organ are played
// from its keys, and an upright can be a bass. For a recording of a person's own
// it is what it was heard to be, and what it is called where that leaves it
// open. Of whatever is told by neither, the name and the place of its part in
// the mix are left to say it.

import { type LibraryEntry, type SoundFamily } from '../../library/types'
import { asItRings, type HandName, handNamed } from '../music/performing'
import { type PartSound } from './format'
import { type Role } from './roles'

/** The engine's instruments that are played by one hand whatever they are set to. */
export const PLAYED_BY: Readonly<Partial<Record<HandName, readonly string[]>>> = {
  piano: ['felt-piano', 'tine-piano', 'prepared-piano', 'magnet-piano'],
  keys: [
    ...['organ', 'flame-organ', 'common-air', 'rose-window', 'choir'],
    ...['string-machine', 'tape-orchestra', 'wind-harp', 'breath-pacer'],
  ],
  strings: ['chamber-strings', 'bowed-string'],
  winds: ['flute', 'clarinet', 'horns', 'hand-horn'],
  guitar: ['guitar', 'acoustic-guitar', 'pedal-steel', 'tanpura'],
  plucked: ['string-bass', 'harp', 'chord-harp', 'zither', 'mallets', 'handpan'],
}

const OF_INSTRUMENT: ReadonlyMap<string, HandName> = new Map(
  Object.entries(PLAYED_BY).flatMap(([hand, ids]) => ids.map((id) => [id, hand as HandName])),
)

/**
 * The hand for each family of sound that has one. A bass can be plucked or made
 * by a synthesizer, and what has keys can be an electric piano or an accordion:
 * those say it by their names. A kit is one whatever it is called.
 */
const OF_FAMILY: Readonly<Partial<Record<SoundFamily, HandName>>> = {
  piano: 'piano',
  organ: 'keys',
  strings: 'strings',
  ...{ winds: 'winds', brass: 'winds', voice: 'winds' },
  guitar: 'guitar',
  ...{ pluck: 'plucked', mallet: 'plucked', bell: 'plucked' },
  kit: 'drums',
}

/** Whose hand plays an instrument of the engine's, for one that has a hand of its own. */
export const handOfInstrument = (id: string, role: Role): HandName | undefined =>
  asItRings(OF_INSTRUMENT.get(id), role)

/** Whose hand plays a sound of a person's own, where that can be told. */
export function handOfRecording({
  name,
  tags,
  family,
}: Pick<LibraryEntry, 'name' | 'tags' | 'family'>): HandName | undefined {
  const named = handNamed([name, ...tags].join(' '))
  const hand = OF_FAMILY[family.value]
  return hand === undefined || (hand === 'strings' && named === 'plucked') ? named : hand
}

/** Words in what a sound is called that say how many play in it. */
const ONE = /\bsolo(?:ist)?\b/
const MANY =
  /\b(?:sections?|ensembles?|ens|tutti|unison|choirs?|duo|trio|quartets?|quintets?|sextets?|octets?)\b/
/** What more than one player is called. A name says so, and no tag: a folder of flutes has a flute in it. */
const PLAYERS =
  /\b(?:(?:violin|viola|cello|horn|trumpet|trombone|tuba|flute|oboe|clarinet|bassoon|saxophone|voice|singer)s|celli|saxes|woodwinds|winds|orchestra)\b/

/**
 * Whether one plays in a sound of a person's own or many do. Nothing where what it is called
 * says neither or both: one cello and a section of them can have the same name.
 */
export function playersOfRecording({
  name,
  tags,
  family,
}: Pick<LibraryEntry, 'name' | 'tags' | 'family'>): PartSound['players'] {
  if (family.value === 'choir') return 'many'
  const wordsOf = (text: string): string => text.toLowerCase().replace(/[^a-z]+/g, ' ')
  const all = wordsOf([name, ...tags].join(' '))
  const isOne = ONE.test(all)
  const areMany = MANY.test(all) || PLAYERS.test(wordsOf(name))
  if (isOne === areMany) return undefined
  return isOne ? 'one' : 'many'
}
