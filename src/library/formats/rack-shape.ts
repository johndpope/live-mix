// What is looked for in the racks and the presets of Live, by the names that
// its files have for it. A preset is of a device, or of a rack with chains, and
// in a chain are presets again.

import { type Found } from './xml'

/** The inner two are where it is at its full level, for one that fades in and out. */
const RANGE = {
  Min: 'number',
  Max: 'number',
  CrossfadeMin: 'number',
  CrossfadeMax: 'number',
} as const

const FOLDERS = { RelativePathElement: ['Dir'] } as const

const FILE = {
  RelativePathType: 'number',
  /** Folders with the name of the file beside them, and since Live 11 a text with the name in it. */
  RelativePath: FOLDERS,
  Name: 'text',
  Path: 'text',
  SearchHint: { PathHint: FOLDERS, FileSize: 'number' },
  LivePackName: 'text',
} as const

const SAMPLE = {
  Name: 'text',
  IsActive: 'truth',
  Solo: 'truth',
  KeyRange: RANGE,
  VelocityRange: RANGE,
  SelectorRange: RANGE,
  RootKey: 'number',
  Detune: 'number',
  TuneScale: 'number',
  Volume: 'number',
  Panorama: 'number',
  SampleStart: 'number',
  SampleEnd: 'number',
  SustainLoop: { Start: 'number', End: 'number', Mode: 'number', Crossfade: 'number' },
  SampleRef: { FileRef: FILE, DefaultDuration: 'number', DefaultSampleRate: 'number' },
  SampleWarpProperties: { IsWarped: 'truth' },
} as const

const SWITCH = { IsOn: 'truth' } as const
/** Where a key or a velocity is led to: how far it moves something, and the number of what that is. */
const LED = { Amount: 'number', Connection: 'number' } as const
const LEADS = { 'ModConnections.0': LED, 'ModConnections.1': LED } as const

const DEVICE = {
  On: 'truth',
  Player: {
    MultiSampleMap: { SampleParts: { MultiSamplePart: [SAMPLE] } },
    /** What the device cuts of its samples by itself, in parts of them, and whether that goes round. */
    LoopModulators: {
      IsModulated: 'truth',
      SampleStart: 'number',
      SampleLength: 'number',
      LoopOn: 'truth',
    },
    SampleSelector: 'number',
    Reverse: 'truth',
    SubOsc: SWITCH,
  },
  Pitch: { TransposeKey: 'number', TransposeFine: 'number', Envelope: SWITCH },
  Filter: SWITCH,
  Shaper: SWITCH,
  VolumeAndPan: {
    Volume: 'number',
    Panorama: 'number',
    PanoramaRnd: 'number',
    /** How far the level goes by the velocity, 1 being all the way. */
    VolumeVelScale: 'number',
    Envelope: { AttackTime: 'number', SustainLevel: 'number', ReleaseTime: 'number' },
  },
  AuxEnv: SWITCH,
  Lfo: SWITCH,
  'AuxLfos.0': SWITCH,
  'AuxLfos.1': SWITCH,
  KeyDst: LEADS,
  VelDst: LEADS,
  Globals: { PlaybackMode: 'number', SpreadAmount: 'number', PortamentoMode: 'number' },
  /** Only a rack has one. */
  ChainSelector: 'number',
} as const

const CHAIN = {
  Name: 'text',
  IsSoloed: 'truth',
  MixerPreset: {
    AbletonDevicePreset: {
      Device: {
        AudioBranchMixerDevice: { Speaker: 'truth', Volume: 'number', Panorama: 'number' },
      },
    },
  },
  BranchSelectorRange: RANGE,
  ZoneSettings: {
    KeyRange: RANGE,
    VelocityRange: RANGE,
    /** A pad of a drum rack has these two in place of the ranges. */
    ReceivingNote: 'number',
    SendingNote: 'number',
    /** The pads of one group silence each other. 0 is none. */
    ChokeGroup: 'number',
  },
} as const

/** Written out as a type, since a preset has presets in itself. */
type PresetShape = Readonly<{
  Device: Readonly<{ '*': typeof DEVICE }>
  /** Whether a plug-in is on. Its preset has that and no `Device`. */
  IsOn: 'truth'
  BranchPresets: Readonly<{
    '*': typeof CHAIN & Readonly<{ DevicePresets: Readonly<{ '*': PresetShape }> }>
  }>
}>

const PRESET: PresetShape = {
  Device: { '*': DEVICE },
  IsOn: 'truth',
  BranchPresets: {
    '*': {
      ...CHAIN,
      DevicePresets: {
        get '*'() {
          return PRESET
        },
      },
    },
  },
}

/** A file holds a preset, or a device with nothing around it. */
export const LIVE_FILE = { Ableton: { '*': { ...PRESET, ...DEVICE } } } as const

export type RackPreset = { is: string } & Found<PresetShape>
export type RackDevice = { is: string } & Found<typeof DEVICE>
export type RackChain = Found<PresetShape['BranchPresets']['*']>
export type RackSample = Found<typeof SAMPLE>
export type RackRange = Found<typeof RANGE>
export type RackFile = Found<typeof FILE>
export type RackLeads = Found<typeof LEADS>
