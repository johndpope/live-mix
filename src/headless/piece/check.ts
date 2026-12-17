// A piece as a model wrote it, read into one that can be played, with all
// there is to say about it at once. What is wrong stops it and nothing is
// rendered. What had one sensible reading is mended and said. How a document
// is written is in `docs/pieces.md`.

import { type JsonObject, type JsonValue } from '../../core/json'
import { refusedKeys } from '../change'
import { type KnownDevices } from '../devices'
import { FieldReader, type Fields, inside } from '../fields'
import { type Issue } from '../issues'
import { type Phrase, readPhrase } from '../music'
import { readPerforming } from '../music/performing'
import { listed } from '../names'
import { amount, quoted, shown } from '../say'
import { BY_NAME } from './change'
import { allWet, readEffectOrChain, readEffects } from './effects'
import {
  type Duck,
  LONGEST_PIECE,
  MIX,
  type PartSound,
  type Piece,
  PIECE_FORMAT,
  type PieceGroup,
  type PieceMix,
  type PiecePart,
  type PieceSpace,
  type Section,
} from './format'
import { readForm } from './form'
import { meansMoves, readLongMoves, standsOnParts } from './long-moves'
import { type Movable } from './moves'
import { readFeel, readParts } from './parts'
import { meansPedal, tellPedals } from './pedal'
import { perform, type PlayedPart } from './perform'
import { OFF } from './plays'
import { tooManyPoints } from './points'
import { readKeyAt, readMeter, readSections, readTempo } from './sections'
import { bankFinder, type SoundFinder, STOCK_DEVICES } from './sounds'
import { stretchesOf, TAIL_SEC } from './stretches'
import { Timeline } from './timeline'

/** What a document can be read with, beside the engine's own sounds and devices. */
export interface CheckOptions {
  readonly finder?: SoundFinder
  readonly devices?: KnownDevices
}

/** What became of a document. */
export interface CheckedPiece {
  /** The piece. Null when something in it is wrong. */
  readonly piece: Piece | null
  /**
   * The document to keep, in which what was chosen for it is written: the
   * sounds its words came to, its seed. Null when none can be kept.
   */
  readonly document: JsonObject | null
  readonly issues: readonly Issue[]
}

/** What a piece has when its document says nothing. */
const USUAL = { tempo: 100, seed: 1, loudness: -16, peak: -1 } as const
const FIELDS = [
  ...['format', 'title', 'about', 'tempo', 'meter', 'key', 'feel', 'performing', 'seed'],
  ...['parts', 'groups', 'spaces', 'motifs', 'sections', 'form', 'loop', 'mix'],
]
const MOST_GROUPS = 16
const MOST_SPACES = 8
const MOST_MOTIFS = 64
/** How long the parts of a piece can sound, the time of each added up, in seconds: two gigabytes of it. */
const MOST_SOUNDING = 90 * 60

