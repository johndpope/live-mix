// The parts of a piece as its document writes them: what plays, what it is
// in the mix, where it goes and how it is played.

import { type JsonObject, type JsonValue } from '../../core/json'
import { type PatchDevice } from '../../core/devices/patch'
import { hasPreset } from '../../core/devices/presets'
import { type KnownDevices, namedPreset, readControls } from '../devices'
import { FieldReader, type Fields, inside, shareOver } from '../fields'
import { type HandName, type Performing, readPerforming } from '../music/performing'
import { nearestNames } from '../names'
import { amount, quoted, shown } from '../say'
import { meansTight } from './cut-ways'
import { drumCalled, drumNamed } from './drums'
import { readEffects } from './effects'
import { type Duck, type Leader, type PartFeel, type PartSound, type PiecePart } from './format'
import { meansMoves } from './long-moves'
import { meansPedal, readPedal } from './pedal'
import { rangeOn, rangeWords, readRange } from './range'
import { DRUM_ROLES, groupOf, insideOf, type Role, roleNamed, ROLES } from './roles'
import { type AskingPart, bankPreset, bankSound, recordingSaid, type SoundFinder } from './sounds'

export const MOST_PARTS = 32
const FIELDS = [
  ...['sound', 'preset', 'params', 'role', 'group', 'level', 'pan', 'effects', 'send'],
  ...['duck', 'feel', 'performing', 'moves', 'pedal', 'range'],
]
const LEVEL = { what: 'a level in dB', least: -40, most: 12, bring: true } as const
/** How much goes to a space that is named with nothing said about it, in dB. */
export const USUAL_SEND = -12
/** How many others a part makes room for at most. */
const MOST_LEADERS = 8
/** Enough of a hand that nothing sounds typed in, and too little to be heard as loose. */
const USUAL_FEEL: PartFeel = {
  ...{ swing: 0.5, grid: 0.5, loose: 0.2, touch: 0.2, shape: 0.5, late: 0, roll: 0 },
}

export interface PartsContext {
  readonly finder: SoundFinder
  readonly devices: KnownDevices
  readonly feel: PartFeel
  readonly performing?: Performing
  readonly groups: readonly string[]
  readonly spaces: readonly string[]
  readonly reader: FieldReader
}

export interface ReadParts {
  readonly read: readonly PiecePart[]
  /** Those that are written and could not be read. */
  readonly unread: ReadonlySet<string>
  /** All of them as they are kept, with the sounds that were found for them. */
  readonly document: JsonObject
}

/** Every part, in the order they are written. */
export async function readParts(
  value: JsonValue | undefined,
  context: PartsContext,
): Promise<ReadParts> {
  const { reader } = context
  const map = reader.map(value, 'parts', 'parts by their names') ?? {}
  const entries = reader.named(map, 'parts', 'a part', MOST_PARTS)
  // Looked up side by side, since a library may have to be asked, and told of in their order.
  const all = await Promise.all(
    entries.map(async ([name, written]) => {
      const found = new FieldReader()
      const part = await readPart(name, written, { ...context, reader: found })
      return { name, written, part, findings: found.findings }
    }),
  )
  for (const { findings } of all) reader.add(...findings)
  const read = all.flatMap(({ part }) => part ?? [])
  return {
    read: read.map(({ part, duck }) => {
      const by = readDuck(duck, inside(inside('parts', part.name), 'duck'), part.name, read, reader)
      return by ? { ...part, duck: by } : part
    }),
    unread: new Set(all.flatMap(({ name, part }) => (part ? [] : [name]))),
    document: Object.fromEntries(
      all.map(({ name, written, part }) => [name, part?.document ?? (written as JsonValue)]),
    ),
  }
}

interface Read {
  readonly part: PiecePart
  /** Which part it makes room for, which is known once all of them are read. */
  readonly duck: unknown
  readonly document: JsonObject
}

