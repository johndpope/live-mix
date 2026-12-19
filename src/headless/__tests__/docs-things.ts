// What the tables of fields on the pages of pieces and of sound recipes are
// about: for each, a small document with nothing wrong in it, the place in it
// where these fields stand, and what a table cannot say of them.

import { type JsonObject, type JsonValue } from '../../core/json'
import { checkPiece } from '../piece'
import { timelineOf } from '../piece/clock'
import { perform } from '../piece/perform'
import { KINDS, readRecipe, renderSound } from '../sound'
import { makeSound } from '../tools/make-sound'
import { callTool } from '../tools/tool'
import { type Thing, type Tried, type Way } from './docs-fields'
import { exampleJson } from './docs-pages'
import { finderOf, recording } from './piece-support'
import { hostOf } from './tools-support'

// --- Pieces -------------------------------------------------------------------------

/** Two bars of drums at the tempo of the piece here, and a recording that has no beat. */
export const SOUNDS = [
  recording('break', { seconds: 4, loop: { beats: 8, seconds: 4, tempo: 120, hits: true } }),
  recording('door', { seconds: 6 }),
] as const

/** `document` with something else at a place in it. */
export const put = (
  document: JsonObject,
  [key, ...rest]: readonly string[],
  value: JsonValue,
): JsonObject => ({
  ...document,
  [key]: rest.length === 0 ? value : put((document[key] ?? {}) as JsonObject, rest, value),
})

/** A piece of one bar that has everything a field can name. */
export const PIECE: JsonObject = {
  ...{ title: 'A test', tempo: 120, key: 'C major' },
  parts: {
    ...{ keys: { sound: 'felt-piano' }, bass: { sound: 'string-bass' } },
    ...{ drums: { sound: 'club-kit' }, break: { sound: 'break' }, door: { sound: 'door' } },
  },
  ...{ spaces: { room: { device: 'hall-reverb' } }, groups: { band: {} } },
  motifs: { call: 'C4:1 E4 G4 r' },
  sections: {
    A: { bars: 1, chords: 'C9', play: { keys: 'C4:1 D4 E4' } },
    B: { bars: 1, play: { bass: 'C2:4' } },
  },
}

/** All that a piece comes to before a sample of it is made. */
export async function readPiece(document: JsonObject): Promise<Tried> {
  const { piece, issues } = await checkPiece(document, { finder: finderOf(...SOUNDS) })
  const made = (): Promise<string | undefined> => {
    if (!piece) return Promise.resolve(undefined)
    // What its sections were told to play is in what is played, whichever way it was said.
    const form = piece.form.map((section) => ({ ...section, lines: undefined }))
    const played = perform(piece, timelineOf(piece))
    return Promise.resolve(
      JSON.stringify([{ ...piece, form }, played], (_, value: unknown) =>
        value instanceof Map ? [...(value as Map<string, unknown>)] : value,
      ),
    )
  }
  return { issues, made }
}

/** Fields that stand at a place in the piece. */
const inPiece = (
  at: readonly string[],
  fields: JsonObject,
  ways: Readonly<Record<string, Way>> = {},
): Thing => ({ within: (its) => put(PIECE, at, its), fields, ways, read: readPiece })

/** One of the ways to play the bar. A `hold` of 12 and more is a note. */
const inPlay = (
  part: string,
  fields: JsonObject,
  ways: Readonly<Record<string, Way>> = {},
): Thing => inPiece(['sections', 'A', 'play', part], fields, { hold: { past: [0, 11] }, ...ways })

const effects = { one: 'tape' }

