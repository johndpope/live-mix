// Notes written as short text, turned into notes in beats. A bar line in the
// text is a check and not a separator: it says where the writer thought the bar
// ended, so a miscount is found where it was made and not by ear at the end of
// the section.

import { amount, counted, quoted, shown } from '../say'
import { filled, Findings, MOST_NOTES, NEAR, sideBySide } from './bars'
import { isLine, type Item, NoteText, type Played, tooMany, type Words } from './note-text'
import { pitchName } from './pitch'
import { type BarShape, type BeatNote, type Phrase, type Reading, VELOCITY } from './types'

/** A bar of a text, as it is played. */
interface Bar {
  readonly items: readonly Item[]
  readonly bar: number
  readonly beats: number
  readonly sure: boolean
}

/** Items between their bar lines. A line with nothing before it closes a bar only where it says so. */
function inBars(played: readonly Played[]): Bar[] {
  const bars: Bar[] = []
  let items: Item[] = []
  const close = (bar: number): void => {
    const beats = items.reduce((sum, item) => sum + item.beats, 0)
    bars.push({ items, bar, beats, sure: items.every((item) => item.sure) })
    items = []
  }
  for (const one of played) {
    if (!isLine(one)) items.push(one)
    else if (items.length > 0 || one.empty) close(items[0]?.bar ?? one.bar)
  }
  if (items.length > 0) close(items[0].bar)
  return bars
}

/** Whether one thing stands alone here and lasts for as long as it does, whatever the bar. */
const isLoose = (items: readonly Item[]): boolean => items.length === 1 && items[0].loose === true

/**
 * How many bars one takes up: more than one where a note, a chord or a rest
 * stands alone in it and lasts that many, as in `C4:8 | D4:4`.
 */
function barsIn({ items, beats }: Bar, beatsPerBar: number): number {
  if (isLoose(items)) return Math.max(1, Math.ceil(beats / beatsPerBar - NEAR))
  const bars = Math.round(beats / beatsPerBar)
  const even = Math.abs(beats - bars * beatsPerBar) <= NEAR
  return items.length === 1 && bars > 1 && even ? bars : 1
}

/** Bars in a row, each with the beat it begins on, and how many bars they come to. */
function inARow(
  bars: readonly Bar[],
  beatsPerBar: number,
): { row: { bar: Bar; beat: number }[]; count: number } {
  let count = 0
  const row = bars.map((bar) => {
    const beat = count * beatsPerBar
    count += barsIn(bar, beatsPerBar)
    return { bar, beat }
  })
  return { row, count }
}

/**
 * Bars without the empty ones that what stands before them fills: in
 * `C4:8 | |` the note goes on through the second, which is left empty.
 */
function withoutFilled(bars: readonly Bar[], beatsPerBar: number): Bar[] {
  let left = 0
  return bars.filter((bar) => {
    const isEmpty = bar.items.length === 0
    if (!isEmpty) left = barsIn(bar, beatsPerBar)
    left -= 1
    return !isEmpty || left < 0
  })
}

interface Placed {
  readonly item: Item
  readonly beat: number
}

/** The items of a bar that begins at `beat`. */
function placed(bar: Bar, beat: number): Placed[] {
  return bar.items.map((item) => {
    const at = { item, beat }
    beat += item.beats
    return at
  })
}

/** What a note ends with whose tie stands last, and what to do: in a section that is over then, and in any other text. */
const WITH_SECTION = 'its section. Let it end there, or write this section and the next as one'
const WITH_TEXT =
  'the text it is written in. Let it end there, or write what comes after it in the same text'

/**
 * The notes of items in a row, those that a tie holds together as one. Their
 * section is over at beat `end`, where they are in one.
 */
