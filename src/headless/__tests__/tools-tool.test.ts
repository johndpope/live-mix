// How a tool is called: what a client sent is held to what the tool takes, and
// whatever goes wrong is an answer that a model can act on.

import { describe, expect, it } from 'vitest'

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

  it('that is no object is told so', async () => {
    const said = async (sent: unknown) => (await call(sent)).text
    expect(await said([1, 2])).toBe(
      'echo: its arguments are one JSON object, and a list of 2 was sent',
    )
    expect(await said('make rain')).toContain('"make rain" was sent')
    expect(await said({ from: 'rain', piece: 'a song' })).toContain('"piece"')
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
