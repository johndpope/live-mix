// The recordings of an instrument that stop while they ring, or have a hole in
// them, mended for the notes that hear it. What is wrong with a recording is
// found out when a note first plays it. What has to be made is made once and as
// long as the longest of its notes hears it, and is kept for the stretches and
// the pieces that come after. The workers do both. Where nothing is wrong, or no
// note hears it, the recordings are played as they always were.

import { type PatchDevice, patchDeviceParams } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import { ZONE_SAMPLER_DESCRIPTOR } from '../../dsp/devices/zone-sampler.gen'
import { noteFrequency } from '../../dsp/note-frequency'
import { type Playable } from '../../library/playable'
import { afterHole } from '../../library/ringing/hole'
import { type Flaws, type RingJob, ringsTo } from '../../library/ringing/ring'
import { ringsFrom } from '../../library/ringing/ringing-on'
import { type InstrumentZone, type LibrarySound } from '../../library/types'
import { type Workers } from '../jobs'
import { type StruckNote } from './format'
import { type Shelf } from './shelf'
import { picksOf } from './shelf-picks'
import { framesHeard, resolvedZones, type ZoneShelf } from './shelf-zones'

/** How much of what was made is kept for a library: forty notes of ten seconds and more. */
const MOST_BYTES = 256 * 2 ** 20
/** How many recordings are looked at at the same time. */
const SIDE_BY_SIDE = 4
/** A longer recording is of a note at most so many semitones away, and rings for so many seconds more at least, and so many times as long. */
const NEAR = 3
const LEAST_MORE_SEC = 1
const LEAST_TIMES = 1.3
/** Those that are at least this share as long as the longest are as good as that. */
const AS_LONG = 0.8

/** An instrument whose recordings are mended. */
export interface MendedInstrument {
  /** Its zones as its own file has them: that says where a recording starts, whatever is left out before it speaks. */
  readonly own: readonly InstrumentZone[]
  /** The same ones in tune. */
  readonly tuned: () => readonly InstrumentZone[]
  readonly ends: Playable['ends']
  readonly dies: Playable['dies']
}

/** What mends the recordings of one instrument. */
export interface Mending {
  /** Tells of notes that will be read later, so that a recording is made once for all of them. */
  readonly expects: (
    zones: readonly InstrumentZone[],
    notes: readonly StruckNote[],
    sampler: PatchDevice,
  ) => void
  /**
   * The zones with those mended that these notes hear stop, or hear a hole in,
   * and where they are read then. What the signal ends goes on with those that
   * are begun, since others can wait for the same, and begins no more.
   */
  readonly reads: (
    zones: readonly InstrumentZone[],
    notes: readonly StruckNote[],
    sampler: PatchDevice,
    signal?: AbortSignal,
  ) => Promise<{ readonly zones: readonly InstrumentZone[]; readonly shelf: ZoneShelf }>
}

/** What is played of a recording: the frame it starts at, and the one after its last. */
interface Region {
  readonly sound: string
  readonly first: number
  readonly end: number
}

/** What was made of a recording. */
interface Made {
  readonly frames: number
  readonly bytes: number
  readonly audio: Promise<PlanarAudio>
}

/** What is known of the recordings of a library, and what was made of them, in the order it was last used. */
interface Kept {
  readonly flaws: Map<string, Promise<Flaws>>
  readonly made: Map<string, Made>
}
const KEPT = new WeakMap<object, Kept>()

function keptOf(shelf: object): Kept {
  const kept = KEPT.get(shelf) ?? { flaws: new Map(), made: new Map() }
  KEPT.set(shelf, kept)
  return kept
}

