// What a part does in a section: notes, drum steps, something that follows
// the chords, a motif that comes back, one sound held through, or pieces of a
// recording. Each can be written short where there is only one thing it can
// mean.

import { type LoopFacts } from '../../library/fit'
import { type FieldReader, type Fields, inside } from '../fields'
import { at as putAt, type TextIssue } from '../issues'
import {
  type BeatNote,
  type FollowOptions,
  hasNote,
  keyName,
  type MotifTurn,
  pitchName,
  readNoteList,
  readNotes,
  readPitch,
  readRhythm,
  readSteps,
  type StepHit,
  turnMotif,
  usesFlats,
} from '../music'
import { NEAR } from '../music/bars'
import { listed, nearestNames, plainName } from '../names'
import { amount, quoted, quotedName, shown } from '../say'
import { cutInstead } from './cut-plan'
import { meansTight } from './cut-ways'
import { drumNamed, kitsWith } from './drums'
import { type Line, loopIn, type RecordedSound } from './format'
import { meansPedal } from './pedal'
import {
  inReach,
  keepsTempo,
  leftEmpty,
  pastItsEnd,
  type PlayContext,
  readPlaces,
  readVelocity,
} from './play-fields'
import { readCut } from './read-cut'
import { recordingSaid } from './sounds'
import { holdsSpan, isOnePiece, namesNote, saysSeconds } from './spans'
import { loopSaid, planLoop } from './takes'

/** A part that rests. */
export const OFF = 'off'

/** The ways there are to say what a part plays. */
export const WAYS = ['notes', 'steps', 'follow', 'motif', 'hold', 'cut'] as const
export const MOST_TOGETHER = 8

/** The most of its time a note can last: over 1 it runs into the next, as bowed and blown notes do. */
const LONGEST_SHARE = 1.5
/** How many notes one part holds at once. */
const MOST_HELD = 12
/** The lowest number that is held as a note. No note below it is heard, so what is less is a share. */
const LOWEST_HELD = 12

/**
 * The ways a map says something is played. `hold` is one of them, and beside
 * another it is how long that one's notes last, as a share of their time.
 */
export function waysIn(map: Fields): (typeof WAYS)[number][] {
  const share = parseFloat(String(map.hold)) < LOWEST_HELD
  return WAYS.filter((way) => map[way] != null && !(way === 'hold' && share))
}

/** Whether it is a row of steps and nothing else, with groups or without: no note is written with these signs alone. */
export const isSteps = (text: string): boolean =>
  /[xXo]/.test(text) && /^(?:[xXo.\-|\s(]|\)(?:\s*[*xX×]\s*\d+)?)*$/.test(text)

/** Whether it is rows of steps with nothing around them, which say no way and are read as one. */
export const areRows = (map: Fields): boolean => {
  const rows = Object.values(map)
  return rows.length > 0 && rows.every((row) => typeof row === 'string' && isSteps(row))
}

/** What each way of following the chords plays between, when nothing is said. */
const RANGES: Readonly<Record<FollowOptions['style'], readonly [number, number]>> = {
  chords: [50, 74],
  strum: [40, 76],
  arp: [55, 84],
  bass: [28, 50],
}
const STYLES = Object.keys(RANGES) as FollowOptions['style'][]

/** What else they are called. */
const ALSO: Readonly<Record<string, FollowOptions['style']>> = {
  chord: 'chords',
  pad: 'chords',
  pads: 'chords',
  block: 'chords',
  comp: 'chords',
  stabs: 'chords',
  arpeggio: 'arp',
  arpeggiated: 'arp',
  strummed: 'strum',
  strumming: 'strum',
  bassline: 'bass',
  roots: 'bass',
}

/** The way of following the chords that a word means. */
function styleNamed(word: string): FollowOptions['style'] | undefined {
  const plain = plainName(word)
  return (
    STYLES.find((style) => style === plain) ??
    (Object.hasOwn(ALSO, plain) ? ALSO[plain] : undefined)
  )
}

/**
 * The way a text that stands alone is read, the first of these that it can be.
 * `isCut` says whether it is meant as pieces of what plays the part.
 */
export function wayOfText(
  text: string,
  motifs: { has(name: string): boolean },
  isCut: (text: string) => boolean,
): (typeof WAYS)[number] | typeof OFF {
  if (text.trim().toLowerCase() === OFF) return OFF
  if (motifs.has(text)) return 'motif'
  if (styleNamed(text)) return 'follow'
  if (plainName(text) === 'hold') return 'hold'
  if (isSteps(text)) return 'steps'
  return isCut(text) ? 'cut' : 'notes'
}

