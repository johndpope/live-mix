// What a person said of what they heard, kept beside what the report said of
// it, and what comes of all of it together: how often the report was right.

import { type Score } from '../report'
import { type ToolHost } from '../tools/host'

/** How often the one who listens heard what the reports here said. Undefined where nobody answered yet. */
export const scoreIn = (_host: Pick<ToolHost, 'records'>): Promise<Score | undefined> =>
  Promise.resolve(undefined)
