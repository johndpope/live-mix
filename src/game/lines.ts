// The queue of spoken lines. Two people who speak at once are not understood,
// so one line is heard at a time, with a breath between. And a line is about
// what happens just then: one that has waited too long is not worth saying any
// more, so the queue lets go of it, and of one whose recording does not come.
//
// The queue knows nothing of files or of sound. It is told when the recording
// of a line is there and how long that is, and says when each line begins.

import { type Dropped } from './types'

/** The times of spoken lines, in seconds, and how many may wait. */
export const LINES = {
  /** The breath between two lines: where the same person goes on, and where another answers. */
  gapSame: 0.35,
  gapOther: 0.6,
  /** How many wait at most. */
  waiting: 6,
  /**
   * How long a line waits for its turn, and how long for its file, counted from
   * when it was asked for.
   */
  patience: 30,
  filePatience: 2.5,
  /** An urgent line waits for one that is over within this time or urgent too, and cuts others. */
  finish: 2.5,
  /** The fade of a line that is hushed, and of one that makes way for an urgent one. */
  fade: 0.4,
  fadeUrgent: 0.15,
  /** A line begins this far ahead of now at least: what it turns down has to be down by then. */
  lead: 0.1,
  /**
   * And is handed over this far ahead at most. It is under the shortest gap, so
   * there is only ever one to take back.
   */
  ahead: 0.3,
} as const

/** Something to do with a line, and when. */
export type LineStep =
  | { readonly do: 'say'; readonly line: string; readonly at: number; readonly until: number }
  /** It fades from `at` and is gone at `until`. One that has not begun by `at` never does. */
  | { readonly do: 'cut'; readonly line: string; readonly at: number; readonly until: number }
  /**
   * It will not be said: its file is `missing`, it is too `late` for it, or so
   * many waited that it had no place (`priority`).
   */
  | {
      readonly do: 'drop'
      readonly line: string
      readonly why: Extract<Dropped, 'missing' | 'late' | 'priority'>
    }

/** Decides which line is said when. */
export interface Lines {
  /**
   * Asks for a line. One that waits or is being said already is not asked for
   * twice. An urgent one goes ahead of those that wait and are not urgent, and
   * takes the word from somebody who is neither urgent nor nearly done.
   */
  say(line: string, how: { readonly who?: string; readonly urgent?: boolean }, now: number): void
  /**
   * The file of a line that waits is there, and takes so many seconds. Where the
   * file was there before, it is said right after the line was asked for.
   */
  ready(line: string, seconds: number): void
  /** The file of a line that waits will not come. */
  missing(line: string): void
  /** Ends what is said and forgets what waits. */
  hush(): void
  /** What to do now. Asked often, every tenth of a second or so. */
  step(now: number): LineStep[]
  /** The line that is heard at `now`. */
  saying(now: number): string | null
  /** Those that wait at `now`, the next one first. */
  waiting(now: number): string[]
}

interface Entry {
  readonly line: string
  readonly who: string | undefined
  readonly urgent: boolean
  readonly asked: number
  /** How long its file is. Not known until the file is there, and null when it will not come. */
  seconds?: number | null
}

interface Spoken {
  readonly entry: Entry
  readonly at: number
  readonly until: number
  /** It was cut, and fades: the same line may be asked for again. */
  readonly cut: boolean
}

/** Why a line that waits is let go, if it is. It waits for its file whoever speaks meanwhile. */
function lost({ seconds, asked }: Entry, now: number): 'missing' | 'late' | null {
  if (seconds === null) return 'missing'
  if (seconds === undefined) return now - asked >= LINES.filePatience ? 'missing' : null
  return now - asked > LINES.patience ? 'late' : null
}

/** Makes an empty queue. */
export function createLines(): Lines {
  let queue: Entry[] = []
  /** The line that has the word: it sounds, or is about to. */
  let spoken: Spoken | null = null
  /** The one before it: what comes after it is counted from its end. */
  let before: Spoken | null = null
  let hushed = false
  let refused: LineStep[] = []

  const firstNotUrgent = (): number => {
    const index = queue.findIndex((entry) => !entry.urgent)
    return index === -1 ? queue.length : index
  }

  /** Takes the word from whoever speaks. One who has not begun yet is only taken back. */
  const cut = (now: number, fade: number): LineStep[] => {
    if (!spoken || now >= spoken.until) return []
    const { entry, at, until } = spoken
    if (now < at) {
      spoken = before
      return [{ do: 'cut', line: entry.line, at: now, until: now }]
    }
    spoken = { entry, at, until: Math.min(until, now + fade), cut: true }
    return [{ do: 'cut', line: entry.line, at: now, until: spoken.until }]
  }

  /** When `entry` can begin: after the one before it, and the gap between the two. */
  const beginOf = (entry: Entry, now: number): number => {
    if (!spoken) return now + LINES.lead
    const gap = spoken.entry.who === entry.who ? LINES.gapSame : LINES.gapOther
    return Math.max(now + LINES.lead, spoken.until + gap)
  }

  return {
    say(line, { who, urgent = false }, now) {
      if (spoken?.entry.line === line && !spoken.cut && !hushed && now < spoken.until) return
      const waits = queue.find((entry) => entry.line === line)
      if (waits && (waits.urgent || !urgent)) return
      if (waits) queue.splice(queue.indexOf(waits), 1)
      if (queue.length >= LINES.waiting) {
        const oldest = urgent ? firstNotUrgent() : queue.length
        refused.push({ do: 'drop', line: queue[oldest]?.line ?? line, why: 'priority' })
        if (oldest === queue.length) return
        queue.splice(oldest, 1)
      }
      const entry: Entry = { line, who, urgent, asked: now, seconds: waits?.seconds }
      queue.splice(urgent ? firstNotUrgent() : queue.length, 0, entry)
    },
    ready(line, seconds) {
      const entry = queue.find((each) => each.line === line)
      if (entry) entry.seconds = seconds
    },
    missing(line) {
      const entry = queue.find((each) => each.line === line)
      if (entry) entry.seconds = null
    },
    hush() {
      queue = []
      hushed = true
    },
    step(now) {
      const steps = refused
      refused = []
      if (hushed) steps.push(...cut(now, LINES.fade))
      hushed = false

      queue = queue.filter((entry) => {
        const why = lost(entry, now)
        if (why) steps.push({ do: 'drop', line: entry.line, why })
        return !why
      })
      const [next] = queue
      // Those behind it wait until its file is there, or it is let go.
      if (typeof next?.seconds !== 'number') return steps

      if (next.urgent && spoken && !spoken.entry.urgent) {
        if (now < spoken.at) {
          // It had its turn, and gets it back behind those that are urgent.
          queue.splice(firstNotUrgent(), 0, spoken.entry)
          steps.push(...cut(now, 0))
        } else if (spoken.until - now > LINES.finish) {
          steps.push(...cut(now, LINES.fadeUrgent))
        }
      }
      const at = beginOf(next, now)
      if (at > now + LINES.ahead) return steps
      queue.shift()
      before = spoken
      spoken = { entry: next, at, until: at + next.seconds, cut: false }
      steps.push({ do: 'say', line: next.line, at, until: spoken.until })
      return steps
    },
    saying(now) {
      return spoken && now >= spoken.at && now < spoken.until ? spoken.entry.line : null
    },
    waiting(now) {
      const lines = queue.map((entry) => entry.line)
      return spoken && now < spoken.at ? [spoken.entry.line, ...lines] : lines
    },
  }
}
