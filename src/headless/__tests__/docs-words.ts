// The tables of words, of signs and of numbers on the pages of pieces and of
// sound recipes, each held to what the code has: which there are, what each of
// them is read as, and what a wrong value is told.

import { expect } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { applyChange } from '../change'
import { issueLine, type TextIssue } from '../issues'
import {
  DYNAMICS,
  pitchName,
  readChord,
  readChords,
  readKey,
  readNotes,
  readPhrase,
  readPitch,
  readPitchClass,
  readRhythm,
  SCALES,
} from '../music'
import { changePiece, MIX_PRESETS, ROLES } from '../piece'
import { drumNamed, kitDrums } from '../piece/drums'
import { CURVES, WAVES } from '../piece/format'
import { insideOf, placeOf, roleNamed } from '../piece/roles'
import { STOCK_DEVICES } from '../piece/sounds'
import { KIND_NAMES, KINDS, readRecipe, RECIPES, SOUND_EFFECT_FAMILIES } from '../sound'
import { takeHandles } from '../sound/handles'
import { type Handle } from '../sound/kinds/kind'
import { USUAL_WET } from '../sound/place'
import { numberOf } from './docs-fields'
import { codeIn, exampleJson, type PageTable, valueOf } from './docs-pages'
import { PIECE, put, readPiece, RECIPE } from './docs-things'
import { bowed, pieceOf } from './piece-support'

/** Holds one table to the code. */
export type Check = (table: PageTable) => Promise<void> | void

/** Holds a table of limits: of each thing it takes as many as the table says, and no more. */
const limits =
  (takes: Readonly<Record<string, (count: number) => Promise<boolean> | boolean>>): Check =>
  async ({ rows }) => {
    expect(rows.map(([what]) => what)).toEqual(Object.keys(takes))
    for (const [what, most] of rows) {
      const count = numberOf(most)
      expect([await takes[what](count), await takes[what](count + 1)], what).toEqual([true, false])
    }
  }

const BAR = { beatsPerBar: 4, bars: 1 }

/** The words of a cell that has several. */
const wordsIn = (cell: string): string[] => (cell === '' ? [] : cell.split(', '))
/** The one thing that stands in a cell as code. */
const code = (cell: string): string => codeIn(cell)[0]
/** Notes with no octave, as pitch classes: `C E G`. */
const classesOf = (cell: string): (number | undefined)[] => cell.split(' ').map(readPitchClass)
/** The notes of a chord on C, in the order of the chord and in one octave. */
const classesIn = (chord: string): number[] | undefined =>
  readChord(chord)?.tones.map((tone) => tone % 12)

const wrongIn = (issues: readonly TextIssue[]): string[] =>
  issues.filter(({ kind }) => kind === 'wrong').map((issue) => issueLine({ path: '', ...issue }))

const kettle = exampleJson('examples/pieces/kettle-on-the-stove.json')

// --- Pieces -------------------------------------------------------------------------

/** The table of tries of a page: each thing in code in the first cell is written at `at` of `document`. */
const inPiece =
  (document: JsonObject, at: readonly string[]): Check =>
  async ({ rows }) => {
    for (const [written] of rows) {
      const { issues } = await readPiece(put(document, at, valueOf(code(written))))
      expect(wrongIn(issues), written).toEqual([])
    }
  }

/** Two bars in which nothing plays yet. */
const TWO_BARS = put(PIECE, ['sections', 'A'], { bars: 2, chords: 'C | G7' })

/** Whether nothing is wrong with a piece. */
const isPiece = async (document: JsonObject): Promise<boolean> =>
  wrongIn((await readPiece(document)).issues).length === 0

/** Whether nothing is wrong with a text of notes. */
const isPhrase = (text: string): boolean =>
  wrongIn(readPhrase(text, BAR.beatsPerBar).issues).length === 0

/** Whether everything there is to say is told, and not how many more there are. */
const isAllTold = (issues: readonly TextIssue[]): boolean =>
  !issues.some(({ message }) => /^and \d+ more/.test(message))

/** A piece of so many minutes, in which each of its parts plays all the time. */
function lasting(minutes: number, parts: number): JsonObject {
  const each = (value: string): JsonObject =>
    Object.fromEntries(Array.from({ length: parts }, (_, i) => [`part ${i}`, value]))
  const half = { bars: Math.round(30 * minutes), play: each('C4:1') }
  const how = { tempo: 240, feel: { loose: 0 }, form: 'half*2' }
  return { ...how, parts: each('felt-piano'), sections: { half } }
}

