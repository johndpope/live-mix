// Plays music note by note while the game runs: each part of a piece is an
// instrument on the engine, with its effects after it. Unlike a file, such a
// piece can be changed inside of a phrase: a dial of the game turns a control of
// an instrument while it sounds. And a layer that leaves is not faded. Its notes
// stop coming, and those that sound ring out.
//
// An instrument takes a note when it is sent and not for later: there is no time
// in the message. So the notes of a phrase wait here, and each is sent when it
// is due. In a game that is as exact as the page's timer. In a render it is
// exact to a block, since the render is held there.
//
// Nothing here knows which instruments there are. Each brings its own sound
// along, and all of them together are several times the size of this engine. The
// game hands in how to find the ones it has.

import { type Device, isNoteDevice } from '../core/devices/Device'
import { taperValue } from '../core/devices/Macro'
import { dbToGain } from '../core/devices/native/units'
import { type PatchDevice, patchDeviceParams } from '../core/devices/patch'
import { type DeviceDescriptor } from '../core/devices/registry'
import { clampParam } from '../core/params'
import { canHoldRender, holdFrame, holdRenderAt } from '../core/render/hold'
import { type InstrumentTrack } from '../core/tracks/InstrumentTrack'
import { noteFrequency } from '../dsp/note-frequency'
import { layerWith } from './layers'
import { createPhraseClock, HAIR, type PhraseTime } from './phrase-clock'
import { type SectionPlayer } from './phrases'
import { hasWorklets } from './plain'
import { reasonOf } from './report'
import { type BankPart, type GameClock, type MusicStage } from './types'

/** Times in seconds. */
const NOTES = {
  /** How often what is due is sent. */
  every: 0.005,
  /**
   * A note that is later than this is not played any more. A page can stand
   * still for a second while a level loads, and then all the notes of that second
   * would come at once.
   */
  late: 0.15,
  /** The shortest a note can be. */
  least: 0.01,
  /** How often a dial turns its control, and how long it takes to where it was read last. */
  turn: 0.02,
  reading: 0.1,
} as const

/** Finds a device by its id. */
export type DescribeDevice = (id: string) => DeviceDescriptor | undefined

export interface NotePlayerOptions {
  clock: GameClock
  describe: DescribeDevice
  /** Told why a part cannot be heard, under a key of its own, and null when it can. */
  say: (key: string, sentence: string | null) => void
}

interface Turning {
  readonly dial: string
  readonly turn: (position: number) => void
  /** The glide it is on, and where it is. None of them is a number until a dial was read. */
  from: number
  to: number
  position: number
}

interface Part {
  readonly name: string
  readonly track: InstrumentTrack
  readonly layer: string | undefined
  readonly turnings: readonly Turning[]
  dispose(): void
}

interface Due {
  readonly at: number
  readonly part: Part
  readonly id: number
  /** What to begin. Left out, the note is let go. */
  readonly on?: { readonly hz: number; readonly velocity: number }
}

/**
 * Makes what makes the players of music that is written as notes. A part whose
 * devices cannot be had is left out. A piece with no other part is refused.
 */
export function createNotePlayers(
  options: NotePlayerOptions,
): (stage: MusicStage) => Promise<SectionPlayer> {
  const { clock, describe, say } = options
  let tracks = 0

  const makeDevice = async (context: BaseAudioContext, wanted: PatchDevice): Promise<Device> => {
    const called = `the device "${wanted.deviceId}"`
    const descriptor = describe(wanted.deviceId)
    if (!descriptor) throw new Error(`${called} is not among those it was given`)
    if (descriptor.kind === 'wasm' && !hasWorklets(context)) {
      throw new Error(`${called} runs in an audio worklet, and this page has none`)
    }
    const params = patchDeviceParams(descriptor, wanted)
    const device = await descriptor.create(context, { params })
    if (wanted.bypass) device.bypass = true
    return device
  }

  /** Makes the devices of a part. What it gives puts the part into the mix. */
  const makePart = async (stage: MusicStage, name: string, bank: BankPart): Promise<() => Part> => {
    const { engine, music } = stage
    const { instrument, effects = [] } = bank.patch ?? {}
    if (!instrument) throw new Error('its patch has no instrument')
    const made = await Promise.allSettled(
      [instrument, ...effects].map((each) => makeDevice(engine.context, each)),
    )
    const devices = made.flatMap((each) => (each.status === 'fulfilled' ? [each.value] : []))
    const [player, ...inserts] = devices
    const failed = made.find((each) => each.status === 'rejected')
    if (failed || !isNoteDevice(player)) {
      for (const device of devices) device.dispose()
      throw failed ? failed.reason : new Error(`"${instrument.deviceId}" is no instrument`)
    }

    return () => {
      tracks += 1
      const called = `${stage.name} ${name} ${tracks}`
      const track = engine.addInstrumentTrack(called, { device: player, destination: stage.out })
      track.strip.setLevel(dbToGain(bank.level ?? 0))
      track.strip.setPan(bank.pan ?? 0)
      for (const insert of inserts) track.strip.addInsert(insert)
      const room = engine.context.createGain()
      if (bank.room !== undefined) {
        room.gain.value = dbToGain(bank.room)
        track.strip.tap(room)
        room.connect(stage.room)
      }
      return {
        name,
        track,
        layer: bank.layer ?? layerWith(music.layers ?? {}, name),
        turnings: turningsOf(bank, devices),
        dispose() {
          engine.removeInstrumentTrack(called)
          for (const insert of inserts) insert.dispose()
          room.disconnect()
        },
      }
    }
  }

  return async (stage) => {
    let why = 'it has no parts to play its notes'
    const all = Object.entries(stage.music.parts ?? {})
    const made = await Promise.all(
      all.map(async ([name, bank]) => {
        const key = `part ${stage.name}/${name}`
        try {
          const put = await makePart(stage, name, bank)
          say(key, null)
          return put
        } catch (error) {
          why = reasonOf(error)
          const called = `The part "${name}" of the music "${stage.name}"`
          say(key, `${called} could not be had: ${why}.`)
          return null
        }
      }),
    )
    // In the order of the bank, whichever was made first: the same parts are added up to the same
    // samples only in the same order.
    const parts = made.flatMap((put) => (put ? [put()] : []))
    if (parts.length === 0) throw new Error(why)
    return playerOf(stage, parts, clock)
  }
}

