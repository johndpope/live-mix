// The report on a sound that is no piece: an effect, or a file from anywhere.

import { describe, expect, it } from 'vitest'

import { type PlanarAudio } from '../../core/render/encode'
import { inline } from '../jobs'
import { type Report, reportSound, reportText } from '../report'
import { hiss, take, tone } from './piece-support'
import { problemsIn } from './report-support'

const reported = async (audio: PlanarAudio, round?: boolean): Promise<Report> =>
  (await reportSound('a sound', { audio, round })).report
const report = (seconds: number, at: (sec: number) => number, round?: boolean) =>
  reported(take(seconds, at), round)
/** A tone that dies away from where it is struck. */
const struck =
  (atSec: number, hz = 330) =>
  (sec: number): number =>
    sec < atSec ? 0 : tone(hz, 0.5)(sec - atSec) * Math.exp(-12 * (sec - atSec))

describe('the report on a sound', () => {
  it('finds nothing wrong where nothing is', async () => {
    const [first, second] = [struck(0), struck(2)]
    for (const at of [first, (sec: number) => first(sec) + second(sec)]) {
      const { problems, remarks, piece } = await report(3, at)
      expect({ problems, remarks, piece }).toEqual({ problems: [], remarks: [], piece: undefined })
    }
  })

  it('gives a short one its peak and its loudest moment, and no loudness', async () => {
    const short = await report(0.2, struck(0))
    expect(short.whole.loudness).toBeNull()
    expect(short.whole.peak).toBeCloseTo(-6.1, 0)
    expect(short.whole.loudest).not.toBeNull()
    const text = reportText(short)
    expect(text).toMatch(/whole: loudest moment -\d+\.\d LUFS, peak -6\.\d dBTP/)
    expect(text).not.toMatch(/null|NaN|undefined|Infinity/)
  })

  it('says what was cut off, at its end and at its peaks', async () => {
    const over = tone(330, 1.5)
    const { problems } = await report(1, (sec) => Math.max(-1, Math.min(1, over(sec))))
    expect(problems.map(({ code }) => code)).toEqual(['clipped', 'cut_ending'])
    expect(problems.every(({ how }) => how !== undefined)).toBe(true)
  })

  it('does not ask one that goes round for an end', async () => {
    expect(problemsIn(await report(1, tone(330, 0.5), true))).toEqual([])
  })

  it('says that one is silent, and then says nothing more about it', async () => {
    const nothing = await report(3, () => 0)
    expect(problemsIn(nothing)).toEqual(['silent'])
    expect(nothing.remarks).toEqual([])
    expect(reportText(nothing)).not.toMatch(/null|NaN|undefined|Infinity/)
  })

  it('remarks on the silence before it and inside it', async () => {
    const [first, second] = [struck(1.5), struck(7.5)]
    const { remarks } = await report(9, (sec) => first(sec) + second(sec))
    expect(remarks.map(({ code }) => code)).toEqual(['silence_before', 'silence_inside'])
    expect(remarks[0].said).toBe('it begins with 1.5 seconds of silence')
    expect(remarks[1].said).toMatch(/^it is silent for 5\.\d seconds from 0:02$/)
  })

  it('does not take the silence around it for silence inside it', async () => {
    const { remarks } = await report(12, struck(4))
    expect(remarks.map(({ code }) => code)).toEqual(['silence_before'])
  })

  it('remarks on a peak that lies between the samples and over full scale', async () => {
    // A quarter of the rate, with every sample halfway to the peak of its wave.
    const { remarks, problems } = await reported({
      sampleRate: 48_000,
      channels: [
        Float32Array.from(
          { length: 48_000 },
          (_, i) =>
            1.3 *
            Math.sin((Math.PI / 2) * i + Math.PI / 4) *
            Math.min(1, i / 4800, (48_000 - i) / 4800),
        ),
      ],
    })
    expect(problems).toEqual([])
    expect(remarks.map(({ code }) => code)).toEqual(['over_full_scale'])
  })

  it('tells how loud it is over time, in twelve stretches at most', async () => {
    const noise = hiss(0.3)
    const { stretches = [] } = await report(24, (sec) => noise() * (sec < 12 ? 1 : 0.1))
    expect(stretches).toHaveLength(12)
    expect(stretches[6].startSec).toBe(12)
    expect((stretches[0].loudness ?? 0) - (stretches[11].loudness ?? 0)).toBeCloseTo(20, 0)
    expect((await report(1.5, noise)).stretches).toEqual([])
  })

  it('is measured by whoever is asked to', async () => {
    const asked: string[] = []
    await reportSound(
      'a sound',
      { audio: take(0.5, struck(0)) },
      {
        workers: {
          width: 1,
          run: (name, input, run) => {
            asked.push(name)
            return inline.run(name, input, run)
          },
        },
      },
    )
    expect(asked).toEqual(['measure'])
  })
})