const several = (count: number, value: JsonValue): JsonValue[] =>
  Array.from({ length: count }, () => value)

/** What a table has of texts of music, each with what it is told. */
const toldOf =
  (read: (text: string) => { readonly issues: readonly TextIssue[] }): Check =>
  ({ rows }) => {
    for (const [written, told] of rows) {
      const lines = read(code(written)).issues.map((issue) => issueLine({ path: '', ...issue }))
      expect(lines, written).toEqual([code(told)])
    }
  }

/** Every table of `docs/pieces.md` but those of fields. */
export const WORDS_OF_A_PIECE: Readonly<Record<string, Check>> = {
  'table: roles': ({ rows }) => {
    const places = ROLES.map((role) => {
      const inside = insideOf(role) === 0 ? '' : `, ${-insideOf(role)} under the kick`
      return [role, `${-placeOf(role)}${inside}`]
    })
    expect(rows.map(([role, place]) => [code(role), place])).toEqual(places)
    for (const [role, , also] of rows) {
      for (const word of wordsIn(also)) expect(roleNamed(word), word).toBe(code(role))
    }
  },
  'table: drums': ({ head, rows }) => {
    const ids = head.slice(1).map(code)
    expect([...ids].sort()).toEqual(STOCK_DEVICES.ids.filter((id) => kitDrums(id)).sort())
    const kits = ids.map((id) => kitDrums(id) ?? {})
    const keys = [...new Set(kits.flatMap((kit) => Object.values(kit)))]
    const drumAt = (kit: Readonly<Record<string, number>>, key: number): string | undefined =>
      Object.keys(kit).find((name) => kit[name] === key)
    expect(rows).toEqual(
      keys.map((key) => [pitchName(key), ...kits.map((kit) => drumAt(kit, key))]),
    )
  },
  'table: drum words': ({ rows }) => {
    for (const [drum, also] of rows) {
      const kits = STOCK_DEVICES.ids.map((id) => kitDrums(id) ?? {})
      const having = kits.filter((kit) => Object.hasOwn(kit, drum))
      expect(having.length, drum).toBeGreaterThan(0)
      for (const kit of having) {
        for (const word of wordsIn(also)) expect(drumNamed(word, kit), word).toBe(kit[drum])
      }
    }
  },
  'table: marks': ({ head, rows }) => {
    expect(head.map((mark, i) => [code(mark), Number(rows[0][i])])).toEqual(
      Object.entries(DYNAMICS),
    )
  },
  'table: steps': ({ rows }) => {
    for (const [sign, , hard] of rows) {
      const { value, issues } = readRhythm(code(sign), BAR, { step: 4 })
      expect(issues, sign).toEqual([])
      expect(value[0]?.velocity ?? 0, sign).toBe(Number(hard))
    }
  },
  'table: styles': async ({ rows }) => {
    for (const [style, between, also] of rows) {
      const [low, high] = between.split(' to ').map(readPitch)
      for (const word of [code(style), ...wordsIn(also)]) {
        // On an instrument that has every note.
        const play = { a: { follow: word } }
        const sections = { A: { bars: 1, chords: 'C', play } }
        const { form } = await pieceOf({ parts: { a: 'my-bow' }, sections }, bowed())
        expect(form[0].lines.get('a'), word).toMatchObject([
          { kind: 'follow', options: { style: code(style), low, high } },
        ])
      }
    }
  },
  'table: chord kinds': ({ rows }) => {
    for (const [kinds, notes] of rows) {
      for (const kind of wordsIn(kinds)) {
        expect(classesIn(`C${kind === 'nothing' ? '' : kind}`), kind).toEqual(classesOf(notes))
      }
    }
  },
  'table: chord changes': ({ rows }) => {
    for (const [changes, , example, notes] of rows) {
      for (const change of wordsIn(changes)) expect(readChord(`C7${change}`), change).toBeDefined()
      expect(classesIn(`C${example}`), example).toEqual(classesOf(notes))
    }
  },
  'table: scales': ({ rows }) => {
    expect(rows.map(([scale]) => scale)).toEqual(Object.keys(SCALES))
    for (const [scale, notes, also] of rows) {
      for (const word of [scale, ...wordsIn(also)]) {
        expect(readKey(`C ${word}`), word).toEqual({ root: 0, scale, steps: classesOf(notes) })
      }
    }
  },
  'try: effects': inPiece(PIECE, ['parts', 'keys', 'effects']),
  'try: forms': inPiece(kettle, ['form']),
  'try: moves': inPiece(kettle, ['sections', 'B', 'moves', 'tune.level']),
  'table: curves': ({ rows }) => expect(rows.map(([curve]) => code(curve))).toEqual([...CURVES]),
  'table: waves': ({ rows }) => expect(rows.map(([wave]) => code(wave))).toEqual([...WAVES]),
  'try: plays': async ({ rows }) => {
    const parts: Record<string, string> = {
      ...{ instrument: 'keys', kit: 'drums', recording: 'door', loop: 'break', anything: 'bass' },
    }
    for (const [who, written] of rows) {
      const play = { [parts[who]]: valueOf(code(written)) }
      const { issues } = await readPiece(put(TWO_BARS, ['sections', 'A', 'play'], play))
      expect(wrongIn(issues), written).toEqual([])
    }
  },
  'try: notes': ({ rows }) => {
    for (const [written] of rows) {
      for (const text of codeIn(written)) {
        expect(readPhrase(text, BAR.beatsPerBar).issues, text).toEqual([])
      }
    }
  },
  'try: cuts': async ({ rows }) => {
    for (const [what, written] of rows) {
      const play = { [what === 'loop' ? 'break' : 'door']: code(written) }
      const { issues } = await readPiece(put(TWO_BARS, ['sections', 'A', 'play'], play))
      expect(wrongIn(issues), written).toEqual([])
    }
  },
  'table: limits': limits({
    'Minutes of a piece': (count) => isPiece(lasting(count, 1)),
    // What rings after a part counts for 12 seconds.
    'Minutes of all its parts added up': (count) => isPiece(lasting(count / 10 - 0.2, 10)),
    'Characters in a name': (count) => isPiece(put(PIECE, ['groups', 'a'.repeat(count)], {})),
    'Characters in the text of a motif': (count) =>
      isPiece(put(PIECE, ['motifs', 'long'], 'C4'.padEnd(count))),
    'Notes, strokes or chords of one text, with its rests and its repeats': (count) =>
      isPhrase(`(C4)*64 ${'C4 '.repeat(count - 64)}`),
    'Times a group is played': (count) => isPhrase(`(C4)*${count}`),
    'Groups in each other': (count) => isPhrase(`${'('.repeat(count)}C4${')*2'.repeat(count)}`),
    'Things a part plays at once': (count) =>
      isPiece(put(PIECE, ['sections', 'A', 'play', 'keys'], several(count, 'C4:4'))),
    'Values of a move': (count) =>
      isPiece(put(PIECE, ['sections', 'A', 'moves', 'keys.level'], several(count, 0))),
    'Things told of each kind': async (count) => {
      const unknown = Object.fromEntries(several(count, 1).map((one, i) => [`field ${i}`, one]))
      return isAllTold((await readPiece({ ...PIECE, ...unknown })).issues)
    },
    'Things told of one text of notes, steps or chords': (count) =>
      isAllTold(readPhrase('H4 '.repeat(count), BAR.beatsPerBar).issues),
  }),
  'table: chains': ({ head, rows }) => {
    const settings = head.slice(2).map(code)
    const chains = MIX_PRESETS.map(({ name, about, mix: { peak, effects } }) => {
      const params = effects.flatMap((effect) => Object.entries(effect.params as JsonObject))
      const has: JsonObject = { peak, ...Object.fromEntries(params) }
      const values = settings.map((each) => (each in has ? JSON.stringify(has[each]) : 'none'))
      return [`\`${name}\``, about.replaceAll('"', '`'), ...values]
    })
    expect(rows).toEqual(chains)
  },
  'told: piece': async ({ rows }) => {
    for (const [written, told] of rows) {
      const change = changePiece(kettle, valueOf(code(written)) as JsonObject)
      const { issues } = await readPiece(change.document)
      expect([...change.issues, ...issues].map(issueLine), written).toEqual([code(told)])
    }
  },
  'told: notes': toldOf((text) => readNotes(text, BAR)),
  'told: chords': toldOf((text) => readChords(text, BAR)),
}

