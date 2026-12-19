// The chord before that a room gives back over the new one. It is heard in no
// part any more, so it is looked for in the finished mix: at every change of the
// chord, at the pitch of what was just let go and at that of what came. What
// another part plays there can look the same where no tone was heard in it, so
// it is asked only of the parts that something can give back. A tone that is let
// go is not heard any longer once another begins beside it, though it may well
// sound on without any room, so what is found is asked of the part itself too.

import { type PatchDevice } from '../../core/devices/patch'
import { type DeviceCategory } from '../../core/devices/registry'
import { type PlanarAudio } from '../../core/render/encode'
import { type PiecePart } from '../piece/format'
import { type PreparedPiece } from '../piece/prepare'
import { STOCK_DEVICES } from '../piece/sounds'
import { type Fault, OVER, sameNote, UNDER } from './harmony-rubs'
import { type PlacedTone, type Scene } from './harmony-scene'
import { dbOf, hzOf, middle, PARTIAL } from './tones-figures'
import { earAt, eachLook, thinnedTo, TONE_FRAME, TONES_RATE } from './tones-looks'

/** What is looked at around a change: so many seconds before it and after. */
const AROUND = { before: 0.2, after: 0.6 } as const
/** How far the two are apart, in half steps, and by how many dB the old one is over the new one. A whole step is milder than a half one. */
const RUBS = [
  { half: 1, over: OVER.db },
  { half: 2, over: 3 },
  { half: 13, over: OVER.db },
]
/** A tone lies no further from such a place than this. */
const NEAR = 0.42
/** A partial of what sounds is no ring where it lies this near to one, in half steps. The first eight are asked. */
const PARTIALS = { near: 0.4, count: 8 } as const
/** A drum that is as loud as the ring, or no softer than this, may be what is heard of it, in dB. */
const DRUM = 6
/** A ring stays: 0.35 s after the change it is no softer than this under the new tone, in dB. */
const LEAVES = 3
/** What is over with the sound that goes into it. All else may hold it on: a room, an echo, a cloud of its grains. */
const ENDS_WITH_IT: readonly (DeviceCategory | undefined)[] = [
  'eq',
  'dynamics',
  'repair',
  'modulation',
  'utility',
]

/**
 * The parts of which the mix can give back what they play no more: those that
 * are sent to a space, and those whose group goes through what holds a sound
 * on, or all of them where the whole piece does. What a part goes through by
 * itself is heard in it.
 */
export function partsGivenBack({ piece, groups, parts }: PreparedPiece): ReadonlySet<string> {
  const holdsOn = (effects: readonly PatchDevice[]): boolean =>
    effects.some(
      ({ deviceId }) => !ENDS_WITH_IT.includes(STOCK_DEVICES.describe(deviceId)?.category),
    )
  const isAll = holdsOn(piece.mix.effects)
  const isBack = ({ group, sends }: PiecePart): boolean =>
    isAll ||
    sends.size > 0 ||
    groups.some(({ name, effects }) => name === group && holdsOn(effects))
  return new Set(parts.flatMap(({ played: { part } }) => (isBack(part) ? [part.name] : [])))
}

/**
 * Every low tone of a chord that is heard after the change where no part plays
 * it, a step from one of the next chord and louder. `over` is by how many dB
 * it stands over that one 0.2 s after the change, which is what a mend of it is
 * measured by. `back` holds the parts it is asked of, and `soundOf` gives a part
 * as it sounds without a room: what would be told of that as well is not the
 * room's, and stays however little of it a room is given.
 */
