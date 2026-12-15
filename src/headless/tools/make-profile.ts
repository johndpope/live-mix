// The tool that measures recordings a person names, and keeps what they have in
// common as numbers to read a piece beside.

import { type HeadlessTool, refused } from './tool'

export const makeProfile: HeadlessTool = {
  name: 'make_profile',
  title: 'Measure recordings to read a piece beside',
  description: [
    'Measures recordings that a person names and keeps what they have in common as numbers: loudness, range, width, density and balance. A piece can then be read beside them, with "profile" in make_music or measure_audio, in place of an even mix:',
    '{"name":"quiet piano records","of":["~/Music/one.wav","~/Music/two.wav"]}',
    'Three to ten of one kind are best. Nothing of the recordings is kept, nor what they are called. {"name":"quiet piano records","add":true,"of":["~/Music/three.wav"]} adds to one, {"name":"quiet piano records","forget":true} deletes it, and {} lists them.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      name: { type: 'string', description: 'What the person calls that music.' },
      of: {
        type: 'array',
        items: { type: 'string' },
        minItems: 1,
        maxItems: 24,
        description:
          'The recordings, named as "of" in measure_audio names one: files by their places, sounds of the library, or what was made here.',
      },
      add: { type: 'boolean', description: 'Adds "of" to the one that has this name.' },
      forget: { type: 'boolean', description: 'Deletes the one that has this name.' },
    },
    additionalProperties: false,
  },
  reach: 'open',
  run: () => Promise.resolve(refused('make_profile does nothing yet.')),
}