/** Reads a document into a piece. Nothing a document holds makes this throw. */
export async function checkPiece(
  written: JsonValue,
  { finder = bankFinder, devices = STOCK_DEVICES }: CheckOptions = {},
): Promise<CheckedPiece> {
  const reader = new FieldReader()
  const given = reader.map(written, '', 'a piece')
  const refused = refusedKeys(written)
  for (const path of refused) reader.wrong(path, 'is a key no document can use')
  if (!given || refused.length > 0) return { piece: null, document: null, issues: reader.issues }

  const document = withoutNulls(given as JsonObject, [], reader)
  reader.only(document, '', FIELDS, (name) => {
    const field = BY_NAME.find((each) => {
      const named = document[each]
      return isMap(named) && Object.hasOwn(named, name)
    })
    const example = `{"${field}": {${JSON.stringify(name)}: {…}}}`
    if (field) return `is one of the ${field}, which stand in "${field}", as in ${example}`
    if (name === 'moves') return standsOnParts(document)
    const [part] = isMap(document.parts) ? Object.keys(document.parts) : []
    return meansPedal(name, 'piece', part)
  })
  const format = document.format ?? PIECE_FORMAT
  if (Number(format) !== PIECE_FORMAT) {
    reader.wrong('format', `is ${shown(format)}, and pieces are written in format ${PIECE_FORMAT}`)
  }
  const title = reader.text(document.title, 'title', 'a title', 120)?.trim() ?? ''
  if (title === '') reader.mended('title', 'is missing, so the piece is called "Untitled"')
  reader.text(document.about, 'about', 'what it is about', 4000)
  const tempo = readTempo(document.tempo, 'tempo', reader) ?? USUAL.tempo
  if (document.tempo === undefined) {
    reader.mended('tempo', `is missing, so it is ${USUAL.tempo} beats per minute`)
  }
  const beatsPerBar = readMeter(document.meter, 'meter', reader) ?? 4
  const key = readKeyAt(document.key, 'key', reader)
  const feel = readFeel(document.feel, 'feel', reader)
  const performing = readPerforming(document.performing, 'performing', reader)
  const seed =
    reader.number(document.seed, 'seed', {
      what: 'a seed for what is left to chance',
      least: 0,
      most: 2 ** 32 - 1,
      whole: true,
    }) ?? USUAL.seed

  const groups = readGroups(document.groups, devices, reader)
  const spaces = readSpaces(document.spaces, devices, reader)
  const parts = await readParts(document.parts, {
    ...{ finder, devices, feel, performing, reader },
    groups: groups.map(({ name }) => name),
    spaces: spaces.map(({ name }) => name),
  })
  const mix = readMix(document.mix, devices, reader)
  const loop = reader.flag(document.loop, 'loop') ?? false
  checkNames([...parts.read.map(({ name }) => name), ...parts.unread], groups, spaces, reader)

  const motifs = readMotifs(document.motifs, beatsPerBar, reader)
  const playedMotifs = new Set<string>()
  const { unread } = parts
  const movables = movablesOf(parts.read, groups, spaces, mix)
  const sections = readSections(
    document.sections,
    {
      sounds: new Map(parts.read.map((part) => [part.name, part.sound])),
      ...{ unread, movables },
      ...{ motifs, playedMotifs },
      known: devices,
      ...{ tempo, beatsPerBar, key },
    },
    reader,
  )
  const form = formOf(document.form, sections, reader)
  const over = { movables, unread, known: devices, form, beatsPerBar }
  const moves = readLongMoves(document, over, reader)
  const piece: Piece = {
    title: title === '' ? 'Untitled' : title,
    ...{ seed, key, loop, groups, spaces, form, moves },
    parts: parts.read,
    mix: loop ? { ...mix, fadeIn: 0, fadeOut: 0 } : mix,
  }
  if (loop && mix.fadeIn + mix.fadeOut > 0) {
    reader.mended('mix', 'fades, and a piece that loops has no start and no end, so it does not')
  }
  const idle = [...motifs.keys()].filter((name) => !playedMotifs.has(name))
  checkWhole(piece, document, { sections, idle }, reader)

  return {
    piece: reader.stopped ? null : piece,
    document: {
      format: PIECE_FORMAT,
      title: piece.title,
      ...without(document, ['format', 'title']),
      seed,
      ...(isMap(document.parts) ? { parts: parts.document } : {}),
      ...(isMap(document.spaces) ? { spaces: spelledOut(document.spaces) } : {}),
    },
    issues: reader.issues,
  }
}

// --- The document -------------------------------------------------------------------

/**
 * A copy of `value` in which nothing is null. In a change `null` takes a thing
 * away, and in a whole piece there is nothing to take it from: for what a part
 * plays it is read as a rest, and anywhere else as nothing written.
 */
function withoutNulls(
  value: JsonObject,
  path: readonly (string | number)[],
  reader: FieldReader,
): JsonObject {
  const out: JsonObject = {}
  for (const [key, child] of Object.entries(value)) {
    const place = [...path, key]
    if (child === null) {
      const at = place.reduce<string>((before, part) => inside(before, part), '')
      const plays = place.length === 4 && place[0] === 'sections' && place[2] === 'play'
      if (plays) out[key] = OFF
      reader.mended(at, plays ? `null was read as "${OFF}"` : 'null was read as left out')
    } else if (Array.isArray(child)) {
      out[key] = child.map((entry, index) =>
        isMap(entry) ? withoutNulls(entry, [...place, index], reader) : structuredClone(entry),
      )
    } else out[key] = isMap(child) ? withoutNulls(child, place, reader) : child
  }
  return out
}

