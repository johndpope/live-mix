// Reads the racks and the presets of Live (`.adg`, `.adv`), handed over as the
// text that is packed in them. A drum rack has a chain for each pad, an
// instrument rack splits the keys and the velocities between its chains, a
// chain can hold a rack again, and in the end there are samplers with samples
// in them. What plays on a key is worked out on the way down to those.
//
// What is known of these files was learned from real ones. They say more than
// is played here: docs/instrument-formats.md has what is left out.

import { gainBy, rangeDbOf, type StruckZone } from '../../dsp/zones/report'
import { type ZoneLoop } from '../../dsp/zones/zone-map'
import { type NamedSound } from '../instrument-host'
import { type NamedZone, type ParsedFile } from './parsed'
import { endEachOther, padOf } from './rack-choke'
import { soundOf } from './rack-file'
import {
  calledAll,
  calledBy,
  type Effects,
  goesRound,
  isPlugIn,
  isSet,
  type Played,
  THERE_AND_BACK,
  unplayed,
} from './rack-played'
import {
  LIVE_FILE,
  type RackChain,
  type RackDevice,
  type RackPreset,
  type RackRange,
  type RackSample,
} from './rack-shape'
import { ALL, type Range, shared } from './ranges'
import { namesListed } from './sentences'
import { selected, type Voice } from './takes'
import { gather } from './xml'

const SAMPLERS = new Set(['MultiSampler', 'OriginalSimpler'])
const INSTRUMENT_RACKS = new Set(['DrumGroupDevice', 'InstrumentGroupDevice'])
const SYNTHESIZERS = new Set(['Operator', 'InstrumentVector', 'UltraAnalog'])
/** It plays samples too, and no file was there to learn from how it says which. */
const UNKNOWN_SAMPLER = 'DrumCell'

const NOT_ONE = 'This is not a rack or a preset of Live, whatever its name says.'
const SILENT =
  'Nothing that is recorded in it plays: all of it is turned off, or neither a key nor its selector leads to it.'
const UNKNOWN = `It plays its samples with ${calledBy(UNKNOWN_SAMPLER)}, and how the files of that are built is not known here.`

/** Reads the text of a rack or a preset into zones. Never throws. */
export function parseRack(text: string): ParsedFile {
  const read = gather(text, LIVE_FILE)
  if ('wrong' in read) return nothing(read.wrong)
  const [top] = read.found.Ableton?.['*'] ?? []
  if (!top) return nothing(NOT_ONE)
  const preset: RackPreset =
    top.Device || top.BranchPresets ? top : { is: '', Device: { '*': [top] } }

  const finds: Finds = {
    ...{ sounds: new Map(), ids: new Map(), notChosen: new Set() },
    ...{ groups: 0, pads: 0 },
  }
  const { played, leftOut } = comesOf(
    preset,
    { keys: ALL, velocities: ALL, shift: 0, volume: 1, isAside: false },
    finds,
  )
  if (played.length === 0) {
    const devices = devicesIn(preset)
    if (devices.some(hasSamples)) return nothing(SILENT)
    if (devices.some(({ is }) => is === UNKNOWN_SAMPLER)) return nothing(UNKNOWN)
    return { ...nothing(), without: whatItIs(devices) }
  }
  const { hints, areUneven } = comingAndGoing(played)
  const apart = played.filter(isPlayedApart).length
  const warnings: string[] = []
  if (leftOut.length > 0) {
    const [play, was] = leftOut.length === 1 ? ['plays', 'was'] : ['play', 'were']
    warnings.push(
      `${leftOut.length} of its chains ${play} with devices that are not read here, and ${was} left out: ${calledAll(leftOut.flat())}.`,
    )
  }
  if (finds.notChosen.size > 0) {
    warnings.push(
      `Its selector stays where it stands, so only what it lets through there is played. Left out: ${namesListed([...finds.notChosen], 4)}.`,
    )
  }
  if (finds.groups > 0) {
    warnings.push('Its selector chooses between takes of one sound. They are played in turn.')
  }
  if (apart > 0) {
    const [are, own, they] = apart === 1 ? ['is', 'its', 'it plays'] : ['are', 'their', 'they play']
    warnings.push(
      `${apart} of its samples ${are} played in a way of ${own} own, such as once or in slices. Which that is was not known here, so ${they} as the others do.`,
    )
  }
  if (areUneven) {
    warnings.push(
      'Its samples do not all come in and die away as fast. The times of the middle one are taken for all.',
    )
  }
  return {
    map: { zones: played.map(({ zone }) => zone) },
    sounds: finds.sounds,
    hints,
    rangeDb: rangeDbOf(played.flatMap(struck)),
    unsupported: unplayed(played),
    warnings,
  }
}

