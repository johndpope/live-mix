// What a game does in a rehearsal: a list of timed cues, in the words of the
// calls that a game makes of its sound. Each cue becomes such calls. A sound
// that comes every so often is a call for each time, and one that is held is
// said again ten times a second with where it is by then, as a game says it.
// So whoever plays a script has only to make its calls when they are due.
//
// Nobody hears a rehearsal, and a mistake in a cue would be a silence with no
// reason. All of them are told here, before anything is rendered.

import { LEVEL } from '../../game/bank-reader'
import { type GameAudio } from '../../game/game-audio'
import { type HeldSpot } from '../../game/held'
import { type GameBank, type GameBus } from '../../game/types'
import { type Checked, FieldReader, type Fields, inside, type NumberRule } from '../fields'
import { listed, nearestNames, plainName } from '../names'
import { amount, quoted, quotedName, shown } from '../say'

/** How long a rehearsal may be, in seconds. */
export const MOST_SECONDS = 600
/** How long it goes on after its last cue where nothing says how long it is. */
const AFTER_LAST = 5
const MOST_CUES = 1000
const MOST_CALLS = 100_000
/** How often a game says where a thing is that it holds, in seconds. */
const HOLD_EVERY = 0.1
/** Two times this close are one. */
const HAIR = 1e-9

/** One call of a game, and when it makes it. */
export interface Call {
  /** In seconds from the start. */
  readonly at: number
  readonly what: Word | 'letGo'
  /** What of the bank it names, or null for none of it. Absent for a call that names nothing. */
  readonly name?: string | null
  /** Whether it says where it is heard. */
  readonly placed?: boolean
  /** Which of the things with that name is held or let go. */
  readonly id?: string
  /** What a dial is set to. */
  readonly to?: number
  /** In how many seconds a change comes about that has a time of its own. */
  readonly over?: number
  readonly run: (game: GameAudio) => void
}

export interface Script {
  readonly seconds: number
  /** In the order that they are made. */
  readonly calls: readonly Call[]
}

/** What a cue can ask for, in the order that what one cue asks for is done. */
const WORDS = [
  ...(['reset', 'hush', 'resume', 'mute', 'volume', 'dial', 'room', 'ambience', 'music'] as const),
  ...(['sting', 'play', 'hold', 'say', 'pause'] as const),
] as const
type Word = (typeof WORDS)[number]

/** What can stand beside which of them. */
const BESIDE: Readonly<Record<string, readonly Word[]>> = {
  x: ['play', 'hold', 'say'],
  distance: ['play', 'hold', 'say'],
  behind: ['play', 'hold', 'say'],
  strength: ['play', 'hold'],
  level: ['play', 'hold'],
  id: ['play', 'hold'],
  urgent: ['say'],
  every: ['play'],
  until: ['play', 'hold'],
  over: ['room', 'ambience', 'music'],
}
const FIELDS = ['at', ...WORDS, ...Object.keys(BESIDE)]
const LET_GO = 'is said by the "until" of the "hold" that it ends'

const TIME: NumberRule = { what: 'a time in seconds', least: 0, most: MOST_SECONDS }
const OVER: NumberRule = { what: 'how long a change takes, in seconds,', least: 0, most: 30 }
const EVERY: NumberRule = { what: 'the time to the next one, in seconds,', least: 0.05, most: 600 }
const SHARE: NumberRule = { what: 'what a dial or a volume is set to', least: 0, most: 1 }
/** What a thing can do on its way. */
const MOVES = {
  x: { what: 'a place from left to right', least: -10, most: 10 },
  distance: { what: 'a distance in metres', least: 0, most: 1000 },
  strength: { what: 'a strength', least: 0, most: 1 },
  level: LEVEL,
} as const satisfies Readonly<Record<string, NumberRule>>
type Moving = keyof typeof MOVES

const BUSES: readonly (GameBus | 'all')[] = ['all', 'music', 'ambience', 'effects', 'voice']

