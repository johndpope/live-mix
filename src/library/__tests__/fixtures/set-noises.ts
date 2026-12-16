// The sounds of the labelled set with neither a note nor a beat: noise that
// is struck, rises, falls or sweeps past, and noise and weather that go round.

import { type PatchDevice } from '../../../core/devices/patch'
import { KIT_INSTRUMENTS } from '../../../dsp/factory/kits'
import { CLUB, KIT } from '../../../dsp/factory/sounds/rhythm'
import { type SoundFamily } from '../../types'
import { bankPatch, heldRound, madePatch, type SetRecipe, struck } from './set-recipe'

/** The lowest A: the key under a noise, whose own tone is filtered out. */
const LOW_A = 21

/**
 * White noise alone: the pad synth with its noise full up, its oscillator two
 * octaves under the lowest A and a high-pass far above that.
 */
const noise = (params: Readonly<Record<string, number>>): PatchDevice => ({
  deviceId: 'ember',
  params: {
    osc1Shape: 3,
    osc1Coarse: -24,
    noiseLevel: 1,
    filterType: 1,
    cutoff: 200,
    velToAmp: 0,
    ampAttack: 0.005,
    ampRelease: 0.03,
    ...params,
  },
})

/** Shapes of the filter's slow sweep: up once, or down once. */
const UP = 2
const DOWN = 3
/** A band of the spectrum, where the sweep is a low-pass unless told otherwise. */
const BAND = 2

/** A filter that moves once in `seconds`, from 200 Hz to 12.8 kHz or back. */
const sweep = (
  seconds: number,
  lfoShape: number,
  params: Readonly<Record<string, number>> = {},
): PatchDevice => ({
  deviceId: 'auto-filter',
  params: {
    type: 0,
    slope: 1,
    cutoffHz: 1600,
    resonance: 0.8,
    lfoAmount: 100,
    lfoRateHz: 0.99 / seconds,
    lfoShape,
    mix: 1,
    ...params,
  },
})

const ROOM: PatchDevice = { deviceId: 'hall-reverb', preset: 'Room', params: { mix: 0.5 } }
const HALL: PatchDevice = { deviceId: 'hall-reverb', preset: 'Cathedral', params: { mix: 0.5 } }

const once = (
  name: string,
  family: SoundFamily,
  instrument: PatchDevice,
  effects: readonly PatchDevice[],
  play: SetRecipe['play'],
): SetRecipe => ({
  is: { name, family, loop: false },
  patch: madePatch(name.replaceAll(' ', '-'), instrument, effects),
  play,
  cut: true,
})

const round = (preset: string, family: SoundFamily, seconds: number, key = 57): SetRecipe => ({
  is: { name: `${preset} for ${seconds} s`, family, loop: true },
  patch: bankPatch(preset),
  play: heldRound(seconds, [key], 3),
})

const weather = (
  deviceId: string,
  preset: string,
  family: SoundFamily,
  seconds: number,
  key: number,
): SetRecipe => ({
  is: { name: `${preset.toLowerCase()} for ${seconds} s`, family, loop: true },
  patch: madePatch(preset.toLowerCase().replaceAll(' ', '-'), {
    deviceId,
    preset,
    params: { attack: 0.5 },
  }),
  play: heldRound(seconds, [key], 3),
})

export const noiseRecipes = (): SetRecipe[] => [
  once(
    'burst of noise',
    'noise',
    noise({ ampDecay: 0.25, ampSustain: 0 }),
    [],
    struck(LOW_A, 0.5, 1),
  ),
  once('hiss cut off', 'noise', noise({ cutoff: 4000 }), [], struck(LOW_A, 0.7, 1)),
  once('rise of two bars', 'riser', noise({}), [ROOM, sweep(4, UP)], struck(LOW_A, 4, 4)),
  once(
    'rise of one bar',
    'riser',
    noise({ cutoff: 400 }),
    [sweep(1.714, UP, { type: BAND, cutoffHz: 2000, resonance: 2 })],
    struck(LOW_A, 1.714, 1.714),
  ),
  {
    ...once(
      'crash turned round',
      'riser',
      { deviceId: KIT_INSTRUMENTS[2] },
      [],
      struck(CLUB.crash, 0.1, 2.5, 1),
    ),
    backwards: true,
  },
  once('fall of two bars', 'fall', noise({}), [ROOM, sweep(4, DOWN)], struck(LOW_A, 4, 4)),
  once(
    'rush past',
    'whoosh',
    noise({ ampAttack: 0.6, ampRelease: 0.6 }),
    [ROOM, sweep(1.6, UP, { lfoShape: 0, lfoRateHz: 0.4, cutoffHz: 900 })],
    struck(LOW_A, 0.8, 2),
  ),
  once(
    'boom in a hall',
    'impact',
    { deviceId: KIT_INSTRUMENTS[0], params: { kit: 1, length: 3, punch: 0.8 } },
    [HALL],
    struck(KIT.kick - 12, 0.2, 4, 1),
  ),
  once(
    'slam in a room',
    'impact',
    { deviceId: KIT_INSTRUMENTS[2], params: { kit: 1, length: 2, tune: -7, drive: 0.5 } },
    [HALL],
    struck(CLUB.snare, 0.2, 3, 1),
  ),
  round('steady-white-noise', 'noise', 4),
  round('steady-pink-noise', 'noise', 5),
  round('brown-under-700', 'noise', 4),
  round('pink-four-second-swells', 'noise', 8),
  round('record-surface', 'texture', 5),
  round('rain-on-glass', 'ambience', 8),
  round('cold-night-crickets', 'ambience', 8),
  weather('atmosphere', 'Distant downpour', 'ambience', 6, 55),
  weather('atmosphere', 'Mains hum', 'texture', 4, 43),
  weather('atmosphere', 'Bonfire', 'ambience', 6, 57),
  weather('atmosphere', 'Whistling gap', 'ambience', 8, 50),
  weather('outdoors', 'Small stream', 'ambience', 6, 64),
]