async function readPart(
  name: string,
  written: unknown,
  context: PartsContext,
): Promise<Read | undefined> {
  const { reader, devices, groups, spaces } = context
  const path = inside('parts', name)
  // Its sound alone is enough to say what it is.
  const fields =
    typeof written === 'string' ? { sound: written } : reader.map(written, path, 'a part')
  if (!fields) return undefined
  reader.only(
    fields,
    path,
    [...FIELDS, ...rangeWords(fields)],
    (field) => meansMoves(field, 'level') ?? meansPedal(field, 'part') ?? meansTight(field),
  )
  const range = readRange(fields, path, reader)
  const group = readGroup(fields.group, inside(path, 'group'), groups, reader)
  const feel = readFeel(fields.feel, inside(path, 'feel'), reader, context.feel)
  const performing = readPerforming(
    fields.performing,
    inside(path, 'performing'),
    reader,
    // Its hand is handed on once it is known what the part is.
    context.performing && { ...context.performing, hand: undefined },
  )
  const pedal = readPedal(fields.pedal, inside(path, 'pedal'), undefined, reader)
  const effects = readEffects(fields.effects, inside(path, 'effects'), devices, reader)
  const sends = readSends(fields.send, inside(path, 'send'), spaces, reader)
  const level = reader.number(fields.level, inside(path, 'level'), LEVEL) ?? 0
  const pan = readPan(fields.pan, inside(path, 'pan'), reader) ?? 0
  const asked = reader.text(fields.role, inside(path, 'role'), 'what it is in the mix')
  const role = asked === undefined ? undefined : roleNamed(asked)
  if (asked !== undefined && role === undefined) {
    const near = nearestNames(asked, ROLES, 3, true)
    reader.wrong(inside(path, 'role'), `${quoted(asked)} is nothing a part can be in a mix`, near)
  }
  const found = await readSound(fields, path, { role: role ?? roleNamed(name) }, context)
  if (!found) return undefined
  const { sound, kept } = found
  const is = role ?? roleByName(name, sound)
  // Whose hand a piece names plays all of it but the drums. They have hands of their own.
  const isDrum = sound.drums !== undefined || groupOf(is) === groupOf('drums')
  const part = {
    ...{ name, sound, role: is, group },
    ...{ level, pan, effects, sends, feel, ...(pedal && { pedal }) },
    performing: isDrum ? performing : handedOn(performing, context.performing?.hand),
  }
  if (asked === undefined && fields.level === undefined) tellDrum(part, path, reader)
  return {
    part: { ...part, ...rangeOn(range, sound, fields, path, reader) },
    duck: fields.duck,
    document: { ...(fields as JsonObject), ...kept },
  }
}

/** How a part is performed, by the hand that its piece names where it names none itself. */
const handedOn = (own: Performing | undefined, hand: HandName | undefined): typeof own =>
  own && { ...own, hand: own.hand ?? hand }

/** What a part is by its name, where that says it, and by its sound. A kit stays with the drums. */
export function roleByName(name: string, sound: PartSound): Role {
  const role = roleNamed(name)
  return role === undefined || (sound.drums && groupOf(role) !== groupOf('drums'))
    ? sound.role
    : role
}

/**
 * Says of a part that is called as one drum of its kit that it lies where a
 * whole kit does. It stays there: a piece that was made with it would be
 * another one.
 */
function tellDrum({ name, sound }: PiecePart, path: string, reader: FieldReader): void {
  if (!sound.drums || roleNamed(name) !== undefined) return
  const drum = drumCalled(name, Object.keys(DRUM_ROLES))
  if (drum === undefined) return
  const role = DRUM_ROLES[drum]
  const under = `${-insideOf(role)} dB under the kick`
  reader.mended(
    path,
    `is as loud as a whole kit, as its name says no role. "role": ${quoted(role)} puts it ${under}`,
  )
}

// --- What plays it ------------------------------------------------------------------

/** The sound of a part with its settings, and what of it is written into the kept document. */
async function readSound(
  fields: Fields,
  path: string,
  part: AskingPart,
  { finder, devices, reader }: PartsContext,
): Promise<{ sound: PartSound; kept: JsonObject } | undefined> {
  const asked = reader.text(fields.sound, inside(path, 'sound'), 'the name of a sound', 400)
  const preset = reader.text(fields.preset, inside(path, 'preset'), 'the name of a preset')
  if (asked === undefined) {
    const meant = preset === undefined ? undefined : bankPreset(preset)
    if (meant && fields.sound === undefined) {
      reader.mended(
        inside(path, 'preset'),
        `${quoted(meant.name)} was read as the sound of the part`,
      )
      return withSettings(meant, undefined, fields, path, devices, reader)
    }
    if (fields.sound === undefined) {
      reader.wrong(path, 'names no sound, as in {"sound": "felt-piano"}')
    }
    return undefined
  }
  const known = bankSound(asked)
  if (known) return withSettings(known, preset, fields, path, devices, reader)
  const found = await finder.find(asked, part)
  if ('wrong' in found) {
    reader.wrong(inside(path, 'sound'), found.wrong, found.near)
    return undefined
  }
  if (found.said !== undefined) reader.mended(inside(path, 'sound'), found.said)
  return withSettings(found.sound, preset ?? found.preset, fields, path, devices, reader)
}

