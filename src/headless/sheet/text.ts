// A sheet told in words, for whoever writes the piece and cannot hear it. First
// what each part is and where its notes come from, then section by section what
// all of them sound, one row under the other, so that what does not fit
// together can be seen. The rows are in the notation of a piece.

import { rangeOf } from '../../library/playing/words'
import { keyName } from '../music'
import { listed } from '../names'
import { pedalSaid } from '../report/pedals'
import { clock, listedShort, rounded } from '../report/say'
import { amount, counted } from '../say'
import { cymbalSaid } from './cymbals'
import { struckSaid } from './keys-said'
import { meterOf } from './place'
import { namesIn, rowsOf, type SheetRow, tunedBy, UNSURE_SAID, writtenChords } from './rows'
import { type Sheet, type SheetPart, type SheetReading, type SheetSection } from './types'

/** What of a sheet is told. */
export interface SheetTextOptions {
  /** One part alone, by its name, with all of its notes. */
  readonly part?: string
  /** One section alone, by its name. */
  readonly section?: string
  /** The most characters. What there is no room for is named. */
  readonly most?: number
}

const MOST = 8000
/** Room for the sentence on what was left out. */
const FOR_THE_REST = 260
/** What is no further from the usual tuning than this is not said to be out of it, in cents. */
const IN_TUNE = 10
/** The bars of which nothing is said. */
const USUAL = '4/4'
/** So little is no other pitch, in semitones. */
const SAME = 0.1
/** The most tones of a drum that are named. */
const MOST_RINGS = 4
/** The most parts that are named where they have no row. */
const MOST_OTHERS = 12

/** A line of a section. Those that are a row can have signs in them that want to be explained. */
interface Line {
  readonly text: string
  readonly row?: Omit<SheetRow, 'what'>
  /** It sounds together with the row over it, which had no room for its notes. */
  readonly isBeside?: boolean
  /** Chords that stand for the notes of their part, which has some here. */
  readonly standsForNotes?: boolean
}

/** A section in words. */
interface Told {
  readonly name: string
  readonly head: string
  readonly lines: readonly Line[]
}

/** A sheet in words and in the notation of a piece. */
export function sheetText(sheet: Sheet, options: SheetTextOptions = {}): string {
  const { part: only, section: one, most = MOST } = options
  const parts = sheet.parts.filter(({ name }) => only === undefined || name === only)
  const asked = sheet.sections.filter(({ name }) => one === undefined || name === one)
  const isAlone = only !== undefined
  const playsIn = (part: SheetPart, section: SheetSection): boolean =>
    rowsOf(part, section, earlyIn(section, sheet)).length > 0
  // What the others do is not told where one part is, so that where it rests there is nothing to tell.
  const rests = asked.filter((section) => isAlone && !parts.some((part) => playsIn(part, section)))
  const sections = asked.filter((section) => !rests.includes(section))
  const told = toldOf(sheet, { sections, parts, isAlone })
  // Of a section alone what is not in it is only named, which leaves room for all that is.
  const isIn = (part: SheetPart): boolean => asked.some((section) => playsIn(part, section))
  const its = one === undefined || isAlone ? parts : parts.filter(isIn)
  const others = parts.filter((part) => !its.includes(part)).map(({ name }) => name)
  const said = [
    ...its.map((part) => partSaid(part, sheet)),
    ...(others.length > 0 ? [`Without a row here: ${listedShort(others, MOST_OTHERS)}.`] : []),
    ...(parts.some(isUntold) ? [] : restsSaid(rests)),
  ]
  const text = [headOf(sheet), '', said.join(isAlone ? ' ' : '\n')]
  const signs = [keysSaid(its), signsSaid(told.flatMap(({ lines }) => lines))]
    .filter((sentence) => sentence !== '')
    .join(' ')
  if (signs !== '') text.push('', signs)
  const whole = [...text, ...told.flatMap(blockOf)].join('\n')
  return whole.length <= most ? whole : shortened(text, told, { most, next: nextSaid(options) })
}

/** The lines of a section, with an empty one before them. */
const blockOf = ({ head, lines }: Told): string[] => ['', head, ...lines.map(({ text }) => text)]

/** What to ask for to have more of it than what was asked for has room for. */
function nextSaid({ part, section }: SheetTextOptions): string {
  if (part === undefined && section === undefined) {
    return ' Ask for one section or for one part by its name.'
  }
  if (part !== undefined && section !== undefined) return ''
  return ` Ask for one ${part === undefined ? 'part' : 'section'} of it by its name.`
}

