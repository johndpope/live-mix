// Profiles where the tools use them: how they are kept, and which one a work is
// read beside.

import { type Report } from '../report'
import { type ToolHost } from './host'
import { type KeptWork } from './works'

/**
 * The report of a work as it is told: read beside the recordings it was last
 * read beside, where there are any. What is kept with the work is the report
 * without them.
 */
export const asTold = (
  { report }: Pick<KeptWork, 'name' | 'document' | 'report'>,
  _host: Pick<ToolHost, 'records'>,
): Promise<Report> => Promise.resolve(report)
