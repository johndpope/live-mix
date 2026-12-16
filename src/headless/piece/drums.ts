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

/**
 * The drums of the General MIDI map by their keys, from 35 up: what lies where
 * in a kit whose files say nothing of themselves.
 */
export const GENERAL_MIDI: ReadonlyMap<number, string> = new Map(
  [
    ...['kick', 'kick', 'rim', 'snare', 'clap', 'snare', 'floor tom', 'closed hat', 'floor tom'],
    ...['pedal hat', 'low tom', 'open hat', 'mid tom', 'mid tom', 'crash', 'high tom', 'ride'],
    ...['china', 'ride bell', 'tambourine', 'splash', 'cowbell', 'crash', 'vibraslap', 'ride'],
    ...['high bongo', 'low bongo', 'muted conga', 'high conga', 'low conga', 'high timbale'],
    ...['low timbale', 'high agogo', 'low agogo', 'cabasa', 'shaker', 'short whistle'],
    ...['long whistle', 'short guiro', 'long guiro', 'claves', 'high woodblock', 'low woodblock'],
    ...['muted cuica', 'open cuica', 'muted triangle', 'open triangle'],
  ].map((name, i) => [35 + i, name]),
)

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
  closedhihat: ['closed hat'],
  pedalhat: ['closed hat'],
  oh: ['open hat'],
  hatopen: ['open hat'],
  hatclosed: ['closed hat'],
  openhihat: ['open hat'],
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

/** The stock kits that have a drum of this name. */
export function kitsWith(word: string): string[] {
  return Object.keys(KITS).filter((id) => drumNamed(word, kitDrums(id) ?? {}) !== undefined)
}

/** The note of the drum a word means, among those a kit has. */
export function drumNamed(
  word: string,
  drums: Readonly<Record<string, number>>,
): number | undefined {
  const asked = plainName(word)
  const meant = [asked, ...(Object.hasOwn(ALSO, asked) ? ALSO[asked] : []).map(plainName)]
  for (const name of meant) {
    const drum = Object.keys(drums).find((known) => plainName(known) === name)
    if (drum !== undefined) return drums[drum]
  }
  return undefined
}
