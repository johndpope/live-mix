// The sound of a game on one context: the mix, and all that plays into it. It is
// made with the context and goes with it, and then another begins, whose time is
// at 0 again. So what a game has asked for is kept outside of this, and a session
// begins with it.
//
// Ten times a second everything here is asked what comes next, and puts that on
// the timeline a little ahead. Each is asked by itself: one that breaks leaves
// the others sounding.

import { type IntervalId } from '../core/clock'
import { createEngine } from '../core/Engine'
import { createAmbiences } from './ambience'
import { createBeds } from './beds'
import { createCues, type Cues } from './cues'
import { createDials, type Readings } from './dials'
import { type Loader } from './loader'
import { type Lost } from './lost'
import { createMixer, type Mixer } from './mixer'
import { createNotePlayers, type DescribeDevice } from './notes'
import { createPieces, type Pieces } from './pieces'
import { type Report } from './report'
import { createSpeech, type Speech } from './speech'
import {
  type GameBank,
  type GameBus,
  type GameClock,
  type GameMeters,
  type MakePlayer,
} from './types'

/** How often everything is asked what comes next, in seconds. */
export const TURN = 0.1

/** What a game has asked for that holds until it asks for something else. */
export interface Wishes {
  music: string | null
  ambience: string | null
  room: string | null
  /** Where each dial was set, from 0 to 1. */
  readonly dials: Record<string, number>
  /** From 0 to 1. */
  readonly volumes: Record<GameBus | 'all', number>
}

export interface SessionOptions {
  readonly context: BaseAudioContext
  readonly bank: GameBank
  readonly wishes: Readonly<Wishes>
  readonly clock: GameClock
  readonly loader: Loader
  /** Where the loader writes down what could not be had. The music does so as well. */
  readonly lost: Lost
  readonly report: Report
  readonly seed: number
  readonly players: Readonly<Record<string, MakePlayer>>
  readonly describe: DescribeDevice
  /** Whether anything is heard just now. */
  readonly isHeard: () => boolean
  readonly meters?: (context: BaseAudioContext) => GameMeters
}

/** The sound on one context. */
export interface Session {
  readonly mixer: Mixer
  readonly cues: Cues
  readonly speech: Speech
  readonly pieces: Pieces
  now(): number
  /** Goes by what is wished for now, in `over` seconds where that is said. */
  follow(wish: Exclude<keyof Wishes, 'dials' | 'volumes'>, over?: number): void
  /** A dial was set. Nobody has heard it anywhere else before `begin`, so until then it does not glide. */
  dial(name: string): void
  volume(of: GameBus | 'all'): void
  dials(): Readings
  /** From here on time passes. */
  begin(): void
  /** For a game that begins again: nothing is waited for and nothing held any more. */
  reset(): void
  dispose(): void
}

/** Makes everything that sounds on a context, and asks for what is wished for. */
export function createSession(options: SessionOptions): Session {
  const { context, bank, wishes, loader, lost, report, seed, players, describe, isHeard } = options
  // Where the game moves the clock itself, what breaks here must not break that.
  const clock: GameClock = {
    now: () => options.clock.now(),
    every: (seconds, run) => options.clock.every(seconds, () => report.quietly(run)),
  }
  loader.use(context)
  const engine = createEngine({
    context,
    master: { gain: 0 },
    // A player the game brings may let the engine's transport run. That goes by the game's clock as well.
    setIntervalFn: (run, ms) => clock.every(ms / 1000, run) as unknown as IntervalId,
    clearIntervalFn: (stop) => (stop as unknown as () => void)(),
  })
  // What the context before this one had to do without, this one may have.
  report.tell('mixer', null)
  let meters: GameMeters = {}
  report.quietly(() => {
    meters = options.meters?.(context) ?? {}
  })
  const mixer = createMixer(engine, bank, (sentence) => report.tell('mixer', sentence), meters)
  const stage = { context, mixer, loader, lost, report, seed, isHeard }
  const cues = createCues(bank.sounds ?? {}, stage)
  const speech = createSpeech(bank.lines ?? {}, stage)
  const beds = createBeds(bank.ambience ?? {}, stage)
  const ambiences = createAmbiences(bank.ambience ?? {}, seed)
  const pieces = createPieces(
    {
      engine,
      music: bank.music ?? {},
      stings: bank.stings ?? {},
      players,
      notes: createNotePlayers({ clock, describe, say: report.tell }),
    },
    stage,
  )
  let dials = createDials(wishes.dials)
  let stop: (() => void) | null = null

  const turn = (): void => {
    const time = clock.now()
    const readings = dials.read(time)
    report.quietly(() => pieces.step(time, readings))
    report.quietly(() => cues.step(time))
    report.quietly(() => beds.step(time, ambiences.beds(readings)))
    report.quietly(() => {
      for (const happening of ambiences.step(time, readings)) cues.happen(happening)
    })
    report.quietly(() => speech.step(time))
    report.quietly(() => mixer.step(time))
  }

  const session: Session = {
    ...{ mixer, cues, speech, pieces },
    now: () => clock.now(),
    follow(wish, over) {
      const name = wishes[wish]
      const time = clock.now()
      switch (wish) {
        case 'music':
          pieces.wish(name, over)
          // What has a time of its own begins with the call, and not with the next turn.
          if (over !== undefined) pieces.step(time, dials.read(time))
          return
        case 'ambience':
          ambiences.set(name, time)
          beds.set(name, time, over)
          if (over !== undefined) beds.step(time, ambiences.beds(dials.read(time)))
          break
        case 'room':
          mixer.enter(name, time, over)
          break
        default: {
          const unhandled: never = wish
          return unhandled
        }
      }
      if (name !== null) report.event(wish, name, time)
    },
    dial(name) {
      if (stop) dials.set(name, wishes.dials[name], clock.now())
      else dials = createDials(wishes.dials)
    },
    volume(of) {
      mixer.volume(of, wishes.volumes[of], clock.now())
    },
    dials: () => dials.read(clock.now()),
    begin() {
      stop ??= clock.every(TURN, turn)
    },
    reset() {
      cues.reset(clock.now())
      ambiences.reset()
      speech.hush(clock.now())
    },
    dispose() {
      stop?.()
      pieces.dispose()
      mixer.dispose()
      engine.dispose()
    },
  }
  for (const of of ['all', 'music', 'ambience', 'effects', 'voice'] as const) session.volume(of)
  for (const wish of ['music', 'ambience', 'room'] as const) session.follow(wish)
  return session
}
