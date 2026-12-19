// A setting of names that moves. Nothing lies between two names, so it flips
// halfway from one to the next, however the beat of the next was meant. What is
// told of it is held against where it really flips, in the course that is worked
// out for it and in what is rendered, and what is told to write against the beat
// that was written.

import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { applyChange } from '../change'
import { issueLine } from '../issues'
import { checkPiece } from '../piece/check'
import { coursesOf, valueAt } from '../piece/lanes'
import { renderPiece } from '../piece/render'
import { STOCK_DEVICES } from '../piece/sounds'
import { Timeline } from '../piece/timeline'
import { finderOf, recording, STRICT, take, tone } from './piece-support'
import { readAssetsFromSource } from './support'

/** One part with a filter, for 16 beats. */
const PIECE: JsonObject = {
  title: 'Switching',
  tempo: 120,
  parts: { keys: { sound: 'dusk', effects: ['auto-filter'] } },
  sections: { A: { bars: 4, play: { keys: 'C4:16' } } },
}
const NAMES = ['Lowpass', 'Highpass', 'Bandpass']

const inA = (value: JsonValue): JsonObject => ({
  sections: { A: { moves: { 'keys.auto-filter.type': value } } },
})
const overAll = (value: JsonValue): JsonObject => ({
  parts: { keys: { moves: { 'auto-filter.type': value } } },
})

const checked = (...changes: readonly JsonObject[]): ReturnType<typeof checkPiece> =>
  checkPiece(changes.reduce<JsonValue>((all, each) => applyChange(all, each), PIECE))
const told = async (...changes: readonly JsonObject[]): Promise<string[]> =>
  (await checked(...changes)).issues.map((issue) => `${issue.kind}: ${issueLine(issue)}`)

/** Each name that the filter is set to after its first, with the beat it comes on. */
async function flips(...changes: readonly JsonObject[]): Promise<string[]> {
  const { piece, issues } = await checked(...changes)
  if (!piece) throw new Error(issues.map(issueLine).join('\n'))
  const timeline = new Timeline(piece.form, piece.loop)
  const [course] = coursesOf(piece, timeline, STOCK_DEVICES)
  // The device takes the nearest whole number. It is looked at a hundred times a beat.
  const names = Array.from({ length: 100 * timeline.beats }, (_, index) => {
    return NAMES[Math.round(valueAt(course, timeline.secondsAt(index / 100)))]
  })
  return names.flatMap((name, index) =>
    index > 0 && name !== names[index - 1] ? [`${name} at ${Math.round(index / 10) / 10}`] : [],
  )
}

const AT = 'mended: sections.A.moves.keys.auto-filter.type'
const HALFWAY = 'of the section, halfway from one name to the next'

