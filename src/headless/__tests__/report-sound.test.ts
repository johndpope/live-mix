// The report on a sound that is no piece: an effect, or a file from anywhere.

import { describe, expect, it, vi } from 'vitest'

import { type PlanarAudio } from '../../core/render/encode'
import { inline } from '../jobs'
import { OF_A_SOUND, type Report, reportSound, reportText } from '../report'
import { hiss, take, tone } from './piece-support'
import { problemsIn } from './report-support'

vi.setConfig({ testTimeout: 60_000 })

async function reported(audio: PlanarAudio, round?: boolean): Promise<Report> {
  const { report } = await reportSound('a sound', { audio, round })
  // Whoever spoke of a sound is told what a report on one can say, out of this list.
  for (const { code } of [...report.problems, ...report.remarks]) {
    expect(OF_A_SOUND).toContain(code)
  }
  return report
}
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
    expect(text).toMatch(/^a sound: [^\n]*\. 0\.2 s, /)
    expect(text).toMatch(/whole: loudest moment -\d+\.\d LUFS over 50 ms, peak -6\.\d dBTP/)
    expect(text).not.toMatch(/null|NaN|undefined|Infinity/)
  })

  it('tells the length of a very short one', async () => {
    const tick = await report(0.034, struck(0))
    expect(reportText(tick)).toMatch(/^a sound: [^\n]*\. 0\.034 s, /)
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

  it('remarks on an end that comes at once in what lasts, and says what would let it go', async () => {
    /** Heard from one second to another, and let in and out in so many. */
    const heard =
      (from: number, to: number, edge: number) =>
      (sec: number): number =>
        sec < from || sec >= to
          ? 0
          : tone(330, 0.3)(sec) * Math.min(1, (sec - from) / edge, (to - sec) / edge)
    const codes = async (...asked: Parameters<typeof report>): Promise<unknown[]> => {
      const { problems, remarks } = await report(...asked)
      return [...problems, ...remarks].map(({ code }) => code)
    }
    const { remarks } = await report(12, heard(0, 12, 0.02))
    expect(remarks).toEqual([
      {
        code: 'sudden_end',
        said: 'it is gone 0.1 seconds after it was last within 20 dB of the whole, so it stops and does not die away: a longer fade, or the time to ring out, lets it go',
        at: [{ seconds: 10, lasts: 2 }],
      },
    ])
    // One that goes round has no end, and one that is cut off has a problem with it.
    expect(await codes(12, heard(0, 12, 0.02), true)).toEqual([])
    expect(await codes(12, tone(330, 0.3))).toEqual(['cut_ending'])
    // What counts is how long it is heard, and not how long the file is.
    expect(await codes(14, heard(0.9, 10.5, 0.02))).toEqual([])
    expect(await codes(14, heard(0.9, 11.4, 0.02))).toEqual(['sudden_end'])
  })

  it('tells a stop from a fade, whatever shape that has and whatever hisses on', async () => {
    /** What is said of the end of a tone of 12 seconds, let out by what is left of so many of them. */
    const ending = async (
      seconds: number,
      shape: (left: number) => number,
      after: (sec: number) => number = () => 0,
    ) => {
      const { problems, remarks } = await report(14, (sec) => {
        const left = Math.max(0, Math.min(1, (12 - sec) / seconds))
        return tone(330, 0.3)(sec) * shape(left) + after(sec)
      })
      expect(problems).toEqual([])
      return remarks.map(({ code, said, at }) => [code, said.split(' seconds')[0], at])
    }
    const straight = (left: number): number => left
    const halfWave = (left: number): number => (1 - Math.cos(Math.PI * left)) / 2
    const ofEqualPower = (left: number): number => Math.sin((Math.PI * left) / 2)
    const told = (takes: number, seconds = 10): unknown[] => [
      ['sudden_end', `it is gone ${takes}`, [{ seconds, lasts: 2 }]],
    ]
    expect(await ending(4, straight)).toEqual(told(0.4))
    // Half a wave is under all that is heard for its last tenth of a second.
    expect(await ending(2, halfWave)).toEqual(told(0.3, 9.9))
    expect(await ending(5, ofEqualPower)).toEqual(told(0.3))
    const dyingAway: [seconds: number, shape: (left: number) => number][] = [
      [5, straight],
      [8, straight],
      [4, halfWave],
      [5, halfWave],
      [10, ofEqualPower],
    ]
    for (const [seconds, shape] of dyingAway) {
      expect(await ending(seconds, shape)).toEqual([])
    }
    // A tape that hisses on for two seconds is no room that it dies away in.
    const [soft, loud] = [hiss(0.0012), hiss(0.004)]
    expect(await ending(0.02, straight, soft)).toEqual(told(0.1))
    expect(await ending(0.02, straight, loud)).toEqual([])
  })

  it('says that one is silent, and then says nothing more about it', async () => {
    const nothing = await report(3, () => 0)
    expect(problemsIn(nothing)).toEqual(['silent'])
    expect(nothing.remarks).toEqual([])
    expect(reportText(nothing)).not.toMatch(/null|NaN|undefined|Infinity|\n\n\n/)
  })

  it('takes a little noise for silence, also where it begins only after a while', async () => {
    for (const from of [0, 2]) {
      const noise = hiss(0.0002)
      const faint = await report(6, (sec) => (sec < from ? 0 : noise()))
      expect(faint.whole.loudest).toBeGreaterThan(-90)
      expect({ problems: problemsIn(faint), remarks: faint.remarks }).toEqual({
        ...{ problems: ['silent'], remarks: [] },
      })
    }
  })

  it('says of no sound that it is silent for a while where all of it is, however soft it is', async () => {
    const all: string[] = []
    for (let db = -74; db <= -50; db += 2) {
      const { problems, remarks } = await report(5, hiss(10 ** (db / 20)))
      all.push([...problems, ...remarks].map(({ code }) => code).join(' and '))
    }
    expect([...new Set(all)]).toEqual(['silent', 'cut_ending'])
    expect(all).toEqual([...all].sort().reverse())
    // Nor of one with a tick in it, too short and too soft for an ear to hear it.
    const [noise, tick] = [hiss(0.00001), tone(1000, 0.0015)]
    const ticking = await report(5, (sec) => noise() + (sec >= 2 && sec < 2.02 ? tick(sec) : 0))
    expect({ problems: problemsIn(ticking), remarks: ticking.remarks }).toEqual({
      ...{ problems: ['silent'], remarks: [] },
    })
  }, 30_000)

  it('remarks on the silence before it and inside it', async () => {
    const [first, second] = [struck(1.5), struck(7.5)]
    const { remarks } = await report(9, (sec) => first(sec) + second(sec))
    expect(remarks.map(({ code }) => code)).toEqual(['silence_before', 'silence_inside'])
    expect(remarks[0].said).toBe('it begins with 1.5 seconds of silence')
    expect(remarks[1].said).toMatch(/^it is silent for 5\.\d seconds from 0:02$/)
  })

  it('says to the nearest second where the silence inside it begins', async () => {
    // Where a tone is cut, the tenth of a second after it is not silent yet.
    const from = async (until: number): Promise<string | undefined> => {
      const hum = tone(330, 0.3)
      const { remarks } = await report(7, (sec) => (sec < until || sec >= 6 ? hum(sec) : 0))
      return remarks[0].said.split(' from ')[1]
    }
    expect([await from(1.3), await from(1.4)]).toEqual(['0:01', '0:02'])
  })

  it('does not take the silence around it for silence inside it', async () => {
    const { remarks } = await report(12, struck(4))
    expect(remarks.map(({ code }) => code)).toEqual(['silence_before'])
  })

  it('takes the silence at both ends of one that goes round for silence inside it', async () => {
    const heard =
      (from: number, to: number) =>
      (sec: number): number =>
        sec < from || sec >= to ? 0 : tone(330, 0.3)(sec)
    for (const [from, to, said] of [
      [0, 8, 'it is silent for 4 seconds from 0:08'],
      [2, 10, 'it is silent for 4 seconds from 0:10'],
      [4, 12, 'it is silent for 4 seconds from 0:00'],
    ] as const) {
      const { remarks } = await report(12, heard(from, to), true)
      const inside = remarks.filter(({ code }) => code === 'silence_inside')
      expect(inside.map((remark) => remark.said)).toEqual([said])
    }
    // A longer one between two things is the one that is told of.
    const two = (sec: number): number => heard(1, 2)(sec) + heard(8, 11)(sec)
    const { remarks } = await report(12, two, true)
    expect(remarks.at(-1)?.said).toMatch(/^it is silent for (6|5\.9) seconds from 0:02$/)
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
