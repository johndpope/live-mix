// What a part steps back for: another part each time it strikes, or one drum
// of a kit. A drum is named after its part, or alone where one kit has it.

import { type FieldReader, type Fields, inside } from '../fields'
import { listed, nearestNames } from '../names'
import { quoted, quotedName } from '../say'
import { drumNamed, kitsWith } from './drums'
import { type Duck, type Leader, type PiecePart } from './format'
import { splitAt } from './moves'

/** How many others a part makes room for at most. */
const MOST_LEADERS = 8

/** What a part can make room for: the parts there are, and the names of those that could not be read. */
interface Leaders {
  readonly read: readonly PiecePart[]
  readonly unread: ReadonlySet<string>
}

/** `"kick"`, `["keys", "drums.snare"]` or `{by, voice, down, back}`: what it makes room for, and how. */
export function readDuck(
  value: unknown,
  path: string,
  own: string,
  parts: Leaders,
  reader: FieldReader,
): Duck | undefined {
  if (value === undefined) return undefined
  const isNamed = typeof value === 'string' || Array.isArray(value)
  const map: Fields | undefined = isNamed
    ? { by: value }
    : reader.map(value, path, 'what it makes room for')
  if (!map) return undefined
  reader.only(map, path, ['by', 'voice', 'down', 'back'])
  const down = reader.number(map.down, inside(path, 'down'), {
    what: 'how far it goes down, in dB,',
    least: -40,
    most: 40,
    bring: true,
  })
  const back = reader.number(map.back, inside(path, 'back'), {
    what: 'the beats it takes to come back',
    least: 1 / 16,
    most: 16,
    bring: true,
  })
  const at = isNamed ? path : inside(path, 'by')
  const names = reader.list(map.by ?? [], at, 'parts to make room for', MOST_LEADERS)
  const voice = reader.text(map.voice, inside(path, 'voice'), 'the name of a drum')
  if (names?.length === 0) reader.wrong(path, 'says no part to make room for, as in {"by": "kick"}')
  if (!names?.length) return undefined
  if (names.length > 1 && voice !== undefined) {
    const kits = kitsWithDrum(voice, parts.read).map(({ part }) => part)
    const kit = kits.find((each) => names.includes(each)) ?? kits.at(0)
    const how = kit === undefined ? '' : `, as in ${quoted(`${kit}.${voice}`)}`
    reader.wrong(
      inside(path, 'voice'),
      `goes with one part alone: among several a drum is named after its part${how}`,
    )
    return undefined
  }
  const by = names.flatMap((name, index) => {
    const place = Array.isArray(map.by) ? `${at}[${index}]` : at
    return readLeader(name, voice, place, own, parts, reader) ?? []
  })
  if (by.length < names.length) return undefined
  if (voice !== undefined) tellVoice(voice, by[0], inside(path, 'voice'), parts.read, reader)
  return { by: eachOnce(by), down: Math.abs(down ?? 6), back: back ?? 0.5 }
}

/**
 * Says of a drum in `voice` that it is not the one that is made room for, where
 * a drum was named already. A piece that was made with both keeps the one it has.
 */
function tellVoice(
  voice: string,
  { part: name, note }: Leader,
  path: string,
  parts: readonly PiecePart[],
  reader: FieldReader,
): void {
  const drums = parts.find((part) => part.name === name)?.sound.drums ?? {}
  const meant = drumNamed(voice, drums)
  if (meant === note) return
  const how =
    meant === undefined ? '' : `: "by": ${quoted(`${name}.${voice}`)} makes room for that one`
  reader.mended(path, `is left out, since "by" is one drum already${how}`)
}

/** One of those that a part makes room for. */
function readLeader(
  value: unknown,
  voice: string | undefined,
  path: string,
  own: string,
  { read: parts, unread }: Leaders,
  reader: FieldReader,
): Leader | undefined {
  const name = reader.text(value, path, 'the name of a part')
  if (name === undefined) return undefined
  const struck = struckBy(name, voice, parts)
  if (!struck) {
    const others = [...unread].map((each) => ({ name: each }))
    // One that could not be read may be just what is meant, or the kit that has such a drum.
    const mayHave = unread.size > 0 && kitsWith(name).length > 0
    if (mayHave || splitAt(name, others)) return undefined
    const names = parts.map((part) => part.name).filter((each) => each !== own)
    const having = kitsWithDrum(name, parts).map(({ part }) => part)
    if (having.length > 1) {
      const other = having.find((each) => each !== own) ?? own
      const of = listed(having.map(quotedName))
      const how = `say which, as in ${quoted(`${other}.${name}`)}`
      reader.wrong(path, `${quotedName(name)} is a drum of ${of}: ${how}`)
      return undefined
    }
    const what = voice === undefined ? quotedName(name) : `${quoted(voice)} in ${quotedName(name)}`
    const drums = drumsNear(name, voice, parts)
    const near = drums.length > 0 ? drums : nearestNames(name, names, 3, true)
    // What is spelled like none of them is no slip. It was taken out, or never was there.
    const isSlip = drums.length > 0 || nearestNames(name, names).length > 0
    const out = isSlip ? '' : ', and with "duck": null this one makes room for none'
    reader.wrong(path, `there is no part and no drum ${what}${out}`, near)
    return undefined
  }
  if (struck.part === own) {
    reader.wrong(path, 'is the part itself, which cannot make room for itself')
    return undefined
  }
  return struck
}

/** The drums that are the nearest to one that a kit does not have. The kit alone would mean its kick. */
function drumsNear(
  name: string,
  voice: string | undefined,
  parts: readonly PiecePart[],
): readonly string[] {
  const alone = parts.find((part) => part.name === name)
  const [kit, drum] = (voice === undefined ? splitAt(name, parts) : alone && [alone, voice]) ?? []
  const names = Object.keys(kit?.sound.drums ?? {})
  return nearestNames(drum ?? '', names, 3, true).map((each) => `${kit?.name}.${each}`)
}

const eachOnce = (leaders: readonly Leader[]): Leader[] =>
  leaders.filter(
    ({ part, note }, index) =>
      leaders.findIndex((other) => other.part === part && other.note === note) === index,
  )

/** The drum of this name in each kit that has one. */
const kitsWithDrum = (drum: string, parts: readonly PiecePart[]): Leader[] =>
  parts.flatMap(({ name, sound }) => {
    const note = drumNamed(drum, sound.drums ?? {})
    return note === undefined ? [] : [{ part: name, note }]
  })

/** The part, and the drum of it, that `by` means. A kit's kick is what others make room for. */
function struckBy(
  by: string,
  voice: string | undefined,
  parts: readonly PiecePart[],
): Leader | undefined {
  const whole = parts.find(({ name }) => name === by)
  if (whole) {
    const drums = whole.sound.drums ?? {}
    const note = drumNamed(voice ?? 'kick', drums)
    return note === undefined && voice !== undefined ? undefined : { part: by, note }
  }
  const kits = parts.filter(({ sound }) => sound.drums)
  const [kit, drum] = splitAt(by, kits) ?? []
  if (kit && drum !== undefined) {
    const note = drumNamed(drum, kit.sound.drums ?? {})
    return note === undefined ? undefined : { part: kit.name, note }
  }
  const having = kitsWithDrum(by, parts)
  return having.length === 1 ? having[0] : undefined
}