/** The lists of a bank whose names a cue can say, and which word is for each. */
const KINDS = {
  sounds: { is: 'a sound', what: 'sound', by: '"play" plays it' },
  stings: { is: 'a sting', what: 'sting', by: '"sting" plays it' },
  lines: { is: 'a line', what: 'line', by: '"say" says it' },
  music: { is: 'music', what: 'music', by: '"music" plays it' },
  ambience: { is: 'an ambience', what: 'ambience', by: '"ambience" is the word for it' },
  rooms: { is: 'a room', what: 'room', by: '"room" goes into it' },
} as const
type Kind = keyof typeof KINDS
const KIND_NAMES = Object.keys(KINDS) as Kind[]

/** Calls that are not made yet: a script can ask for more of them than there is room for. */
interface Run {
  readonly count: number
  readonly calls: () => Call[]
}

interface Hold {
  readonly name: string
  readonly id: string
  readonly from: number
  readonly to: number
  readonly spotAt: (time: number) => HeldSpot
}

/** Reads the script of a rehearsal of `bank`. Its value is null where anything in it is wrong. */
export function readScript(
  { script, seconds }: { readonly script?: unknown; readonly seconds?: unknown },
  bank: GameBank,
): Checked<Script | null> {
  const reader = new FieldReader()
  const cues = reader.list(script, 'script', 'cues', MOST_CUES) ?? []
  if (script === undefined) {
    reader.wrong(
      'script',
      'is missing: what the game does and when, as in [{"at": 0, "music": "village"}, {"at": 2, "play": "step"}]',
    )
  } else if (Array.isArray(script) && script.length === 0) {
    reader.wrong('script', 'has no cue in it, so nothing would be heard')
  }
  const length = readLength(seconds, cues, reader)
  const reading = new CueReader(bank, length, reader)
  cues.forEach((cue, index) => reading.read(cue, inside('script', index)))
  const { runs } = reading
  const count = runs.reduce((sum, run) => sum + run.count, 0)
  if (count > MOST_CALLS) {
    const said = `comes to ${amount(count)} calls, and ${MOST_CALLS} is the most that a rehearsal makes`
    reader.wrong('script', said)
  }
  if (reader.stopped) return { value: null, issues: reader.issues }
  const calls = runs.flatMap((run) => run.calls()).sort((a, b) => a.at - b.at)
  return { value: { seconds: length, calls }, issues: reader.issues }
}

/** How long it is, which where nobody says it is a little longer than what is asked for. */
function readLength(value: unknown, cues: readonly unknown[], reader: FieldReader): number {
  const rule = { what: 'the length of a rehearsal in seconds', least: 1, most: MOST_SECONDS }
  if (value !== undefined) return reader.number(value, 'seconds', rule) ?? MOST_SECONDS
  const times = cues.flatMap((cue) => {
    const { at, until } = (cue ?? {}) as Fields
    return [at, until].map(Number).filter((time) => Number.isFinite(time))
  })
  const last = times.reduce((most, time) => Math.max(most, time), 0)
  const seconds = Math.min(MOST_SECONDS, Math.ceil(last + AFTER_LAST))
  if (cues.length > 0) {
    reader.mended('seconds', `is missing, so it is ${seconds}, a little after the last cue`)
  }
  return seconds
}

class CueReader {
  readonly runs: Run[] = []
  private readonly holds: Hold[] = []

  constructor(
    private readonly bank: GameBank,
    private readonly seconds: number,
    private readonly reader: FieldReader,
  ) {}

  read(value: unknown, path: string): void {
    const { reader } = this
    const cue = reader.map(value, path, 'a cue')
    if (!cue) return
    reader.only(cue, path, FIELDS, (key) => (plainName(key) === 'letgo' ? LET_GO : undefined))
    const at = this.time(cue, path)
    const asked = WORDS.filter((word) => cue[word] !== undefined)
    if (asked.length === 0 && Object.keys(cue).every((key) => FIELDS.includes(key))) {
      reader.wrong(path, `does nothing. A cue has ${listed(WORDS.map(quoted), 'or')}`)
    }
    for (const [field, words] of Object.entries(BESIDE)) {
      if (cue[field] === undefined || words.some((word) => asked.includes(word))) continue
      const said = `goes with ${listed(words.map(quoted), 'or')}, and this cue has none`
      reader.wrong(inside(path, field), said)
    }
    const goesOn = this.until(cue, at, path)
    const spotAt = this.spots(cue, at, goesOn, path)
    const over = reader.number(cue.over, inside(path, 'over'), OVER)
    const when: When = { at, goesOn, spotAt, path, ...(over !== undefined && { over }) }
    for (const word of asked) this.ask(word, cue, inside(path, word), when)
  }

