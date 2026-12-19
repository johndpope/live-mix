// An instrument of a library as it is best played: its recordings are made
// ready for the notes it is given, and it is given each of them a little before
// its time, as a player begins a bow before the beat.

import { isHeardHeld, isKnownHeld, lastsSec } from '../../library/lasts'
import {
  type HeardIn,
  playable,
  type Playable,
  type PlayedZone,
  type Slurs,
  speedOf,
} from '../../library/playable'
import { type HeardSound, type InstrumentZone, type LibraryInstrument } from '../../library/types'
import { inline, type Workers } from '../jobs'
import {
  type HandedNote,
  type InstrumentSound,
  type PartSound,
  type ReadsZones,
  type StruckNote,
} from './format'
import { type Shelf } from './shelf'
import { picksOf } from './shelf-picks'
import { mendingOf } from './shelf-ring'
import { loadZones, resolvedZones, withRoom } from './shelf-zones'

/** A note starts at most this share of itself before it speaks, and never more than so many seconds. */
const LEAD = 0.3
const MOST_LEAD = 0.25
/** The lead is for the short ones of the notes: this share of them is shorter. */
const SHORTER = 0.25
/**
 * What was cut off a recording is hidden by how it comes in, which takes this
 * share of the time until the first of them speaks: by then all of it is there.
 * What is struck can be there at once. Nothing on a bow or a breath is, so it
 * takes so many seconds at least: many of those were cut where they are loudest.
 */
const COMES_IN = 1 / 3
const LEAST_HELD = 0.015
/** What comes in is heard, at 10 dB under its full level, after this share of the time it takes to be there. */
const HEARD_AFTER = 0.19
/** A note that would have less than so many seconds of its recording's full level is begun where that is under way. */
const LEAST_FULL = 0.075
/** Where a note plays several recordings, it is heard once those that speak have this share of the power of all. */
const HEARD_BY = 0.25
/** What comes up evenly from nothing is at its full level so many times as long after it is heard as it took to be heard. */
const EVENLY = 1.9
/** One that comes in faster than this, in seconds, by what its own file says, comes in as its recordings let it. */
const SLOW = 0.05

/** What plays the notes of a part: those that are struck, and those that are gone on to. */
interface Played {
  readonly struck: readonly PlayedZone[]
  readonly slurs?: Slurs
}

/** The same as far as there is room for it, how each note is handed to it, and for how long it is heard then. */
interface Fitted extends Played {
  readonly handed: HandedNote[]
  readonly heard: readonly StruckNote[]
}

