// How many pieces of a line begin in the middle of a phrase. Here the phrases
// are made, so that it is known where each begins, and what only looks like it
// is made beside them: pieces that are let in, that go on from each other or
// that are played backwards.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject, type JsonValue } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type PartSound } from '../piece/format'
import { reportText } from '../report'
import { risesIn } from '../report/begun-inside'
import { recording, STRICT, take, tone } from './piece-support'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A phrase of a second and a half every two, and a rest behind it, or something softer than it by a share. */
const sung =
  (rest = 0) =>
  (sec: number): number =>
    tone(440, 0.2)(sec) * (sec % 2 < 1.5 ? 1 : rest)

/** Sixteen seconds of 120 BPM, which are eight bars, in a file that can be longer. */
const eightBars = (id: string, at: (sec: number) => number, seconds = 16): PartSound =>
  recording(
    id,
    {
      ...{ seconds, takes: () => Promise.resolve([take(seconds, at)]) },
      loop: { seconds, beats: 32, tempo: 120, key: null, hits: false },
    },
    { role: 'lead' },
  )

/** One that is there for as long as it takes to make a piece of it. */
function goneAfterwards(): PartSound {
  const sound = eightBars('gone', sung())
  const { plays } = sound
  if (plays.kind !== 'recording') return sound
  let isThere = true
  const takes = (): ReturnType<typeof plays.takes> => {
    if (!isThere) return Promise.reject(new Error('It is not where it was.'))
    isThere = false
    return plays.takes()
  }
  return { ...sound, plays: { ...plays, takes } }
}

const reporter = new Reporter(
  // Three beats of a phrase and one of rest in every bar.
  ...[eightBars('sung', sung()), goneAfterwards(), eightBars('riff', tone(440, 0.2))],
  // The same in a file that rings on for two seconds after its last bar.
  eightBars('ringing', sung(), 18),
  // It is never quiet between the phrases: 9.5 dB softer in the one, and 12 in the other.
  ...[eightBars('close', sung(1 / 3)), eightBars('apart', sung(1 / 4))],
  recording(
    'free',
    { seconds: 16, takes: () => Promise.resolve([take(16, sung())]) },
    { role: 'lead' },
  ),
  recording(
    'floor',
    { seconds: 16, note: 48, takes: () => Promise.resolve([take(16, tone(220, 0.2))]) },
    { role: 'pad' },
  ),
)

const BARS = Array.from({ length: 8 }, (_, n) => n)
/** A beat out of each bar of a take, from one of its beats on, on every other beat of the piece. */
const ofEachBar = (from: number): string =>
  BARS.map((n) => `${4 * n + from}-${4 * n + from + 1}:1 r:1`).join(' ')
const FROM_WITHIN = ofEachBar(1)

/** Four bars of a line that is cut, over one long note. */
const cut = (cuts: JsonValue, line: JsonValue = 'sung', section: JsonObject = {}): JsonObject => ({
  ...{ tempo: 120, feel: STRICT, parts: { line, floor: 'floor' } },
  sections: { A: { bars: 4, play: { line: { cut: cuts }, floor: 'C3:16' }, ...section } },
})

/** How many pieces of the line there are, and how many of them begin inside a phrase. */
const countedIn = async (document: JsonObject): Promise<(number | undefined)[]> => {
  const { parts } = (await reporter.of(document)).report.piece ?? { parts: [] }
  return [parts[0].pieces, parts[0].inside]
}

describe('how much louder a recording gets', () => {
  it('is told between what was before a place and what comes after it', () => {
    const rise = risesIn(take(8, sung()))
    expect(rise(2)).toBeGreaterThan(40)
    expect(rise(2.03)).toBeGreaterThan(40)
    expect(rise(2.5)).toBeCloseTo(0, 0)
    // Three times as strong is 9.5 dB, and four times 12.
    expect(risesIn(take(8, sung(1 / 3)))(2)).toBeCloseTo(9.5, 0)
    expect(risesIn(take(8, sung(1 / 4)))(2)).toBeCloseTo(12, 0)
    // A knock over a tone that goes on is five times as strong, and gone before it could be a phrase.
    const knocked = (sec: number): number => tone(440, 0.1)(sec) * (sec >= 2 && sec < 2.05 ? 5 : 1)
    expect(risesIn(take(8, knocked))(2)).toBeLessThan(6)
  })
})

