/**
 * What can be done to a finished piece to make it worse, each at four
 * strengths. The survey of the report plants every one of them, and a person
 * who listens is given one now and then.
 */

import { wrongNote } from './notes'
import { late, secondBass, turnedDown, turnedUp } from './parts'
import { type Fault } from './types'

export { type Fault, type FinishedPiece, type Planted } from './types'

/** All of them, by their names. */
export const FAULTS: readonly Fault[] = [turnedDown, turnedUp, wrongNote, secondBass, late]
