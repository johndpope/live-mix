// Chord symbols, and the chords of a section written as a line of them. A
// symbol is first brought to one spelling (`maj`, `M` and `Δ` are one word),
// so that what it means is worked out in one place. What it stands for is
// what is played: an eleventh leaves its third out, since the two would stand
// a semitone and an octave apart, and a thirteenth leaves its eleventh out.

import { editDistance } from '../names'
import { amount, counted, quoted, shown } from '../say'
import { barsOf, filled, Findings, MOST_NOTES, NEAR, readBeats, repeats } from './bars'
import { readPitchClass } from './pitch'
import { type BarShape, type Chord, type Reading, type TimedChord } from './types'

// --- One symbol -------------------------------------------------------------------

/** Every other way to write a part of a symbol, and the one it is read as. */
const SPELLINGS: readonly [RegExp, string][] = [
  [/♯/g, '#'],
  [/♭/g, 'b'],
  [/omit/gi, 'no'],
  // A dominant is what a number with nothing before it is, and alone it is a seventh.
  [/dom(?=7|9|11|13)/gi, ''],
  [/dom/gi, '7'],
  // `madd9` is a minor chord with a note added, and no `ma`.
  [/maj(?:or)?|ma(?!dd)/gi, 'M'],
  [/min(?:or)?|mi/gi, 'm'],
  [/dim|[°º]/gi, 'o'],
  [/aug/gi, '+'],
  [/sus/gi, 'sus'],
  [/add/gi, 'add'],
  [/alt/gi, 'alt'],
  // The triangle alone is a major seventh, and before a higher number it is the `maj` of it.
  // It is typed as three signs that look alike.
  [/[Δ∆△](?=9|11|13)/g, 'M'],
  [/[Δ∆△]7?/g, 'M7'],
  [/Ø/g, 'ø'],
]

