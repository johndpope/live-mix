// The tone check in the report of a piece that was rendered: what is planted
// in it is told, and the change that its report names puts it right. The
// sounds are made here, a few seconds each.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { type PartSound } from '../piece/format'
import { type Problem, type Report } from '../report'
import { TONE_CODES } from '../report/harmony-groups'
import { type MadeTone, soundOf } from './harmony-support'
import { recording, STRICT } from './piece-support'
import { type Made, Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 40_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

const RATE = 48_000
const sound = (tones: readonly MadeTone[], beats: number): PlanarAudio => ({
  channels: soundOf(tones, { beats, rate: RATE }),
  sampleRate: RATE,
})

/** A loop of two bars at 120 BPM. */
const loopOf = (id: string, tones: readonly MadeTone[]): PartSound =>
  recording(
    id,
    {
      seconds: 4,
      loop: { seconds: 4, tempo: 120, beats: 8, key: null, hits: true },
      takes: () => Promise.resolve([sound(tones, 8)]),
    },
    { role: 'lead' },
  )

/** Tones that are held for as long as they are wanted. */
const heldOf = (id: string, notes: readonly number[]): PartSound =>
  recording(
    id,
    {
      seconds: 8,
      loop: 'bed',
      takes: () =>
        Promise.resolve([
          sound(
            notes.map((note) => [note, 0, 16, { gain: 0.06 }]),
            16,
          ),
        ]),
    },
    { role: 'pad' },
  )

const reporter = new Reporter(
  heldOf('chord', [62, 65, 69]),
  // D, F, A and F over two bars, and a line whose F is a third of a half step flat.
  loopOf('line', [
    [62, 0, 2],
    [65, 2, 2],
    [69, 4, 2],
    [65, 6, 2],
  ]),
  loopOf('sour line', [
    [62, 0, 1],
    [64.65, 1, 1],
    [69, 2, 1],
    [62, 3, 1],
    [64.65, 4, 1],
    [69, 5, 1],
    [62, 6, 2],
  ]),
)

const HELD: JsonObject = {
  ...{ feel: STRICT, tempo: 120, key: 'D minor' },
  parts: { line: { sound: 'line' }, chord: { sound: 'chord' } },
  sections: {
    A: { bars: 4, chords: 'Dm | Dm | Dm | Dm', play: { line: 'hold', chord: { hold: true } } },
  },
}
const playing = (line: JsonObject | string, sounds = 'line'): JsonObject => ({
  ...HELD,
  parts: { line: { sound: sounds }, chord: { sound: 'chord' } },
  sections: {
    A: { bars: 4, chords: 'Dm | Dm | Dm | Dm', play: { line, chord: { hold: true } } },
  },
})

const ofTones = ({ problems }: Report): Problem[] =>
  problems.filter(({ code }) => TONE_CODES.some((each) => each === code))
const named = (report: Report): string[] =>
  ofTones(report).map(({ code, parts = [] }) => `${code} ${parts[0]}`)
/** What is wrong with the tones once the change that the first problem names is made. */
const answered = async (made: Made): Promise<string[]> =>
  named(await reporter.answered(made, ofTones(made.report)[0]))

describe('a piece whose tones are right', () => {
  it('has nothing wrong with them, and a row of how often each note is heard', async () => {
    const { report } = await reporter.of(HELD)
    expect(named(report)).toEqual([])
    const { twelve = [] } = report.piece ?? {}
    expect(twelve).toHaveLength(12)
    // The chord is held all along: D, F and A sound all the time, and nothing else does.
    expect([2, 5, 9].map((note) => twelve[note]).every((percent) => percent > 90)).toBe(true)
    expect(twelve.filter((percent) => percent > 0)).toHaveLength(3)
  })
})

describe('a recording that was moved to the wrong height', () => {
  it('is told where it rubs, and fits again once it is moved as the report says', async () => {
    const made = await reporter.of(playing({ cut: '0-8', semitones: 1 }))
    const [problem] = ofTones(made.report)
    expect(named(made.report)).toEqual(['clash line'])
    expect(problem.said).toMatch(/^"line" rubs with "chord": /)
    expect(problem.said).toMatch(/, a half step apart, for 2 beats in A, bar \d, beat [13] /)
    // Four tones in each of two rounds, of which the worst are told.
    expect(problem.measured).toBe(8)
    expect(problem.at).toHaveLength(3)
    expect(problem.try).toEqual({
      sections: { A: { play: { line: { cut: '0-8', semitones: 0 } } } },
    })
    expect(await answered(made)).toEqual([])
  })

  it('and lies a third of a half step beside the rest is tuned', async () => {
    const made = await reporter.of(playing({ cut: '0-8', semitones: 0.3 }))
    expect(named(made.report)).toEqual(['out_of_tune line'])
    const [{ said, measured }] = ofTones(made.report)
    expect(said).toMatch(/^"line" is (29|30|31) cents sharp of the others as a whole/)
    expect(Math.abs((measured ?? 0) - 30)).toBeLessThanOrEqual(2)
    expect(await answered(made)).toEqual([])
  })
})

describe('a recording with one tone that is off', () => {
  it('is told by that tone, which is cut out and tuned by itself', async () => {
    const made = await reporter.of(playing('hold', 'sour line'))
    expect(named(made.report)).toEqual(['out_of_tune line'])
    expect(ofTones(made.report)[0].said).toMatch(
      /^F4 in "line" is 3[3-7] cents flat each of the 4 times it comes/,
    )
    expect(await answered(made)).toEqual([])
  })
})

describe('a low note that a hall gives back over the next chord', () => {
  it('is told by how far it stands over the new one, and is gone once less of it is sent there', async () => {
    const pad = 'Eb3:3.8 r:0.2 | r:4 | Eb3:3.8 r:0.2 | r:4'
    const made = await reporter.of({
      ...{ feel: STRICT, tempo: 120, key: 'D minor' },
      spaces: { hall: { device: 'hall-reverb', params: { lowDecay: 6, midDecay: 6 } } },
      parts: {
        pad: { sound: 'organ', role: 'pad', send: { hall: 6 } },
        bass: { sound: 'string-bass', level: -10 },
      },
      sections: {
        A: {
          bars: 4,
          chords: 'Eb | Dm | Eb | Dm',
          play: { pad, bass: 'r:4 | D3:4 | r:4 | D3:4' },
        },
      },
    })
    const [problem] = ofTones(made.report)
    expect(named(made.report)).toEqual(['chord_rings_on pad'])
    expect(problem.said).toMatch(
      /^what the room gives back of "pad" rings on over the change to Dm in A, bar [24], beat 1 \(0:0[26]\): Eb3 stands (\d\.\d) dB over the D3 of "bass" 0\.2 s after it, and so at 1 more change$/,
    )
    const over = Number(/stands (\d\.\d) dB/.exec(problem.said)?.[1])
    // Three decibels further down than it takes to bring it level with the new one.
    const { parts } = problem.try as { parts: { pad: { send: { hall: number } } } }
    expect(6 - parts.pad.send.hall).toBeCloseTo(over + 3, 0)
    expect(await answered(made)).toEqual([])
  })

  it('is told as the part itself where that holds it as long, and is gone with a shorter release', async () => {
    const ofChoir = async (choir: JsonObject): Promise<Report> => {
      const { report } = await reporter.of({
        ...{ tempo: 96, key: 'C minor', spaces: { room: 'plate-reverb' } },
        parts: { line: { sound: 'choir', send: { room: -10 }, ...choir } },
        sections: {
          A: {
            bars: 4,
            chords: 'Fm | C | Fm | C',
            play: { line: 'Ab3:3.5 .:0.5 | G3:3.5 .:0.5 | Ab3:3.5 .:0.5 | G3:3.5 .:0.5' },
          },
        },
        form: 'A A',
      })
      return report
    }
    const [problem] = ofTones(await ofChoir({}))
    expect(problem.said).toMatch(
      /^"line" rings on over the change to C in A, bar \d, beat 1 \(0:\d\d\): its Ab3 stands \d\.\d dB over the G3 of "line" 0\.2 s after it/,
    )
    // Less of it in the room would take nothing away.
    expect(problem.try).toBeUndefined()
    expect(problem.how).toBe('End its notes before the chord changes, or give it a shorter release')
    expect(ofTones(await ofChoir({ params: { release: 0.3 } }))).toEqual([])
  })
})
