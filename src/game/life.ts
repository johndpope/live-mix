// The life of a context. A page may make one at any time, and it may sound only
// after somebody has pressed something, by rules that differ from one browser to
// the next. Out of sight a page is to be quiet. And it happens that a browser
// stops the sound and never starts it again. So everything is made ahead and held
// still, the first press has nothing to do but let it run, and a context that
// does not come when it is called is given up and made anew.
//
// A sound that is cut in the middle of a swing is heard as a click. So the mix is
// shut before its context stands still, and let out once that runs again.
//
// A render has none of this. Nobody listens to it while it is made, so it runs
// from the first press on, whether the page is seen or not, and where the game
// pauses it goes on with the mix shut.

import { canHoldRender } from '../core/render/hold'
import { reasonOf, type Report } from './report'
import { type Session } from './session'

/** How the sound comes and goes, from use: time constants and waits, in seconds. */
const LIFE = {
  /** The first press lets the mix out, and waits so long at most for what joins it late. */
  begin: 0.02,
  whole: 0.35,
  mute: 0.07,
  unmute: 0.25,
  /** The mix is shut like this, so long before its context stands still, and let out like this after it. */
  rest: 0.03,
  still: 0.15,
  wake: 0.12,
  /** How long a context that was asked to run is waited for. After that it counts as stuck. */
  patience: 1.5,
  /** The same at the very end. */
  end: 0.02,
  over: 0.11,
} as const

/**
 * Whether there is sound: `waiting` until a press let it run, and `unavailable`
 * where there is no audio at all.
 */
export type Running = 'waiting' | 'running' | 'paused' | 'unavailable' | 'over'

export interface LifeOptions {
  /** Makes a context. Left out, there is no audio here. */
  readonly make: (() => BaseAudioContext) | undefined
  readonly report: Report
  /** Makes what sounds on it. */
  readonly build: (context: BaseAudioContext) => Session
}

/** The context of a game and what sounds on it, for as long as there is one. */
export interface Life {
  readonly running: Running
  readonly session: Session | null
  /** Whether what plays now is heard. */
  isHeard(): boolean
  /** Makes it ready, if it is not, and holds it still until somebody presses something. */
  ready(): Session | null
  /** Somebody pressed something. */
  wake(): void
  mute(on: boolean): void
  pause(on: boolean): void
  dispose(): Promise<void>
}

interface Standing {
  readonly session: Session
  /** Null where it is a render. */
  readonly live: AudioContext | null
  /** A press asked for it. */
  isWoken: boolean
  /** What joins the mix late is there, or was waited for long enough. */
  isOpen: boolean
  hasRun: boolean
  /** It was told to stand still. That takes a moment, and until then its state is the one before. */
  isHeld: boolean
  /** It was asked to run and did not, and whether that was the second time. */
  isStuck: boolean
  wasAskedAgain: boolean
  /** Each calls off what is to come in a while: a look at whether it runs, and its rest. */
  callOffLook: (() => void) | null
  callOffRest: (() => void) | null
  onState: () => void
}

