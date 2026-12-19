// Plays a script with the engine of a game and no game. The render stands still
// wherever something is due, which is a call of the script or a turn of the
// engine, and goes on once that is done. So nothing hangs on how fast the
// computer is, and the same script played twice is the same sound.

import { type PlanarAudio } from '../../core/render/encode'
import { holdFrame, holdRenderAt } from '../../core/render/hold'
import { createGameAudio, type GameAudio, READY } from '../../game/game-audio'
import { HAIR } from '../../game/phrase-clock'
import { type GameNames } from '../../game/ready'
import {
  type GameBank,
  type GameBus,
  type GameClock,
  type GameEvent,
  type MakePlayer,
} from '../../game/types'
import { asAudioContext, HeadlessBuffer, HeadlessContext } from '../context'
import { HOP_SEC } from '../piece/series'
import { STOCK_DEVICES } from '../piece/sounds'
import { Meter } from './meter'
import { type Call, type Script } from './script'
import { GAME_RATE } from './thing'

/** The groups of a game, and what its rooms give back of all of them. */
export const HEARD = ['music', 'ambience', 'effects', 'voice', 'rooms'] as const
export type Heard = GameBus | 'rooms'
/** And all of it together, as it comes to the ceiling that it ends with. */
const METERS = [...HEARD, 'mix'] as const
export type Metered = (typeof METERS)[number]

/** What chance draws from here: what it draws from in a game that says nothing of it. */
export const SEED = 1
/** What the script asks for comes with the next stretch that is rendered, in seconds. */
export const AT_ONCE = 0.01
/** The engine of a game waits so long for its sounds and no longer. This near to it counts as the whole of it, in seconds. */
const NEAR = 0.1
/** How often it is asked again for what had not come by then: in all that is half an hour. */
const MOST_TURNS = 360

/** A sound that a game would load, or why there is none. */
export type Loaded = PlanarAudio | { readonly missing: string }

export interface ToPlay {
  /** A bank that was baked. */
  readonly bank: GameBank
  /** What is at each address in it. */
  readonly files: ReadonlyMap<string, Loaded>
  /** What of it is heard, which has to be there before the game begins. */
  readonly names: GameNames
  readonly script: Script
  /** From when on it is heard, in seconds, where that is not from its start. */
  readonly from?: number
  /** From when on it is worked out for that. */
  readonly workedFrom?: number
}

/** Something that happened. Music and layers are told of a little before their time. */
export interface ToldEvent extends GameEvent {
  readonly toldSec: number
}

export interface Played {
  readonly audio: PlanarAudio
  /** In the order they were told. */
  readonly events: readonly ToldEvent[]
  /** How strong each group was in each tenth of a second, as the ear weighs it: not at all before it is heard. */
  readonly heard: Readonly<Record<Heard, Float32Array>>
  /** How high the peaks of each were there, and those of the mix before its ceiling, as factors. */
  readonly peaks: Readonly<Record<Metered, Float32Array>>
  /** What the engine could not have, in its own sentences. */
  readonly missing: readonly string[]
}

export interface PlayRun {
  readonly signal?: AbortSignal
  /** Told how much of it is played, from 0 to 1. */
  readonly onProgress?: (done: number) => void
}

/** Plays a script to its end. */
export async function playScript(
  { bank, files, names, script: { seconds, calls }, from = 0, workedFrom = 0 }: ToPlay,
  { signal, onProgress }: PlayRun = {},
): Promise<Played> {
  const shelf = shelfOf(files)
  const context = new HeadlessContext({
    ...{ numberOfChannels: 2, length: Math.round(seconds * GAME_RATE), sampleRate: GAME_RATE },
    ...{ signal, onProgress, decode: shelf.decode, heardFrom: workedFrom },
  })
  const stage = stageOf(context, shelf.settled)
  const events: ToldEvent[] = []
  const meters = new Map<Metered, Meter>()
  const game = createGameAudio({
    ...{ bank, seed: SEED, load: shelf.load, clock: stage.clock },
    device: (id) => STOCK_DEVICES.describe(id),
    context: () => asAudioContext(context),
    players: playersOf(bank),
    // Whatever was loaded stays, so that nothing has to be loaded again in the middle.
    budgetBytes: Infinity,
    onEvent: (event) => events.push({ ...event, toldSec: context.currentTime }),
    meters: () => {
      for (const name of METERS) meters.set(name, new Meter(context))
      return Object.fromEntries(meters)
    },
  })
  try {
    await readied(() => game.prepare(names), signal)
    game.wake()
    const audio = await stage.render(calls, game)
    const before = Math.round(from / HOP_SEC)
    const each = (row: (meter: Meter) => Float32Array): Record<Metered, Float32Array> => {
      const rows = [...meters].map(([name, its]) => [name, row(its).fill(0, 0, before)])
      return Object.fromEntries(rows) as Record<Metered, Float32Array>
    }
    return {
      ...{ audio, events, missing: game.state().missing },
      heard: each((meter) => meter.power(seconds)),
      peaks: each((meter) => meter.peaks(seconds)),
    }
  } finally {
    await game.dispose()
  }
}

