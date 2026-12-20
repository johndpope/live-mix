// The tool that reads what a sound plays: a piece that was made, a sound of
// the library or a file. It answers with the notes, for a model that cannot
// hear them, and with a MIDI file of the same, for a person to open in the
// program they write music with. It makes no sound, and what it writes is that
// file alone.

import { type JsonObject } from '../../core/json'
import { type Playing, playingText } from '../../library/playing'
import { issueLine } from '../issues'
import { listed, nearestNames } from '../names'
import { checkPiece } from '../piece'
import { noteOf } from '../piece/shelf'
import { quoted } from '../say'
import {
  midiOf,
  type RecordingAsked,
  type Sheet,
  sheetOf,
  sheetOfRecording,
  sheetText,
} from '../sheet'
import { laidSaid } from '../sheet/chords-said'
import { cymbalSaid, playsCymbal } from '../sheet/cymbals'
import { struckSaid } from '../sheet/keys-said'
import { isAtOnce } from '../sheet/strikes'
import { apartSaid } from './as-instrument'
import { soundFinder } from './finder'
import { type ToolHost } from './host'
import { saidWhole } from './memory-works'
import { audioNamed, type NamedAudio } from './named-audio'
import { type HeadlessTool, refused, type ToolAnswer, type ToolRun } from './tool'
import { whyUnmeasured } from './unmeasured'
import { type KeptWork, readWorkName } from './works'

interface Asked {
  readonly of: string
  readonly part?: string
  readonly section?: string
}

/** The most that is told of a recording, in characters. */
const MOST = 8000

async function readNamed(asked: Asked, host: ToolHost, run: ToolRun): Promise<ToolAnswer> {
  const named = await audioNamed(asked.of, host)
  if ('wrong' in named) return refused(saidWhole(named))
  // Its notes would tell what is wrong in a blind reel, as its figures would.
  const wrong = whyUnmeasured(named.work)
  if (wrong !== undefined) return refused(wrong)
  run.onProgress?.(0, 'reading')
  if (named.work?.kind === 'piece') return ofPiece(named, named.work, asked, host, run)
  if (asked.part !== undefined || asked.section !== undefined) {
    return refused(`"part" and "section" are of a piece, and ${named.id} is ${named.what}.`)
  }
  return ofRecording(named, host, run)
}

/** Every part of a piece as its document has it, or those that are asked for. Nothing of it is rendered. */
async function ofPiece(
  named: NamedAudio,
  { name, document, files }: KeptWork,
  { part, section }: Asked,
  host: ToolHost,
  { signal }: ToolRun,
): Promise<ToolAnswer> {
  const { piece, issues } = await checkPiece(document, { finder: soundFinder(host) })
  if (piece === null) {
    const wrong = issues.filter(({ kind }) => kind === 'wrong')
    return refused(
      [
        `What ${name} plays cannot be read, since something in it is not as it was:`,
        ...wrong.map((issue) => `- ${issueLine(issue)}`),
      ].join('\n'),
    )
  }
  const names = (all: readonly { readonly name: string }[]) => all.map((each) => each.name)
  const lacks = [
    ...lacking('part', part, names(piece.parts)),
    ...lacking('section', section, names(piece.form)),
  ]
  if (lacks.length > 0) return refused(lacks.map((each) => `${name} ${each}`).join('\n'))

  const sheet = await sheetOf(piece, { workers: host.workers, held: host.held, signal })
  // One from before there were such files gets its own among those of recordings.
  const midi = files?.midi ?? (await host.works.keepNotes?.(name, midiOf(sheet)))
  return answered(named, { midi, sheet, told: [sheetText(sheet, { part, section })] })
}

/** What is said of a name that a piece does not have, or nothing. */
function lacking(what: string, asked: string | undefined, all: readonly string[]): string[] {
  if (asked === undefined || all.includes(asked)) return []
  const near = nearestNames(asked, all)
  const rather =
    near.length > 0 ? `Nearest: ${near.join(', ')}` : `It has ${listed([...new Set(all)])}`
  return [`has no ${what} ${quoted(asked)}. ${rather}.`]
}

