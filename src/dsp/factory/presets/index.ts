// Instrument presets, one file per instrument. A browser groups them by
// category; within a category they keep the order they have here.

import { type FactoryPreset } from '../types'
import { ACID_BASS_PRESETS } from './acid-bass'
import { ACOUSTIC_GUITAR_PRESETS } from './acoustic-guitar'
import { AFTERGLOW_PRESETS } from './afterglow'
import { ATMOSPHERE_PRESETS } from './atmosphere'
import { AURORA_PRESETS } from './aurora'
import { BINAURAL_PRESETS } from './binaural'
import { BOWED_STRING_PRESETS } from './bowed-string'
import { BREATH_PACER_PRESETS } from './breath-pacer'
import { CHAMBER_STRINGS_PRESETS } from './chamber-strings'
import { CHOIR_PRESETS } from './choir'
import { CHORD_HARP_PRESETS } from './chord-harp'
import { CLARINET_PRESETS } from './clarinet'
import { CLUB_KIT_PRESETS } from './club-kit'
import { COLOURED_NOISE_PRESETS } from './coloured-noise'
import { DRONE_PRESETS } from './drone'
import { DROPLETS_PRESETS } from './droplets'
import { DRUM_KIT_PRESETS } from './drum-kit'
import { DUSK_PRESETS } from './dusk'
import { EMBER_PRESETS } from './ember'
import { FEEDBACK_PRESETS } from './feedback'
import { FELT_PIANO_PRESETS } from './felt-piano'
import { FLOCK_PRESETS } from './flock'
import { FLUTE_PRESETS } from './flute'
import { FM_BASS_PRESETS } from './fm-bass'
import { FM_GLASS_PRESETS } from './fm-glass'
import { GLITCH_KIT_PRESETS } from './glitch-kit'
import { GRAFT_PRESETS } from './graft'
import { GRAIN_SYNTH_PRESETS } from './grain-synth'
import { GUITAR_PRESETS } from './guitar'
import { HAND_HORN_PRESETS } from './hand-horn'
import { HANDPAN_PRESETS } from './handpan'
import { HARP_PRESETS } from './harp'
import { HORNS_PRESETS } from './horns'
import { ICE_PRESETS } from './ice'
import { ISOCHRONIC_PRESETS } from './isochronic'
import { LADDER_BASS_PRESETS } from './ladder-bass'
import { COMPANION_VOICE_PRESETS } from './maker-companion-voice'
import { MAGNET_PIANO_PRESETS } from './magnet-piano'
import { MAKER_MIRROR_ON_D_PRESETS } from './maker-mirror-on-d'
import { MAKER_SIX_VOICES_PRESETS } from './maker-six-voices'
import { BREATH_BUDGET_PRESETS } from './maker-breath-budget'
import { HEXATONIC_WALKER_PRESETS } from './maker-hexatonic-walker'
import { RULE_OF_THE_OCTAVE_PRESETS } from './maker-rule-of-the-octave'
import { MAKER_ONE_SPINE_PRESETS } from './maker-one-spine'
import { TWO_ROADS_PRESETS } from './maker-two-roads'
import { MALLETS_PRESETS } from './mallets'
import { MODAL_BELLS_PRESETS } from './modal-bells'
import { ORGAN_PRESETS } from './organ'
import { OUTDOORS_PRESETS } from './outdoors'
import { OVERTONE_PRESETS } from './overtone'
import { PEDAL_STEEL_PRESETS } from './pedal-steel'
import { PREPARED_PIANO_PRESETS } from './prepared-piano'
import { REWIND_PRESETS } from './rewind'
import { SAMPLER_PRESETS } from './sampler'
import { SHORTWAVE_PRESETS } from './shortwave'
import { STAIRCASE_PRESETS } from './staircase'
import { STILL_POINT_PRESETS } from './still-point'
import { STRING_BASS_PRESETS } from './string-bass'
import { STRING_MACHINE_PRESETS } from './string-machine'
import { SUB_BASS_PRESETS } from './sub-bass'
import { TANPURA_PRESETS } from './tanpura'
import { TAPE_ORCHESTRA_PRESETS } from './tape-orchestra'
import { THESIS_PRESETS } from './thesis'
import { TIERCE_BELLS_PRESETS } from './tierce-bells'
import { TINE_PIANO_PRESETS } from './tine-piano'
import { TWIN_BARS_PRESETS } from './twin-bars'
import { WAVETABLE_PRESETS } from './wavetable'
import { WEST_COAST_PRESETS } from './west-coast'
import { WHEEL_AND_DOG_PRESETS } from './wheel-and-dog'
import { WIND_HARP_PRESETS } from './wind-harp'
import { ZITHER_PRESETS } from './zither'
import { ZONE_SAMPLER_PRESETS } from './zone-sampler'
import { CHORD_CLOCK_PRESETS } from './chord-clock'
import { SETTING_GLASS_PRESETS } from './setting-glass'
import { SLOW_ACCORD_PRESETS } from './slow-accord'
import { WIRE_LANTERN_PRESETS } from './wire-lantern'
import { SINGING_SAND_PRESETS } from './singing-sand'
import { COMMON_AIR_PRESETS } from './common-air'
import { STANDING_WATER_PRESETS } from './standing-water'
import { RINGING_ORDER_PRESETS } from './ringing-order'
import { WALKING_VOICES_PRESETS } from './walking-voices'
import { UNSUNG_VOICE_PRESETS } from './unsung-voice'
import { DEEP_ROOTS_PRESETS } from './deep-roots'
import { SPUN_WIRE_PRESETS } from './spun-wire'
import { FLAME_ORGAN_PRESETS } from './flame-organ'
import { BRONZE_VOWELS_PRESETS } from './bronze-vowels'
import { TURNED_TIME_PRESETS } from './turned-time'
import { UNDERVOICE_PRESETS } from './undervoice'
import { DRY_BRUSH_PRESETS } from './dry-brush'
import { CLOSED_EYES_PRESETS } from './closed-eyes'
import { BENT_BLADE_PRESETS } from './bent-blade'
import { CLOCK_ROOM_PRESETS } from './clock-room'
import { RIDGE_LINES_PRESETS } from './ridge-lines'
import { NIGHT_DRUM_PRESETS } from './night-drum'
import { RETURNING_WAVE_PRESETS } from './returning-wave'
import { CLIMBING_GONG_PRESETS } from './climbing-gong'
import { ROSE_WINDOW_PRESETS } from './rose-window'

