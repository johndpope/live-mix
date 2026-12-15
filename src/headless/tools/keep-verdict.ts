// The tool that keeps what a person said of what they heard, and tells what has
// come of all they said so far.

import { type HeadlessTool, refused } from './tool'

const names = { type: 'array', items: { type: 'string' } } as const
const numbers = { type: 'array', items: { type: 'integer' } } as const

export const keepVerdict: HeadlessTool = {
  name: 'keep_verdict',
  title: 'Keep what a person said',
  description: [
    'Keeps what a person said of something that was made, beside what the report said of it. Call it whenever they say something of a piece, a reel or a trial:',
    '{"of":"harbour-at-six@2","said":"nice, but the claps come late","liked":["the groove"],"wrong":["late claps"]}',
    '"reject" names sounds not to be offered again, by their number in a trial, id or name, and "allow" takes that back. {} tells how often the report was right so far.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      of: { type: 'string', description: 'What they heard.' },
      said: { type: 'string', description: 'Their own words, in their language.' },
      liked: { ...names, description: 'What they liked. In a trial, by number.' },
      wrong: { ...names, description: 'What was wrong: a code of the report, or a few words.' },
      fine: { ...names, description: 'Codes of the report with which nothing was wrong.' },
      yes: { ...numbers, description: 'Places of a reel where they said yes.' },
      no: { ...numbers, description: 'And where no.' },
      reject: names,
      whole: {
        type: 'string',
        enum: ['series', 'folder', 'instrument'],
        description: 'Rejects all that goes with each of them too.',
      },
      allow: names,
    },
    additionalProperties: false,
  },
  reach: 'write',
  run: () => Promise.resolve(refused('keep_verdict does nothing yet.')),
}
