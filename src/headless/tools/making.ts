// What is being made while calls come and go. A client gives up on a call
// after about a minute, and a long piece takes longer. So a call waits for as
// long as it can and then says how far it is, the work goes on, and the next
// call for the same thing waits for the same work. Its result is held until
// somebody has had it.

import { type CallRun, type ToolRun } from './tool'
import { type WorkKind } from './works'

/** How long a call waits when nothing is said, in milliseconds: well under the minute a client gives it. */
const USUAL_WAIT_MS = 40_000

/** How far a work is. */
export interface HowFar {
  /** 0 to 1. */
  readonly done: number
  /** In a few words: `5 of 8 parts`. */
  readonly said: string
}

/** How far a work is that a call no longer waits for, and what it can be asked for by. */
export interface Unmade {
  readonly howFar: HowFar
  readonly kept?: string
}

/** What a call for a work is answered with: the work, or how far it is once the wait is over. */
export type Outcome<T> = { readonly made: T } | Unmade

/** What a work is called while it is made. A piece and a sound of one title are two. */
export const whileMade = (name: string, kind: WorkKind): string => `${kind} ${name}`

/** What a work is run with. */
export interface MakeRun extends Required<ToolRun> {
  /** To be called once all of it is made and is only being written down: nothing stops it from there on. */
  readonly onWriting: () => void
  /**
   * Waits until it is its turn to be written down, and says then that it is. All
   * that was begun before it under its name is over by then, so that versions are
   * numbered in the order in which they were asked for. It rejects where this was
   * ended before that.
   */
  readonly turn: () => Promise<void>
}

/** Something to be made. */
export interface Order<T> {
  /** The name a later call can ask for it by: `harbour-at-six`. */
  readonly name: string
  /** What it is made from, as a text: two orders of one name with the same content are one work. */
  readonly content: string
  /** What it is made from is kept under this name, where it is. */
  readonly kept?: string
  readonly make: (run: MakeRun) => Promise<T>
}

interface Running {
  readonly name: string
  readonly content: string
  readonly result: Promise<unknown>
  readonly ending: AbortController
  readonly listeners: Set<(howFar: HowFar) => void>
  kept?: string
  howFar: HowFar
  /** What was ordered is there. It is held until a call has had it. */
  isMade: boolean
  /** Why it failed, where it did. That is held until a call has heard it. */
  failed?: { readonly why: unknown }
  /** Nothing is made for it any more: it is there, or failed, or is being written down. */
  isOver: boolean
  /** Something was begun under its name after it. Once it is made it is asked for by its content alone. */
  isPassed: boolean
  /** A call was told that it goes on, so it is not ended when nobody waits for it. */
  goesOn: boolean
  waiting: number
}

export class Making {
  /** In the order they were begun. */
  private running: readonly Running[] = []
  /** Why nothing is made any more. */
  private closed?: Error

  /** @param waitMs How long a call waits for a work, from when it began. Infinity for a caller that has all the time there is. */
  constructor(private readonly waitMs: number = USUAL_WAIT_MS) {}

  /** Whether something is being made under this name, or is made and nobody has had it yet. */
  has(name: string): boolean {
    return this.running.some((work) => work.name === name)
  }

  /** Whether something that was begun under this name is neither there yet nor has failed. */
  isGoingOn(name: string): boolean {
    return this.running.some((work) => work.name === name && !work.isMade && !work.failed)
  }

  /** The names of all that `has` is true of. */
  names(): readonly string[] {
    return this.running.map(({ name }) => name)
  }

  /** The same of one order. */
  hasOrder(order: Pick<Order<unknown>, 'name' | 'content'>): boolean {
    return this.sameAs(order) !== undefined
  }

  /** Whether one was made already, by an earlier call, and nobody has had it yet. */
  isMade(order: Pick<Order<unknown>, 'name' | 'content'>): boolean {
    return this.sameAs(order)?.isMade ?? false
  }

  /** Makes something, or waits for it where the same is being made already. */
  async order<T>(order: Order<T>, run: CallRun = {}): Promise<Outcome<T>> {
    run.signal?.throwIfAborted()
    if (this.closed) throw this.closed
    return this.wait<T>(this.sameAs(order) ?? this.begin(order), run)
  }

  /** Waits for what was last begun under a name. Undefined where there is nothing. */
  async join<T>(name: string, run: CallRun = {}): Promise<Outcome<T> | undefined> {
    const last = this.lastOf(name)
    return last && this.wait<T>(last, run)
  }

  /** The name that what was last begun under a name is made from, where that is kept. */
  keptOf(name: string): string | undefined {
    return this.lastOf(name)?.kept
  }

  /** Something else is kept under this name now, so nothing that is being made is asked for by it. */
  keepsOther(kept: string): void {
    for (const work of this.running) if (work.kept === kept) work.kept = undefined
  }

  /**
   * What was last begun under a name, where nothing is still being made under it
   * and nobody has had this yet. It is held all the same. What is being written
   * down is waited for. Undefined where it failed, and where there is nothing.
   */
  async madeAs<T>(name: string): Promise<T | undefined> {
    return (await this.lastOver(name)?.result.catch(() => undefined)) as T | undefined
  }