/** What mends the recordings of an instrument of this library, and what is made for that by these workers. */
export function mendingOf(
  shelf: Pick<Shelf, 'get' | 'audio'>,
  { own, tuned, ends, dies }: MendedInstrument,
  workers: Workers,
): Mending {
  // Every sound of a kit is as it was meant, silences and all.
  if (!ends) {
    return { expects: () => undefined, reads: (zones) => Promise.resolve({ zones, shelf }) }
  }
  const kept = keptOf(shelf)
  /** How many frames of each recording the longest of its notes hears. */
  const longest = new Map<string, number>()

  const heardOf = (sound: string): LibrarySound['heard'] => recordingOf(shelf, sound).heard

  /** What a zone plays of its recording, as its file has it. */
  const regionOf = ({ sound, startFrame = 0, endFrame, loop }: InstrumentZone): Region => {
    const { seconds, sampleRate } = heardOf(sound)
    const last = [loop?.endFrame, endFrame, Math.round(seconds * sampleRate)]
    const starts = own.flatMap((zone) =>
      zone.sound === sound && zone.endFrame === endFrame ? [zone.startFrame ?? 0] : [],
    )
    return {
      sound,
      first: starts.reduce(
        (last, start) => (start <= startFrame ? Math.max(last, start) : last),
        0,
      ),
      end: Math.min(...last.filter((end) => end !== undefined)),
    }
  }

  /** What is wrong with a recording. `whole` is all of it, where that has been read. */
  const flawsOf = (region: Region, whole?: Promise<PlanarAudio>): Promise<Flaws> => {
    const key = keyOf(region)
    const known = kept.flaws.get(key)
    if (known) return known
    const read = whole ?? shelf.audio(region.sound)
    const flaws = read.then((audio) => workers.run('flaws', cutTo(audio, region)))
    kept.flaws.set(key, flaws)
    flaws.catch(() => kept.flaws.delete(key))
    return flaws
  }

  /** The longer recording that one rings on beside which stops at its frame `at`, and how many of its frames go by for one. */
  const longerThan = (zone: InstrumentZone, at: number) => {
    // A bar dies at one speed anyhow, and what a pickup hears of a reed goes another way the harder it was struck.
    if (ends !== 'alone' || dies === 'evenly' || (zone.pitchTrack ?? 1) !== 1) return undefined
    const { sampleRate } = heardOf(zone.sound)
    const own = keyOf(regionOf(zone))
    const rings = tuned().flatMap((other) => {
      const away = Math.abs(other.rootNote - zone.rootNote)
      if (away > NEAR || (other.pitchTrack ?? 1) !== 1) return []
      const region = regionOf(other)
      // One that ends in silence is longer than it sounds.
      if (keyOf(region) === own) return []
      const pace = (tunedTo(zone) / tunedTo(other)) * (heardOf(other.sound).sampleRate / sampleRate)
      const seconds = (region.end - region.first) / pace / sampleRate
      return [{ region, pace, seconds, away, apart: Math.abs(hardOf(other) - hardOf(zone)) }]
    })
    const seconds = at / sampleRate
    const long = rings.filter(
      (ring) => ring.seconds > Math.max(seconds + LEAST_MORE_SEC, seconds * LEAST_TIMES),
    )
    const nearest = long.reduce((least, { away }) => Math.min(least, away), Infinity)
    const same = long.filter(({ away }) => away === nearest)
    const most = same.reduce((most, ring) => Math.max(most, ring.seconds), 0)
    return same
      .filter((ring) => ring.seconds >= AS_LONG * most)
      .sort((a, b) => a.apart - b.apart)
      .at(0)
  }

  /** A zone that is heard up to frame `to` as it is mended for that, or undefined where nothing of it is. */
  function mended(zone: InstrumentZone, { hole, stop }: Flaws, to: number): Mended | undefined {
    const region = regionOf(zone)
    const { sound, first } = region
    const { sampleRate, channels } = heardOf(sound)
    const { loop } = zone
    // What is struck for sure was never held.
    const isDying = stop && (dies !== undefined || !stop.held)
    const rings = isDying && !loop && ends !== 'held' ? stop : undefined
    const longer = rings && longerThan(zone, rings.at)
    const changes = Math.min(rings?.at ?? Infinity, hole ? hole.from - hole.fade : Infinity)
    if (to - first <= changes) return undefined
    const hz = rings && tunedTo(zone)
    const id = keyOf({ ...region, hz, longer })
    // What is made of it begins with what is played of it.
    const then = (frame: number): number => (hole ? afterHole(hole, frame - first) : frame - first)
    const goesRound = loop && {
      ...{ ...loop, startFrame: then(loop.startFrame), endFrame: then(loop.endFrame) },
    }
    return {
      ...{ id, of: sound },
      seconds: (rings ? ringsTo(rings, sampleRate) : region.end - first) / sampleRate,
      zone: {
        ...{ ...zone, sound: id, startFrame: (zone.startFrame ?? 0) - first, endFrame: undefined },
        loop: goesRound && to - first > goesRound.startFrame ? goesRound : undefined,
      },
      audio: (asked) => {
        const frames = Math.max(asked, longest.get(keyOf(region)) ?? 0)
        const bytes = 4 * frames * channels
        return keptOr(kept.made, id, { frames, bytes }, async () => {
          // One that is over before it rings on has no need of another.
          const other = rings && frames > ringsFrom(rings, sampleRate) ? longer : undefined
          const [audio, its] = await Promise.all([
            shelf.audio(sound),
            other && shelf.audio(other.region.sound),
          ])
          const job: RingJob = {
            ...{ audio: cutTo(audio, region), frames, hz, evenly: dies === 'evenly' },
            longer: other && its && { audio: cutTo(its, other.region), pace: other.pace },
          }
          return workers.run('ring', job)
        })
      },
    }
  }

  return {
    expects: (zones, notes, sampler) => {
      heardBy(notes, zones, sampler, heardOf).forEach(({ to }, zone) => {
        const region = regionOf(zone)
        const key = keyOf(region)
        longest.set(key, Math.max(to - region.first, longest.get(key) ?? 0))
      })
    },
    reads: async (zones, notes, sampler, signal) => {
      const made = new Map<InstrumentZone, Mended>()
      const read = new Map<string, PlanarAudio>()
      // A file can hold the notes of many zones, and is read once for all of them.
      const bySound = new Map<string, [InstrumentZone, Heard][]>()
      for (const one of heardBy(notes, zones, sampler, heardOf)) {
        const [{ sound }] = one
        bySound.set(sound, [...(bySound.get(sound) ?? []), one])
      }
      const waiting = [...bySound]
      const looking = async (): Promise<void> => {
        for (let next = waiting.shift(); next; next = waiting.shift()) {
          signal?.throwIfAborted()
          const [sound, those] = next
          const known = those.every(([zone]) => kept.flaws.has(keyOf(regionOf(zone))))
          const whole = known ? undefined : shelf.audio(sound)
          const flaws = await Promise.all(those.map(([zone]) => flawsOf(regionOf(zone), whole)))
          let most = 0
          those.forEach(([zone, { to, frames }], i) => {
            const found = mended(zone, flaws[i], to)
            if (found) made.set(zone, found)
            else most = Math.max(most, frames)
          })
          // What is heard of it as it is need not be read again.
          if (whole && most > 0) read.set(sound, cutTo(await whole, { first: 0, end: most }))
        }
      }
      await Promise.all(Array.from({ length: SIDE_BY_SIDE }, looking))
      const byId = new Map([...made.values()].map((one) => [one.id, one]))
      return {
        zones: made.size > 0 ? zones.map((zone) => made.get(zone)?.zone ?? zone) : zones,
        shelf: {
          get: (id) => {
            const one = byId.get(id)
            if (!one) return shelf.get(id)
            const sound = recordingOf(shelf, one.of)
            return { ...sound, id, heard: { ...sound.heard, seconds: one.seconds } }
          },
          audio: async (id, frames) => {
            signal?.throwIfAborted()
            const had = read.get(id)
            read.delete(id)
            if (had && had.channels[0].length >= frames) return had
            return byId.get(id)?.audio(frames) ?? shelf.audio(id)
          },
        },
      }
    },
  }
}

