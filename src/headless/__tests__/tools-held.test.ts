// What a person said of the pieces before reaches whoever makes the next one.
// The tool reads their verdicts as it reads the piece, so a lesson the piece
// breaks is told before anybody listens, and the piece is made all the same.

import { beforeAll, describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { writeVerdict } from '../listening/verdicts'
import { type ToolHost } from '../tools/host'
import { makeMusic } from '../tools/make-music'
import { memoryRecords, type Records } from '../tools/records'
import { callTool } from '../tools/tool'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

// A piece that is made is rendered from the sounds the package carries.
beforeAll(readAssetsFromSource)

const SHORT = 'the phrases are cut too short'

/** A bar of strokes a quarter of a beat each, which no phrase lasts a bar of. */
const CUT: JsonObject = {
  ...{ title: 'One bar', tempo: 240, parts: { keys: { sound: 'felt-piano' } } },
  sections: { A: { bars: 1, play: { keys: 'C4:0.25 r:0.75 E4:0.25 r:0.75' } } },
}

/** The same bar, held through. */
const WHOLE: JsonObject = {
  ...{ title: 'One bar', tempo: 240, parts: { keys: { sound: 'felt-piano' } } },
  sections: { A: { bars: 1, play: { keys: 'C4:4' } } },
}

/** A verdict of a piece of their own, which says what they heard in it. */
const said = async (
  records: Records,
  work: string,
  about: string | undefined,
  turn: number,
  words = SHORT,
  section?: string,
  heard = true,
): Promise<void> => {
  await writeVerdict(
    records,
    { name: work, document: { title: work } },
    {
      ...{ of: `${work}@1`, kind: 'piece', title: work, work, digest: `digest-${turn}` },
      ...{ when: `2026-12-16T1${turn}:00:00.000Z`, turn },
      labels: [
        {
          ...{ words, heard, told: false },
          ...(about === undefined ? {} : { about }),
          ...(section === undefined ? {} : { section }),
        },
      ],
    },
  )
}

/** What the tool says of a piece, with nothing rendered. */
async function told(host: ToolHost, piece: JsonObject, over: JsonObject = {}): Promise<string> {
  const { text, failed } = await callTool(makeMusic, { piece, check: true, ...over }, host)
  if (failed) throw new Error(text)
  return text
}

describe('a piece read against what a person said before', () => {
  it('is told the lesson it breaks, in their own words, with the call that takes it off', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    await said(records, 'harbour', 'keys', 1)
    const text = await told(host, CUT)
    expect(text).toContain(`they said "${SHORT}" of keys`)
    expect(text).toContain('the longest keys sounds without a break')
    expect(text).toContain('keep_verdict')
  })

  it('is told nothing of lessons where they have said nothing', async () => {
    expect(await told(hostOf(), CUT)).not.toContain('keep_verdict')
  })

  it('is told nothing where the piece does what they asked for', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    await said(records, 'harbour', 'keys', 1)
    expect(await told(host, WHOLE)).not.toContain(SHORT)
  })

  it('hands over the words of a matter nothing here measures', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    await said(records, 'harbour', 'keys', 1, 'it sounds cheap')
    const text = await told(host, WHOLE)
    expect(text).toContain(
      'What they have said before, which nothing here checks against this piece',
    )
    expect(text).toContain('"it sounds cheap" of keys')
  })

  it('hands over the words of a matter it could measure but has nowhere to', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    // Said of a section by name: the piece being read has no section of that
    // name, so there is nowhere to measure it and it must not be dropped.
    await said(records, 'harbour', undefined, 1, SHORT, 'chorus')
    const text = await told(host, CUT)
    expect(text).toContain(
      'What they have said before, which nothing here checks against this piece',
    )
    expect(text).toContain(`"${SHORT}" in chorus`)
  })

  it('is told nothing more once they have said the matter is fine', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    await said(records, 'harbour', 'keys', 1)
    const text = await told(host, CUT)
    // The line ends with the call that takes it off. What it says to send is
    // their newest version and their own words, which is what writing that
    // verdict does.
    const call = /keep_verdict (\{.*?\})\./.exec(text)?.[1]
    expect(JSON.parse(call ?? '{}')).toEqual({ of: 'harbour@1', fine: [SHORT] })
    await said(records, 'harbour', 'keys', 2, SHORT, undefined, false)
    expect(await told(host, CUT)).not.toContain(`they said "${SHORT}"`)
  })

  it('tells it of a piece that is made, as of one that is only read', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    await said(records, 'harbour', 'keys', 1)
    const made = await told(host, CUT, { check: false })
    expect(made).toContain(`they said "${SHORT}" of keys`)
  })

  it('holds the piece to the same lesson from a store written and read again', async () => {
    const records = memoryRecords()
    await said(records, 'harbour', 'keys', 1)
    expect(await told(hostOf({ records }), CUT)).toContain(`they said "${SHORT}" of keys`)
  })

  it('leaves the make alone where the store cannot be read', async () => {
    const kept = memoryRecords()
    const records = {
      ...kept,
      all: (kind: Parameters<typeof kept.all>[0]) =>
        kind === 'verdicts' ? Promise.reject(new Error('no store here')) : kept.all(kind),
    }
    expect(await told(hostOf({ records }), CUT)).not.toContain('keep_verdict')
  })

  it('tells its own mended lines before the hold, so the hold is what is cut', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    await said(records, 'harbour', 'keys', 1)
    const text = await told(host, { ...CUT, parts: { keys: { sound: 'felt-piano', pan: 40 } } })
    const where = text.indexOf('parts.keys.pan')
    expect(where).toBeGreaterThan(-1)
    expect(text.indexOf(`they said "${SHORT}"`)).toBeGreaterThan(where)
  })
})