export const FACTORY_PRESETS: readonly FactoryPreset[] = /* @__PURE__ */ [
  EMBER_PRESETS,
  WAVETABLE_PRESETS,
  STRING_MACHINE_PRESETS,
  FELT_PIANO_PRESETS,
  TINE_PIANO_PRESETS,
  FM_GLASS_PRESETS,
  MODAL_BELLS_PRESETS,
  BOWED_STRING_PRESETS,
  CHOIR_PRESETS,
  ORGAN_PRESETS,
  THESIS_PRESETS,
  DRONE_PRESETS,
  SAMPLER_PRESETS,
  GRAIN_SYNTH_PRESETS,
  ATMOSPHERE_PRESETS,
  HANDPAN_PRESETS,
  AURORA_PRESETS,
  MALLETS_PRESETS,
  FLUTE_PRESETS,
  DUSK_PRESETS,
  CLARINET_PRESETS,
  LADDER_BASS_PRESETS,
  ACOUSTIC_GUITAR_PRESETS,
  CHORD_HARP_PRESETS,
  HARP_PRESETS,
  CHAMBER_STRINGS_PRESETS,
  HORNS_PRESETS,
  PEDAL_STEEL_PRESETS,
  TANPURA_PRESETS,
  GUITAR_PRESETS,
  TAPE_ORCHESTRA_PRESETS,
  WEST_COAST_PRESETS,
  ZITHER_PRESETS,
  OUTDOORS_PRESETS,
  ZONE_SAMPLER_PRESETS,
  DRUM_KIT_PRESETS,
  GLITCH_KIT_PRESETS,
  CLUB_KIT_PRESETS,
  SUB_BASS_PRESETS,
  FM_BASS_PRESETS,
  ACID_BASS_PRESETS,
  STRING_BASS_PRESETS,
  FLOCK_PRESETS,
  MAGNET_PIANO_PRESETS,
  OVERTONE_PRESETS,
  STAIRCASE_PRESETS,
  SHORTWAVE_PRESETS,
  ICE_PRESETS,
  REWIND_PRESETS,
  DROPLETS_PRESETS,
  PREPARED_PIANO_PRESETS,
  GRAFT_PRESETS,
  WIND_HARP_PRESETS,
  AFTERGLOW_PRESETS,
  FEEDBACK_PRESETS,
  BINAURAL_PRESETS,
  TWIN_BARS_PRESETS,
  ISOCHRONIC_PRESETS,
  STILL_POINT_PRESETS,
  BREATH_PACER_PRESETS,
  COLOURED_NOISE_PRESETS,
  HAND_HORN_PRESETS,
  MAKER_MIRROR_ON_D_PRESETS,
  MAKER_SIX_VOICES_PRESETS,
  COMPANION_VOICE_PRESETS,
  BREATH_BUDGET_PRESETS,
  HEXATONIC_WALKER_PRESETS,
  RULE_OF_THE_OCTAVE_PRESETS,
  MAKER_ONE_SPINE_PRESETS,
  TWO_ROADS_PRESETS,
  TIERCE_BELLS_PRESETS,
  WHEEL_AND_DOG_PRESETS,
  CHORD_CLOCK_PRESETS,
  SETTING_GLASS_PRESETS,
  SLOW_ACCORD_PRESETS,
  WIRE_LANTERN_PRESETS,
  SINGING_SAND_PRESETS,
  COMMON_AIR_PRESETS,
  STANDING_WATER_PRESETS,
  RINGING_ORDER_PRESETS,
  WALKING_VOICES_PRESETS,
  UNSUNG_VOICE_PRESETS,
  DEEP_ROOTS_PRESETS,
  SPUN_WIRE_PRESETS,
  FLAME_ORGAN_PRESETS,
  BRONZE_VOWELS_PRESETS,
  TURNED_TIME_PRESETS,
  UNDERVOICE_PRESETS,
  DRY_BRUSH_PRESETS,
  CLOSED_EYES_PRESETS,
  BENT_BLADE_PRESETS,
  CLOCK_ROOM_PRESETS,
  RIDGE_LINES_PRESETS,
  NIGHT_DRUM_PRESETS,
  RETURNING_WAVE_PRESETS,
  CLIMBING_GONG_PRESETS,
  ROSE_WINDOW_PRESETS,
].flat()
