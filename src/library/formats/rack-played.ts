// What a rack asks for of the samples it plays that is not played here, in
// words, and how its devices are called.

import { Tally, type UnsupportedFeature } from '../../dsp/zones/report'
import { type NamedZone } from './parsed'
import { type RackDevice, type RackLeads, type RackRange, type RackSample } from './rack-shape'
import { listed, short } from './sentences'

/** A sample where keys play it, and what makes its sound. */
export interface Played {
  readonly zone: NamedZone
  /** What its file is called. */
  readonly file: string
  readonly sample: RackSample
  readonly device: RackDevice
  /** Whether its chain is set to one side, or one of those around that. */
  readonly isAside: boolean
  readonly effects?: Effects
}

/**
 * The devices of a chain that play nothing themselves, and those of the chains
 * around it. All that such a chain plays has the same ones. A list for each
 * sample would fill the memory from a small file.
 */
export interface Effects {
  readonly own: readonly string[]
  readonly around?: Effects
}

/** What the devices are that a file has names of its own for, in plain words. Three go by the names that a person knows them by. */
const CALLED: Readonly<Record<string, string>> = {
  ...{ InstrumentVector: 'Wavetable', UltraAnalog: 'Analog', DrumCell: 'Drum Sampler' },
  ...called('a compressor', 'Compressor2', 'GlueCompressor', 'MultibandDynamics'),
  ...called('an equaliser', 'Eq8', 'ChannelEq', 'FilterEQ3'),
  ...called('a filter', 'AutoFilter'),
  ...called('a gate', 'Gate'),
  ...called('a gain', 'StereoGain'),
  ...called('a panner', 'AutoPan'),
  ...called('a delay', 'CrossDelay', 'Delay', 'Echo', 'FilterDelay', 'GrainDelay'),
  ...called('a reverb', 'Hybrid', 'Reverb'),
  ...called('a chorus', 'Chorus', 'Chorus2'),
  ...called('a resonator', 'Corpus', 'Resonator'),
  ...called('a distortion', 'Overdrive', 'Redux', 'Saturator', 'Tube', 'Vinyl'),
  ...called('an amplifier', 'Amp'),
  ...called('a speaker', 'Cabinet'),
  ...called('a drum bus', 'DrumBuss'),
  ...called('a view of the spectrum', 'SpectrumAnalyzer'),
  ...called(
    'a device made in Max',
    ...['MxDeviceAudioEffect', 'MxDeviceInstrument', 'MxDeviceMidiEffect'],
  ),
}

function called(what: string, ...names: readonly string[]): Record<string, string> {
  return Object.fromEntries(names.map((name) => [name, what]))
}

/** Whether a name that a file has is that of a plug-in of another maker, by the kinds that there are of them. */
export const isPlugIn = (is: string): boolean =>
  /^(?:Au|Vst)(?![a-z])/.test(is) || /plug-?in/i.test(is)

/** A device in plain words, or by the words of the name that a file has for it. */
export function calledBy(is: string): string {
  if (Object.hasOwn(CALLED, is)) return CALLED[is]
  if (isPlugIn(is)) return 'a plug-in'
  const words = is.replace(/([a-z])(?=[A-Z\d])/g, '$1 ').replace(/([A-Z\d])(?=[A-Z][a-z])/g, '$1 ')
  return short(words)
}

/** The first three of some devices, each once, and how many more there are. */
export const calledAll = (devices: readonly string[]): string =>
  listed([...new Set(devices.map(calledBy))], 3)

