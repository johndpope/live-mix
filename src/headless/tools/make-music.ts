// The tool a piece of music is made with. A whole document goes in, or a
// change to one that was made before, and a sound file, a MIDI file, a picture
// and a report come out.

import { type JsonObject } from '../../core/json'
import { idOfText } from '../../library/entry'
import { listed } from '../names'
import { changePiece, checkPiece, MIX_PRESETS_SAID, type Piece, renderPiece } from '../piece'
import { hasOneVoice } from '../piece/one-voice'
import { outlinePiece, outlineText, reportPiece } from '../report'
import { beforeLines, harmonyBefore, worstBefore } from '../report/harmony-before'
import { mendLines } from '../report/mend-words'
import { outlineWithPlaces, unmeasured } from '../report/outline'
import { type SaidBefore } from '../report/score'
import { quoted } from '../say'
import { midiOf, type PieceRead, readPiece } from '../sheet'
import { drumsThatStop } from './drums-stop'
import { soundFinder } from './finder'
import { LEAST_PIECE, ofTheGuide } from './guide-example'
import { toldOfNext } from './heard-next'
import { type ToolHost } from './host'
import { type Craft, makeWith } from './make'
import { onlyLetRun } from './only-let-run'
import { playedInPiece } from './played'
import { saidBefore } from './said-before'
import { olderSaid } from './say-folders'
import { unevenIn } from './say-uneven'
import { type HeadlessTool } from './tool'

/** How much of the way the render is. The rest of it goes by while the piece is measured and drawn. */
const RENDERED = 0.9
const MEASURED = 0.97

/** What a piece has in it, with what they said of that before, and which part leads on keys that are not equally loud. */
const outlineSaid = (piece: Piece, outline = outlinePiece(piece), said?: SaidBefore): string =>
  [outlineText(outline, said), ...unevenIn(piece)].join('\n')

const PIECES: Craft<Piece> = {
  kind: 'piece',
  field: 'piece',
  async read(written, host, from) {
    const { piece, document, issues } = await checkPiece(written, { finder: soundFinder(host) })
    const plays = new Map(
      piece?.parts.flatMap((part) => knownBy(part).map((its) => [part.name, its] as const)),
    )
    return {
      ...{ thing: piece, document, recordings: [...plays.values()], plays },
      issues,
      before: async (shown, isMade) => {
        if (!piece || !document) return []
        const its = { from: shown?.name ?? from, shown, isMade }
        const said = await saidBefore(piece, document, host, its)
        return [...said, ...olderPlayed(piece, host)]
      },
    }
  },
  change: changePiece,
  lacks(document) {
    const lacking = ['parts', 'sections'].filter((field) => document[field] === undefined)
    return lacking.length === 0 ? undefined : listed(lacking.map(quoted))
  },
  outline: (piece) => outlineSaid(piece),
  plays: playedInPiece,
  async before(piece, document, host, { signal }, looked) {
    const { workers, held } = host
    const read = await readPiece(piece, { workers, held, signal })
    const { sheet } = read
    const before = await harmonyBefore(piece, document, sheet, { workers, held, signal })
    const outline = outlineWithPlaces(piece, before)
    const said = await toldOfNext(unmeasured(outline, before.problems), host, looked)
    const { isOfTheGuide, runs, stop, toMend } = await toMendIn(piece, document, read, host)
    const wrong = [
      ...(before.problems.length > 0 ? ['not all of its notes go together'] : []),
      ...(isOfTheGuide ? ['its notes are those of an example'] : []),
      ...(runs ? ['a take of single notes in it plays no tune yet'] : []),
      ...(stop ? ['its drums stop before the half of it'] : []),
    ]
    const its = beforeLines(before, said)
    const after = its.filter((line) => /^\d+\. /.test(line)).length
    return {
      ...{
        lines: [...its, ...mendLines(toMend, { after })],
        outline: outlineSaid(piece, outline, said),
      },
      ...(wrong.length > 0 && { wrong: wrong.join(', and ') }),
    }
  },
  async make(piece, document, host, { signal, onProgress }) {
    const { workers, held } = host
    // What it plays is known before anything of it is rendered, and whether that goes together.
    const read = await readPiece(piece, { workers, held, signal })
    const { sheet } = read
    const before = await harmonyBefore(piece, document, sheet, { workers, held, signal })
    const { problems } = before
    const its = problems.length > 0 && unmeasured(outlineWithPlaces(piece, before), problems)
    const worst = its ? worstBefore(before, await toldOfNext(its, host)) : undefined
    const says = (done: number, said: string): void =>
      onProgress(done, worst === undefined ? said : `${said}. ${worst}`)
    const rendered = await renderPiece(piece, {
      ...{ workers, held, signal },
      onProgress: ({ done, parts, of }) =>
        says(RENDERED * done, parts < of ? `${parts} of ${of} parts are made` : 'mixing'),
    })
    says(RENDERED, 'measuring')
    const { report, picture } = await reportPiece(rendered, document, { workers, signal })
    says(MEASURED, 'drawing')
    return {
      ...{ audio: [rendered.audio], report, picture: await picture() },
      midi: midiOf(sheet),
      toMend: (await toMendIn(piece, document, read, host)).toMend,
    }
  },
}

