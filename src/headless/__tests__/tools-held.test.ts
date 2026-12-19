// What a person said of the pieces before reaches whoever makes the next one.
// The tool reads their verdicts as it reads the piece, so a lesson the piece
// breaks is told before anybody listens, and the piece is made all the same.

import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { digestIn, type Label, writeVerdict } from '../listening/verdicts'
import { type ToolHost } from '../tools/host'
import { keepVerdict } from '../tools/keep-verdict'
import { makeMusic } from '../tools/make-music'
import { memoryRecords, type Records } from '../tools/records'
import { callTool } from '../tools/tool'
import { readAssetsFromSource } from './support'
import { hostOf as hostWith, markedWorks } from './tools-support'
import { part, PIECE, report, studio } from './verdicts-support'
import { soundOf, workOf } from './works-cases'

// A piece that is made is rendered from the sounds the package carries.
beforeAll(readAssetsFromSource)

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-12-16T10:00:00.000Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

const SHORT = 'the phrases are cut too short'
/** The same of one part, which a model sends with the code of what it is of. */
const OF_KEYS = 'timing: the phrases of the keys are cut too short'

/** What tells the folder that all of it was made in, and mostly thrown away again, from any other. */
const FOLDER = 'this-folder'

const hostOf = (its: Partial<ToolHost> = {}): ToolHost =>
  hostWith({ works: markedWorks(FOLDER), ...its })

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

/** Such a bar of two parts. */
const TWO: JsonObject = {
  ...{ ...CUT, parts: { keys: { sound: 'felt-piano' }, bass: { sound: 'string-bass' } } },
  sections: { A: { bars: 1, play: { keys: 'C4:0.25 r:3.75', bass: 'C2:0.25 r:3.75' } } },
}

/** What they say of a piece in which these parts play, as a model sends it: each time on another day, but for one message on several. */
const said = async (
  host: ToolHost,
  title: string,
  words: JsonObject,
  { parts = ['keys'], isSameDay = false } = {},
): Promise<void> => {
  const { made, hears, told } = studio(host)
  const its = report(title, { piece: { ...PIECE, parts: parts.map(part) } })
  const { name } = (await host.works.newest({ kind: 'piece', title })) ?? (await made(title, its))
  await (isSameDay ? told : hears)({ of: name, ...words })
}

/**
 * A verdict on one version of a piece, with what they heard in it and what they
 * liked: of the version itself, or of a reel that was cut from it.
 */
const spoke = async (
  records: Records,
  work: string,
  turn: number,
  its: {
    readonly wrong?: readonly Partial<Label>[]
    readonly liked?: readonly string[]
    readonly reel?: string
    readonly message?: string
    /** What tells the piece from another one that has its name, where it is one that was made. */
    readonly digest?: string
    /** The mark of the folder that it is in, where that is another one. */
    readonly folder?: string
  },
): Promise<void> => {
  const { wrong = [], liked, reel, message, digest = `digest-${work}`, folder = FOLDER } = its
  await writeVerdict(
    records,
    { name: work, document: { title: work } },
    {
      ...{ of: reel ?? work, kind: reel === undefined ? 'piece' : 'reel' },
      ...{ title: work, work, digest },
      ...{ folder, when: `2026-12-16T1${turn}:00:00.000Z`, turn, ...(liked && { liked }) },
      ...(message !== undefined && { said: message }),
      labels: wrong.map((label) => ({ words: '', heard: true, told: false, ...label })),
    },
  )
}

/** The lines under one head of an answer. */
const under = (text: string, head: string): string[] => {
  const [, after = ''] = text.split(`${head}\n`)
  const lines = after.split('\n')
  const end = lines.findIndex((line) => !line.startsWith('- '))
  return lines.slice(0, end)
}

const AGAIN = 'This piece does again what they called wrong:'
const OWN = 'What they called wrong in this piece before:'
const OTHERS = 'What they called wrong in others, the nearest to this one first:'

/** What the tool says of a piece, with nothing rendered. */
async function told(host: ToolHost, piece: JsonObject, over: JsonObject = {}): Promise<string> {
  const { text, failed } = await callTool(makeMusic, { piece, check: true, ...over }, host)
  if (failed) throw new Error(text)
  return text
}

