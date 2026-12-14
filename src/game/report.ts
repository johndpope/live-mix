// What a game can be told about its sound. A game must never stop because of
// it, so what goes wrong is not thrown. It is counted and said in sentences, and
// whoever makes the game looks at them when something is not heard.
//
// A game that hears of a thing often asks for the next at once. So it is told
// when everything here has done what it was at, and never in the middle of it.

import { type Dropped, type GameEvent } from './types'

/** Takes down what happened. */
export interface Report {
  /**
   * Does something that may break, which is then said and goes no further.
   * After the outermost of these the game is told what happened in it.
   */
  quietly(act: () => void): void
  event(what: GameEvent['what'], name: string, at: number): void
  /** Counts one that is heard. A line and a sting are told under a word of their own. */
  played(name: string, at: number, what?: 'played' | 'line' | 'sting'): void
  dropped(name: string, why: Dropped, at: number): void
  /** Says what is missing, once for each key. With null in place of a sentence it is not missing any more. */
  readonly tell: (key: string, sentence: string | null) => void
  readonly missing: string[]
  readonly plays: Record<string, number>
  readonly drops: Record<string, Partial<Record<Dropped, number>>>
}

/** What an error says, for the end of a sentence. */
export function reasonOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

/** Makes a report with nothing in it. `onEvent` is told of each thing as it happens. */
export function createReport(onEvent?: (event: GameEvent) => void): Report {
  const sentences = new Map<string, string>()
  const plays = new Map<string, number>()
  const drops = new Map<string, Partial<Record<Dropped, number>>>()

  /** What happened and was not told yet. */
  let untold: GameEvent[] = []
  let depth = 0

  /**
   * Tells the game. What comes of its own calls meanwhile is told the next time:
   * a game that asks again for what was dropped would else never come out of it.
   */
  const tellAll = (): void => {
    const events = untold
    untold = []
    depth += 1
    for (const event of events) {
      try {
        onEvent?.(event)
      } catch (error) {
        sentences.set('onEvent', `What was handed in as onEvent failed: ${reasonOf(error)}.`)
      }
    }
    depth -= 1
  }

  return {
    quietly(act) {
      depth += 1
      try {
        act()
      } catch (error) {
        sentences.set(
          'broke',
          `Something in the sound broke, and the rest goes on: ${reasonOf(error)}.`,
        )
      }
      depth -= 1
      if (depth === 0) tellAll()
    },
    event(what, name, at) {
      untold.push({ at, what, name })
    },
    played(name, at, what = 'played') {
      plays.set(name, (plays.get(name) ?? 0) + 1)
      untold.push({ at, what, name })
    },
    dropped(name, why, at) {
      const counts = drops.get(name) ?? {}
      counts[why] = (counts[why] ?? 0) + 1
      drops.set(name, counts)
      untold.push({ at, what: 'dropped', name, why })
    },
    tell(key, sentence) {
      if (sentence === null) sentences.delete(key)
      else sentences.set(key, sentence)
    },
    get missing() {
      return [...sentences.values()]
    },
    get plays() {
      return Object.fromEntries(plays)
    },
    get drops() {
      return Object.fromEntries([...drops].map(([name, counts]) => [name, { ...counts }]))
    },
  }
}