/** What plays an instrument, with its recordings made ready for what it is given, by these workers where they are mended. */
export function readied<S extends Pick<PartSound, 'plays'>>(
  shelf: Pick<Shelf, 'get' | 'audio'>,
  entry: LibraryInstrument,
  sound: S,
  workers: Workers = inline,
): S {
  const { plays } = sound
  if (plays.kind !== 'instrument') return sound
  const heardIn = (id: string): HeardSound | undefined => {
    const found = shelf.get(id)
    return found?.type === 'sound' ? found.heard : undefined
  }
  const usual = playable(entry, heardIn)
  const { settings, swells, zones: tuned, ends, dies } = usual
  /** The same where louder is asked to go with harder by so much, once for all the stretches of a part. */
  const answers = new Map<number, Playable>()
  const answering = (touch: number | undefined): Playable => {
    if (touch === undefined) return usual
    const found = answers.get(touch) ?? playable(entry, heardIn, touch)
    answers.set(touch, found)
    return found
  }
  const mending = mendingOf(
    shelf,
    { own: entry.zones, tuned: () => tuned(0, 0), ends, dies },
    workers,
  )
  /** What there is for some notes, each struck as hard as that takes, where a part has set the instrument so. */
  const begunFor = (
    notes: readonly StruckNote[],
    touch: number | undefined,
    { instrument: { params = {} } }: InstrumentSound['patch'],
  ) => {
    const { strike, zones, slurs } = answering(touch)
    const { attack: asked, tune = 0, fine = 0 } = params
    /** A part can tune all of its instrument, and then every recording of that goes by as much faster. */
    const faster = 2 ** ((tune + fine / 100) / 12)
    const lowest = notes.reduce((least, { note }) => Math.min(least, note), Infinity)
    return {
      ...{ struck: zones(leadFor(notes) * faster, lowest), slurs, faster, asked },
      given: notes.map((each) => ({ ...each, gain: strike(each.gain) })),
    }
  }
  const { patch } = plays
  const { instrument } = patch
  const ready: InstrumentSound = {
    ...plays,
    swells,
    patch: {
      ...patch,
      instrument: {
        ...instrument,
        params: { ...instrument.params, ...settings, ...said(entry) },
      },
    },
    lasts:
      isKnownHeld(entry, heardIn) || isHeardHeld(entry, heardIn)
        ? function (this: InstrumentSound, notes, touch) {
            const { struck, slurs, given, faster, asked } = begunFor(notes, touch, this.patch)
            const handed = handedTo({ struck, slurs }, given, faster, asked === undefined)
            const [own, slurred] = [struck, slurs?.zones ?? []].map((zones) =>
              secondsOf(zones, given, heardIn),
            )
            return handed.map(({ early, ...how }, i) => {
              const seconds = (how.slurred ? slurred : own)[i]
              return seconds === undefined ? undefined : seconds / faster - early
            })
          }
        : undefined,
    climbs(notes, touch) {
      const { struck, slurs, given, faster, asked } = begunFor(notes, touch, this.patch)
      const handed = handedTo({ struck, slurs }, given, faster, asked === undefined)
      // One that is begun where its recording is under way is there at once, and is no turn of a take.
      const those = given.filter((_, i) => !handed[i].slurred)
      const climbs = climbsOf(struck, those, faster, heardIn).values()
      return handed.map(({ slurred }) => (slurred ? 0 : (climbs.next().value ?? 0)))
    },
    ready(notes, touch) {
      const { instrument: own } = this.patch
      const { release = 0 } = own.params ?? {}
      const { given, faster, asked, ...begun } = begunFor(notes, touch, this.patch)
      /** What there is room for of what plays them, and how they are handed to that. */
      const fitted = ({ struck, slurs }: Played): Fitted => {
        const handed = handedTo({ struck, slurs }, given, faster, asked === undefined)
        const heard = given.map(({ note, seconds }, i) => {
          const { gain, early, sooner = 0, slurred = false } = handed[i]
          return { note, gain, slurred, seconds: seconds + early - sooner + release }
        })
        const roomFor = (those: readonly PlayedZone[], areGoneOnTo: boolean) =>
          withRoom(
            shelf,
            those,
            heard.filter(({ slurred }) => slurred === areGoneOnTo),
            own,
          )
        const left = {
          struck: roomFor(struck, false),
          slurs: slurs && { ...slurs, zones: roomFor(slurs.zones, true) },
        }
        // A note whose layer is left out plays another one, and is as early as that takes to be heard.
        return left.struck === struck && left.slurs?.zones === slurs?.zones
          ? { struck, slurs, handed, heard }
          : fitted(left)
      }
      const { struck, slurs, handed, heard } = fitted(begun)
      const first = handed.reduce(
        (least, { early, slurred }) => (slurred ? least : Math.min(least, early)),
        MOST_LEAD,
      )
      const attack = asked ?? Math.max(slurs ? LEAST_HELD : 0, COMES_IN * first)
      mending.expects(struck, heard, own)
      const load =
        (those: readonly InstrumentZone[]): ReadsZones =>
        async (notes, signal) => {
          const reads = await mending.reads(those, notes, own, signal)
          return loadZones(reads.shelf, entry.name, reads.zones, notes, own)
        }
      return {
        handed,
        // Nothing but how hard it is struck says how loud it is then, whatever it is set to.
        settings: { attack, ...(touch !== undefined && { velocity: 1 }) },
        zones: load(struck),
        ...(slurs && {
          slurs: {
            settings: { attack: slurs.attack },
            release: slurs.release,
            zones: load(slurs.zones),
          },
        }),
      }
    },
  }
  // How its notes end and how they die away goes by what it is taken for, which somebody can say anew at
  // any time. Where nobody did it is known by its recordings alone, as it is in all that was made of it.
  const { from } = entry.family
  const isSaid = from === 'person' || from === 'model'
  return { ...sound, plays: ready, ...(isSaid && { content: [entry.id, ends, dies].join(' ') }) }
}