/** What these samples ask for that is not played, with what is heard the most first. */
export function unplayed(all: readonly Played[]): UnsupportedFeature[] {
  const unsupported = new Tally()
  const says = (what: string, when: (one: Played) => boolean | undefined): void => {
    for (const one of all) if (when(one)) unsupported.add(what)
  }
  says('sounds played backwards', ({ device }) => device.Player?.Reverse)
  says('sounds stretched to the tempo', ({ sample }) => sample.SampleWarpProperties?.IsWarped)
  says('a start, a length or a loop that is set on the device', ({ device }) => cuts(device))
  says(
    'a pitch that moves by more than a semitone for each key',
    ({ zone: { pitchTrack = 1 } }) => pitchTrack > 1,
  )
  says(`effects (${calledAll(effectsOf(all))})`, ({ effects }) => effects !== undefined)
  says('filters', ({ device }) => device.Filter?.IsOn)
  says(
    'sounds that fall while a key is held',
    ({ device }) => (device.VolumeAndPan?.Envelope?.SustainLevel ?? 1) < 1,
  )
  says('a pitch that bends', ({ device }) => device.Pitch?.Envelope?.IsOn)
  says('an oscillator beside the samples', ({ device }) => device.Player?.SubOsc?.IsOn)
  says('distortion', ({ device }) => device.Shaper?.IsOn)
  says('notes doubled to both sides (Spread)', ({ device }) => isSet(device.Globals?.SpreadAmount))
  says('notes that glide into each other', ({ device }) => isSet(device.Globals?.PortamentoMode))
  says('loops that go there and back', ({ sample }) => sample.SustainLoop?.Mode === THERE_AND_BACK)
  says('loops of another kind', ({ sample }) => !KNOWN_LOOPS.has(sample.SustainLoop?.Mode ?? 0))
  says(
    'loops that lie outside of what is played',
    ({ sample, zone }) => goesRound(sample) && !zone.loop,
  )
  says('fades from one sample to the next', ({ sample }) =>
    [sample.KeyRange, sample.VelocityRange, sample.SelectorRange].some(fades),
  )
  says(
    'a place to the left or the right',
    ({ sample, device: { VolumeAndPan: its }, isAside }) =>
      [sample.Panorama, its?.Panorama, its?.PanoramaRnd].some(isSet) || isAside,
  )
  says('movement by an LFO or an envelope', ({ device }) =>
    [device.Lfo, device['AuxLfos.0'], device['AuxLfos.1'], device.AuxEnv].some((by) => by?.IsOn),
  )
  says('movement by the key or the velocity', ({ device }) =>
    [device.KeyDst, device.VelDst].some(leadsOn),
  )
  return unsupported.list()
}

/** The effects that some samples go through, those nearest to a sample first. */
function effectsOf(all: readonly Played[]): string[] {
  const seen = new Set<Effects>()
  for (const { effects } of all) {
    // Where one was seen, so were those around it.
    for (let at = effects; at && !seen.has(at); at = at.around) seen.add(at)
  }
  return [...seen].flatMap(({ own }) => own)
}

/** How a loop goes round, by the numbers that Live has for it. 0 is not at all. */
export const THERE_AND_BACK = 2
const KNOWN_LOOPS = new Set([0, 1, THERE_AND_BACK])

/** Whether a sample has a loop that can be played here. */
export const goesRound = ({ SustainLoop: loop }: RackSample): boolean =>
  loop?.Mode === 1 || loop?.Mode === THERE_AND_BACK

/** Whether a value is there and is not 0. */
export const isSet = (value: number | undefined): boolean => value !== undefined && value !== 0

/** Whether a device has its samples begin, end or go round elsewhere than is said at each of them. */
function cuts({ Player: player }: RackDevice): boolean {
  const { IsModulated, SampleStart, SampleLength = 1, LoopOn } = player?.LoopModulators ?? {}
  return IsModulated !== false && (isSet(SampleStart) || SampleLength < 1 || LoopOn === true)
}

const leadsOn = (by: RackLeads | undefined): boolean =>
  [by?.['ModConnections.0'], by?.['ModConnections.1']].some(
    (led) => isSet(led?.Amount) && isSet(led?.Connection),
  )

const fades = (range: RackRange | undefined): boolean => {
  const { Min = 0, Max = 127, CrossfadeMin = Min, CrossfadeMax = Max } = range ?? {}
  return CrossfadeMin > Min || CrossfadeMax < Max
}
