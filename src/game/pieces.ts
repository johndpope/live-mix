// The music of a game as it is played. The director says when a piece begins
// and where it ends (`director.ts`). Here each piece has a player, which is made
// when its music is wished for: one of baked files, one of notes, or one the
// game brought. The music that plays goes on until the next one is there to be
// heard, and music that cannot be had is silence.
//
// A player is told what comes about a second ahead, a phrase at a time, with
// the layers that are in from that phrase on. Its sound goes through two gains of
// its own, which is where a piece comes in and fades.

import { dbToGain } from '../core/devices/native/units'
import { type Engine } from '../core/Engine'
import { canHoldRender, holdRenderAt, RENDER_QUANTUM_FRAMES } from '../core/render/hold'
import { type Readings } from './dials'
import { createDirector, FADED, MUSIC } from './director'
import { createLineup, type Lineup } from './layers'
import { fileOf, type Wanted } from './loader'
import { HAIR } from './phrase-clock'
import { createPhrasePlayer, type FileHad, type SectionPlayer } from './phrases'
import { reasonOf } from './report'
import { createStings } from './stings'
import {
  type BankFile,
  type BankMusic,
  type BankPhrase,
  type BankSting,
  type MakePlayer,
  type MusicPlayer,
} from './types'
import { type Stage } from './voices'
import { within } from './wait'

/** Times in seconds. */
const TIMES = {
  /** How far ahead a player is told what comes: more than a page stands still for. */
  ahead: 1,
  /** How long a piece that fades is there. After seven of its time constants it is 60 dB down. */
  fade: 7 * MUSIC.fadeOut,
  /** How often the layers are asked for a player that does not say where its phrases end. */
  phrase: 8,
  /** How long a render waits at most for a player that is made in the middle of it. */
  made: 5,
} as const

/** How many players are kept that have not begun: a game goes back and forth over a threshold. */
const SPARES = 4

/** How the music stands, for whoever asks. */
export interface PiecesState {
  readonly playing: string | null
  readonly wished: string | null
  readonly section: string | null
  readonly layers: string[]
  readonly sting: string | null
}

/** The music of a game. Every name it is given is one of the bank's. */
export interface Pieces {
  /** With `over` the change waits for nothing but the next one to be there, and takes so many seconds. */
  wish(name: string | null, over?: number): void
  sting(name: string, now: number): void
  /** Asked often, with where the dials stand. */
  step(now: number, dials: Readings): void
  /** Has everything a piece is played with. */
  prepare(name: string): Promise<void>
  state(now: number): PiecesState
  dispose(): void
}

export interface PiecesOptions {
  readonly engine: Engine
  readonly music: Readonly<Record<string, BankMusic>>
  readonly stings: Readonly<Record<string, BankSting>>
  /** The players the game brought, by the names the bank calls them by. */
  readonly players: Readonly<Record<string, MakePlayer>>
  /** Makes the player of a piece that is written as notes. */
  readonly notes: MakePlayer
}

interface Piece {
  readonly name: string
  readonly music: BankMusic
  readonly out: GainNode
  readonly room: GainNode
  readonly lineup: Lineup
  player: MusicPlayer | null
  /** Settles once the player is there, or turned out not to be had. */
  coming: Promise<void>
  /** Lets go of its files. */
  release: () => void
  /** Everything before this was told to the player, and here the next phrase begins. */
  reach: number
  next: number
  /** The layers of each phrase that was told, the newest last. */
  phrases: { readonly from: number; readonly layers: ReadonlySet<string> }[]
  /** Where it begins to fade, or where it is gone when it goes in a time of its own. */
  end: number
  /** Until when it is heard. */
  gone: number
  /** How loud it is at a time, by what was put on the timeline of its gains. */
  levelAt: (time: number) => number
}

/** The files of a piece, in the order they are played. */
export function filesOf(name: string, { phrases = [] }: BankMusic): Wanted[] {
  return phrases.flatMap((phrase) => filesIn(name, phrase))
}

function filesIn(name: string, phrase: BankPhrase | undefined): Wanted[] {
  return Object.values(phrase?.files ?? {}).map((file) => wantedOf(name, file))
}

