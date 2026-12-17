// The tool that tells how the others are used, and used well. Its pages are the
// skills, which an agent with files of its own has as files. They are written
// there, as Markdown under `skills/`, and `scripts/gen-guide.mjs` makes these of
// them, so that both say the same.

import { GUIDE_PAGES } from './guide/pages.gen'
import { type HeadlessTool } from './tool'

const [FIRST] = GUIDE_PAGES

export const musicGuide: HeadlessTool = {
  name: 'music_guide',
  title: 'Read how it is done',
  description: [
    'Tells how music, sound effects and the sound of a game are made with these tools, and made well: the format by example, the order in which to work, and what every kind of a sound effect takes.',
    'Call it with nothing before you make anything. It answers with its first page, which ends with a list of the others. Each is short, so read one when you come to what it is about.',
  ].join('\n'),
  input: {
    type: 'object',
    properties: {
      topic: {
        type: 'string',
        enum: GUIDE_PAGES.map(({ topic }) => topic),
        description: `The page to read. ${FIRST.topic} unless it is given.`,
      },
    },
    additionalProperties: false,
  },
  reach: 'read',
  run: ({ topic = FIRST.topic }) => {
    const { text } = GUIDE_PAGES.find((page) => page.topic === topic) ?? FIRST
    return Promise.resolve({ text })
  },
}
