// Writes the racks and presets of Live, element by element, from what was seen
// in real ones. What a person can move stands in a `Manual` of its own, with
// more beside it that nobody here asks for, and what the program keeps for
// itself stands on its element.

const attribute = (value: string | number | boolean): string =>
  String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;')

/** An element with a value of its own. */
const own = (name: string, value: string | number | boolean): string =>
  `<${name} Value="${attribute(value)}" />`

/** A value that a person can move. */
const moved = (name: string, value: string | number | boolean): string =>
  `<${name}><LomId Value="0" />${own('Manual', value)}<AutomationTarget Id="12"><LockEnvelope Value="1" /></AutomationTarget></${name}>`

const element = (name: string, ...inside: readonly string[]): string =>
  `<${name}>${inside.join('\n')}</${name}>`

type Range = readonly [low: number, high: number]

const range = (name: string, [low, high]: Range, fades: Range = [low, high]): string =>
  element(
    name,
    ...[own('Min', low), own('Max', high)],
    ...[own('CrossfadeMin', fades[0]), own('CrossfadeMax', fades[1])],
  )

const folders = (name: string, dirs: readonly string[]): string =>
  element(
    name,
    ...dirs.map((dir, i) => `<RelativePathElement Id="${i}" Dir="${attribute(dir)}" />`),
  )

/** How the file of a sample is named. `path` and `whole` as texts are the later way, and as folders the one before it. */
export interface RackFile {
  readonly name: string
  /** 1 is from the preset, 5 in a pack, 6 in the person's own library, 7 in what comes with the program, 0 nowhere. */
  readonly type?: number
  readonly path?: string | readonly string[]
  readonly whole?: string | readonly string[]
  readonly pack?: string
  readonly bytes?: number
}

export interface RackPart {
  readonly name?: string
  readonly file?: RackFile
  readonly isActive?: boolean
  readonly solo?: boolean
  readonly keys?: Range
  readonly velocities?: Range
  readonly selector?: Range
  /** Where a sample is at its full level, when it fades in and out at the ends of its keys or of another range. */
  readonly fades?: Partial<Record<'KeyRange' | 'VelocityRange' | 'SelectorRange', Range>>
  readonly root?: number
  readonly detune?: number
  readonly scale?: number
  readonly pan?: number
  readonly volume?: number
  /** The first frame and the last. */
  readonly frames?: Range
  readonly loop?: readonly [mode: number, first: number, last: number, fade?: number]
  readonly duration?: number
  readonly rate?: number
  readonly isWarped?: boolean
}

function fileRef({ name, type = 6, path, whole, pack = '', bytes = 0 }: RackFile): string {
  if (typeof path === 'string' || typeof whole === 'string') {
    return element(
      'FileRef',
      ...[own('RelativePathType', type), own('RelativePath', path as string)],
      ...[own('Path', (whole as string | undefined) ?? ''), own('Type', 1)],
      ...[own('LivePackName', pack), own('LivePackId', '')],
    )
  }
  return element(
    'FileRef',
    ...[own('HasRelativePath', path !== undefined), own('RelativePathType', type)],
    ...[folders('RelativePath', path ?? []), own('Name', name), own('Type', 2)],
    ...['<Data>', '000102FF', '</Data>', own('RefersToFolder', false)],
    element(
      'SearchHint',
      ...[folders('PathHint', whole ?? []), own('FileSize', bytes), own('Crc', 4711)],
    ),
    ...[own('LivePackName', pack), own('LivePackId', '')],
  )
}

const samplePart = (part: RackPart, i: number): string => {
  const { file, duration = 44100, rate = 44100, frames = [0, duration - 1] } = part
  const [mode, first, last, fade = 0] = part.loop ?? [0, 0, duration - 1]
  const loop = (name: string, kind: number): string =>
    element(
      name,
      ...[own('Start', first), own('End', last), own('Mode', kind)],
      ...[own('Crossfade', fade), own('Detune', 0)],
    )
  return `<MultiSamplePart Id="${i}" NeedsAnalysisData="true">${[
    ...[own('Name', part.name ?? file?.name.replace(/\.\w+$/, '') ?? ''), own('Selection', false)],
    ...[own('IsActive', part.isActive ?? true), own('Solo', part.solo ?? false)],
    range('KeyRange', part.keys ?? [0, 127], part.fades?.KeyRange),
    range('VelocityRange', part.velocities ?? [1, 127], part.fades?.VelocityRange),
    range('SelectorRange', part.selector ?? [0, 127], part.fades?.SelectorRange),
    ...[own('RootKey', part.root ?? 60), own('Detune', part.detune ?? 0)],
    ...[own('TuneScale', part.scale ?? 100), own('Panorama', part.pan ?? 0)],
    ...[own('Volume', part.volume ?? 1), own('Link', false)],
    ...[own('SampleStart', frames[0]), own('SampleEnd', frames[1])],
    ...[loop('SustainLoop', mode), loop('ReleaseLoop', 3)],
    element(
      'SampleRef',
      fileRef(file ?? { name: '', type: 0 }),
      ...[own('LastModDate', 1500000000), element('SourceContext'), own('SampleUsageHint', 0)],
      ...[own('DefaultDuration', duration), own('DefaultSampleRate', rate)],
    ),
    element('SampleWarpProperties', own('WarpMode', 0), own('IsWarped', part.isWarped ?? false)),
  ].join('\n')}</MultiSamplePart>`
}

