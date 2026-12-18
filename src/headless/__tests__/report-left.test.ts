// What is left of a piece between the strokes of its kick and on a small speaker.
// The sounds are plain tones, so how strong each is anywhere is known, and some
// that begin together are in step: three of them are 9.5 dB more than one.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type PartSound } from '../piece/format'
import { type Role } from '../piece/roles'
import { type PieceReport, type Report, reportText } from '../report'
import { leftLines } from '../report/left-words'
import { recording, STRICT, take, tone } from './piece-support'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A sound that is as long as it is held, whatever key is struck. */
const held = (id: string, role: Role, at: (sec: number) => number): PartSound =>
  recording(id, { seconds: 8, note: 36, takes: () => Promise.resolve([take(8, at)]) }, { role })

const [low, high] = [tone(60, 0.2), tone(1000, 0.2)]

/** A knock of a tenth of a second at 60 Hz. */
const thud = (id: string, gain: number): PartSound => {
  const at = (sec: number): number => tone(60, gain)(sec) * Math.sin(Math.PI * sec * 10)
  return recording(
    id,
    { seconds: 0.1, takes: () => Promise.resolve([take(0.1, at)]) },
    { role: 'kick' },
  )
}

const reporter = new Reporter(
  held('low', 'bass', low),
  held('low and high', 'bass', (sec) => low(sec) + high(sec)),
  held('high', 'pad', high),
  held('tick', 'percussion', tone(9000, 0.2)),
  ...[thud('thud', 0.5), thud('soft thud', 0.2)],
)

const KICK = { steps: 'x...x...x...x...'.repeat(3) }

/** Three bars of a kick, six seconds, with a bass that is held under it. */
const floor = (more: JsonObject = {}, play: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, feel: STRICT, mix: { loudness: -24 } },
  parts: { kick: 'thud', bass: 'low' },
  sections: { A: { bars: 3, play: { kick: KICK, bass: 'C2:12', ...play } } },
  ...more,
})

const of = async (document: JsonObject): Promise<Report & { piece: PieceReport }> => {
  const { piece, ...report } = (await reporter.of(document)).report
  if (!piece) throw new Error('it is no piece')
  return { ...report, piece }
}

const kickOf = async (document: JsonObject): Promise<number | undefined> =>
  (await of(document)).piece.kickOver

describe('a kick beside what lies between its strokes', () => {
  it('stands further over it by as much as it is turned up, or the others down, or their group', async () => {
    const alone = (await kickOf(floor())) ?? NaN
    const parts = { kick: 'thud', bass: 'low' }
    // How loud its recording is says nothing of that.
    expect(await kickOf(floor({ parts: { ...parts, kick: 'soft thud' } }))).toBeCloseTo(alone, 0)
    const louder: JsonObject[] = [
      { parts: { ...parts, kick: { sound: 'thud', level: 5 } } },
      { parts: { ...parts, bass: { sound: 'low', level: -5 } } },
      {
        parts: { ...parts, bass: { sound: 'low', group: 'lows' } },
        groups: { lows: { level: -5 } },
      },
    ]
    for (const more of louder) expect(await kickOf(floor(more))).toBeCloseTo(alone + 5, 0)
    // A bass that steps back under the kick is not back at its place by the next one, a beat later.
    const duck = { by: 'kick', down: 12, back: 2 }
    const back = await kickOf(floor({ parts: { ...parts, bass: { sound: 'low', duck } } }))
    expect(back).toBeGreaterThan(alone + 2)
  })

  it('is told of the kick in a kit, whose other drums are no strokes of it', async () => {
    const parts = { kick: { sound: 'club-kit', role: 'drums' }, bass: 'low' }
    const kit = (steps: JsonObject): Promise<number | undefined> =>
      kickOf(floor({ parts }, { kick: { steps } }))
    const alone = (await kit({ kick: KICK.steps })) ?? NaN
    const hats = { 'closed hat': 'xx'.repeat(24) }
    expect(await kit({ kick: KICK.steps, ...hats })).toBeCloseTo(alone, 0)
    expect(await kit({ snare: KICK.steps, ...hats })).toBeUndefined()
  })

  it('is measured before a chain over the whole', async () => {
    const chain = { effects: [{ device: 'compressor', params: { threshold: -40, ratio: 8 } }] }
    const pressed = await of(floor({ mix: { loudness: -24, ...chain } }))
    expect(pressed.piece.kickOver).toBe(await kickOf(floor()))
    expect(reportText(pressed)).toContain(
      `\nkick over what plays between its strokes, from 30 to 120 Hz and before the finish: `,
    )
  })

  it.each<[string, JsonObject]>([
    ['there is none', { kick: 'off' }],
    ['nothing else is down there', { bass: 'off' }],
    [
      'it strikes no more than eight times',
      { kick: { steps: `${'x...x...x.......'.repeat(2)}x...x...........` } },
    ],
    ['the others rest between its strokes', { bass: `${'C2:0.25 r:0.75 '.repeat(12)}` }],
  ])('is not told where %s', async (_, play) => {
    expect(await kickOf(floor({}, play))).toBeUndefined()
  })
})