describe('a setting of names that goes from one beat to another', () => {
  it('is told where it flips, and how it comes on the beat that was written', async () => {
    const written = [
      [0, 'Lowpass'],
      [8, 'Highpass'],
    ]
    expect(await flips(inA(written))).toEqual(['Highpass at 4'])
    expect(await told(inA(written))).toEqual([
      `${AT}: changes to Highpass at beat 4 ${HALFWAY}. For beat 8 write [[8, "Lowpass"], [8, "Highpass"]]`,
    ])
    const twice = [
      [8, 'Lowpass'],
      [8, 'Highpass'],
    ]
    expect(await flips(inA(twice))).toEqual(['Highpass at 8'])
    expect(await told(inA(twice))).toEqual([])
  })

  it('has no beat that was missed where none is written, and is told how to say one', async () => {
    expect(await flips(inA(['Lowpass', 'Highpass']))).toEqual(['Highpass at 8'])
    expect(await told(inA(['Lowpass', 'Highpass']))).toEqual([
      `${AT}: changes to Highpass at beat 8 ${HALFWAY}. For another beat write that one twice, as in [[8, "Lowpass"], [8, "Highpass"]]`,
    ])
  })

  it('has a whole beat of the section in what it shows, wherever it flips', async () => {
    // The last of them flips after 13.33 beats of 16, and the other after 0.5 of 1.
    const [line] = await told(inA(['Lowpass', 'Notch']))
    expect(line).toContain('and to Notch at beat 13.33 of the section')
    expect(line).toContain('as in [[13, "Lowpass"], [13, "Notch"]]')
  })

  it('goes through the names between two that are farther apart', async () => {
    const written = [
      [0, 'Lowpass'],
      [8, 'Bandpass'],
    ]
    expect(await flips(inA(written))).toEqual(['Highpass at 2', 'Bandpass at 6'])
    expect(await told(inA(written))).toEqual([
      `${AT}: changes to Highpass at beat 2 and to Bandpass at beat 6 ${HALFWAY}. For beat 8 write [[8, "Lowpass"], [8, "Bandpass"]]`,
    ])
    const back = [
      [0, 'Bandpass'],
      [8, 'Lowpass'],
    ]
    expect(await flips(inA(back))).toEqual(['Highpass at 2', 'Lowpass at 6'])
    expect((await told(inA(back)))[0]).toContain('to Highpass at beat 2 and to Lowpass at beat 6')
  })

  it('is told of steps where it goes on to a third', async () => {
    const written = [
      [0, 'Lowpass'],
      [8, 'Highpass'],
      [12, 'Lowpass'],
    ]
    expect(await flips(inA(written))).toEqual(['Highpass at 4', 'Lowpass at 10'])
    const steps = { values: written, curve: 'steps' }
    expect(await told(inA(written))).toEqual([
      `${AT}: changes to Highpass at beat 4 and to Lowpass at beat 10 ${HALFWAY}. Each stands until the beat of the next with {"values": [[0, "Lowpass"], [8, "Highpass"], [12, "Lowpass"]], "curve": "steps"}`,
    ])
    expect(await flips(inA(steps))).toEqual(['Highpass at 8', 'Lowpass at 12'])
    expect(await told(inA(steps))).toEqual([])
  })

  it('is told how often where that is more than three times, and the first', async () => {
    const often = ['Lowpass', 'Highpass', 'Lowpass', 'Highpass']
    expect((await told(inA(often)))[0]).toMatch(
      /changes to Highpass at .*, to Lowpass at .* and to/,
    )
    expect(await told(inA([...often, 'Lowpass']))).toEqual([
      `${AT}: changes 4 times, first to Highpass at beat 2 ${HALFWAY}. Each stands until the next with {"values": ["Lowpass", "Highpass", "Lowpass", …], "curve": "steps"}`,
    ])
  })

  it('is told where a curve has it halfway', async () => {
    const written = [
      [0, 'Lowpass', 'ease-in'],
      [8, 'Highpass'],
    ]
    expect(await flips(inA(written))).toEqual(['Highpass at 5.6'])
    expect((await told(inA(written)))[0]).toMatch(/changes to Highpass at beat 5\.6\d* of/)
  })

  it('is about there where the tempo is another at the end', async () => {
    const written = [
      [0, 'Lowpass'],
      [16, 'Highpass'],
    ]
    const slower = { sections: { A: { tempo: [120, 60] } } }
    expect((await told(inA(written), slower))[0]).toContain('to Highpass at about beat 8 of')
  })

  it('is silent where every name comes on its beat, or none comes', async () => {
    for (const value of [
      'Highpass',
      ['Highpass', 'Highpass'],
      [
        [0, 'Lowpass'],
        [8, 'Lowpass'],
        [8, 'Highpass'],
        [12, 'Highpass'],
      ],
      [
        [0, 'Lowpass', 'steps'],
        [8, 'Highpass'],
      ],
    ]) {
      expect(await told(inA(value))).toEqual([])
    }
  })
})

describe('steps of a setting of names', () => {
  it('give each as long as any other where no beats are written', async () => {
    const thirds = { sections: { A: { bars: 3, play: { keys: 'C4:12' } } } }
    const steps = { values: NAMES, curve: 'steps' }
    expect(await flips(inA(steps), thirds)).toEqual(['Highpass at 4', 'Bandpass at 8'])
    expect(await told(inA(steps), thirds)).toEqual([])
  })

  it('go over the whole piece as well, and what goes there without them is told by its own beats', async () => {
    const written = [
      [0, 'Lowpass'],
      [24, 'Highpass'],
    ]
    const twice = { form: 'A A' }
    expect(await flips(overAll(written), twice)).toEqual(['Highpass at 12'])
    expect(await told(overAll(written), twice)).toEqual([
      'mended: parts.keys.moves.auto-filter.type: changes to Highpass at beat 12 of the piece, halfway from one name to the next. For beat 24 write [[24, "Lowpass"], [24, "Highpass"]]',
    ])
    const steps = { values: written, curve: 'steps' }
    expect(await flips(overAll(steps), twice)).toEqual(['Highpass at 24'])
    expect(await told(overAll(steps), twice)).toEqual([])
  })
})

