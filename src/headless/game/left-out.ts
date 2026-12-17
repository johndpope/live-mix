// What the layers of a piece can not share. A compressor, a tape or a limiter
// does to a sound what it does by how loud that is, so two sounds through one
// of them together are not what they are through it apart. A game has each
// layer in a file of its own and puts them on top of each other. Where the
// parts of two layers meet in such a device it has to go, or the layers would
// not add up to the music. Which devices those are no list says: each is
// asked, as the piece has it set, with two sounds together and apart.

import { seededRandom } from '../../core/clips/chance'
import { type PatchDevice } from '../../core/devices/patch'
import { type PlanarAudio } from '../../core/render/encode'
import { renderPatch } from '../../dsp/patch-render'
import { type JobRun } from '../jobs'
import { livesInContext, throughDevices } from '../piece/chain'
import { MIX, type Move, type Piece, type PiecePart } from '../piece/format'
import { STOCK_DEVICES } from '../piece/sounds'

/** What two sounds come to together may be off by this much under them, in dB, for a device that adds up. */
const ADDS_UP_DB = -80
/** The two are heard for so long, and what they come to for as long again as it takes a short echo to come. */
const PLAYS_SEC = 2
const HEARD_SEC = 3

/** A device that the parts of more than one layer go through, and where it is. */
export interface SharedDevice {
  readonly device: string
  readonly where: 'mix' | 'group' | 'space'
  /** The group or the space it is in. */
  readonly of?: string
}

/** A piece whose layers can be made apart. */
export interface LayeredPiece {
  readonly piece: Piece
  /** What is in it no more. */
  readonly leftOut: readonly SharedDevice[]
  /**
   * Rooms and echoes that do not add up either, and are in it all the same:
   * each layer has one of its own.
   */
  readonly apart: readonly SharedDevice[]
}

export interface LeftOutOptions extends JobRun {
  readonly sampleRate: number
}

/**
 * A piece without what the parts of different layers can not share. `layerOf`
 * says the layer of a part. One whose parts are all in one layer is left as it is.
 */
export async function withoutShared(
  piece: Piece,
  layerOf: (part: string) => string,
  options: LeftOutOptions,
): Promise<LayeredPiece> {
  const playing = piece.parts.filter(({ name }) => piece.form.some(({ lines }) => lines.has(name)))
  const areShared = (through: (part: PiecePart) => boolean): boolean =>
    new Set(playing.filter(through).map(({ name }) => layerOf(name))).size > 1

  const leftOut: SharedDevice[] = []
  const apart: SharedDevice[] = []
  /** For each place by its name, where each of its devices is once others are gone: undefined for one that is. */
  const kept = new Map<string, readonly (number | undefined)[]>()
  const moves = [...piece.form, piece].flatMap((each) => each.moves)
  const look = async (
    name: string,
    devices: readonly PatchDevice[],
    place: Omit<SharedDevice, 'device'>,
  ): Promise<PatchDevice[]> => {
    const stays: PatchDevice[] = []
    const places: (number | undefined)[] = []
    for (const [index, device] of devices.entries()) {
      const shared = { device: device.deviceId, ...place }
      const category = STOCK_DEVICES.describe(device.deviceId)?.category
      const isRoom = category === 'reverb' || category === 'delay'
      const adds = await addsUp(waysSet(device, name, index, moves), options)
      if (!adds) (isRoom ? apart : leftOut).push(shared)
      places.push(adds || isRoom ? stays.length : undefined)
      if (adds || isRoom) stays.push(device)
    }
    kept.set(name, places)
    return stays
  }

  const effects = areShared(() => true)
    ? await look(MIX, piece.mix.effects, { where: 'mix' })
    : piece.mix.effects
  const groups = []
  for (const group of piece.groups) {
    const { name } = group
    groups.push(
      areShared((part) => part.group === name)
        ? { ...group, effects: await look(name, group.effects, { where: 'group', of: name }) }
        : group,
    )
  }
  const spaces = []
  for (const space of piece.spaces) {
    const { name } = space
    spaces.push(
      areShared(({ sends }) => sends.has(name))
        ? { ...space, devices: await look(name, space.devices, { where: 'space', of: name }) }
        : space,
    )
  }
  if (leftOut.length === 0) return { piece, leftOut, apart }

  const gone = new Set(spaces.filter(({ devices }) => devices.length === 0).map(({ name }) => name))
  /** The moves of a section, or of the whole piece, that still have something to move. */
  const left = (those: readonly Move[]): Move[] =>
    those.flatMap((move) =>
      gone.has(move.target.of) ? [] : movedOn(move, kept.get(move.target.of)),
    )
  return {
    ...{ leftOut, apart },
    piece: {
      ...piece,
      ...{ groups, spaces: spaces.filter(({ name }) => !gone.has(name)) },
      mix: { ...piece.mix, effects },
      parts: piece.parts.map((part) => ({
        ...part,
        sends: new Map([...part.sends].filter(([space]) => !gone.has(space))),
      })),
      form: piece.form.map((section) => ({ ...section, moves: left(section.moves) })),
      moves: left(piece.moves),
    },
  }
}

