// The music of a bank, read: what it is made from, its layers, and what a
// bake made of it, which is files for each phrase or notes with the patches
// that play them.

import { type Patch, type PatchDevice, type PatchMaker } from '../core/devices/patch'
import { type Fields, inside } from '../headless/fields'
import {
  type BankReader,
  canBeHeard,
  filled,
  given,
  namesIn,
  type Read,
  readFile,
  readWork,
  unread,
} from './bank-reader'
import { MAIN } from './layers'
import {
  type BankLayer,
  type BankMusic,
  type BankNote,
  type BankPart,
  type BankPhrase,
  type BankTurn,
} from './types'

const MOST_LAYERS = 16
const MOST_PARTS = 32
/** A piece can have a form of more sections than a game takes phrases. */
export const MOST_PHRASES = 256
const MOST_NOTES = 10_000
const MOST_DEVICES = 32
/** The stock device with the most has sixty. */
const MOST_CONTROLS = 200
const MOST_TURNS = 32

/** The longest a phrase can be and the latest a note in it can stand, in seconds. */
const LONGEST = 3600
/** The longest a layer can take to come in, in seconds. */
const LONGEST_SWELL = 10

/** The names the parts of one piece of music can call each other by. */
interface Names {
  readonly layers: ReadonlySet<string>
  readonly parts: ReadonlySet<string>
  /** It is still to be made from a piece, which has more parts and what plays them. */
  readonly isWritten: boolean
}

/** One piece of music of a bank. It is nothing when there is nothing of it to play. */
export const readMusic: Read<BankMusic> = (value, path, reader) => {
  const known = ['piece', 'live', 'layers', 'level', 'parts', 'player']
  const map = reader.open(value, path, 'a piece of music', known, ['phrases'])
  if (!map) return undefined
  const at = (key: string): string => inside(path, key)
  reader.needOne(map, path, ['piece', 'player'], 'phrases')
  const names: Names = {
    ...{ layers: namesIn(map.layers), parts: namesIn(map.parts) },
    isWritten: map.piece !== undefined,
  }
  const parts = map.parts === undefined || names.isWritten ? undefined : names.parts
  const music: BankMusic = {
    piece: readWork(map.piece, at('piece'), 'a piece or the name of one', reader),
    live: reader.flag(map.live, at('live')),
    layers: reader.things(map.layers, at('layers'), 'a layer', MOST_LAYERS, (one, place, _, name) =>
      readLayer(one, place, reader, name, parts),
    ),
    level: reader.level(map.level, at('level')),
    phrases: filled(
      reader
        .list(map.phrases, at('phrases'), 'phrases', MOST_PHRASES)
        ?.flatMap(
          (one, index) => readPhrase(one, inside(at('phrases'), index), reader, names) ?? [],
        ),
    ),
    parts: reader.things(map.parts, at('parts'), 'a part', MOST_PARTS, (one, place, _, name) =>
      readPart(one, place, reader, name, names),
    ),
    player: reader.text(map.player, at('player'), 'the name of a player'),
  }
  return canBeHeard(music.piece, music.player, music.phrases) ? given(music) : undefined
}

/** Where whoever wants a layer louder or softer has to write that. */
const levelOfLayer = (key: string): string | undefined =>
  key === 'level'
    ? 'a layer has no level of its own. Give each of its parts one in the piece, as in {"piece": {"parts": {"drums": {"level": 3}}}}'
    : undefined

/** `parts` are the ones there are, which a bank knows only of music that was baked to notes. */
function readLayer(
  value: unknown,
  path: string,
  reader: BankReader,
  name: string,
  parts: ReadonlySet<string> | undefined,
): BankLayer | undefined {
  if (name === MAIN) {
    reader.wrong(
      path,
      'is what everything outside the layers is called, so no layer can have that name',
    )
    return undefined
  }
  const known = ['parts', 'when', 'chance', 'swell']
  const map = reader.open(value, path, 'a layer', known, [], levelOfLayer)
  if (!map) return undefined
  const when = reader.when(map.when, inside(path, 'when'))
  const layer: BankLayer = {
    parts: reader
      .list(map.parts, inside(path, 'parts'), 'parts', MOST_PARTS)
      ?.flatMap((one, index) => {
        const place = inside(inside(path, 'parts'), index)
        const part = reader.text(one, place, 'the name of a part')
        if (part === undefined || (parts && !reader.there(part, place, 'part', parts))) return []
        return part
      }),
    when,
    chance: reader.number(map.chance, inside(path, 'chance'), {
      what: 'how likely it is to come in',
      least: 0,
      most: 1,
    }),
    swell: reader.number(map.swell, inside(path, 'swell'), {
      what: 'how many seconds it takes to come in',
      least: 0,
      most: LONGEST_SWELL,
      bring: true,
    }),
  }
  // Without its dials it would always be in. It is left out instead.
  return unread(map.when, when) ? undefined : given(layer)
}