describe('a piece read against what a person said before', () => {
  it('is told the lesson it breaks, in their own words, and whose word takes it off', async () => {
    const host = hostOf()
    await said(host, 'Harbour', { wrong: [OF_KEYS] })
    const text = await told(host, CUT)
    expect(text).toContain(`they said "${OF_KEYS}" of keys`)
    expect(text).toContain('the longest keys sounds without a break')
    expect(text).toContain('Only their own word takes one off.')
  })

  it('is told once that it breaks one, where they said it of this very piece', async () => {
    const host = hostOf()
    await said(host, 'One bar', { wrong: [OF_KEYS] })
    const text = await told(host, CUT)
    expect(under(text, AGAIN)).toHaveLength(1)
    expect(under(text, OWN)).toEqual([])
  })

  it('is told it once where it was made already, which is in the last line of its report', async () => {
    const host = hostOf()
    await told(host, CUT, { check: false })
    await studio(host).hears({ of: 'one-bar@1', wrong: [OF_KEYS] })
    const lines = (await told(host, CUT, { check: false })).split('\n')
    expect(lines[0]).toBe('It is the same as one-bar@1, so nothing was made.')
    // That line has not room for all of their words.
    expect(lines.filter((line) => line.includes('phrases of the keys'))).toEqual(lines.slice(-1))
  })

  it('is told nothing of lessons where they have said nothing', async () => {
    expect(await told(hostOf(), CUT)).not.toContain('keep_verdict')
  })

  it('is told nothing where the piece does what they asked for', async () => {
    const host = hostOf()
    await said(host, 'Harbour', { wrong: [OF_KEYS] })
    expect(await told(host, WHOLE)).not.toContain('cut too short')
  })

  it('hands over the words of a matter nothing here measures', async () => {
    const host = hostOf()
    await said(host, 'Harbour', { wrong: ['material: the keys are thin'] })
    const text = await told(host, WHOLE)
    expect(under(text, OTHERS)).toEqual([
      '- "material: the keys are thin" of keys, last said of harbour@1',
    ])
  })

  it('hands over the words of a matter it could measure but has nowhere to', async () => {
    const host = hostOf()
    // Said of one finished piece, and of a part that the piece being read has not:
    // there is nowhere to measure either, and neither must be dropped.
    const ofPad = 'timing: the pad is cut too short'
    await said(host, 'Harbour', { wrong: [SHORT, ofPad] }, { parts: ['pad', 'keys'] })
    const text = await told(host, CUT)
    expect(under(text, OTHERS)).toEqual([
      `- "${SHORT}" of harbour, last said of harbour@1`,
      `- "${ofPad}" of pad, last said of harbour@1`,
    ])
  })

  it('is told nothing more once they have said the matter is fine', async () => {
    const host = hostOf()
    await said(host, 'Harbour', { wrong: [OF_KEYS] })
    expect(await told(host, CUT)).toContain(`they said "${OF_KEYS}"`)
    await said(host, 'Harbour', { fine: [OF_KEYS] })
    expect(await told(host, CUT)).not.toContain(`they said "${OF_KEYS}"`)
  })

  it('tells it of a piece that is made, as of one that is only read', async () => {
    const host = hostOf()
    await said(host, 'Harbour', { wrong: [OF_KEYS] })
    const made = await told(host, CUT, { check: false })
    expect(made).toContain(`they said "${OF_KEYS}" of keys`)
  })

  it('holds the piece to the same lesson from a store written and read again', async () => {
    const records = memoryRecords()
    await said(hostOf({ records }), 'Harbour', { wrong: [OF_KEYS] })
    expect(await told(hostOf({ records }), CUT)).toContain(`they said "${OF_KEYS}" of keys`)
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

  it('has a place of its own, which a long list of what was mended does not cut', async () => {
    const host = hostOf()
    await said(host, 'Harbour', { wrong: [OF_KEYS] })
    // Twenty sections, and in each of them a bar that is not full, and no two of those alike.
    const names = Array.from({ length: 20 }, (_, at) => `S${at + 1}`)
    const cut = (at: number): JsonObject => ({
      ...{ bars: 1, play: { keys: `C4:0.25 r:${0.75 + at / 16} E4:0.25` } },
    })
    const long = {
      ...{ ...CUT, form: names.join(' ') },
      sections: Object.fromEntries(names.map((name, at) => [name, cut(at)])),
    }
    const text = await told(host, long)
    expect(under(text, 'filled in or mended:').at(-1)).toBe('- and 8 more')
    const where = text.indexOf(`they said "${OF_KEYS}"`)
    expect(where).toBeGreaterThan(-1)
    expect(where).toBeLessThan(text.indexOf('filled in or mended:'))
  })

  it('is told first what was said of the same piece, and then of parts of the same kind', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    await spoke(records, 'one-bar@1', 1, { wrong: [{ words: 'every line is the same' }] })
    const drags = { words: 'timing: the piano drags', code: 'timing', about: 'piano' }
    await spoke(records, 'low-tide@1', 2, { wrong: [drags] })
    await spoke(records, 'low-tide@1', 3, { wrong: [{ words: 'the end comes too soon' }] })
    await spoke(records, 'low-tide@1', 4, { wrong: [{ words: 'the snare is harsh' }] })
    await spoke(records, 'low-tide@1', 5, { wrong: [{ words: 'the organ is thin' }] })
    const text = await told(host, WHOLE)
    expect(under(text, OWN)).toEqual([
      '- "every line is the same" of one-bar, last said of one-bar@1',
    ])
    expect(under(text, OTHERS).map((line) => /"(.*)"/.exec(line)?.[1])).toEqual([
      ...['the organ is thin', 'timing: the piano drags'],
      ...['the end comes too soon', 'the snare is harsh'],
    ])
    expect(text.indexOf(OWN)).toBeLessThan(text.indexOf(OTHERS))
  })

  it('is told by the newest words of what they put in several how near that is', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    const loop = (words: string) => ({ words: `one_bar: ${words}`, code: 'one_bar' })
    await spoke(records, 'low-tide@1', 1, { wrong: [loop('over and over')] })
    await spoke(records, 'low-tide@2', 2, { wrong: [loop('the piano goes on and on')] })
    await spoke(records, 'low-tide@2', 3, { wrong: [{ words: 'the end comes too soon' }] })
    expect(under(await told(host, WHOLE), OTHERS)).toEqual([
      '- one_bar of low-tide, last said of low-tide@2 as "one_bar: the piano goes on and on"',
      '- "the end comes too soon" of low-tide, last said of low-tide@2',
    ])
  })

  it('is told what was not said again of a later version, after what still is', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    const [odd, dull] = [{ words: 'the phrasing is odd' }, { words: 'it is dull' }]
    await spoke(records, 'one-bar@3', 1, { wrong: [odd, dull] })
    await spoke(records, 'one-bar@4', 2, { wrong: [dull], liked: ['the slow start'] })
    expect(under(await told(host, WHOLE), OWN)).toEqual([
      '- "it is dull" of one-bar, last said of one-bar@4',
      '- "the phrasing is odd" of one-bar, last said of one-bar@3, not said again of one-bar@4',
    ])
  })

  it('is told what they said of this very piece, whatever they said of another one since', async () => {
    const host = hostOf()
    const both = ['it is dull', OF_KEYS]
    await said(host, 'One bar', { wrong: both })
    await said(host, 'Low tide', { fine: both })
    const text = await told(host, CUT)
    expect(under(text, OWN)).toEqual(['- "it is dull" of one-bar, last said of one-bar@1'])
    // What can be measured is held against the piece all the same.
    expect(text).toContain(`they said "${OF_KEYS}" of keys, last said of one-bar@1`)
    const another = await told(host, { ...CUT, title: 'Night ferry' })
    expect(another).not.toContain('they said')
    expect(another).not.toContain('called wrong')
    await said(host, 'One bar', { fine: both })
    expect(await told(host, CUT)).not.toContain('called wrong')
  })

  it('is told their words for this very piece beside the measure, where they said the same of others', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    const line = `- "${SHORT}" of one-bar, last said of one-bar@1`
    await spoke(records, 'one-bar@1', 1, { wrong: [{ words: SHORT }] })
    expect(under(await told(host, WHOLE), OWN)).toEqual([line])
    // Said of another piece as well it holds anywhere, and can be measured.
    await spoke(records, 'low-tide@1', 2, { wrong: [{ words: SHORT }] })
    expect(under(await told(host, WHOLE), OWN)).toEqual([line])
    const cut = await told(host, CUT)
    expect(under(cut, OWN)).toEqual([line])
    expect(under(cut, AGAIN)).toHaveLength(1)
    expect(under(cut, OTHERS)).toEqual([])
    // Whoever makes a third one is told what it breaks, and nothing where it breaks nothing.
    expect(under(await told(host, { ...CUT, title: 'Night ferry' }), AGAIN)).toHaveLength(1)
    expect(await told(host, { ...WHOLE, title: 'Night ferry' })).not.toContain(SHORT)
  })

  it('is held to what they said of this very piece and to what they said of others, each by itself', async () => {
    const host = hostOf()
    await said(host, 'One bar', { wrong: [OF_KEYS] })
    const [own] = under(await told(host, TWO), AGAIN)
    expect(own).toContain(`they said "${OF_KEYS}" of keys, last said of one-bar@1, and the longest`)
    await said(host, 'Low tide', { wrong: [OF_KEYS] })
    const [first, second, ...rest] = under(await told(host, TWO), AGAIN)
    expect(rest).toEqual([])
    expect(first).toBe(own)
    expect(second).toContain(`they said "${OF_KEYS}" of any chords, last said of low-tide@1, and`)
  })

  /** A folder in which a sound has the title of the piece, which has another name than that by now. */
  const withTwoNames = async (records: Records): Promise<ToolHost> => {
    const host = hostOf({ records })
    await host.works.keep(workOf('One bar 2', 1, 'sound'), [soundOf(1)])
    expect((await host.works.keep(workOf('One bar 2', 2), [soundOf(2)])).name).toBe('one-bar-2-2@1')
    return host
  }
  /** Of which parts it is told that they called them short, and of what they said that last. */
  const calledShort = async (host: ToolHost, title = 'One bar'): Promise<string[]> =>
    under(await told(host, { ...TWO, title }), AGAIN).map(
      (line) => /they said ".*?" of (.*?), and the longest/.exec(line)?.[1] ?? line,
    )

  it.each([
    ['is there', ['keys', 'bass']],
    ['is gone', ['piano', 'keys']],
  ] as const)(
    'is held to what they said of two parts one after the other, wherever it is: the first one %s',
    async (_, parts) => {
      const spokeOf = async (folder?: string): Promise<Records> => {
        const records = memoryRecords()
        for (const [n, about] of parts.entries()) {
          const wrong = [{ words: SHORT, about }]
          await spoke(records, `one-bar@${n + 1}`, n + 1, { wrong, folder })
        }
        return records
      }
      const lines = (where = ''): string[] =>
        [parts[1], parts.join(' and ')].map((of) => `${of}, last said of one-bar@2${where}`)
      expect(await calledShort(hostOf({ records: await spokeOf() }))).toEqual(lines())
      const named = await withTwoNames(await spokeOf())
      expect(await calledShort(named, 'One bar 2')).toEqual(lines())
      const elsewhere = hostOf({ records: await spokeOf('another-one') })
      expect(await calledShort(elsewhere)).toEqual(lines(' in another folder'))
    },
  )

  it('is told of each piece that has its title by itself, and of no part less for that', async () => {
    const records = memoryRecords()
    const short = (about: string, words = SHORT): Partial<Label> => ({ words, about })
    const folder = 'another-one'
    await spoke(records, 'one-bar@1', 1, { wrong: [short('keys')], folder })
    await spoke(records, 'one-bar@2', 2, { wrong: [short('bass')], folder })
    // The same of one part in other words is another complaint.
    const wrong = [short('bass'), short('keys', 'chopped up')]
    await spoke(records, 'one-bar@1', 3, { wrong, digest: 'digest-of-this' })
    expect(await calledShort(hostOf({ records }))).toEqual([
      ...['bass, last said of one-bar@1', 'keys, last said of one-bar@1'],
      ...[
        'bass, last said of one-bar@2 in another folder',
        'keys and bass, last said of one-bar@1',
      ],
    ])
  })

  it('is told once for each name that it had what they said of it under both', async () => {
    const records = memoryRecords()
    const host = await withTwoNames(records)
    for (const [n, work] of ['one-bar@1', 'one-bar-2-2@1'].entries()) {
      await spoke(records, work, n + 1, { wrong: [{ words: SHORT, about: 'keys' }] })
    }
    // It is one piece, so nothing more is told of two.
    expect(await calledShort(host, 'One bar 2')).toEqual([
      ...['keys, last said of one-bar-2-2@1', 'keys, last said of one-bar@1'],
    ])
  })

  it('is told in their words what they said of the rooms, though phrases are measured by the same ones', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    const rooms = { words: 'rooms: cut too short', code: 'rooms' }
    await spoke(records, 'harbour@1', 1, { wrong: [rooms] })
    await spoke(records, 'low-tide@1', 2, { wrong: [rooms] })
    const line =
      '- "rooms: cut too short" anywhere in a piece, said of 2 pieces, last said of low-tide@1'
    for (const piece of [CUT, WHOLE]) {
      expect(under(await told(host, piece), OTHERS)).toEqual([line])
      expect(under(await told(host, piece), AGAIN)).toEqual([])
    }
    // Also where they had said it with no code in front, which is the same.
    await spoke(records, 'night-ferry@1', 3, { wrong: [{ words: 'cut too short' }] })
    const [again] = under(await told(host, CUT), OTHERS)
    expect(again).toContain('cut too short" anywhere in a piece, said of 3 pieces')
    expect(under(await told(host, CUT), AGAIN)).toEqual([])
  })

  it('is measured by words that can be of a piece too soon over once they said them of the timing, and that is what they are kept as', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    const [bare, coded] = [{ words: 'too short' }, { words: 'timing: too short', code: 'timing' }]
    await spoke(records, 'harbour@1', 1, { wrong: [bare] })
    await spoke(records, 'low-tide@1', 2, { wrong: [bare] })
    const broken = async (): Promise<string[]> => under(await told(host, CUT), AGAIN)
    expect(await broken()).toEqual([])
    expect(under(await told(host, CUT), OTHERS)).toEqual([
      '- "too short" anywhere in a piece, said of 2 pieces, last said of low-tide@1',
    ])
    // It is one thing in either wording, also once that with the code was taken back.
    await spoke(records, 'night-ferry@1', 3, { wrong: [coded] })
    expect(await broken()).toHaveLength(1)
    await spoke(records, 'night-ferry@1', 4, { wrong: [{ ...coded, heard: false }] })
    expect(await broken()).toEqual([])
    await spoke(records, 'slow-glass@1', 5, { wrong: [bare] })
    await spoke(records, 'first-light@1', 6, { wrong: [bare] })
    const [line, ...rest] = await broken()
    expect(rest).toEqual([])
    expect(line).toContain('they said "too short" anywhere in a piece, last said of first-light@1')
    expect(await told(host, WHOLE)).not.toContain('too short')
  })

  it('is held to what they said of its own part, though they said it of no part elsewhere', async () => {
    const host = hostOf()
    const words = {
      said: 'the first has short phrases, and so has the second',
      wrong: ['timing: cut too short: keys'],
    }
    await said(host, 'One bar', words)
    // No part of this one is called so.
    await said(host, 'Low tide', words, { parts: ['pad'], isSameDay: true })
    const text = await told(host, CUT)
    // What they said of the other one is told all the same.
    expect(under(text, AGAIN).map((line) => line.replace(/, and the longest .*$/, ''))).toEqual([
      '- parts.keys: they said "timing: cut too short: keys" of keys, last said of one-bar@1',
      '- parts.keys: they said "timing: cut too short: keys" of keys, last said of low-tide@1',
    ])
    expect(text).not.toContain('What they called wrong')
  })

  it('is told two complaints under one code as two, each in its own words', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    const late = { words: 'timing: late claps', code: 'timing', about: 'claps' }
    const drags = { words: 'timing: the bass drags', code: 'timing', about: 'bass' }
    await spoke(records, 'one-bar@1', 1, { wrong: [late, drags] })
    const lines = [
      '- "timing: late claps" of claps, last said of one-bar@1',
      '- "timing: the bass drags" of bass, last said of one-bar@1',
    ]
    expect(under(await told(host, WHOLE), OWN)).toEqual(lines)
    expect(under(await told(host, { ...WHOLE, title: 'Low tide' }), OTHERS)).toEqual(lines)
  })

  it('is told of both what was said of this piece and of another', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    const gone = (part: string) => ({
      ...{ words: `hidden_part: the ${part}`, code: 'hidden_part', about: part },
    })
    await spoke(records, 'one-bar@1', 1, { wrong: [gone('pad')] })
    await spoke(records, 'low-tide@1', 2, { wrong: [gone('strings')] })
    const text = await told(host, WHOLE)
    expect(under(text, OWN)).toEqual(['- "hidden_part: the pad" of pad, last said of one-bar@1'])
    expect(under(text, OTHERS)).toEqual([
      '- hidden_part of any pad, said of 2 pieces, last said of low-tide@1 as "hidden_part: the strings"',
    ])
  })

  it('names the piece where they answered a place of a reel, and has no question for their words', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    const yes = {
      ...{ words: 'Is the keys part hard to hear here?', code: 'hidden_part', about: 'keys' },
      ...{ number: 1, at: { seconds: 0.5 }, told: true },
    }
    await spoke(records, 'one-bar@1', 1, { wrong: [yes], reel: 'reel-of-one-bar@1' })
    expect(under(await told(host, WHOLE), OWN)).toEqual([
      '- hidden_part of keys, last said of one-bar@1 in a reel, at 0.5 s',
    ])
  })

  it('is told what they liked, in this piece and in others', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    await spoke(records, 'one-bar@1', 1, { liked: ['the slow start'] })
    await spoke(records, 'low-tide@1', 2, { liked: ['the middle breathes'] })
    const text = await told(host, WHOLE)
    expect(under(text, 'What they liked in this piece, to be kept:')).toEqual([
      '- one-bar@1: "the slow start"',
    ])
    expect(under(text, 'What they liked in others:')).toEqual([
      '- low-tide@1: "the middle breathes"',
    ])
    expect(text).not.toContain('Only their own word')
  })

  it('finds what was said of a piece under a title with another number', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    await spoke(records, 'one-bar-3@1', 1, { wrong: [{ words: 'it is dull' }], liked: ['the end'] })
    const text = await told(host, { ...WHOLE, title: 'One bar 5' })
    expect(under(text, OWN)).toEqual(['- "it is dull" of one-bar, last said of one-bar-3@1'])
    expect(text).toContain('What they liked in this piece, to be kept:\n- one-bar-3@1: "the end"')
  })

  it('names the version of this piece that it was last said of, and not one of another', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    const dull = { wrong: [{ words: 'it is dull' }] }
    await spoke(records, 'one-bar@7', 1, dull)
    await spoke(records, 'one-bar@8', 2, {})
    await spoke(records, 'low-tide@1', 3, dull)
    const [line] = under(await told(host, WHOLE), OWN)
    expect(line).toContain('last said of one-bar@7, not said again of one-bar@8')
    expect(line).not.toContain('low-tide')
  })

  it('says how many versions were made since they said it', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    await told(host, WHOLE, { check: false })
    const made = await host.works.open('one-bar@1')
    const digest = 'work' in made ? digestIn(made.work) : undefined
    await spoke(records, 'one-bar@1', 1, { wrong: [{ words: 'it is dull' }], digest })
    expect(under(await told(host, WHOLE), OWN)[0]).not.toContain(' since')
    await told(host, { ...WHOLE, tempo: 200 }, { check: false })
    await told(host, { ...WHOLE, tempo: 180 }, { check: false })
    expect(under(await told(host, WHOLE), OWN)).toEqual([
      '- "it is dull" of one-bar, last said of one-bar@1, 2 renders since',
    ])
  })

  it('is told of them that they may not have it any more, and not that anything was changed for it', async () => {
    const host = hostOf()
    for (const tempo of [240, 200, 180]) await told(host, { ...WHOLE, tempo }, { check: false })
    // All three were there when they spoke, and it was the first one that they spoke of.
    const { text } = await callTool(keepVerdict, { of: 'one-bar@1', wrong: ['it is dull'] }, host)
    expect(text).toContain('Kept for one-bar@1.')
    const lines = (await told(host, WHOLE)).split('\n')
    expect(lines).toContain('- "it is dull" of one-bar, last said of one-bar@1, 2 renders since')
    expect(lines.find((line) => line.startsWith('Nothing here measures'))).toContain(
      ' A render since may not have it any more: look at what is different there before you change anything for it. ',
    )
  })

  it('is told first what they liked in pieces with parts like these, and one message once', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    await told(host, { ...WHOLE, title: 'Low tide' }, { check: false })
    const beat = {
      ...{ title: 'Night ferry', tempo: 240, parts: { bass: { sound: 'string-bass' } } },
      sections: { A: { bars: 1, play: { bass: 'C2:4' } } },
    }
    await told(host, beat, { check: false })
    await spoke(records, 'low-tide@1', 1, { liked: ['the middle breathes', 'so patient'] })
    await spoke(records, 'night-ferry@1', 2, { liked: ['it moves', 'so patient'] })
    expect(under(await told(host, WHOLE), 'What they liked in others:')).toEqual([
      '- low-tide@1: "so patient"',
      '- low-tide@1: "the middle breathes"',
      '- night-ferry@1: "it moves"',
    ])
  })

  it('counts what there is no room for', async () => {
    const records = memoryRecords()
    const host = hostOf({ records })
    const many = (from: string) =>
      Array.from({ length: 11 }, (_, at) => ({ words: `${from} fault ${at}` }))
    await spoke(records, 'one-bar@1', 1, { wrong: many('own') })
    await spoke(records, 'low-tide@1', 2, { wrong: many('other') })
    const text = await told(host, WHOLE)
    expect(under(text, OWN).at(-1)).toBe('- and 3 more')
    expect(under(text, OTHERS).at(-1)).toBe('- and 6 more')
  })

  it('is told all of it again where the same piece is sent once more', async () => {
    const host = hostOf()
    await said(host, 'Harbour', { wrong: [OF_KEYS] })
    await told(host, CUT, { check: false })
    const again = await told(host, CUT, { check: false })
    expect(again).toContain('so nothing was made')
    expect(again).toContain(`they said "${OF_KEYS}" of keys`)
  })
})