/** As many lines as there is room for, and what was left out of them. */
function shortened(
  text: readonly string[],
  told: readonly Told[],
  { most, next }: { readonly most: number; readonly next: string },
): string {
  const lines = [...text]
  let room = most - FOR_THE_REST - lines.join('\n').length
  let rest = ''
  for (const [i, section] of told.entries()) {
    const block = blockOf(section)
    let fit = 0
    while (fit < block.length && block[fit].length < room) {
      room -= block[fit].length + 1
      fit += 1
    }
    const isAll = fit === block.length
    // A head with nothing under it says nothing.
    const isBegun = fit > 2
    if (isAll || isBegun) lines.push(...block.slice(0, fit))
    if (isAll) continue
    rest = `\n\n${leftOut(told.slice(i), isBegun)}${next}`
    break
  }
  return `${lines.join('\n').slice(0, most - rest.length)}${rest}`
}

function leftOut([first, ...others]: readonly Told[], isBegun: boolean): string {
  const names = [
    isBegun ? `the rest of ${first.name}` : first.name,
    ...others.map(({ name }) => name),
  ]
  return `There is no room here for ${listedShort([...new Set(names)], 8)}.`
}

function headOf({ title, seconds, sections }: Sheet): string {
  const bars = sections.reduce((sum, section) => sum + section.bars, 0)
  const tempi = [sections[0].tempo[0], sections[sections.length - 1].tempo[1]]
  const tempo = [...new Set(tempi.map((bpm) => amount(rounded(bpm, 2))))].join(' to ')
  const [key, ...others] = keysOf(sections)
  const its = key === '' || others.length > 0 ? '' : ` in ${key}`
  const [meter, ...more] = metersOf(sections)
  const each = meter === USUAL || more.length > 0 ? '' : ` of ${meter}`
  return `"${title}" is ${clock(seconds)} long: ${counted(bars, 'bar')}${each} at ${tempo} BPM${its}.`
}

/** How the bars of a section are counted, as a piece has it. */
const meterSaid = (section: SheetSection): string =>
  meterOf(section)?.join('/') ?? counted(section.beatsPerBar, 'beat')

/** The meters that the sections are in, each once. */
const metersOf = (sections: readonly SheetSection[]): string[] => [
  ...new Set(sections.map(meterSaid)),
]

/** The keys that the sections are in, each once. */
const keysOf = (sections: readonly SheetSection[]): string[] => [
  ...new Set(sections.map(({ key }) => (key ? keyName(key) : ''))),
]

/** That the keys of a part were struck and are what they should be, where it says nothing of them. */
const keysSaid = (parts: readonly SheetPart[]): string =>
  parts.some((part) => part.struck && struckSaid(part) === '')
    ? 'Keys of which nothing is said sound their own note alone, struck once.'
    : ''