const HOW_STRUCK = 'the note, as in {"steps": {"C3": '

/** Pieces that a recording has, for an example of how they are written. */
function cutOf({ seconds, loop }: RecordedSound): string {
  if (loop === undefined || loop === 'bed') {
    return `0s-${amount(Math.min(2, Math.floor(seconds * 100) / 100))}s`
  }
  const { beats = 4 } = loop
  return beats < 4 ? `0-${amount(beats)}` : '0-4 2-4'
}

/** Everything one part does in a section. Nothing for a part that rests. */
export function readPlay(
  value: unknown,
  path: string,
  context: PlayContext,
  reader: FieldReader,
): Line[] {
  if (!Array.isArray(value)) return new PlayReader(context, reader, true).read(value, path)
  if (value.length > 0 && value.every((entry) => Array.isArray(entry))) {
    reader.mended(path, 'a list of notes was read as "notes": a list alone sounds together')
    return new PlayReader(context, reader, true).read({ notes: value }, path)
  }
  const together = reader.list(value, path, 'things that sound together', MOST_TOGETHER) ?? []
  const isCut = context.sound.plays.kind === 'recording' && together.every(isOnePiece)
  if (isCut && together.length > 1) {
    const row = `pieces one after the other are one text, as in ${quoted(together.join(' '))}`
    reader.mended(path, `what is in a list sounds together: ${row}`)
  }
  const alone = together.length === 1
  return together.flatMap((entry, index) =>
    new PlayReader(context, reader, alone).read(entry, inside(path, index)),
  )
}

class PlayReader {
  constructor(
    private readonly context: PlayContext,
    private readonly reader: FieldReader,
    /** Whether it is all that the part plays in the section, which rests once it is over. */
    private readonly alone: boolean,
  ) {}

  read(value: unknown, path: string): Line[] {
    const { reader } = this
    if (typeof value === 'string') return this.text(value, path)
    const map = reader.map(value, path, 'what a part plays')
    if (!map) return []
    const ways = waysIn(map)
    if (ways.length > 1) {
      const share = `. How long notes last is a number in "hold", 1 for all of their time and ${LONGEST_SHARE} at most`
      reader.wrong(
        path,
        `says ${listed(ways.map(quoted))} at once, and each is a thing of its own: what sounds together is a list of them${ways.includes('hold') ? share : ''}`,
      )
      return []
    }
    switch (ways.at(0)) {
      case 'notes':
        return this.notes(map, path)
      case 'steps':
        return this.steps(map, path)
      case 'follow':
        return this.follow(map, path)
      case 'motif':
        return this.motif(map, path)
      case 'hold':
        return this.hold(map, path)
      case 'cut':
        return readCut(map, path, this.context, this.reader)
      default:
        return this.unnamed(map, path)
    }
  }

  // --- Written short ----------------------------------------------------------------

  /** What a text means by itself. `also` is what was written beside it, and holds for the way it is read. */
  private text(text: string, path: string, also: Fields = {}): Line[] {
    const { sound, motifs, unreadMotifs } = this.context
    if (unreadMotifs?.has(text)) return []
    const isCut = (its: string): boolean =>
      sound.plays.kind === 'recording' && holdsSpan(its, loopIn(sound) !== undefined)
    switch (wayOfText(text, motifs, isCut)) {
      case OFF:
        return []
      case 'motif':
        return this.motif({ motif: text, ...also }, path, path)
      case 'follow': {
        const style = styleNamed(text)
        this.reader.mended(path, `${quoted(text)} was read as {"follow": "${style}"}`)
        return this.follow({ follow: style, ...also }, path)
      }
      case 'hold':
        this.reader.mended(path, `${quoted(text)} was read as {"hold": true}`)
        return this.hold({ hold: true }, path)
      case 'steps': {
        if (!sound.drums && sound.plays.kind === 'recording') {
          return this.steps({ steps: text }, path, path)
        }
        const drums = Object.keys(sound.drums ?? {})
        const drum = drums.includes('kick') ? 'kick' : drums[0]
        const how = sound.drums
          ? `each drum, as in {"steps": {"${drum}": `
          : inReach(HOW_STRUCK, sound)
        this.reader.wrong(path, `${quoted(text)} says when and not what: name ${how}"x..x"}}`)
        return []
      }
      case 'cut':
        return readCut({ cut: text }, path, this.context, this.reader, path)
      case 'notes':
        return this.notes({ notes: text, ...also }, path, path)
    }
  }

