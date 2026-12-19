// How a tool is called: what a client sent is held to what the tool takes, and
// whatever goes wrong is an answer that a model can act on.

import { describe, expect, it, vi } from 'vitest'

import { type JsonSchema } from '../../agent/jsonSchema'
import { type JsonObject } from '../../core/json'
import { issueLine } from '../issues'
import { inline } from '../jobs'
import { HeldRenders } from '../piece'
import { type ToolHost } from '../tools/host'
import { Making } from '../tools/making'
import { memoryWorks } from '../tools/memory-works'
import { callTool, type HeadlessTool, type ToolAnswer } from '../tools/tool'

const HOST: ToolHost = {
  ...{ workers: inline, held: new HeldRenders() },
  ...{ works: memoryWorks(), making: new Making() },
}

/** A tool that answers with what it was run with. */
const echo = (run?: HeadlessTool['run']): HeadlessTool => ({
  ...{ name: 'echo', title: 'Echo', description: 'Says it again.', reach: 'read' },
  input: {
    type: 'object',
    properties: {
      piece: { type: 'object', properties: { tempo: { type: 'number', minimum: 20 } } },
      change: { type: 'object' },
      from: { type: 'string' },
      count: { type: 'integer', minimum: 1 },
    },
    required: ['from'],
    additionalProperties: false,
  },
  run: run ?? ((args) => Promise.resolve({ text: JSON.stringify(args) })),
})

const call = (sent: unknown): Promise<ToolAnswer> => callTool(echo(), sent, HOST)
const ran = (args: JsonObject): ToolAnswer => ({ text: JSON.stringify(args) })