  // ---------------------------------------------------------------- when, and where

  private time(cue: Fields, path: string): number {
    const { reader, seconds } = this
    const place = inside(path, 'at')
    if (cue.at === undefined) reader.wrong(place, 'is missing: the second at which it comes')
    const at = reader.number(cue.at, place, TIME) ?? 0
    if (at >= seconds) {
      const said = `is ${amount(at)}, and the rehearsal is over at ${amount(seconds)}: a larger "seconds" makes it longer`
      reader.wrong(place, said)
    }
    return at
  }

  /** The time until which what the cue asks for goes on, where it is nothing that comes once. */
  private until(cue: Fields, at: number, path: string): number | undefined {
    const { reader, seconds } = this
    const place = inside(path, 'until')
    const goesOn = cue.hold !== undefined || (cue.play !== undefined && cue.every !== undefined)
    const until = reader.number(cue.until, place, TIME)
    if (!goesOn) {
      if (cue.until !== undefined && cue.play !== undefined) {
        reader.wrong(place, 'goes with a "play" only where "every" has it come again and again')
      }
      return undefined
    }
    if (until !== undefined && until <= at) {
      reader.wrong(place, `is ${amount(until)}, and the cue comes at ${amount(at)}`)
    }
    return Math.min(seconds, until ?? seconds)
  }

  /** Where the thing of the cue is at a time, how strong and how loud. */
  private spots(
    cue: Fields,
    at: number,
    goesOn: number | undefined,
    path: string,
  ): (time: number) => HeldSpot {
    const { reader } = this
    const behind = reader.flag(cue.behind, inside(path, 'behind'))
    const moves = (Object.keys(MOVES) as Moving[]).flatMap((field) => {
      const move = this.move(cue[field], inside(path, field), MOVES[field], goesOn !== undefined)
      return move ? [{ field, move }] : []
    })
    const whole = (goesOn ?? at) - at
    return (time) => {
      const share = whole > 0 ? (time - at) / whole : 0
      const spot = moves.map(({ field, move: [from, to] }) => [field, from + (to - from) * share])
      const moving = Object.fromEntries(spot) as Partial<Record<Moving, number>>
      return { ...moving, ...(behind !== undefined && { behind }) }
    }
  }

  private move(
    value: unknown,
    path: string,
    rule: NumberRule,
    goesOn: boolean,
  ): readonly [from: number, to: number] | undefined {
    const { reader } = this
    if (!Array.isArray(value)) {
      const still = reader.number(value, path, rule)
      return still === undefined ? undefined : [still, still]
    }
    if (value.length !== 2) {
      reader.wrong(
        path,
        `is ${shown(value)}, where one number is meant, or where it begins and ends`,
      )
      return undefined
    }
    if (!goesOn) {
      reader.wrong(path, 'is a move, which goes with a "hold", or with a "play" that has "every"')
      return undefined
    }
    const [from, to] = value.map((each, index) => reader.number(each, inside(path, index), rule))
    return from === undefined || to === undefined ? undefined : [from, to]
  }

  // ---------------------------------------------------------------- what

