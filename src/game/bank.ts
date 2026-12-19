// A game's bank, read: everything in it is held to what a bank can be, and
// every mistake is told at once, so that whoever wrote it can put all of them
// right. A game gets what could be read, since one mistyped name is no reason
// for silence.
//
// How a bank is written is in `types.ts`. What a piece or a recipe inside of
// it says is left to their own readers.

import { type Checked, FieldReader, inside } from '../headless/fields'
import { shown } from '../headless/say'
import { readMusic } from './bank-music'
import {
  BankReader,
  canBeHeard,
  FILES,
  given,
  isMap,
  lookOver,
  namesIn,
  type Read,
  readFiles,
  readPath,
  readSource,
  readWork,
  SOURCE,
  unbaked,
  unread,
} from './bank-reader'
import { MOST_VOICES } from './gates'
import { SPACES } from './spaces'
import {
  type BankAmbience,
  type BankBed,
  type BankLine,
  type BankMoment,
  type BankRoom,
  type BankSound,
  type BankSting,
  type GameBank,
} from './types'

/** What a bank can hold. */
const FIELDS = ['title', 'sounds', 'music', 'stings', 'ambience', 'rooms', 'lines', 'dials', 'mix']

const MOST_SOUNDS = 500
const MOST_MUSIC = 64
const MOST_LINES = 2000
/** Stings, ambiences, rooms, dials, and what happens now and then in one ambience. */
const MOST_OTHERS = 64
const MOST_BEDS = 16

/**
 * Reads a bank as it came from JSON and says everything that is wrong with
 * it. The answer holds whatever could be read all the same, for a game that
 * has to go on: whoever makes files from a bank asks `stops(issues)` first.
 * It is null where there is no bank at all, and where one holds more than a
 * bank can or a key no document may use.
 */
export function readBank(value: unknown): Checked<GameBank | null> {
  const first = new FieldReader()
  lookOver(value, first)
  if (value === undefined) {
    first.wrong('', 'is nothing, where a bank is meant, written as an object')
  }
  const map = first.stopped ? undefined : first.map(value, '', 'a bank')
  if (!map) return { value: null, issues: first.issues }

  const reader = new BankReader(namesIn(map.dials), namesIn(map.sounds))
  // There is one format, which a bake writes and which is read as well where somebody writes it.
  reader.only(unbaked(map, ['format']), '', FIELDS)
  if (map.format !== undefined && map.format !== 1 && map.format !== '1') {
    reader.wrong('format', `is ${shown(map.format)}, and banks are written in format 1`)
  }
  const bank: GameBank = {
    format: 1,
    title: reader.text(map.title, 'title', 'a title'),
    dials: reader.things(map.dials, 'dials', 'a dial', MOST_OTHERS, readDial),
    sounds: reader.things(map.sounds, 'sounds', 'a sound', MOST_SOUNDS, readSound),
    music: reader.things(map.music, 'music', 'a piece of music', MOST_MUSIC, readMusic),
    stings: reader.things(map.stings, 'stings', 'a sting', MOST_OTHERS, readSting),
    ambience: reader.things(map.ambience, 'ambience', 'an ambience', MOST_OTHERS, readAmbience),
    rooms: reader.things(map.rooms, 'rooms', 'a room', MOST_OTHERS, readRoom),
    lines: reader.things(map.lines, 'lines', 'a line', MOST_LINES, readLine),
    mix: readMix(map.mix, reader),
  }
  return { value: given(bank), issues: reader.issues }
}

/** One whose beginning could not be read begins at 0: other things go by it. */
const readDial: Read<number> = (value, path, reader) =>
  reader.number(value, path, { what: 'the value a dial begins with', least: 0, most: 1 }) ?? 0

/** One that is out of reach is wrong, and not brought in: who needs a lower one would ship what is too loud. */
const CEILING = { what: 'the highest true peak that comes out, in dBTP,', least: -6, most: -0.5 }

