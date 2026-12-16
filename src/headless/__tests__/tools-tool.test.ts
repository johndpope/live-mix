// How a tool is called: what a client sent is held to what the tool takes, and
// whatever goes wrong is an answer that a model can act on.

import { describe, expect, it } from 'vitest'

import { type JsonSchema } from '../../agent/jsonSchema'
import { type JsonObject } from '../../core/json'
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

  it('is read where a client sent JSON as a text, all of it or one argument', async () => {
    const args = { piece: { tempo: 84 }, from: 'rain' }
    expect(await call(JSON.stringify(args))).toEqual(ran(args))
    expect(await call({ ...args, piece: '{"tempo": 84}' })).toEqual(ran(args))
    // A text that is wanted as a text stays one.
    expect(await call({ from: '{"tempo": 84}' })).toEqual(ran({ from: '{"tempo": 84}' }))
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

  it('is no answer where the call was ended, since nobody waits for one', async () => {
    const ended = new Error('the person stopped it')
    const call = callTool(failing(ended), { from: 'rain' }, HOST, {
      signal: AbortSignal.abort(ended),
    })
    await expect(call).rejects.toBe(ended)
  })
})