/** What there is to put right in a piece that nobody measures, and which of it there is. */
async function toMendIn(piece: Piece, document: JsonObject, read: PieceRead, host: ToolHost) {
  const example = ofTheGuide(document)
  const runs = onlyLetRun(read, host.library)
  const stop = await drumsThatStop(piece, document, soundFinder(host))
  return {
    isOfTheGuide: example.length > 0,
    ...{ runs: runs.length > 0, stop: stop.length > 0 },
    toMend: [...example, ...runs, ...stop],
  }
}

/**
 * What tells the recordings of a part from any others: their samples, and what
 * they are taken for. A loop is fitted by its tempo, its beats and its key, and
 * the person can put those right. The file of a kit says which of its drums end
 * others, and can come to say it later. What it is called is no part of it, but for
 * whether one player plays it: where one does, no two of its notes sound together.
 */
function knownBy(part: Piece['parts'][number]): string[] {
  const { content, drums, stops, plays } = part.sound
  if (content === undefined) return []
  const how = plays.kind === 'instrument' ? { ...plays, patch: plays.patch.instrument } : plays
  const ends = stops && [...stops].map(([note, { by, ...its }]) => [note, [...by], its])
  // Said only where it is so: any other part is known by what it was known by before.
  const oneVoice = hasOneVoice({ part }) || undefined
  return [`${content} ${idOfText(JSON.stringify({ role: part.role, drums, ends, how, oneVoice }))}`]
}

/**
 * That an older version has read a folder that a piece plays a sound of, once. The
 * tempo, the beats and the key that a recording is fitted by are as that one heard them.
 */
function olderPlayed({ parts }: Piece, { library }: Pick<ToolHost, 'library'>): string[] {
  const places = parts.flatMap(({ sound }) => library?.get(sound.id)?.places ?? [])
  const folders = new Set(places.map(({ folder }) => folder))
  return olderSaid(library?.newlyOlder?.(folders) ?? [])
}

export const makeMusic: HeadlessTool = {
  name: 'make_music',
  title: 'Make a piece of music',
  description: [
    'Makes a piece of music from a document, and answers with a WAV file, a MIDI file, what was measured of it and what to change. Read music_guide first: it has the whole format, and how to write and mix well. A piece as short as one can be:',
    LEAST_PIECE,
    'A part can play a recording too, a loop of drums or a phrase that someone played. {"hold":true} lets it run, fitted to the tempo and the key of the piece, and {"cut":"0-4 2-4 6-4"} plays pieces of it by their beats, in any order, the last one backwards.',
    `"mix":{"preset":"…"} finishes the whole with a ready chain for its kind of music: ${MIX_PRESETS_SAID}.`,
    'All that is made stays, as versions of its title. The next version comes of a change to one, which names only what is different, and null takes a thing away:',
    '{"from":"harbour-at-six@1","change":{"parts":{"bass":{"level":-3}}}}',
    'Only what changed is rendered again. Where a piece takes longer than a call waits, the answer says how far it is, and {"from":"harbour-at-six@draft"} waits for the rest.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      piece: {
        type: 'object',
        description:
          'A whole new piece, in the format of music_guide: at the least {"title": "…", "parts": {…}, "sections": {…}}.',
      },
      from: {
        type: 'string',
        description:
          'One that was made before: harbour-at-six@2 is its second version, harbour-at-six the newest, and harbour-at-six@draft one that was not made.',
      },
      change: {
        type: 'object',
        description: 'What is different from the one in "from", written as a piece is.',
      },
      check: {
        type: 'boolean',
        description:
          'Tells what is wrong with it, which of its notes rub and what it comes to, and makes nothing.',
      },
      picture: {
        type: 'boolean',
        description: 'Shows its picture, which is always kept.',
      },
      stop: { type: 'boolean', description: 'Ends the making of the one in "from".' },
      profile: {
        type: 'string',
        description:
          'What it is read beside, with each version after it, in place of an even mix: recordings, by their name in make_profile, which lists them with {}. "none" ends that.',
      },
    },
    additionalProperties: false,
  },
  reach: 'open',
  run: (args, host, run) => makeWith(PIECES, args, host, run),
}
