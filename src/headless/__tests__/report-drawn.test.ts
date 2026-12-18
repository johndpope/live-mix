// The picture that goes with a report: what of a piece is drawn, and when.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { inline, type Workers } from '../jobs'
import { reportPiece, reportSound } from '../report'
import { drawnOf } from '../report/drawn'
import { type PictureOf } from '../report/picture'
import { recording, STRICT, take, tone } from './piece-support'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 30_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const SILENT = take(8, () => 0)
const loop = { tempo: 120, beats: 8, seconds: 4, hits: true }
const reporter = new Reporter(
  recording('break', { seconds: 4, loop, takes: () => Promise.resolve([take(4, () => 0)]) }),
  recording('rain', { seconds: 8, loop: 'bed', takes: () => Promise.resolve([SILENT]) }),
  recording('horn', { seconds: 8, note: 57, takes: () => Promise.resolve([SILENT]) }),
)
const NO_BANDS = new Float32Array()

/** What would be drawn of a piece that is written like this. */
const drawn = async (document: JsonObject): Promise<PictureOf> => {
  const { rendered } = await reporter.of({ tempo: 120, feel: STRICT, ...document })
  return drawnOf(rendered, NO_BANDS)
}
/** One part that plays this, and nothing else. */
const playing = (play: string | JsonObject, more: JsonObject = {}): JsonObject => ({
  parts: { keys: { sound: 'mallets' } },
  sections: { A: { bars: 2, play: { keys: play } } },
  ...more,
})
const notesOf = ({ lanes }: PictureOf, lane = 0): number[][] =>
  lanes[lane].notes.map(({ atSec, durSec, note }) =>
    [atSec, durSec, note].map((value) => Math.round(value * 1000) / 1000),
  )

