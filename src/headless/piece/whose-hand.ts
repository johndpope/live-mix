// Whose hand plays a sound: the two of a pianist, those of a section with its
// bows, one breath. For the engine's own, what the instrument is says that,
// whatever one of its presets calls itself: the flutes of an organ are played
// from its keys, and an upright can be a bass. For a recording of a person's own
// it is what it was heard to be, and what it is called where that leaves it
// open. Of whatever is told by neither, the name and the place of its part in
// the mix are left to say it.

import { type LibraryEntry, type SoundFamily } from '../../library/types'
import { asItRings, type HandName, handNamed } from '../music/performing'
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
