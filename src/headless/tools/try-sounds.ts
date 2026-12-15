// The tool that plays several sounds through one passage, so that a person can
// choose between them by ear.

import { ROLES } from '../piece'
import { type HeadlessTool, refused } from './tool'

export const trySounds: HeadlessTool = {
  name: 'try_sounds',
  title: 'Hear sounds side by side',
  description: [
    'Plays up to six sounds through one and the same passage, one after another in one file, so that a person can choose by ear. Each begins with as many ticks as its number, and all are equally loud:',
    '{"sounds":["felt-piano","house-piano","lib:abcdefghijkl"],"as":"chords"}',
    'The passage follows the role in "as", or the one of the first sound. A loop is played as it is, or fitted to "tempo" and "key" with a few parts under it. Give the file to the person with the names by number, and send what they say to keep_verdict: {"of":"trial-of-chords@1","liked":["2"],"reject":["3"]}.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      sounds: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 6,
        description: 'One to six, named as a part of a piece names its sound.',
      },
      as: {
        type: 'string',
        enum: [...ROLES],
        description: 'What they are heard as.',
      },
      tempo: { type: 'number', description: 'For loops: beats per minute to fit them to.' },
      key: { type: 'string', description: 'For loops: the key to fit them to, such as "A minor".' },
      title: {
        type: 'string',
        description: 'What it is kept under. "Trial of chords" unless given.',
      },
    },
    required: ['sounds'],
    additionalProperties: false,
  },
  reach: 'open',
  run: () => Promise.resolve(refused('try_sounds does nothing yet.')),
}
