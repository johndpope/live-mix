// The ride of a drum machine rings at four notes, whatever is played beside it.
// Where those lie outside the key it is a small bell that belongs to nobody, and
// neither the notes nor the levels of a piece show that. It is told of before a
// piece is made, and after that only where it is heard in it.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { bankFinder, checkPiece } from '../piece'
import { outlinePiece, type Remark } from '../report'
import { hiss, recording, STRICT, take } from './piece-support'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

// Whole pieces take their time on a machine that has more to do.
vi.setConfig({ testTimeout: 60_000 })

const RIDE: JsonObject = { ride: 'x.x.x.x.' }

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const drumsIn = (key: string | undefined, more: JsonObject = {}, steps = RIDE): JsonObject => ({
  ...{ title: 'A test', tempo: 120, feel: STRICT, ...(key !== undefined && { key }) },
  parts: { hats: { sound: 'club-kit', ...more } },
  sections: { A: { bars: 2, play: { hats: { steps } } } },
  form: 'A',
})

/** What is said of it before the piece is made. */
async function saidOf(document: JsonObject): Promise<Remark[]> {
  const { piece, issues } = await checkPiece(document, { finder: bankFinder })
  if (!piece) throw new Error(JSON.stringify(issues))
  return outlinePiece(piece).remarks.filter(({ code }) => code === 'drum_off_key')
}

describe('a drum that rings at notes of its own', () => {
  it('is told of once where they lie outside the key, with what has none', async () => {
    expect(await saidOf(drumsIn('C minor'))).toEqual([
      {
        code: 'drum_off_key',
        said: 'the ride of "hats" rings at D7, A7, E8 and G8 in every key, and A7 and E8 lie outside C minor: a part of its own with "sound": "ride-cymbal" has no note',
        parts: ['hats'],
      },
    ])
  })

  it('is moved with the tuning of its kit, and named as the key writes its notes', async () => {
    const [remark] = await saidOf(drumsIn('D major', { params: { tune: 1 } }))
    expect(remark.said).toMatch(
      /rings at D#7, A#7, F8 and G#8 in every key, and D#7, A#7, F8 and G#8 lie/,
    )
    expect(await saidOf(drumsIn('Eb major', { params: { tune: 1 } }))).toEqual([])
    // A preset that is tuned has them where that puts them: a fourth down here.
    const low = await saidOf(drumsIn('A minor', { sound: 'club-low-tuned' }))
    expect(low).toEqual([])
    expect(await saidOf(drumsIn('Ab major', { sound: 'club-low-tuned' }))).toHaveLength(1)
  })

  it.each([
    ['Eb minor', 'D7, A7, E8 and G8 lie'],
    ['E major', 'D7 and G8 lie'],
    ['Bb major', 'E8 lies'],
  ])('is told with each of its notes that lies outside %s', async (key, outside) => {
    const [remark] = await saidOf(drumsIn(key))
    expect(remark.said).toContain(`in every key, and ${outside} outside ${key}: `)
  })

  it('is nothing to tell of where they fit, or where only the weakest of them does not', async () => {
    for (const key of ['C major', 'D major', 'A minor', 'G major', 'A major']) {
      expect(await saidOf(drumsIn(key)), key).toEqual([])
    }
  })

  it('is nothing to tell of where there is no key, no such stroke, or hardly any of it', async () => {
    expect(await saidOf(drumsIn(undefined))).toEqual([])
    expect(await saidOf(drumsIn('C minor', {}, { 'closed hat': 'x.x.' }))).toEqual([])
    expect(await saidOf(drumsIn('C minor', { sound: 'drum-kit' }, { hat: 'x.' }))).toEqual([])
    expect(await saidOf(drumsIn('C minor', { level: -20 }))).toEqual([])
    expect(await saidOf(drumsIn('C minor', { level: -4 }))).toHaveLength(1)
  })

  it('is told of in a finished piece where it is heard, with when, and not where it is covered', async () => {
    const rain = recording(
      'rain',
      { seconds: 5, note: 60, takes: () => Promise.resolve([take(5, hiss(0.2))]) },
      { role: 'pad' },
    )
    const reporter = new Reporter(rain)
    const heard = async (level: number): Promise<Remark[]> => {
      const { report } = await reporter.of({
        ...drumsIn('C minor'),
        parts: { hats: { sound: 'club-kit', level }, rain: { sound: 'rain' } },
        sections: {
          A: { bars: 2, play: { hats: { steps: { ride: 'x...x...' } }, rain: 'C4:8' } },
        },
      })
      return report.remarks.filter(({ code }) => code === 'drum_off_key')
    }
    const [remark, ...more] = await heard(6)
    expect(more).toEqual([])
    expect(remark.said).toMatch(/^the ride of "hats" rings at /)
    expect(remark.at?.[0]).toMatchObject({ bar: 1 })
    expect(await heard(-30)).toEqual([])
  })
})
