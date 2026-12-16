// Which family each thing of the bank is in. The presets and the chains say it
// of themselves, by the group a browser lists them under. An instrument and an
// effect do not, or only as their makers sort them, so for those it is settled
// here by what a person would look for: a glass that is struck is a bell, and
// a reverb is a space.

import { type FactoryChainCategory, type FactoryPresetCategory } from '../../dsp/factory'
import { type CatalogueFamily } from './types'

/** The instruments of each family, kits among them. */
const PLAYED: Readonly<Partial<Record<CatalogueFamily, readonly string[]>>> = {
  keys: [
    ...['felt-piano', 'tine-piano', 'prepared-piano', 'magnet-piano', 'afterglow'],
    ...['sampler', 'zone-sampler'],
  ],
  bass: ['string-bass', 'sub-bass', 'ladder-bass', 'acid-bass', 'fm-bass'],
  drums: ['drum-kit', 'club-kit', 'glitch-kit', 'night-drum'],
  strings: ['chamber-strings', 'bowed-string', 'string-machine', 'tape-orchestra', 'feedback'],
  plucked: [
    ...['acoustic-guitar', 'guitar', 'pedal-steel', 'harp', 'chord-harp', 'zither', 'west-coast'],
    ...['spun-wire', 'wire-lantern', 'graft'],
  ],
  wind: ['flute', 'clarinet', 'horns', 'hand-horn'],
  voice: ['choir', 'walking-voices', 'unsung-voice', 'undervoice'],
  organ: ['organ', 'flame-organ', 'common-air', 'rose-window'],
  bell: [
    ...['modal-bells', 'tierce-bells', 'mallets', 'handpan', 'fm-glass', 'ice', 'twin-bars'],
    ...['climbing-gong', 'clock-room', 'bronze-vowels', 'slow-accord', 'setting-glass'],
    ...['turned-time', 'bent-blade'],
  ],
  pad: [
    ...['ember', 'dusk', 'aurora', 'wavetable', 'thesis', 'grain-synth', 'flock', 'staircase'],
    ...['closed-eyes', 'rewind', 'returning-wave', 'ridge-lines', 'ringing-order'],
    ...['standing-water', 'singing-sand', 'wind-harp'],
  ],
  drone: [
    ...['drone', 'tanpura', 'overtone', 'binaural', 'isochronic', 'still-point', 'deep-roots'],
    ...['chord-clock', 'wheel-and-dog'],
  ],
  texture: [
    ...['atmosphere', 'outdoors', 'coloured-noise', 'droplets', 'shortwave', 'dry-brush'],
    'breath-pacer',
  ],
}

const INSTRUMENTS: ReadonlyMap<string, CatalogueFamily> = new Map(
  Object.entries(PLAYED).flatMap(([family, ids]) =>
    ids.map((id) => [id, family as CatalogueFamily] as const),
  ),
)

/** What a preset of an instrument calls itself: a glass that is set to be a bass is looked for among the basses. */
const NOUNS: Readonly<Record<string, CatalogueFamily>> = Object.fromEntries(
  (
    [
      ['pad', 'pad'],
      ['drone', 'drone'],
      ['texture', 'texture'],
      ['bass, sub', 'bass'],
      ['organ, harmonium', 'organ'],
      ['keys, piano', 'keys'],
      ['choir, voice, voices', 'voice'],
      ['strings, cello, cellos, violins, violas', 'strings'],
      ['bell, bells, chime, chimes, gong, gongs, marimba, celesta', 'bell'],
      ['pluck, plucks, plucked, guitar, harp', 'plucked'],
      ['flute, flutes, horn, horns, brass, trumpet, clarinets, pipes, whistle', 'wind'],
    ] as const
  ).flatMap(([nouns, family]) => nouns.split(', ').map((noun) => [noun, family] as const)),
)

/** Where one of those words is part of the name of something else, or speaks of the keys that are played. */
const NOT_THOSE = /thumb piano|(?:wind|glass) harp|(?:two|flat) strings|low keys|fingertip pad/

/**
 * The family of an instrument, or of one of its presets, which is the last
 * thing that its name says it is. An instrument that is in no list here is
 * found as a pad, the family with the most of everything.
 */
export function familyOfInstrument(id: string, preset = ''): CatalogueFamily {
  const own = INSTRUMENTS.get(id) ?? 'pad'
  const name = preset.toLowerCase()
  const nouns = name.split(/[^a-z]+/).filter((word) => Object.hasOwn(NOUNS, word))
  const noun = nouns.at(-1)
  if (noun === undefined || NOT_THOSE.test(name)) return own
  // The flutes and the pipes of an organ are its stops.
  return own === 'organ' && NOUNS[noun] === 'wind' ? own : NOUNS[noun]
}

/** Every instrument the table has. */
export const sortedInstruments = (): string[] => [...INSTRUMENTS.keys()]

/** The family of a preset by the group it is listed under. */
export const PRESET_FAMILIES: Readonly<Record<FactoryPresetCategory, CatalogueFamily>> = {
  pad: 'pad',
  keys: 'keys',
  bass: 'bass',
  bell: 'bell',
  string: 'strings',
  plucked: 'plucked',
  wind: 'wind',
  voice: 'voice',
  organ: 'organ',
  drone: 'drone',
  texture: 'texture',
  drum: 'drums',
}

export const CHAIN_FAMILIES: Readonly<Record<FactoryChainCategory, CatalogueFamily>> = {
  space: 'space',
  echo: 'echo',
  tape: 'colour',
  motion: 'colour',
  texture: 'colour',
  pitch: 'colour',
  master: 'colour',
}

/** It is sorted with the widths of a stereo picture, and what it makes is a place to stand in. */
const PLACES: ReadonlySet<string> = new Set(['distance'])

/** The family of an effect: a place it makes, something that comes back, or any other change to how it sounds. */
export function familyOfEffect({
  id,
  category,
}: {
  readonly id: string
  readonly category: string
}): CatalogueFamily {
  if (category === 'reverb' || PLACES.has(id)) return 'space'
  return category === 'delay' ? 'echo' : 'colour'
}
