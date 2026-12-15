// The tool that cuts the seconds of a piece which its report is in doubt about
// into one short file, so that a person can say whether they hear it.

import { type HeadlessTool, refused } from './tool'

export const makeReel: HeadlessTool = {
  name: 'make_reel',
  title: 'Cut out the seconds in doubt',
  description: [
    'Cuts the seconds of a piece that its report is in doubt about into one short file, for a person to hear. Each place begins with as many ticks as its number, and the answer has a question for each that they can answer with yes or no:',
    '{"of":"harbour-at-six@2"}',
    'Give them the file with the questions and ask for the numbers, then send what they say to keep_verdict. {"only":["hidden_part"]} asks about some codes of the report alone. Every fourth file is a blind one: one place in it was spoilt on purpose, and one is where nothing was found. It is said when it is, and has to be told to the person. Which it was is answered by keep_verdict.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      of: {
        type: 'string',
        description: 'The piece: harbour-at-six@2, or harbour-at-six for its newest version.',
      },
      only: {
        type: 'array',
        items: { type: 'string' },
        description:
          'Codes of its report to ask about, such as hidden_part. All of them unless given.',
      },
      seconds: {
        type: 'number',
        minimum: 8,
        maximum: 60,
        description: 'How long the file is, about. 25 unless given.',
      },
      blind: {
        type: 'boolean',
        description: 'true for a blind one, false for one that is not. Every fourth unless given.',
      },
    },
    required: ['of'],
    additionalProperties: false,
  },
  reach: 'write',
  run: () => Promise.resolve(refused('make_reel does nothing yet.')),
}