// --- What a bake made ---------------------------------------------------------------

function readPhrase(
  value: unknown,
  path: string,
  reader: BankReader,
  names: Names,
): BankPhrase | undefined {
  const map = reader.open(value, path, 'a phrase', ['section', 'seconds', 'files', 'notes'])
  if (!map) return undefined
  reader.need(map.section, inside(path, 'section'), 'the section of the piece it is')
  const length = reader.allNumbers(map, path, {
    seconds: { what: 'the length of a phrase in seconds', least: 0.1, most: LONGEST },
  })
  if (map.files === undefined && map.notes === undefined) {
    reader.wrong(path, 'has nothing to play: it needs "files" or "notes"')
  }
  const heard = new Set([MAIN, ...names.layers])
  const phrase = {
    section: reader.text(map.section, inside(path, 'section'), 'the name of a section') ?? '',
    files: reader.things(
      map.files,
      inside(path, 'files'),
      'a file',
      MOST_LAYERS + 1,
      (one, place, _, name) => {
        const there = reader.there(name, place, 'layer', heard)
        const file = readFile(one, place, reader, name)
        return there ? file : undefined
      },
    ),
    notes: reader.things(
      map.notes,
      inside(path, 'notes'),
      'a list of notes',
      MOST_PARTS,
      (one, place, _, name) => {
        const there = reader.there(name, place, 'part', names.parts)
        const notes = readNotes(one, place, reader)
        return there ? notes : undefined
      },
    ),
  }
  return length ? given({ ...phrase, ...length }) : undefined
}

const NOTE = {
  at: { what: 'when a note begins in seconds', least: 0, most: LONGEST },
  seconds: { what: 'the length of a note in seconds', least: 0, most: LONGEST },
  note: { what: 'a MIDI note', least: 0, most: 127 },
  velocity: { what: 'how hard a note is played', least: 0, most: 1 },
}

function readNotes(value: unknown, path: string, reader: BankReader): BankNote[] | undefined {
  return reader.list(value, path, 'notes', MOST_NOTES)?.flatMap((one, index) => {
    const place = inside(path, index)
    const map = reader.open(one, place, 'a note', Object.keys(NOTE))
    return (map && reader.allNumbers(map, place, NOTE)) ?? []
  })
}

// --- Who plays the notes ------------------------------------------------------------

function readPart(
  value: unknown,
  path: string,
  reader: BankReader,
  name: string,
  { layers, isWritten }: Names,
): BankPart | undefined {
  const known = ['level', 'pan', 'room', 'layer', 'turns']
  // A piece says itself what plays each part of it.
  const map = isWritten
    ? reader.open(value, path, 'a part', known, ['patch'])
    : reader.open(value, path, 'a part', ['patch', ...known])
  if (!map) return undefined
  const at = (key: string): string => inside(path, key)
  if (!isWritten) {
    reader.need(map.patch, at('patch'), 'what plays the notes, and the effects after it')
  }
  const patch = readPatch(map.patch, at('patch'), reader, name)
  const layer = reader.text(map.layer, at('layer'), 'the name of a layer')
  const there = layer === undefined || reader.there(layer, at('layer'), 'layer', layers)
  const part = {
    level: reader.level(map.level, at('level')),
    pan: reader.number(map.pan, at('pan'), { what: 'a pan', least: -1, most: 1, bring: true }),
    room: reader.level(map.room, at('room')),
    layer,
    turns: reader
      .list(map.turns, at('turns'), 'turns', MOST_TURNS)
      ?.flatMap((one, index) => readTurn(one, inside(at('turns'), index), reader, patch) ?? []),
  }
  // Without its layer it would always be heard. It is left out instead.
  const isWhole = patch !== undefined || (isWritten && map.patch === undefined)
  if (!isWhole || !there || unread(map.layer, layer)) return undefined
  return given({ patch, ...part })
}

function readTurn(
  value: unknown,
  path: string,
  reader: BankReader,
  patch: Patch | undefined,
): BankTurn | undefined {
  const known = ['dial', 'param', 'device', 'from', 'to']
  const map = reader.open(value, path, 'what a dial turns', known)
  if (!map) return undefined
  reader.need(map.dial, inside(path, 'dial'), 'the dial that turns it')
  reader.need(map.param, inside(path, 'param'), 'the control it turns, by its name on the device')
  const dial = reader.text(map.dial, inside(path, 'dial'), 'the name of a dial')
  const param = reader.text(map.param, inside(path, 'param'), 'the name of a control')
  const device = reader.number(map.device, inside(path, 'device'), {
    what: 'the place of a device (0 is the instrument)',
    least: 0,
    most: patch?.effects.length ?? MOST_DEVICES,
    whole: true,
  })
  const ends = reader.allNumbers(map, path, {
    from: { ...CONTROL, what: 'the reading of the control with the dial at 0' },
    to: { ...CONTROL, what: 'the reading of the control with the dial at 1' },
  })
  const there = dial !== undefined && reader.there(dial, inside(path, 'dial'), 'dial', reader.dials)
  if (!there || param === undefined || unread(map.device, device) || !ends) return undefined
  return given({ dial, param, device, ...ends })
}