/** How the notes of an instrument come and go by what its own file says. */
const said = ({ envelope = {} }: LibraryInstrument): Readonly<Record<string, number>> => {
  const { attackSec = 0, releaseSec } = envelope
  return {
    ...(attackSec > SLOW && { attack: attackSec }),
    ...(releaseSec !== undefined && { release: releaseSec }),
  }
}

/**
 * How each note is given to what plays it, so much `faster` than it was
 * recorded. `canBeShort` says that a note which would be over before its
 * recording is under way can be begun later in that.
 */
function handedTo(
  { struck, slurs }: Played,
  notes: readonly StruckNote[],
  faster: number,
  canBeShort: boolean,
): HandedNote[] {
  const [times, slurred] = [struck, slurs?.zones ?? []].map((zones) =>
    timesOf(zones, notes, faster),
  )
  return notes.map(({ gain, seconds, ...note }, i) => {
    const { lead, climb } = times[i]
    if (!slurs) return { gain, early: lead }
    const sooner = note.goesOn ? slurs.sooner : 0
    if (!note.slurred && !(canBeShort && seconds - climb < LEAST_FULL)) {
      return { gain, sooner, early: lead }
    }
    const before = note.slurred ? slurs.early : HEARD_AFTER * slurs.attack
    return { gain, sooner, early: before + slurred[i].lead, slurred: true }
  })
}

/** How many seconds before it speaks a recording may start: short notes have less time for it. */
function leadFor(notes: readonly StruckNote[]): number {
  const sorted = notes.map(({ seconds }) => seconds).sort((a, b) => a - b)
  return Math.min(MOST_LEAD, LEAD * sorted[Math.floor(SHORTER * sorted.length)])
}

/** How long each note sounds from where its recordings start. Undefined where one of them goes round. */
function secondsOf(
  zones: readonly PlayedZone[],
  notes: readonly StruckNote[],
  heardIn: HeardIn,
): (number | undefined)[] {
  const resolved = resolvedZones(zones)
  return picksOf(resolved, notes).map(({ played }, i) => {
    const each = played.map((one) => {
      const zone = zones[resolved.indexOf(one)]
      const heard = heardIn(zone.sound)
      return heard && lastsSec(zone, heard, notes[i].note)
    })
    const over = each.filter((seconds) => seconds !== undefined)
    return over.length < each.length || over.length === 0 ? undefined : Math.max(...over)
  })
}

/**
 * How long each note takes from where it is heard until it is at its full level, by the first of its
 * recordings that is. Many a recording swells for seconds after it is there: one that was heard soon
 * after it began does not come up slowly, however late it is at its loudest.
 */
function climbsOf(
  zones: readonly PlayedZone[],
  notes: readonly StruckNote[],
  faster: number,
  heardIn: HeardIn,
): number[] {
  const resolved = resolvedZones(zones)
  return picksOf(resolved, notes).map(({ played }, i) => {
    const each = played.map((one) => {
      const zone = zones[resolved.indexOf(one)]
      const { beginSec = 0, speaksSec = 0, attackSec = 0 } = heardIn(zone.sound) ?? {}
      // A zone has the climb of the slowest take of its keys, so that all are struck alike. This is its own.
      const own = Math.min(zone.climbSec, beginSec + attackSec - speaksSec)
      const climb = Math.max(0, Math.min(own, EVENLY * (speaksSec - beginSec)))
      return climb / (speedOf(zone, notes[i].note) * faster)
    })
    return each.length > 0 ? Math.min(...each) : 0
  })
}

/** How long each note takes until it is heard, and from there until it is under way. */
function timesOf(
  zones: readonly PlayedZone[],
  notes: readonly StruckNote[],
  faster: number,
): { lead: number; climb: number }[] {
  const resolved = resolvedZones(zones)
  return picksOf(resolved, notes).map(({ played }, i) => {
    const speaking = played
      .map((each) => {
        const zone = zones[resolved.indexOf(each)]
        const speed = speedOf(zone, notes[i].note) * faster
        const [lead, climb] = [zone.leadSec / speed, zone.climbSec / speed]
        return { lead, climb, power: 10 ** (zone.loudDb / 10) }
      })
      .sort((a, b) => a.lead - b.lead)
    const enough = HEARD_BY * speaking.reduce((sum, { power }) => sum + power, 0)
    let heard = { lead: 0, climb: 0, power: 0 }
    for (const one of speaking) {
      if (heard.power >= enough) break
      heard = { ...one, power: heard.power + one.power }
    }
    return heard
  })
}