function joined(
  row: readonly Placed[],
  found: Findings,
  told: Set<Item>,
  end = Infinity,
): LaidWord[] {
  const notes: (LaidWord & { beats: number })[] = []
  let tied: Item | undefined
  /** Where the notes stand in the list that the item before holds over. */
  let held = new Map<number, number>()
  const letGo = (endsWith?: string): void => {
    if (!tied || told.has(tied)) return
    told.add(tied)
    const names = tied.notes.map((note) => pitchName(note)).join(' or ')
    const why =
      endsWith !== undefined && names !== ''
        ? `was left out: a note ends with ${endsWith}`
        : `has no ${names || 'note'} after it to join, and was left out`
    found.mended(`the ~ of ${quoted(tied.text)} ${why}`, tied.bar)
  }
  for (const { item, beat } of row) {
    const holds = new Map<number, number>()
    if (!item.notes.some((note) => held.has(note))) letGo()
    for (const note of item.notes) {
      let at = held.get(note)
      if (at === undefined) {
        const { beats, own, loose } = item
        const velocity = own?.get(note) ?? item.velocity
        at = notes.push({ beat, beats, note, velocity, ...(loose && { loose }) }) - 1
      } else notes[at].beats = beat + item.beats - notes[at].beat
      if (item.tied) holds.set(note, at)
    }
    tied = item.tied ? item : undefined
    held = holds
  }
  const last = row.at(-1)
  letGo(last && last.beat + last.item.beats > end - NEAR ? WITH_SECTION : WITH_TEXT)
  return notes
}

/** Who writes no length at all gets a beat for each note, and meant all of them to fill so many beats. */
function bareSaid(items: readonly Item[], beats: number): string {
  const inABeat = items.length / beats
  const isBare = items.every((item) => item.beats === 1 && !item.text.includes(':'))
  if (!isBare || inABeat <= 1 || !Number.isInteger(inABeat)) return ''
  const length = Number.isInteger(1000 / inABeat) ? amount(1 / inABeat) : `1/${inABeat}`
  return `, since a note without a length lasts a beat: with ":${length}" behind the first, which the others take over, all ${items.length} fit`
}

/** How what was most likely meant is written, where a bar that does not come out even shows it. */
function slipIn(
  items: readonly Item[],
  left: number,
  beatsPerBar: number,
  words: Words | undefined,
): string {
  if (words) return `, and ${words.takes}`
  if (items.some(({ notes, beats }) => notes.length > 0 && beats > beatsPerBar + NEAR)) {
    return `, and a note goes on into the next bar as in C4:${amount(beatsPerBar)}~ | C4:1`
  }
  const bare = bareSaid(items, beatsPerBar)
  if (bare !== '') return bare
  // So little is what a decimal in the place of a third leaves.
  return Math.abs(left) < 0.01 ? ', and a third of a beat is written 1/3' : ''
}

/** Holds each bar to the beats it should have, once for each bar that was written. */
function checkBars(
  bars: readonly Bar[],
  beatsPerBar: number,
  { bars: written, broken, words }: NoteText,
  found: Findings,
): void {
  const told = new Set(broken)
  for (const each of bars) {
    const { items, bar, beats, sure } = each
    const left = beatsPerBar * barsIn(each, beatsPerBar) - beats
    if (items.length === 0 || isLoose(items) || !sure || Math.abs(left) <= NEAR || told.has(bar)) {
      continue
    }
    told.add(bar)
    const holds = `holds ${counted(beats, 'beat')} where ${amount(beatsPerBar)} fit`
    const text = quoted(written.get(bar) ?? '') + slipIn(items, left, beatsPerBar, words)
    if (left < 0) found.wrong(`${holds}: ${text}`, bar)
    // Where a group is broken it may be what a short bar lacks, and one that is too long is so anyway.
    else if (broken.size === 0) {
      found.mended(`${holds}, so a rest of ${amount(left)} was added at its end: ${text}`, bar)
    }
  }
}

/** Bars as they go into a section: what stands in them, and how many of its bars they come to. */
interface InSection {
  readonly rest: readonly Placed[]
  readonly count: number
  /** How many of them hold nothing, and are rests. */
  readonly empty: number
}