  private ask(word: Word, cue: Fields, path: string, when: When): void {
    const { at, over } = when
    const value = cue[word]
    const once = (
      name: string | null | undefined,
      run: Call['run'],
      more: Pick<Call, 'placed' | 'to' | 'over'> = {},
    ): void => {
      const call = { at, what: word, run, ...more, ...(name !== undefined && { name }) }
      this.runs.push({ count: 1, calls: () => [call] })
    }
    switch (word) {
      case 'reset':
      case 'hush':
      case 'resume':
      case 'pause':
        if (this.yes(value, path)) once(undefined, (game) => game[word]())
        return
      case 'mute': {
        const on = this.reader.flag(value, path)
        if (on !== undefined) once(undefined, (game) => game.mute(on))
        return
      }
      case 'volume':
        for (const [bus, to] of this.shares(value, path, 'a group', BUSES)) {
          once(undefined, (game) => game.volume(bus as GameBus | 'all', to))
        }
        return
      case 'dial': {
        const dials = Object.keys(this.bank.dials ?? {})
        for (const [dial, to] of this.shares(value, path, 'a dial', dials)) {
          once(dial, (game) => game.dial(dial, to), { to })
        }
        return
      }
      case 'room':
      case 'ambience':
      case 'music': {
        const kind = word === 'room' ? 'rooms' : word
        const name = value === null ? null : this.named(kind, value, path, ', or null for none,')
        if (name === undefined) return
        if (over === undefined) once(name, (game) => game[word](name))
        else once(name, (game) => game[word](name, { over }), { over })
        return
      }
      case 'sting': {
        const name = this.named('stings', value, path)
        if (name !== undefined) once(name, (game) => game.sting(name))
        return
      }
      case 'say': {
        const name = this.named('lines', value, path)
        const urgent = this.reader.flag(cue.urgent, inside(when.path, 'urgent'))
        const spot = when.spotAt(at)
        const how = { ...spot, ...(urgent !== undefined && { urgent }) }
        const placed = Object.keys(spot).length > 0
        if (name !== undefined) once(name, (game) => game.say(name, how), { placed })
        return
      }
      case 'play':
        this.play(cue, path, when)
        return
      case 'hold':
        this.hold(cue, path, when)
        return
      default: {
        const unhandled: never = word
        return unhandled
      }
    }
  }

  private play(cue: Fields, path: string, { at, goesOn, spotAt, path: place }: When): void {
    const name = this.sound(cue, 'play', path, place)
    const id = this.id(cue, place)
    const every = this.reader.number(cue.every, inside(place, 'every'), EVERY)
    if (name === undefined) return
    const callAt = (time: number): Call => {
      const spot = { ...spotAt(time), ...(id !== undefined && { id }) }
      return { at: time, what: 'play', name, run: (game) => game.play(name, spot) }
    }
    const [count, apart] =
      goesOn === undefined || every === undefined ? [1, 0] : [countOf(at, goesOn, every), every]
    this.runs.push({ count, calls: () => timesFrom(at, apart, count).map(callAt) })
  }

  private hold(cue: Fields, path: string, { at, goesOn = at, spotAt, path: place }: When): void {
    const name = this.sound(cue, 'hold', path, place)
    // Two that are held by nobody in particular are two things.
    const id = this.id(cue, place) ?? `${name} at ${amount(at)}`
    if (name === undefined) return
    const hold: Hold = { name, id, from: at, to: goesOn, spotAt }
    this.holds.push(hold)
    const count = countOf(at, goesOn, HOLD_EVERY)
    const calls = (): Call[] => this.holding(hold, timesFrom(at, HOLD_EVERY, count))
    this.runs.push({ count: count + 1, calls })
  }

  /** What is said of a held thing. Where two cues hold the same one, the later cue says where it is. */
  private holding(hold: Hold, times: readonly number[]): Call[] {
    const { name, id, to, spotAt } = hold
    const same = this.holds.filter((each) => each !== hold && each.name === name && each.id === id)
    const later = same.filter((each) => this.holds.indexOf(each) > this.holds.indexOf(hold))
    const isHeldBy = (those: readonly Hold[], time: number): boolean =>
      those.some((each) => each.from <= time + HAIR && time + HAIR < each.to)
    const said = times
      .filter((time) => !isHeldBy(later, time))
      .map((time): Call => {
        const spot = spotAt(time)
        return { at: time, what: 'hold', name, id, run: (game) => game.hold(name, id, spot) }
      })
    const isLetGo = to < this.seconds && !isHeldBy(same, to)
    return isLetGo
      ? [...said, { at: to, what: 'letGo', name, id, run: (game) => game.letGo(name, id) }]
      : said
  }