describe('a complaint that names its part', () => {
  const PLAYED = { pad: 'organ', strings: 'chamber-strings', bass: 'string-bass' }

  /** A piece in which each of these plays the same: strokes, or notes that fill a bar. */
  const played = (line: string, names: readonly string[] = Object.keys(PLAYED)): JsonObject => ({
    ...{ title: 'Night ferry', tempo: 240 },
    parts: Object.fromEntries(
      Object.entries(PLAYED)
        .filter(([name]) => names.includes(name))
        .map(([name, sound]) => [name, { sound }]),
    ),
    sections: { A: { bars: 1, play: Object.fromEntries(names.map((name) => [name, line])) } },
  })
  const STROKES = 'C3:0.25 r:0.75 E3:0.25 r:0.75'

  /** Somebody who says the same of one piece after another. */
  const speaks = (wrong: string) => {
    const host = hostOf()
    const parts = ['pad', 'strings', 'bass']
    return {
      host,
      of: (title: string, words = wrong) => said(host, title, { wrong: [words] }, { parts }),
      again: async (piece = played(STROKES)): Promise<string[]> =>
        under(await told(host, piece), AGAIN),
      others: async (piece = played(STROKES)): Promise<string[]> =>
        under(await told(host, piece), OTHERS),
    }
  }
  /** Which parts some lines say it of. */
  const brokenBy = (lines: readonly string[]): string[] =>
    lines.flatMap((line) =>
      [...line.matchAll(/the longest (\S+) sounds without a break/g)].map(([, name]) => name),
    )

  it.each([
    'timing: the pad is cut too short',
    'timing: cut too short: pad',
    'the pad is cut too short',
    'timing: the phrases of the pad are cut too short',
  ])('is measured on that one, then on its role and then on all: %s', async (words) => {
    const { host, of, again, others } = speaks(words)
    await of('One')
    const [once] = await again()
    expect(once).toContain(`parts.pad: they said "${words}" of pad, last said of one@1, and the`)
    expect(brokenBy(await again())).toEqual(['pad'])
    await of('Two')
    expect((await again())[0]).toContain(`they said "${words}" of any pad, last said of two@1`)
    expect(brokenBy(await again())).toEqual(['pad', 'strings'])
    await of('Three')
    expect((await again())[0]).toContain(`they said "${words}" anywhere in a piece, last said of`)
    expect(brokenBy(await again())).toEqual(['pad', 'strings', 'bass'])
    // It is told where a piece breaks it, and nowhere else.
    expect(await others()).toEqual([])
    expect(await told(host, played('C3:4'))).not.toContain('cut too short')
  })

  it('is measured on its role after a second piece whichever of the two it had its code in', async () => {
    const { of, again } = speaks('timing: the pad is cut too short')
    await of('One')
    await of('Two', 'the pad is cut too short')
    expect(brokenBy(await again())).toEqual(['pad', 'strings'])
  })

  it('is measured on its role after a second piece where the next one has no part of that name', async () => {
    const { of, again } = speaks('timing: the pad is cut too short')
    for (const title of ['One', 'Two']) await of(title)
    const lines = await again({
      ...{ title: 'Night ferry', tempo: 240, parts: { cloud: { sound: 'organ', role: 'pad' } } },
      sections: { A: { bars: 1, play: { cloud: STROKES } } },
    })
    expect(lines).toEqual([
      expect.stringMatching(
        /^- parts\.cloud: they said .* of any pad, last said of two@1, and the/,
      ),
    ])
    expect(brokenBy(lines)).toEqual(['cloud'])
  })

  it('is measured on each of several', async () => {
    const { of, again } = speaks('timing: the pad and the bass are cut too short')
    await of('One')
    expect(brokenBy(await again())).toEqual(['pad', 'bass'])
  })

  it.each([
    ['timing: the pad is cut too short', 'of pad'],
    ['the pad is cut too short', 'of one'],
  ])('is told in their words where the piece has no such part: %s', async (words, where) => {
    const { of, again, others } = speaks(words)
    await of('One')
    const piece = played(STROKES, ['strings', 'bass'])
    expect(await again(piece)).toEqual([])
    expect(await others(piece)).toEqual([`- "${words}" ${where}, last said of one@1`])
  })

  it.each([
    'timing: the pad is not cut too short',
    'timing: the pad comes in late, and is cut too short',
    'the pad intro is cut too short',
  ])('is told in their words where it says something else: %s', async (words) => {
    const { of, again, others } = speaks(words)
    await of('One')
    // A section of the piece can begin with the name of a part.
    const { sections, ...its } = played(STROKES)
    const piece = { ...its, sections: { 'pad intro': (sections as JsonObject).A } }
    expect(await again(piece)).toEqual([])
    expect(await others(piece)).toEqual([expect.stringContaining(`"${words}"`)])
  })

  it('is no word on phrases where a part is too short and no more, but for its timing', async () => {
    const bare = speaks('the pad is too short')
    await bare.of('One')
    await bare.of('Two')
    expect(await bare.again()).toEqual([])
    expect(await bare.others()).toEqual([
      '- "the pad is too short" anywhere in a piece, said of 2 pieces, last said of two@1',
    ])
    const coded = speaks('timing: the pad is too short')
    await coded.of('One')
    expect(brokenBy(await coded.again())).toEqual(['pad'])
  })
})
