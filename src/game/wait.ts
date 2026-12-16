// A wait with an end. Whoever waits for the sound of a game waits for files and
// for what a browser loads, and neither says when it will not come any more.

/** Settles once `work` has, however that ended, or after so many seconds without it. It never fails. */
export function within(seconds: number, work: Promise<unknown>): Promise<void> {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, seconds * 1000)
    const done = (): void => {
      clearTimeout(timer)
      resolve()
    }
    work.then(done, done)
  })
}
