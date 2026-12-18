// A tune with next to no overtones. The sounds here are tones with a second and
// a third partial that lie so far under the first, so how far all of them lie
// under it together is counted: two of one height come to 3 dB more than one.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { noteFrequency } from '../../dsp/note-frequency'
import { type PartSound, type RecordedSound } from '../piece/format'
import { type Remark } from '../report'
import { recording, STRICT, take, tone } from './piece-support'
import { type Made, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const C5 = noteFrequency(72)

/** A tone at C5 whose second and third partial each lie so many dB under the first, and with it a tone halfway between the first two. */
const withTwo = (under: number, between = 0, id = `two at -${under}`): PartSound => {
  const waves = [1, 2, 3].map((n) => tone(n * C5, n === 1 ? 0.2 : 0.2 * 10 ** (-under / 20)))
  waves.push(tone(1.5 * C5, between))
  return recording(
    id,
    {
      ...{ seconds: 4, note: 72 },
      takes: () => Promise.resolve([take(4, (sec) => waves.reduce((sum, w) => sum + w(sec), 0))]),
    },
    { role: 'lead' },
  )
}

/** One that is known to be a cymbal, in which a note is heard all the same. */
const asCymbal = (sound: PartSound): PartSound =>
  recording(
    `cymbal ${sound.id}`,
    { ...(sound.plays as RecordedSound), isCymbal: true },
    { role: 'lead' },
  )

const reporter = new Reporter(
  ...[32, 29.5, 20, 6].map((under) => withTwo(under)),
  withTwo(32, 0.05, 'with a breath'),
  asCymbal(withTwo(32)),
)

/** Eight notes from C5 up, a beat each. */
const EIGHT = 'C5:1 D5 E5 F5 | G5 A5 G5 E5'
/** The same an octave further down. */
const LOWER = EIGHT.replaceAll('5', '4')
/** Those, and what lies over them. */
const UP_TO_C6 = `${EIGHT} | C6 B5 A5 G5`

const tune = (part: JsonObject, play: string, bars = 2, more: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, feel: STRICT, mix: { loudness: -24 }, parts: { tune: part } },
  sections: { A: { bars, play: { tune: play } } },
  ...more,
})

/** A tune, and somebody else with overtones who plays something so far from where a pad lies. */
const beside = (level: number, other: string, tuneAt = 0): JsonObject => ({
  ...tune({}, ''),
  parts: {
    tune: { sound: 'two at -32', level: tuneAt },
    other: { sound: 'two at -6', role: 'pad', level },
  },
  sections: { A: { bars: 2, play: { tune: EIGHT, other } } },
})

const saidIn = ({ report }: Made): Remark | undefined =>
  report.remarks.find(({ code }) => code === 'bare_tone')

const saidOf = async (document: JsonObject): Promise<Remark | undefined> =>
  saidIn(await reporter.of(document))

