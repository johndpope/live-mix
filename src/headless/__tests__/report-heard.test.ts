// Whether each part is heard as well as the report says. The report has the
// parts as they were rendered and the finished file. How much of a part its
// spaces give back at each moment, and what an effect makes of the whole, it
// has only worked out. So what it says is set beside each part mixed alone
// with its spaces, and beside the same piece without the effect.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { bandsOf } from '../piece/bands'
import { mixOf } from '../piece/mix'
import { type RenderedPiece } from '../piece/render'
import { gainOf, HOP_SEC } from '../piece/series'
import { type PartReport, type Report } from '../report'
import { clearnessOf, crowdsIn } from '../report/crowd'
import { Masking } from '../report/masking'
import { type PartRows } from '../report/rows'
import { CLEAN_PIECES } from './report-pieces'
import { problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const reporter = new Reporter()

const partOf = ({ piece }: Report, name: string): PartReport => {
  const part = piece?.parts.find((each) => each.name === name)
  if (!part) throw new Error(`no part is named ${name}`)
  return part
}

/** How well a part is heard, by what each part of the piece comes to when it is mixed alone. */
async function trulyHeard(
  { prepared, parts, gainDb, audio }: RenderedPiece,
  name: string,
): Promise<number> {
  const file = bandsOf(audio)
  const gain = gainOf(gainDb)
  const rows: PartRows[] = []
  for (const each of parts) {
    const only = parts.map((other) => (other === each ? each : { ...other, sounds: [] }))
    const mix = await mixOf(prepared, only, { sliceMs: 0 })
    const channels = mix.channels.map((channel) => channel.map((x) => x * gain))
    const bands = new Float32Array(file.length)
    bands.set(bandsOf({ ...mix, channels }).subarray(0, file.length))
    // What its spaces give back of it is in there already.
    rows.push({ part: each, bands, wet: new Float32Array(file.length) } as unknown as PartRows)
  }
  const rowAt = (sec: number): number => Math.round(sec / HOP_SEC)
  const places = prepared.timeline.places.map((place) => ({
    ...{ place, from: rowAt(place.startSec), to: rowAt(place.endSec) },
  }))
  return clearnessOf(
    crowdsIn(new Masking(rows, file), places),
    parts.findIndex(({ part }) => part.name === name),
  )
}

/** A bell that is struck a few times under a choir and a flute, and is sent to a space. */
const bellIn = (space: string | JsonObject, send: number): JsonObject => ({
  ...{ tempo: 60, key: 'D minor' },
  parts: {
    voice: { sound: 'choir', role: 'pad' },
    line: { sound: 'flute', role: 'lead' },
    low: 'string-bass',
    bell: { sound: 'mallets', role: 'bell', send: { space: send } },
  },
  spaces: { space },
  sections: {
    A: {
      ...{ bars: 4, chords: 'Dm | Bb | F | C' },
      play: {
        ...{ voice: { follow: 'chords' }, low: { follow: 'bass' } },
        ...{ line: 'A4:3 F4:1 | D4:4 | C5:2 A4:2 | G4:4', bell: 'D5:1 r:3 | r:4 | F5:1 r:3 | r:4' },
      },
    },
    B: {
      ...{ like: 'A', chords: 'Gm | Dm | Bb | C' },
      play: { line: 'Bb4:4 | A4:4 | F4:3 G4:1 | E4:4', bell: 'G5:1 r:3 | r:4 | r:4 | r:4' },
    },
  },
  form: 'A B',
})
/** Chords that are struck anew. Strings that hold on under the next one cover the bass a little more, and all the more under a compressor. */
const STRUCK: JsonObject = {
  sections: { A: { play: { strings: { follow: 'chords', hold: 1 } } } },
}
/** Gives back what it is sent every 1.4 seconds. */
const ECHO = { device: 'tape-echo', preset: 'Long dark trail' }

describe('how well a part is heard', () => {
  it.each([
    ['at once', 'hall-reverb'],
    ['for a long time', { device: 'bloom-reverb' }],
    ['late', ECHO],
  ])('is said as it is where a space gives back much of it %s', async (_, space) => {
    const { rendered, report } = await reporter.of(bellIn(space, 6))
    const off = partOf(report, 'bell').heard - (await trulyHeard(rendered, 'bell'))
    expect(Math.abs(off)).toBeLessThan(0.5)
  })

  it('is the more the more of it a slow echo gives back, and it is never told of as hidden', async () => {
    const heard: number[] = []
    for (const send of [-12, -3, 3]) {
      const { report } = await reporter.of(bellIn(ECHO, send))
      expect(problemsIn(report)).toEqual([])
      heard.push(partOf(report, 'bell').heard)
    }
    const [least, more, most] = heard
    expect(more).toBeGreaterThanOrEqual(least)
    expect(most).toBeGreaterThan(more)
  })

  it.each<[string, JsonObject[]]>([
    ['turns all of it up', [{ device: 'utility', params: { gainDb: 9 } }]],
    ['holds it together', [{ device: 'compressor' }, { device: 'tape' }]],
  ])('is what it was where an effect over the whole %s', async (_, effects) => {
    // So soft that its limiter has nothing to hold back.
    const soft = { ...STRUCK, mix: { loudness: -18 } }
    const as = await reporter.changed(CLEAN_PIECES.waltz, soft)
    const behind = await reporter.changed(as.document, { mix: { effects } })
    expect(problemsIn(behind.report)).toEqual([])
    for (const { name, heard, loudness } of as.report.piece?.parts ?? []) {
      const part = partOf(behind.report, name)
      expect(Math.abs(part.heard - heard), name).toBeLessThan(0.5)
      expect(Math.abs((part.loudness ?? 0) - (loudness ?? 0)), name).toBeLessThan(1.5)
    }
  })

  it.each<[string, JsonObject]>([
    ['takes hold of a moment and plays it on', { device: 'glitch', preset: 'Stuck' }],
    ['lets it through in pulses', { device: 'pulses', preset: 'Hard chop' }],
    ['lets it fall and leaves nothing else', { device: 'falling', preset: 'Falls alone' }],
    ['spreads it out into a cloud', { device: 'stretch', preset: 'Cloud alone' }],
  ])('is said about as it is where an effect over the whole %s', async (_, effect) => {
    const { rendered, report } = await reporter.of({
      ...CLEAN_PIECES.waltz,
      mix: { effects: [effect] },
    })
    // Next to nothing comes back of a short noise. What does of the piece is all that is heard.
    expect(problemsIn(report)).toEqual([])
    for (const { name, heard } of report.piece?.parts ?? []) {
      expect(Math.abs(heard - (await trulyHeard(rendered, name))), name).toBeLessThan(0.8)
    }
  })

  it.each<[string, string | JsonObject]>([
    ['a reverb', 'plate-reverb'],
    ['an echo', ECHO],
  ])(
    'is told of as not heard where all there is in its place is what %s over the whole gives back of others',
    async (_, effect) => {
      const { parts, ...bedroom } = CLEAN_PIECES.bedroom
      const { report } = await reporter.of({
        ...bedroom,
        parts: { ...(parts as JsonObject), dust: { sound: 'shortwave', level: -36 } },
        mix: { effects: [effect] },
      })
      expect(problemsIn(report)).toEqual(['silent_part dust'])
      expect(partOf(report, 'dust').heard).toBeLessThan(1)
    },
  )

  // At the end how far off it is at most. The less the last step holds a piece down the more of that is
  // left in the file: where it holds nothing these are 1.0 dB off and 0.74.
  it.each<[string, string, string[], JsonObject, number]>([
    [
      'lift what it plays',
      'four',
      ['bass', 'chords'],
      { device: 'parametric-eq', params: { band1Freq: 300, band1Gain: 12 } },
      0.9,
    ],
    [
      'take most of it away',
      'waltz',
      ['tune', 'bass'],
      { device: 'filter', params: { type: 'Low pass', frequency: 250 } },
      0.8,
    ],
  ])('is said as it is where the effects of its group %s', async (_, piece, names, effect, by) => {
    const { document } = await reporter.of(CLEAN_PIECES[piece])
    const { rendered, report } = await reporter.changed(document, {
      parts: Object.fromEntries(names.map((name) => [name, { group: 'both' }])),
      groups: { both: { effects: [effect] } },
    })
    for (const name of names) {
      const off = partOf(report, name).heard - (await trulyHeard(rendered, name))
      expect(Math.abs(off), name).toBeLessThan(by)
    }
  })
})