function readMix(value: unknown, reader: BankReader): GameBank['mix'] {
  const buses = ['music', 'ambience', 'effects', 'voice'] as const
  const map = reader.open(value, 'mix', 'a level for each group', [...buses, 'ceiling'])
  if (!map) return undefined
  const levels = buses.map((bus) => [bus, reader.level(map[bus], inside('mix', bus))])
  return given({
    ...(Object.fromEntries(levels) as GameBank['mix']),
    ceiling: reader.number(map.ceiling, inside('mix', 'ceiling'), CEILING),
  })
}

// --- Sounds -------------------------------------------------------------------------

const readSound: Read<BankSound> = (value, path, reader) => {
  const known = [...SOURCE, 'level', 'gap', 'voices', 'priority', 'placed', 'held']
  const map = reader.open(value, path, 'a sound', known, FILES)
  if (!map) return undefined
  const at = (key: string): string => inside(path, key)
  reader.needOne(map, path, ['sound'], 'files')
  const source = readSource(map, path, reader)
  const sound: BankSound = {
    ...source,
    level: reader.level(map.level, at('level')),
    gap: reader.number(map.gap, at('gap'), { what: 'a gap in seconds', least: 0, most: 3600 }),
    voices: reader.number(map.voices, at('voices'), {
      what: 'how many of it sound at once',
      least: 1,
      most: MOST_VOICES,
      whole: true,
      bring: true,
    }),
    priority: reader.number(map.priority, at('priority'), {
      what: 'a priority',
      least: 0,
      most: 10,
      bring: true,
    }),
    placed: reader.flag(map.placed, at('placed')),
    held: reader.flag(map.held, at('held')),
  }
  return canBeHeard(source.sound, source.files) ? given(sound) : undefined
}

const readSting: Read<BankSting> = (value, path, reader) => {
  const map = reader.open(value, path, 'a sting', [...SOURCE, 'piece', 'level', 'under'], FILES)
  if (!map) return undefined
  reader.needOne(map, path, ['sound', 'piece'], 'files')
  const source = readSource(map, path, reader)
  const piece = readWork(map.piece, inside(path, 'piece'), 'a piece or the name of one', reader)
  const sting: BankSting = {
    ...source,
    piece,
    level: reader.level(map.level, inside(path, 'level')),
    under: reader.number(map.under, inside(path, 'under'), {
      what: 'how far the music steps back in dB',
      least: 0,
      most: 60,
      bring: true,
    }),
  }
  return canBeHeard(source.sound, piece, source.files) ? given(sting) : undefined
}

const readLine: Read<BankLine> = (value, path, reader) => {
  const map = reader.open(value, path, 'a line', ['file', 'who', 'text', 'level'], FILES)
  if (!map) return undefined
  reader.needOne(map, path, ['file'], 'files')
  const line: BankLine = {
    file: readPath(map.file, inside(path, 'file'), reader),
    files: readFiles(map.files, inside(path, 'files'), reader),
    who: reader.text(map.who, inside(path, 'who'), 'the name of who says it'),
    text: reader.text(map.text, inside(path, 'text'), 'what is said', 2000),
    // A recording can be far quieter than a sound that was made.
    level: reader.level(map.level, inside(path, 'level'), { most: 40 }),
  }
  return canBeHeard(line.file, line.files) ? given(line) : undefined
}

// --- Where the game is --------------------------------------------------------------

const readAmbience: Read<BankAmbience> = (value, path, reader) => {
  const map = reader.open(value, path, 'an ambience', ['beds', 'now_and_then'])
  if (!map) return undefined
  const happening = inside(path, 'now_and_then')
  return given({
    beds: reader.things(map.beds, inside(path, 'beds'), 'a bed', MOST_BEDS, readBed),
    now_and_then: reader.things(map.now_and_then, happening, 'a sound', MOST_OTHERS, readMoment),
  })
}