// --- Sound recipes ------------------------------------------------------------------

/** Whether nothing is wrong with a recipe. */
const isRecipe = (document: JsonObject): boolean =>
  wrongIn(readRecipe(document).issues).length === 0

const number = (value: number): string =>
  value.toLocaleString('en-US', { maximumFractionDigits: 6 })
const span = (value: JsonValue): string =>
  `\`${typeof value === 'string' ? value : JSON.stringify(value)}\``

/** What a handle takes, as its table says it. */
function takesOf(handle: Handle): string {
  const range = ({ least, most }: { least: number; most: number }): string =>
    `${number(least)} to ${number(most)}`
  const move = 'moves' in handle && handle.moves ? ', or a move' : ''
  switch (handle.takes) {
    case 'amount':
      return `${range(handle)}${handle.unit === undefined ? '' : ` ${handle.unit}`}${move}`
    case 'word':
      return `${handle.words.map(span).join(', ')}${move}`
    case 'pitch':
      return `a note, or ${range(handle)} Hz${move}`
    case 'flag':
      return '`true` or `false`'
    case 'text':
      return `text, up to ${number(handle.most)} characters`
    case 'map':
      return 'controls by name'
  }
}

/** What a handle is when nothing is written for it, as its table says it. */
function leftOutOf(handle: Handle): string {
  if (handle.takes === 'text' && handle.needed) return 'needed'
  return 'usual' in handle && handle.usual !== undefined ? span(handle.usual as JsonValue) : 'none'
}

