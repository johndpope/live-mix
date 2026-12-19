// The recordings of an instrument, read for the notes that play them: those
// alone, and of each as much as is heard. The low notes of a piano ring for
// twenty seconds and more, and all of them together are more than a sampler
// holds. Where what some notes play is more as well, as it is where a drummer
// never strikes the same take twice, they are shared out among several.

import { type PatchDevice, patchDeviceParams } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import { ZONE_SAMPLER_DESCRIPTOR, ZONE_SAMPLER_DEVICE } from '../../dsp/devices/zone-sampler.gen'
import {
  compactZone,
  normalizeZoneMap,
  planZoneLoad,
  prepareZoneLoad,
  type ResolvedZone,
  type Zone,
  type ZoneMap,
  type ZonePlan,
  type ZoneSample,
  type ZoneSampleInfo,
} from '../../dsp/zones/zone-map'
import { type InstrumentZone, type LibrarySound } from '../../library/types'
import { type LoadedNotes, type StruckNote } from './format'
import { type Shelf } from './shelf'
import { groupsOf, neededZones, type Picked } from './shelf-picks'

/** What the sampler holds, as its own description says. */
const HOLDS = ZONE_SAMPLER_DEVICE.zones ?? { maxZones: 0, maxSamples: 0, poolFloats: 0 }
/** The most samplers that play one stretch: what they hold is all in memory at once. */
const MOST_SHARES = 8
/** What is done with more than that: one channel is made of two, then takes are left out, then keys. */
const THIN = { overBudget: 'thin' } as const
/** The fewest frames it takes for a sound, and for a loop. */
const FEWEST = 4
/** How many recordings are read at the same time. */
const SIDE_BY_SIDE = 4
/**
 * What the sampler reads after a release, as a share of it: that is the time to
 * 60 dB down, and it goes on to 100. In its steps of 32 bits that is a little
 * more than two thirds.
 */
export const AFTER_RELEASE = 0.7
/**
 * How slow a key far under a recording can make it go by, in frames a second: a
 * frame for every 64 that are rendered, at the highest rate there is.
 */
const SLOWEST = 192000 / 64
/** What is kept after the last that is heard, in seconds: the sampler fades the end of what it has. */
const SPARE_SEC = 0.01

/** Where recordings are read. What is made on the way need be no longer than so many `frames`. */
export interface ZoneShelf extends Pick<Shelf, 'get'> {
  audio(id: string, frames: number): Promise<PlanarAudio>
}

/** The zones that some notes need, and how much of each of their recordings. */
interface Needs {
  readonly map: ZoneMap
  readonly sizes: Readonly<Record<string, ZoneSampleInfo>>
  readonly picks: readonly Picked[]
}

/**
 * What an instrument needs to play these notes as it does with every recording
 * loaded, in as many shares as it takes for a sampler to hold each. Where that
 * would be too many of them, it is as much as there is room for.
 */
export async function loadZones(
  shelf: ZoneShelf,
  name: string,
  zones: readonly InstrumentZone[],
  notes: readonly StruckNote[],
  instrument: PatchDevice,
): Promise<LoadedNotes[]> {
  const settings = patchDeviceParams(ZONE_SAMPLER_DESCRIPTOR, instrument)
  const refusal = (plan: ZonePlan): Error =>
    new Error(`live-mix: "${name}" cannot be played: ${plan.ok ? '' : plan.reason}`)
  const all = resolvedZones(withRoom(shelf, zones, notes, instrument))
  const { shares } = sharedOut(needsOf(shelf, all, notes, settings))
  // Nothing is read in vain: what cannot be played is refused before that.
  const planned = shares.map((share) => {
    let left = all
    for (;;) {
      const needs = needsOf(
        ...([shelf, left] as const),
        share.map((i) => notes[i]),
        settings,
      )
      const plan = planZoneLoad(needs.map, needs.sizes, HOLDS, THIN)
      if (!plan.ok) throw refusal(plan)
      if (plan.zones.length === needs.map.zones.length) return { share, ...needs }
      // What stays plays the notes of what has gone as well, and more of it may be heard then.
      left = plan.zones
    }
  })
  const loaded: LoadedNotes[] = []
  for (const { share, map, sizes } of planned) {
    const { plan, load } = prepareZoneLoad(map, await read(shelf, sizes), HOLDS, THIN)
    if (!load) throw refusal(plan)
    loaded.push({ notes: share, zones: load })
  }
  return loaded
}

/**
 * The zones of an instrument without the layers that there is no room for when
 * it plays these notes: the same ones where there is room for all. Layers go
 * first: that a piano has become one channel is heard, and that a note is of the
 * layer beside its own is hardly. What goes after them is for the plan to say.
 */