  /** The same where that failed: why it did. */
  failedAs(name: string): Running['failed'] {
    return this.lastOver(name)?.failed
  }

  /** Ends all that is being made under a name, and lets go of what was made and nobody has had. Answers whether there was something. */
  stop(name: string): boolean {
    const ended = this.running.filter((work) => work.name === name)
    for (const work of ended) this.end(work)
    return ended.length > 0
  }

  /** Ends all that is being made, also what goes on though its call was answered. Nothing is made after it. */
  close(reason: Error): void {
    this.closed = reason
    for (const work of this.running) this.end(work, reason)
  }

  /** What a name leads to: never to what was made before something else under it, which is no longer the newest. */
  private lastOf(name: string): Running | undefined {
    return this.running
      .filter((work) => work.name === name && !(work.isPassed && work.isMade))
      .pop()
  }

  private lastOver(name: string): Running | undefined {
    const all = this.running.filter((work) => work.name === name)
    return all.every((work) => work.isOver) ? all.pop() : undefined
  }

  private sameAs({ name, content }: Pick<Order<unknown>, 'name' | 'content'>): Running | undefined {
    return this.running.find((work) => work.name === name && work.content === content)
  }

  private begin<T>({ name, content, kept, make }: Order<T>): Running {
    const ending = new AbortController()
    const listeners: Running['listeners'] = new Set()
    const onProgress: ToolRun['onProgress'] = (done, said) => {
      if (done < work.howFar.done) return
      work.howFar = { done, said }
      for (const hear of listeners) hear(work.howFar)
    }
    // What was sent is kept by the call that orders this, before it does.
    const onKept = (): void => undefined
    const { signal } = ending
    const onWriting = (): void => {
      work.isOver = true
    }
    const before = this.running.filter((each) => each.name === name)
    for (const each of before) each.isPassed = true
    const turn = async (): Promise<void> => {
      await unlessEnded(Promise.allSettled(before.map(({ result }) => result)), signal)
      signal.throwIfAborted()
      onWriting()
    }
    const work: Running = {
      ...{ name, content, kept, ending, listeners, goesOn: false, waiting: 0 },
      ...{ isMade: false, isOver: false, isPassed: false },
      howFar: { done: 0, said: 'just begun' },
      // It can tell how far it is at once, and fail at once, so it begins when this is there to hear it.
      result: Promise.resolve().then(() => make({ signal, onProgress, onKept, onWriting, turn })),
    }
    work.result.then(
      () => (work.isMade = work.isOver = true),
      // Whoever waits hears that it failed. Where nobody does, the next one who asks hears it.
      (why: unknown) => {
        work.failed = { why }
        work.isOver = true
      },
    )
    this.running = [...this.running, work]
    return work
  }

  private async wait<T>(
    work: Running,
    { signal, onProgress, began = performance.now() }: CallRun,
  ): Promise<Outcome<T>> {
    signal?.throwIfAborted()
    // What the call did before this is a part of the time that its client gives it.
    const waitMs = Math.max(0, this.waitMs - (performance.now() - began))
    const hear = ({ done, said }: HowFar): void => onProgress?.(done, said)
    work.listeners.add(hear)
    work.waiting += 1
    let timer: ReturnType<typeof setTimeout> | undefined
    let leave = (): void => undefined
    try {
      const late = new Promise<'late'>((resolve) => {
        if (waitMs < Infinity) timer = setTimeout(resolve, waitMs, 'late')
      })
      const left = new Promise<never>((_, reject) => {
        leave = () => reject(signal?.reason as Error)
        signal?.addEventListener('abort', leave)
      })
      const done = work.result.then((made) => ({ made: made as T }))
      const outcome = await Promise.race([done, late, left])
      if (outcome === 'late') {
        work.goesOn = true
        return { howFar: work.howFar, kept: work.kept }
      }
      this.forget(work)
      return outcome
    } catch (error) {
      // Either it failed, which is heard now, or this call was ended and no other one needs it.
      if (!signal?.aborted) this.forget(work)
      else if (work.waiting === 1 && !work.goesOn) this.end(work)
      throw error
    } finally {
      clearTimeout(timer)
      signal?.removeEventListener('abort', leave)
      work.listeners.delete(hear)
      work.waiting -= 1
    }
  }

  private end(work: Running, reason = new Error(`the making of ${work.name} was stopped`)): void {
    this.forget(work)
    work.ending.abort(reason)
  }

  private forget(work: Running): void {
    this.running = this.running.filter((each) => each !== work)
  }
}

/** Waits for something, unless what waits is ended first. */
async function unlessEnded(what: Promise<unknown>, signal: AbortSignal): Promise<void> {
  let leave = (): void => undefined
  const ended = new Promise<never>((_, reject) => {
    leave = () => reject(signal.reason as Error)
    signal.addEventListener('abort', leave)
  })
  try {
    signal.throwIfAborted()
    await Promise.race([what, ended])
  } finally {
    signal.removeEventListener('abort', leave)
  }
}