const readBed: Read<BankBed> = (value, path, reader) => {
  const map = reader.open(value, path, 'a bed', [...SOURCE, 'level', 'dial'], FILES)
  if (!map) return undefined
  reader.needOne(map, path, ['sound'], 'files')
  const source = readSource(map, path, reader)
  const level = reader.level(map.level, inside(path, 'level'))
  const dial = reader.text(map.dial, inside(path, 'dial'), 'the name of a dial')
  const there = dial === undefined || reader.there(dial, inside(path, 'dial'), 'dial', reader.dials)
  // Without its dial it would always be heard in full. It is left out instead.
  if (!there || unread(map.dial, dial)) return undefined
  return canBeHeard(source.sound, source.files) ? given({ ...source, level, dial }) : undefined
}

const readMoment: Read<BankMoment> = (value, path, reader, name) => {
  const there = reader.there(name, path, 'sound', reader.sounds)
  const map = reader.open(value, path, 'how often it happens', ['every', 'when', 'level'])
  if (!map) return undefined
  reader.need(
    map.every,
    inside(path, 'every'),
    'the least and the most time from one to the next in seconds, as in [8, 30]',
  )
  const time = { what: 'the time from one to the next in seconds', least: 0.1, most: 3600 }
  const every = reader.span(map.every, inside(path, 'every'), time, '[8, 30]')
  const when = reader.when(map.when, inside(path, 'when'))
  const level = reader.level(map.level, inside(path, 'level'))
  if (!there || !every || unread(map.when, when)) return undefined
  return given({ every, when, level })
}

const readRoom: Read<BankRoom> = (value, path, reader) => {
  const map = reader.open(value, path, 'a room', ['space', 'wet', 'muffle'])
  if (!map) return undefined
  return given({
    space: readSpace(map.space, inside(path, 'space'), reader),
    wet: reader.level(map.wet, inside(path, 'wet')),
    muffle: reader.number(map.muffle, inside(path, 'muffle'), {
      what: 'how much its walls keep out',
      least: 0,
      most: 1,
    }),
  })
}

/**
 * What the generator of rooms can make, which brings what is outside to the
 * nearest end as well.
 */
const MEASURES = {
  decaySec: { what: 'how long a room rings in seconds', least: 0.1, most: 30, bring: true },
  predelaySec: { what: 'the silence before it in seconds', least: 0, most: 0.5, bring: true },
  attackSec: { what: 'how long it takes to swell in seconds', least: 0, most: 0.5, bring: true },
  brightHz: { what: 'the top end it starts with in Hz', least: 200, most: 20_000, bring: true },
  darkHz: { what: 'the top end it falls to in Hz', least: 100, most: 20_000, bring: true },
  lowCutHz: { what: 'the cut of its low end in Hz', least: 0, most: 1000, bring: true },
  seed: { what: 'a seed', least: 0, most: 0xffff_ffff, whole: true, bring: true },
  levelDb: { what: 'how loud it comes back in dB', least: -24, most: 12, bring: true },
  grain: { what: 'its roughness', least: 0, most: 1, bring: true },
  driveDb: { what: 'how hard it is pushed in dB', least: 0, most: 36, bring: true },
  driftCents: { what: 'how far it drifts in cents', least: 0, most: 50, bring: true },
  driftHz: { what: 'how fast it drifts in Hz', least: 0.05, most: 8, bring: true },
}

function readSpace(value: unknown, path: string, reader: BankReader): BankRoom['space'] {
  if (isMap(value)) {
    reader.only(value, path, Object.keys(MEASURES))
    return reader.numbers(value, path, MEASURES)
  }
  // The names of places are compared with it, so it is first held to the length of one.
  const name = typeof value === 'string' ? reader.text(value, path, 'the name of a place') : value
  return reader.word(name, path, 'a place', Object.keys(SPACES))
}