describe('the pieces of a line that begin inside a phrase', () => {
  it('are counted beside all of its pieces, in the table of the parts', async () => {
    const { report, document } = await reporter.of(cut(FROM_WITHIN))
    expect(report.piece?.parts.map(({ pieces, inside }) => [pieces, inside])).toEqual([
      [8, 8],
      [undefined, undefined],
    ])
    expect(reportText(report)).toMatch(/\| 8 pieces, 8 begin inside a phrase \| /)
    expect((await reporter.of(document)).report).toEqual(report)
  })

  it('are none where each begins with its phrase, by the beats of the piece as well as by seconds', async () => {
    expect(await countedIn(cut(ofEachBar(0)))).toEqual([8, 0])
    expect(await countedIn({ ...cut(ofEachBar(0)), tempo: 100 })).toEqual([8, 0])
    expect(await countedIn(cut(ofEachBar(0), 'ringing'))).toEqual([8, 0])
    const inSeconds = (from: number): string =>
      BARS.map((n) => `${2 * n + from}s-${2 * n + from + 0.5}s r:1`).join(' ')
    expect(await countedIn(cut(inSeconds(0), 'free'))).toEqual([8, 0])
    expect(await countedIn(cut(inSeconds(0.5), 'free'))).toEqual([8, 8])
    // A loop goes round: after its last beat comes its first.
    expect(await countedIn(cut('32-33 r:3 36-37 r:3 37-38 r:7'))).toEqual([3, 1])
  })

  it('are none that begin where it gets louder by 10 dB, or right after the recording does', async () => {
    expect(await countedIn(cut(ofEachBar(0), 'apart'))).toEqual([8, 0])
    expect(await countedIn(cut(ofEachBar(0), 'close'))).toEqual([8, 7])
    // At 120 BPM the first of these begins 75 ms after it, and the second 150.
    expect(await countedIn(cut('0.15-1.15 r:3 0.3-1.3 r:11'))).toEqual([2, 1])
  })

  it('are nearly all of a riff that never rests, so nothing says that this is wrong', async () => {
    const { report } = await reporter.of(cut(ofEachBar(0), 'riff'))
    // One of them is where the recording begins.
    expect(report.piece?.parts[0]).toMatchObject({ pieces: 8, inside: 7 })
    const { problems, remarks } = report
    expect([...problems, ...remarks].flatMap(({ parts = [] }) => parts)).not.toContain('line')
  })

  it('are none of those that go on where the one before them ended', async () => {
    // A take that is cut to the beat: a little more than a beat of it on every beat.
    const goingOn = Array.from({ length: 15 }, (_, n) => {
      const [from, to] = [n, n + 1].map((at) => (1.02 * at).toFixed(2))
      return `${from}-${to}:1`
    })
    expect(await countedIn(cut(`${goingOn.join(' ')} r:1`, 'riff'))).toEqual([15, 0])
    const jumping = [...goingOn].reverse()
    expect(await countedIn(cut(`${jumping.join(' ')} r:1`, 'riff'))).toEqual([15, 14])
    // From 20 ms further on it still does, and from 50 it does not.
    expect(await countedIn(cut('0-2 2.04-3.04 r:1 4-6 6.1-7.1 r:9', 'riff'))).toEqual([4, 2])
    // After a rest it does not go on: it begins again, where it was left.
    const halting = goingOn.slice(0, 8).join(' r:1 ')
    expect(await countedIn(cut(`${halting} r:1`, 'riff'))).toEqual([8, 7])
  })

  it('are none of those that are played backwards: nobody waits for the beginning of one', async () => {
    const backwards = BARS.map((n) => `${4 * n + 2}-${4 * n + 1} r:1`)
    expect(await countedIn(cut(backwards.join(' ')))).toEqual([8, 0])
  })

  it('are none of those that begin with a rest, or are let in', async () => {
    const early = BARS.slice(0, 7).map((n) => `${4 * n + 3.1}-${4 * n + 5.1}`)
    expect(await countedIn(cut(`${early.join(' ')} r:2`))).toEqual([7, 0])
    /** Each of them comes in from so far down over so much of its beat, and goes out behind it. */
    const letIn = (over: number, from = -40): JsonObject => {
      const level = BARS.flatMap((n) => [
        [2 * n, from],
        [2 * n + over, 0],
        [2 * n + 1, 0],
        [2 * n + 1.9, from],
      ])
      return cut(FROM_WITHIN, 'sung', { moves: { 'line.level': level } })
    }
    expect(await countedIn(letIn(0.6))).toEqual([8, 0])
    // In a twentieth of a second it is no click any more, and cut off all the same. So is what is only a little softer at first.
    expect(await countedIn(letIn(0.1))).toEqual([8, 8])
    expect(await countedIn(letIn(0.6, -6))).toEqual([8, 8])
  })

  it('are counted for what leads alone, and for a recording that can be read again', async () => {
    expect(await countedIn(cut(FROM_WITHIN, { sound: 'sung', role: 'voice' }))).toEqual([8, 8])
    expect(await countedIn(cut(FROM_WITHIN, { sound: 'sung', role: 'chords' }))).toEqual([
      8,
      undefined,
    ])
    expect(await countedIn(cut(FROM_WITHIN, 'gone'))).toEqual([8, undefined])
  })
})