export interface RackSampler {
  readonly parts?: readonly RackPart[]
  /** Whether it is the small one that holds one sample. */
  readonly isSimple?: boolean
  readonly on?: boolean
  readonly selector?: number
  readonly reverse?: boolean
  /** Where the device has its samples begin and how much of them it plays, as parts of them, and whether that goes round. */
  readonly cut?: {
    readonly start?: number
    readonly length?: number
    readonly loops?: boolean
    readonly counts?: boolean
  }
  /** Semitones, and cents. */
  readonly transpose?: readonly [keys: number, fine: number]
  /** In dB. It usually has -12. */
  readonly volume?: number
  /** How far its level goes by the velocity, 1 being all the way. A file written without it says nothing of that. */
  readonly follows?: number
  readonly pan?: number
  /** How far each note is put to one side or the other by chance. */
  readonly scatter?: number
  /** Milliseconds. */
  readonly attack?: number
  readonly release?: number
  /** What it falls to while a key is held, 1 being all of it. */
  readonly sustain?: number
  readonly way?: number
  /** How far apart the two voices are that it gives each note, and how a note goes on to the next: 0 is not at all. */
  readonly spread?: number
  readonly glide?: number
  /** What is switched on in it, by the names that a file has. */
  readonly switchedOn?: readonly string[]
  /** What a key or a velocity moves, by the name that a file has for where it comes from and the place in its list. */
  readonly led?: Readonly<Record<string, readonly [amount: number, to: number]>>
}

/** The device that plays samples. */
export function sampler(its: RackSampler): string {
  const isOn = (name: string): string =>
    moved('IsOn', its.switchedOn?.includes(name) ?? false) + element('Slot', element('Value'))
  const [key, fine] = its.transpose ?? [0, 0]
  return element(
    its.isSimple ? 'OriginalSimpler' : 'MultiSampler',
    ...[own('LomId', 0), own('IsExpanded', true), moved('On', its.on ?? true)],
    element(
      'Player',
      element(
        'MultiSampleMap',
        element('SampleParts', ...(its.parts ?? []).map(samplePart)),
        ...[own('LoadInRam', false), own('LayerCrossfade', 0)],
      ),
      element(
        'LoopModulators',
        ...[own('IsModulated', its.cut?.counts ?? true), moved('SampleStart', its.cut?.start ?? 0)],
        ...[moved('SampleLength', its.cut?.length ?? 1), moved('LoopOn', its.cut?.loops ?? false)],
      ),
      ...[moved('Reverse', its.reverse ?? false), moved('SampleSelector', its.selector ?? 0)],
      element('SubOsc', isOn('SubOsc')),
    ),
    element(
      'Pitch',
      ...[moved('TransposeKey', key), moved('TransposeFine', fine)],
      element('Envelope', isOn('PitchEnvelope')),
    ),
    ...['Filter', 'Shaper'].map((name) => element(name, isOn(name))),
    element(
      'VolumeAndPan',
      ...[moved('Volume', its.volume ?? -12), moved('Panorama', its.pan ?? 0)],
      moved('PanoramaRnd', its.scatter ?? 0),
      ...(its.follows === undefined ? [] : [moved('VolumeVelScale', its.follows)]),
      element(
        'Envelope',
        ...[moved('AttackTime', its.attack ?? 0.1), moved('DecayTime', 600)],
        ...[moved('SustainLevel', its.sustain ?? 1), moved('ReleaseTime', its.release ?? 50)],
      ),
    ),
    ...['AuxEnv', 'Lfo', 'AuxLfos.0', 'AuxLfos.1'].map((name) => element(name, isOn(name))),
    ...['KeyDst', 'VelDst', 'RelVelDst'].map((name) =>
      element(
        name,
        ...[0, 1].map((i) => {
          const [amount, to] = its.led?.[`${name}.${i}`] ?? [0, 0]
          return element(`ModConnections.${i}`, moved('Amount', amount), own('Connection', to))
        }),
      ),
    ),
    element(
      'Globals',
      ...[own('NumVoices', 6), moved('SpreadAmount', its.spread ?? 0)],
      ...[moved('PortamentoMode', its.glide ?? 0), own('IsSimpler', its.isSimple ?? false)],
      own('PlaybackMode', its.way ?? 0),
    ),
  )
}

