/**
 * What can be done to a finished piece to make it worse, each at four
 * strengths. The survey of the report plants every one of them, and a person
 * who listens is given one now and then.
 */

import { oneBar } from './bars'
import { thrownRhythm } from './figure'
import { lowThirds, wrongNote } from './notes'
import { late, secondBass, silenced, turnedDown, turnedUp } from './parts'
import { longRooms, loudRooms } from './rooms'
import { emptied, rest } from './silences'
import { type Fault } from './types'
import { filtered, noRooms, shortFade, tilt, tooLoud, toTheMiddle } from './whole'

export { type Fault, type FinishedPiece, type Planted } from './types'

/** All of them: those done to a part or a place in it, and then those done to the whole. */
export const FAULTS: readonly Fault[] = [
  ...[turnedDown, turnedUp, wrongNote, secondBass, late, lowThirds, rest],
  ...[silenced, oneBar, thrownRhythm, emptied],
  ...[tooLoud, filtered, tilt, toTheMiddle, noRooms, loudRooms, longRooms, shortFade],
]
