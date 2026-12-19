// The drums of a kit by name. A kit's keys are drums and not pitches, so a
// pattern says `kick` and not a note, and there are several words for most of
// them.

import { plainName } from '../names'

/** The twelve drums of each stock kit, from MIDI 60 up (cpp/kit/keymap.h). */
const KITS: Readonly<Record<string, readonly string[]>> = {
  'drum-kit': [
    'kick',
    'sub',
    'snare',
    'brush',
    'rim',
    'closed hat',
    'shaker',
    'open hat',
    'clap',
    'low tom',
    'tick',
    'high tom',
  ],
  'club-kit': [
    'kick',
    'crash',
    'snare',
    'ride',
    'rim',
    'closed hat',
    'shaker',
    'open hat',
    'clap',
    'low conga',
    'cowbell',
    'high conga',
  ],
  'glitch-kit': [
    'click',
    'double',
    'pop',
    'crackle',
    'pip',
    'cut',
    'static',
    'buzz',
    'zap',
    'chirp',
    'stutter',
    'bit',
  ],
}

/** Every drum that a stock kit has. */
export const STOCK_DRUMS: readonly string[] = [...new Set(Object.values(KITS).flat())]

/**
 * The drums of a stock kit that ring at notes of their own, whatever is played
 * beside them, each with those notes, the strongest first: A7, E8, D7 and G8.
 * The `tune` of a kit moves them.
 */
const PINGS: Readonly<Record<string, Readonly<Record<string, readonly number[]>>>> = {
  'club-kit': { ride: [105, 112, 98, 115] },
}

/** Other words for a drum, and which drums can be meant, the likeliest first. */
const ALSO: Readonly<Record<string, readonly string[]>> = {
  bd: ['kick'],
  bassdrum: ['kick'],
  kickdrum: ['kick'],
  sd: ['snare'],
  sn: ['snare'],
  snaredrum: ['snare'],
  rimshot: ['rim'],
  sidestick: ['rim'],
  crossstick: ['rim'],
  rs: ['rim'],
  cp: ['clap'],
  claps: ['clap'],
  handclap: ['clap'],
  hh: ['closed hat'],
  ch: ['closed hat'],
  hat: ['closed hat'],
  hats: ['closed hat'],
  hihat: ['closed hat'],
  hihats: ['closed hat'],
  chh: ['closed hat'],
  hhc: ['closed hat'],
  closedhh: ['closed hat'],
  closedhats: ['closed hat'],
  closedhihat: ['closed hat'],
  closedhihats: ['closed hat'],
  hhclosed: ['closed hat'],
  hatclosed: ['closed hat'],
  hatsclosed: ['closed hat'],
  hihatclosed: ['closed hat'],
  hihatsclosed: ['closed hat'],
  pedalhat: ['closed hat'],
  oh: ['open hat'],
  ohh: ['open hat'],
  hho: ['open hat'],
  openhh: ['open hat'],
  openhats: ['open hat'],
  openhihat: ['open hat'],
  openhihats: ['open hat'],
  hhopen: ['open hat'],
  hatopen: ['open hat'],
  hatsopen: ['open hat'],
  hihatopen: ['open hat'],
  hihatsopen: ['open hat'],
  tom: ['low tom', 'high tom'],
  floortom: ['low tom'],
  midtom: ['low tom', 'high tom'],
  hitom: ['high tom'],
  lotom: ['low tom'],
  conga: ['low conga', 'high conga'],
  congahigh: ['high conga'],
  congalow: ['low conga'],
  cymbal: ['crash', 'ride'],
  crashcymbal: ['crash'],
  ridecymbal: ['ride'],
  shakers: ['shaker'],
  maracas: ['shaker'],
}

/** The notes of a stock kit's drums by name. Nothing for an instrument that is no kit. */
export function kitDrums(deviceId: string): Readonly<Record<string, number>> | undefined {
  if (!Object.hasOwn(KITS, deviceId)) return undefined
  return Object.fromEntries(KITS[deviceId].map((name, key) => [name, 60 + key]))
}

/** The drums of a stock kit that ring at notes of their own, with those, the strongest first. */
export const pingsOf = (deviceId: string): Readonly<Record<string, readonly number[]>> =>
  Object.hasOwn(PINGS, deviceId) ? PINGS[deviceId] : {}

/** The stock kits that have a drum of this name. */
export function kitsWith(word: string): string[] {
  return Object.keys(KITS).filter((id) => drumNamed(word, kitDrums(id) ?? {}) !== undefined)
}

/** The drum a word means, among some by their names. */
export function drumCalled(word: string, names: readonly string[]): string | undefined {
  const asked = plainName(word)
  const meant = [asked, ...(Object.hasOwn(ALSO, asked) ? ALSO[asked] : []).map(plainName)]
  for (const name of meant) {
    const drum = names.find((known) => plainName(known) === name)
    if (drum !== undefined) return drum
  }
  return undefined
}

/** The note of the drum a word means, among those a kit has. */
export function drumNamed(
  word: string,
  drums: Readonly<Record<string, number>>,
): number | undefined {
  const drum = drumCalled(word, Object.keys(drums))
  return drum === undefined ? undefined : drums[drum]
}