const nothing = (...warnings: string[]): ParsedFile => ({
  ...{ map: { zones: [] }, hints: {}, unsupported: [], warnings },
})

// --- Down through the racks -----------------------------------------------------------------

/** What is found on the way, beside what plays. */
interface Finds {
  readonly sounds: Map<string, NamedSound>
  /** The name that the zones have for a sound, by all that is said of it. */
  readonly ids: Map<string, string>
  /** What the selectors leave out, by name. */
  readonly notChosen: Set<string>
  /** How many sounds have takes that are played in turn. */
  groups: number
  /** How many pads end others. */
  pads: number
}

/** What the chains around a device let through to it. */
interface Around {
  /** The keys that are struck, and not the notes that the device hears of them. */
  readonly keys: Range
  readonly velocities: Range
  /** How far the note that is heard lies over the key that is struck. */
  readonly shift: number
  /** How loud they make it, 1 being as it is. */
  readonly volume: number
  /** Whether one of them puts it to the left or the right. */
  readonly isAside: boolean
  /** What its sound goes through in them. */
  readonly effects?: Effects
}

interface Comes {
  readonly played: readonly Played[]
  /** The devices of chains that play no samples, for each of those chains. */
  readonly leftOut: readonly (readonly string[])[]
}

const NOTHING: Comes = { played: [], leftOut: [] }

/** What a preset plays: a device, or a rack with all that is in it. */
function comesOf(preset: RackPreset, around: Around, finds: Finds): Comes {
  const [device] = preset.Device?.['*'] ?? []
  if (!device || device.On === false) return NOTHING
  if (SAMPLERS.has(device.is)) return { played: ofSampler(device, around, finds), leftOut: [] }
  if (!INSTRUMENT_RACKS.has(device.is)) return NOTHING
  const voices = alone(preset.BranchPresets?.['*'] ?? [], ({ IsSoloed }) => IsSoloed)
    .filter((chain) => mixerOf(chain)?.Speaker !== false)
    .map((chain) => ({
      name: chain.Name ?? '',
      range: rangeOf(chain.BranchSelectorRange),
      pad: padOf(chain),
      ...ofChain(chain, around, finds),
    }))
  const chosen = throughSelector(voices, device.ChainSelector, finds)
  const sounding = endEachOther(chosen, () => (finds.pads += 1))
  return {
    played: sounding.flatMap(({ played }) => played),
    leftOut: sounding.flatMap(({ leftOut }) => leftOut),
  }
}

/** Those that are soloed, or all of them when none is. */
function alone<T>(all: readonly T[], isSoloed: (one: T) => boolean | undefined): readonly T[] {
  const soloed = all.filter(isSoloed)
  return soloed.length > 0 ? soloed : all
}

const mixerOf = ({ MixerPreset: preset }: RackChain) =>
  preset?.AbletonDevicePreset?.Device?.AudioBranchMixerDevice

