// Every factory sound, in the order a list shows them: the first
// thirty-four, then each family that was added to them. A sound's catalogue
// number, not its place here, is what saved work knows it by.

import { type FactorySound } from '../types'
import { BASS_LINES_PLAYED } from './bass-lines-played'
import { BASS_LINES_SYNTH } from './bass-lines-synth'
import { BASS_NOTES } from './bass-notes'
import { DRUM_LOOPS } from './beats-drums'
import { GLITCH_LOOPS } from './beats-glitch'
import { PULSES } from './beats-pulses'
import { CLUB_FILLS } from './club-fills'
import { CLUB_GROOVES } from './club-grooves'
import { CLUB_HITS } from './club-hits'
import { CLUB_LAYERS } from './club-layers'
import { DRONES_HELD } from './drones-held'
import { DRONES_SYNTH } from './drones-synth'
import { FIRST_SOUNDS } from './first'
import { HOUSE_LIFTS } from './house-lifts'
import { HOUSE_RIFFS } from './house-riffs'
import { MADE } from './made'
import { ONESHOTS } from './oneshots'
import { PADS_ACOUSTIC } from './pads-acoustic'
import { PADS_SYNTH } from './pads-synth'
import { PHRASES } from './phrases'
import { TEXTURES } from './textures'

export const FACTORY_SOUNDS: readonly FactorySound[] = /* @__PURE__ */ [
  FIRST_SOUNDS,
  DRONES_HELD,
  DRONES_SYNTH,
  PADS_SYNTH,
  PADS_ACOUSTIC,
  TEXTURES,
  ONESHOTS,
  PHRASES,
  MADE,
  BASS_NOTES,
  BASS_LINES_SYNTH,
  BASS_LINES_PLAYED,
  DRUM_LOOPS,
  GLITCH_LOOPS,
  PULSES,
  CLUB_GROOVES,
  CLUB_LAYERS,
  CLUB_FILLS,
  CLUB_HITS,
  HOUSE_LIFTS,
  HOUSE_RIFFS,
].flat()
