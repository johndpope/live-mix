// Rain that never stops, or the hiss that came with a recording: a noise that
// stands still under most of a piece. It is said once, with the part it comes
// from. One that opens a piece and goes, or that lies far under the rest, is
// how such a sound is meant, and so is one in a piece that has nothing but
// such sounds. The breath of an instrument is what it sounds like, and so are
// the noise of brushes and the wash of a cymbal. Nothing is said of those.

import { type PatchDevice } from '../../core/devices/patch'
import { type PreparedPiece } from '../piece/prepare'
import { groupOf } from '../piece/roles'
import { HOP_SEC } from '../piece/series'
import { recordingSaid, STOCK_DEVICES } from '../piece/sounds'
import { quoted } from '../say'
import { isColour } from './crowd'
import { type HeardPiece } from './heard'
import { effectSaid, lessLevel } from './mends'
import { type Found, joined } from './moments'
import { type Floor, floorsOf, inRows, isStirred, sumOf } from './noise-traces'
import { type PartRows } from './rows'
import { listedShort, percent, rounded } from './say'
import { NOTICED, NOTICED_IN, STILL_ROWS, type StillNoise, THERE_IN } from './still-noise'
import { type Remark } from './types'

/** In no more than so many places, spread over the piece, it is found out whose a noise is. */
const LOOKED_AT = 16
/** What no part has more than this of, as a share of its power, is of none of them: what is behind them can lift it a hundredfold. */
const A_TRACE = 0.01
/** They have to have more of it where an effect behind them is up that adds a noise. */
const BESIDE_ANOTHER = 0.1
/** How far under where it is noticed a level takes it, in dB. */
const UNDER = 3
/** What effects call a noise that they add to what goes through them. */
const ADDS_NOISE = ['hiss', 'noise', 'static']

/** Whether the noise of a part is what it sounds like and nothing that came with it: the breath of an instrument, a cymbal that rings on, and brushes that go round. */
function isItsOwn(rows: PartRows, noises: readonly StillNoise[]): boolean {
  const { role, sound, effects } = rows.part.part
  if (isColour(role)) return false
  const { plays } = sound
  const isRecorded = plays.kind === 'recording'
  if (isRecorded && groupOf(role) === 'drums' && isStirred(rows, noises)) return true
  // What an effect adds is neither breath nor wash.
  return (!isRecorded || plays.ringsOn === true) && noiseOff(effects, '') === undefined
}

/** The noise that stands still under a piece, where there is one. */
export function heldNoise(heard: HeardPiece): Found<Remark>[] {
  const { rendered, measures, masking } = heard
  const { of = 0, noises = [] } = measures.noise ?? {}
  const plain = noises.filter(({ over }) => over > NOTICED)
  const isSeldom = plain.length <= NOTICED_IN * of || noises.length <= THERE_IN * of
  if (isSeldom || masking.parts.every(({ part }) => isColour(part.part.role))) return []
  const every = Math.ceil(plain.length / LOOKED_AT)
  const some = plain.filter((_, n) => n % every === 0)
  const floors = floorsOf(some, heard)
  /** What some parts have of each noise together. */
  const allOf = (those: readonly Floor[]): number[] =>
    some.map((_, n) => sumOf(those.map(({ powers }) => powers[n])))
  const all = allOf(floors)
  /** How much there is in the parts of what is in the piece, as a share of its power. */
  const known = sumOf(all) / sumOf(some.map(({ power }) => power))
  /**
   * In how many places the noise would be noticed with nothing but some of the parts to it. Where
   * it goes from one part to the next neither of them holds it, and it is not of the others.
   */
  const leftBy = (those: readonly Floor[]): number =>
    every *
    allOf(those).filter((theirs, n) => {
      const { over, power } = some[n]
      return over + 10 * Math.log10(theirs / Math.max(all[n], known * power)) > NOTICED
    }).length
  const behind = noiseBehind(rendered.prepared)
  const isOfParts = known > (behind ? BESIDE_ANOTHER : A_TRACE)
  const others = isOfParts ? floors.filter(({ rows }) => !isItsOwn(rows, some)) : []
  if (isOfParts && others.length < floors.length && leftBy(others) <= NOTICED_IN * of) return []
  const named = others.splice(0, 1)
  while (others.length > 0 && leftBy(others) > NOTICED_IN * of) named.push(...others.splice(0, 1))
  /** Where those that are named have a trace of it. A part can rest while another has the noise. */
  const theirPlaces = plain.filter(
    (noise) => sumOf(named.map(({ rows }) => inRows(rows, noise))) > A_TRACE * known * noise.power,
  )
  // One that is in no part is told of wherever it is.
  const places = theirPlaces.length > 0 ? theirPlaces : plain
  const most = Math.max(...places.map(({ over }) => over))
  const names = named.map(({ rows }) => rows.part.part.name)
  const share = (noises.length - plain.length + places.length) / of
  const under = `stands still under ${percent(share)} of the piece, ${rounded(-most)} dB under the whole mix where it is plainest`
  const whose = `${listedShort(names.map(quoted))} ${names.length === 1 ? 'holds' : 'hold'} a noise that`
  const mends = isOfParts
    ? named.slice(0, 2).map(({ rows }) => mendOf(rows, most))
    : [behind ?? 'an effect of a group, a space or the mix makes it']
  return [
    {
      its: {
        code: 'held_noise',
        said: `${isOfParts ? whose : 'a noise that is in no part'} ${under}: ${mends.join(', and ')}`,
        ...(names.length > 0 && { parts: names }),
      },
      where: joined(
        places.map(({ atSec, over }) => ({
          ...{ startSec: atSec, endSec: atSec + STILL_ROWS * HOP_SEC, weight: over },
        })),
      ),
    },
  ]
}

/** What takes a noise out of a part: one that is nothing else is let go, and out of a recording of something else it is cleaned, unless an effect of the part adds it. */
function mendOf(rows: PartRows, most: number): string {
  const { name, role, effects, sound } = rows.part.part
  const down = Math.ceil(most - NOTICED + UNDER)
  if (isColour(role)) {
    return `play ${quoted(name)} in no more than a third of the piece, or turn it down to ${lessLevel(rows, down)}`
  }
  return (
    noiseOff(effects, quoted(name)) ??
    `${effectSaid('de-noise', { reduction: down })} at the start of the "effects" of ${quoted(name)} takes it out, or another ${recordingSaid(sound)}`
  )
}

/** What takes away a noise that an effect behind the parts adds, where one is up. */
function noiseBehind({ piece, groups, spaces }: PreparedPiece): string | undefined {
  const chains = [
    ...groups.map(({ name, effects }) => [effects, `the group ${quoted(name)}`] as const),
    ...spaces.map(({ name, devices }) => [devices, `the space ${quoted(name)}`] as const),
    [piece.mix.effects, 'the mix'] as const,
  ]
  return chains.flatMap(([effects, whose]) => noiseOff(effects, whose) ?? []).at(0)
}

/** The setting that adds a noise in some effects, where one of them is up. */
function noiseOff(effects: readonly PatchDevice[], whose: string): string | undefined {
  for (const { deviceId, preset = '', params } of effects) {
    const device = STOCK_DEVICES.describe(deviceId)
    const set = { ...device?.presets?.[preset], ...params }
    const adds = ADDS_NOISE.find((name) => (set[name] ?? device?.params[name]?.default ?? 0) > 0)
    if (adds) return `"${adds}" at 0 in the ${quoted(deviceId)} of ${whose} takes it out`
  }
  return undefined
}