function ofChain(chain: RackChain, around: Around, finds: Finds): Comes {
  const inside = throughChain(chain, around)
  if (!inside) return NOTHING
  const presets = chain.DevicePresets?.['*'] ?? []
  const others = presets.flatMap(othersIn)
  const effects = others.length > 0 ? { own: others, around: around.effects } : around.effects
  const each = presets.map((preset) => comesOf(preset, { ...inside, effects }, finds))
  const played = each.flatMap((one) => one.played)
  const leftOut = each.flatMap((one) => one.leftOut)
  if (played.length > 0) return { played, leftOut }
  // With no sampler in it, one of the others is what was to be heard.
  const isOfOthers = others.length > 0 && !presets.some(isInstrument)
  const synthesizers = others.filter((is) => SYNTHESIZERS.has(is))
  return {
    played,
    leftOut: isOfOthers ? [synthesizers.length > 0 ? synthesizers : others] : leftOut,
  }
}

const isInstrument = ({ Device: device }: RackPreset): boolean =>
  (device?.['*'] ?? []).some(({ is }) => SAMPLERS.has(is) || INSTRUMENT_RACKS.has(is))

/** The devices of a preset that is neither a sampler nor a rack of instruments, as far as they are on. */
function othersIn(preset: RackPreset): string[] {
  if (isInstrument(preset)) return []
  const isOn = deviceOf(preset)?.On !== false
  // A rack of effects is the effects in it.
  return isOn
    ? devicesIn(preset)
        .slice(preset.BranchPresets ? 1 : 0)
        .filter(({ On: on }) => on !== false)
        .map(({ is }) => is)
    : []
}

/**
 * The device of a preset. A plug-in of another maker has none: its own preset
 * stands in its place, and is called by what kind of plug-in it is.
 */
function deviceOf({ is, Device: device, BranchPresets: chains, IsOn }: RackPreset) {
  const [its] = device?.['*'] ?? []
  return its ?? (device || chains ? undefined : { is, On: IsOn })
}

/** Every device of a preset and of those in it, the outermost first. */
function devicesIn(preset: RackPreset): RackDevice[] {
  const device = deviceOf(preset)
  const inside = (preset.BranchPresets?.['*'] ?? []).flatMap((chain) =>
    (chain.DevicePresets?.['*'] ?? []).flatMap(devicesIn),
  )
  return device ? [device, ...inside] : inside
}

/** What a chain lets through of what is around it, or undefined where that is nothing. */
function throughChain(chain: RackChain, around: Around): Around | undefined {
  const { KeyRange, VelocityRange, ReceivingNote: receives, SendingNote } = chain.ZoneSettings ?? {}
  const mixer = mixerOf(chain)
  const through = {
    ...around,
    volume: around.volume * (mixer?.Volume ?? 1),
    isAside: around.isAside || isSet(mixer?.Panorama),
  }
  if (receives !== undefined) {
    // Live counts the pads down from 128.
    const hears = 128 - receives
    const key = hears - around.shift
    const keys = shared([key, key], around.keys)
    return keys && { ...through, keys, shift: (SendingNote ?? hears) - key }
  }
  const keys = shared(asStruck(KeyRange, around), around.keys)
  const velocities = shared(velocitiesOf(VelocityRange), around.velocities)
  return keys && velocities && { ...through, keys, velocities }
}

const rangeOf = ({ Min = 0, Max = 127 }: RackRange = {}): Range => [Min, Max]

/** The keys that are struck for a range of the notes that are heard. */
const asStruck = (range: RackRange | undefined, { shift }: Around): Range => {
  const [first, last] = rangeOf(range)
  return [first - shift, last - shift]
}

/** Nobody strikes a key at a velocity of 0, so a range from 1 is one from the softest. */
const velocitiesOf = (range: RackRange | undefined): Range => {
  const [first, last] = rangeOf(range)
  return [first <= 1 ? 0 : first, last]
}