describe('what is sent to a tool', () => {
  it('is handed on as it is, once it holds what the tool takes', async () => {
    const args = { piece: { tempo: 84, parts: { a: {} } }, from: 'rain@1', count: 2 }
    expect(await call(args)).toEqual(ran(args))
  })

  it('is told all that is wrong with it at once, and the tool is not run', async () => {
    expect(await call({ piece: { tempo: 4 }, from: 3, count: 1.5 })).toEqual({
      text: [
        'echo was not run:',
        '- "piece.tempo": expected ≥ 20, got 4',
        '- "from": expected string, got integer',
        '- "count": expected integer, got number',
      ].join('\n'),
      failed: true,
    })
    expect((await call(undefined)).text).toBe('echo was not run:\n- "from" is required')
  })

  it('with a name it does not know is told of the one that is most like it, or of all', async () => {
    const { text } = await call({
      ...{ from: 'rain', chnage: {}, xylophone: 1, constructor: 1 },
      // Most of its letters are others than those of "count", and nobody slips like that.
      color: 1,
      // These have more around the name, and less of it, than a slip has letters.
      ...{ piece_of_music: {}, ch: {} },
    })
    for (const [sent, meant] of [
      ['chnage', 'change'],
      ['piece_of_music', 'piece'],
      ['ch', 'change'],
    ]) {
      expect(text).toContain(`- "${sent}" is not a known property. Was "${meant}" meant?`)
    }
    const all = 'is not a known property. It takes piece, change, from, count'
    expect(text).toContain(`- "xylophone" ${all}`)
    expect(text).toContain(`- "constructor" ${all}`)
    expect(text).toContain(`- "color" ${all}`)
  })

  it('with a space at an end of a name is shown that it is there', async () => {
    const { text } = await call({ from: 'rain', 'count ': 2 })
    expect(text).toContain('- "count " is not a known property. Was "count" meant?')
  })

  it('with a word that one argument alone takes is told of that one, whatever it was sent as', async () => {
    const labels: HeadlessTool = {
      ...echo(),
      input: {
        type: 'object',
        properties: {
          sound: { type: 'string' },
          family: { type: 'string', enum: ['bass', 'lead', 'pad'] },
          part: { type: 'string', enum: ['lead', 'pad'] },
        },
        additionalProperties: false,
      },
    }
    const said = async (args: JsonObject) =>
      (await callTool(labels, args, HOST)).text.split('\n').slice(1)
    const isNone = '- "kind" is not a known property.'
    expect(await said({ sound: 'take 7', kind: 'bass' })).toEqual([`${isNone} Was "family" meant?`])
    // Two take this one, nothing takes those, and what was sent already is not meant again.
    const others: JsonObject[] = [{ kind: 'lead' }, { kind: 'harp' }, { kind: 3 }]
    for (const args of [...others, { family: 'pad', kind: 'bass' }]) {
      expect(await said(args)).toEqual([`${isNone} It takes sound, family, part`])
    }
  })

  it('with one name it does not know, and without the one it needs, is told of that one', async () => {
    const said = async (sent: JsonObject) => (await call(sent)).text.split('\n').slice(1)
    for (const [sent, meant] of [
      ['sound', 'from'],
      // "count" is a part of it, as "file" is one of "profile".
      ['accounts', 'from'],
      // One slip of the hand is no other name.
      ['chnage', 'change'],
    ]) {
      expect(await said({ [sent]: 'rain' })).toEqual([
        '- "from" is required',
        `- "${sent}" is not a known property. Was "${meant}" meant?`,
      ])
    }
    expect(await said({ accounts: 'rain', from: 'rain' })).toEqual([
      '- "accounts" is not a known property. Was "count" meant?',
    ])
  })

  it('is read where a client sent JSON as a text, all of it or one argument', async () => {
    const args = { piece: { tempo: 84 }, from: 'rain' }
    expect(await call(JSON.stringify(args))).toEqual(ran(args))
    expect(await call({ ...args, piece: '{"tempo": 84}' })).toEqual(ran(args))
    // A text that is wanted as a text stays one.
    expect(await call({ from: '{"tempo": 84}' })).toEqual(ran({ from: '{"tempo": 84}' }))
  })

  it('is read where a number, or a yes or no, was sent in quotes', async () => {
    const plain: HeadlessTool = {
      ...echo(),
      input: {
        type: 'object',
        properties: {
          ...{ limit: { type: 'integer', minimum: 1 }, seconds: { type: 'number' } },
          ...{ check: { type: 'boolean' }, stop: { type: 'boolean' }, from: { type: 'string' } },
        },
      },
    }
    const sent = { limit: '3', seconds: '2.5', check: 'true', stop: 'false', from: '7' }
    expect(await callTool(plain, sent, HOST)).toEqual(
      ran({ limit: 3, seconds: 2.5, check: true, stop: false, from: '7' }),
    )
    // What the quotes hold is held to the same, and a word is no number.
    const { text } = await callTool(plain, { limit: '0', seconds: 'two', check: '1' }, HOST)
    expect(text.split('\n').slice(1)).toEqual([
      '- "limit": expected ≥ 1, got 0',
      '- "seconds": expected number, got string',
      '- "check": expected boolean, got string',
    ])
  })

  it('is read in quotes also where null can be said instead, and is a text where that will do', async () => {
    const labels: HeadlessTool = {
      ...echo(),
      input: {
        type: 'object',
        properties: { tempo: { type: ['number', 'null'] }, note: { type: ['string', 'null'] } },
      },
    }
    expect(await callTool(labels, { tempo: '120', note: '120' }, HOST)).toEqual(
      ran({ tempo: 120, note: '120' }),
    )
    expect(await callTool(labels, { tempo: 'null', note: 'null' }, HOST)).toEqual(
      ran({ tempo: null, note: 'null' }),
    )
  })

  it('is put in its place where a piece, a recipe or a bank was sent by itself, which is told', async () => {
    const bakes: HeadlessTool = {
      ...echo((args, _, { mended = [] }) =>
        Promise.resolve({ text: mended.map(issueLine).join('\n'), data: args }),
      ),
      input: {
        type: 'object',
        properties: {
          bank: { type: 'object' },
          from: { type: 'string' },
          // A bank has a field of this name as well, and there it is a number.
          format: { type: 'string', enum: ['opus', 'wav'] },
          check: { type: 'boolean' },
        },
        additionalProperties: false,
      },
    }
    const bank = { title: 'Harbour', sounds: { knock: { sound: 'knock' } } }
    const said = 'bank: was sent by itself, and was read as {"bank": {…}}'
    for (const [sent, data] of [
      [bank, { bank }],
      [JSON.stringify(bank), { bank }],
      [
        { ...bank, format: 1, check: true },
        { check: true, bank: { ...bank, format: 1 } },
      ],
      [
        { sounds: bank.sounds, format: 'wav' },
        { format: 'wav', bank: { sounds: bank.sounds } },
      ],
    ] as const) {
      expect(await callTool(bakes, sent, HOST)).toEqual({ text: said, data })
    }

    // What is sent beside one, or beside the name of one that was made, is no whole one.
    for (const beside of [{ bank }, { from: 'harbour@2' }]) {
      const { text } = await callTool(bakes, { ...beside, title: 'Harbour' }, HOST)
      expect(text).toContain(
        '- "title" is not a known property. It takes bank, from, format, check',
      )
    }
    // Nor is what has none of its fields, and a tool that makes nothing takes no whole one.
    expect((await callTool(bakes, { tempo: 90 }, HOST)).text).toContain('"tempo" is not a known')
    expect(await callTool(bakes, { bank }, HOST)).toEqual({ text: '', data: { bank } })
  })

  it('is no whole recipe to a tool that takes a sound by its name', async () => {
    const labels: HeadlessTool = {
      ...echo(),
      input: {
        type: 'object',
        properties: { sound: { type: 'string' }, name: { type: 'string' } },
        required: ['sound'],
        additionalProperties: false,
      },
    }
    const { text } = await callTool(labels, { title: 'Rain', layers: {} }, HOST)
    expect(text.split('\n').slice(1)).toEqual([
      '- "sound" is required',
      '- "title" is not a known property. It takes sound, name',
      '- "layers" is not a known property. It takes sound, name',
    ])
  })

  it('has the numbers in a list of texts read as the texts they stand for, and no others', async () => {
    const lists: HeadlessTool = {
      ...echo(),
      input: {
        type: 'object',
        properties: {
          names: { type: 'array', items: { type: 'string' } },
          places: { type: 'array', items: { type: 'integer' } },
          from: { type: 'string' },
        },
      },
    }
    expect(await callTool(lists, { names: [2, 'soft', 1.5], places: [2] }, HOST)).toEqual(
      ran({ names: ['2', 'soft', '1.5'], places: [2] }),
    )
    const { text } = await callTool(lists, { names: [2, true], from: 2, places: ['2'] }, HOST)
    expect(text.split('\n').slice(1)).toEqual([
      '- "names[1]": expected string, got boolean',
      '- "from": expected string, got integer',
      '- "places[0]": expected integer, got string',
    ])
  })

  it('that is no object is told so, and what one looks like', async () => {
    const said = async (sent: unknown) => (await call(sent)).text
    expect(await said([1, 2])).toBe(
      'echo: its arguments are one JSON object, such as {"from": "…"}, and a list of 2 was sent',
    )
    expect(await said('make rain')).toContain('"make rain" was sent')
    expect(await said({ from: 'rain', piece: 'a song' })).toBe(
      'echo was not run:\n- "piece": expected object, got string. Write it as {"tempo": …}',
    )
  })

  it('is told how an object is written where something else stands in its place', async () => {
    const input: JsonSchema = {
      type: 'object',
      properties: {
        change: { type: 'object', description: 'What is different.' },
        cut: {
          ...{ type: 'object', description: 'A stretch of it.' },
          properties: {
            ...{ of: { type: 'string' }, at: { type: 'array' }, to: { type: 'number' } },
            ...{ how: { type: 'object' }, round: { type: 'boolean' } },
          },
        },
        bare: { type: 'object', required: ['name'] },
        cuts: { type: 'array' },
      },
    }
    const said = async (sent: unknown) =>
      (await callTool({ ...echo(), input }, sent, HOST)).text.replace(/^echo[^\n]*\n- /, '')
    const write = 'expected object, got string. Write it as'
    for (const [sent, line] of [
      [{ change: 'louder' }, `"change": ${write} {…}: What is different.`],
      [
        { change: [1] },
        '"change": expected object, got array. Write it as {…}: What is different.',
      ],
      [{ cut: '1' }, `"cut": ${write} {"of": "…", "at": […], "to": …, …}: A stretch of it.`],
      [{ bare: '1' }, `"bare": ${write} {"name": …}`],
      [{ cuts: '1' }, '"cuts": expected array, got string'],
    ]) {
      expect(await said(sent)).toBe(line)
    }
    expect(await said('1')).toBe(
      'echo: its arguments are one JSON object, such as {"change": {…}, "cut": {…}, "bare": {…}, …}, and "1" was sent',
    )
  })
})

