// The guide for a model that has no skill files: each page under skills/ is
// one answer, short enough to be asked for in passing, and it leads to others
// that are there.

import { posix } from 'node:path'
import { describe, expect, it } from 'vitest'

import { LAYER_FIELDS } from '../sound/read-layer'
import { musicGuide } from '../tools/music-guide'
import { callTool } from '../tools/tool'
import { writtenPages } from './guide-support'
import { hostOf } from './tools-support'

const asked = (sent: unknown) => callTool(musicGuide, sent, hostOf())

/** What the file of each page is called, or its folder where that is a skill. */
const topics = writtenPages().map(([path]) =>
  path.endsWith('/SKILL.md') ? posix.dirname(path) : posix.basename(path, '.md'),
)

describe('music_guide', () => {
  it('answers with the page on music when it is sent nothing, and names all others there', async () => {
    const first = await asked({})
    expect(first).toEqual(await asked({ topic: 'make-music' }))
    expect(first.failed).toBeUndefined()
    const [text, list = ''] = first.text.split('## More topics')
    const listed = [...list.matchAll(/^- ([a-z-]+): \S.*[.!?]$/gm)].map(([, topic]) => topic)
    const named = [...text.matchAll(/topic "([^"]*)"/g)].map(([, topic]) => topic)
    // Each of them once: a page that a step of the work names is in no list as well.
    const all = [...listed, ...new Set(named)]
    expect(all.sort()).toEqual(topics.filter((topic) => topic !== 'make-music').sort())
  })

  it.each(topics)(
    'has the page "%s", which costs little and leads to what is there',
    async (topic) => {
      const { text, failed } = await asked({ topic })
      expect(failed).toBeUndefined()
      expect(text).toMatch(/^# \S/)
      expect(text.length).toBeLessThanOrEqual(6000)
      for (const [, named] of text.matchAll(/topic "([^"]*)"/g)) expect(topics).toContain(named)
    },
  )

  it('tells of everything that a layer of a sound effect takes, whatever its kind', async () => {
    const { text } = await asked({ topic: 'sound-kinds' })
    for (const field of LAYER_FIELDS) expect(text).toContain(`\`${field}\``)
  })

  it('asks for recordings of a kind of music only where none are kept', async () => {
    for (const args of [{}, { topic: 'beside' }]) {
      const { text } = await asked(args)
      const [looks, asks] = [text.indexOf('`make_profile` with `{}`'), text.search(/ask for three/)]
      expect(looks).toBeGreaterThan(0)
      expect(asks).toBeGreaterThan(looks)
    }
  })

  it('says what it has where it is asked for anything else', async () => {
    const { text, failed } = await asked({ topic: 'how to make a piece' })
    expect(failed).toBe(true)
    for (const topic of topics) expect(text).toContain(topic)
  })
})
