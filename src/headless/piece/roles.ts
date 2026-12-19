// What a part is in a mix, and how loud that is. The places are choices of
// this package and no standard: they are where a listener expects each of
// them when nobody has said otherwise, and a part's `level` counts from there.

import { type SoundFamily } from '../../library/types'
import { plainName } from '../names'

interface RoleFacts {
  /**
   * How far under the mix it lies, in LU, alone or together with every other
   * part of its group.
   */
  readonly place: number
  /** The parts that share a place: their own role, or the drums. */
  readonly group: string
  /** Where it lies inside its group, in LU from the loudest of them. */
  readonly inside: number
  /**
   * How far over the mix its peaks are brought at the most, in dB, counted from
   * where its place is counted from. A sound that is all peak has next to no
   * loudness: by that alone a tick would be brought up until it stood over all else.
   */
  readonly peak: number
  /** Other words for it. */
  readonly also: readonly string[]
}

const DRUMS = -6

/**
 * How far that is for most of them. What is struck beside the beat stays
 * further down: about where a tambourine comes to by itself, and a tick under a
 * kick. A groove on a kit goes by neither (levels.ts).
 */
const PEAK = 16
const PEAK_BESIDE = 12

const facts = <Name extends string>(table: Record<Name, RoleFacts>): Record<Name, RoleFacts> =>
  table

const alone = (group: string, place: number, ...also: string[]): RoleFacts => ({
  place,
  group,
  inside: 0,
  peak: PEAK,
  also,
})

const drum = (inside: number, ...also: string[]): RoleFacts => ({
  place: DRUMS,
  group: 'drums',
  inside,
  peak: PEAK,
  also,
})

const beside = (its: RoleFacts): RoleFacts => ({ ...its, peak: PEAK_BESIDE })

const ROLE_FACTS = facts({
  lead: alone('lead', -6, 'melody', 'tune', 'solo', 'theme', 'topline', 'hook'),
  voice: alone('voice', -5, 'vocal', 'vocals', 'vox', 'singer', 'speech'),
  bass: alone('bass', -8, 'bassline', 'sub', 'sub bass', '808', 'low end'),
  drums: drum(0, 'drum', 'drum kit', 'kit', 'beat', 'groove', 'break'),
  kick: drum(0, 'kick drum', 'bass drum', 'bd'),
  snare: drum(-2, 'clap', 'snare drum', 'backbeat'),
  hats: beside(drum(-10, 'hat', 'hihat', 'hihats', 'hi hats', 'ride', 'cymbals')),
  percussion: beside(drum(-8, 'perc', 'shaker', 'congas', 'bongos', 'toms', 'tambourine')),
  chords: alone('chords', -10, 'keys', 'piano', 'guitar', 'organ', 'harmony', 'rhythm', 'stabs'),
  pluck: alone('pluck', -11, 'arp', 'arpeggio', 'plucks', 'harp', 'mallets', 'sequence'),
  bell: alone('bell', -12, 'bells', 'chimes', 'glass'),
  pad: alone('pad', -13, 'pads', 'strings', 'choir', 'warmth', 'bed'),
  drone: alone('drone', -14),
  effect: beside(
    alone('effect', -13, 'effects', 'fx', 'sfx', 'riser', 'impact', 'sweep', 'transition'),
  ),
  texture: alone('texture', -20, 'textures', 'ambience', 'atmosphere', 'noise', 'foley', 'field'),
})

/** What a part can be in a mix. */
export type Role = keyof typeof ROLE_FACTS

export const ROLES = Object.keys(ROLE_FACTS) as readonly Role[]

/** How far under the mix a role's group lies, in LU. */
export const placeOf = (role: Role): number => ROLE_FACTS[role].place

/** The parts a role shares its place with. */
export const groupOf = (role: Role): string => ROLE_FACTS[role].group

/** Where a role lies inside its group, in LU. */
export const insideOf = (role: Role): number => ROLE_FACTS[role].inside

/** How far over the mix the peaks of a role are brought at the most, in dB. */
export const highestOf = (role: Role): number => ROLE_FACTS[role].peak

const WORDS = new Map<string, Role>(
  ROLES.flatMap((role) =>
    [role, ...ROLE_FACTS[role].also].map((word) => [plainName(word), role] as const),
  ),
)

/** The role a word means, also one that is usual for it: `melody`, `fx`, `Hi-Hats`, `Pad 2`. */
export function roleNamed(word: string): Role | undefined {
  return WORDS.get(plainName(word)) ?? WORDS.get(plainName(word.replace(/[\s_.-]*\d+$/, '')))
}

/** What a drum of a kit is in a mix when it is a part of its own, for those whose names are no roles. */
export const DRUM_ROLES: Readonly<Record<string, Role>> = {
  rim: 'snare',
  'closed hat': 'hats',
  'open hat': 'hats',
  crash: 'hats',
  cowbell: 'percussion',
  'low tom': 'percussion',
  'high tom': 'percussion',
  'low conga': 'percussion',
  'high conga': 'percussion',
}

