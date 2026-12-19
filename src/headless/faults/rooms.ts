// Faults of the rooms: turned up, and made to ring for longer. What stands in no
// room has none of them, and a second way for the same sound or an echo is no
// room. How long one rings is known where a control says it in seconds.

import { type JsonObject } from '../../core/json'
import { STOCK_DEVICES } from '../piece/sounds'
import { mapIn } from '../report/heard'
import { lengthsOf } from '../report/room-length'
import { amount, quoted } from '../say'
import { numberIn } from './document'
import { type Fault } from './types'

/** The most a space or what is sent to it can be turned up to, in dB. */
const MOST = 12

/** What a space is made of, by the ids of its devices. */
function devicesOf(space: JsonObject): string[] {
  const { device, effects = [] } = space
  const after = (Array.isArray(effects) ? effects : [effects]).map((each) =>
    typeof each === 'object' && each !== null && !Array.isArray(each) ? each.device : each,
  )
  return [device, ...after].filter((id) => typeof id === 'string')
}

/** The rooms of a piece by their names, each as the document has it. */
const roomsOf = (document: JsonObject): [name: string, space: JsonObject][] =>
  Object.keys(mapIn(document, 'spaces')).flatMap((name) => {
    const space = mapIn(mapIn(document, 'spaces'), name)
    const isRoom = devicesOf(space).some((id) => STOCK_DEVICES.describe(id)?.category === 'reverb')
    return isRoom ? [[name, space]] : []
  })

const named = (rooms: readonly (readonly [string, unknown])[]): string =>
  rooms.map(([name]) => quoted(name)).join(' and ')

export const loudRooms: Fault = {
  name: 'loud_rooms',
  said: 'its rooms turned up',
  of: 'whole',
  unit: 'dB',
  strengths: [6, 12, 18, 24],
  raises: ['wet'],
  plant: ({ document, report }, strength) => {
    const rooms = roomsOf(document)
    if (!report.piece || rooms.length === 0) return undefined
    const levels = rooms.map(([name, space]) => ({ name, level: numberIn(space, 'level') ?? 0 }))
    const spaces = levels.map(({ name, level }) => [
      name,
      { level: Math.min(MOST, level + strength) },
    ])
    // What a room itself cannot be turned up by, more is sent to it.
    const parts = Object.keys(mapIn(document, 'parts')).flatMap((part) => {
      const sent = mapIn(mapIn(mapIn(document, 'parts'), part), 'send')
      const more = levels.flatMap(({ name, level }) => {
        const [own, over] = [numberIn(sent, name), level + strength - MOST]
        return own === undefined || over <= 0 ? [] : [[name, Math.min(MOST, own + over)]]
      })
      return more.length > 0 ? [[part, { send: Object.fromEntries(more) as JsonObject }]] : []
    })
    return {
      change: {
        spaces: Object.fromEntries(spaces) as JsonObject,
        ...(parts.length > 0 && { parts: Object.fromEntries(parts) as JsonObject }),
      },
      said: `${named(rooms)} turned up ${amount(strength)} dB`,
    }
  },
}

export const longRooms: Fault = {
  name: 'long_rooms',
  said: 'its rooms made to ring for longer',
  of: 'whole',
  unit: 'times as long',
  strengths: [1.5, 2, 3, 4],
  raises: ['wet'],
  plant: ({ document, report }, strength) => {
    const longer = roomsOf(document).flatMap(([name, space]) => {
      const { device, preset } = space
      if (typeof device !== 'string') return []
      const set = mapIn(space, 'params')
      const params = Object.fromEntries(
        Object.keys(set).flatMap((key) => {
          const value = numberIn(set, key)
          return value === undefined ? [] : [[key, value]]
        }),
      )
      const patch = { deviceId: device, params, ...(typeof preset === 'string' && { preset }) }
      const lengths = lengthsOf(patch).map(({ control, sec, most, setTo }) => [
        control,
        setTo(Math.min(most, sec * strength)),
      ])
      return lengths.length > 0
        ? [[name, { params: Object.fromEntries(lengths) as JsonObject }] as const]
        : []
    })
    return !report.piece || longer.length === 0
      ? undefined
      : {
          change: { spaces: Object.fromEntries(longer) },
          said: `${named(longer)} rings ${amount(strength)} times as long`,
        }
  },
}