/** What one recording plays, from its start to its end. */
async function ofRecording(
  named: NamedAudio,
  host: ToolHost,
  { signal }: ToolRun,
): Promise<ToolAnswer> {
  const { id, title } = named
  const asked = { id, title, audio: await named.read(), ...(await playedBy(id, host)) }
  const { sheet, playing, grid } = await sheetOfRecording(asked, { workers: host.workers, signal })
  // Two versions of a sound have one title, and their notes are not the same.
  const called = readWorkName(id).version === undefined ? title : id
  const midi =
    playing.kind === 'nothing' ? undefined : await host.works.keepNotes?.(called, midiOf(sheet))
  const [part] = sheet.parts
  const its = host.library?.get(id)
  const isOneStroke = part.struck?.some(isAtOnce) === true && playing.chords.length === 0
  // That a cymbal has no note is said of it once, and not with how sure it is that nothing was read.
  const hasNothing = part.cymbal !== undefined && playing.kind === 'nothing'
  const read = isOneStroke ? onceSaid(playing) : playingText(playing, grid, { most: MOST })
  return answered(named, {
    ...{ midi, sheet },
    told: [
      hasNothing ? '' : read,
      laidSaid(part),
      cymbalSaid(part),
      struckSaid(part, { isAlone: true }),
      its?.type === 'sound' ? apartSaid(its, playing, grid !== undefined) : '',
      midi !== undefined && !grid
        ? 'No beat is known of it, so a beat of the MIDI file is a second.'
        : '',
    ],
  })
}

/** How long several notes sound that are struck at once and are no chord with a name. Which they are is said of the key. */
function onceSaid({ notes, sure }: Playing): string {
  const begins = notes.map(({ atSec }) => atSec)
  const seconds = Math.max(...notes.map(({ endSec }) => endSec)) - Math.min(...begins)
  return `One stroke, heard for ${seconds.toFixed(1)} s, ${Math.round(100 * sure)} percent sure.`
}

/** How a recording goes round, or the key it is struck by, as a part of a piece would play it. */
async function playedBy(
  id: string,
  host: ToolHost,
): Promise<Pick<RecordingAsked, 'loop' | 'note' | 'isCymbal'>> {
  const found = await soundFinder(host).find(id)
  if ('wrong' in found) return {}
  const { plays } = found.sound
  const isCymbal = playsCymbal({ role: found.sound.role, sound: found.sound })
  if (plays.kind === 'recording' && plays.loop) return { loop: plays.loop, isCymbal }
  if (isCymbal) return { isCymbal }
  // One that can be held is an instrument to a piece, which does not say its note.
  const entry = host.library?.get(id)
  const note =
    plays.kind === 'recording' ? plays.note : entry?.type === 'sound' ? noteOf(entry) : null
  return note === null ? {} : { note }
}

interface Read {
  /** Where the MIDI file is. Absent where none was written. */
  readonly midi: string | undefined
  readonly sheet: Sheet
  readonly told: readonly string[]
}

const answered = (
  { id, title, what, said }: NamedAudio,
  { midi, sheet, told }: Read,
): ToolAnswer => ({
  text: [
    `This is ${id} (${quoted(title)}), ${what}.`,
    ...(midi === undefined ? [] : [`midi: ${midi}`]),
    ...(said === undefined ? [] : [`${said}.`]),
    '',
    ...told.filter((each) => each !== ''),
  ].join('\n'),
  data: {
    ...{ name: id, ...(midi !== undefined && { files: { midi } }) },
    sheet: sheet as unknown as JsonObject,
  },
})

export const readNotes: HeadlessTool = {
  name: 'read_notes',
  title: 'Read the notes of a sound',
  description: [
    'Reads what a sound plays: its notes, chords and drum strokes by bars and beats, how sure that is, and a MIDI file of the same. "of" is a piece, a sound of the library, or a file:',
    '{"of":"harbour-at-six@2","part":"strings","section":"B"}',
    '{"of":"~/Music/cello loop 100 bpm.wav"}',
    'Of a piece it tells every part as it sounds, one under the other in the notation of a piece, which music_guide explains: what is written, and what was read in each recording, cut, stretched and moved as the piece has it. So it shows whether they fit together. What was read can be wrong.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      of: {
        type: 'string',
        description:
          'harbour-at-six@2, or harbour-at-six for the newest, a sound of the library by its id or its whole name, or a file by its place.',
      },
      part: {
        type: 'string',
        description: 'One part of a piece, with all of its notes.',
      },
      section: { type: 'string', description: 'One section of a piece.' },
    },
    required: ['of'],
    additionalProperties: false,
  },
  reach: 'open',
  run: (args, host, run) => readNamed(args as unknown as Asked, host, run),
}
