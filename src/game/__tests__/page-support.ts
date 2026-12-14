// Stand-ins for what only a browser has: a page that can be put out of sight,
// and a context somebody listens to, which runs when it is let and may be told
// to stand still. Both are for tests in Node.

import { vi } from 'vitest'

import { contextOf, RATE } from '../../headless/__tests__/context-support'
import { type GameAudio } from '../game-audio'
import { decode, rehearsal, seenAs } from './support'

/** A context as a page has one, which somebody listens to: it runs when it is let, and stands still when it is told to. */
export function live({
  born = 'suspended',
  refuses = 0,
  other = {},
}: { born?: AudioContextState; refuses?: number; other?: Record<string, unknown> } = {}) {
  const context = contextOf(5 * RATE, { decode })
  const { clock, at, render } = rehearsal(context)
  let state = born
  let refusals = refuses
  const heard = new Set<() => void>()
  const asked = { resumes: 0, suspends: 0, closes: 0 }
  const become = (next: AudioContextState): Promise<void> => {
    if (state !== next) {
      state = next
      for (const run of [...heard]) run()
    }
    return Promise.resolve()
  }
  const seen = seenAs(context, {
    startRendering: undefined,
    audioWorklet: undefined,
    get state() {
      return state
    },
    addEventListener: (_: string, run: () => void) => void heard.add(run),
    removeEventListener: (_: string, run: () => void) => void heard.delete(run),
    resume() {
      asked.resumes += 1
      refusals -= 1
      // After a press that does not count a browser leaves this open, and says nothing.
      return refusals >= 0 ? new Promise(() => {}) : become('running')
    },
    suspend() {
      asked.suspends += 1
      return become('suspended')
    },
    close() {
      asked.closes += 1
      return become('closed')
    },
    ...other,
  })
  /** From here on it does not come when it is called. */
  const refuse = (): void => {
    refusals = Infinity
  }
  return { seen, clock, at, render, asked, become, refuse, state: () => state, heard }
}

/**
 * Renders what is heard on a page, with the timers of the page going by the
 * time of the render. They have to be vitest's.
 */
export async function inStep({
  at,
  render,
}: Pick<ReturnType<typeof live>, 'at' | 'render'>): Promise<Float32Array[]> {
  for (let time = 0.05; time < 5; time += 0.05) at(time, () => void vi.advanceTimersByTime(50))
  const heard = render()
  let isOver = false
  const done = (): void => {
    isOver = true
  }
  heard.then(done, done)
  // The render takes a breath on a timer now and then, in which no time passes.
  while (!isOver) await vi.advanceTimersByTimeAsync(0)
  return heard
}

/** The page the sound is on, which can be put out of sight. A test that has one calls `vi.unstubAllGlobals` after. */
export function pageOf() {
  const heard = new Set<() => void>()
  const page = {
    visibilityState: 'visible',
    addEventListener: (_: string, run: () => void) => void heard.add(run),
    removeEventListener: (_: string, run: () => void) => void heard.delete(run),
  }
  vi.stubGlobal('document', page)
  const show = (visible: boolean): void => {
    page.visibilityState = visible ? 'visible' : 'hidden'
    for (const run of [...heard]) run()
  }
  return { show, heard }
}

/** Asks for everything a game can ask for. */
export function everyCall(audio: GameAudio): void {
  audio.play('click', { x: 1 })
  audio.hold('click', 'one', { distance: 3 })
  audio.letGo('click', 'one')
  audio.music('calm')
  audio.sting('found')
  audio.ambience('street')
  audio.room('hall')
  audio.dial('danger', 1)
  audio.say('hello')
  audio.hush()
  audio.volume('all', 0.5)
  audio.volume('music', Number.NaN)
  audio.mute(true)
  audio.mute(false)
  audio.pause()
  audio.resume()
  audio.reset()
  audio.state()
}