function withSettings(
  sound: PartSound,
  preset: string | undefined,
  { params }: Fields,
  path: string,
  devices: KnownDevices,
  reader: FieldReader,
): { sound: PartSound; kept: JsonObject } | undefined {
  const { plays } = sound
  const device =
    plays.kind === 'instrument' ? devices.describe(plays.patch.instrument.deviceId) : undefined
  if (plays.kind !== 'instrument' || !device) {
    for (const [field, value] of Object.entries({ preset, params })) {
      if (value === undefined) continue
      const what = `is a ${recordingSaid(sound)}, and has no ${field}`
      reader.wrong(inside(path, field), `${quoted(sound.name)} ${what}`)
    }
    return { sound, kept: { sound: sound.id } }
  }
  const at = inside(path, 'preset')
  let instrument: PatchDevice = plays.patch.instrument
  if (preset !== undefined && sound.id !== device.id) {
    reader.wrong(at, `${quoted(sound.name)} is a preset itself, and has no presets`)
  } else if (preset !== undefined) {
    // One of the bank's that is played by this instrument was as likely meant as one of its own.
    const other = hasPreset(device, preset) ? undefined : bankPreset(preset)
    if (other?.plays.kind === 'instrument' && other.plays.patch.instrument.deviceId === device.id) {
      reader.mended(
        at,
        `${quoted(other.name)} is in the bank, and was read as the sound of the part`,
      )
      return withSettings(other, undefined, { params }, path, devices, reader)
    }
    const name = namedPreset(device, preset, at, reader)
    if (name !== undefined) instrument = { ...instrument, preset: name }
  }
  const controls = readControls(device, params, inside(path, 'params'), reader)
  if (Object.keys(controls).length > 0) {
    instrument = { ...instrument, params: { ...instrument.params, ...controls } }
  }
  const kept: JsonObject = { sound: sound.id }
  if (instrument.preset !== undefined && sound.id === device.id) kept.preset = instrument.preset
  return { sound: { ...sound, plays: { ...plays, patch: { ...plays.patch, instrument } } }, kept }
}

// --- Where it goes ------------------------------------------------------------------

export function readPan(value: unknown, path: string, reader: FieldReader): number | undefined {
  if (typeof value === 'number' && Math.abs(value) > 1 && Math.abs(value) <= 100) {
    const { share, said } = shareOver(value)
    reader.mended(path, `a pan goes from -1 to 1: ${said}`)
    return share
  }
  return reader.number(value, path, {
    what: 'a place from left to right',
    least: -1,
    most: 1,
    bring: true,
  })
}

/** The group it is in, by its name. */
function readGroup(
  value: unknown,
  path: string,
  groups: readonly string[],
  reader: FieldReader,
): string | undefined {
  const name = reader.text(value, path, 'the name of one group')
  if (name === undefined || groups.includes(name)) return name
  const how = `: groups are written at the top, as in "groups": {${quoted(name)}: {"effects": ["tape"]}}`
  const near = nearestNames(name, groups, 3, true)
  reader.wrong(path, `there is no group ${quoted(name)}${groups.length === 0 ? how : ''}`, near)
  return undefined
}

/** The spaces it is sent to: how much for each, or their names alone. */
function readSends(
  value: unknown,
  path: string,
  spaces: readonly string[],
  reader: FieldReader,
): Map<string, number> {
  const sends = new Map<string, number>()
  if (value === undefined) return sends
  const names = typeof value === 'string' ? [value] : value
  const what = 'the name of a space, or {"hall": -12} in place of the whole list,'
  const map = Array.isArray(names)
    ? Object.fromEntries(
        names.flatMap((name, index) => {
          const space = reader.text(name, inside(path, index), what)
          return space === undefined ? [] : [[space, USUAL_SEND]]
        }),
      )
    : (reader.map(names, path, 'the spaces it is sent to, and how much,') ?? {})
  const how = ': spaces are written at the top, as in "spaces": {"hall": {"device": "hall-reverb"}}'
  for (const [space, level] of Object.entries(map)) {
    const at = inside(path, space)
    if (!spaces.includes(space)) {
      const near = () => nearestNames(space, spaces, 3, true)
      reader.wrong(at, `there is no space ${quoted(space)}`, near, how)
      continue
    }
    const read = reader.number(level, at, { ...LEVEL, least: -80 })
    if (read !== undefined) sends.set(space, read)
  }
  return sends
}

/** `"kick"`, `["keys", "drums.snare"]` or `{by, voice, down, back}`: what it makes room for, and how. */
function readDuck(
  value: unknown,
  path: string,
  own: string,
  parts: readonly Read[],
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
    const kit = names.find((name) =>
      parts.some(({ part }) => part.name === name && part.sound.drums),
    )
    reader.wrong(
      inside(path, 'voice'),
      `goes with one part alone: among several a drum is named after its part, as in ${quoted(`${typeof kit === 'string' ? kit : 'drums'}.${voice}`)}`,
    )
    return undefined
  }
  const by = names.flatMap((name, index) => {
    const place = Array.isArray(map.by) ? `${at}[${index}]` : at
    return readLeader(name, voice, place, own, parts, reader) ?? []
  })
  if (by.length < names.length) return undefined
  return { by: eachOnce(by), down: Math.abs(down ?? 6), back: back ?? 0.5 }
}

