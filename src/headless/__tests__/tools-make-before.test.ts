// What the tool that makes music says of the notes of a piece before any of it
// is rendered: where it is only checked, and while it is made.

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { inline, type Workers } from '../jobs'
import { type ToolHost } from '../tools/host'
import { makeMusic } from '../tools/make-music'
import { callTool, type ToolAnswer, type ToolRun } from '../tools/tool'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'

vi.setConfig({ testTimeout: 60_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** The jobs that were done, by name, since the test began. */
let jobs: string[]
let host: ToolHost

const counting: Workers = {
  width: 1,
  run: (name, input, run) => {
    jobs.push(name)
    return inline.run(name, input, run)
  },
}

beforeEach(() => {
  jobs = []
  host = hostOf({ workers: counting })
})

const call = (args: JsonObject, run: ToolRun = {}): Promise<ToolAnswer> =>
  callTool(makeMusic, args, host, run)

/** Two bars of a chord, under a voice that comes in on the second. */
const twoBars = (voice: string): JsonObject => ({
  ...{ title: 'Two bars', tempo: 240, key: 'D minor' },
  parts: { keys: { sound: 'tine-piano' }, voice: { sound: 'flute' } },
  sections: {
    A: {
      ...{ bars: 2, chords: 'Dm | Dm' },
      play: { keys: '[D4 F4 A4]:4 | [D4 F4 A4]:4', voice: `r:4 | ${voice}:4` },
    },
  },
})

describe('a piece that is only checked', () => {
  it('is told first which of its notes do not go together, and what would fit', async () => {
    const { text, failed } = await call({ piece: twoBars('Eb4'), check: true })
    expect(failed).toBeUndefined()
    const lines = text.split('\n')
    expect(lines.slice(0, 7)).toEqual([
      'It can be made, but not all of its notes go together. It was only checked, and nothing was made.',
      '',
      expect.stringMatching(
        /^1\. clash: "voice" rubs with "keys": Eb4 beside D4, a half step apart, for \d(\.\d)? beats in A, bar 2, beat 1 \(0:01\)$/,
      ),
      '   Write D4 or F4 for Eb4 in A, bar 2, beat 1',
      '',
      expect.stringMatching(
        /^That is what its notes say before it is rendered: all of them are written\./,
      ),
      '',
    ])
    expect(lines[7]).toMatch(/^Two bars: 2\.0 s, 2 bars, 240 BPM, D minor/)

    const play = { voice: 'r:4 | F4:4' }
    const right = { from: 'two-bars@draft', change: { sections: { A: { play } } }, check: true }
    const mended = (await call(right)).text.split('\n')
    expect(mended.slice(0, 3)).toEqual([
      'Nothing is wrong with it. It was only checked, and nothing was made.',
      '',
      expect.stringMatching(
        /^Its notes go together, as far as that can be told before it is rendered: all of them are written\./,
      ),
    ])
  })

  it('is told of two notes that are close and likely meant so beside what is worth a look', async () => {
    const piece = {
      ...{ title: 'Held through', tempo: 120, key: 'C major' },
      parts: {
        keys: { sound: 'organ', role: 'chords' },
        lead: { sound: 'organ', role: 'lead' },
      },
      sections: {
        A: {
          ...{ bars: 4, chords: 'C | G | G | C' },
          play: {
            keys: '[C4 E4 G4]:4 | [D4 G4 B4]:4 | [D4 G4 B4]:4 | [C4 E4 G4]:4',
            lead: 'C5:4 | C5:4 | C5:4 | C5:4',
          },
        },
      },
    }
    const { text } = await call({ piece, check: true })
    expect(text).toMatch(/^Nothing is wrong with it\./)
    expect(text).toMatch(
      /\n- close tones that are likely meant: B4 of "keys" beside C5 of "lead", a half step apart, as one of them is held through the chords, /,
    )
  })

  it('has none of its parts made, and what was found out is not asked for again', async () => {
    const done = (): string[] => jobs.splice(0).sort()
    await call({ piece: twoBars('F4'), check: true })
    // Some keys of both instruments are struck for the sheet, and two of each once more to be heard as a part is.
    expect(done().filter((job) => job !== 'strike')).toEqual([
      ...['stretch', 'stretch', 'tones', 'tones'],
    ])
    await call({ from: 'two-bars@draft', check: true })
    expect(done()).toEqual([])
    // Both parts are made only now.
    await call({ from: 'two-bars@draft' })
    expect(done()).toEqual(['measure', 'stretch', 'stretch', 'tones', 'tones'])
  })

  it('is told of nothing where none of its parts has a pitch', async () => {
    const play = { kit: { steps: { kick: 'x...x...', hat: '..x...x.' } } }
    const piece = { title: 'Drums', parts: { kit: 'drum-kit' }, sections: { A: { bars: 1, play } } }
    const { text } = await call({ piece, check: true })
    expect(text).toMatch(/^Nothing is wrong with it\./)
    expect(text).not.toContain('rendered')
  })
})

describe('a piece that is being made', () => {
  const saidOf = async (piece: JsonObject): Promise<string[]> => {
    const said = new Set<string>()
    await call({ piece }, { onProgress: (_, each) => said.add(each) })
    return [...said]
  }

  it('says with how far it is that its notes do not go together, so that it can be ended', async () => {
    const said = await saidOf(twoBars('Eb4'))
    expect(said.map((each) => each.split('. ')[0])).toEqual([
      ...['1 of 2 parts are made', 'mixing', 'measuring', 'drawing'],
    ])
    for (const each of said) {
      expect(each).toMatch(
        /^[^.]+\. Not all of its notes go together: "voice" rubs with "keys": Eb4 beside D4, .+ \(0:01\)\. Write D4 or F4 for Eb4 in A, bar 2, beat 1$/,
      )
    }
  })

  it('says nothing of them where they do', async () => {
    expect(await saidOf(twoBars('F4'))).toEqual([
      ...['1 of 2 parts are made', 'mixing', 'measuring', 'drawing'],
    ])
  })
})