  /** A map that does not say which way it is: rows of steps, or nothing that can be read. */
  private unnamed(map: Fields, path: string): Line[] {
    if (areRows(map)) {
      this.reader.mended(path, 'rows of steps with nothing around them were read as "steps"')
      return this.steps({ steps: map }, path, path)
    }
    const { sound } = this.context
    if (map.speed !== undefined && sound.plays.kind === 'recording') {
      const cut = cutOf(sound.plays)
      const runs = `how fast ${quoted(sound.name)} runs and not which pieces of it are played`
      this.reader.wrong(path, `says ${runs}, as in {"cut": "${cut}", "speed": 0.5}`)
      return []
    }
    this.reader.only(map, path, WAYS, meansTight)
    if (map.hold !== undefined) {
      const held =
        sound.plays.kind === 'recording'
          ? `true lets ${quoted(sound.name)} run`
          : `a note that is held is written as in ${inReach('"D3"', sound)}`
      this.reader.wrong(
        inside(path, 'hold'),
        `is ${shown(map.hold)}, which says how long notes last, and there are none here: ${held}`,
      )
    } else if (Object.keys(map).length === 0) {
      this.reader.wrong(path, `is empty, where ${listed(WAYS, 'or')} is meant, or "${OFF}"`)
    }
    return []
  }

  // --- Notes ------------------------------------------------------------------------

  private notes(map: Fields, path: string, at = inside(path, 'notes')): Line[] {
    const { reader } = this
    const known = ['notes', 'hold', 'velocity']
    reader.only(map, path, known, (field) => meansPedal(field, 'play') ?? meansTight(field))
    const velocity = readVelocity(map, path, reader)
    const share = this.share(map, path)
    const written = map.notes
    const { shape, sound } = this.context
    if (typeof written !== 'string' && !Array.isArray(written)) {
      const notes = inReach('"D4:1 F4:0.5"', sound)
      reader.wrong(at, `is ${shown(written)}, where notes are meant, as in ${notes}`)
      return []
    }
    const text = typeof written === 'string' ? written : undefined
    if (sound.plays.kind === 'recording' && text && holdsSpan(text) && !namesNote(text)) {
      // One with no beat has none of the pieces that are counted in beats.
      const its = loopIn(sound) || saysSeconds(text) ? text : cutOf(sound.plays)
      const cut = `and they are written as in {"cut": ${quoted(its)}}`
      reader.wrong(at, `holds pieces of a ${recordingSaid(sound)} and no notes, ${cut}`)
      return []
    }
    const read =
      text === undefined ? readNoteList(written, shape) : readNotes(text, shape, { velocity })
    return this.heard(lasting(read.value, share), read.issues, at)
  }

  /**
   * Notes as a line, with what was said of their text, once they are known to
   * be ones the sound has. A drum rings out, and so does what `struck` is true
   * for.
   */
  private heard(
    notes: readonly BeatNote[],
    issues: readonly TextIssue[],
    path: string,
    struck = false,
  ): Line[] {
    this.reader.add(...putAt(path, issues))
    this.checkRange(
      notes.map(({ note }) => note),
      path,
    )
    const ring = struck || this.context.sound.drums !== undefined
    return notes.length > 0 ? [{ kind: 'notes', notes, ...(ring ? { ring } : {}) }] : []
  }

  private checkRange(notes: readonly number[], path: string): void {
    const { range, name } = this.context.sound
    const outside = range && notes.find((note) => note < range[0] || note > range[1])
    if (outside === undefined || !range) return
    const ends = range.map((note) => pitchName(note)).join(' to ')
    this.reader.wrong(path, `${pitchName(outside)} is outside what ${quoted(name)} has, ${ends}`)
  }

  // --- Steps ------------------------------------------------------------------------

