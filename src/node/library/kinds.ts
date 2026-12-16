// What a file is by how its name ends. Some of what lies among a person's sounds
// is read here, some belongs to one other program alone, and whoever has a
// thousand files of that program is told what they are.

import { INSTRUMENT_FILES, type InstrumentFileKind } from '../../library/instrument-host'
import { type Decoder, type FfmpegFormat } from './ffmpeg'

/** The endings of sounds that another program has to unpack, and what each of them holds. */
const PACKED = { mp3: 'mp3', aac: 'aac', ogg: 'ogg', oga: 'ogg', opus: 'ogg', m4a: 'm4a' } as const

const ENDINGS = {
  /** A CAF file can also have its samples packed. Which it is shows when it is opened. */
  sound: 'wav wave bwf aif aiff aifc flac caf',
  packed: Object.keys(PACKED).join(' '),
  kontakt: 'nki nkm nkb nkc nkr nkx nks ncw nicnt nksn nkp',
  rex: 'rx2 rex rcy',
  pack: 'alp',
  soundfont: 'sf2 sf3',
  /** Live keeps one beside each sample that it has shown, for the picture of it. Nobody misses them. */
  silent: 'asd',
} as const

/** What is made of a file. */
export type FileKind = keyof typeof ENDINGS | 'instrument' | 'other'

const KINDS = new Map<string, FileKind>([
  ...Object.keys(INSTRUMENT_FILES).map((ending) => [ending, 'instrument'] as const),
  ...Object.entries(ENDINGS).flatMap(([kind, endings]) =>
    endings.split(' ').map((ending) => [ending, kind as keyof typeof ENDINGS] as const),
  ),
])

const FORMATS = new Map<string, FfmpegFormat>([...Object.entries(PACKED), ['caf', 'caf']])

/** How the name of a file ends, in small letters. Undefined for one that is all name. */
const endingOf = (path: string): string | undefined =>
  /[^\\/]\.([^.\\/]+)$/.exec(path)?.[1].toLowerCase()

/** What a file is, by its name. */
export const kindOf = (path: string): FileKind => KINDS.get(endingOf(path) ?? '') ?? 'other'

/** The kind of an instrument's file by how its name ends, or undefined for any other file. */
export function instrumentKind(path: string): InstrumentFileKind | undefined {
  const ending = endingOf(path)
  return kindOf(path) === 'instrument' ? (ending as InstrumentFileKind) : undefined
}

/** The kinds that belong to another program. Files of these are never opened. */
const FOREIGN: readonly FileKind[] = ['kontakt', 'rex', 'pack', 'soundfont']

/** Whether a file is opened to see what is in it. By its name it may be another program's, or need one that is not there. */
export function isReadHere(path: string, decoder: Decoder | null): boolean {
  const kind = kindOf(path)
  return kind === 'packed' ? canUnpack(decoder, path) : !FOREIGN.includes(kind)
}

/**
 * Whether a file that has to be unpacked elsewhere can be, as far as its name
 * tells what is in it.
 */
export function canUnpack(decoder: Decoder | null, path: string): boolean {
  const format = FORMATS.get(endingOf(path) ?? '')
  return decoder !== null && (format === undefined || decoder.reads.has(format))
}