/** What a control can be set to. Its own range is known where the device is. */
const CONTROL = { what: 'the setting of a control', least: -1e6, most: 1e6 }

/**
 * A patch. What it is called and what it is for are for whoever looks for one
 * in a bank of patches, so a part can be written without them.
 */
function readPatch(
  value: unknown,
  path: string,
  reader: BankReader,
  part: string,
): Patch | undefined {
  const known = ['id', 'name', 'category', 'description', 'instrument', 'maker', 'effects']
  const map = reader.open(value, path, 'a patch', known)
  if (!map) return undefined
  const at = (key: string): string => inside(path, key)
  reader.need(
    map.instrument,
    at('instrument'),
    'what plays the notes, as in {"deviceId": "felt-piano"}',
  )
  const text = (key: string, usual: string): string =>
    reader.text(map[key], at(key), 'a text', 1000) ?? usual
  const instrument = readDevice(map.instrument, at('instrument'), reader)
  const maker = readMaker(map.maker, at('maker'), reader)
  const list = reader.list(map.effects, at('effects'), 'effects', MOST_DEVICES) ?? []
  const effects = list.flatMap(
    (one, index) => readDevice(one, inside(at('effects'), index), reader) ?? [],
  )
  const patch = {
    id: text('id', part),
    name: text('name', part),
    category: text('category', ''),
    description: text('description', ''),
    instrument,
    maker,
    effects,
  }
  // Without one of its devices it would be another sound, and the turns count its devices.
  const whole = instrument && !unread(map.maker, maker) && effects.length === list.length
  return whole ? given(patch) : undefined
}

function readDevice(value: unknown, path: string, reader: BankReader): PatchDevice | undefined {
  const map = reader.open(value, path, 'a device', ['deviceId', 'preset', 'params', 'bypass'])
  if (!map) return undefined
  reader.need(map.deviceId, inside(path, 'deviceId'), 'which device it is')
  const deviceId = reader.text(map.deviceId, inside(path, 'deviceId'), 'the id of a device')
  const settings = readSettings(map, path, reader)
  return deviceId === undefined ? undefined : given({ deviceId, ...settings })
}

/** What a device and a note maker have in common. */
function readSettings(
  map: Fields,
  path: string,
  reader: BankReader,
): Pick<PatchDevice, 'preset' | 'params' | 'bypass'> {
  const params = inside(path, 'params')
  return {
    preset: reader.text(map.preset, inside(path, 'preset'), 'the name of a preset'),
    params: reader.things(map.params, params, 'a control', MOST_CONTROLS, (one, place) =>
      reader.number(one, place, CONTROL),
    ),
    bypass: reader.flag(map.bypass, inside(path, 'bypass')),
  }
}

function readMaker(value: unknown, path: string, reader: BankReader): PatchMaker | undefined {
  const known = ['makerId', 'preset', 'params', 'parts', 'key', 'bypass']
  const map = reader.open(value, path, 'a note maker', known)
  if (!map) return undefined
  const at = (key: string): string => inside(path, key)
  reader.need(map.makerId, at('makerId'), 'which note maker it is')
  const makerId = reader.text(map.makerId, at('makerId'), 'the id of a note maker')
  const settings = readSettings(map, path, reader)
  const parts = reader.things(map.parts, at('parts'), 'a device', MOST_PARTS, readDevice)
  const key = readKey(map.key, at('key'), reader)
  return makerId === undefined ? undefined : given({ makerId, ...settings, parts, key })
}

function readKey(value: unknown, path: string, reader: BankReader): PatchMaker['key'] {
  const map = reader.open(value, path, 'a key', ['root', 'steps'])
  if (!map) return undefined
  reader.need(map.steps, inside(path, 'steps'), 'the notes of the key, in semitones over its root')
  const root = reader.allNumbers(map, path, {
    root: { what: 'the root of a key (0 is C)', least: 0, most: 11, whole: true },
  })
  const list = reader.list(map.steps, inside(path, 'steps'), 'notes', 12)
  const steps = list?.flatMap(
    (one, index) =>
      reader.number(one, inside(inside(path, 'steps'), index), {
        what: 'a note of the key',
        least: 0,
        most: 11,
        whole: true,
      }) ?? [],
  )
  return root && steps ? { ...root, steps } : undefined
}