/** Makes the life of a game's sound, which begins when it is first asked for. */
export function createLife({ make, report, build }: LifeOptions): Life {
  const page = typeof document === 'undefined' ? null : document
  const timers = new Set<ReturnType<typeof setTimeout>>()
  let here: Standing | null = null
  let isMuted = false
  let isPaused = false
  let isMissing = make === undefined
  let over: Promise<void> | null = null

  const isHidden = (): boolean => page?.visibilityState === 'hidden'

  const isStill = ({ live }: Standing): boolean => isPaused || (live !== null && isHidden())

  const runs = ({ live, isWoken }: Standing): boolean =>
    isWoken && (live === null || live.state === 'running')

  const later = (seconds: number, act: () => void): (() => void) => {
    const id = setTimeout(() => {
      timers.delete(id)
      report.quietly(act)
    }, seconds * 1000)
    timers.add(id)
    return () => {
      clearTimeout(id)
      timers.delete(id)
    }
  }

  /** Shuts the mix or lets it out, whichever it is to be now. */
  const gate = (standing: Standing, timeConstant: number): void => {
    const { session, isOpen } = standing
    if (isOpen) session.mixer.open(!isMuted && !isStill(standing), session.now(), timeConstant)
  }

  const holdStill = (standing: Standing): void => {
    standing.isHeld = true
    void standing.live?.suspend().catch(() => {})
  }

  const stopLooking = (standing: Standing): void => {
    standing.callOffLook?.()
    standing.callOffLook = null
  }

  // ---------------------------------------------------------------- a context comes and goes

  const standingOn = (live: AudioContext | null, session: Session): Standing => {
    const standing: Standing = {
      ...{ live, session },
      ...{ isWoken: false, isOpen: false, hasRun: false, isHeld: false },
      ...{ isStuck: false, wasAskedAgain: false, callOffLook: null, callOffRest: null },
      onState() {
        if (live?.state !== 'running') return
        standing.hasRun = true
        standing.isStuck = false
        stopLooking(standing)
        // It came late: the page was put out of sight meanwhile, or the game paused.
        if (!standing.isWoken || isStill(standing)) holdStill(standing)
      },
    }
    return standing
  }

  const ready = (): Standing | null => {
    if (here || over || !make) return here
    let live: AudioContext | null = null
    try {
      const context = make()
      if (!canHoldRender(context)) live = context as AudioContext
      here = standingOn(live, build(context))
    } catch (error) {
      // The next press tries again with another one, and some browsers let a page have only a few of them.
      void live?.close().catch(() => {})
      isMissing = true
      const why = reasonOf(error)
      report.tell('context', `There is no sound, since the audio could not be set up: ${why}.`)
      return null
    }
    isMissing = false
    report.tell('context', null)
    live?.addEventListener('statechange', here.onState)
    holdStill(here)
    return here
  }

  const giveUp = (standing: Standing): void => {
    const { live, session } = standing
    if (here === standing) here = null
    stopLooking(standing)
    standing.callOffRest?.()
    // A stand-in for a context may have no events. What sounds is given back all the same.
    report.quietly(() => live?.removeEventListener('statechange', standing.onState))
    report.quietly(() => session.dispose())
    void live?.close().catch(() => {})
  }

  /** Has it run. What is to come after that is done once it does. */
  const ask = (standing: Standing, andThen: () => void = () => {}): void => {
    const { live } = standing
    standing.callOffRest?.()
    if (!live || (live.state === 'running' && !standing.isHeld)) {
      andThen()
      return
    }
    standing.isHeld = false
    // Somebody who plays presses something all the time, so the wait is counted from the first that asked.
    standing.callOffLook ??= later(LIFE.patience, () => {
      standing.callOffLook = null
      standing.isStuck = live.state !== 'running'
    })
    live.resume().then(
      () => report.quietly(andThen),
      () => {},
    )
  }

  // ---------------------------------------------------------------- rest and waking

  const rest = (standing: Standing): void => {
    gate(standing, LIFE.rest)
    stopLooking(standing)
    standing.callOffRest?.()
    standing.callOffRest = later(LIFE.still, () => holdStill(standing))
  }

  const rouse = (standing: Standing): void => {
    // Before the first press there is nothing to come back to.
    if (standing.isWoken) ask(standing, () => gate(standing, LIFE.wake))
  }

  /** The page was put out of sight or is seen again, or the game paused or goes on. */
  const onRest = (): void =>
    report.quietly(() => {
      if (!here) return
      if (isStill(here)) rest(here)
      else rouse(here)
    })
  page?.addEventListener('visibilitychange', onRest)

  const end = async (): Promise<void> => {
    page?.removeEventListener('visibilitychange', onRest)
    for (const id of timers) clearTimeout(id)
    timers.clear()
    const standing = here
    here = null
    if (!standing) return
    const { live, session } = standing
    if (live?.state === 'running') {
      report.quietly(() => session.mixer.open(false, session.now(), LIFE.end))
      await new Promise<void>((resolve) => setTimeout(resolve, LIFE.over * 1000))
    }
    giveUp(standing)
  }

  return {
    get running() {
      if (over) return 'over'
      if (!here) return isMissing ? 'unavailable' : 'waiting'
      if (!here.isWoken) return 'waiting'
      if (isStill(here)) return 'paused'
      return runs(here) ? 'running' : 'waiting'
    },
    get session() {
      return here?.session ?? null
    },
    isHeard: () => here !== null && runs(here) && !isMuted && !isStill(here),
    ready: () => ready()?.session ?? null,
    wake() {
      if (here?.isStuck) {
        // Some presses do not count for a browser: Escape is one, and a finger that is not lifted yet. One of
        // those may be all that ever asked this context. So it gets this press as well, and only when that does
        // nothing is everything on it made again.
        if (here.hasRun || here.wasAskedAgain) giveUp(here)
        else here.wasAskedAgain = true
      }
      const standing = ready()
      if (!standing) return
      const isFirst = !standing.isWoken
      standing.isWoken = true
      standing.isStuck = false
      // While the game rests only the first press asks: a browser takes it from a press alone, and `onState`
      // has it stand still again.
      if (!standing.hasRun || !isStill(standing)) ask(standing)
      if (!isFirst) return
      const { session } = standing
      session.begin()
      const open = (): void => {
        if (standing.isOpen || here !== standing) return
        standing.isOpen = true
        gate(standing, LIFE.begin)
      }
      if (session.mixer.isWhole) open()
      else {
        void session.mixer.whole.then(() => report.quietly(open))
        later(LIFE.whole, open)
      }
    },
    mute(on) {
      isMuted = on
      if (here) gate(here, on ? LIFE.mute : LIFE.unmute)
    },
    pause(on) {
      if (on === isPaused) return
      isPaused = on
      onRest()
    },
    dispose() {
      over ??= end()
      return over
    },
  }
}