/** A sample with a name, in a file that is called the same. */
export const part = (name: string, more: RackPart = {}): RackPart => ({
  file: { name: `${name}.wav`, path: ['Samples'] },
  ...more,
})

/** A device that plays one sample on every key, recorded at 60. */
export const simple = (name: string, more: RackPart = {}): string =>
  sampler({ isSimple: true, parts: [part(name, more)] })

/** A device of another kind: a synthesizer or an effect. */
export const other = (name: string, on = true): string =>
  element(name, moved('On', on), moved('Volume', 3), own('UserName', ''))

export interface RackChain {
  readonly name?: string
  readonly soloed?: boolean
  readonly speaker?: boolean
  readonly volume?: number
  readonly pan?: number
  readonly selector?: Range
  readonly keys?: Range
  readonly velocities?: Range
  /** The note that a pad answers to, counted down from 128, and the one that its device hears. */
  readonly pad?: readonly [receives: number, sends: number]
  /** The group of pads that silence each other, 1 to 16. A pad in none has 0. */
  readonly choke?: number
  /** Devices, and racks. */
  readonly devices?: readonly string[]
}

const isRack = (device: string): boolean => device.startsWith('<GroupDevicePreset')

const devicePreset = (device: string): string =>
  isRack(device)
    ? device
    : element(
        'AbletonDevicePreset',
        own('OverwriteProtectionNumber', 2561),
        element('Device', device),
      )

const branch = (kind: string, chain: RackChain, i: number): string =>
  `<${kind} Id="${i}">${[
    ...[own('Name', chain.name ?? ''), own('IsSoloed', chain.soloed ?? false)],
    element('DevicePresets', ...(chain.devices ?? []).map(devicePreset)),
    element(
      'MixerPreset',
      devicePreset(
        element(
          'AudioBranchMixerDevice',
          ...[moved('On', true), moved('Speaker', chain.speaker ?? true)],
          ...[moved('Volume', chain.volume ?? 1), moved('Panorama', chain.pan ?? 0)],
        ),
      ),
    ),
    range('BranchSelectorRange', chain.selector ?? [0, 0]),
    chain.pad
      ? element(
          'ZoneSettings',
          ...[own('ReceivingNote', chain.pad[0]), own('SendingNote', chain.pad[1])],
          own('ChokeGroup', chain.choke ?? 0),
        )
      : element(
          'ZoneSettings',
          range('KeyRange', chain.keys ?? [0, 127]),
          range('VelocityRange', chain.velocities ?? [1, 127]),
        ),
  ].join('\n')}</${kind}>`

export interface Rack {
  readonly kind?: 'DrumGroupDevice' | 'InstrumentGroupDevice' | 'AudioEffectGroupDevice'
  readonly on?: boolean
  readonly selector?: number
  readonly chains?: readonly RackChain[]
}

/** A rack, to stand in a file or in a chain of another one. */
export const rack = ({ kind = 'InstrumentGroupDevice', on, selector, chains = [] }: Rack): string =>
  `<GroupDevicePreset Id="1">${[
    element(
      'Device',
      element(
        kind,
        ...[moved('On', on ?? true), moved('ChainSelector', selector ?? 0), element('Branches')],
      ),
    ),
    element(
      'BranchPresets',
      ...chains.map((chain, i) =>
        branch(
          kind === 'DrumGroupDevice' ? 'DrumBranchPreset' : 'InstrumentBranchPreset',
          chain,
          i,
        ),
      ),
    ),
  ].join('\n')}</GroupDevicePreset>`

/** The text of a file that holds a rack or a device. */
export const liveFile = (inside: string): string =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<Ableton MajorVersion="5" MinorVersion="10.0_377" Creator="Live">\n${inside}\n</Ableton>\n`