function throughSelector<V extends Voice>(
  voices: readonly V[],
  selector = 0,
  finds: Finds,
): readonly V[] {
  const { sounding, notChosen } = selected(voices, selector, () => (finds.groups += 1))
  for (const { name, played } of notChosen) {
    if (name !== '') finds.notChosen.add(name)
    else for (const { zone, file } of played) finds.notChosen.add(zone.name ?? file)
  }
  return sounding
}

// --- What a sampler plays -------------------------------------------------------------------

const samplesOf = (device: RackDevice): readonly RackSample[] =>
  device.Player?.MultiSampleMap?.SampleParts?.MultiSamplePart ?? []

const hasSamples = (device: RackDevice): boolean =>
  SAMPLERS.has(device.is) && samplesOf(device).some((sample) => soundOf(sample))

function ofSampler(device: RackDevice, around: Around, finds: Finds): readonly Played[] {
  const voices = alone(samplesOf(device), ({ Solo }) => Solo).flatMap((sample): Voice[] => {
    const played = sample.IsActive === false ? undefined : playedBy(sample, device, around, finds)
    if (!played) return []
    return [{ name: sample.Name ?? '', range: rangeOf(sample.SelectorRange), played: [played] }]
  })
  return throughSelector(voices, device.Player?.SampleSelector, finds).flatMap((one) => one.played)
}

/** The level that a device has until somebody moves it, in dB. */
const USUAL_LEVEL = -12

/** Where the keys play a sample, or undefined where none does, or where there is no sound to it. */
function playedBy(
  sample: RackSample,
  device: RackDevice,
  around: Around,
  finds: Finds,
): Played | undefined {
  const named = soundOf(sample)
  const keys = shared(asStruck(sample.KeyRange, around), around.keys)
  const velocities = shared(velocitiesOf(sample.VelocityRange), around.velocities)
  const volume = (sample.Volume ?? 1) * around.volume
  if (!named || !keys || !velocities || volume <= 0) return undefined

  const { TransposeKey: transpose = 0, TransposeFine: fine = 0 } = device.Pitch ?? {}
  const pitchTrack = (sample.TuneScale ?? 100) / 100
  // Where the pitch follows the keys, a step of the device is a step of the root.
  const steps = pitchTrack === 1 ? transpose : 0
  const root = (sample.RootKey ?? 60) - around.shift - steps
  const rootKey = Math.min(127, Math.max(0, root))
  const tuneCents =
    (sample.Detune ?? 0) + fine + 100 * (transpose - steps) + 100 * pitchTrack * (rootKey - root)
  const level = (device.VolumeAndPan?.Volume ?? USUAL_LEVEL) - USUAL_LEVEL
  // To a thousandth, since Live writes 6 dB as 1.99526584.
  const gainDb = Math.round(1000 * (20 * Math.log10(volume) + level)) / 1000
  const { Name: name = '' } = sample
  const [start, last] = [sample.SampleStart ?? 0, sample.SampleEnd ?? 0]
  // One frame is no sound, so a sample that is said to have no more was never cut.
  const end = last > start ? last + 1 : undefined
  const loop = loopOf(sample, start, Math.min(end ?? Infinity, named.frames ?? Infinity))
  const zone: NamedZone = {
    ...(name !== '' && { name }),
    ...{ sample: idOf(named, finds), rootKey, loKey: keys[0], hiKey: keys[1] },
    ...{ loVel: velocities[0], hiVel: velocities[1] },
    ...(tuneCents !== 0 && { tuneCents }),
    ...(gainDb !== 0 && { gainDb }),
    ...(pitchTrack !== 1 && { pitchTrack }),
    ...(start > 0 && { start }),
    ...(end !== undefined && { end }),
    ...(loop && { loop }),
  }
  const { isAside, effects } = around
  return { zone, file: named.name, sample, device, isAside, effects }
}

/** The name that the zones have for a sound: its number, the same one for what is said alike. */
function idOf(named: NamedSound, { ids, sounds }: Finds): string {
  const said = JSON.stringify(named)
  const id = ids.get(said) ?? String(ids.size)
  ids.set(said, id)
  sounds.set(id, named)
  return id
}

