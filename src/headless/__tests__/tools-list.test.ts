// The tools as a client gets them: in which order they are listed, that every
// client takes what they ask for, and that all of them together leave a model
// room to work in.

import Ajv2020 from 'ajv/dist/2020'
import { describe, expect, it } from 'vitest'

import { toAnthropicTools, toOpenAiTools } from '../../agent/registry'
import { type JsonObject } from '../../core/json'
import { keepVerdict } from '../tools/keep-verdict'
import { HEADLESS_TOOLS } from '../tools/list'
import { type HeadlessTool } from '../tools/tool'

/** A tool in the two forms in which models are given them. */
function given({ name, description, input }: HeadlessTool) {
  const its = { name, description, parameters: input }
  const tools = [{ ...its, category: 'control', rateLimit: { burst: 1, perMinute: 1 } }] as const
  const [anthropic] = toAnthropicTools(tools)
  const [openAi] = toOpenAiTools(tools)
  return [
    { sent: anthropic, schema: anthropic.input_schema },
    { sent: openAi, schema: openAi.parameters },
  ]
}

/** The calls a description shows. A whole document stands there without the name it is sent under. */
function examplesOf({ name, description }: HeadlessTool): JsonObject[] {
  const shown = description.split('\n').filter((line) => line.startsWith('{'))
  return shown
    .map((line) => JSON.parse(line) as JsonObject)
    .map((each) => ('title' in each ? { [name === 'make_sound' ? 'sound' : 'piece']: each } : each))
}

describe('the list of tools', () => {
  it('begins with how it is done and what there is to make things of, and ends with what a person says', () => {
    expect(HEADLESS_TOOLS.map(({ name }) => name)).toEqual([
      'music_guide',
      'find_sounds',
      'sound_folders',
      'describe_sounds',
      'try_sounds',
      'add_sounds',
      'fetch_sounds',
      'label_sound',
      'make_instrument',
      'make_music',
      'make_sound',
      'rehearse_game_audio',
      'bake_game_audio',
      'measure_audio',
      'make_profile',
      'make_reel',
      'keep_verdict',
    ])
  })

  it.each(HEADLESS_TOOLS.map((tool) => [tool.name, tool] as const))(
    'has %s in a form that every client takes, with examples that are right',
    (_, tool) => {
      for (const { sent, schema } of given(tool)) {
        expect(JSON.stringify(sent).length).toBeLessThan(3500)
        expect(schema).toMatchObject({ type: 'object', additionalProperties: false })
        expect(JSON.stringify(schema)).not.toContain('anyOf')
        const takes = new Ajv2020({ strict: true }).compile(schema)
        for (const example of examplesOf(tool)) expect(takes(example)).toBe(true)
        expect(takes({ nonsense: 1 })).toBe(false)
      }
    },
  )

  it('describes none of them in more than 1500 characters', () => {
    const long = HEADLESS_TOOLS.filter(({ description }) => description.length > 1500)
    expect(long.map(({ name }) => name)).toEqual([])
  })

  it.each(['try_sounds', 'make_profile', 'make_reel', 'keep_verdict'])(
    'has %s in few words: every model is told of it, and few calls are of it',
    (name) => {
      for (const { sent } of HEADLESS_TOOLS.filter((tool) => tool.name === name).flatMap(given)) {
        expect(JSON.stringify(sent).length).toBeLessThan(1500)
      }
    },
  )

  it('says of each thing that keep_verdict takes what it is, by the names that the answers give', () => {
    const { properties = {} } = keepVerdict.input
    const said = Object.fromEntries(
      Object.entries(properties).map(([name, { description = '' }]) => [name, description]),
    )
    expect(Object.keys(said).filter((name) => said[name] === '')).toEqual([])
    for (const name of ['harbour-at-six@2', 'reel-of-harbour-at-six@1', 'trial-of-chords@1']) {
      expect(said.of).toContain(name)
    }
    for (const name of ['liked', 'wrong', 'reject']) expect(said[name]).toContain('in a trial')
  })

  it('says wherever recordings go by their name how those are found that are kept', () => {
    const named = HEADLESS_TOOLS.flatMap(({ name, input }) => {
      const { profile } = input.properties as Record<string, { description: string }>
      return profile ? [[name, profile.description] as const] : []
    })
    expect(named.map(([name]) => name)).toEqual(['make_music', 'measure_audio'])
    for (const [, said] of named) expect(said).toContain('make_profile, which lists them with {}')
  })

  it('leaves a model room: all of them are short together', () => {
    const sent = HEADLESS_TOOLS.flatMap((tool) => given(tool)[0].sent)
    // Two of them are for games alone. What is left over is for one more that is on its way.
    expect(JSON.stringify(sent).length).toBeLessThan(30_000)
  })
})