const ROOT = /^([A-G][#b]?)(.*)$/s
const BASS = /\/([A-G][#b]?)$/
/**
 * What a symbol opens with: the kind of its triad, whether its seventh is
 * major, and its number. The `+5` of `C+5` is a raised fifth and not a kind.
 */
const HEAD = /^ ?(m|o|ø|[+-](?!5))? ?(M)?(6\/9|69|5|6|7|9|11|13)?/
/** What can follow, any of it and in any order. */
const MORE =
  /^(?:sus(?<sus>[24]?)|add(?<sign>[b#]?)(?<add>2|4|6|9|11|13)|no(?<no>[35])|(?<moved>[b#+-](?:5|9|11|13))|(?<alt>alt)|(?<raised>\+))/

/** Semitones above the root of each note a chord can have, as it stands when nothing moves it. */
const NATURAL: Readonly<Record<string, number>> = {
  ...{ 1: 0, 3: 4, 5: 7, 6: 9, 7: 10, 9: 14, 11: 17, 13: 21 },
  // An added second or fourth is the ninth or the eleventh by another name.
  ...{ 2: 14, 4: 17 },
}

/** The notes a symbol moves up or down by a semitone. */
const MOVED: Readonly<Record<string, readonly [degree: number, semitones: number]>> = {
  b5: [5, 6],
  '#5': [5, 8],
  b9: [9, 13],
  '#9': [9, 15],
  '#11': [11, 18],
  b13: [13, 20],
}

/** The notes of a chord while its symbol is read, by what they are called: 3 for its third. */
class Stack {
  private readonly notes = new Map<number, number[]>([[1, [0]]])
  private readonly moved = new Set<number>()

  set(degree: number, ...semitones: number[]): void {
    this.notes.set(degree, semitones)
  }

  has(degree: number, semitones?: number): boolean {
    const notes = this.notes.get(degree) ?? []
    return semitones === undefined ? notes.length > 0 : notes.includes(semitones)
  }

  add(degree: number, semitones: number): void {
    if (this.has(degree, semitones)) return
    this.notes.set(degree, [...(this.notes.get(degree) ?? []), semitones])
  }

  /** Puts a note in the place of the one that stood there, and the next beside it: `7b9#9` has both ninths. */
  move(degree: number, semitones: number): void {
    if (!this.moved.has(degree)) this.set(degree)
    this.moved.add(degree)
    this.add(degree, semitones)
  }

  tones(): number[] {
    return [...new Set([...this.notes.values()].flat())].sort((a, b) => a - b)
  }
}

/** The triad, the seventh and what is stacked on it. False when the head is none. */
function readHead(stack: Stack, kind = '', major = false, number = ''): boolean {
  const minor = kind === 'm' || kind === '-'
  const low = kind === 'o' || kind === 'ø'
  stack.set(3, minor || low ? 3 : 4)
  stack.set(5, low ? 6 : kind === '+' ? 8 : 7)
  if (kind === 'ø') stack.set(7, 10)
  if (number === '5') {
    stack.set(3)
    return kind === '' && !major
  }
  if (number.startsWith('6')) stack.set(6, 9)
  else if (number !== '') stack.set(7, major ? 11 : kind === 'o' ? 9 : 10)
  if (number !== '' && number !== '6' && number !== '7') stack.set(9, 14)
  if (number === '11') stack.set(11, 17)
  if (number === '13') stack.set(13, 21)
  return true
}

/** One thing a symbol says after its head. False when there is no such note. */
function readMore(stack: Stack, said: Readonly<Record<string, string | undefined>>): boolean {
  if (said.sus !== undefined) stack.move(3, said.sus === '2' ? 2 : 5)
  if (said.add !== undefined) {
    const by = said.sign === '#' ? 1 : said.sign === 'b' ? -1 : 0
    stack.add(Number(said.add), NATURAL[said.add] + by)
  }
  if (said.no !== undefined) stack.set(Number(said.no))
  if (said.raised !== undefined) stack.move(5, 8)
  if (said.alt !== undefined) {
    // Of the ways to alter a dominant, the one most often played: both the fifth and the ninth raised.
    stack.move(5, 8)
    stack.move(9, 15)
    if (!stack.has(7)) stack.set(7, 10)
  }
  if (said.moved === undefined) return true
  const name = said.moved.replace('+', '#').replace('-', 'b')
  if (!Object.hasOwn(MOVED, name)) return false
  stack.move(...MOVED[name])
  return true
}

/** The tones of what stands after a root, in the one spelling, or nothing when it is no chord. */
function tonesOf(written: string): number[] | undefined {
  const stack = new Stack()
  const head = HEAD.exec(written)
  if (!head || !readHead(stack, head[1], head[2] !== undefined, head[3])) return undefined
  let rest = written.slice(head[0].length)
  while (rest !== '') {
    // A number of its own after a bracket or a comma is one more note: `Cm7(11)`.
    const number = /^ (9|11|13)(?!\d)/.exec(rest)
    if (number) {
      stack.add(Number(number[1]), NATURAL[number[1]])
      rest = rest.slice(number[0].length)
      continue
    }
    rest = rest.replace(/^ /, '')
    const more = MORE.exec(rest)
    if (!more?.groups || !readMore(stack, more.groups)) return undefined
    rest = rest.slice(more[0].length)
  }
  if (head[3] === '11' && stack.has(3, 4) && stack.has(11, 17)) stack.set(3)
  return stack.tones()
}

/** The chord a symbol stands for (`Dm9`, `F#m7b5`, `C7(b9,#11)`, `A/C#`), or nothing when it is none. */
export function readChord(symbol: string): Chord | undefined {
  if (typeof symbol !== 'string') return undefined
  const plain = SPELLINGS.reduce((text, [from, to]) => text.replace(from, to), symbol.trim())
  const under = BASS.exec(plain)
  const [, name, rest] = ROOT.exec(under ? plain.slice(0, under.index) : plain) ?? []
  if (name === undefined) return undefined
  const tones = tonesOf(rest.replace(/[\s(),]+/g, ' ').trimEnd())
  const root = readPitchClass(name)
  if (!tones || root === undefined) return undefined
  return { symbol: symbol.trim(), root, tones, bass: readPitchClass(under?.[1] ?? name) ?? root }
}

/** The spellings a near miss is held against, the usual ones first. */
const USUAL = [
  ...['', 'm', '7', 'm7', 'maj7', '6', 'm6', '9', 'm9', 'maj9', 'sus4', 'sus2', 'add9', 'madd9'],
  ...['7sus4', '9sus4', 'dim', 'dim7', 'm7b5', 'aug', '6/9', '5', '11', 'm11', '13', 'm13'],
  ...['maj13', '7b9', '7#9', '7#11', '7b13', '7b5', '7#5', 'maj7#11', 'mMaj7', '7alt'],
]

/** A root or a bass as it should be written. Where B flat is called B, B is called H. */
const tidy = (letter: string, sign: string): string =>
  letter.toUpperCase().replace('H', 'B') + sign.toLowerCase()

/** Up to three symbols that can be read and are written most like `symbol`, the nearest first. */
export function nearestChords(symbol: string): string[] {
  if (typeof symbol !== 'string') return []
  const text = symbol.trim().slice(0, 40).replace(/♯/g, '#').replace(/♭/g, 'b')
  const bass = /\/([a-h])([#b]?)$/i.exec(text)
  const under = bass ? `/${tidy(bass[1], bass[2])}` : ''
  const head = /^([a-h])([#b]?)(.*)$/is.exec(text.slice(0, text.length - under.length))
  if (!head) return []
  // One that is longer than all of them is held to them by how it begins.
  const asked = head[3].replace(/[\s(),]+/g, '').slice(0, 8)
  // With more than half of its signs wrong it was meant as something else.
  const most = Math.max(1, Math.floor(asked.length / 2))
  return USUAL.filter((kind) => Math.abs(kind.length - asked.length) <= most)
    .map((kind) => ({ kind, apart: editDistance(asked, kind) }))
    .filter(({ apart }) => apart <= most)
    .sort((a, b) => a.apart - b.apart)
    .slice(0, 3)
    .map(({ kind }) => tidy(head[1], head[2]) + kind + under)
}

// --- A progression ----------------------------------------------------------------

/** A chord of a bar before its place is known. */
interface Slot {
  readonly written: string
  readonly chord: Chord | null
  readonly beats?: number
}

/** What a bar holds between spaces and commas. Brackets keep together what is in them. */
function itemsOf(bar: string): string[] {
  const items: string[] = []
  let from = 0
  let open = false
  for (let at = 0; at <= bar.length; at += 1) {
    const sign = at < bar.length ? bar[at] : ' '
    if (sign === '(') open = true
    else if (sign === ')' || at === bar.length) open = false
    // The comma of `C7b9,#11` is inside a symbol too.
    const inside = open || (sign === ',' && /^,[#b♯♭]\d/.test(bar.slice(at, at + 3)))
    if (inside || !/[\s,]/.test(sign)) continue
    if (at > from) items.push(bar.slice(from, at))
    from = at + 1
  }
  return items
}

const isNoChord = (symbol: string): boolean =>
  symbol === '-' || symbol === 'r' || symbol.replaceAll('.', '').toUpperCase() === 'NC'

function readSlot(item: string, bar: number, found: Findings): Slot {
  const colon = item.lastIndexOf(':')
  const symbol = colon < 0 ? item : item.slice(0, colon)
  const beats = colon < 0 ? undefined : readBeats(item.slice(colon + 1))
  if (symbol === '') {
    found.wrong(`${quoted(item)} stands alone, and belongs right after a chord: Dm9:2`, bar)
    return { written: item, chord: null }
  }
  if (colon >= 0 && beats === undefined) {
    found.wrong(`${quoted(item)} has a length that is no number of beats over 0, as in Dm9:2`, bar)
  }
  if (isNoChord(symbol)) return { written: symbol, chord: null, beats }
  const chord = readChord(symbol)
  if (!chord) {
    const told =
      symbol === '%'
        ? '"%" lets the chord before go on for a whole bar, so it stands alone in its bar'
        : `${quoted(symbol)} is no chord that can be read: one is written as in Dm9, F#m7b5 or A/C#, its length in beats as in Dm9:2, and none as N.C.`
    found.wrong(told, bar, () => nearestChords(symbol))
  }
  return { written: symbol, chord: chord ?? null, beats }
}

/** The length of each chord of a bar: its own, or an even share of what the others leave. */
function shared(
  slots: readonly Slot[],
  beatsPerBar: number,
  bar: number,
  found: Findings,
): number[] {
  const open = slots.filter((slot) => slot.beats === undefined)
  const taken = slots.reduce((sum, slot) => sum + (slot.beats ?? 0), 0)
  const left = beatsPerBar - taken
  const last = slots[slots.length - 1].written
  const fits = open.length > 0 ? left > NEAR : left > -NEAR
  if (!fits) {
    const none = open.length > 0 ? `, which leaves none for ${quoted(open[0].written)}` : ''
    const long = slots.some(({ beats = 0 }) => beats > beatsPerBar + NEAR)
    const how = long ? ', and a chord goes on into the next bar as in Dm9 | %' : ''
    const written = slots.map((slot) => slot.written).join(' ')
    found.wrong(
      `the chords ${quoted(written)} take ${counted(taken, 'beat')} where the bar has ${amount(beatsPerBar)}${none}${how}`,
      bar,
    )
    return slots.map(() => beatsPerBar / slots.length)
  }
  if (open.length > 0) return slots.map((slot) => slot.beats ?? left / open.length)
  if (left > NEAR) {
    found.mended(
      `the chords take ${counted(taken, 'beat')} where the bar has ${amount(beatsPerBar)}, so ${quoted(last)} lasts ${amount(left)} longer`,
      bar,
    )
  }
  return slots.map((slot, i) => (slot.beats ?? 0) + (i === slots.length - 1 ? left : 0))
}

/** The text of each bar of a progression. None, and an issue, when it is no text. */
function writtenBars(text: unknown, found: Findings): string[] {
  const given: unknown[] = Array.isArray(text) ? text : [text]
  const texts = given.filter((bar) => typeof bar === 'string')
  if (texts.length < given.length) {
    const odd = given.find((bar) => typeof bar !== 'string')
    found.wrong(
      `${shown(odd)} stands where chords should: they are text as in "Dm9 | G7", or a list with the text of each bar`,
    )
    return []
  }
  const barred = Array.isArray(text) || texts[0].includes('|')
  const bars = barred ? texts.flatMap(barsOf) : itemsOf(texts[0])
  if (bars.length === 0) found.mended('holds no chords, so there are none to follow')
  if (!barred && bars.slice(1, -1).includes('-')) {
    found.mended('each "-" was read as a bar with no chord, since bars are set apart with |')
  }
  return bars
}

/** How many bars a progression is written out for: 0 for what is none. */
export function barsOfChords(text: unknown): number {
  return writtenBars(text, new Findings()).length
}

/**
 * The chords of a section, from `Dm9 | Bbmaj7 G7:1 | % | N.C.` or a list with
 * the text of each bar. Too few bars repeat, and a text with no bar line
 * gives each chord a bar. They begin at the section's first bar, also where a
 * pickup stands before it.
 */
export function readChords(
  text: string | readonly string[],
  shape: BarShape,
): Reading<TimedChord[]> {
  const found = new Findings()
  const { beatsPerBar } = shape
  const chords: TimedChord[] = []
  const bars = writtenBars(text, found)
  const goOn = (): boolean => {
    const before = chords.pop()
    if (before) chords.push({ ...before, beats: before.beats + beatsPerBar })
    return before !== undefined
  }

  bars.forEach((written, index) => {
    const bar = index + 1
    const start = index * beatsPerBar
    const items = itemsOf(written)
    if (items.length === 0) {
      const went = goOn()
      if (!went) chords.push({ beat: start, beats: beatsPerBar, chord: null })
      found.mended(went ? 'is empty, so the chord before goes on' : 'is empty: no chord', bar)
      return
    }
    if (items.length === 1 && items[0] === '%') {
      if (goOn()) return
      found.wrong('"%" lets the chord before go on, and there is none before it', bar)
      chords.push({ beat: start, beats: beatsPerBar, chord: null })
      return
    }
    const slots = items.map((item) => readSlot(item, bar, found))
    let beat = start
    shared(slots, beatsPerBar, bar, found).forEach((beats, i) => {
      chords.push({ beat, beats, chord: slots[i].chord })
      beat += beats
    })
  })

  if (bars.length > shape.bars) {
    const alone = typeof text === 'string' && !text.includes('|')
    const why = alone ? ', since each chord has a bar of its own where there is no |' : ''
    found.wrong(
      `${counted(bars.length, 'bar')} of chords stand where the section has ${shape.bars}${why}`,
    )
  } else if (bars.length > 0 && bars.length < shape.bars) {
    found.mended(repeats(bars.length, shape.bars, ' of chords'))
  }
  const count = Math.max(1, bars.length)
  if (chords.length * (shape.bars / count) > MOST_NOTES) {
    found.wrong('comes to more than 20,000 chords, which is the most there can be')
    return { value: [], issues: found.list() }
  }
  const value = filled(chords, count * beatsPerBar, shape.bars * beatsPerBar)
  return { value, issues: found.list() }
}
