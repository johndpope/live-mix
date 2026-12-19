// Waiting that can be ended. Whoever waits for the work of somebody else has no
// way to stop that work, and leaves all the same when nobody needs them any more.

/** Waits for something, unless what waits is ended first. */
export async function unlessEnded<T>(what: Promise<T>, signal?: AbortSignal): Promise<T> {
  if (!signal) return what
  let leave = (): void => undefined
  const ended = new Promise<never>((_, reject) => {
    leave = () => reject(signal.reason as Error)
    signal.addEventListener('abort', leave)
  })
  try {
    signal.throwIfAborted()
    return await Promise.race([what, ended])
  } finally {
    signal.removeEventListener('abort', leave)
  }
}
