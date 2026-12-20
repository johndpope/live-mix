// A piece that is one of the guide's own examples. It is made as it was sent, and the
// answer says whose notes they are, so nobody is handed them as a piece of their own.

import { readdirSync, readFileSync } from 'node:fs'

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { GUIDE_PAGES } from '../tools/guide/pages.gen'
import { ofTheGuide } from '../tools/guide-example'
import { makeMusic } from '../tools/make-music'
import { callTool } from '../tools/tool'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const examplesOf = (topic: string): JsonObject[] => {
  const { text = '' } = GUIDE_PAGES.find((page) => page.topic === topic) ?? {}
  return [...text.matchAll(/```json piece\n([^]*?)```/g)].map(
    ([, json]) => JSON.parse(json) as JsonObject,
  )
}

type Sections = Record<string, { readonly play: Record<string, string> }>

/** The example with other notes for some of its parts, each line of them another one. */
const withOwn = (example: JsonObject, parts: readonly string[]): JsonObject => {
  const own = (line: string, place: number): string =>
    line.replace(/[A-G][b#]?\d/g, () => `${'CDEFGAB'[place % 7]}${2 + (place % 4)}`)
  const sections = Object.entries(example.sections as unknown as Sections)
  return {
    ...example,
    sections: Object.fromEntries(
      sections.map(([name, section], place) => [
        name,
        {
          ...section,
          play: Object.fromEntries(
            Object.entries(section.play).map(([part, line]) => [
              part,
              parts.includes(part) ? own(line, place) : line,
            ]),
          ),
        },
      ]),
    ),
  }
}

describe('an example of the guide that is sent as a piece', () => {
  const [example] = examplesOf('composing')

  it('is made as it was sent, and is told as what it is', async () => {
    const [tunnel] = examplesOf('game-music')
    const sent = { ...tunnel, title: 'Rain on the ferry' }
    const { text, failed } = await callTool(makeMusic, { piece: sent, check: true }, hostOf())
    expect(failed).not.toBe(true)
    expect(text).toContain(
      '\n1. sections: They play the notes of the example in music_guide "game-music", which shows only how a piece is written.\n   Write a tune, chords and sections in place of these for whoever asked, or tell them where this one is from.\n',
    )
    expect(text).toContain('its notes are those of an example')
  })

  it('is told for the tune with other chords, and not for the chords with another tune', () => {
    expect(ofTheGuide(withOwn(example, ['hands', 'low']))).toHaveLength(1)
    expect(ofTheGuide(withOwn(example, ['one', 'two']))).toEqual([])
  })

  it('is told of one that has two lines of notes in all, by both of them', () => {
    const [hands] = examplesOf('performing')
    const played = Object.values(hands.sections as unknown as Sections).flatMap(({ play }) =>
      Object.values(play).flat(),
    )
    expect(played).toHaveLength(2)
    expect(ofTheGuide(hands)).toHaveLength(1)
    // One of the two can be anybody's, as four chords are.
    for (const line of played) {
      expect(ofTheGuide({ sections: { A: { bars: 4, play: { keys: line } } } })).toEqual([])
    }
  })

  it('is told where the notes are written with other spaces', () => {
    const spaced = JSON.stringify(example).replaceAll(' | ', '  |  ')
    expect(ofTheGuide(JSON.parse(spaced) as JsonObject)).toHaveLength(1)
  })

  it('is not told of a piece with two lines of it among its own', () => {
    const { sections } = example as unknown as { sections: Sections }
    const { one, two } = sections.both.play
    const its = { A: { bars: 6, play: { one, two, own: 'A3:1 B3:.5 C4:.5 E4:2 | D4:4' } } }
    expect(ofTheGuide({ sections: its })).toEqual([])
  })

  it('is told of the one in the description of the tool by its one tune, whatever stands beside it', () => {
    const [shown = ''] = /^\{"title".*$/m.exec(makeMusic.description) ?? []
    const its = JSON.parse(shown) as { sections: { A: { play: { keys: string } } } }
    const { keys } = its.sections.A.play
    const beside = ['A2:4 | C3:4 | E3:4 | G3:4', 'E5:2 D5:2 | C5:2 B4:2 | A4:4 | r:4']
    const own = { bow: beside[0], pipe: beside[1] }
    for (const play of [{ keys }, { keys, ...own }]) {
      const [{ said }] = ofTheGuide({ sections: { storm: { bars: 4, play } } })
      expect(said).toMatch(
        /^sections: They play the notes of the example in the description of make_music, which shows/,
      )
    }
    expect(ofTheGuide({ sections: { storm: { bars: 4, play: own } } })).toEqual([])
  })

  it('is nothing that another example or a piece that comes with the package is told to be', () => {
    const folder = new URL('../../../examples/pieces/', import.meta.url)
    const pieces = readdirSync(folder).map(
      (file) => JSON.parse(readFileSync(new URL(file, folder), 'utf8')) as JsonObject,
    )
    expect(pieces.length).toBeGreaterThan(0)
    const pages = GUIDE_PAGES.flatMap(({ topic }) => examplesOf(topic))
    const told = [...pages, ...pieces].flatMap((page) => ofTheGuide(page).map(({ said }) => said))
    expect(told.filter((said) => said.includes('the description of'))).toEqual([])
  })
})
