// What is said of an archive that cannot be unpacked. A person reads it, or a
// model on their behalf, so each is a sentence with what to do at its end.

/** For an archive that contradicts itself, or whose checksums do not fit. */
export const damaged = (what: string): Error =>
  new Error(`This archive is damaged: ${what}. Download it again.`)

/** For an archive that ends before everything it says it holds. */
export const cutOff = (): Error =>
  new Error(
    'This archive ends before everything in it has come: it was cut off. Download it again.',
  )

/** For an archive that is whole and packed in a way that is not read here. */
export const notRead = (how: string, read: string): Error =>
  new Error(
    `This archive is packed with ${how}, and what is read here is ${read}. ` +
      'Unpack it with another program, and name the folder that comes out of it.',
  )

/** For an archive that nobody can unpack who does not know its password. */
export const locked = (): Error =>
  new Error(
    'This archive is locked with a password, and there is no way to give one here. ' +
      'Unpack it with another program, and name the folder that comes out of it.',
  )

/** What Node calls an error, or nothing when it was not Node that threw it. */
export const codeOf = (error: unknown): string =>
  error instanceof Error && 'code' in error ? String(error.code) : ''