/** What each table of fields on the page of pieces is about. */
export const OF_A_PIECE: Readonly<Record<string, Thing>> = {
  piece: {
    ...{ within: (fields) => fields, read: readPiece },
    fields: {
      parts: { keys: 'felt-piano' },
      sections: { A: { bars: 1, play: { keys: 'C4:1 D4 E4' } } },
    },
    ways: {
      ...{ title: { other: 'A test' }, meter: { other: '8/4' }, format: { wrong: 2 } },
      ...{ parts: { one: 'felt-piano' }, motifs: { one: 'C4:1' }, sections: { one: { bars: 1 } } },
      ...{ spaces: { one: 'hall-reverb' }, groups: { one: {} }, form: { one: 'A' } },
    },
  },
  part: inPiece(
    ['parts', 'keys'],
    { sound: 'felt-piano' },
    {
      effects,
      params: { wrong: { felt: 9999 } },
      send: { as: (level) => ({ room: level }), wrong: { hall: -12 } },
    },
  ),
  feel: inPiece(['feel'], {}),
  pedal: inPiece(['parts', 'keys', 'pedal'], { change: 'chords' }),
  duck: inPiece(['parts', 'bass', 'duck'], { by: 'drums' }),
  effect: {
    within: (effect) => put(PIECE, ['parts', 'keys', 'effects'], [effect]),
    fields: { device: 'tape' },
    ways: { params: { wrong: { drive: 9999 } } },
    read: readPiece,
  },
  space: inPiece(
    ['spaces', 'room'],
    { device: 'hall-reverb' },
    { effects, params: { wrong: { mix: 9999 } } },
  ),
  group: inPiece(['groups', 'band'], {}, { effects }),
  section: inPiece(
    ['sections', 'A'],
    { bars: 1, chords: 'C9', play: { keys: 'C4:1 D4 E4' } },
    { pickup: { ends: [0, 4] } },
  ),
  notes: inPlay('keys', { notes: 'C4:1 D4 E4' }),
  steps: inPlay('keys', { steps: { C4: 'x...' } }, { step: { other: 0.5 } }),
  follow: inPlay(
    'keys',
    { follow: 'chords' },
    {
      ...{ step: { beside: { rhythm: 'x...' }, other: 0.5 }, order: { beside: { follow: 'arp' } } },
      ...{ spread: { beside: { follow: 'strum' } }, line: { beside: { follow: 'bass' } } },
    },
  ),
  motif: inPlay(
    'keys',
    { motif: 'call' },
    {
      ...{ at: { one: 0, other: 2 }, up: { other: 1 }, semitones: { other: 1 } },
      stretch: { other: 0.5 },
    },
  ),
  hold: inPiece(['sections', 'A', 'play', 'keys'], { hold: 'C3' }, { hold: { one: 'C3' } }),
  cut: inPlay('break', { cut: '0-4' }, { at: { one: 0 } }),
  moves: {
    ...{ fields: {}, read: readPiece, free: true },
    within: (moves) =>
      put(
        exampleJson('examples/pieces/kettle-on-the-stove.json'),
        ['sections', 'B', 'moves'],
        moves,
      ),
  },
  lfo: {
    ...inPiece(
      ['sections', 'A', 'moves', 'keys.level'],
      { lfo: 'sine', every: 2, from: -6, to: 0 },
      {
        lfo: { wrong: 'zzzz' },
        // At 120 beats a minute thirty of the shortest go into a second. None of no length is a round.
        every: { ends: [0.066667, 4096], past: [0.001, 1e6] },
        hz: { beside: { every: null }, past: [1e-6, 1e6] },
        ...{ from: { ends: [-80, 12] }, to: { ends: [-80, 12] } },
        curve: { beside: { from: [-12, -6] }, other: 'ease' },
      },
    ),
    elsewhere: ['values'],
  },
  mix: inPiece(['mix'], {}, { effects }),
}

// --- Sound recipes ------------------------------------------------------------------

/** All that a recipe comes to. The second one of it is made, so that what sets several apart is heard as well. */
function readSound(document: JsonObject): Promise<Tried> {
  const { value, issues } = readRecipe(document)
  const made = async (): Promise<string | undefined> => {
    if (!value) return undefined
    const { channels } = await renderSound(value, { variation: 1, sampleRate: 8000, sliceMs: 0 })
    const { text } = await callTool(makeSound, { sound: document, check: true }, hostOf())
    return [...channels.map((side) => side.join()), text].join('\n')
  }
  return Promise.resolve({ issues, made })
}

const KNOCK: JsonObject = { kind: 'struck' }
export const RECIPE: JsonObject = { title: 'A test', seconds: 0.5, layers: { knock: KNOCK } }
/** It comes in and goes out over as long. */
const fade: Way = { as: (sec) => [sec, sec] }

const inRecipe = (
  at: readonly string[],
  fields: JsonObject,
  more: Pick<Thing, 'ways' | 'elsewhere'> = {},
): Thing => ({ within: (its) => put(RECIPE, at, its), fields, read: readSound, ...more })

/** What each table of fields on the page of recipes is about. */
export const OF_A_RECIPE: Readonly<Record<string, Thing>> = {
  recipe: {
    ...{ within: (fields) => fields, fields: RECIPE, read: readSound },
    ways: { tags: { wrong: true }, layers: { one: KNOCK }, effects, fade, format: { wrong: 2 } },
  },
  layer: inRecipe(['layers', 'knock'], KNOCK, {
    ways: { at: { other: 0.1 }, fade, effects },
    elsewhere: Object.keys(KINDS.struck.handles),
  }),
  repeat: inRecipe(['layers', 'knock', 'repeat'], { every: 0.1, times: 3 }),
  place: inRecipe(
    ['space'],
    { name: 'hall' },
    {
      ways: {
        // One with no name is a room that rings for so long.
        name: { beside: { decaySec: 2 } },
        // A number under 0 is one in dB.
        wet: { past: [2, 3] },
      },
    },
  ),
}