  private steps(map: Fields, path: string, at = inside(path, 'steps')): Line[] {
    const { reader } = this
    const { sound, shape } = this.context
    reader.only(map, path, ['steps', 'step', 'hold'], meansTight)
    const share = this.share(map, path)
    const step = reader.number(map.step, inside(path, 'step'), {
      what: 'a step in beats',
      least: 1 / 32,
      most: 4,
    })
    if (typeof map.steps === 'string') {
      if (sound.drums || sound.plays.kind !== 'recording') {
        if (step !== undefined && !isSteps(map.steps)) {
          reader.mended(
            inside(path, 'step'),
            'is how long a step lasts, and there are none here, so it is left out',
          )
        }
        return this.text(map.steps, at, share === undefined ? {} : { hold: share })
      }
      const { value, issues } = readRhythm(map.steps, shape, { step })
      const note = sound.plays.note ?? 60
      return this.heard(
        value.map((hit) => ({ ...hit, note })),
        issues,
        at,
        true,
      )
    }
    const rows = reader.map(map.steps, at, 'a row for each voice')
    if (!rows) return []
    const notes = new Map<string, number>()
    for (const voice of Object.keys(rows)) {
      const note = this.voice(voice, inside(at, voice))
      if (note !== undefined) notes.set(voice, note)
    }
    const { value, issues } = readSteps(rows as Record<string, string>, shape, { step })
    const struck = value.flatMap(({ voice, ...hit }: StepHit) => {
      const note = notes.get(voice)
      return note === undefined ? [] : [{ ...hit, note }]
    })
    return this.heard(lasting(struck, share), issues, at, sound.plays.kind === 'recording')
  }

  /** The note a row of steps plays: a drum of a kit, or the note its name is. */
  private voice(voice: string, path: string): number | undefined {
    const { drums, name, plays } = this.context.sound
    const note = drums ? (drumNamed(voice, drums) ?? readPitch(voice)) : readPitch(voice)
    if (note !== undefined) return note
    if (!drums) {
      // A recording is struck as it is, and at a low note it would be another sound.
      const how =
        plays.kind === 'recording'
          ? 'is one sound and no drum kit, so its steps are one text, as in "steps": "x..."'
          : `is no drum kit, so each row is named by the note it plays, as in ${inReach('"C3"', this.context.sound)}`
      this.reader.wrong(path, `${quoted(name)} ${how}`)
      return undefined
    }
    const has = Object.keys(drums)
    const others = kitsWith(voice)
    this.reader.wrong(
      path,
      `${quoted(name)} has no ${quoted(voice)}. It has ${listed(has)}${others.length > 0 ? `, and ${listed(others, 'or')} has one` : ''}`,
      () => nearestNames(voice, has),
    )
    return undefined
  }

  // --- Following the chords -----------------------------------------------------------

  private follow(map: Fields, path: string): Line[] {
    const { reader } = this
    const { chords, shape } = this.context
    const fields = [
      ...['follow', 'range', 'voices', 'rhythm', 'step', 'every', 'hold', 'order', 'spread'],
      ...['line', 'velocity'],
    ]
    reader.only(map, path, fields, (field) => meansPedal(field, 'play'))
    const style = this.style(map.follow, inside(path, 'follow'))
    if (style === undefined) {
      if (map.follow === undefined) reader.wrong(path, 'says no way to follow the chords')
      return []
    }
    if (!chords.some(({ chord }) => chord)) {
      const some = shape.bars === 1 ? 'Dm9' : 'Dm9 | G7'
      reader.wrong(path, `follows the chords, and the section has none: "chords": "${some}"`)
    }
    const [low, high] = this.range(map.range, inside(path, 'range'), style)
    const silent = chords.flatMap(({ chord }) =>
      chord && !hasNote(chord, { style, low, high }) ? [chord.symbol] : [],
    )
    if (silent.length > 0) {
      const note = style === 'bass' ? 'bass note' : 'note'
      reader.mended(
        map.range === undefined ? path : inside(path, 'range'),
        `nothing is played on ${listed([...new Set(silent)])}, with no ${note} from ${pitchName(low)} to ${pitchName(high)}`,
      )
    }
    const number = (
      field: 'voices' | 'step' | 'every' | 'spread',
      what: string,
      least: number,
      most: number,
      whole = false,
    ): number | undefined =>
      reader.number(map[field], inside(path, field), { what, least, most, whole, bring: true })
    const step = number('step', 'a step in beats', 1 / 32, 4)
    const written = reader.text(map.rhythm, inside(path, 'rhythm'), 'a row of steps', 4000)
    const rhythm = written === undefined ? undefined : readRhythm(written, shape, { step })
    reader.add(...putAt(inside(path, 'rhythm'), rhythm?.issues ?? []))
    const orders = ['up', 'down', 'up-down', 'random'] as const
    const lines = ['roots', 'octaves', 'fifths', 'walk'] as const
    const options = {
      style,
      low,
      high,
      voices: number('voices', 'the number of notes in a chord', 1, 8, true),
      rhythm: rhythm?.value,
      every: number('every', 'the beats from one hit to the next', 1 / 16, 64),
      hold: this.share(map, path),
      order: reader.word(map.order, inside(path, 'order'), 'an order', orders),
      spread: number('spread', 'the beats from string to string', 0, 1),
      line: reader.word(map.line, inside(path, 'line'), 'a bass line', lines),
      velocity: readVelocity(map, path, reader),
    }
    return [{ kind: 'follow', options }]
  }