/** What the signs in the rows mean, for those that are in them. */
function signsSaid(lines: readonly Line[]): string {
  const rows = lines.flatMap(({ row }) => row ?? [])
  const has = (sign: RegExp): boolean => rows.some(({ row }) => sign.test(row))
  return [
    ...(rows.some(({ comesAgain }) => comesAgain)
      ? ['A row that is shorter than its section comes again.']
      : []),
    ...(lines.some(({ isBeside }) => isBeside) ? ['Rows of one part sound together.'] : []),
    ...(rows.some(({ goesOn }) => goesOn)
      ? [
          'A row with (goes on) begins with a note that was struck in the section before and still sounds.',
        ]
      : []),
    ...(lines.some(({ standsForNotes }) => standsForNotes)
      ? [
          'A part with a row of chords has its notes left out here, also where it says N.C. Ask for that part alone to have them.',
        ]
      : []),
    ...(has(/\?/) ? [UNSURE_SAID] : []),
    ...(has(/[A-G][#b]?-?\d[+-]\d/) ? ['A number behind a note is how many cents it is off.'] : []),
  ].join(' ')
}

// --- Sections ---------------------------------------------------------------------

function toldOf(
  sheet: Sheet,
  { sections, parts, isAlone }: Pick<Sheet, 'sections' | 'parts'> & { readonly isAlone: boolean },
): Told[] {
  const { sections: all } = sheet
  const none = parts.some(isUntold)
    ? 'No notes, chords or strokes can be told here.'
    : 'Nothing is played.'
  /** What each part had in a section where it was first. */
  const first = new Map<string, { readonly at: SheetSection; readonly its: readonly Line[][] }>()
  return sections.map((section) => {
    const { name } = section
    const early = earlyIn(section, sheet)
    const its = parts.map((part) => linesOf(part, section, { early, isAlone }))
    const before = first.get(name)
    if (!before) {
      first.set(name, { at: section, its })
      const chords = writtenChords(section)
      const written = chords ? [{ text: `chords as written: ${chords.row}`, row: chords }] : []
      const rows = its.flat()
      const lines = [...written, ...(rows.length > 0 ? rows : [{ text: none }])]
      return { name, head: `${name}, ${barsSaid(section)}${ownSaid(section, all)}`, lines }
    }
    const lines = its.flatMap((own, i) => {
      if (sameText(own, before.its[i])) return []
      return own.length > 0 ? own : [{ text: `${parts[i].name}: rests` }]
    })
    const as = `${name}, ${barsSaid(section)}: as in ${barsSaid(before.at)}`
    return { name, head: lines.length > 0 ? `${as}, but` : `${as}.`, lines }
  })
}

const sameText = (some: readonly Line[], others: readonly Line[]): boolean =>
  some.length === others.length && some.every(({ text }, i) => text === others[i].text)

const barsSaid = ({ bar, bars }: Pick<SheetSection, 'bar' | 'bars'>): string =>
  bars === 1 ? `bar ${bar}` : `bars ${bar} to ${bar + bars - 1}`

/** The beats before a section that are told with it: those of the pickup, with the first. */
const earlyIn = (section: SheetSection, { sections, pickup }: Sheet): number =>
  section === sections[0] ? pickup : 0

/** Whether nothing could be told of what a part plays, which is no rest: rain, or a loop that no stroke was found in. */
const isUntold = ({ reading, notes, chords, strokes }: SheetPart): boolean =>
  reading !== undefined && [notes, chords, strokes].every(({ length }) => length === 0)

/** The bars that a part rests in. Sections that follow each other are one stretch of them. */
function restsSaid(sections: readonly SheetSection[]): string[] {
  const stretches: { bar: number; bars: number }[] = []
  for (const { bar, bars } of sections) {
    const last = stretches.at(-1)
    if (last && last.bar + last.bars === bar) last.bars += bars
    else stretches.push({ bar, bars })
  }
  return stretches.length === 0 ? [] : [`It rests in ${listed(stretches.map(barsSaid))}.`]
}

/** The tempo, the meter and the key of a section, where they are not said of the whole piece. */
function ownSaid(section: SheetSection, all: readonly SheetSection[]): string {
  const { tempo, key } = section
  const [begins, ends] = tempo.map((bpm) => amount(rounded(bpm, 2)))
  const moves = begins === ends ? '' : `, from ${begins} to ${ends} BPM`
  const other = tempo[0] === all[0].tempo[0] ? '' : `, at ${begins} BPM`
  const meter = metersOf(all).length > 1 ? `, in ${meterSaid(section)}` : ''
  return `${moves || other}${meter}${key && keysOf(all).length > 1 ? `, in ${keyName(key)}` : ''}`
}

/** What one part has in a section. Chords of a recording are told by their names, unless the part is told alone. */
function linesOf(
  part: SheetPart,
  section: SheetSection,
  { early, isAlone }: { readonly early: number; readonly isAlone: boolean },
): Line[] {
  // What a drum rings on was said once, of the part.
  const rows = rowsOf(isDrum(part) ? { ...part, notes: [] } : part, section, early)
  const isNamed = !isAlone && rows.some(({ what }) => what === 'chords')
  // What a part of one drum is was said once, of the part.
  const isOneDrum =
    (part.notes.length === 0 || isDrum(part)) &&
    new Set(part.strokes.map(({ drum }) => drum)).size === 1
  const isLeftOut = isNamed && rows.some(({ what }) => what === '')
  return rows
    .filter(({ what }) => !isNamed || what !== '')
    .map(({ what, ...row }, i, all) => {
      const own = isOneDrum ? what.replace(part.strokes[0].drum, '') : what && ` ${what}`
      return {
        text: `${part.name}${own}${row.goesOn ? ' (goes on)' : ''}: ${row.row}`,
        row,
        ...{ isBeside: all[i - 1]?.what === what },
        ...{ standsForNotes: isLeftOut && what === 'chords' },
      }
    })
}

// --- Parts ------------------------------------------------------------------------

/** Whether a part strikes drums, and has not only read them over the notes of a recording. */
const isDrum = ({ strokes }: SheetPart): boolean => strokes.some(({ from }) => from.is !== 'read')

/** What a part is, where its notes come from, and what no row says of them. */
function partSaid(part: SheetPart, { sections }: Sheet): string {
  const { name, sound, notes, chords, strokes, pedal, reading, makesNotes } = part
  const comes = new Set([...notes, ...strokes].map(({ from }) => from.is))
  const nameOf = namesIn(part, sections[0])
  const counts = [
    ...(chords.length > 0 ? [counted(chords.length, 'chord')] : []),
    ...(notes.length > 0 && !isDrum(part)
      ? [counted(notes.length, 'note'), rangeOf(notes, nameOf)]
      : []),
    ...(strokes.length > 0 ? [drumsSaid(part)] : []),
  ].join(', ')
  // One that is struck by keys is written note by note, though it is a recording.
  const isRead = reading !== undefined && !comes.has('written')
  const own = makesNotes
    ? 'its instrument makes notes of its own out of what is written'
    : comes.has('made') && !comes.has('written')
      ? 'made of the chords'
      : 'written'
  return [
    `${name} (${sound.name}): ${isRead ? readSaid(reading, counts) : `${own}${counts && ', '}${counts}.`}`,
    pedal
      ? `Its pedal is ${pedalSaid(pedal.up)}, and what is let go while that is down rings on.`
      : '',
    isRead ? movedSaid(reading) : '',
    isRead ? strokeSaid(reading) : '',
    isDrum(part) ? ringsSaid(notes, nameOf) : '',
    cymbalSaid(part),
    notes.length > 0 ? tunedSaid(tunedBy(part)) : '',
    reading?.back ? 'Some of it goes backwards.' : '',
    struckSaid(part, { nameOf }),
  ]
    .filter((sentence) => sentence !== '')
    .join(' ')
}

function readSaid({ kind, sure }: SheetReading, counts: string): string {
  const what = {
    ...{ line: 'One note at a time', chords: 'Several notes at once', strokes: 'Drums' },
    nothing: '',
  }[kind]
  if (what === '' || counts === '') {
    return 'read in its recording. No notes, chords or strokes can be told of what it plays.'
  }
  return `read in its recording, ${Math.round(100 * sure)} percent sure. ${what}: ${counts}.`
}

function movedSaid({ moved }: SheetReading): string {
  if (moved.every((by) => Math.abs(by) < SAME)) return ''
  const ways = moved.map((by) => `${by > 0 ? '+' : ''}${amount(rounded(by, 2))}`)
  return `It is moved by ${listedShort(ways)} semitones.`
}

/** That what is struck as one note is more than one. */
function strokeSaid({ kind, aStroke }: SheetReading): string {
  if (aStroke === undefined) return ''
  const its = counted(aStroke, kind === 'chords' ? 'chord' : 'note')
  return `It is struck as one note, and each stroke plays ${its}.`
}

/** The tones that a drum rings on, the lowest first. */
function ringsSaid(notes: SheetPart['notes'], nameOf: (note: number) => string): string {
  if (notes.length === 0) return ''
  const names = new Set([...notes].sort((a, b) => a.note - b.note).map(({ note }) => nameOf(note)))
  return names.size > MOST_RINGS
    ? `It rings on ${names.size} notes, ${rangeOf(notes, nameOf)}.`
    : `It rings on ${listed([...names])}.`
}

function tunedSaid(by: number): string {
  const cents = Math.round(100 * by)
  if (Math.abs(cents) < IN_TUNE) return ''
  return `Its notes are ${Math.abs(cents)} cents ${cents > 0 ? 'high' : 'low'}.`
}

/** The drums of a part, the one that is struck the most first. */
function drumsSaid({ strokes }: SheetPart): string {
  const counts = new Map<string, number>()
  for (const { drum } of strokes) counts.set(drum, (counts.get(drum) ?? 0) + 1)
  const drums = [...counts].sort(([, a], [, b]) => b - a)
  const each = drums.map(([drum, count]) => `${count} of ${drum}`)
  return `${counted(strokes.length, 'stroke')}: ${listedShort(each, 6)}`
}