/** A zone as it is mended. */
interface Mended {
  /** What its recording is called then, and which one it was made of. */
  readonly id: string
  readonly of: string
  readonly zone: InstrumentZone
  /** The longest that recording can be. */
  readonly seconds: number
  /** Its first frames, so many at least where there are as many. */
  readonly audio: (frames: number) => Promise<PlanarAudio>
}

const keyOf = (value: unknown): string => JSON.stringify(value)

/** So much of a recording, by itself: what is handed to a worker is copied whole. */
const cutTo = (
  { channels, sampleRate }: PlanarAudio,
  { first, end }: Omit<Region, 'sound'>,
): PlanarAudio => ({ channels: channels.map((channel) => channel.slice(first, end)), sampleRate })

/** What was made before, if that was long enough, or else what is made now. What was used longest ago makes room for it. */
function keptOr(
  made: Map<string, Made>,
  id: string,
  { frames, bytes }: Omit<Made, 'audio'>,
  make: () => Promise<PlanarAudio>,
): Promise<PlanarAudio> {
  const before = made.get(id)
  const now = before && before.frames >= frames ? before : { frames, bytes, audio: make() }
  made.delete(id)
  made.set(id, now)
  now.audio.catch(() => made.get(id) === now && made.delete(id))
  let all = [...made.values()].reduce((sum, one) => sum + one.bytes, 0)
  for (const [oldest, one] of made) {
    if (all <= MOST_BYTES || one === now) break
    made.delete(oldest)
    all -= one.bytes
  }
  return now.audio
}

