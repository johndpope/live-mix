// The whole sound of a game behind one object. The game says what happens in it,
// where, and what it wishes for, by the names in its bank. What is heard of that,
// when and how loud, is decided here and behind here.
//
// Two promises are kept at this door. A name the bank does not have is said and
// is otherwise silence. And nothing that goes wrong with the sound ever reaches
// the game: it is written down, and whoever makes the game finds it in `state`.

import { type PlanarAudio } from '../core/render/encode'
import { issueLine } from '../headless/issues'
import { readBank } from './bank'
import { type HeldSpot } from './held'
import { createLife, type Running } from './life'
import { BUDGET, createLoader } from './loader'
import { createLost } from './lost'
import { type DescribeDevice } from './notes'
import { type GameNames, loadFirst, loadNamed } from './ready'
import { createReport } from './report'
import { SOONEST } from './rooms'
import { createSession, type Session, type Wishes } from './session'
import {
  type Dropped,
  type GameBank,
  type GameBus,
  type GameClock,
  type GameEvent,
  type GameMeters,
  type MakePlayer,
  type SoundSource,
  type Spot,
} from './types'
import { within } from './wait'

/** How long a game that waits for the sound to be ready waits at most, in seconds. */
export const READY = 5

/** What the sound of a game is made with. Everything but the bank can be left out. */
export interface GameAudioOptions {
  /** A bank, as it was read from JSON. */
  bank: unknown
  /** The address of the folder its files are in, with a slash at the end (default: the page's). */
  base?: string
  /**
   * Makes the context. Called when the game first asks for sound to be ready, and
   * again when one will not start. It is closed when it is given up, and at the end.
   */
  context?: () => BaseAudioContext
  /** Default: the context's own time, and an interval. */
  clock?: GameClock
  /** Default: `fetch`. */
  load?: (url: string) => Promise<ArrayBuffer>
  /** Renders a source that has no files. Left out, such a source is missing. */
  render?: (source: SoundSource, variation: number) => Promise<PlanarAudio>
  /** The players of music the game brings, by the names its bank calls them by. */
  players?: Record<string, MakePlayer>
  /**
   * Finds an instrument or an effect by its id, for music that is played note by
   * note. Left out there are none, and such music is missing. A game hands in
   * `describeStockWasmDevice` of `./dsp`, which has all of the engine's own and is
   * several times the size of this. As the package is built, one device taken out
   * of `./dsp` brings as much.
   */
  device?: DescribeDevice
  /** What chance is drawn from (default 1): the same seed and the same calls sound the same. */
  seed?: number
  /**
   * How much decoded sound is held (default 96 MB). It can be more: what plays is
   * never dropped, and a quarter of this is left to the rest beside it.
   */
  budgetBytes?: number
  /** Told of each thing as it happens. It may ask for the next thing at once. */
  onEvent?: (event: GameEvent) => void
  /**
   * Makes what measures the mix: a node for any of the groups, which hears it as
   * it is heard. Called with each context.
   */
  meters?: (context: BaseAudioContext) => GameMeters
}

/** How a change of the music, of the ambience or of the room comes about. */
export interface ChangeTime {
  /**
   * In how many seconds: 0 is as soon as it can be without a click. Left out, it takes the time that
   * it always does, and music waits for the end of its phrase.
   */
  over?: number
}

/** The sound of a game. No call of it throws, whatever goes wrong. */
export interface GameAudio {
  /**
   * Loads what is asked for by name, or what the first minute needs, and holds
   * the sound still until `wake`. Settles within five seconds and never fails.
   * What has not come by then goes on loading.
   */
  prepare(names?: GameNames): Promise<void>
  /**
   * Lets the sound run. Call it from the first click or key: a browser allows it
   * nowhere else. Calling it from each of them does no harm, and brings the sound
   * back where a browser took it away.
   */
  wake(): void
  /** Plays a sound once, if it may. One that comes while nothing is heard is dropped, and not played later. */
  play(name: string, where?: HeldSpot & { id?: string }): void
  /** Keeps a held sound going for one thing, and says where it is now. Say it again at least every second. */
  hold(name: string, id: string, where?: HeldSpot): void
  letGo(name: string, id: string): void
  /**
   * The music wished for, or null for none. With a time of its own the change waits for nothing: what
   * plays goes in that time, and the next one begins then.
   */
  music(name: string | null, how?: ChangeTime): void
  /** Lays a short piece over the music, which steps back for it. */
  sting(name: string): void
  ambience(name: string | null, how?: ChangeTime): void
  room(name: string | null, how?: ChangeTime): void
  /** Turns a dial of the bank to a value from 0 to 1. It gets there in a second or two. */
  dial(name: string, value: number): void
  /** Has a line said, in its turn. It stands somewhere only if it is told where. */
  say(line: string, options?: Spot & { urgent?: boolean }): void
  /** Ends what is being said and forgets what waits. */
  hush(): void
  /** 0 to 1 for a group or for everything. */
  volume(bus: GameBus | 'all', value: number): void
  mute(on: boolean): void
  /** Everything stands still where it is, and goes on from there with `resume`. */
  pause(): void
  resume(): void
  /** Forgets gaps, waits and lines: for a game that was loaded or begun again. */
  reset(): void
  state(): GameAudioState
  /** Fades what sounds and gives everything back. After it every call does nothing. */
  dispose(): Promise<void>
}