  private style(value: unknown, path: string): FollowOptions['style'] | undefined {
    const meant = typeof value === 'string' ? styleNamed(value) : undefined
    if (meant === undefined) {
      return this.reader.word(value, path, 'a way to follow chords', STYLES)
    }
    if (meant !== String(value).trim()) {
      this.reader.mended(path, `${shown(value)} was read as ${quoted(meant)}`)
    }
    return meant
  }

  /** The lowest and the highest note: those written, or what is usual for the style and within the sound. */
  private range(
    value: unknown,
    path: string,
    style: FollowOptions['style'],
  ): readonly [number, number] {
    const has = this.context.sound.range ?? [0, 127]
    if (value !== undefined) {
      const ends =
        typeof value === 'string'
          ? /^\s*([a-g][#♯b♭]*-?\d+)(?:\s*(?:-|–|,|to|\.\.)\s*|\s+)([a-g][#♯b♭]*-?\d+)\s*$/i
              .exec(value)
              ?.slice(1)
          : value
      const notes = Array.isArray(ends) ? ends.map((end) => pitchOf(end)) : []
      const [low, high] = notes
      if (notes.length === 2 && low !== undefined && high !== undefined && low < high) {
        return this.within([low, high], has, path)
      }
      const usual = [48, 72].some((note) => note >= has[0] && note <= has[1]) ? [48, 72] : has
      const such = usual.map((note) => quoted(pitchName(note))).join(', ')
      this.reader.wrong(
        path,
        `is ${shown(value)}, where the lowest and the highest note are meant, as in [${such}]`,
      )
    }
    const [low, high] = RANGES[style]
    const within = [Math.max(low, has[0]), Math.min(high, has[1])] as const
    if (within[1] - within[0] >= 12) return within
    // The usual place has no room in this sound, so it plays in the end of it that is nearest.
    return low > has[0]
      ? [Math.max(has[0], has[1] - 24), has[1]]
      : [has[0], Math.min(has[1], has[0] + 24)]
  }

  /** What a range that is written has in common with what the sound has. */
  private within(
    [low, high]: readonly [number, number],
    has: readonly [number, number],
    path: string,
  ): readonly [number, number] {
    const ends = (from: number, to: number): string => `${pitchName(from)} to ${pitchName(to)}`
    const within = [Math.max(low, has[0]), Math.min(high, has[1])] as const
    const what = `${quoted(this.context.sound.name)} has ${ends(...has)}`
    if (within[0] > within[1]) {
      this.reader.wrong(path, `goes from ${ends(low, high)}, and ${what}`)
      return has
    }
    if (within[0] !== low || within[1] !== high) {
      this.reader.mended(path, `${what}, so it goes from ${ends(...within)}`)
    }
    return within
  }

  // --- Motifs -----------------------------------------------------------------------

  private motif(map: Fields, path: string, at = inside(path, 'motif')): Line[] {
    const { reader } = this
    const { motifs, unreadMotifs, key, shape } = this.context
    reader.only(map, path, ['motif', 'up', 'semitones', 'flip', 'back', 'stretch', 'at', 'hold'])
    const share = this.share(map, path)
    const name = reader.text(map.motif, at, 'the name of a motif')
    if (name === undefined) return []
    if (unreadMotifs?.has(name)) return []
    const motif = motifs.get(name)
    if (!motif) {
      const names = [...motifs.keys()]
      const such = inReach('{"theme": "D4:1 F4:1 A4:2"}', this.context.sound)
      const how = `: they are written at the top, as in "motifs": ${such}`
      reader.wrong(
        at,
        `there is no motif ${quotedName(name)}${names.length === 0 ? how : ''}`,
        nearestNames(name, names, 3, true),
      )
      return []
    }
    this.context.playedMotifs.add(name)
    const number = (
      field: 'up' | 'semitones' | 'stretch',
      what: string,
      least: number,
      most: number,
      whole = true,
    ): number | undefined =>
      reader.number(map[field], inside(path, field), { what, least, most, whole })
    const turn: MotifTurn = {
      up: number('up', 'the steps of the key to move by', -28, 28),
      semitones: number('semitones', 'the semitones to move by', -48, 48),
      flip: reader.flag(map.flip, inside(path, 'flip')),
      back: reader.flag(map.back, inside(path, 'back')),
      stretch: number('stretch', 'how many times as long it is', 1 / 16, 16, false),
    }
    const turned = turnMotif(motif, turn, key ?? null)
    const empty = this.alone && map.at == null && leftEmpty(name, turned, shape, at === path)
    if (empty) reader.mended(path, empty)
    const places = readPlaces(map, path, shape, reader, turned.notes.length)
    const notes = places.flatMap((from) =>
      turned.notes.map((note) => ({ ...note, beat: note.beat + from })),
    )
    const inTime = notes.filter(({ beat }) => beat < shape.beatsPerBar * shape.bars - NEAR)
    if (inTime.length < notes.length) reader.mended(path, pastItsEnd(shape))
    return this.heard(lasting(inTime, share), [], path)
  }

  // --- Held through -------------------------------------------------------------------

  private hold(map: Fields, path: string): Line[] {
    const { reader } = this
    const { sound, key } = this.context
    reader.only(map, path, ['hold'], meansTight)
    const where = inside(path, 'hold')
    if (sound.plays.kind === 'recording' && sound.plays.loop && sound.plays.loop !== 'bed') {
      if (map.hold !== true) {
        reader.mended(
          where,
          `${quoted(sound.name)} is a loop, which follows the key of the piece and no note, so that is left out`,
        )
      }
      this.checkLoop(sound.plays.loop, path)
      return [{ kind: 'hold', notes: [sound.plays.note ?? 60] }]
    }
    if (map.hold === true) {
      if (sound.plays.kind === 'recording') {
        return [{ kind: 'hold', notes: [sound.plays.note ?? 60] }]
      }
      if (!key) {
        reader.wrong(
          where,
          `holds no note that is known: say which, as in ${inReach('"D3"', sound)}, or give the piece a key`,
        )
        return []
      }
      const tonic = key.root > 5 ? 36 + key.root : 48 + key.root
      reader.mended(
        where,
        `${pitchName(tonic, usesFlats(key))} is held, the first note of ${keyName(key)}`,
      )
      return [{ kind: 'hold', notes: [tonic] }]
    }
    const list = reader.list(map.hold, where, 'notes', MOST_HELD)
    if (!list) return []
    const notes = list.flatMap((note) => pitchOf(note) ?? [])
    if (notes.length < list.length || notes.length === 0) {
      const odd = list.find((note) => pitchOf(note) === undefined)
      const such = `where a note is meant, as in ${inReach('"D3"', sound)}`
      const isKnown = key !== undefined || sound.plays.kind === 'recording'
      reader.wrong(where, `is ${shown(odd)}, ${such}${isKnown ? ', or true' : ''}`)
      return []
    }
    this.checkRange(notes, where)
    return [{ kind: 'hold', notes }]
  }

  /** Says what is done to a loop to bring it to the piece, or why it cannot be. */
  private checkLoop(loop: LoopFacts, path: string): void {
    if (!keepsTempo(this.context, path, this.reader)) return
    const { sound, key, tempo, shape } = this.context
    const name = quoted(sound.name)
    const plan = planLoop(loop, tempo[0], key)
    if ('refused' in plan) {
      const instead = cutInstead(loop, { bpm: tempo[0], key }, shape)
      const how = instead === undefined ? '' : `. ${instead} plays it`
      this.reader.wrong(path, `${name} does not fit: ${plan.refused}${how}`)
      return
    }
    const said = loopSaid(loop, plan, key)
    if (said !== undefined) this.reader.mended(path, `${name} ${said}`)
  }

  // --- Shared -----------------------------------------------------------------------

  /** How much of its time each note lasts, when something is said of it. */
  private share(map: Fields, path: string): number | undefined {
    const what = 'the share of its time a note lasts'
    const rule = { what, least: 0.05, most: LONGEST_SHARE, bring: true }
    return this.reader.number(map.hold, inside(path, 'hold'), rule)
  }
}

/** Notes that last a share of the time they were given. */
const lasting = (notes: readonly BeatNote[], share = 1): readonly BeatNote[] =>
  share === 1
    ? notes
    : notes.map((note) => ({ ...note, beats: note.beats * share, given: note.beats }))

function pitchOf(value: unknown): number | undefined {
  if (typeof value === 'number')
    return Number.isInteger(value) && value >= 0 && value <= 127 ? value : undefined
  return typeof value === 'string' ? readPitch(value) : undefined
}
