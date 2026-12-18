// The tool a piece of music is made with. A whole document goes in, or a
// change to one that was made before, and a sound file, a picture and a report
// come out.

import { idOfText } from '../../library/entry'
import { listed } from '../names'
import { changePiece, checkPiece, MIX_PRESETS_SAID, type Piece, renderPiece } from '../piece'
import { outlinePiece, outlineText, reportPiece } from '../report'
import { quoted } from '../say'
import { soundFinder } from './finder'
import { type Craft, makeWith } from './make'
import { playedInPiece } from './played'
import { saidBefore } from './said-before'
import { type HeadlessTool } from './tool'

/** How much of the way the render is. The rest of it goes by while the piece is measured and drawn. */
const RENDERED = 0.9
const MEASURED = 0.97

const PIECES: Craft<Piece> = {
  kind: 'piece',
  field: 'piece',
  async read(written, host, from) {
    const { piece, document, issues } = await checkPiece(written, { finder: soundFinder(host) })
    return {
      ...{ thing: piece, document, recordings: piece?.parts.flatMap(knownBy) },
      issues,
      before: piece && document ? await saidBefore(piece, document, host, from) : [],
    }
  },
  change: changePiece,
  lacks(document) {
    const lacking = ['parts', 'sections'].filter((field) => document[field] === undefined)
    return lacking.length === 0 ? undefined : listed(lacking.map(quoted))
  },
  outline: (piece) => outlineText(outlinePiece(piece)),
  plays: playedInPiece,
  async make(piece, document, { workers, held }, { signal, onProgress }) {
    const rendered = await renderPiece(piece, {
      ...{ workers, held, signal },
      onProgress: ({ done, parts, of }) =>
        onProgress(RENDERED * done, parts < of ? `${parts} of ${of} parts are made` : 'mixing'),
    })
    onProgress(RENDERED, 'measuring')
    const { report, picture } = await reportPiece(rendered, document, { workers, signal })
    onProgress(MEASURED, 'drawing')
    return { audio: [rendered.audio], report, picture: await picture() }
  },
}

/**
 * What tells the recordings of a part from any others: their samples, and what
 * they are taken for. A loop is fitted by its tempo, its beats and its key, and
 * the person can put those right. The file of a kit says which of its drums end
 * others, and can come to say it later. What it is called is no part of it.
 */
function knownBy({ role, sound }: Piece['parts'][number]): string[] {
  const { content, drums, stops, plays } = sound
  if (content === undefined) return []
  const how = plays.kind === 'instrument' ? { ...plays, patch: plays.patch.instrument } : plays
  const ends = stops && [...stops].map(([note, { by, ...its }]) => [note, [...by], its])
  return [`${content} ${idOfText(JSON.stringify({ role, drums, ends, how }))}`]
}

export const makeMusic: HeadlessTool = {
  name: 'make_music',
  title: 'Make a piece of music',
  description: [
    'Makes a piece of music from a document, and answers with a WAV file, what was measured of it and what to change. Read music_guide first: it has the whole format, and how to write and mix well. A piece as short as one can be:',
    '{"title":"Harbour at six","tempo":84,"key":"D minor","parts":{"keys":{"sound":"felt-piano"},"bass":{"sound":"string-bass"}},"sections":{"A":{"bars":4,"chords":"Dm9 | Bbmaj7 | F6 | C6","play":{"keys":"D4:1 F4:.5 A4:.5 C5:2 | D5:1.5 C5:.5 A4:2 | [F4 A4 D5]:4 | r:1 G4:1 A4:2","bass":{"follow":"bass"}}}},"form":"A A"}',
    'A part can play a recording too, such as a loop of drums or a phrase that someone played. {"hold":true} lets it run, fitted to the tempo and the key of the piece, and {"cut":"0-4 2-4 6-4"} plays pieces of it by their beats, in any order, the last of these backwards.',
    `"mix":{"preset":"…"} finishes the whole with a ready chain for its kind of music: ${MIX_PRESETS_SAID}.`,
    'All that is made stays, as versions of its title. The next version comes of a change to one, which names only what is different, and null takes a thing away:',
    '{"from":"harbour-at-six@1","change":{"parts":{"bass":{"level":-3}}}}',
    'Only what changed is rendered again. A piece with mistakes is not made: all of them are told at once, and it is kept as a draft, so that a change puts it right. A long piece can take longer than a call waits. Then the answer says how far it is, and {"from":"harbour-at-six"} waits for the rest.',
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
        description: 'Tells what is wrong with it and what it comes to, and makes nothing.',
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
