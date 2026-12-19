// A part that is there for others to step back for, and is turned down so far
// that nobody is meant to hear it, has not gone missing: neither that it is
// not heard nor that it is hidden is a fault of the piece.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { hum, LEAD, tones } from './report-claims'
import { problemsIn, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const reporter = new Reporter(hum('mid', 1000, 'lead'), hum('high', 6300, 'pad'))

/** What a report tells of `cue` in a piece with these parts, as a problem or as nearly one. */
async function toldOfCue(parts: JsonObject, more: JsonObject = {}): Promise<string[]> {
  const { report } = await reporter.of(tones(parts, more))
  const all = [...problemsIn(report), ...problemsIn({ problems: report.close ?? [] })]
  return all.filter((each) => each.endsWith(' cue'))
}

const FOR_THE_CUE = { duck: { by: 'cue', down: 8, back: 0.5 } }
/** A tune that steps back for the cue, and the cue. */
const beside = (cue: JsonObject): JsonObject => ({
  ...{ lead: { ...LEAD.lead, ...FOR_THE_CUE }, cue: { sound: 'high', ...cue } },
})

describe('a part that others step back for', () => {
  it('is not told of where it is turned down by 30 dB or more', async () => {
    expect(await toldOfCue(beside({ level: -30 }))).toEqual([])
    expect(await toldOfCue(beside({ level: -40 }))).toEqual([])
  })

  it('is told of where it is turned down by less, or was left where its role puts it', async () => {
    expect(await toldOfCue(beside({ level: -29 }))).toEqual(['silent_part cue'])
    expect(await toldOfCue(beside({ role: 'texture', level: -20 }))).toEqual(['silent_part cue'])
  })

  it('is told of where it has more to play than what others step back for', async () => {
    const told = (duck: JsonValue, steps: JsonObject): Promise<string[]> =>
      toldOfCue(
        { lead: { ...LEAD.lead, duck }, cue: { sound: 'club-kit', level: -40 } },
        { sections: { A: { bars: 2, play: { lead: 'C4:8', cue: { steps } } } } },
      )
    const kick = { kick: 'x...' }
    const both = { ...kick, snare: '....x...' }
    expect(await told('cue', kick)).toEqual([])
    // Nobody hears the snare of a whole kit, which nobody steps back for by itself.
    expect(await told('cue', both)).toEqual(['silent_part cue'])
    expect(await told('cue.kick', both)).toEqual(['silent_part cue'])
    expect(await told(['cue.kick', 'cue.snare'], both)).toEqual([])
  })

  it('is told of where nobody steps back for it', async () => {
    expect(await toldOfCue({ ...LEAD, cue: { sound: 'high', level: -40 } })).toEqual([
      'silent_part cue',
    ])
  })

  it('is turned down with its group as well', async () => {
    const parts = beside({ level: -10, group: 'cues' })
    const groups = { cues: { level: -20 } }
    expect(await toldOfCue(parts, { groups })).toEqual([])
    expect(await toldOfCue(parts, { groups: { cues: { level: -19 } } })).toEqual([
      'silent_part cue',
    ])
  })

  it('is not told of as hidden either', async () => {
    // Both lie in one band, and the one that covers it is 13 dB louder in a piece that is soft all over.
    const cue = { sound: 'mid', level: -30 }
    const cover = { sound: 'mid', level: -17 }
    const beside = { sections: { A: { bars: 2, play: { cue: 'C#4:8', cover: 'C4:8' } } } }
    expect(await toldOfCue({ cue, cover }, beside)).toEqual(['hidden_part cue'])
    expect(await toldOfCue({ cue, cover: { ...cover, ...FOR_THE_CUE } }, beside)).toEqual([])
  })
})
