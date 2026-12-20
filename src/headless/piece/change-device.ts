// What goes with a device once a change puts another one in its place. A
// preset of a tape is none of an echo's, and a knob that both have was turned
// for the first of them. So neither goes on beside the other, wherever a
// device stands: in a space, or among the effects of a piece or a sound.

import { type DeviceDescriptor } from '../../core/devices/registry'
import { type JsonObject, type JsonValue } from '../../core/json'
import { deviceNamed } from '../devices'
import { inside } from '../fields'
import { type Issue } from '../issues'
import { editDistance, listed, plainName } from '../names'
import { mapIn } from './change-mix'
import { chainNamed, effectsNear } from './effects'
import { STOCK_DEVICES } from './sounds'
import { SOUND_PLACES, writeOut } from './written-out'

/** What is said of the one device that it stands beside. */
export const BESIDE_DEVICE = ['preset', 'params'] as const

/** The device that has a name, or the one whose name it is but for one letter. */
function deviceMeant(name: string): DeviceDescriptor | undefined {
  const is = deviceNamed(name, STOCK_DEVICES)
  const near = is ? undefined : effectsNear(name, STOCK_DEVICES).at(0)
  const isSlip = near !== undefined && editDistance(plainName(name), plainName(near)) <= 1
  return isSlip ? deviceNamed(near, STOCK_DEVICES) : is
}

/**
 * What goes with the device that `was` there, where a change names `other`.
 * The same one spelled in another way takes nothing with it, and nor does a
 * slip in its name, which is refused and put right by the next change. What
 * stands beside a name that is a letter off is of the device that was meant.
 * Any other name is no device, and what stands beside it was meant for the one
 * that a change puts in its place.
 */
export function ofDevice(was: JsonValue | undefined, other: JsonValue): readonly string[] {
  const before = typeof was === 'string' ? deviceMeant(was) : undefined
  const now = typeof other === 'string' ? deviceNamed(other, STOCK_DEVICES) : undefined
  if (!before || before.id === now?.id) return []
  if (now || typeof other !== 'string' || chainNamed(other)) return BESIDE_DEVICE
  return effectsNear(other, STOCK_DEVICES).at(0) === before.id ? [] : BESIDE_DEVICE
}

/**
 * Makes a sound effect and a change of it ready for one another, as a piece is
 * made ready: the lone effects of both are written out, and what was of another
 * device goes. Both are changed in place.
 */
export function effectsReady(sound: JsonObject, change: JsonObject): Issue[] {
  const issues = writeOut(sound, change, SOUND_PLACES)
  const layers = Object.keys(mapIn(change, 'layers')).map((name) => ['layers', name, 'effects'])
  for (const place of [['effects'], ...layers]) {
    const [one, { device }] = [sound, change].map((each) => place.reduce(mapIn, each))
    const own = device === undefined ? [] : ofDevice(one.device, device)
    const gone = own.filter((key) => Object.hasOwn(one, key))
    if (gone.length === 0) continue
    for (const key of gone) delete one[key]
    const what = listed(gone.map((key) => JSON.stringify(key)))
    const message = `has another device now, so ${what} of the one before went`
    issues.push({ kind: 'mended', path: inside(place.reduce(inside), 'device'), message })
  }
  return issues
}