/** The role of each category of the bank. */
export const CATEGORY_ROLES: Readonly<Record<string, Role>> = {
  pad: 'pad',
  drone: 'drone',
  string: 'pad',
  organ: 'chords',
  voice: 'pad',
  keys: 'chords',
  plucked: 'pluck',
  wind: 'lead',
  bell: 'bell',
  texture: 'texture',
  bass: 'bass',
  drum: 'drums',
}

/** The roles whose instruments keep a note going for as long as it is held, so that it can grow and fall. */
const SWELLING: ReadonlySet<Role> = new Set(['pad', 'drone', 'lead', 'voice', 'texture'])

/** Whether an instrument of the engine's that plays this role can swell. */
export const swellsAs = (role: Role): boolean => SWELLING.has(role)

/** The role of each stock instrument: the registry knows them all as instruments and no more. */
export const INSTRUMENT_ROLES: Readonly<Record<string, Role>> = {
  'acid-bass': 'bass',
  'acoustic-guitar': 'chords',
  afterglow: 'chords',
  atmosphere: 'texture',
  aurora: 'pad',
  'bent-blade': 'lead',
  binaural: 'drone',
  'bowed-string': 'lead',
  'breath-pacer': 'texture',
  'bronze-vowels': 'bell',
  'chamber-strings': 'pad',
  choir: 'pad',
  'chord-clock': 'drone',
  'chord-harp': 'pluck',
  clarinet: 'lead',
  'climbing-gong': 'bell',
  'clock-room': 'bell',
  'closed-eyes': 'pad',
  'club-kit': 'drums',
  'coloured-noise': 'texture',
  'common-air': 'pad',
  'deep-roots': 'drone',
  drone: 'drone',
  droplets: 'texture',
  'drum-kit': 'drums',
  'dry-brush': 'texture',
  dusk: 'pad',
  ember: 'pad',
  feedback: 'lead',
  'felt-piano': 'chords',
  'flame-organ': 'pad',
  flock: 'pad',
  flute: 'lead',
  'fm-bass': 'bass',
  'fm-glass': 'bell',
  'glitch-kit': 'drums',
  graft: 'pluck',
  'grain-synth': 'pad',
  guitar: 'chords',
  'hand-horn': 'lead',
  handpan: 'bell',
  harp: 'pluck',
  horns: 'lead',
  ice: 'bell',
  isochronic: 'drone',
  'ladder-bass': 'bass',
  'magnet-piano': 'pad',
  mallets: 'bell',
  'modal-bells': 'bell',
  'night-drum': 'percussion',
  organ: 'chords',
  outdoors: 'texture',
  overtone: 'drone',
  'pedal-steel': 'lead',
  'prepared-piano': 'chords',
  'returning-wave': 'pad',
  rewind: 'pad',
  'ridge-lines': 'pad',
  'ringing-order': 'pad',
  'rose-window': 'pad',
  sampler: 'chords',
  'setting-glass': 'bell',
  shortwave: 'texture',
  'singing-sand': 'pad',
  'slow-accord': 'bell',
  'spun-wire': 'pluck',
  staircase: 'pad',
  'standing-water': 'pad',
  'still-point': 'drone',
  'string-bass': 'bass',
  'string-machine': 'pad',
  'sub-bass': 'bass',
  tanpura: 'drone',
  'tape-orchestra': 'pad',
  thesis: 'pad',
  'tierce-bells': 'bell',
  'tine-piano': 'chords',
  'turned-time': 'bell',
  'twin-bars': 'bell',
  undervoice: 'pad',
  'unsung-voice': 'pad',
  'walking-voices': 'pad',
  wavetable: 'pad',
  'west-coast': 'pluck',
  'wheel-and-dog': 'drone',
  'wind-harp': 'pad',
  'wire-lantern': 'pluck',
  zither: 'pluck',
  'zone-sampler': 'chords',
}

/** The role of a sound of a person's own, by the family it is of. */
export const FAMILY_ROLES: Readonly<Record<SoundFamily, Role>> = {
  kick: 'kick',
  snare: 'snare',
  clap: 'snare',
  rim: 'snare',
  hat: 'hats',
  cymbal: 'hats',
  tom: 'percussion',
  shaker: 'percussion',
  percussion: 'percussion',
  beat: 'drums',
  kit: 'drums',
  bass: 'bass',
  piano: 'chords',
  keys: 'chords',
  organ: 'chords',
  guitar: 'chords',
  strings: 'pad',
  brass: 'lead',
  winds: 'lead',
  mallet: 'pluck',
  bell: 'bell',
  pad: 'pad',
  lead: 'lead',
  pluck: 'pluck',
  stab: 'chords',
  synth: 'chords',
  voice: 'voice',
  choir: 'pad',
  riser: 'effect',
  fall: 'effect',
  whoosh: 'effect',
  impact: 'effect',
  noise: 'texture',
  texture: 'texture',
  ambience: 'texture',
  foley: 'texture',
  effect: 'effect',
  unknown: 'effect',
}