/** Bars in a row in a section. A run, which has no bar line, takes as many as it needs. */
function inSectionRow(bars: readonly Bar[], shape: BarShape, run?: Bar): InSection {
  const { row, count } = inARow(bars, shape.beatsPerBar)
  const rest = row.flatMap(({ bar, beat }) => placed(bar, beat))
  const written = run ? Math.max(1, Math.ceil(run.beats / shape.beatsPerBar - NEAR)) : count
  const last = rest.at(-1)
  // One that lasts for as long as it does begins in the section, and may end after it.
  const goesOn = last?.item.loose && last.beat < shape.bars * shape.beatsPerBar - NEAR
  return {
    rest,
    count: goesOn ? Math.min(written, shape.bars) : written,
    empty: bars.filter(({ items }) => items.length === 0).length,
  }
}

/**
 * Puts what was read into the section: in bars or, where it has no bar line,
 * as one run, after its pickup, and as often as it goes in.
 */
function laid(
  played: readonly Played[],
  text: NoteText,
  shape: BarShape,
  found: Findings,
): LaidWord[] {
  const { beatsPerBar, pickup = 0 } = shape
  const bars = inBars(played)
  if (bars.length === 0) {
    found.mended(`holds no ${text.called.thing}s, so nothing is played`)
    return []
  }
  const run = played.some(isLine) ? undefined : bars[0]
  const begins = !run && pickup > 0 && bars[0].sure && bars[0].beats <= pickup + NEAR
  const early = begins ? bars.shift() : undefined
  if (!run) checkBars(bars, beatsPerBar, text, found)
  const asWritten = inSectionRow(bars, shape, run)
  const tight = inSectionRow(withoutFilled(bars, beatsPerBar), shape, run)
  // An empty bar is a rest wherever there is room for it, so that a text means what it always did.
  const { rest, count, empty } = asWritten.count > shape.bars ? tight : asWritten

  const told = new Set<Item>()
  const end = shape.bars * beatsPerBar
  const first = joined([...(early ? placed(early, -early.beats) : []), ...rest], found, told, end)
  // A note that is held over from the pickup is struck the next time round.
  const again = early ? joined(rest, found, told, end) : first
  // How long it is cannot be told: what is wrong in it has been said.
  if (run && !run.sure) return []

  if (count > shape.bars) {
    const beats = run ? `${counted(run.beats, 'beat')}, which is ` : ''
    const after = early ? ' after its pickup' : ''
    const { thing, one } = text.called
    const long = `${one}:${amount(2 * beatsPerBar)} | |`
    const rests = `, and an empty one is a rest, unless the ${thing} before it is long enough to fill it, as in ${long}`
    found.wrong(
      `holds ${beats}${counted(count, 'bar')}${after} where the section has ${shape.bars}${empty > 0 ? rests : ''}${run && !text.words ? bareSaid(run.items, shape.bars * beatsPerBar) : ''}`,
    )
    return []
  }
  if (again.length * (shape.bars / Math.max(1, count)) > MOST_NOTES) {
    found.wrong(`${tooMany(text.called)}, when it fills the section`)
    return []
  }
  const left = run ? count * beatsPerBar - run.beats : 0
  if (run && left > NEAR && !isLoose(run.items)) {
    const holds = `holds ${counted(run.beats, 'beat')}`
    found.mended(
      `${holds}, so a rest of ${amount(left)} was added to fill ${counted(count, 'bar')}`,
    )
  }
  const all = filled(first, Math.max(1, count) * beatsPerBar, end, again)
  if (count === shape.bars) return all
  // A bar that could be the one a long note fills was taken for a rest, which is then said.
  const what = empty > tight.empty ? ` with the empty one${empty > 1 ? 's' : ''}` : ''
  if (count === 0) found.mended('holds its pickup and no bar after it, so the section is a rest')
  else found.repeats(count, shape.bars, what)
  // What comes again is over as the section is, also what lasts for as long as it does.
  const isOver = ({ beat, beats, loose }: LaidWord): boolean =>
    loose === true && beat + beats > end - NEAR
  return all.map((word) => (isOver(word) ? { ...word, loose: false } : word))
}