/** The tables of each kind of layer and of what they have in common. */
const kindTables = Object.fromEntries(
  KIND_NAMES.map((name): [string, Check] => [
    `kind: ${name}`,
    ({ rows }) => {
      const handles = Object.entries<Handle>(KINDS[name].handles)
      expect(rows).toEqual(
        handles.map(([key, handle]) => [
          ...[span(key), takesOf(handle), leftOutOf(handle)],
          handle.says[0].toUpperCase() + handle.says.slice(1),
        ]),
      )
    },
  ]),
)

/** Every table of `docs/sound-recipes.md` but those of fields. */
export const WORDS_OF_A_RECIPE: Readonly<Record<string, Check>> = {
  ...kindTables,
  'table: kinds': ({ rows }) => {
    const said = KIND_NAMES.map((name) => {
      const kind = KINDS[name]
      const take = takeHandles(kind.handles, {}, { round: false, shift: 1, nudge: () => 0 })
      const long = `${number(kind.seconds?.(take) ?? 1)} s${name === 'recorded' ? ' at most' : ''}`
      const without = {
        ...{ 'goes on': long, 'rings out': 'until it has rung out', 'as asked': 'one step' },
      }[kind.lasts]
      const width = kind.width(take)
      return [
        ...[`[${span(name)}](#${name})`, kind.about, without],
        width === undefined ? 'as it came' : number(width),
        kind.air === 0 ? 'none' : number(kind.air),
      ]
    })
    expect(rows).toEqual(said)
  },
  'table: places': ({ rows }) => {
    expect(rows).toEqual(Object.entries(USUAL_WET).map(([place, wet]) => [span(place), `${wet}`]))
  },
  'table: bank': ({ rows }) => {
    const families = SOUND_EFFECT_FAMILIES.map((family) => {
      const of = RECIPES.filter((recipe) => recipe.family === family)
      const round = of.filter(({ recipe }) => recipe.loop)
      return [family, `${of.length}`, `${round.length}`, of.map(({ id }) => span(id)).join(', ')]
    })
    expect(rows).toEqual(families)
  },
  'table: limits': limits({
    'Values of a move': (count) =>
      isRecipe(put(RECIPE, ['layers', 'knock', 'level'], several(count, 0))),
    'Characters in the name of a layer': (count) =>
      isRecipe(put(RECIPE, ['layers', 'a'.repeat(count)], { kind: 'struck' })),
    'Characters in a tag': (count) => isRecipe(put(RECIPE, ['tags'], ['a'.repeat(count)])),
  }),
  'told: sound': ({ rows }) => {
    const gate = exampleJson('examples/sounds/garden-gate.json')
    for (const [written, told] of rows) {
      const { issues } = readRecipe(applyChange(gate, valueOf(code(written))))
      expect(issues.map(issueLine), written).toEqual([code(told)])
    }
  },
}
