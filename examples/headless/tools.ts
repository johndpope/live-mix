// The tools as functions of a program: the same calls as from a terminal, with
// the same words in answer.

import { homedir } from 'node:os'
import { join } from 'node:path'

import { callTool, HEADLESS_TOOLS } from '@kieranklaassen/live-mix/headless'
import { nodeHost } from '@kieranklaassen/live-mix/node'

// What is made is kept under `out`. A call waits for as long as its work takes.
const host = await nodeHost({ out: join(homedir(), 'live-mix'), waitMs: Infinity })

async function call(name: string, sent: Record<string, unknown>) {
  const tool = HEADLESS_TOOLS.find((each) => each.name === name)
  if (!tool) throw new Error(`There is no tool called ${name}.`)
  const answer = await callTool(tool, sent, host, {
    onProgress: (done, said) => console.error(`${Math.round(done * 100)}%  ${said}`),
  })
  // A call that did not do what was asked says why, and what to send instead.
  if (answer.failed) throw new Error(answer.text)
  return answer
}

try {
  const found = await call('find_sounds', { text: 'frozen lake', kind: 'recipe', limit: 1 })
  console.log(found.text)
  const made = await call('make_sound', { from: 'ice-lake', change: { seconds: 6 } })
  console.log(made.text)
  // The same for a program: its name, where its files are, and all that was measured.
  console.log(made.data?.name, made.data?.files)
} finally {
  await host.close()
}
