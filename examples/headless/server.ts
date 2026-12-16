// A server of its own with a choice of the tools: all but those that go to the
// network, and with everything kept in one folder.

import { HEADLESS_TOOLS, TOOL_INSTRUCTIONS } from '@kieranklaassen/live-mix/headless'
import { nodeHost, serveStdio } from '@kieranklaassen/live-mix/node'

const [, , out = 'live-mix'] = process.argv
const host = await nodeHost({ out })

// Nothing else may be written to the standard output: it carries the protocol.
await serveStdio({
  tools: HEADLESS_TOOLS.filter(({ reach }) => reach !== 'reach'),
  host,
  instructions: TOOL_INSTRUCTIONS,
  version: '1.0.0',
})
await host.close()