export function withRoom<Z extends InstrumentZone>(
  shelf: Pick<Shelf, 'get'>,
  zones: readonly Z[],
  notes: readonly StruckNote[],
  instrument: PatchDevice,
): readonly Z[] {
  const settings = patchDeviceParams(ZONE_SAMPLER_DESCRIPTOR, instrument)
  const all = resolvedZones(zones)
  let left = all
  for (;;) {
    const needs = needsOf(shelf, left, notes, settings)
    const fewer = !sharedOut(needs).fit && withoutLayer(left, needs.picks)
    if (!fewer) return left === all ? zones : zones.filter((_, i) => left.includes(all[i]))
    left = fewer
  }
}

/** Zones of the library as the sampler has them, with every value it would fill in. */
export const resolvedZones = (zones: readonly InstrumentZone[]): ResolvedZone[] =>
  normalizeZoneMap({ zones: zones.map(zoneOf) }).map.zones

/** A zone of the library as the sampler's own. */
const zoneOf = ({ turn, loop, ...zone }: InstrumentZone): Zone => ({
  ...{ sample: zone.sound, rootKey: zone.rootNote },
  ...{ tuneCents: zone.tuneCents, pitchTrack: zone.pitchTrack },
  ...{ loKey: zone.lowNote, hiKey: zone.highNote },
  ...{ loVel: zone.lowVelocity, hiVel: zone.highVelocity },
  ...{ gainDb: zone.gainDb, pan: zone.pan, start: zone.startFrame, end: zone.endFrame },
  loop: loop && { start: loop.startFrame, end: loop.endFrame, crossfadeSec: loop.crossfadeSec },
  roundRobin: turn && { group: turn.group, position: turn.position, length: turn.of },
})

// --- How much of what ---------------------------------------------------------------

function needsOf(
  shelf: Pick<Shelf, 'get'>,
  zones: readonly ResolvedZone[],
  notes: readonly StruckNote[],
  settings: Readonly<Record<string, number>>,
): Needs {
  const { zones: needed, picks } = neededZones(zones, notes)
  const sizes: Record<string, ZoneSampleInfo> = {}
  for (const { sample } of needed) {
    const { channels, sampleRate } = recordingOf(shelf, sample).heard
    sizes[sample] = { frames: FEWEST, channels, sampleRate }
  }
  picks.forEach(({ played }, i) => {
    for (const zone of played) {
      const { seconds, sampleRate } = recordingOf(shelf, zone.sample).heard
      const heard = framesHeard(zone, notes[i], sampleRate, settings)
      const size = sizes[zone.sample]
      size.frames = Math.max(size.frames, Math.min(heard, Math.round(seconds * sampleRate)))
    }
  })
  return { map: { zones: needed.map(compactZone) }, sizes, picks }
}

/** A recording of the library, which is there: what plays it was read there too. */
export function recordingOf(shelf: Pick<Shelf, 'get'>, id: string): LibrarySound {
  const entry = shelf.get(id)
  if (entry?.type !== 'sound') throw new Error(`live-mix: the library has no recording "${id}"`)
  return entry
}

const ratioOf = (semitones: number): number => 2 ** (semitones / 12)

/** How far into its recording a note plays a zone, in frames. */
export function framesHeard(
  { rootKey, tuneCents, pitchTrack, start, end, loop }: ResolvedZone,
  { note, seconds }: StruckNote,
  sampleRate: number,
  { tune, fine, release }: Readonly<Record<string, number>>,
): number {
  const last = end || Infinity
  if (loop) {
    const round = Math.min(loop.end || last, last)
    if (round - Math.max(loop.start, start) >= FEWEST) return round
  }
  const onKey = sampleRate * ratioOf((note - rootKey) * pitchTrack + tuneCents / 100)
  const speed = Math.max(SLOWEST, onKey) * ratioOf(tune + fine / 100)
  const heard = seconds + AFTER_RELEASE * release + SPARE_SEC
  // Between two frames it reads those around them.
  return FEWEST + Math.min(last, start + Math.ceil(heard * speed))
}

// --- More than one sampler holds ----------------------------------------------------

/** Some of the notes, by where they stand among all, and what their recordings are chosen from. */
interface Share {
  readonly notes: number[]
  readonly zones: Set<ResolvedZone>
  readonly samples: Set<string>
}

/**
 * The notes in as many shares as it takes for a sampler to hold each, and
 * whether there is room for all of them then. A share is counted with all that
 * its notes choose from, which is the most that it can need by itself.
 */