/**
 * Has a game make ready for as long as that takes. The engine waits a few
 * seconds and then lets a game begin with what is there by then. A rehearsal
 * that did so would not be the same on every computer.
 */
export async function readied(prepare: () => Promise<void>, signal?: AbortSignal): Promise<void> {
  for (let turn = 0; turn < MOST_TURNS; turn += 1) {
    signal?.throwIfAborted()
    const since = performance.now()
    await prepare()
    if (performance.now() - since < (READY - NEAR) * 1000) return
  }
}

/**
 * What stands for the players that the code of a game hands in. None of them is
 * here. The engine would say that somebody forgot them, and nobody did.
 */
function playersOf({ music = {} }: GameBank): Record<string, MakePlayer> {
  const isElsewhere = (): never => {
    throw new Error('the code of the game plays it, and a rehearsal has none of that')
  }
  return Object.fromEntries(
    Object.values(music).flatMap(({ player }) =>
      player === undefined ? [] : [[player, isElsewhere]],
    ),
  )
}

/** Files that are in memory, for an engine that loads each by its address and then decodes it. */
interface Shelf {
  readonly load: (url: string) => Promise<ArrayBuffer>
  readonly decode: (data: ArrayBuffer) => Promise<HeadlessBuffer>
  /** Waits until what was asked for is there, or is known not to be. */
  readonly settled: () => Promise<void>
}

function shelfOf(files: ReadonlyMap<string, Loaded>): Shelf {
  const loaded = new Map<ArrayBuffer, PlanarAudio>()
  let isAsked = false
  return {
    load(url) {
      isAsked = true
      const file = files.get(url) ?? { missing: 'nothing was made for it' }
      // The engine says it inside of a sentence of its own.
      if ('missing' in file) return Promise.reject(new Error(file.missing.replace(/\.$/, '')))
      const data = new ArrayBuffer(1)
      loaded.set(data, file)
      return Promise.resolve(data)
    },
    decode(data) {
      const audio = loaded.get(data)
      loaded.delete(data)
      if (!audio) return Promise.reject(new Error('it was read before'))
      const { channels, sampleRate } = audio
      const { length } = channels[0]
      return Promise.resolve(new HeadlessBuffer({ channels: [...channels], length, sampleRate }))
    },
    async settled() {
      if (!isAsked) return
      isAsked = false
      // All of it is in memory, so once this thread was free for a moment it has come.
      await new Promise((resolve) => setTimeout(resolve, 0))
    },
  }
}

/** A turn of the engine that comes again and again. */
interface Round {
  next: number
  readonly every: number
  readonly run: () => void
}

/** Where a game is played whose time is moved by its render. */
interface RenderStage {
  readonly clock: GameClock
  /** Renders all of it, and makes each call when it is due. */
  readonly render: (calls: readonly Call[], game: GameAudio) => Promise<PlanarAudio>
}

/** `settled` waits for what was asked for at a stop: how long that takes is not to be heard. */
function stageOf(context: HeadlessContext, settled: () => Promise<void>): RenderStage {
  const rounds = new Set<Round>()
  const now = (): number => context.currentTime
  return {
    clock: {
      now,
      // As on a page the first turn comes after one of its times, and not at once.
      every(seconds, run) {
        const round: Round = { next: now() + seconds, every: seconds, run }
        rounds.add(round)
        return () => rounds.delete(round)
      },
    },
    async render(calls, game) {
      const failures: unknown[] = []
      let made = 0
      const stop = async (): Promise<void> => {
        const isDue = (time: number): boolean => time <= now() + HAIR
        while (made < calls.length && isDue(calls[made].at)) {
          made += 1
          calls[made - 1].run(game)
        }
        for (const round of [...rounds]) {
          // One turn can be the end of another.
          if (!rounds.has(round) || !isDue(round.next)) continue
          round.next += round.every
          round.run()
        }
        await settled()
        const turns = [...rounds].map(({ next }) => next)
        stopAt(Math.max(now() + HAIR, Math.min(calls[made]?.at ?? Infinity, ...turns)))
      }
      const stopAt = (time: number): void => {
        if (holdFrame(time, context.sampleRate) >= context.length) return
        // What fails there must not leave the render standing. It is told when that is over.
        holdRenderAt(context, time, stop).catch((error: unknown) => failures.push(error))
      }
      stopAt(0)
      const { channels, sampleRate } = channelsOf(await context.startRendering())
      if (failures.length > 0) throw failures[0]
      return { channels, sampleRate }
    },
  }
}

const channelsOf = (buffer: HeadlessBuffer): PlanarAudio => ({
  channels: Array.from({ length: buffer.numberOfChannels }, (_, c) => buffer.getChannelData(c)),
  sampleRate: buffer.sampleRate,
})