/** A text about to be read into items, or nothing when it is no text, which is said. */
function textOf(
  text: unknown,
  velocity: number,
  found: Findings,
  words?: Words,
): NoteText | undefined {
  if (typeof text === 'string') return new NoteText(sideBySide(text), velocity, found, words)
  const thing = words?.thing ?? 'note'
  const example = words?.row ?? 'C4:1 r:0.5 [C4 E4 G4]:2'
  found.wrong(`${shown(text)} stands where ${thing}s should: they are text as in "${example}"`)
  return undefined
}

/** What a text says for a section. What is too short for it repeats, without its pickup. */
function inSection(reader: NoteText | undefined, shape: BarShape, found: Findings): LaidWord[] {
  const played = reader?.read() ?? []
  if (reader?.broken.size === 0) return laid(played, reader, shape, found)
  if (reader) checkBars(inBars(played), shape.beatsPerBar, reader, found)
  return []
}

/** What a text says by itself, as long as it is written: up to whole bars where there are bar lines. */
function byItself(
  reader: NoteText | undefined,
  beatsPerBar: number,
  found: Findings,
): { notes: LaidWord[]; beats: number } {
  const played = reader?.read() ?? []
  const bars = inBars(played)
  const lines = played.some(isLine)
  if (reader && (lines || reader.broken.size > 0)) checkBars(bars, beatsPerBar, reader, found)
  if (!reader || reader.broken.size > 0) return { notes: [], beats: 0 }
  if (bars.length === 0) found.mended(`holds no ${reader.called.thing}s, so nothing is played`)
  const { row, count } = inARow(bars, beatsPerBar)
  const tight = inARow(withoutFilled(bars, beatsPerBar), beatsPerBar).count
  // No section says here how many bars there should be, so it is told which way this was taken.
  if (tight < count) {
    const rests = `as an empty one is a rest here, also after a ${reader.called.thing} that could fill it`
    found.mended(`comes to ${count} bars, ${rests}: with those left out it comes to ${tight}`)
  }
  const items = row.flatMap(({ bar, beat }) => placed(bar, beat))
  const notes = joined(items, found, new Set())
  return { notes, beats: lines ? count * beatsPerBar : (bars.at(0)?.beats ?? 0) }
}

/**
 * The notes of a section written as text: `D4:1.5@80 [F4 A4]:2 r:1 | (C4:1 D4:1)*2`.
 * What is too short for the section repeats, without its pickup.
 */
export function readNotes(
  text: string,
  shape: BarShape,
  options: { velocity?: number } = {},
): Reading<BeatNote[]> {
  const found = new Findings()
  const value = inSection(textOf(text, options.velocity ?? VELOCITY.plain, found), shape, found)
  return { value, issues: found.list() }
}

/**
 * Notes written as text that have no place in a section yet: a motif, or a
 * line kept to be played when it is asked for. They are as long as they are
 * written, up to whole bars where there are bar lines, and nothing repeats.
 */
export function readPhrase(text: string, beatsPerBar: number): Reading<Phrase> {
  const found = new Findings()
  const value = byItself(textOf(text, VELOCITY.plain, found), beatsPerBar, found)
  return { value, issues: found.list() }
}

/** A word of a text in its place. */
export interface LaidWord extends BeatNote {
  /** No length was written for it, and it lasts for as long as it does. */
  readonly loose?: boolean
}

/**
 * A text of something other than notes. Where its shape says how many bars it
 * has, they are a section, and it repeats to fill them. Without, it is as long
 * as it is written.
 */
export function readWords(
  text: unknown,
  { bars, ...shape }: Omit<BarShape, 'bars'> & { readonly bars?: number },
  words: Words,
  options: { velocity?: number } = {},
): Reading<LaidWord[]> {
  const found = new Findings()
  const reader = textOf(text, options.velocity ?? VELOCITY.plain, found, words)
  const value =
    bars === undefined
      ? byItself(reader, shape.beatsPerBar, found).notes
      : inSection(reader, { ...shape, bars }, found)
  return { value, issues: found.list() }
}