describe('what is rendered', () => {
  beforeAll(readAssetsFromSource)
  afterAll(() => setAssetReader(undefined))

  const [low, high] = [tone(110, 0.4), tone(6000, 0.1)]
  /** A low tone and a high one. A low pass at 1000 Hz leaves the one of them, and a high pass the other. */
  const BOTH = recording('two tones', {
    seconds: 12,
    takes: () => Promise.resolve([take(12, (sec) => low(sec) + high(sec))]),
  })
  const LINES = /changes? /
  const TWICE = [
    [8, 'Lowpass'],
    [8, 'Highpass'],
  ]

  /** What is said of the type of an effect that moves in A, and which of the two is heard on each of these beats. */
  async function heard(
    effect: string,
    value: JsonValue,
    beats: readonly number[],
    { form = 'A' }: { readonly form?: string } = {},
  ): Promise<{ said: string[]; tones: string[] }> {
    const params = { [effect === 'filter' ? 'frequency' : 'cutoffHz']: 1000 }
    const play = { keys: { hold: true } }
    const { piece, issues } = await checkPiece(
      {
        ...{ title: 'Two tones', tempo: 120, feel: STRICT, form },
        parts: { keys: { sound: 'two tones', effects: [{ device: effect, params }] } },
        sections: {
          A: { bars: 4, play, moves: { [`keys.${effect}.type`]: value } },
          B: { bars: 1, play },
        },
      },
      { finder: finderOf(BOTH) },
    )
    if (!piece) throw new Error(issues.map(issueLine).join('\n'))
    const { audio } = await renderPiece(piece, { sliceMs: 0 })
    const tones = beats.map((beat) => {
      const [from, frames] = [beat / 2, 0.1].map((sec) => Math.round(sec * audio.sampleRate))
      const samples = [...audio.channels[0].subarray(from, from + frames)]
      // The low one crosses the middle 22 times in a tenth of a second, and the high one 1,200 times.
      const crossed = samples.filter((sample, n) => n > 0 && sample > 0 !== samples[n - 1] > 0)
      return crossed.length > 300 ? 'high' : 'low'
    })
    return { said: issues.map(issueLine).filter((line) => LINES.test(line)), tones }
  }

  it('flips on the beat that is told, and on the one that was written as is told', async () => {
    const written = [
      [0, 'Lowpass'],
      [8, 'Highpass'],
    ]
    const { said, tones } = await heard('auto-filter', written, [0.5, 3.7, 4.1, 15])
    expect(said[0]).toContain('changes to Highpass at beat 4')
    expect(tones).toEqual(['low', 'low', 'high', 'high'])
    const twice = await heard('auto-filter', TWICE, [0.5, 7.7, 8.1, 15])
    expect(twice).toEqual({ said: [], tones: ['low', 'low', 'high', 'high'] })
  })

  it('has one type of the plain filter from start to end, which is told, with the effect that has another', async () => {
    const { said, tones } = await heard('filter', TWICE, [0.5, 7.7, 8.1, 15])
    expect(tones).toEqual(['high', 'high', 'high', 'high'])
    expect(said).toEqual([
      'sections.A.moves.keys.filter.type: does not change on a beat: "filter" has one type from the start to the end, the one that it comes to last. The type of "auto-filter" does, as in [[8, "Lowpass"], [8, "Highpass"]]',
    ])
    // After the section it goes back to where it stands without a move, and that is the last of it then.
    const after = await heard('filter', 'High pass', [0.5, 15, 17], { form: 'A B' })
    expect(after.tones).toEqual(['low', 'low', 'low'])
    expect(after.said).toEqual(said)
  })

  it('is said of no plain filter that is told the type it has', async () => {
    expect((await heard('filter', ['Low pass', 'Low pass'], [0.5])).said).toEqual([])
  })
})