const wantedOf = (name: string, file: BankFile): Wanted => fileOf(`the music "${name}"`, file)

/** Whether a piece is played from files. One that has notes as well is played from those if it says so. */
export function isBaked({ phrases = [], parts, live, player }: BankMusic): boolean {
  if (player !== undefined || (live && parts)) return false
  return phrases.some(({ files = {} }) => Object.keys(files).length > 0)
}

/** Makes what plays the music of a bank. */
export function createPieces(options: PiecesOptions, stage: Stage): Pieces {
  const { engine, music: bank, players, notes } = options
  const { context, mixer, loader, lost, report, seed } = stage
  const director = createDirector()
  const stings = createStings(options.stings, director, stage)
  const lineups = new Map<string, Lineup>()
  /** Those that have not begun, the one that was wanted last at the end. */
  const spares = new Map<string, Piece>()
  /** The one that plays, or is about to. Once it is to end it is one of those that leave. */
  let current: Piece | null = null
  let leaving: Piece[] = []
  let wished: string | null = null
  /** In how many seconds the change to that is to come about, where it has a time of its own. */
  let over: number | undefined
  let keepWished = (): void => {}

  // ---------------------------------------------------------------- making one

  const makePlayer = async (piece: Piece): Promise<MusicPlayer> => {
    const { name, music, out, room } = piece
    const forPlayer = { engine, out, room, name, music, seed }
    if (music.player !== undefined) {
      const called = `player called "${music.player}"`
      if (!Object.hasOwn(players, music.player)) throw new Error(`no ${called} was handed in`)
      const made = (await players[music.player](forPlayer)) as MusicPlayer | undefined
      if (!made) throw new Error(`what makes the ${called} gave none back`)
      return made
    }
    if (music.parts) return notes(forPlayer)
    throw new Error('it has no phrases to play, so it was not baked yet')
  }

  const fail = (name: string, error: unknown): void => {
    lost.add(`music ${name}`)
    report.tell(`music ${name}`, `The music "${name}" cannot be played: ${reasonOf(error)}.`)
  }

  const fileHad = (
    name: string,
    file: BankFile,
    when: 'now' | 'ahead' = 'now',
  ): AudioBuffer | null | undefined => {
    const wanted = wantedOf(name, file)
    const there = loader.get(wanted)
    if (there) return there
    if (loader.isLost(wanted)) return null
    void loader.load(wanted, when)
    return undefined
  }

  const make = (name: string): Piece => {
    const music = bank[name]
    const [out, room] = [context.createGain(), context.createGain()]
    for (const { gain } of [out, room]) gain.value = 0
    out.connect(mixer.music.out)
    room.connect(mixer.music.room)
    const lineup = lineups.get(name) ?? createLineup(name, music.layers, seed)
    lineups.set(name, lineup)
    const piece: Piece = {
      ...{ name, music, out, room, lineup },
      ...{ player: null, coming: Promise.resolve(), release: () => {} },
      ...{ reach: Infinity, next: Infinity, phrases: [], end: Infinity, gone: Infinity },
      levelAt: () => 0,
    }
    if (isBaked(music)) {
      const had: FileHad = (file, when) => fileHad(name, file, when)
      piece.player = createPhrasePlayer({ engine, out, room, name, music, seed }, had)
      return piece
    }
    piece.coming = makePlayer(piece).then(
      (player) => {
        piece.player = player
        if (piece.end < Infinity) report.quietly(() => player.dispose())
      },
      (error: unknown) => {
        // Nobody misses one that was put away meanwhile.
        if (piece.end === Infinity) fail(name, error)
      },
    )
    // A render goes on meanwhile, how far depends on the machine, and then no two renders are alike.
    if (canHoldRender(context)) {
      const next = context.currentTime + RENDER_QUANTUM_FRAMES / context.sampleRate
      holdRenderAt(context, next, () => within(TIMES.made, piece.coming)).catch(() => {})
    }
    return piece
  }

  const takeDown = (piece: Piece): void => {
    piece.end = -Infinity
    report.quietly(() => piece.player?.dispose())
    piece.out.disconnect()
    piece.room.disconnect()
    piece.release()
  }

  const putAway = (name: string): void => {
    const piece = spares.get(name)
    spares.delete(name)
    if (piece) takeDown(piece)
  }

  const spareOf = (name: string): Piece => {
    const piece = spares.get(name) ?? make(name)
    spares.delete(name)
    spares.set(name, piece)
    for (const other of spares.keys()) if (spares.size > SPARES) putAway(other)
    return piece
  }

  /**
   * Whether a piece could not be had, or broke, a moment ago. Once it may be tried again another is
   * made, since the one that failed may be half of one.
   */
  const isLost = (name: string): boolean => {
    if (lost.has(`music ${name}`)) return true
    if (lost.forget(`music ${name}`)) putAway(name)
    return false
  }

  // ---------------------------------------------------------------- what is wished for

  const load = (name: string): Promise<unknown> => {
    const first = new Set(filesIn(name, bank[name].phrases?.[0]).map(({ key }) => key))
    const all = filesOf(name, bank[name])
    return Promise.all(all.map((each) => loader.load(each, first.has(each.key) ? 'now' : 'ahead')))
  }

  /** Whether a piece can begin. */
  const standing = (piece: Piece): 'ready' | 'coming' | 'lost' => {
    if (!isBaked(piece.music)) return piece.player ? 'ready' : 'coming'
    // It can with the first phrase of which something came, once none before it is on its way any more.
    for (const { files = {} } of piece.music.phrases ?? []) {
      const had = Object.values(files).map((file) => fileHad(piece.name, file))
      if (had.includes(undefined)) return 'coming'
      if (had.some((file) => file !== null)) return 'ready'
    }
    return 'lost'
  }

  /** What the director is to go by. */
  const goal = (): string | null => {
    if (wished === null || current?.name === wished) return wished
    if (isLost(wished)) return null
    const stands = standing(spareOf(wished))
    if (stands === 'ready') return wished
    return stands === 'coming' ? (current?.name ?? null) : null
  }

  // ---------------------------------------------------------------- what plays

  const begin = (name: string, at: number, isWhole = false): void => {
    const piece = spareOf(name)
    spares.delete(name)
    piece.release = loader.keep(filesOf(name, piece.music))
    piece.reach = at
    piece.next = at
    const level = dbToGain(piece.music.level ?? 0)
    for (const { gain } of [piece.out, piece.room]) {
      if (isWhole) gain.setValueAtTime(level, at)
      else gain.setTargetAtTime(level, at, MUSIC.fadeIn)
    }
    piece.levelAt = (time) =>
      time < at ? 0 : isWhole ? level : level * (1 - Math.exp((at - time) / MUSIC.fadeIn))
    current = piece
    report.tell(`music ${name}`, null)
    tried(piece, (player) => player.begin(at))
    report.event('music', name, at)
  }

  const end = (piece: Piece, at: number): void => {
    for (const { gain } of [piece.out, piece.room]) gain.setTargetAtTime(0, at, MUSIC.fadeOut)
    const { levelAt } = piece
    piece.levelAt = (time) =>
      time < at ? levelAt(time) : levelAt(at) * Math.exp((at - time) / MUSIC.fadeOut)
    piece.gone = at + FADED
    leave(piece, at, at)
  }

  /** The piece goes from `at` on, and of it nothing begins after `until`. */
  const leave = (piece: Piece, at: number, until: number): void => {
    if (piece === current) {
      piece.lineup.clear()
      // The layers that are in stay until then.
      piece.next = Infinity
      leaving.push(piece)
      current = null
      // One that leaves already and goes sooner was told of then.
      report.event('music over', piece.name, at)
    }
    piece.end = until
    tried(piece, (player) => player.end(until))
  }

  /**
   * All that plays goes to nothing in a straight line, and plays on until then: what only came near
   * nothing would still be heard under what begins there. What was to go later goes now.
   */
  const letGo = (at: number, seconds: number): void => {
    const until = at + seconds
    for (const piece of [...leaving, ...(current ? [current] : [])]) {
      if (piece.gone <= until + HAIR) continue
      const level = piece.levelAt(at)
      for (const { gain } of [piece.out, piece.room]) {
        gain.cancelScheduledValues(at)
        gain.setValueAtTime(level, at)
        gain.linearRampToValueAtTime(0, until)
      }
      piece.levelAt = (time) => level * Math.min(1, Math.max(0, (until - time) / seconds))
      piece.gone = until
      // One whose end is behind it was told of then, and only what still rings of it goes sooner.
      if (piece.end > at) leave(piece, at, Math.min(piece.end, until))
    }
  }

  /** Tells the player everything up to `TIMES.ahead` from now, and nothing after the end of its piece. */
  const goOn = (piece: Piece, player: MusicPlayer, now: number, dials: Readings): void => {
    const horizon = Math.min(now + TIMES.ahead, piece.end)
    if (piece.reach >= horizon) return
    do {
      const { next, lineup } = piece
      if (piece.reach >= next - HAIR) {
        const { layers, came, left } = lineup.phrase(next, dials)
        for (const name of came) report.event('layer in', name, next)
        for (const name of left) report.event('layer out', name, next)
        piece.phrases = [...piece.phrases.slice(-20), { from: next, layers }]
        const after = player.phraseEnd(next)
        piece.next = after !== null && after > next + HAIR ? after : next + TIMES.phrase
      }
      piece.reach = Math.min(piece.next, horizon)
      const layers = piece.phrases.at(-1)?.layers ?? new Set()
      player.schedule(piece.reach, { dials, layers })
    } while (piece.reach < horizon)
  }

  /** Asks something of a player, which may be one of the game's. One that fails is taken out. */
  const tried = <T>(piece: Piece, ask: (player: MusicPlayer) => T): T | undefined => {
    if (!piece.player) return undefined
    try {
      return ask(piece.player)
    } catch (error) {
      fail(piece.name, error)
      director.gone(piece.name)
      takeDown(piece)
      if (current === piece) current = null
      leaving = leaving.filter((each) => each !== piece)
      return undefined
    }
  }

  const heardAt = (now: number): Piece | undefined =>
    [...leaving, ...(current ? [current] : [])].find(
      ({ end: over, phrases }) => now < over && phrases.length > 0 && now >= phrases[0].from - HAIR,
    )

  return {
    wish(name, seconds) {
      over = seconds
      if (name === wished) return
      wished = name
      const before = keepWished
      keepWished = name === null ? () => {} : loader.keep(filesOf(name, bank[name]))
      if (name !== null) void load(name)
      before()
    },
    sting: (name, now) => stings.ask(name, now),
    step(now, dials) {
      director.wish(goal(), now, over)
      const phraseEnd = current && tried(current, (player) => player.phraseEnd(now))
      for (const step of director.step(now, phraseEnd ?? null)) {
        if (step.do === 'begin') begin(step.name, step.at, step.isWhole)
        else if (step.do === 'step back') stings.play(step.at, step.until)
        else if (step.do === 'let go') letGo(step.at, step.over)
        else if (current) end(current, step.at)
      }
      // The end of a piece can be fixed long before its player was told everything up to there.
      for (const piece of [...leaving, ...(current ? [current] : [])]) {
        tried(piece, (player) => goOn(piece, player, now, dials))
      }

      const isOver = (piece: Piece): boolean => piece.end + TIMES.fade <= now
      for (const piece of leaving) if (isOver(piece)) takeDown(piece)
      leaving = leaving.filter((piece) => !isOver(piece))
      stings.step(now)
    },
    async prepare(name) {
      // One that plays has its player, and one that was lost a moment ago is left alone.
      const isToCome = current?.name !== name && !isLost(name)
      await Promise.all([load(name), isToCome && spareOf(name).coming])
    },
    state(now) {
      const piece = heardAt(now)
      const sectionOf = (player: Partial<SectionPlayer>): string | null =>
        player.section?.(now) ?? null
      return {
        playing: piece?.name ?? null,
        wished,
        section: (piece && tried(piece, sectionOf)) ?? null,
        layers: [...(piece?.phrases.filter(({ from }) => from <= now + HAIR).at(-1)?.layers ?? [])],
        sting: director.state(now).sting,
      }
    },
    dispose() {
      for (const piece of [...spares.values(), ...leaving, current]) if (piece) takeDown(piece)
    },
  }
}
