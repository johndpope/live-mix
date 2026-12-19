// The sections of a piece. One can be like another: it then has everything
// the other has but for what it says itself, and what is taken over is read
// again in its new place, since it may have other chords or more bars there.

import { type KnownDevices } from '../devices'
import { FieldReader, type Fields, type Finding, inside, MOST_ISSUES, unreadIn } from '../fields'
import { at } from '../issues'
import {
  barsOfChords,
  type BarShape,
  type MusicKey,
  type Phrase,
  readChords,
  readKey,
  SCALES,
  type TimedChord,
} from '../music'
import { listed, MAX_NAME, nearestNames } from '../names'
import { amount, quoted, quotedName, shown } from '../say'
import { drumNamed } from './drums'
import { type Line, type Move, type PartFeel, type PartSound, type Section } from './format'
import { targetName } from './lanes'
import { meansMoves } from './long-moves'
import { type Movable, readMove } from './moves'
import { meansPedal, type Pedalling, readPedal } from './pedal'
import { readPlay } from './plays'

const MOST_SECTIONS = 64
const MOST_BARS = 512
const FIELDS = [
  ...['like', 'bars', 'chords', 'play', 'moves', 'tempo', 'meter', 'key', 'pickup'],
  'pedal',
]
/** What of a section is a map, and what stands in it. One like another takes over each entry by itself. */
const MAPS = {
  play: 'what each part plays',
  moves: 'what moves',
  pedal: 'the pedal of each part, as in {"keys": "bars"},',
}

/** What the sections are read against. */
export interface SectionContext {
  /** What each part plays, by its name. */
  readonly sounds: ReadonlyMap<string, PartSound>
  /** How each of them plays. */
  readonly feels: ReadonlyMap<string, PartFeel>
  /** The parts that were written but could not be read: what plays them has been told enough. */
  readonly unread: ReadonlySet<string>
  /** The same of the groups and the spaces, whose controls a section can move. */
  readonly unreadPlaces: ReadonlySet<string>
  readonly movables: readonly Movable[]
  readonly motifs: ReadonlyMap<string, Phrase>
  readonly unreadMotifs: ReadonlySet<string>
  /** The names of those that are played in a section, which are added as they are read. */
  readonly playedMotifs: Set<string>
  readonly known: KnownDevices
  readonly tempo: number
  readonly meter: Meter
  readonly key?: MusicKey
}

/** How long a bar is, and what it is counted in. */
export type Meter = Pick<Section, 'beatsPerBar' | 'countedIn'>

// --- What is said for the piece and for a section alike ----------------------------

const TEMPO = { what: 'a tempo in beats per minute', least: 20, most: 300 } as const

export const readTempo = (value: unknown, path: string, reader: FieldReader): number | undefined =>
  reader.number(value, path, TEMPO)

/** The beats of a bar, from `3/4` or `7/8`: a beat is a quarter note in all of them. */
export function readMeter(value: unknown, path: string, reader: FieldReader): Meter | undefined {
  if (value === undefined) return undefined
  const read =
    typeof value === 'string' ? /^\s*(\d{1,2})\s*\/\s*(1|2|4|8|16)\s*$/.exec(value) : null
  const countedIn = Number(read?.[2])
  const beatsPerBar = (Number(read?.[1]) * 4) / countedIn
  if (beatsPerBar >= 0.5 && beatsPerBar <= 16) return { beatsPerBar, countedIn }
  reader.wrong(path, `is ${shown(value)}, where a meter is meant, as in "4/4" or "6/8"`)
  return undefined
}