/** A loop made to turn round at its end has no end that fits its start, so it gets a fade there, in seconds. */
const FADE_AT_TURN = 0.02

/** Where a sample goes round in what is played of it, or undefined where it does not. */
function loopOf(sample: RackSample, from: number, to: number): ZoneLoop | undefined {
  const {
    Start: start = 0,
    End: last = 0,
    Mode: mode,
    Crossfade: crossfade = 0,
  } = sample.SustainLoop ?? {}
  if (!goesRound(sample) || start < from || last <= start || last > to) return undefined
  return {
    ...{ start, end: Math.min(last + 1, to) },
    ...(crossfade > 0 && { crossfade }),
    ...(crossfade <= 0 && mode === THERE_AND_BACK && { crossfadeSec: FADE_AT_TURN }),
  }
}

// --- How it comes and goes ------------------------------------------------------------------

/** Whether a sample is played in another way than for as long as its key is held. */
const isPlayedApart = ({ device }: Played): boolean => (device.Globals?.PlaybackMode ?? 0) !== 0

/** The longest that a note takes to come in without anybody hearing that it does, in milliseconds. */
const AT_ONCE = 50

/** How long the notes take to come in and to die away: as long as those of the middle one of the samples. */
function comingAndGoing(all: readonly Played[]): {
  readonly hints: ParsedFile['hints']
  readonly areUneven: boolean
} {
  const timesOf = (name: 'AttackTime' | 'ReleaseTime'): number[] =>
    all
      .filter((one) => !isPlayedApart(one))
      .flatMap(({ device }) => device.VolumeAndPan?.Envelope?.[name] ?? [])
      .sort((one, other) => one - other)
  const middle = (times: readonly number[]): number | undefined => times[(times.length - 1) >> 1]
  const isUneven = (times: readonly number[]): boolean =>
    (times.at(-1) ?? 0) > Math.max(AT_ONCE, 2 * (times[0] ?? 0))
  const [attacks, releases] = [timesOf('AttackTime'), timesOf('ReleaseTime')]
  const [attack, release] = [middle(attacks), middle(releases)]
  return {
    hints: {
      ...(attack !== undefined && { attackSec: attack / 1000 }),
      ...(release !== undefined && { releaseSec: release / 1000 }),
    },
    areUneven: isUneven(attacks) || isUneven(releases),
  }
}

/** How loud a sample is struck, where its device says how far that goes by the velocity. */
function struck({ zone, device }: Played): StruckZone[] {
  const follows = device.VolumeAndPan?.VolumeVelScale
  return follows === undefined ? [] : [{ ...zone, gainAt: gainBy(follows) }]
}

// --- What has nothing recorded in it --------------------------------------------------------

/** What a preset is in which nothing is recorded, by its devices, the outermost first. */
function whatItIs([outermost, ...inside]: readonly RackDevice[]): string {
  const is = outermost?.is ?? 'InstrumentGroupDevice'
  if (SAMPLERS.has(is)) return 'a sampler with no sample in it'
  if (SYNTHESIZERS.has(is)) return 'a preset of a synthesizer'
  if (is.endsWith('GroupDevice') && !INSTRUMENT_RACKS.has(is)) return 'a rack of effects'
  if (!INSTRUMENT_RACKS.has(is)) return `a preset of ${calledBy(is)}`
  if (inside.some((device) => SYNTHESIZERS.has(device.is))) return 'a rack with a synthesizer in it'
  if (inside.some((device) => isPlugIn(device.is))) return 'a rack with a plug-in in it'
  const isOther = (device: RackDevice): boolean =>
    !SAMPLERS.has(device.is) && !INSTRUMENT_RACKS.has(device.is)
  return inside.some(isOther) ? 'a rack with no recordings in it' : 'an empty rack'
}