describe('the time that a call waits', () => {
  it('goes from when the call came, so what the tool does before is a part of it', async () => {
    vi.useFakeTimers()
    try {
      const host: ToolHost = { ...HOST, making: new Making(1000) }
      const never = () => new Promise<never>(() => undefined)
      const slow = echo(async (_, { making }, run) => {
        await new Promise((resolve) => setTimeout(resolve, 700))
        const outcome = await making.order({ name: 'rain', content: '', make: never }, run)
        return { text: 'howFar' in outcome ? 'is being made' : 'is made' }
      })
      const answers: string[] = []
      const answer = callTool(slow, { from: 'rain' }, host).then(({ text }) => answers.push(text))
      await vi.advanceTimersByTimeAsync(999)
      expect(answers).toEqual([])
      await vi.advanceTimersByTimeAsync(1)
      expect(answers).toEqual(['is being made'])
      await answer
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('what goes wrong in a tool', () => {
  const failing = (error: Error) => echo(() => Promise.reject(error))

  it('is an answer that says so', async () => {
    const said = async (error: Error) => callTool(failing(error), { from: 'rain' }, HOST)
    expect(await said(new Error('the disk is full'))).toEqual({
      text: 'echo failed: the disk is full',
      failed: true,
    })
    expect((await said('no disk' as unknown as Error)).text).toBe('echo failed: no disk')
  })

  it('is told with the name of what was kept before it, which the next call goes on from', async () => {
    const heard: string[] = []
    const late = echo((_, __, { onKept }) => {
      onKept?.('rain@draft')
      return Promise.reject(new Error('the disk is full'))
    })
    const { text } = await callTool(late, { from: 'rain' }, HOST, {
      onKept: (name) => heard.push(name),
    })
    expect(text).toBe('echo failed: the disk is full\nWhat was sent is kept as rain@draft.')
    expect(heard).toEqual(['rain@draft'])
  })

  it('is no answer where the call was ended, since nobody waits for one', async () => {
    const ended = new Error('the person stopped it')
    const call = callTool(failing(ended), { from: 'rain' }, HOST, {
      signal: AbortSignal.abort(ended),
    })
    await expect(call).rejects.toBe(ended)
  })
})
