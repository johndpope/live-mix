// Notes written as short text, or as an exact list, turned into notes in
// beats. A bar line in the text is a check and not a separator: it says where
// the writer thought the bar ended, so a miscount is found where it was made
// and not by ear at the end of the section.

import { nearestNames } from '../names'
import { amount, counted, quoted, shown } from '../say'
import { filled, Findings, MOST_NOTES, NEAR, readBeats, repeats, sideBySide } from './bars'
import { nearestPitches, pitchName, readPitch, readPitchClass } from './pitch'
import {
  type BarShape,
  type BeatNote,
  DYNAMICS,
  type Phrase,
  type Reading,
  VELOCITY,
} from './types'

// --- Notes as text ----------------------------------------------------------------

const TOO_MANY = 'comes to more than 20,000 notes and rests, which is the most there can be'
const MOST_DEEP = 8
const MOST_TIMES = 64
const GROUP = 'as in (C4:1 D4:1)*2'
const TO_ITS_END =
  'cannot be read to its end: after a note stand its length, how hard it is and ~ for a tie, as in C4:2@80~'
const SEVERAL =
  'holds more than one note: struck together they are written as in [C4 E4]:2, and one after the other with a space between them'

/**
 * What is said of a note or a chord. A bracket with one word in it, and no
 * space before it, is part of that, or the 2 of `C4(2)` would be a MIDI note.
 */
const SAID = String.raw`(?:[^\s,|()[\]~]|\([^\s,|()[\]]*\)|\[[^\s,|()[\]]*\])*~?`
/**
 * What a text is made of: bar lines, the two ends of a group, a chord and a
 * note, each with all that is said of it. The sign of a tie ends a note, with
 * or without a space after it.
 */