const isMap = (value: JsonValue | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function without(document: JsonObject, keys: readonly string[]): JsonObject {
  return Object.fromEntries(Object.entries(document).filter(([key]) => !keys.includes(key)))
}

/** Spaces that are written as a name alone, as maps: a change can only add to a map. */
const spelledOut = (spaces: JsonObject): JsonObject =>
  Object.fromEntries(
    Object.entries(spaces).map(([name, space]) => [
      name,
      typeof space === 'string' ? { device: space } : space,
    ]),
  )

// --- Groups, spaces, motifs and the mix ----------------------------------------------

function readGroups(
  value: JsonValue | undefined,
  devices: KnownDevices,
  reader: FieldReader,
): PieceGroup[] {
  const map = reader.map(value, 'groups', 'groups by their names') ?? {}
  return reader.named(map, 'groups', 'a group', MOST_GROUPS).map(([name, written]) => {
    const path = inside('groups', name)
    // One that cannot be read is there all the same: its parts and its moves have named no other.
    const { parts, ...fields } =
      reader.map(written, path, 'a group, as in {"effects": ["tape"]},') ?? {}
    reader.only(fields, path, ['effects', 'level', 'moves'], (field) => meansMoves(field, 'level'))
    if (parts !== undefined) {
      const [first] = Array.isArray(parts) ? (parts as unknown[]) : []
      const part = typeof first === 'string' ? first : 'kick'
      reader.wrong(
        inside(path, 'parts'),
        `a group does not name its parts: each of them names the group, as in "parts": {${quoted(part)}: {"group": ${quoted(name)}}}`,
      )
    }
    return {
      name,
      effects: readEffects(fields.effects, inside(path, 'effects'), devices, reader),
      level: reader.number(fields.level, inside(path, 'level'), { ...LEVEL, least: -40 }) ?? 0,
    }
  })
}

function readSpaces(
  value: JsonValue | undefined,
  devices: KnownDevices,
  reader: FieldReader,
): PieceSpace[] {
  const map = reader.map(value, 'spaces', 'spaces by their names') ?? {}
  return reader.named(map, 'spaces', 'a space', MOST_SPACES).flatMap(([name, written]) => {
    const path = inside('spaces', name)
    const short = typeof written === 'string'
    const fields: Fields | undefined = short
      ? { device: written }
      : reader.map(written, path, 'a space')
    if (!fields) return []
    reader.only(fields, path, [...OF_A_DEVICE, 'effects', 'level', 'moves'], (field) =>
      meansMoves(field, 'level'),
    )
    const { level, effects } = fields
    const own = Object.entries(fields).filter(([field]) => OF_A_DEVICE.includes(field))
    const device = Object.fromEntries(own)
    const held = [
      ...readEffectOrChain(short ? written : device, path, devices, reader),
      ...readEffects(effects, inside(path, 'effects'), devices, reader),
    ]
    const asked = isMap(fields.params as JsonValue) && 'mix' in (fields.params as JsonObject)
    return {
      name,
      devices: allWet(held, asked, devices),
      level: reader.number(level, inside(path, 'level'), LEVEL) ?? 0,
    }
  })
}

/** What a space says of its device. The rest is its own. */
const OF_A_DEVICE = ['device', 'preset', 'params']
const LEVEL = { what: 'a level in dB', least: -60, most: 12, bring: true } as const

function readMotifs(
  value: JsonValue | undefined,
  beatsPerBar: number,
  reader: FieldReader,
): Map<string, Phrase> {
  const motifs = new Map<string, Phrase>()
  const map = reader.map(value, 'motifs', 'motifs by their names') ?? {}
  for (const [name, written] of reader.named(map, 'motifs', 'a motif', MOST_MOTIFS)) {
    const path = inside('motifs', name)
    const text = reader.text(written, path, 'the notes of a motif', 20_000)
    if (text === undefined) continue
    const { value: phrase, issues } = readPhrase(text, beatsPerBar)
    reader.add(...issues.map((issue) => ({ ...issue, path })))
    motifs.set(name, phrase)
  }
  return motifs
}

function readMix(
  value: JsonValue | undefined,
  devices: KnownDevices,
  reader: FieldReader,
): PieceMix {
  const map = reader.map(value, MIX, 'what is said of the whole') ?? {}
  reader.only(map, MIX, ['loudness', 'peak', 'effects', 'fadeIn', 'fadeOut', 'moves'], (field) =>
    meansMoves(field, 'level'),
  )
  const number = (
    field: 'loudness' | 'peak' | 'fadeIn' | 'fadeOut',
    what: string,
    least: number,
    most: number,
  ): number | undefined =>
    reader.number(map[field], inside(MIX, field), { what, least, most, bring: true })
  return {
    loudness: number('loudness', 'the loudness of the whole in LUFS', -40, -6) ?? USUAL.loudness,
    peak: number('peak', 'what no peak goes over, in dB,', -12, 0) ?? USUAL.peak,
    effects: readEffects(map.effects, inside(MIX, 'effects'), devices, reader),
    fadeIn: number('fadeIn', 'the beats it takes to come in', 0, 128) ?? 0,
    fadeOut: number('fadeOut', 'the beats it takes to go out', 0, 128) ?? 0,
  }
}

// --- What they are to each other ------------------------------------------------------

/** A move says one name, so no two things can have the same one. `parts` are the names of all of them. */
function checkNames(
  parts: readonly string[],
  groups: readonly PieceGroup[],
  spaces: readonly PieceSpace[],
  reader: FieldReader,
): void {
  const all = [
    ['part', parts],
    ['space', spaces.map(({ name }) => name)],
    ['group', groups.map(({ name }) => name)],
  ] as const
  const taken = new Map<string, string>()
  for (const [what, names] of all) {
    for (const name of names) {
      const path = inside(`${what}s`, name)
      const other = taken.get(name)
      if (name === MIX) reader.wrong(path, `"${MIX}" is the whole, and names no ${what}`)
      else if (other === undefined) taken.set(name, what)
      else reader.wrong(path, `is the name of a ${other} as well, and a move could mean either`)
    }
  }
}

/** Everything that can move: the parts with what plays them, the groups, the spaces and the mix. */
function movablesOf(
  parts: readonly PiecePart[],
  groups: readonly PieceGroup[],
  spaces: readonly PieceSpace[],
  mix: PieceMix,
): Movable[] {
  const of = ({ plays }: PartSound): Movable['devices'] =>
    plays.kind === 'instrument' ? [plays.patch.instrument, ...plays.patch.effects] : [null]
  return [
    ...parts.map(({ name, sound, effects }) => ({
      name,
      pans: true,
      devices: [...of(sound), ...effects],
    })),
    ...groups.map(({ name, effects }) => ({ name, pans: false, devices: effects })),
    ...spaces.map(({ name, devices }) => ({ name, pans: false, devices })),
    { name: MIX, pans: false, devices: mix.effects },
  ]
}

function formOf(
  value: JsonValue | undefined,
  sections: ReadonlyMap<string, Section>,
  reader: FieldReader,
): Section[] {
  const names = [...sections.keys()]
  if (value === undefined) {
    if (names.length > 1) {
      reader.mended('form', `is missing, so each section is played once: ${names.join(', ')}`)
    }
    return [...sections.values()]
  }
  return readForm(value, 'form', names, reader).flatMap((name) => sections.get(name) ?? [])
}

/** The parts that some sections have something for. */
const partsIn = (sections: readonly Section[]): Set<string> =>
  new Set(sections.flatMap(({ lines }) => [...lines.keys()]))

/** What only the whole of it shows. `sections` are all that were written, and `idle` the motifs that nothing plays. */
function checkWhole(
  piece: Piece,
  document: JsonObject,
  {
    sections,
    idle,
  }: { readonly sections: ReadonlyMap<string, Section>; readonly idle: readonly string[] },
  reader: FieldReader,
): void {
  const { form } = piece
  if (document.parts === undefined || Object.keys(document.parts ?? {}).length === 0) {
    reader.wrong(
      'parts',
      'are missing, and a piece has one at least: "keys": {"sound": "felt-piano"}',
    )
  }
  if (document.sections === undefined || Object.keys(document.sections ?? {}).length === 0) {
    reader.wrong(
      'sections',
      'are missing, and a piece has one at least: "A": {"bars": 4, "play": {…}}',
    )
  }
  if (form.length === 0) {
    if (sections.size > 0 && !reader.stopped) reader.wrong('form', 'names no section')
    return
  }
  const timeline = new Timeline(form, piece.loop)
  if (timeline.seconds > LONGEST_PIECE) {
    reader.wrong(
      'form',
      `comes to ${amount(Math.round(timeline.seconds))} seconds, and ${LONGEST_PIECE} is the longest a piece can be`,
    )
  }
  const many = tooManyPoints(piece, timeline)
  if (many) reader.wrong(many.path, many.message)
  // What is wrong may be why a part or a section seems to be left out.
  if (reader.stopped) return
  const names = [...sections.keys()]
  const unheard = names.filter((name) => !form.some((section) => section.name === name))
  if (unheard.length > 0) {
    reader.mended('form', `does not name ${listed(unheard.map(quoted))}, so that is not heard`)
  }
  for (const name of idle) {
    reader.mended(
      inside('motifs', name),
      `no part plays it, so it is not heard. A part does with {"motif": ${quoted(name)}}`,
    )
  }
  const asked = partsIn(form)
  const written = partsIn([...sections.values()])
  if (asked.size === 0) reader.wrong('sections', 'have nothing to play in any of them')
  else {
    const played = perform(piece, timeline)
    checkPlayed(piece, played, { asked, written }, timeline, reader)
    tellPedals(piece, played, reader)
  }
}

/** What is only known once every part has been played. `asked` are the parts that the form plays, and `written` those that any section does. */
function checkPlayed(
  { groups, spaces }: Piece,
  played: readonly PlayedPart[],
  { asked, written }: Readonly<Record<'asked' | 'written', ReadonlySet<string>>>,
  { seconds, loop }: Timeline,
  reader: FieldReader,
): void {
  const heard = played.filter(({ notes, held }) => notes.length + held.length > 0)
  for (const each of played) {
    const { name, duck } = each.part
    const path = inside('parts', name)
    if (!asked.has(name)) {
      const none = `no section${written.has(name) ? ' that the form names' : ''}`
      reader.mended(path, `is played by ${none}, so it is not heard`)
    } else if (!heard.includes(each)) {
      reader.mended(path, 'comes to no note at all in what it plays, so it is not heard')
    } else if (duck && !strikes(duck, played)) {
      reader.mended(
        inside(path, 'duck'),
        `${struckName(duck, played)} never strikes, so there is nothing to make room for`,
      )
    }
  }
  for (const { name } of groups) {
    if (played.some(({ part }) => part.group === name)) continue
    reader.mended(
      inside('groups', name),
      `no part is in it, so it is left out. A part is in it with "group": ${quoted(name)}`,
    )
  }
  for (const { name } of spaces) {
    if (heard.some(({ part }) => part.sends.has(name))) continue
    reader.mended(
      inside('spaces', name),
      played.some(({ part }) => part.sends.has(name))
        ? 'no part that is heard is sent to it, so it is not heard'
        : `no part is sent to it, so it is not heard. A part is with "send": {${quoted(name)}: -12}`,
    )
  }
  // Each part is held whole while a piece is mixed, for as long as it sounds.
  const lap = loop ? Math.max(1, Math.round(seconds)) : undefined
  const sounding = heard
    .flatMap((part) => stretchesOf(part, 1, lap))
    .reduce((sum, { frames, ring }) => sum + frames + (ring ? 0 : TAIL_SEC), 0)
  if (sounding <= MOST_SOUNDING) return
  reader.wrong(
    'parts',
    `sound for ${Math.round(sounding / 60)} minutes when the time of each is added up, and ${MOST_SOUNDING / 60} is the most there can be: fewer parts, or parts that rest`,
  )
}

const strikes = ({ by, note }: Duck, played: readonly PlayedPart[]): boolean =>
  played.some(
    ({ part, notes }) =>
      part.name === by && notes.some((each) => note === undefined || each.note === note),
  )

/** What a part makes room for, as its document would say it: `kick in "drums"`. */
function struckName({ by, note }: Duck, played: readonly PlayedPart[]): string {
  const drums = played.find(({ part }) => part.name === by)?.part.sound.drums ?? {}
  const drum = Object.keys(drums).find((name) => drums[name] === note)
  return drum === undefined ? quoted(by) : `${drum} in ${quoted(by)}`
}