export function ringsInRooms(
  scene: Scene,
  audio: PlanarAudio,
  { back, soundOf }: { back: ReadonlySet<string>; soundOf: (part: string) => PlanarAudio },
): Fault[] {
  return scene.chords.flatMap(({ from: change, has }, i): Fault[] => {
    const at = change + OVER.looks
    if (i === 0 || at >= scene.frames) return []
    const before = scene.chords[i - 1].has
    const sounding = scene.tones.filter((tone) => tone.from <= at && at < tone.to)
    const pairs = lettingGo(scene, change)
      .filter(
        ({ part, pitchClass }) => back.has(part) && before.has(pitchClass) && !has.has(pitchClass),
      )
      .flatMap((one) => {
        const isCovered = sounding.some((tone) => isIn(one, tone))
        const fresh = sounding.filter(
          ({ isStruck, pitchClass }) => !isStruck && has.has(pitchClass),
        )
        return isCovered ? [] : fresh.flatMap((other) => rubOf(one, other) ?? [])
      })
    if (pairs.length === 0) return []
    const levels = levelsAround(audio, change)
    const drums = dbOf(
      sounding.reduce((sum, tone) => sum + (tone.isStruck ? 10 ** (tone.levelAt(at) / 10) : 0), 0),
    )
    return pairs.flatMap(({ one, other, least }): Fault[] => {
      const same = sameNote(sounding, other)
      /** Whether the one is over the other, stays there and is heard, where each is as loud as `levelOf` says. */
      const rings = (levelOf: (tone: PlacedTone, frame: number) => number): boolean => {
        const [old, fresh] = [one, other].map((tone) => levelOf(tone, at))
        const loudest = Math.max(...same.map((tone) => levelOf(tone, at)))
        const stays = levelOf(one, change + OVER.sec / TONE_FRAME)
        const isHeard = Math.min(fresh, stays) > scene.whole[at] - UNDER && old > drums + DRUM
        return isHeard && old - loudest >= least && stays >= loudest - LEAVES
      }
      if (!rings(({ note }, frame) => levels(note, frame))) return []
      const over = levels(one.note, at) - levels(other.note, at)
      const isInRoom = !rings(({ part, note }, frame) =>
        levelsAround(soundOf(part), change)(note, frame),
      )
      const beats = AROUND.after / TONE_FRAME / scene.beatFrom(change)
      const half = Math.abs(one.note - other.note)
      const place = { from: change, to: change + Math.round(AROUND.after / TONE_FRAME) }
      const told = { kind: 'clash', one, other, ...place, beats, half, over } as const
      return [{ ...told, because: 'chord before', ...(isInRoom && { isInRoom }) }]
    })
  })
}

/** Two tones that rub, with by how much the first has to be louder. */
function rubOf(
  one: PlacedTone,
  other: PlacedTone,
): { one: PlacedTone; other: PlacedTone; least: number } | undefined {
  const apart = Math.abs(one.note - other.note)
  const found = RUBS.find(({ half }) => Math.abs(apart - half) <= NEAR)
  return found && { one, other, least: found.over }
}

/** The low tones that a part lets go at a change: those that are heard in the beat before it and by no part 0.2 s after. */
function lettingGo(scene: Scene, change: number): PlacedTone[] {
  const beat = scene.beatFrom(Math.max(0, change - 1))
  const gone = scene.tones.filter(
    ({ note, isStruck, from, to }) =>
      !isStruck && note < OVER.under && from < change - 0.2 * beat && to > change - beat,
  )
  const loudest = new Map<number, PlacedTone>()
  for (const tone of gone) {
    const was = loudest.get(Math.round(tone.note))
    if (!was || tone.loudest > was.loudest) loudest.set(Math.round(tone.note), tone)
  }
  return [...loudest.values()]
}

/** Whether a pitch is a partial of a tone that sounds. */
const isIn = ({ note }: PlacedTone, tone: PlacedTone): boolean =>
  PARTIAL.subarray(0, PARTIALS.count).some(
    (over) => Math.abs(tone.note + over - note) <= PARTIALS.near,
  )

/**
 * A look is twice as long as those that tones are followed with: two low tones
 * a half step apart are 9 Hz from each other, and one of them would be read in
 * the place of the other. It still lies after the change.
 */
const LENS = { size: 4096, pad: 8192, bins: 256 } as const

/**
 * How loud the pitch of a note is in a frame around a change, in dB as an ear
 * weighs it: the middle of five looks. It has to stand out of each, or it is
 * the foot of the line beside it.
 */
function levelsAround(
  { channels, sampleRate }: PlanarAudio,
  change: number,
): (note: number, frame: number) => number {
  const since = Math.max(0, Math.round((change * TONE_FRAME - AROUND.before) * sampleRate))
  const until = Math.round((change * TONE_FRAME + AROUND.after) * sampleRate)
  const here = channels.map((side) => side.subarray(since, until))
  const looks: Float64Array[] = []
  eachLook(thinnedTo({ channels: here, sampleRate }), LENS, (_, power) => looks.push(power.slice()))
  const first = since / sampleRate / TONE_FRAME
  const levelIn = (look: Float64Array, note: number): number => {
    const [first, last] = [-NEAR, NEAR].map((by) =>
      Math.round((hzOf(note + by) * LENS.pad) / TONES_RATE),
    )
    let most = 0
    for (let k = first; k <= last; k += 1) {
      const isTop = look[k] > look[k - 1] && look[k] >= look[k + 1]
      if (isTop && look[k] > most) most = look[k]
    }
    return dbOf(most * earAt(hzOf(note)))
  }
  return (note, frame) =>
    middle(
      [-2, -1, 0, 1, 2]
        .map((x) => looks[Math.round(frame - first) + x])
        .filter((look) => look !== undefined)
        .map((look) => levelIn(look, note)),
    )
}
