// The jobs of `headless/jobs.ts` on threads of their own, so that the parts
// of a piece render side by side and the thread that asks stays free.

import { availableParallelism } from 'node:os'
import { Worker } from 'node:worker_threads'

import { type JobAsked, type Jobs, type Workers } from '../headless/jobs'
import { type FromThread, memoryOf, type ToThread } from './pool-jobs'

/** A thread with nothing to do is kept this long, unless told otherwise. */
const IDLE_MS = 30_000
/** A timer that is set for longer goes off at once. */
const LONGEST_MS = 2 ** 31 - 1
const CLOSED = 'live-mix: the pool was closed'

export interface PoolOptions {
  /** The most threads there are at once. Default: as many as the machine works at once. */
  threads?: number
  /** How long a thread with nothing to do is kept, in ms. */
  idleMs?: number
  /** What a thread runs. */
  script?: URL
}

interface Task {
  message: ToThread
  /** What of it is handed over and not copied. */
  gives: readonly ArrayBuffer[]
  resolve: (made: unknown) => void
  reject: (reason: unknown) => void
}

interface Thread {
  worker: Worker
  task?: Task
  idle?: NodeJS.Timeout
}

/**
 * Threads that are started when there is work for them and ended when there
 * has been none for a while. One that waits does not keep a program from
 * ending.
 */
export class Pool implements Workers {
  readonly width: number
  private readonly idleMs: number
  private readonly script: URL
  private readonly threads = new Set<Thread>()
  private readonly waiting: Task[] = []
  private closed = false

  constructor({ threads, idleMs = IDLE_MS, script }: PoolOptions = {}) {
    this.width = threads ?? availableParallelism()
    // With none of them what is asked for would wait for good.
    if (!(this.width >= 1 && this.width < Infinity)) {
      throw new RangeError(`live-mix: a pool has 1 thread or more, got ${this.width}`)
    }
    this.idleMs = Math.min(idleMs, LONGEST_MS)
    this.script = script ?? new URL('../node/pool-worker.js', import.meta.url)
  }

  /** How many threads there are now. */
  get size(): number {
    return this.threads.size
  }

  run<Name extends keyof Jobs>(
    name: Name,
    input: Parameters<Jobs[Name]>[0],
    { signal, gives }: JobAsked = {},
  ): ReturnType<Jobs[Name]> {
    let done = (): void => undefined
    const work = new Promise<unknown>((resolve, reject) => {
      signal?.throwIfAborted()
      if (this.closed) throw new Error(CLOSED)
      const task: Task = {
        ...{ message: { name, input }, gives: [...memoryOf(gives)] },
        ...{ resolve, reject },
      }
      const stop = (): void => this.stop(task, signal?.reason)
      signal?.addEventListener('abort', stop, { once: true })
      done = () => signal?.removeEventListener('abort', stop)
      this.waiting.push(task)
      this.hand()
    })
    // The signal may be there for longer than the job is.
    work.then(done, done)
    return work as ReturnType<Jobs[Name]>
  }

  /** Ends every thread. What was being done, or waited to be, is rejected, and so is what is asked of it later. */
  async close(): Promise<void> {
    this.closed = true
    const threads = [...this.threads]
    const tasks = [...threads.map((thread) => thread.task), ...this.waiting.splice(0)]
    this.threads.clear()
    for (const task of tasks) task?.reject(new Error(CLOSED))
    await Promise.all(threads.map((thread) => thread.worker.terminate()))
  }

  /** Gives what waits to the threads that have nothing to do, and starts more where there may be. */
  private hand(): void {
    while (this.waiting.length > 0) {
      const free = [...this.threads].find((thread) => !thread.task)
      if (!free && this.threads.size >= this.width) return
      const [task] = this.waiting.splice(0, 1)
      const thread = free ?? this.start()
      clearTimeout(thread.idle)
      try {
        thread.worker.postMessage(task.message, task.gives)
      } catch (error) {
        // It holds something no other thread can be sent.
        task.reject(error)
        this.rest(thread)
        continue
      }
      thread.task = task
      thread.worker.ref()
    }
  }

  private start(): Thread {
    // With no flags of this thread's: some of them are about the script it was started with.
    const thread: Thread = { worker: new Worker(this.script, { execArgv: [] }) }
    thread.worker.on('message', (answer: FromThread) => {
      const { task } = thread
      this.rest(thread)
      if ('made' in answer) task?.resolve(answer.made)
      else task?.reject(answer.error)
      this.hand()
    })
    thread.worker.on('error', (error) => this.lose(thread, error))
    thread.worker.on('exit', (code) =>
      this.lose(thread, new Error(`live-mix: a thread ended in the middle of its work (${code})`)),
    )
    this.threads.add(thread)
    return thread
  }

  /** `thread` has nothing to do. */
  private rest(thread: Thread): void {
    thread.task = undefined
    // An answer can still come in while the threads are being ended, and nothing but the wait for
    // that end keeps the program going.
    if (this.closed) return
    thread.worker.unref()
    thread.idle = setTimeout(() => {
      this.threads.delete(thread)
      void thread.worker.terminate()
    }, this.idleMs).unref()
  }

  /** `thread` is gone, and with it what it was doing. */
  private lose(thread: Thread, error: unknown): void {
    if (!this.threads.delete(thread)) return
    clearTimeout(thread.idle)
    thread.task?.reject(error)
    this.hand()
  }

  /** `task` is no longer wanted. */
  private stop(task: Task, reason: unknown): void {
    const place = this.waiting.indexOf(task)
    if (place >= 0) this.waiting.splice(place, 1)
    else {
      // The thread is free once it has let go, which it answers as it answers every job.
      for (const thread of this.threads) {
        if (thread.task === task) thread.worker.postMessage('stop' satisfies ToThread)
      }
    }
    task.reject(reason)
  }
}