/** Plays the notes of the phrases of a piece with `parts`. */
function playerOf(stage: MusicStage, parts: readonly Part[], clock: GameClock): SectionPlayer {
  const { context } = stage.engine
  const phrases = stage.music.phrases ?? []
  const turnings = parts.flatMap((part) => part.turnings)
  const timeline = createPhraseClock(
    phrases.map(({ seconds }) => seconds),
    (index) => (phrases.length > 0 ? (index + 1) % phrases.length : null),
  )
  const stops: (() => void)[] = []
  /** What is to be sent, in the order of its times. */
  let due: Due[] = []
  const sounding = new Set<number>()
  let notes = 0
  let reach = Infinity
  let over = Infinity
  let read = -Infinity

  const send = (): void => {
    const now = context.currentTime
    let sent = 0
    while (sent < due.length && due[sent].at <= now + HAIR) {
      const { at, part, id, on } = due[sent]
      sent += 1
      if (on && now - at <= NOTES.late) {
        sounding.add(id)
        part.track.noteOn(id, on.hz, on.velocity)
      }
      if (!on && sounding.delete(id)) part.track.noteOff(id)
    }
    due.splice(0, sent)
  }

  const put = ({ index, start }: PhraseTime, layers: ReadonlySet<string>): void => {
    const blocks = new Set<number>()
    for (const part of parts) {
      if (part.layer !== undefined && !layers.has(part.layer)) continue
      for (const { at, seconds, note, velocity } of phrases[index].notes?.[part.name] ?? []) {
        const from = start + at
        // A piece can be ended in the middle of a phrase that nothing was told of before.
        if (from >= over - HAIR) continue
        notes += 1
        const to = from + Math.max(NOTES.least, seconds)
        due.push({ at: from, part, id: notes, on: { hz: noteFrequency(note), velocity } })
        due.push({ at: to, part, id: notes })
        for (const each of [from, to]) blocks.add(holdFrame(each, context.sampleRate))
      }
    }
    // One that is let go makes room for the same key struck again.
    due.sort((a, b) => a.at - b.at || Number(a.on !== undefined) - Number(b.on !== undefined))
    if (!canHoldRender(context)) return
    for (const block of blocks) {
      // Somebody else may hold the render there. Then the clock of the game comes by at that stop.
      holdRenderAt(context, block / context.sampleRate, send).catch(() => {})
    }
  }

  const turn = (): void => {
    const along = Math.min(1, (context.currentTime - read) / NOTES.reading)
    for (const each of turnings) {
      const position = each.from + (each.to - each.from) * along
      if (position === each.position || Number.isNaN(position)) continue
      each.position = position
      each.turn(position)
    }
  }

  return {
    begin(at) {
      timeline.begin(at)
      reach = at
      stops.push(clock.every(NOTES.every, send), clock.every(NOTES.turn, turn))
    },
    schedule(until, { dials, layers }) {
      // A new glide begins where the last one got to by now: whoever is asked as often as the dials are
      // read would else begin again and again, and get nowhere.
      turn()
      for (const each of turnings) {
        each.to = dials[each.dial] ?? 0
        each.from = Number.isNaN(each.position) ? each.to : each.position
      }
      read = context.currentTime
      turn()
      while (reach < Math.min(until, over) - HAIR) {
        const phrase = timeline.at(reach)
        if (!phrase) break
        put(phrase, layers)
        reach = phrase.end
      }
      send()
    },
    phraseEnd(at) {
      return timeline.at(at)?.end ?? null
    },
    section(at) {
      const phrase = at < over ? timeline.at(at) : null
      return phrase && phrases[phrase.index].section
    },
    end(at) {
      over = at
      due = due.filter((each) => !each.on || each.at < at - HAIR)
    },
    dispose() {
      for (const stop of stops) stop()
      for (const part of parts) part.dispose()
      due = []
    },
  }
}

/** What the dials turn on the devices of a part. A control its device does not have is turned by nothing. */
function turningsOf({ turns = [] }: BankPart, devices: readonly Device[]): Turning[] {
  return turns.flatMap(({ dial, param, device = 0, from, to }) => {
    const target = devices[device] as Device | undefined
    if (!target || !Object.hasOwn(target.params, param)) return []
    const spec = target.params[param]
    const [low, high] = [clampParam(spec, from), clampParam(spec, to)]
    const turn = (position: number): void => {
      target.setParam(param, taperValue(spec.taper, position, low, high))
    }
    return [{ dial, turn, from: Number.NaN, to: Number.NaN, position: Number.NaN }]
  })
}