function recordingOf(shelf: Pick<Shelf, 'get'>, id: string): LibrarySound {
  const entry = shelf.get(id)
  if (entry?.type !== 'sound') throw new Error(`live-mix: the library has no recording "${id}"`)
  return entry
}

/** The pitch that a recording has, in Hz. */
const tunedTo = ({ rootNote, tuneCents = 0 }: InstrumentZone): number =>
  noteFrequency(rootNote - tuneCents / 100)

/** How hard a recording was struck, twice over: the middle of its velocities. */
const hardOf = ({ lowVelocity = 0, highVelocity = 127 }: InstrumentZone): number =>
  lowVelocity + highVelocity

/** How much of its recording is heard of a zone, in frames. */
interface Heard {
  /** Up to where that would be if it went on for good: until the last of its notes has died away, 60 dB down. */
  readonly to: number
  /** What the sampler reads of it. That goes on after what anybody hears. */
  readonly frames: number
}

/** What is heard of each zone that these notes play. */
function heardBy(
  notes: readonly StruckNote[],
  zones: readonly InstrumentZone[],
  sampler: PatchDevice,
  heardOf: (sound: string) => LibrarySound['heard'],
): Map<InstrumentZone, Heard> {
  const settings = patchDeviceParams(ZONE_SAMPLER_DESCRIPTOR, sampler)
  const resolved = resolvedZones(zones)
  const heard = new Map<InstrumentZone, Heard>()
  picksOf(resolved, notes).forEach(({ played }, i) => {
    for (const each of played) {
      const zone = zones[resolved.indexOf(each)]
      const { sampleRate } = heardOf(zone.sound)
      const endless = { ...each, end: 0, loop: null }
      const [to, frames] = [
        framesHeard(endless, notes[i], sampleRate, { ...settings, release: 0 }),
        framesHeard(each, notes[i], sampleRate, settings),
      ]
      const before = heard.get(zone) ?? { to: 0, frames: 0 }
      heard.set(zone, { to: Math.max(to, before.to), frames: Math.max(frames, before.frames) })
    }
  })
  return heard
}