describe('what is drawn of a piece', () => {
  it('is each of its sections, where it lies and where its bars begin', async () => {
    const { title, sections } = await drawn({
      ...playing('C4:4 | E4:4'),
      title: 'Two rooms',
      sections: {
        A: { bars: 2, play: { keys: 'C4:4 | E4:4' } },
        B: { bars: 2, tempo: [120, 60], play: { keys: 'C4:4' } },
      },
      form: 'A B A',
    })
    expect(title).toBe('Two rooms')
    expect(sections.map(({ name, bar, bars }) => [name, bar, bars])).toEqual([
      ['A', 1, 2],
      ['B', 3, 2],
      ['A', 5, 2],
    ])
    // From 120 to 60 over 8 beats: the first four take 8 ln(4/3) seconds, and all of them 8 ln 2.
    const again = 4 + 8 * Math.log(2)
    const bars = [
      [0, 2],
      [4, 4 + 8 * Math.log(4 / 3)],
      [again, again + 2],
    ]
    sections.forEach(({ barsSec = [] }, i) => {
      expect(barsSec).toHaveLength(2)
      barsSec.forEach((sec, n) => expect(sec).toBeCloseTo(bars[i][n], 9))
    })
    expect(sections.map(({ startSec, endSec }) => [startSec, endSec])).toEqual([
      [0, 4],
      [4, sections[2].startSec],
      [expect.closeTo(again, 9), expect.closeTo(again + 4, 9)],
    ])
  })

  it('is every note of each part, struck and held, with the drums of a kit by their names', async () => {
    const piece = await drawn({
      parts: { keys: { sound: 'mallets' }, pad: { sound: 'ember' }, kit: { sound: 'drum-kit' } },
      sections: {
        A: {
          bars: 2,
          play: {
            keys: 'C4:1 r:3 | [E4 G4]:2 r:2',
            pad: { hold: 'D3' },
            kit: { steps: { kick: 'x...............' } },
          },
        },
      },
    })
    expect(piece.lanes.map(({ name }) => name)).toEqual(['keys', 'pad', 'kit'])
    expect(notesOf(piece)).toEqual([
      [0, 0.5, 60],
      [2, 1, 64],
      [2, 1, 67],
    ])
    expect(notesOf(piece, 1)).toEqual([[0, 4, 50]])
    expect(piece.lanes[1].notes[0].gain).toBeGreaterThan(0)
    const [, , { drums, notes }] = piece.lanes
    expect(notes.map(({ note }) => note)).toEqual(Array(2).fill(drums?.get('kick')))
    expect(piece.lanes[0].drums).toBeUndefined()
  })

  it('is every piece of a recording that is cut, by how it is written and from its start up', async () => {
    const cut = await drawn({
      parts: { a: 'break', b: 'horn' },
      sections: {
        A: { bars: 2, play: { a: '4-8:1 6-4 r:1 | 0-2 4-6', b: ['1.25s-2s', 'A3:1 r:7'] } },
        B: { bars: 2, play: { a: { hold: true }, b: { cut: '0s-1/3s', at: 4 } } },
      },
      form: 'A B',
    })
    const rows = cut.lanes.map(({ pieces }) => [...(pieces?.keys() ?? [])])
    expect(rows).toEqual([
      ['held', '0-2', '4-6', '4-8', '6-4'],
      ['A3', '0s-0.33s', '1.25s-2s'],
    ])
    expect(notesOf(cut)).toEqual([
      [0, 0.5, 3],
      [0.5, 1, 4],
      [2, 1, 1],
      [3, 1, 2],
      [4, 4, 0],
    ])
    expect(cut.lanes[1].drums).toBeUndefined()
  })

  it('has a recording with no note under what is done with it, and one that has a note under that', async () => {
    const whole = await drawn({
      parts: { a: 'rain', b: 'break', c: 'horn' },
      sections: { A: { bars: 2, play: { a: { hold: true }, b: { steps: 'x...' }, c: 'A3:8' } } },
    })
    const [rain, knocks, horn] = whole.lanes.map(({ pieces }) => pieces && [...pieces])
    expect(rain).toEqual([['held', 0]])
    expect(knocks).toEqual([['whole', 0]])
    expect(horn).toBeUndefined()
    expect(whole.lanes[2].notes.map(({ note }) => note)).toEqual([57])
  })

  it('names its notes as its key does', async () => {
    const flats = async (more: JsonObject): Promise<boolean | undefined> =>
      (await drawn(playing('C4:4', more))).flats
    expect(await flats({ key: 'D minor' })).toBe(true)
    expect(await flats({ key: 'E minor' })).toBe(false)
    expect(await flats({})).toBe(false)
  })

  it('has what sounds past the end of a piece that loops over its start as well', async () => {
    // Half as long again as it is written: a beat past the end.
    const long = { notes: 'r:4 | r:2 A3:2', hold: 1.5 }
    const around = await drawn(playing(long, { loop: true }))
    expect(notesOf(around)).toEqual([
      [3, 1.5, 57],
      [-1, 1.5, 57],
    ])
    // One that ends has no start to come round to.
    expect(notesOf(await drawn(playing(long)))).toHaveLength(1)
  })

  it('has a drum only where it is struck, however long it rings', async () => {
    const kit = await drawn({
      parts: { kit: { sound: 'drum-kit' } },
      sections: { A: { bars: 1, play: { kit: { steps: { kick: '........x.......' } } } } },
      loop: true,
    })
    expect(kit.lanes[0].notes.map(({ atSec }) => atSec)).toEqual([1])
  })
})

describe('the picture', () => {
  /** Whether these are the bytes of a PNG file. */
  const isPicture = (file: Uint8Array): boolean =>
    String.fromCharCode(...file.subarray(1, 4)) === 'PNG'

  it('goes with the report on a piece, and is drawn from what was measured for that', async () => {
    const { rendered, document } = await reporter.of(playing('C4:4 | E4:4'))
    const asked: string[] = []
    const workers: Workers = {
      width: 1,
      run: (name, input, run) => {
        asked.push(name)
        return inline.run(name, input, run)
      },
    }
    const { picture } = await reportPiece(rendered, document, { workers })
    expect(isPicture(await picture())).toBe(true)
    expect(asked).toEqual(['measure', 'tones'])
  })

  it('goes with the report on a sound that is no piece', async () => {
    const { picture } = await reportSound('A tone', { audio: take(1, tone(440, 0.3)) })
    expect(isPicture(await picture())).toBe(true)
  })
})