/** One of those that a part makes room for. */
function readLeader(
  value: unknown,
  voice: string | undefined,
  path: string,
  own: string,
  parts: readonly Read[],
  reader: FieldReader,
): Leader | undefined {
  const name = reader.text(value, path, 'the name of a part')
  if (name === undefined) return undefined
  const struck = struckBy(name, voice, parts)
  if (!struck) {
    const names = parts.map(({ part }) => part.name).filter((each) => each !== own)
    const what = voice === undefined ? quoted(name) : `${quoted(voice)} in ${quoted(name)}`
    reader.wrong(path, `there is no part and no drum ${what}`, nearestNames(name, names, 3, true))
    return undefined
  }
  if (struck.part === own) {
    reader.wrong(path, 'is the part itself, which cannot make room for itself')
    return undefined
  }
  return struck
}

const eachOnce = (leaders: readonly Leader[]): Leader[] =>
  leaders.filter(
    ({ part, note }, index) =>
      leaders.findIndex((other) => other.part === part && other.note === note) === index,
  )

/** The part, and the drum of it, that `by` means. A kit's kick is what others make room for. */
function struckBy(
  by: string,
  voice: string | undefined,
  parts: readonly Read[],
): Leader | undefined {
  const kits = parts.filter(({ part }) => part.sound.drums)
  const whole = parts.find(({ part }) => part.name === by)
  if (whole) {
    const drums = whole.part.sound.drums ?? {}
    const note = drumNamed(voice ?? 'kick', drums)
    return note === undefined && voice !== undefined ? undefined : { part: by, note }
  }
  const kit = kits.find(({ part }) => by.startsWith(`${part.name}.`))
  if (kit) {
    const note = drumNamed(by.slice(kit.part.name.length + 1), kit.part.sound.drums ?? {})
    return note === undefined ? undefined : { part: kit.part.name, note }
  }
  const having = kits.flatMap(({ part }) => {
    const note = drumNamed(by, part.sound.drums ?? {})
    return note === undefined ? [] : [{ part: part.name, note }]
  })
  return having.length === 1 ? having[0] : undefined
}

// --- How it is played ---------------------------------------------------------------

/** `{swing, grid, loose, touch, shape, late, roll}`, each as `base` has it where it is left out. */
export function readFeel(
  value: unknown,
  path: string,
  reader: FieldReader,
  base: PartFeel = USUAL_FEEL,
): PartFeel {
  const map = reader.map(value, path, 'how it is played')
  if (!map) return base
  reader.only(map, path, Object.keys(USUAL_FEEL), meansTight)
  const read = (
    field: 'loose' | 'touch' | 'shape' | 'late' | 'roll',
    what: string,
    [least, most]: readonly [number, number] = [0, 1],
  ): number =>
    reader.number(map[field], inside(path, field), { what, least, most, bring: true }) ??
    base[field]
  return {
    swing: readSwing(map.swing, inside(path, 'swing'), reader) ?? base.swing,
    grid:
      reader.number(map.grid, inside(path, 'grid'), {
        what: 'the beats of one half of a pair',
        least: 1 / 16,
        most: 2,
      }) ?? base.grid,
    loose: read('loose', 'how far it strays in time, from none to most,'),
    touch: read('touch', 'how far it strays in loudness, from none to most,'),
    shape: read('shape', 'how far its phrases rise and fall, from none to most,'),
    late: read('late', 'how many milliseconds it sits behind the beat', [-60, 60]),
    roll: read('roll', 'how many milliseconds a chord takes from low to high', [0, 400]),
  }
}

function readSwing(value: unknown, path: string, reader: FieldReader): number | undefined {
  const what = 'the share of a pair that its first half takes, 0.5 for straight,'
  if (typeof value === 'number' && value >= 50 && value <= 75) {
    reader.mended(
      path,
      `${what} goes to 0.75: ${amount(value)} was read as ${amount(value)} percent`,
    )
    return value / 100
  }
  if (typeof value === 'number' && (value < 0.5 || value > 0.75)) {
    reader.wrong(
      path,
      `is ${shown(value)}, where ${what} is meant, from 0.5 to 0.75. A light swing is 0.56 and triplets are 0.67`,
    )
    return undefined
  }
  return reader.number(value, path, { what, least: 0.5, most: 0.75 })
}