function sharedOut({ map, sizes, picks }: Needs): { shares: number[][]; fit: boolean } {
  if (planZoneLoad(map, sizes, HOLDS).ok) return { shares: [picks.map((_, i) => i)], fit: true }
  const floats = new Map(
    Object.entries(sizes).map(([id, { frames, channels }]) => [id, frames * Math.min(2, channels)]),
  )
  const floatsOf = (samples: Iterable<string>): number =>
    [...samples].reduce((sum, id) => sum + (floats.get(id) ?? FEWEST), 0)
  const shares: Share[] = []
  let fit = true
  // The large ones first, and the small ones in what is left beside them.
  for (const lot of lotsOf(picks).sort((a, b) => floatsOf(b.samples) - floatsOf(a.samples))) {
    const tried = shares.map((share) => {
      const zones = share.zones.size + besides(lot.zones, share.zones).length
      const more = besides(lot.samples, share.samples)
      const samples = share.samples.size + more.length
      return { share, zones, samples, all: floatsOf(share.samples) + floatsOf(more) }
    })
    const first = tried.find(
      ({ zones, samples, all }) =>
        zones <= HOLDS.maxZones && samples <= HOLDS.maxSamples && all <= HOLDS.poolFloats,
    )
    if (first) into(first.share, lot)
    // One that is more than a sampler holds has its own: to leave others out would not help it.
    else if (shares.length < MOST_SHARES) shares.push(lot)
    else {
      into(tried.sort((a, b) => a.all - b.all)[0].share, lot)
      fit = false
    }
  }
  return { shares: shares.map(({ notes }) => notes.sort((a, b) => a - b)), fit }
}

/** The notes in lots that stay together: those that take turns, since a take would miss its own without the others. */
function lotsOf(picks: readonly Picked[]): Share[] {
  const lots = new Set<Share>()
  const lotOf = new Map<number, Share>()
  picks.forEach(({ among }, i) => {
    const [lot = { notes: [], zones: new Set(), samples: new Set() }, ...others] = new Set<Share>(
      [...groupsOf(among)].flatMap((group) => lotOf.get(group) ?? []),
    )
    const samples = new Set(among.map(({ sample }) => sample))
    for (const other of [{ notes: [i], zones: new Set(among), samples }, ...others]) {
      into(lot, other)
      lots.delete(other)
    }
    lots.add(lot)
    for (const group of groupsOf(lot.zones)) lotOf.set(group, lot)
  })
  return [...lots]
}

function into({ notes, zones, samples }: Share, other: Share): void {
  notes.push(...other.notes)
  for (const zone of other.zones) zones.add(zone)
  for (const sample of other.samples) samples.add(sample)
}

/** What a share would have to hold besides what it does. */
const besides = <T>(others: ReadonlySet<T>, those: ReadonlySet<T>): T[] =>
  [...others].filter((one) => !those.has(one))

// --- More than there is room for ----------------------------------------------------

const layerOf = ({ loVel, hiVel }: ResolvedZone): string => `${loVel}:${hiVel}`

const keysOf = ({ loKey, hiKey }: ResolvedZone): number[] =>
  Array.from({ length: hiKey - loKey + 1 }, (_, i) => loKey + i)

/** The zones without the layer that the fewest notes play, but where a key has no other. Undefined where none can go. */
function withoutLayer(
  zones: readonly ResolvedZone[],
  picks: readonly Picked[],
): ResolvedZone[] | undefined {
  const uses = new Map(zones.map((zone) => [layerOf(zone), 0]))
  for (const { played } of picks) {
    for (const layer of new Set(played.map(layerOf))) uses.set(layer, (uses.get(layer) ?? 0) + 1)
  }
  for (const [layer] of [...uses].sort(([, a], [, b]) => a - b)) {
    const others = new Set(zones.flatMap((zone) => (layerOf(zone) === layer ? [] : keysOf(zone))))
    const left = zones.filter(
      (zone) => layerOf(zone) !== layer || !keysOf(zone).every((key) => others.has(key)),
    )
    if (left.length < zones.length) return left
  }
  return undefined
}

// --- Reading ------------------------------------------------------------------------

/** Reads as much of each recording as its size says. */
async function read(
  shelf: Pick<ZoneShelf, 'audio'>,
  sizes: Needs['sizes'],
): Promise<Record<string, ZoneSample>> {
  const samples: Record<string, ZoneSample> = {}
  const waiting = Object.entries(sizes)
  const reading = async (): Promise<void> => {
    for (let next = waiting.shift(); next; next = waiting.shift()) {
      const [id, { frames, sampleRate }] = next
      // One that is there only to take its turn is never heard, and silence will do for it.
      const silence = { channels: [new Float32Array(FEWEST)], sampleRate }
      const audio = frames > FEWEST ? await shelf.audio(id, frames) : silence
      // Copies, so that the rest of it can be let go.
      const channels = audio.channels.map((channel) => channel.slice(0, frames))
      samples[id] = { channels, sampleRate: audio.sampleRate }
    }
  }
  await Promise.all(Array.from({ length: SIDE_BY_SIDE }, reading))
  return samples
}
