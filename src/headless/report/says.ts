// What a move, a pedal and a range say, in one way for two that say the same in
// other words. Whatever is read here could be made, so nothing is told of what
// is wrong in it.

import { canonicalJson, type JsonObject, type JsonValue } from '../../core/json'
import { FieldReader } from '../fields'
import { plainName } from '../names'
import { curveMeant, inOurWords, inPairs, isMap } from '../piece/moving-words'
import { readPedal } from '../piece/pedal'
import { readRange } from '../piece/range'
import { amount } from '../say'

/** How a move goes that says nothing of it. */
export const STRAIGHT = 'straight'
/** What a foot does that nothing is said of, and a hand. */
export const UP = 'off'
export const AS_IT_COMES = 'as it comes'

/** What moves, by its whole name. It may say whose it is, which is clear from where it stands. */
export const moveNamed = (control: string, of: string): string =>
  control.startsWith(`${of}.`) ? control : `${of}.${control}`

/** The same for each spelling of that name. */
export const moveKey = (name: string): string => plainName(name)

/** What a move says, and how it goes from one value to the next. */
export function moveSays(value: JsonValue): { readonly says: string; readonly how: string } {
  // What moves and in which meter is another thing: both versions are read alike.
  const usual = { beatsPerBar: 4, isEven: true }
  const read = isMap(value) ? inOurWords(value, '', usual, new FieldReader()) : undefined
  const { fields = { values: value }, isLfo = false } = read ?? {}
  const { values = [], curve = STRAIGHT, phase = 0, fade = 0, ...others } = fields
  // Each value with its beat, where it has one, and the curve from there to the next.
  const points = [inPairs(values)].flat().map((point: unknown) => {
    const [beat, to, by] = Array.isArray(point) ? (point as unknown[]) : [null, point]
    return [beat, to, by === undefined ? curve : curveMeant(by, usual.isEven).curve]
  })
  const bent = points.slice(0, -1).filter(([, , by]) => by !== STRAIGHT)
  const isInSteps = bent.length > 0 && bent.every(([, , by]) => by === 'steps')
  const says = { ...others, points, curve, phase, fade }
  return {
    says: JSON.stringify(canonicalJson(says as JsonObject)),
    how: isLfo ? 'in waves' : isInSteps ? 'in steps' : bent.length > 0 ? 'on a curve' : STRAIGHT,
  }
}

/** What the pedal of a part says. */
export function pedalSays(value: JsonValue | undefined): string {
  const read = readPedal(value, '', undefined, new FieldReader())
  return read && read.change !== 'off' ? JSON.stringify(read) : UP
}

/** How much louder a part is where it is played harder. */
export function rangeSays(part: JsonObject): string {
  const range = readRange(part, '', new FieldReader())
  return range ? `${amount(range.db)} dB` : AS_IT_COMES
}