const TOKEN = new RegExp(
  String.raw`\|+|\(|\)(?:\s*\*\s*\d*)?[^\s,|()[\]~]*~?|\[[^[\]|()]*\]?${SAID}|\]|[^\s,|()[\]~]${SAID}|~`,
  'g',
)
/** A word that was meant as one note, right or wrong, so that it is known to take up time. */
const LIKE_NOTE = /^(?:[a-h][#♯b♭x]{0,2}-?\d*|\d+)$/i
/** A note that goes on with what belongs to none, as `C4/4` does, and one that goes on with another. */
const GOES_ON = /^[a-g][#♯b♭x]{0,2}(?:-1|\d)\D/i
const GOES_ON_AS_NOTE = /^[a-g][#♯b♭x]{0,2}(?:-1|\d)[\W_]*[a-g][#♯b♭x]{0,2}(?:-1|\d)/i
const REST = /^(?:rest|r|z|[-._])$/i
/** What is played, with how often right after it: `C4:1*4`, or `C4:1x4`. */
const AGAIN = /^([^(]+\*|[^(]*[\d\]][x×])(\d+)$/i
/** What can stand alone where it belongs right after something else, and after what. */
const ALONE: readonly [RegExp, string][] = [
  [/^:$/, 'a note, as in C4:2. Bars that come again are a group, as in (C4:4 | D4:4)*2'],
  [/^:/, 'a note, as in C4:2'],
  [/^@/, 'a note, as in C4@80'],
  [/^~/, 'a note, as in C4:2~, and a rest is written r'],
  [/^[x×*]\d+$/i, `a group, ${GROUP}`],
]

/** What stands at one time: notes struck together, or a rest when there are none. */
interface Item {
  readonly notes: readonly number[]
  readonly beats: number
  readonly velocity: number
  readonly tied: boolean
  readonly text: string
  /** The bar it was written in. */
  readonly bar: number
  /** False when it cannot be told how long it was meant to be: its bar is then not counted. */
  readonly sure: boolean
}

/** A bar line. One that stands right after another closes a bar with nothing in it. */
interface Line {
  readonly bar: number
  readonly empty: boolean
}

type Played = Item | Line

const isLine = (played: Played): played is Line => 'empty' in played

/** A group while it stands open, and the text itself, which is the first of them. */
interface Group {
  readonly items: Played[]
  /** Its notes, its rests and its lines, counted before any is copied. */
  size: number
  readonly bar: number
  /** Whether it begins where a bar does. */
  readonly whole: boolean
}

/** A level from 1 to 127, or as a share of full, as a velocity. Nothing when it is neither. */
function readLevel(level: number, share: boolean): number | undefined {
  if (share) return level > 0 && level <= 1 ? level : undefined
  return Number.isInteger(level) && level >= 1 && level <= 127 ? level / 127 : undefined
}

/** Why a word is no note. `besides` is what else could have stood there. */
function noNote(word: string, besides = ''): string {
  if (readPitchClass(word) !== undefined) return `"${word}" needs its octave, as in ${word}4`
  const name = /^([^\d-]{0,3})-?\d+$/.exec(word)?.[1]
  if (name === '' || (name !== undefined && readPitchClass(name) !== undefined)) {
    return `${quoted(word)} is outside the notes there are, C-1 to G9 or 0 to 127`
  }
  return `${quoted(word)} is no note, which is a letter from A to G with its octave, as in C4 or F#3${besides}`
}

/** A text while it is read into items in the order they are played, its groups written out. */
class NoteText {
  /** Each bar as it was written, for a message. */
  readonly bars = new Map<number, string>()
  /** The bars with a bracket in them that cannot be made out, so that nobody knows what they should hold. */
  readonly broken = new Set<number>()
  private readonly open: Group[] = [{ items: [], size: 0, bar: 1, whole: true }]
  /** What was mended and has been said. */
  private readonly told = new Set<string>()
  private bar = 1
  private barFrom = 0
  /** Whether anything stands in the bar yet. */
  private begun = false
  /** The length written last, or nothing when nobody can read it. */
  private beats: number | undefined = 1
  /** Whether it comes to more than there can be: then nothing of it is kept. */
  private full = false

  constructor(
    private readonly text: string,
    private readonly velocity: number,
    private readonly found: Findings,
  ) {}

  /** The items, those of a group that cannot be made out once. None when they come to too much. */
  read(): readonly Played[] {
    let before = ''
    for (const { 0: token, index } of this.text.matchAll(TOKEN)) {
      const sign = token[0]
      if (sign === '|') this.line(token, index, before === '|')
      else if (sign === '(') this.group()
      else if (sign === ')') this.groupEnd(token)
      else if (sign === ']') {
        this.found.wrong('a ] closes no [, and a chord is written as in [C4 E4]:2', this.bar)
      } else if (sign === '[') this.chord(this.once(token))
      else this.word(this.once(token))
      before = sign
    }
    this.bars.set(this.bar, this.text.slice(this.barFrom))
    const { bar } = this.open[this.open.length - 1]
    if (this.open.length > 1) this.break(`a ( is not closed with a ), ${GROUP}`, bar)
    return this.full ? [] : this.open.flatMap(({ items }) => items)
  }

  private break(message: string, bar = this.bar, near?: () => readonly string[]): void {
    this.broken.add(bar)
    this.found.wrong(message, bar, near)
  }

  private tooMuch(message: string): void {
    this.full = true
    this.break(message)
  }

  /** Says what was mended once, however often it stands in the text. */
  private mended(what: string, message: string): void {
    if (this.told.has(what)) return
    this.told.add(what)
    this.found.mended(message, this.bar)
  }

  /** A note, a chord or a rest without how often it says it is played, which only a group can say. */
  private once(token: string): string {
    const [, what, times] = AGAIN.exec(token) ?? []
    if (what === undefined) return token
    const played = what.slice(0, -1)
    this.break(
      `${quoted(token)} says how often it is played, and only a group can, ${GROUP}`,
      this.bar,
      () => [`(${played})*${times}`],
    )
    return played
  }

  /** Where the next items go, or nothing when there is no room for so many more. */
  private into(size: number): Played[] | undefined {
    const group = this.open[this.open.length - 1]
    group.size += size
    if (group.size > MOST_NOTES && !this.full) this.tooMuch(TOO_MANY)
    return this.full ? undefined : group.items
  }

  private line(token: string, index: number, empty: boolean): void {
    this.into(1)?.push({ bar: this.bar, empty })
    const written = this.text.slice(this.barFrom, index)
    this.barFrom = index + token.length
    // One before anything was written, or after a group that ended on one, closes no bar.
    if (!empty && !this.begun) return
    this.bars.set(this.bar, written)
    this.bar += 1
    this.begun = false
  }

  private group(): void {
    if (this.open.length === MOST_DEEP + 1) {
      this.tooMuch(
        `groups stand more than ${MOST_DEEP} deep in each other, which is the most there can be`,
      )
    }
    this.open.push({ items: [], size: 0, bar: this.bar, whole: !this.begun })
  }

  private groupEnd(token: string): void {
    const group = this.open.length > 1 ? this.open.pop() : undefined
    if (!group) {
      this.break(`a ) closes no (, and a group is written ${GROUP}`)
      return
    }
    const written = /^\)(?:\s*\*\s*(\d+))?$/.exec(token)
    let times = written ? Number(written[1] ?? 1) : 0
    if (times < 1 || times > MOST_TIMES) {
      // What has a length or a tie is a chord, which stands in other brackets.
      const chord = /^\)[:@~]/.test(token) ? ', and a chord is written as in [C4 E4]:2' : ''
      this.break(
        `${quoted(token)} ends a group: after it stands * and how often it is played, 1 to ${MOST_TIMES}, ${GROUP}${chord}`,
      )
      times = 1
    }
    // Bars that repeat have a line between one time and the next, though none is written there.
    const inBars = group.whole && group.items.some(isLine)
    const into = this.into((group.size + (inBars ? 1 : 0)) * times)
    for (let i = 0; into && i < times; i += 1) {
      if (inBars && i > 0) into.push({ bar: this.bar, empty: false })
      for (const item of group.items) into.push(item)
    }
  }

  private chord(token: string): void {
    const end = token.indexOf(']')
    const words = token
      .slice(1, end)
      .split(/[\s,]+/)
      .filter((word) => word !== '')
    const said = token.slice(end + 1)
    if (end < 0) this.found.wrong(`${quoted(token)} is not closed with a ]`, this.bar)
    else if (words.length === 0) {
      this.found.wrong(`${quoted(token)} holds no notes: a rest is written r`, this.bar)
    } else if (words.some((word) => /[:@~]/.test(word))) {
      this.found.wrong(
        `${quoted(token)} says how long or how hard inside the bracket, and it stands after it: [C4 E4]:2@80`,
        this.bar,
      )
    } else {
      const where = ` in ${quoted(token.slice(0, end + 1))}`
      this.item(
        token,
        said,
        words.map((word) => this.note(word, where)),
        true,
      )
      return
    }
    this.item(token, end < 0 ? '' : said, [], false)
  }

  private word(token: string): void {
    const alone = ALONE.find(([sign]) => sign.test(token))
    const head = token.split(/[:@~]/, 1)[0]
    const said = token.slice(head.length)
    if (alone) {
      const message = `${quoted(token)} stands alone, and belongs right after ${alone[1]}`
      this.found.wrong(message, this.bar)
      this.item(token, '', [], false)
    } else if (REST.test(head)) {
      if (head !== 'r') this.mended(head, `"${head}" was read as a rest, which is written r`)
      this.item(token, said, [], true)
    } else this.item(token, said, [this.note(head)], LIKE_NOTE.test(head))
  }

  /** The note a word names, or nothing, which is said. */
  private note(word: string, where = ''): number | undefined {
    const note = readPitch(word)
    if (note !== undefined) return note
    const several = GOES_ON_AS_NOTE.test(word)
    // In the brackets of a chord a note has nothing after it, and a rest is no part of one.
    const why =
      where === '' && GOES_ON.test(word)
        ? `${quoted(word)} ${several ? SEVERAL : TO_ITS_END}`
        : noNote(word, where === '' ? ', and no rest, which is written as in r:1' : '') + where
    this.found.wrong(why, this.bar, () => nearestPitches(word))
    return undefined
  }

  /** Reads what is said of a note, a chord or a rest, and puts it all in its place. */
  private item(
    text: string,
    said: string,
    notes: readonly (number | undefined)[],
    known: boolean,
  ): void {
    const { bar } = this
    const [length, ...lengths] = said.match(/:[^:@~]*/g) ?? []
    const [level, ...levels] = said.match(/@[^:@~]*/g) ?? []
    const read = /^(?:[:@~][^([]*)?$/.test(said) && lengths.length + levels.length === 0
    const beats = read && length !== undefined ? readBeats(length.slice(1)) : undefined
    if (!read) this.found.wrong(`${quoted(text)} ${TO_ITS_END}`, bar)
    else if (length !== undefined && beats === undefined) {
      this.found.wrong(
        `${quoted(text)} has a length that is no number of beats over 0, as in C4:1.5 or C4:1/3`,
        bar,
      )
    }
    // A length holds for what comes after it. After one that nobody can read, in a bracket or not,
    // none is known until the next is written.
    if (/:|.[([]/.test(text)) this.beats = beats
    const velocity = level === undefined || !read ? this.velocity : this.level(level.slice(1), text)
    this.into(Math.max(1, notes.length))?.push({
      notes: notes.filter((note) => note !== undefined),
      beats: this.beats ?? 1,
      velocity,
      tied: said.endsWith('~'),
      text,
      bar,
      sure: read && this.beats !== undefined && (known || beats !== undefined),
    })
    this.begun = true
  }

  private level(written: string, text: string): number {
    if (Object.hasOwn(DYNAMICS, written)) return DYNAMICS[written] / 127
    const level = /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(written) ? Number(written) : NaN
    const share = written.includes('.') && level <= 1
    const velocity = readLevel(level, share)
    if (velocity === undefined) {
      this.found.wrong(
        `${quoted(text)} has a level that is no whole number from 1 to 127 and no mark from ppp to fff, as in C4@80 or C4@mf`,
        this.bar,
      )
    } else if (share) {
      const read = Math.max(1, Math.round(velocity * 127))
      this.mended(
        'share',
        `the level in ${quoted(text)} was read as a share of full, @${read}: levels go from 1 to 127`,
      )
    }
    return velocity ?? this.velocity
  }
}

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

/**
 * How many bars one takes up: more than one where a note, a chord or a rest
 * stands alone in it and lasts that many, as in `C4:8 | D4:4`.
 */
function barsIn({ items, beats }: Bar, beatsPerBar: number): number {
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

/** The notes of items in a row, those that a tie holds together as one. */
function joined(row: readonly Placed[], found: Findings, told: Set<Item>): BeatNote[] {
  const notes: { beat: number; beats: number; note: number; velocity: number }[] = []
  let tied: Item | undefined
  /** Where the notes stand in the list that the item before holds over. */
  let held = new Map<number, number>()
  const letGo = (): void => {
    if (!tied || told.has(tied)) return
    told.add(tied)
    const names = tied.notes.map((note) => pitchName(note)).join(' or ') || 'note'
    const what = `the ~ of ${quoted(tied.text)} has no ${names} after it to join`
    found.mended(`${what}, and was left out`, tied.bar)
  }
  for (const { item, beat } of row) {
    const holds = new Map<number, number>()
    if (!item.notes.some((note) => held.has(note))) letGo()
    for (const note of item.notes) {
      let at = held.get(note)
      if (at === undefined) {
        at = notes.push({ beat, beats: item.beats, note, velocity: item.velocity }) - 1
      } else notes[at].beats = beat + item.beats - notes[at].beat
      if (item.tied) holds.set(note, at)
    }
    tied = item.tied ? item : undefined
    held = holds
  }
  letGo()
  return notes
}

/** How what was most likely meant is written, where a bar that does not come out even shows it. */
function slipIn(items: readonly Item[], left: number, beatsPerBar: number): string {
  if (items.some(({ notes, beats }) => notes.length > 0 && beats > beatsPerBar + NEAR)) {
    return `, and a note goes on into the next bar as in C4:${amount(beatsPerBar)}~ | C4:1`
  }
  // So little is what a decimal in the place of a third leaves.
  return Math.abs(left) < 0.01 ? ', and a third of a beat is written 1/3' : ''
}

/** Holds each bar to the beats it should have, once for each bar that was written. */
function checkBars(
  bars: readonly Bar[],
  beatsPerBar: number,
  { bars: written, broken }: NoteText,
  found: Findings,
): void {
  const told = new Set(broken)
  for (const each of bars) {
    const { items, bar, beats, sure } = each
    const left = beatsPerBar * barsIn(each, beatsPerBar) - beats
    if (items.length === 0 || !sure || Math.abs(left) <= NEAR || told.has(bar)) continue
    told.add(bar)
    const holds = `holds ${counted(beats, 'beat')} where ${amount(beatsPerBar)} fit`
    const text = quoted(written.get(bar) ?? '') + slipIn(items, left, beatsPerBar)
    if (left < 0) found.wrong(`${holds}: ${text}`, bar)
    // Where a group is broken it may be what a short bar lacks, and one that is too long is so anyway.
    else if (broken.size === 0) {
      found.mended(`${holds}, so a rest of ${amount(left)} was added at its end: ${text}`, bar)
    }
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
): BeatNote[] {
  const { beatsPerBar, pickup = 0 } = shape
  const bars = inBars(played)
  if (bars.length === 0) {
    found.mended('holds no notes, so nothing is played')
    return []
  }
  const run = played.some(isLine) ? undefined : bars[0]
  const begins = !run && pickup > 0 && bars[0].sure && bars[0].beats <= pickup + NEAR
  const early = begins ? bars.shift() : undefined
  const inRow = inARow(bars, beatsPerBar)
  const count = run ? Math.max(1, Math.ceil(run.beats / beatsPerBar - NEAR)) : inRow.count
  if (!run) checkBars(bars, beatsPerBar, text, found)

  const told = new Set<Item>()
  const rest = inRow.row.flatMap(({ bar, beat }) => placed(bar, beat))
  const first = joined([...(early ? placed(early, -early.beats) : []), ...rest], found, told)
  // A note that is held over from the pickup is struck the next time round.
  const again = early ? joined(rest, found, told) : first
  // How long it is cannot be told: what is wrong in it has been said.
  if (run && !run.sure) return []

  if (count > shape.bars) {
    const beats = run ? `${counted(run.beats, 'beat')}, which is ` : ''
    const after = early ? ' after its pickup' : ''
    found.wrong(
      `holds ${beats}${counted(count, 'bar')}${after} where the section has ${shape.bars}`,
    )
    return []
  }
  if (again.length * (shape.bars / Math.max(1, count)) > MOST_NOTES) {
    found.wrong(`${TOO_MANY}, when it fills the section`)
    return []
  }
  const left = run ? count * beatsPerBar - run.beats : 0
  if (run && left > NEAR) {
    const holds = `holds ${counted(run.beats, 'beat')}`
    found.mended(
      `${holds}, so a rest of ${amount(left)} was added to fill ${counted(count, 'bar')}`,
    )
  }
  if (count === 0) found.mended('holds its pickup and no bar after it, so the section is a rest')
  else if (count < shape.bars) found.mended(repeats(count, shape.bars))
  return filled(first, Math.max(1, count) * beatsPerBar, shape.bars * beatsPerBar, again)
}

/** A text about to be read into items, or nothing when it is no text, which is said. */
function textOf(text: unknown, velocity: number, found: Findings): NoteText | undefined {
  if (typeof text === 'string') return new NoteText(sideBySide(text), velocity, found)
  found.wrong(
    `${shown(text)} stands where notes should: they are text as in "C4:1 r:0.5 [C4 E4 G4]:2"`,
  )
  return undefined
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
  const reader = textOf(text, options.velocity ?? VELOCITY.plain, found)
  const played = reader?.read() ?? []
  let value: BeatNote[] = []
  if (reader?.broken.size === 0) value = laid(played, reader, shape, found)
  else if (reader) checkBars(inBars(played), shape.beatsPerBar, reader, found)
  return { value, issues: found.list() }
}

/**
 * Notes written as text that have no place in a section yet: a motif, or a
 * line kept to be played when it is asked for. They are as long as they are
 * written, up to whole bars where there are bar lines, and nothing repeats.
 */
export function readPhrase(text: string, beatsPerBar: number): Reading<Phrase> {
  const found = new Findings()
  const reader = textOf(text, VELOCITY.plain, found)
  const played = reader?.read() ?? []
  const bars = inBars(played)
  const lines = played.some(isLine)
  if (reader && (lines || reader.broken.size > 0)) checkBars(bars, beatsPerBar, reader, found)
  if (!reader || reader.broken.size > 0) {
    return { value: { notes: [], beats: 0 }, issues: found.list() }
  }
  if (bars.length === 0) found.mended('holds no notes, so nothing is played')
  const { row, count } = inARow(bars, beatsPerBar)
  const items = row.flatMap(({ bar, beat }) => placed(bar, beat))
  const notes = joined(items, found, new Set())
  const beats = lines ? count * beatsPerBar : (bars.at(0)?.beats ?? 0)
  return { value: { notes, beats }, issues: found.list() }
}

// --- Notes as a list ---------------------------------------------------------------

const FIELDS = ['at', 'beats', 'note', 'velocity']

/** What an entry of a list says, by the names of its fields. Nothing when it is no entry. */
function fieldsOf(entry: unknown): Record<string, unknown> | undefined {
  if (!Array.isArray(entry)) {
    return typeof entry === 'object' && entry !== null ? { ...entry } : undefined
  }
  if (entry.length < 3 || entry.length > 4) return undefined
  return Object.fromEntries(entry.map((value, i) => [FIELDS[i], value]))
}

const isShare = (level: unknown): boolean => typeof level === 'number' && level > 0 && level < 1

/**
 * The notes of a section as an exact list, each `[at, beats, note, velocity]`
 * or an object of those names. It is played once, and a note may ring past
 * the section's end.
 */
export function readNoteList(list: unknown, shape: BarShape): Reading<BeatNote[]> {
  const found = new Findings()
  const value: BeatNote[] = []
  const example = '[[0, 1, "C4"], [1, 0.5, "E4", 80]]'
  if (!Array.isArray(list) || list.length > MOST_NOTES) {
    const most = Array.isArray(list) ? ` of ${MOST_NOTES} notes at most` : ' of notes'
    found.wrong(`${shown(list)} stands where a list${most} should, as in ${example}`)
    return { value, issues: found.list() }
  }
  if (list.length === 0) found.mended('holds no notes, so nothing is played')
  const entries = list.map(fieldsOf)
  // JSON writes 1.0 as 1: beside a level of 0.8 it is full, and alone the softest there is.
  const share = entries.find((entry) => isShare(entry?.velocity))?.velocity
  if (share !== undefined) {
    found.mended(`a velocity of ${shown(share)} was read as a share of full: it goes from 1 to 127`)
  }
  const end = shape.bars * shape.beatsPerBar

  entries.forEach((entry, index) => {
    let right = true
    const wrong = (message: string, near?: () => readonly string[]): void => {
      right = false
      found.wrong(`entry ${index + 1}: ${message}`, undefined, near)
    }
    if (!entry) {
      wrong(`is ${shown(list[index])}, where a note should be, as in ${example}`)
      return
    }
    const { at, beats, note, velocity, ...others } = entry
    for (const key of Object.keys(others)) {
      wrong(`has ${quoted(key)}, and takes at, beats, note and velocity`, () =>
        nearestNames(key, FIELDS),
      )
    }
    if (typeof at !== 'number' || !Number.isFinite(at)) {
      wrong(`begins at ${shown(at)}, where the beats from the start of the section should be`)
    } else if (at < -(shape.pickup ?? 0) - NEAR) {
      wrong(`begins at beat ${amount(at)}, before the section and its pickup`)
    } else if (at >= end - NEAR) {
      wrong(`begins at beat ${amount(at)}, and the section ends at ${amount(end)}, counted from 0`)
    }
    if (typeof beats !== 'number' || !(beats > 0 && Number.isFinite(beats))) {
      wrong(`lasts ${shown(beats)}, where a number of beats over 0 should be`)
    }
    const word = typeof note === 'number' ? String(note) : note
    const pitch = typeof word === 'string' ? readPitch(word) : undefined
    if (typeof word !== 'string') {
      wrong(`plays ${shown(note)}, where a note should be, as in "C4" or 60`)
    } else if (pitch === undefined) wrong(noNote(word), () => nearestPitches(word))
    let level: number | undefined = VELOCITY.plain
    if (velocity !== undefined) {
      const full = share !== undefined && Number(velocity) <= 1
      level = typeof velocity === 'number' ? readLevel(velocity, full) : undefined
    }
    if (level === undefined) {
      wrong(`has a velocity of ${shown(velocity)}, where a whole number from 1 to 127 should be`)
    }
    if (!right || pitch === undefined || level === undefined) return
    value.push({ beat: Number(at), beats: Number(beats), note: pitch, velocity: level })
  })
  return { value: value.sort((a, b) => a.beat - b.beat), issues: found.list() }
}