/** How the sound of a game stands. */
export interface GameAudioState {
  /** `waiting` until `wake` worked. `unavailable` when there is no audio here. */
  running: Running
  music: {
    playing: string | null
    wished: string | null
    section: string | null
    layers: string[]
    sting: string | null
  }
  ambience: string | null
  room: string | null
  /** Where each of them stands on its way to where it was set. */
  dials: Record<string, number>
  saying: string | null
  waiting: string[]
  /** How many of each sound, sting and line played, and how many were dropped and why. */
  played: Record<string, number>
  dropped: Record<string, Partial<Record<Dropped, number>>>
  /** What could not be had, each as a sentence. */
  missing: string[]
  /** Decoded sound held, in bytes. */
  bytes: number
}

/** The lists of a bank that a game asks for things from, and what one of each is called. */
const KINDS = {
  sounds: 'sound',
  stings: 'sting',
  music: 'music',
  ambience: 'ambience',
  rooms: 'room',
  lines: 'line',
  dials: 'dial',
} as const satisfies Partial<Record<keyof GameBank, string>>

/** Makes the sound of a game from its bank. Nothing is loaded or made before `prepare` or `wake`. */
export function createGameAudio(options: GameAudioOptions): GameAudio {
  // Where no types are checked it can be called with nothing. It has no bank then, and says so.
  if (!options) return createGameAudio({} as GameAudioOptions)
  const { base = '', load = fetched, render, players = {}, device = () => undefined } = options
  const { seed = 1, budgetBytes = BUDGET, context: make = contextHere() } = options
  const read = readBank(options.bank)
  const bank: GameBank = read.value ?? { format: 1 }
  const issues = read.issues.map(issueLine)
  const report = createReport(options.onEvent)
  const wishes: Wishes = {
    ...{ music: null, ambience: null, room: null },
    dials: { ...bank.dials },
    volumes: { all: 1, music: 1, ambience: 1, effects: 1, voice: 1 },
  }

  const now = (): number => life.session?.now() ?? 0
  // A rehearsal goes by the clock that was handed in, and by no other: how long it takes is not heard.
  const lost = createLost(options.clock ? now : () => performance.now() / 1000)
  const loader = createLoader({ base, load, render, budgetBytes, lost, tell: report.tell })
  const life = createLife({
    make,
    report,
    build(context) {
      const clock = options.clock ?? { now: () => context.currentTime, every }
      return createSession({
        ...{ context, bank, wishes, clock, loader, lost, report, seed, players },
        describe: device,
        isHeard: () => life.isHeard(),
        meters: options.meters,
      })
    },
  })
  /** Settles when the sound is over, for whoever still waits for it to be ready. */
  let letGo = (): void => {}
  const isOver = new Promise<void>((resolve) => {
    letGo = resolve
  })

  /** Does what the game asks for. It never hears of it when that fails. */
  const quietly = (act: (session: Session | null) => void): void => {
    if (life.running !== 'over') report.quietly(() => act(life.session))
  }

  /** Whether the bank has it. If not that is said, since nobody hears a mistyped name. */
  const has = (kind: keyof typeof KINDS, name: string): boolean => {
    if (Object.hasOwn(bank[kind] ?? {}, name)) return true
    const called = KINDS[kind]
    report.tell(`${called} ${name}`, `The bank has no ${called} called "${name}".`)
    return false
  }

  const wish = (
    what: 'music' | 'ambience' | 'room',
    name: string | null,
    how: ChangeTime | undefined,
  ): void =>
    quietly((session) => {
      const said = how?.over
      const isThere = name !== null && has(what === 'room' ? 'rooms' : what, name)
      const wished = isThere ? name : null
      const over = Number.isFinite(said) ? Math.max(SOONEST, said ?? 0) : undefined
      // A game may well say with every picture it draws where it is. Music can still wait for the end of
      // its phrase by then, and with a time of its own it waits no longer.
      if (wishes[what] === wished && (what !== 'music' || over === undefined)) return
      wishes[what] = wished
      session?.follow(what, over)
    })

  return {
    prepare(names) {
      let work: Promise<void> | undefined
      let isWaitedFor = true
      quietly(() => {
        const session = life.ready()
        if (!session) return
        const own = { bank, loader, budgetBytes, session }
        const isAwaited = (): boolean => isWaitedFor
        const loading = names
          ? loadNamed(ofThese(names, has), isAwaited, own)
          : loadFirst(wishes, isAwaited, own)
        work = Promise.all([session.mixer.whole, loading]).then(() => {})
      })
      if (!work) return Promise.resolve()
      return within(READY, Promise.race([work, isOver])).then(() => {
        isWaitedFor = false
      })
    },
    wake: () => quietly(() => life.wake()),
    play: (name, where = {}) =>
      quietly((session) => {
        has('sounds', name)
        if (session) session.cues.play(name, where, now())
        else report.dropped(name, 'silent', 0)
      }),
    hold: (name, id, where) =>
      quietly((session) => {
        has('sounds', name)
        session?.cues.hold(name, id, where, now())
      }),
    letGo: (name, id) => quietly((session) => session?.cues.letGo(name, id, now())),
    music: (name, how) => wish('music', name, how),
    sting: (name) =>
      quietly((session) => {
        has('stings', name)
        if (session) session.pieces.sting(name, now())
        else report.dropped(name, 'silent', 0)
      }),
    ambience: (name, how) => wish('ambience', name, how),
    room: (name, how) => wish('room', name, how),
    dial: (name, value) =>
      quietly((session) => {
        if (!has('dials', name) || !Number.isFinite(value)) return
        wishes.dials[name] = Math.min(1, Math.max(0, value))
        session?.dial(name)
      }),
    say: (line, how = {}) =>
      quietly((session) => {
        has('lines', line)
        if (session) session.speech.say(line, how, now())
        else report.dropped(line, 'silent', 0)
      }),
    hush: () => quietly((session) => session?.speech.hush(now())),
    volume: (bus, value) =>
      quietly((session) => {
        if (!Object.hasOwn(wishes.volumes, bus) || !Number.isFinite(value)) return
        wishes.volumes[bus] = Math.min(1, Math.max(0, value))
        session?.volume(bus)
      }),
    mute: (on) => quietly(() => life.mute(on)),
    pause: () => quietly(() => life.pause(true)),
    resume: () => quietly(() => life.pause(false)),
    reset: () => quietly((session) => session?.reset()),
    state() {
      const { session, running } = life
      const time = now()
      const { music, ambience, room } = wishes
      return {
        running,
        music: session?.pieces.state(time) ?? {
          ...{ playing: null, wished: music, section: null, layers: [], sting: null },
        },
        ...{ ambience, room },
        dials: { ...(session?.dials() ?? wishes.dials) },
        saying: session?.speech.saying(time) ?? null,
        waiting: session?.speech.waiting(time) ?? [],
        ...{ played: report.plays, dropped: report.drops, missing: [...issues, ...report.missing] },
        bytes: loader.bytes,
      }
    },
    async dispose() {
      letGo()
      // What still waits to be loaded is not asked for any more while the sound fades.
      loader.dispose()
      await life.dispose()
    },
  }
}

/** Of `names` those that the bank has. The others are said. */
function ofThese(
  names: GameNames,
  has: (kind: keyof typeof KINDS, name: string) => boolean,
): GameNames {
  const kinds = ['sounds', 'stings', 'music', 'lines', 'ambience', 'rooms'] as const
  return Object.fromEntries(
    kinds.map((kind) => [kind, (names[kind] ?? []).filter((name) => has(kind, name))]),
  )
}

/** What makes a context where there are any: in a browser. */
function contextHere(): (() => BaseAudioContext) | undefined {
  if (typeof AudioContext === 'undefined') return undefined
  return () => new AudioContext()
}

async function fetched(url: string): Promise<ArrayBuffer> {
  const answer = await fetch(url)
  if (!answer.ok) throw new Error(`the server answered ${answer.status}`)
  return answer.arrayBuffer()
}

function every(seconds: number, run: () => void): () => void {
  const id = setInterval(run, seconds * 1000)
  return () => clearInterval(id)
}
