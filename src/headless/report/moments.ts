// When a thing that is said of a sound is heard in it.

import { type Moment, type ProblemCode } from './types'

/** Something that came near to being a problem. */
export interface Close {
  readonly code: ProblemCode
  /** What was measured, and from where on it would be a problem. */
  readonly said: string
  readonly at?: readonly Moment[]
  readonly parts?: readonly string[]
}

/** When a problem is heard worst, to be said after it. Nothing where it has no time. */
export const whenSaid = (_at: readonly Moment[] | undefined): string => ''
