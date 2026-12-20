// Written music as text, read into what stands in it one after another: notes,
// chords, rests and bar lines, with its groups written out. Something else can
// be written the same way, as the pieces a recording is cut into are. Then
// `Words` tells what a word of it stands for.

import { quoted } from '../say'
import { type Findings, MOST_NOTES, readBeats } from './bars'
import { nearestPitches, pitchName, readPitch, readPitchClass } from './pitch'
import { DYNAMICS } from './types'

/** What one is called, and how one, two in a row and two bars of them are written: for what is said of a text. */
interface Called {
  readonly thing: string
  readonly one: string
  readonly row: string
  readonly bars: string
}

/** What a word stands for. */
export interface Word {
  /** A number its reader knows it by, which stands in the place of a note. */
  readonly note: number
  /** The beats it takes where no length is written. */
  readonly beats: number
  /**
   * It lasts for as long as it does, whatever the bar: alone in one it takes
   * as many as it needs, and the last of a row may go on after its section.
   */
  readonly loose?: boolean
}

/**
 * Something other than notes that is written as they are, with the same bars,
 * groups, rests and levels. Each has a length of its own, so one that is
 * written holds for that one alone, and there are no chords and no ties.
 */
export interface Words extends Called {
  readonly read: (word: string) => Word | { readonly wrong: string }
  /** What is said where the brackets of a chord stand, where a tie does, and of a bar that does not come out even. */
  readonly together: string
  readonly longer: string
  readonly takes: string
}

const NOTES: Called = { thing: 'note', one: 'C4', row: 'C4:1 D4:1', bars: 'C4:4 | D4:4' }

/** That a text comes to more than there can be. */
export const tooMany = ({ thing }: Called): string =>
  `comes to more than 20,000 ${thing}s and rests, which is the most there can be`

/** How deep groups can stand in each other, and how often one can be played. */
export const MOST_DEEP = 8
export const MOST_TIMES = 64
const SEVERAL =
  'holds more than one note: struck together they are written as in [C4 E4]:2, and one after the other with a space between them'

/**
 * What is said of a note or a chord. A bracket with one word in it, and no
 * space before it, is part of that, or the 2 of `C4(2)` would be a MIDI note.
 */
const SAYS = String.raw`(?:[^\s,|()[\]~]|\([^\s,|()[\]]*\)|\[[^\s,|()[\]]*\])*`
/** All of that with the sign of a tie, which ends it. A length or a level right behind the sign is of the same note. */
const SAID = String.raw`${SAYS}(?:~[:@][^\s,|()[\]~]${SAYS})*~?`
/** Where the sign of a tie can stand in that, and the brackets, in which it is none. */
const TIE = /\([^()]*\)|\[[^[\]]*(?:\]|$)|~(?=[:@]|$)/g
/** How often something is played, with a space in it. */
const TIMES = String.raw`[xX×*]\s+\d+(?![^\s,|()])`
/**
 * What a text is made of: bar lines, the two ends of a group, a chord and a
 * note, each with all that is said of it. The sign of a tie ends a note, with
 * or without a space after it.
 */