export function readKeyAt(value: unknown, path: string, reader: FieldReader): MusicKey | undefined {
  const text = reader.text(value, path, 'a key, as in "D minor",')
  if (text === undefined) return undefined
  const key = readKey(text)
  if (key) return key
  const [, tonic, scale] = /^\s*([a-g][#♯b♭]?)[\s_-]*(.*)$/i.exec(text) ?? []
  const near = nearestNames(scale ?? '', Object.keys(SCALES)).map((name) => `${tonic} ${name}`)
  reader.wrong(path, `${quoted(text)} is no key, as "D minor" or "F# dorian" is one`, near)
  return undefined
}

// --- One like another --------------------------------------------------------------

/** Something a section has, and the section it was written in. */
interface Written {
  readonly value: unknown
  readonly of: string
}

/** A section with everything it took over. */
interface Whole {
  readonly fields: ReadonlyMap<string, Written>
  readonly play: ReadonlyMap<string, Written>
  /** What each part plays in the section that this one is like. */
  readonly before: ReadonlyMap<string, Written>
  readonly moves: ReadonlyMap<string, Written>
  readonly pedal: ReadonlyMap<string, Written>
  /** Whether it is like one that could not be read, so that nobody knows what it lacks. */
  readonly isOpen: boolean
}

/** The sections written out, each after the one it is like. `unread` are those that are no sections. */
function wholes(
  sections: ReadonlyMap<string, Fields>,
  unread: ReadonlySet<string>,
  reader: FieldReader,
): Map<string, Whole> {
  const done = new Map<string, Whole>()
  const within = (name: string, trail: readonly string[]): Whole => {
    const before = done.get(name)
    if (before) return before
    const own = sections.get(name) ?? {}
    const path = inside(inside('sections', name), 'like')
    const like = reader.text(own.like, path, 'the name of a section')
    let from: Whole | undefined
    if (like !== undefined) {
      const others = [...sections.keys()].filter((other) => other !== name)
      if (trail.includes(like) || like === name) {
        reader.wrong(
          path,
          `${[...trail, name, like].join(' is like ')}, which goes round in a ring`,
        )
      } else if (!sections.has(like) && !unread.has(like)) {
        reader.wrong(
          path,
          `there is no section ${quotedName(like)}`,
          nearestNames(like, others, 3, true),
        )
      } else if (sections.has(like)) from = within(like, [...trail, name])
    }
    const taken = (field: keyof typeof MAPS): Map<string, Written> => {
      const at = inside(inside('sections', name), field)
      const map = reader.map(own[field], at, MAPS[field]) ?? {}
      const written = Object.entries(map).map(([key, value]) => [key, { value, of: name }] as const)
      return new Map<string, Written>([...(from?.[field] ?? []), ...written])
    }
    const fields = Object.entries(own).filter(([key]) => key !== 'like' && !(key in MAPS))
    const whole = {
      fields: new Map<string, Written>([
        ...(from?.fields ?? []),
        ...fields.map(([key, value]) => [key, { value, of: name }] as const),
      ]),
      play: taken('play'),
      before: from?.play ?? new Map<string, Written>(),
      moves: taken('moves'),
      pedal: taken('pedal'),
      isOpen: from?.isOpen ?? (like !== undefined && unread.has(like)),
    }
    done.set(name, whole)
    return whole
  }
  for (const name of sections.keys()) within(name, [])
  return done
}

/** The rows of steps in what a part plays, by their names. */
export function rowsIn(play: unknown): [name: string, signs: unknown][] {
  if (Array.isArray(play)) return play.flatMap(rowsIn)
  const { steps } = asFields(play)
  return Object.entries(asFields(steps))
}

const asFields = (value: unknown): Fields =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Fields) : {}

/** A row in which something strikes. */
const STRIKES = /[xXo1]/

/** Whether what moves is of one of these. A name can hold dots itself, and is no longer than names can be. */
function isOfOne(names: ReadonlySet<string>, target: string): boolean {
  for (let dot = target.indexOf('.'); dot >= 0 && dot <= MAX_NAME;) {
    if (names.has(target.slice(0, dot))) return true
    dot = target.indexOf('.', dot + 1)
  }
  return false
}

// --- Reading -----------------------------------------------------------------------

/** Every section by its name, in the order they are written. Names that are whole numbers come first, as in any object. */
export function readSections(
  value: unknown,
  context: SectionContext,
  reader: FieldReader,
): Map<string, Section> {
  const sections = new Map<string, Fields>()
  const map = reader.map(value, 'sections', 'sections by their names') ?? {}
  for (const [name, written] of reader.named(map, 'sections', 'a section', MOST_SECTIONS)) {
    const path = inside('sections', name)
    const fields = reader.map(written, path, 'a section')
    if (!fields) continue
    reader.only(fields, path, FIELDS, (part) =>
      context.sounds.has(part) || context.unread.has(part)
        ? `is the name of a part, and what a part plays stands in "play", as in {"play": {${JSON.stringify(part)}: …}}`
        : (meansMoves(part, `${context.movables[0].name}.level`) ??
          meansPedal(part, 'section', [...context.sounds.keys()][0])),
    )
    sections.set(name, fields)
  }
  const read = new Map<string, Section>()
  const told = new Map<string, readonly Finding[]>()
  /** What was said of each section, so that one like it does not say it again. */
  const said = new Map<string, ReadonlySet<string>>()
  let wrong = 0
  const unread = unreadIn(map, sections.keys())
  for (const [name, whole] of wholes(sections, unread, reader)) {
    const own = new SectionReader(name, whole, context, said, wrong > MOST_ISSUES)
    const section = own.read()
    wrong += own.told.filter(({ kind }) => kind === 'wrong').length
    told.set(name, own.told)
    said.set(name, new Set(own.told.map((each) => saidOf(name, each))))
    if (section) read.set(name, section)
  }
  // Each was read after the one it is like, and is told of in the order of their names again.
  for (const name of sections.keys()) for (const each of told.get(name) ?? []) reader.add(each)
  return new Map(
    [...sections.keys()].flatMap((name) => {
      const section = read.get(name)
      return section ? [[name, section] as const] : []
    }),
  )
}

/** What is said of a section and where in it, whichever section that is. */
const saidOf = (section: string, { path, bar, message }: Finding): string =>
  JSON.stringify([path.slice(inside('sections', section).length), bar, message])

class SectionReader {
  readonly told: Finding[] = []

  constructor(
    private readonly name: string,
    private readonly whole: Whole,
    private readonly context: SectionContext,
    private readonly before: ReadonlyMap<string, ReadonlySet<string>>,
    /** Whether more is wrong already than is told, so that nothing of what is read once more would be. */
    private readonly full: boolean,
  ) {}

  read(): Section | undefined {
    const { context } = this
    const { play, moves } = this.whole
    const tempo = this.field('tempo', (value, path, found) => {
      if (!Array.isArray(value)) return readTempo(value, path, found)
      if (value.length === 2) {
        const [from, to] = value.map((each, i) => readTempo(each, inside(path, i), found))
        return from === undefined || to === undefined ? undefined : ([from, to] as const)
      }
      found.wrong(
        path,
        'is a list, where a tempo is meant, or the one it begins and the one it ends with',
      )
      return undefined
    })
    const meter = this.field('meter', readMeter) ?? context.meter
    const { beatsPerBar } = meter
    const key = this.field('key', readKeyAt) ?? context.key
    const bars = this.bars()
    const pickup =
      this.field('pickup', (value, path, found) =>
        found.number(value, path, {
          what: `the beats before the first bar, of which a bar has ${amount(beatsPerBar)},`,
          least: 0,
          most: beatsPerBar,
        }),
      ) ?? 0
    if (bars === undefined) return undefined

    const shape = { ...meter, bars, pickup }
    const said = tempo ?? context.tempo
    const ends = typeof said === 'number' ? ([said, said] as const) : said
    const chords = this.field('chords', (value, path, found) => chordsOf(value, shape, path, found))
    const lines = new Map<string, readonly Line[]>()
    const isRead = ({ of }: Written): boolean => of === this.name || !this.full
    for (const [part, written] of play) {
      if (!isRead(written)) continue
      this.tellSilent(part, written)
      const line = this.at(inside('play', part), written, (value, path, found) => {
        const sound = context.sounds.get(part)
        if (sound) {
          const { motifs, unreadMotifs, playedMotifs } = context
          const feel = context.feels.get(part)
          const its = { sound, feel, shape, tempo: ends, key, chords: chords ?? [] }
          return readPlay(value, path, { ...its, motifs, unreadMotifs, playedMotifs }, found)
        }
        if (!context.unread.has(part)) {
          const near = () => nearestNames(part, context.sounds.keys(), 3, true)
          found.wrong(path, `there is no part ${quotedName(part)}`, near)
        }
        return []
      })
      if (line.length > 0) lines.set(part, line)
    }
    const { movables, known, unread, unreadPlaces } = context
    const over = {
      ...{ what: 'the section', beats: bars * beatsPerBar, beatsPerBar },
      tempo: Math.max(...ends),
      isSteady: ends[0] === ends[1],
    }
    /** What those before it move: what each is called here, and the section it stands in. */
    const moved = new Map<string, { readonly name: string; readonly of: string }>()
    const moving = [...moves].flatMap(([target, written]): Move[] => {
      if (!isRead(written)) return []
      if (isOfOne(unread, target) || isOfOne(unreadPlaces, target)) return []
      const move = this.at(inside('moves', target), written, (value, path, found) => {
        const read = readMove(target, value, path, movables, known, over, found)
        if (!read) return undefined
        const other = moved.get(targetName(read.target))
        if (!other) {
          moved.set(targetName(read.target), { name: target, of: written.of })
          return read
        }
        const why =
          other.of === written.of
            ? 'stands before it and moves the same: one of the two is enough'
            : `moves the same and is taken over from ${other.of}: under that name it stands in its place`
        found.mended(path, `was left out, since ${quoted(other.name)} ${why}`)
        return undefined
      })
      return move ? [move] : []
    })
    return {
      name: this.name,
      ...shape,
      tempo: ends,
      key,
      chords: chords ?? [],
      lines,
      moves: moving,
      ...this.pedals(bars * beatsPerBar),
    }
  }

  /**
   * Says which drums of a kit fall silent here, where this section wrote rows
   * for it: they are all that is played, and none of the ones before is added.
   */
  private tellSilent(part: string, { value, of }: Written): void {
    const before = this.whole.before.get(part)
    const drums = this.context.sounds.get(part)?.drums
    const rows = rowsIn(value)
    if (of !== this.name || !before || !drums || rows.length === 0) return
    const here = new Set(rows.map(([name]) => drumNamed(name, drums)))
    const silent = rowsIn(before.value).flatMap(([name, signs]) => {
      const drum = drumNamed(name, drums)
      return drum !== undefined && STRIKES.test(String(signs)) && !here.has(drum) ? [name] : []
    })
    if (silent.length === 0) return
    const path = inside(inside(inside('sections', this.name), 'play'), part)
    const are = `${listed(silent)} ${silent.length === 1 ? 'is' : 'are'} silent here`
    const message = `takes the place of all that ${quoted(part)} does in ${before.of}, so ${are}`
    this.told.push({ kind: 'mended', path, message })
  }

  /** How its parts are pedalled in its `beats`, for those it says it of. */
  private pedals(beats: number): Pick<Section, 'pedals'> {
    const { sounds, unread } = this.context
    const pedals = new Map<string, Pedalling>()
    for (const [part, written] of this.whole.pedal) {
      const pedal = this.at(inside('pedal', part), written, (value, path, found) => {
        if (sounds.has(part)) return readPedal(value, path, beats, found)
        const near = () => nearestNames(part, sounds.keys(), 3, true)
        if (!unread.has(part)) found.wrong(path, `there is no part ${quotedName(part)}`, near)
        return undefined
      })
      if (pedal) pedals.set(part, pedal)
    }
    return pedals.size > 0 ? { pedals } : {}
  }

  /** How many bars it has: those it says, or those of its chords. */
  private bars(): number | undefined {
    const { fields } = this.whole
    const what = { what: 'the bars of a section', least: 1, most: MOST_BARS, whole: true }
    if (fields.has('bars')) {
      return this.field('bars', (value, path, found) => found.number(value, path, what))
    }
    const chords = this.field('chords', (value) => barsOfChords(value) || undefined)
    const path = inside(inside('sections', this.name), 'bars')
    if (chords === undefined && this.whole.isOpen) return undefined
    if (chords === undefined) {
      this.told.push(
        ...at(path, [
          { kind: 'wrong', message: 'is missing: how many bars the section has, as in "bars": 8' },
        ]),
      )
      return undefined
    }
    const bars = Math.min(MOST_BARS, chords)
    this.told.push(
      ...at(path, [
        { kind: 'mended', message: `is missing, so the section has the ${bars} of its chords` },
      ]),
    )
    return bars
  }

  private field<T>(
    field: string,
    read: (value: unknown, path: string, found: FieldReader) => T | undefined,
  ): T | undefined {
    const written = this.whole.fields.get(field)
    return written && this.at(field, written, read)
  }

  /**
   * Reads something that is written here, or in the section this one is like.
   * Of what was taken over only that is said which was not said there.
   */
  private at<T>(
    place: string,
    { value, of }: Written,
    read: (value: unknown, path: string, found: FieldReader) => T,
  ): T {
    const path = inside(inside('sections', this.name), place)
    const found = new FieldReader()
    const result = read(value, path, found)
    for (const finding of found.findings) {
      if (of === this.name) this.told.push(finding)
      else if (!this.before.get(of)?.has(saidOf(this.name, finding))) {
        this.told.push({ ...finding, message: `as ${of} has it, ${finding.message}` })
      }
    }
    return result
  }
}

function chordsOf(
  value: unknown,
  shape: BarShape,
  path: string,
  found: FieldReader,
): readonly TimedChord[] {
  const { value: chords, issues } = readChords(value as string | string[], shape)
  found.add(...at(path, issues))
  return chords
}