describe('what a small speaker leaves', () => {
  it('is what a bass has over 250 Hz, and who plays its line higher', async () => {
    const line = (sound: string, keys: string): Promise<Report & { piece: PieceReport }> =>
      of(
        floor(
          { parts: { kick: 'thud', bass: sound, keys: { sound: 'high', role: 'chords' } } },
          { bass: 'C2:3 F2 G2 C2', keys },
        ),
      )
    const parts = async (sound: string, keys: string): Promise<unknown> =>
      (await line(sound, keys)).piece.parts.map(({ low, higher }) => [low, higher])
    const none = [undefined, undefined]
    expect(await parts('low and high', 'C3:3 F4 r r')).toEqual([none, [50, ['keys']], none])
    expect(await parts('low', 'C3:3 r r r')).toEqual([none, [100, undefined], none])
    expect(reportText(await line('low', 'C2:3 F2 G2 C2'))).toContain(
      'on a small speaker: 100% of "bass" is lost, with nobody who plays its line higher\n',
    )
    expect(reportText(await line('low', 'C3:3 F4 r r'))).not.toContain('on a small speaker')
    // Two of them are told in one sentence.
    const two = { parts: { kick: 'thud', bass: 'low', under: { sound: 'low', role: 'drone' } } }
    expect(reportText(await of(floor(two, { under: 'C2:12' })))).toContain(
      'on a small speaker: 100% of "bass" and 100% of "under" are lost, with nobody who plays their lines higher\n',
    )
  })

  it('is how strong a section is over 200 Hz beside the loudest', async () => {
    const pads = { one: 'high', two: 'high', three: 'high' }
    const report = await of({
      ...floor({ parts: { bass: 'low', ...pads }, form: 'A B C' }),
      sections: {
        A: { bars: 1, play: { bass: 'C2:4' } },
        B: { bars: 1, play: { one: 'C4:4' } },
        C: { bars: 1, play: { one: 'C4:4', two: 'C4:4', three: 'C4:4' } },
      },
    })
    const [first, ...others] = report.piece.sections.map(({ small }) => small)
    expect(first).toBeLessThan(-20)
    expect(others[0]).toBeCloseTo(-9.5, 0)
    expect(others[1]).toBeCloseTo(0, 0)
    // What is only soft is as soft on any speaker, and is not lost.
    expect(reportText(report)).toMatch(
      /\non a small speaker: A loses \d\d dB more than the others and 100% of "bass" is lost, with nobody who plays its line higher\n/,
    )
  })

  it('is all of a section that is only high, as one of hats is', async () => {
    const ticks = { tick: { sound: 'tick', role: 'percussion' }, one: 'high' }
    const report = await of({
      ...floor({ parts: ticks, form: 'A B' }),
      sections: {
        A: { bars: 1, play: { tick: 'C2:4' } },
        B: { bars: 1, play: { tick: 'C2:4', one: 'C4:4' } },
      },
    })
    expect(reportText(report)).not.toContain('on a small speaker')
  })
})

describe('the figures of a section that is played more than once', () => {
  it('are told once, by the time at which it is most', async () => {
    const { piece } = await of(floor())
    const [first] = piece.sections
    const sections = [7, 12, 8].map((deep) => ({ ...first, hole: { deep, bar: 1, beat: 1 } }))
    expect(leftLines({ ...piece, sections })).toContain(
      'between the strokes of the chords 250 to 2500 Hz falls, in dB: A 12',
    )
  })
})