const TOKEN = new RegExp(
  String.raw`\|+|\(|\)(?:\s*\*\s*\d*)?[^\s,|()[\]~]*~?|\[[^[\]|()]*\]?${SAID}|\]|${TIMES}|[^\s,|()[\]~]${SAID}|~`,
  'g',
)
/** A word that was meant as one note, right or wrong, so that it is known to take up time. */
const LIKE_NOTE = /^(?:[a-h][#♯b♭x]{0,2}-?\d*|\d+)$/i
/** A note that goes on with what belongs to none, as `C4/4` does, and one that goes on with another. */
const GOES_ON = /^[a-g][#♯b♭x]{0,2}(?:-1|\d)\D/i
const GOES_ON_AS_NOTE = /^[a-g][#♯b♭x]{0,2}(?:-1|\d)[\W_]*[a-g][#♯b♭x]{0,2}(?:-1|\d)/i
const REST = /^(?:rest|r|z|[-._])$/i
/** What stands before the rest of a length that has a comma for its point, as `C4:1,` does in `C4:1,5`. */
const BEGUN_LENGTH = /[a-z\]][^\s,|()]*:\d+,$/i
/** What stands before a second number behind a chord of names, as `[D3 F#4]@40,` does in `[D3 F#4]@40,90:4`. */
const BEGUN_LEVELS = /\[[^[\]|()]*[a-g][^[\]|()]*\][^\s,|()[\]]*@[^\s,|()[\]:]+,$/i
/** Under this number nobody hears a note. */
const LOWEST = 12
/** What is played, with how often right after it: `C4:1*4`, or `C4:1x4`. */
const AGAIN = /^([^(]+\*|[^(]*[\d\]][x×])(\d+)$/i
/** What can stand alone where it belongs right after something else, and after what. */
const alone = ({ thing, one, row, bars }: Called): readonly [RegExp, string][] => [
  [/^:$/, `a ${thing}, as in ${one}:2. Bars that come again are a group, as in (${bars})*2`],
  [/^:/, `a ${thing}, as in ${one}:2`],
  [/^@/, `a ${thing}, as in ${one}@80`],
  [/^~/, `a ${thing}, as in ${one}:2~, and a rest is written r`],
  [/^[x×*]\s*\d+$/i, `a group, as in (${row})*2`],
]

/** What stands at one time: notes struck together, or a rest when there are none. */
export interface Item {
  readonly notes: readonly number[]
  readonly beats: number
  readonly velocity: number
  /** How hard those notes of a chord are struck that say it themselves. */
  readonly own?: ReadonlyMap<number, number>
  readonly tied: boolean
  readonly text: string
  /** The bar it was written in. */
  readonly bar: number
  /** False when it cannot be told how long it was meant to be: its bar is then not counted. */
  readonly sure: boolean
  /** It lasts for as long as it does, and not for a length that was written. */
  readonly loose?: boolean
}

/** A bar line. One that stands right after another closes a bar with nothing in it. */
interface Line {
  readonly bar: number
  readonly empty: boolean
}

export type Played = Item | Line

export const isLine = (played: Played): played is Line => 'empty' in played

/** A group while it stands open, and the text itself, which is the first of them. */
interface Group {
  readonly items: Played[]
  /** Its notes, its rests and its lines, counted before any is copied. */
  size: number
  readonly bar: number
  /** Whether it begins where a bar does. */
  readonly whole: boolean
}

/** A note, a chord or a word without the sign of a tie. */
const withoutTie = (token: string): string =>
  token.replace(TIE, (found) => (found === '~' ? '' : found))

/** A level from 1 to 127, or as a share of full, as a velocity. Nothing when it is neither. */
export function readLevel(level: number, share: boolean): number | undefined {
  if (share) return level > 0 && level <= 1 ? level : undefined
  return Number.isInteger(level) && level >= 1 && level <= 127 ? level / 127 : undefined
}

/** Why a word is no note. `besides` is what else could have stood there. */
export function noNote(word: string, besides = ''): string {
  if (readPitchClass(word) !== undefined) return `"${word}" needs its octave, as in ${word}4`
  const name = /^([^\d-]{0,3})-?\d+$/.exec(word)?.[1]
  if (name === '' || (name !== undefined && readPitchClass(name) !== undefined)) {
    return `${quoted(word)} is outside the notes there are, C-1 to G9 or 0 to 127`
  }
  return `${quoted(word)} is no note, which is a letter from A to G with its octave, as in C4 or F#3${besides}`
}

/** A text while it is read into items in the order they are played, its groups written out. */
export class NoteText {
  /** What it is a text of, as its messages call it. */
  readonly called: Called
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
  /** How a group is written. */
  private readonly grouped: string

  constructor(
    private readonly text: string,
    private readonly velocity: number,
    private readonly found: Findings,
    readonly words?: Words,
  ) {
    this.called = words ?? NOTES
    this.grouped = `as in (${this.called.row})*2`
  }

  /** The items, those of a group that cannot be made out once. None when they come to too much. */
  read(): readonly Played[] {
    let before = ''
    for (const { 0: token, index } of this.text.matchAll(TOKEN)) {
      const sign = token[0]
      if (sign === '|') this.line(token, index, before === '|')
      else if (sign === '(') this.group()
      else if (sign === ')') this.groupEnd(token)
      else if (sign === ']') {
        if (this.words) this.inBrackets('a ] closes no [', this.words)
        else {
          this.found.wrong('a ] closes no [, and a chord is written as in [C4 E4]:2', this.bar)
        }
      } else if (sign === '[') this.chord(this.tiedLast(this.once(token)))
      else {
        const sofar = (signs: number): string => this.text.slice(Math.max(0, index - signs), index)
        const isNumber = !this.words && before === '[' && /^\d/.test(token)
        if (isNumber && BEGUN_LEVELS.test(sofar(80))) this.byNumber(token)
        const isDecimal = !token.includes(':') && BEGUN_LENGTH.test(sofar(16))
        this.word(this.tiedLast(this.once(token)), isDecimal)
      }
      before = sign
    }
    this.bars.set(this.bar, this.text.slice(this.barFrom))
    const { bar } = this.open[this.open.length - 1]
    if (this.open.length > 1) this.break(`a ( is not closed with a ), ${this.grouped}`, bar)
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
      `${quoted(token)} says how often it is played, and only a group can, ${this.grouped}`,
      this.bar,
      () => [`(${played})*${times}`],
    )
    return played
  }

  /** A note with the sign of its tie last, where more of it stands behind that. With two lengths or two levels it cannot be read. */
  private tiedLast(token: string): string {
    const bare = withoutTie(token)
    const read = `${bare}~`
    const isTwice = /:.*:|@.*@/.test(bare.slice(bare.indexOf(']') + 1))
    if (this.words || bare === token || read === token || isTwice) return token
    this.mended(
      'tie',
      `${quoted(token)} was read as ${read}: the ~ of a tie is written last, behind the length and how hard it is`,
    )
    return read
  }

  /** Where the next items go, or nothing when there is no room for so many more. */
  private into(size: number): Played[] | undefined {
    const group = this.open[this.open.length - 1]
    group.size += size
    if (group.size > MOST_NOTES && !this.full) this.tooMuch(tooMany(this.called))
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
      this.break(`a ) closes no (, and a group is written ${this.grouped}`)
      return
    }
    const written = /^\)(?:\s*\*\s*(\d+))?$/.exec(token)
    let times = written ? Number(written[1] ?? 1) : 0
    if (times < 1 || times > MOST_TIMES) {
      // What has a length or a tie is a chord, which stands in other brackets.
      const isChord = !this.words && /^\)[:@~]/.test(token)
      const chord = isChord ? ', and a chord is written as in [C4 E4]:2' : ''
      this.break(
        `${quoted(token)} ends a group: after it stands * and how often it is played, 1 to ${MOST_TIMES}, ${this.grouped}${chord}`,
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

  /** Says once that nothing of it stands in brackets: what has one pair of them has more. */
  private inBrackets(what: string, { together }: Words): void {
    if (this.told.has('[')) return
    this.told.add('[')
    this.found.wrong(`${what}: ${together}`, this.bar)
  }

  private chord(token: string): void {
    if (this.words) {
      this.inBrackets(`${quoted(token)} is written as a chord is`, this.words)
      this.item(token, '', [], false)
      return
    }
    const end = token.indexOf(']')
    const words = token
      .slice(1, end)
      .split(/[\s,]+/)
      .filter((word) => word !== '')
    const said = token.slice(end + 1)
    if (end < 0) this.found.wrong(`${quoted(token)} is not closed with a ]`, this.bar)
    else if (words.length === 0) {
      this.found.wrong(`${quoted(token)} holds no notes: a rest is written r`, this.bar)
    } else if (words.some((word) => /[:~]/.test(word))) {
      this.found.wrong(
        `${quoted(token)} says how long inside the bracket, and that stands after it, as in [C4 E4]:2. A note inside can say how hard it is struck: [C4@50 E4@90]:2`,
        this.bar,
      )
    } else {
      this.together(token, said, words, ` in ${quoted(token.slice(0, end + 1))}`)
      return
    }
    this.item(token, end < 0 ? '' : said, [], false)
  }

  /** The notes of a chord, each as hard as it says itself or as is said of all of them. */
  private together(token: string, said: string, words: readonly string[], where: string): void {
    const own = new Map<number, number>()
    const notes = words.map((word) => {
      const at = word.indexOf('@')
      if (at === 0) {
        const message = `${quoted(word)} stands alone${where}, and belongs right after a note, as in C4@80`
        this.found.wrong(message, this.bar)
        return undefined
      }
      const note = this.note(at < 0 ? word : word.slice(0, at), where)
      if (note !== undefined && at > 0) own.set(note, this.level(word.slice(at + 1), word))
      return note
    })
    // The 40 of `[D3,40 F#4,90]` was meant for how hard, where the others have names.
    const byNumber = words.filter((word) => /^\d+$/.test(word))
    const first =
      byNumber.length < words.length ? byNumber.find((word) => +word >= LOWEST) : undefined
    if (first !== undefined) this.byNumber(first)
    this.item(token, said, notes, true, { own })
  }

  /** Says of a number in or right behind a chord of names that it is a note, where it was meant for how hard one is struck. */
  private byNumber(written: string): void {
    const number = /^\d+/.exec(written)?.[0] ?? ''
    const note = readPitch(number)
    if (note === undefined) return
    this.mended(
      'number in a chord',
      `${quoted(number)} was read as a note, ${pitchName(note)}, since a number by itself is one: how hard a note of a chord is struck stands behind its @, as in [C4@50 E4@90]:2`,
    )
  }

  /** `isDecimal` tells that it stands right behind a length and a comma, as the 5 of `C4:1,5` does. */
  private word(written: string, isDecimal: boolean): void {
    const token = this.untied(written)
    if (token === '') return
    const after = alone(this.called).find(([sign]) => sign.test(token))
    const head = token.split(/[:@~]/, 1)[0]
    const said = token.slice(head.length)
    if (after) {
      const message = `${quoted(token)} stands alone, and belongs right after ${after[1]}`
      this.found.wrong(message, this.bar)
      this.item(token, '', [], false)
    } else if (REST.test(head)) {
      if (head !== 'r') this.mended(head, `"${head}" was read as a rest, which is written r`)
      this.item(token, said, [], true, { beats: 1 })
    } else if (this.words) {
      const word = this.words.read(head)
      if ('wrong' in word) this.found.wrong(word.wrong, this.bar)
      const read = 'wrong' in word ? undefined : word
      this.item(token, said, [read?.note], read !== undefined, read)
    } else this.item(token, said, [this.note(head, '', isDecimal)], LIKE_NOTE.test(head))
  }

  /** A word without the sign of a tie, where there are none. */
  private untied(token: string): string {
    const bare = withoutTie(token)
    if (!this.words || bare === token) return token
    this.found.wrong(
      `the ~ of ${quoted(token)} is a tie, which is for notes: ${this.words.longer}`,
      this.bar,
    )
    return bare
  }

  /** The note a word names, or nothing, which is said. */
  private note(word: string, where = '', isDecimal = false): number | undefined {
    const note = readPitch(word)
    // The 5 of `C4:1,5` and the 2 of `C4 2` were meant for lengths, and 0, 4 and 7 for the steps of a chord.
    if (note !== undefined && /^\d/.test(word) && (isDecimal || note < LOWEST)) {
      this.mended(
        'number',
        `"${word}" was read as a note, ${pitchName(note)}: a number by itself is one, 60 for C4, and a length stands right after its note, with a point in it, as in C4:1.5`,
      )
    }
    if (note !== undefined) return note
    const several = GOES_ON_AS_NOTE.test(word)
    // In the brackets of a chord a note has no length after it, and a rest is no part of one.
    const why =
      where === '' && GOES_ON.test(word)
        ? `${quoted(word)} ${several ? SEVERAL : this.toItsEnd()}`
        : noNote(word, where === '' ? ', and no rest, which is written as in r:1' : '') + where
    this.found.wrong(why, this.bar, () => nearestPitches(word))
    return undefined
  }

  /**
   * Reads what is said of a note, a chord or a rest, and puts it all in its
   * place. `by` is what it says itself: how long a word lasts, and how hard
   * some notes of a chord are struck.
   */
  private item(
    text: string,
    said: string,
    notes: readonly (number | undefined)[],
    known: boolean,
    by: Partial<Pick<Word, 'beats' | 'loose'> & Pick<Item, 'own'>> = {},
  ): void {
    const { bar, called } = this
    const [length, ...lengths] = said.match(/:[^:@~]*/g) ?? []
    const [level, ...levels] = said.match(/@[^:@~]*/g) ?? []
    const read = /^(?:[:@~][^([]*)?$/.test(said) && lengths.length + levels.length === 0
    const beats = read && length !== undefined ? readBeats(length.slice(1)) : undefined
    if (!read) this.found.wrong(`${quoted(text)} ${this.toItsEnd()}`, bar)
    else if (length !== undefined && beats === undefined) {
      this.found.wrong(
        `${quoted(text)} has a length that is no number of beats over 0, as in ${called.one}:1.5 or ${called.one}:1/3`,
        bar,
      )
    }
    // A length holds for what comes after it. After one that nobody can read, in a bracket or not,
    // none is known until the next is written.
    if (/:|.[([]/.test(text)) this.beats = beats
    const isOwn = this.words !== undefined && length === undefined
    const lasts = isOwn ? by.beats : this.beats
    const velocity = level === undefined || !read ? this.velocity : this.level(level.slice(1), text)
    this.into(Math.max(1, notes.length))?.push({
      notes: notes.filter((note) => note !== undefined),
      beats: lasts ?? 1,
      velocity,
      ...(by.own && by.own.size > 0 && { own: by.own }),
      tied: said.endsWith('~'),
      text,
      bar,
      sure: read && lasts !== undefined && (known || beats !== undefined),
      ...(isOwn && by.loose && { loose: true }),
    })
    this.begun = true
  }

  private toItsEnd(): string {
    const { thing, one } = this.called
    const tie = this.words ? '' : ' and ~ for a tie'
    return `cannot be read to its end: after a ${thing} stand its length${tie ? ',' : ' and'} how hard it is${tie}, as in ${one}:2@80${tie && '~'}`
  }

  private level(written: string, text: string): number {
    if (Object.hasOwn(DYNAMICS, written)) return DYNAMICS[written] / 127
    const level = /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(written) ? Number(written) : NaN
    const share = written.includes('.') && level <= 1
    const velocity = readLevel(level, share)
    if (velocity === undefined) {
      this.found.wrong(
        `${quoted(text)} has a level that is no whole number from 1 to 127 and no mark from ppp to fff, as in ${this.called.one}@80 or ${this.called.one}@mf`,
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