  // ---------------------------------------------------------------- its fields

  /** The sound that a cue plays or holds. */
  private sound(
    cue: Fields,
    word: 'play' | 'hold',
    path: string,
    place: string,
  ): string | undefined {
    const name = this.named('sounds', cue[word], path)
    if (name === undefined) return undefined
    const { held = false, placed = false } = this.bank.sounds?.[name] ?? {}
    const inBank = (field: string): string =>
      JSON.stringify({ sounds: { [name]: { [field]: true } } })
    if (word === 'hold' && !held) {
      const said = `${quoted(name)} is not held in the bank. "play" plays it once, which is all that a bell or a door needs. What goes on, such as a fire, has ${inBank('held')} in the bank, and a bake sees to it that it goes round`
      this.reader.wrong(path, said)
    }
    if (word === 'play' && held) {
      const said = `${quoted(name)} is held in the bank, and goes round with no end: "hold" keeps it going until a time`
      this.reader.wrong(path, said)
    }
    const [where] = ['x', 'distance', 'behind'].filter((field) => cue[field] !== undefined)
    if (where !== undefined && !placed) {
      const said = `is not heard, since ${quoted(name)} does not stand anywhere: ${inBank('placed')} in the bank gives it a place`
      this.reader.mended(inside(place, where), said)
    }
    return name
  }

  private id(cue: Fields, path: string): string | undefined {
    return this.reader.text(cue.id, inside(path, 'id'), 'the name of one thing', 100)
  }

  /** Something that is done or not. Where it is not, the cue has no need to say so. */
  private yes(value: unknown, path: string): boolean {
    const on = this.reader.flag(value, path)
    if (on === false) this.reader.wrong(path, 'is false, where true is meant, or nothing at all')
    return on === true
  }

  /** Numbers from 0 to 1 by the names of what they are for. */
  private shares(
    value: unknown,
    path: string,
    what: string,
    names: readonly string[],
  ): [name: string, value: number][] {
    const map = this.reader.map(value, path, `${what} by its name with a number from 0 to 1`)
    return Object.entries(map ?? {}).flatMap(([name, given]) => {
      const place = inside(path, name)
      if (!names.includes(name)) {
        this.lacks(place, what.replace(/^an? /, ''), name, names)
        return []
      }
      const share = this.reader.number(given, place, SHARE)
      return share === undefined ? [] : [[name, share] as [string, number]]
    })
  }

  /** A name that the bank has in one of its lists. */
  private named(kind: Kind, value: unknown, path: string, orNone = ''): string | undefined {
    const { bank, reader } = this
    const { what } = KINDS[kind]
    const name = reader.text(value, path, `the name of ${KINDS[kind].is}${orNone}`)
    if (name === undefined) return undefined
    const isIn = (list: Kind): boolean => Object.hasOwn(bank[list] ?? {}, name)
    if (isIn(kind)) return name
    const other = KIND_NAMES.find(isIn)
    if (other) reader.wrong(path, `${quoted(name)} is ${KINDS[other].is}, and ${KINDS[other].by}`)
    else this.lacks(path, what, name, Object.keys(bank[kind] ?? {}))
    return undefined
  }

  private lacks(path: string, what: string, name: string, names: readonly string[]): void {
    const none = names.length === 0 ? ', and no other either' : ''
    const near = nearestNames(name, names, 3, true)
    this.reader.wrong(path, `there is no ${what} ${quotedName(name)}${none}`, near)
  }
}

/** What all that one cue asks for has in common. */
interface When {
  readonly at: number
  readonly goesOn: number | undefined
  readonly spotAt: (time: number) => HeldSpot
  /** How long a change of the cue takes, where that is said. */
  readonly over?: number
  /** The place of the cue in the document. */
  readonly path: string
}

/** How many times fit from `from` on that come `every` seconds apart and before `to`. */
const countOf = (from: number, to: number, every: number): number =>
  Math.max(0, Math.ceil((to - from) / every - HAIR))

const timesFrom = (from: number, every: number, count: number): number[] =>
  Array.from({ length: count }, (_, step) => from + step * every)