/** A move of a device where that is now, and nothing for one that is gone. */
function movedOn(move: Move, places: readonly (number | undefined)[] | undefined): Move[] {
  const { target } = move
  if (target.kind !== 'control' || !places) return [move]
  const device = places[target.device]
  return device === undefined ? [] : [{ ...move, target: { ...target, device } }]
}

/** A device as it is set, and with each control that moves where it is the lowest and where it is the highest. */
function waysSet(
  device: PatchDevice,
  of: string,
  index: number,
  moves: readonly Move[],
): PatchDevice[] {
  const ways = [device]
  for (const { target, values, lfo } of moves) {
    if (target.kind !== 'control' || target.of !== of || target.device !== index) continue
    const all = [...values, ...(lfo?.to.values ?? [])]
    for (const value of [
      all.reduce((a, b) => Math.min(a, b)),
      all.reduce((a, b) => Math.max(a, b)),
    ]) {
      ways.push({ ...device, params: { ...device.params, [target.control]: value } })
    }
  }
  return ways
}

/** Whether two sounds together come out of a device as they do apart, in all the ways it is set. */
async function addsUp(
  ways: readonly PatchDevice[],
  { sampleRate, ...run }: LeftOutOptions,
): Promise<boolean> {
  const [struck, low] = twoSounds(sampleRate)
  const both = {
    ...struck,
    channels: struck.channels.map((each, side) => each.map((x, i) => x + low.channels[side][i])),
  }
  for (const device of ways) {
    const heard: PlanarAudio[] = []
    for (const sound of [struck, low, both]) heard.push(await through(device, sound, run))
    const [first, second, together] = heard.map(({ channels }) => channels)
    let [off, whole] = [0, 0]
    together.forEach((channel, side) => {
      for (let i = 0; i < channel.length; i += 1) {
        off += (channel[i] - first[side][i] - second[side][i]) ** 2
        whole += channel[i] ** 2
      }
    })
    if (off > whole * 10 ** (ADDS_UP_DB / 10)) return false
  }
  return true
}

function through(device: PatchDevice, sound: PlanarAudio, run: JobRun): Promise<PlanarAudio> {
  if (livesInContext(device)) return throughDevices(sound, [device], [], { ...run, seed: 1 })
  return renderPatch(
    { id: device.deviceId, name: '', category: '', description: '', effects: [device] },
    {
      ...{ ...run, sampleRate: sound.sampleRate, durationSec: HEARD_SEC },
      ...{ alignLatency: true, input: sound },
    },
  )
}

/**
 * Two sounds that are loud by turns: strings that are plucked, and strokes of
 * noise over a low tone. Together they come to full scale, and to nothing by
 * the end: some devices do something to what is loud, and others to what is soft.
 */
function twoSounds(sampleRate: number): readonly [PlanarAudio, PlanarAudio] {
  const silence = (): PlanarAudio => ({
    sampleRate,
    channels: [0, 1].map(() => new Float32Array(HEARD_SEC * sampleRate)),
  })
  const [plucked, struck] = [silence(), silence()]
  const random = seededRandom(1, 'what layers share')
  for (let i = 0; i < PLAYS_SEC * sampleRate; i += 1) {
    const sec = i / sampleRate
    const wave = (hz: number): number => Math.sin(2 * Math.PI * hz * sec)
    const pluck = 0.4 * Math.exp(-6 * (sec % 0.5)) * (wave(220) + 0.5 * wave(661))
    const stroke = 0.35 * Math.exp(-20 * ((sec + 0.25) % 0.5))
    const low = 0.3 * wave(70) * (1 - sec / PLAYS_SEC)
    plucked.channels[0][i] = pluck
    plucked.channels[1][i] = 0.8 * pluck
    for (const channel of struck.channels) channel[i] = stroke * (2 * random() - 1) + low
  }
  return [plucked, struck]
}