describe('a tune with next to no overtones', () => {
  it('is said from 28 dB on, with how far all of them lie under the first partial', async () => {
    const said = await saidOf(tune({ sound: 'two at -32' }, EIGHT))
    expect(said?.said).toMatch(
      /^"tune" plays 8 notes from C5 up that are nearly plain sines, with all their overtones together 29 dB under the note itself: /,
    )
    expect(said?.parts).toEqual(['tune'])
    expect(await saidOf(tune({ sound: 'two at -29.5' }, EIGHT))).toBeUndefined()
  })

  it('names each phrase that is so, in eight notes from C5 up and three to a phrase', async () => {
    const twice = (notes: string): JsonObject =>
      tune({ sound: 'two at -32' }, `${notes} | r:4 | r:4 | ${notes}`, 4)
    expect((await saidOf(twice('C5:1 D5 E5 F5')))?.at).toMatchObject([
      { seconds: 0, lasts: 2 },
      { seconds: 6, lasts: 2 },
    ])
    expect(await saidOf(twice('C5:1 D5 E5 r'))).toBeUndefined()
    // Eight as well, two and two.
    expect(
      await saidOf(tune({ sound: 'two at -32' }, 'C5:1 D5 r:2 | r:4 | r:4', 12)),
    ).toBeUndefined()
    expect(await saidOf(tune({ sound: 'two at -32' }, LOWER))).toBeUndefined()
  })

  it('looks at each section by itself, where a tune goes on from one into the next', async () => {
    const document = beside(-3, EIGHT)
    const { A } = document.sections as { A: JsonObject }
    const alone = { like: 'A', play: { other: 'off' } }
    const said = await saidOf({ ...document, sections: { A, B: alone }, form: 'A B' })
    expect(said?.said).toMatch(/^"tune" plays 8 notes /)
    expect(said?.at).toMatchObject([{ seconds: 4, lasts: 4 }])
  })

  it('counts what another part adds that strikes the same keys, and nothing of one that strikes others', async () => {
    expect(await saidOf(beside(-3, LOWER))).toBeDefined()
    expect(await saidOf(beside(-3, EIGHT))).toBeUndefined()
    // So far down it adds nothing.
    expect(await saidOf(beside(-40, EIGHT))).toBeDefined()
    // One in four of them has overtones then, and two.
    expect(await saidOf(beside(-3, 'C5:1 r:3 | G5:1 r:3'))).toBeDefined()
    expect(await saidOf(beside(-3, 'C5:1 D5 r:2 | G5:1 A5 r:2'))).toBeUndefined()
  })

  it('is not said of a bell or a cymbal, of what nobody follows, or of a tune far under the rest', async () => {
    for (const role of ['bell', 'pad']) {
      expect(await saidOf(tune({ sound: 'two at -32', role }, EIGHT))).toBeUndefined()
    }
    expect(await saidOf(tune({ sound: 'mallets', role: 'lead' }, EIGHT))).toBeUndefined()
    expect(await saidOf(tune({ sound: 'cymbal two at -32' }, EIGHT))).toBeUndefined()
    // By their roles the tune lies 7 dB over the other.
    expect(await saidOf(beside(7, LOWER, -12))).toBeDefined()
    expect(await saidOf(beside(7, LOWER, -17))).toBeUndefined()
  })

  it.each([
    ['tine-piano', 'Soft suitcase', 'Barking stage'],
    ['flute', 'Soft recorder', 'Concert flute'],
  ])('names a drive and a preset of a %s that both mend it', async (sound, preset, fuller) => {
    const made = await reporter.of(tune({ sound, preset, role: 'lead' }, UP_TO_C6, 3))
    const { said = '' } = saidIn(made) ?? {}
    const effect = JSON.parse(/\{.*\}/.exec(said)?.[0] ?? '{}') as JsonObject
    expect(said).toMatch(`and "preset": "${fuller}" has more of its own`)
    const changes: JsonObject[] = [{ effects: [effect] }, { preset: fuller }]
    for (const change of changes) {
      const mended = await reporter.changed(made.document, { parts: { tune: change } })
      expect(saidIn(mended)).toBeUndefined()
    }
  })

  it('names no drive for notes that sound two at a time, since it makes tones that are in neither', async () => {
    const thirds = '[C5 E5]:1 [D5 F5] [E5 G5] [F5 A5]'
    const said = await saidOf(tune({ sound: 'two at -32' }, thirds, 1))
    expect(said?.said).toMatch(
      / under the note itself: unless that is the point, a "clarinet" has more of its own$/,
    )
  })

  it('names the filter that is closed on them, behind which no other sound has more', async () => {
    const behind = (frequency: number): JsonObject => ({
      effects: [{ device: 'filter', params: { type: 'Low pass', frequency } }],
    })
    const document = tune({ sound: 'two at -20', ...behind(9000) }, EIGHT)
    const { A } = document.sections as { A: JsonObject }
    const closed = { like: 'A', moves: { 'tune.filter.frequency': 400 } }
    const made = await reporter.of({ ...document, sections: { A, B: closed }, form: 'A B' })
    const { said = '', at } = saidIn(made) ?? {}
    expect(at).toMatchObject([{ seconds: 4, lasts: 4 }])
    const [, frequency] =
      /: unless that is the point, open its "filter", which takes them away, to a "frequency" of (\d+) or more$/.exec(
        said,
      ) ?? []
    const open = { sections: { B: { moves: { 'tune.filter.frequency': Number(frequency) } } } }
    expect(saidIn(await reporter.changed(made.document, open))).toBeUndefined()
    // One that is open takes nothing from a tone that has none.
    const plain = await saidOf(tune({ sound: 'two at -32', ...behind(9000) }, EIGHT))
    expect(plain?.said).toContain('"device":"saturator"')
  })

  it('names another instrument that has them for a sound of any other kind', async () => {
    const made = await reporter.of(tune({ sound: 'two at -32' }, UP_TO_C6, 3))
    const [, sound] = /and a "(.+)" has more of its own$/.exec(saidIn(made)?.said ?? '') ?? []
    const mended = await reporter.changed(made.document, { parts: { tune: { sound } } })
    expect(saidIn(mended)).toBeUndefined()
    // Nobody is told to take the preset that a sound has already.
    const soft = { type: 'Wood flute', breath: 0.05, blow: 0.06, vibrato: 0 }
    const flute = { sound: 'flute', preset: 'Concert flute', role: 'lead', params: soft }
    expect((await saidOf(tune(flute, UP_TO_C6, 3)))?.said).toMatch(/and a "clarinet" has more/)
  })

  it('names a clarinet as it comes to one that is blown too softly for any', async () => {
    const soft = { sound: 'clarinet', role: 'lead' }
    const blown = await saidOf(tune({ ...soft, params: { blow: 0.02, breath: 0.1 } }, UP_TO_C6, 3))
    expect(blown?.said).toMatch(/and the "clarinet" without its "params" has more of its own$/)
    expect(await saidOf(tune(soft, UP_TO_C6, 3))).toBeUndefined()
  })

  it('counts what lies at the partials of a note, and nothing that lies between them', async () => {
    expect((await saidOf(tune({ sound: 'with a breath' }, EIGHT)))?.said).toContain(' 29 dB under ')
  })
})
