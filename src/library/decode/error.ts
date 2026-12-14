// What is wrong with a file that cannot be read: one word a program can act
// on, and a sentence a person or a model can.

/**
 * Why a file was refused.
 *
 * - `empty`: it holds no samples.
 * - `not-sound`: it is none of the kinds read here.
 * - `unsupported`: it is, and its samples are written in a way that is not.
 * - `cut-off`: it ends before what it says it holds.
 * - `broken`: it contradicts itself, or a checksum does not fit.
 * - `too-long`: it holds more than was asked for, or more than is read at once.
 */
export type SoundFileReason =
  'empty' | 'not-sound' | 'unsupported' | 'cut-off' | 'broken' | 'too-long'

/** A file that cannot be read as sound: the only error the decoders throw. */
export class SoundFileError extends Error {
  readonly reason: SoundFileReason

  constructor(reason: SoundFileReason, message: string) {
    super(message)
    this.name = 'SoundFileError'
    this.reason = reason
  }
}
