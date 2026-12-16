// What a person is asked about a sound, and which seconds of it they hear for
// that. "Yes" has to agree with the report wherever it is asked, or the answers
// say the opposite of what was heard.

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { FAULTS } from '../faults'
import { issueLine } from '../issues'
import { type BlindReel, blindReel, type Unspoilt } from '../listening/blind-reel'
import { type ReelTruth } from '../listening/kept'
import { besideSounds, excerpt, lineUp } from '../listening/line-up'
import { type Claim, questionOf } from '../listening/questions'
import { type Choice, choose, cutOut, type Source } from '../listening/reel'
import { readPitch } from '../music'
import { checkPiece } from '../piece/check'
import { HeldRenders } from '../piece/held'
import { renderPiece } from '../piece/render'
import { Timeline } from '../piece/timeline'
import {
  type Close,
  type Moment,
  type Problem,
  type ProblemCode,
  PROBLEMS,
  type Remark,
  type RemarkCode,
  REMARKS,
  type Report,
  reportEverywhere,
} from '../report'
import { REPORT_FORMAT } from '../report/types'
import { finderOf, pieceOf, recording, STRICT, take, tone } from './piece-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

type Code = ProblemCode | RemarkCode

/** A report of three minutes that says this and nothing else. */
const reportOf = (said: Partial<Report> = {}): Report => ({
  ...{ format: REPORT_FORMAT, title: 'A test', problems: [], remarks: [], close: [] },
  whole: {
    ...{ seconds: 180, sampleRate: 48_000, channels: 2, loudness: -16, loudest: -9 },
    ...{ peak: -1, range: 6, width: -8, balance: [0, 0, 0, 0, 0, 0, 0], silence: [0, 0] },
  },
  ...said,
})

/** Something that a report says at some seconds, of some parts. */
const claim = <Its extends Code>(
  code: Its,
  seconds: readonly number[] = [],
  ...parts: string[]
) => ({
  ...{ code, said: `it is said of ${code}` },
  ...(parts.length > 0 && { parts }),
  ...(seconds.length > 0 && { at: seconds.map((each) => ({ seconds: each, lasts: 2 })) }),
})

// --- What is asked --------------------------------------------------------------------

const AT: Moment = { seconds: 43.2, lasts: 4.2, section: 'B', bar: 17 }

describe('a question', () => {
  /** What is asked about each thing that is heard somewhere. */
  const ASKED: readonly (readonly [code: Code, parts: readonly string[], question: string])[] = [
    ['silent_part', ['keys'], 'Do you find the keys too soft to hear here?'],
    ['hidden_part', ['pad', 'organ'], 'Do you find the pad hard to hear here?'],
    ['far_part', ['drums'], 'Do you find the drums too far away here?'],
    [
      'crowded_low_end',
      ['pad', 'bass'],
      'Is it muddy down low here, where the pad and the bass play?',
    ],
    ['empty_section', [], 'From here on it is silent for 4 seconds. Is that too long?'],
    ['loudness_missed', [], 'Do the loudest moments stick out too far here?'],
    ['clipped', [], 'Does it crackle or sound torn here?'],
    ['cut_ending', [], 'It ends here. Does it stop too suddenly?'],
    ['wrong_notes', ['lead'], 'Does a note of the lead sound wrong here?'],
    ['rubbing_notes', ['lead'], 'Does a note of the lead clash with the others here?'],
    ['low_thirds', ['keys'], 'Do the low notes of the keys sound muddy here?'],
    ['limited', [], 'Do the hits sound pressed flat here?'],
    ['too_peaky', [], 'Do the hits sound pressed flat here?'],
    ['lopsided', [], 'Is there too much bass here?'],
    [
      'same_again',
      [],
      'By the time the piece gets here, have you heard what plays here too often?',
    ],
    ['one_bar', ['hats'], 'By the time the piece gets here, do you miss a change in the hats?'],
    ['silence_before', [], 'It begins with 4 seconds of silence. Is that too long?'],
    ['silence_inside', [], 'From here on it is silent for 4 seconds. Is that too long?'],
    ['sudden_end', [], 'It ends here. Does it stop too suddenly?'],
    ['over_full_scale', [], 'Does it crackle or sound torn here?'],
  ]
  const report = reportOf({ whole: { ...reportOf().whole, balance: [2, 7.5, 1, 0, -3, -9, null] } })

  it.each(ASKED)('about %s agrees with the report where it is answered with yes', (...asked) => {
    const [code, parts, question] = asked
    expect(questionOf(claim(code, [43.2], ...parts) as Claim, AT, report)).toBe(question)
  })

  it('about peaks beside recordings is whether they stick out, where they lie further over the rest than theirs', () => {
    const askedOf = (...outside: NonNullable<Report['profile']>['outside']) => {
      const profile = { title: 'some', of: 3, balance: [], outside, near: [] }
      return questionOf(claim('too_peaky', [43.2]), AT, reportOf({ profile }))
    }
    const [flat, stick] = [
      'Do the hits sound pressed flat here?',
      'Do the hits stick out from the rest here?',
    ]
    expect(askedOf({ figure: 'peaks over loudness', by: 0.4 })).toBe(stick)
    expect(askedOf({ figure: 'peaks over loudness', by: -0.4 })).toBe(flat)
    expect(askedOf({ figure: 'loudness', by: 4 })).toBe(flat)
    expect(askedOf()).toBe(flat)
  })

  it('names three parts at the most, any one of which is enough for a yes', () => {
    const asked = (...parts: string[]) =>
      questionOf(claim('one_bar', [43.2], ...parts), AT, report)?.split('a change in ')[1]
    expect(asked('hats', 'bass')).toBe('the hats or the bass?')
    expect(asked('hats', 'bass', 'pad')).toBe('the hats, the bass or the pad?')
    expect(asked('hats', 'bass', 'pad', 'bell')).toBe(
      'the hats, the bass, the pad or another part?',
    )
    expect(asked()).toBe('a part?')
  })

  it('is there for every code but those that are true of all of a sound', () => {
    const codes = [...Object.keys(PROBLEMS), ...Object.keys(REMARKS)] as Code[]
    const without = codes.filter(
      (code) => questionOf(claim(code, [43.2], 'keys', 'bass') as Claim, AT, report) === undefined,
    )
    expect(without).toEqual([
      ...['silent', 'dark', 'dry', 'clean', 'narrow', 'one_loudness', 'all_play'],
    ])
    expect(codes).toHaveLength(ASKED.length + without.length)
  })

  it('is one that anybody understands: one line, no code and no figure in dB', () => {
    for (const [code, parts] of ASKED) {
      const question = questionOf(claim(code, [43.2], ...parts) as Claim, AT, report)
      expect(question).toMatch(/^[A-Z][^\n_]{10,90}\?$/)
      expect(question).not.toMatch(/\d ?dB|LUFS|Hz|_/)
    }
  })

  it('about a silence says how long it is, to the nearest second', () => {
    const asked = [2.6, 5.4].map((lasts) =>
      questionOf(claim('silence_inside', [43.2]), { seconds: 43.2, lasts }, report),
    )
    expect(asked).toEqual([
      'From here on it is silent for 3 seconds. Is that too long?',
      'From here on it is silent for 5 seconds. Is that too long?',
    ])
  })

  it('about a balance is one for each band, for the one that is furthest over', () => {
    const bands = ['sub', 'bass', 'low mids', 'mids', 'upper mids', 'highs', 'air']
    const questions = bands.map((_, most) => {
      const balance = bands.map((_, band) => (band === most ? 9 : 6.5))
      const its = reportOf({ whole: { ...reportOf().whole, balance } })
      return questionOf(claim('lopsided', [43.2]), AT, its)
    })
    expect(questions).toEqual([
      'Does it rumble too much here?',
      'Is there too much bass here?',
      'Does it sound boomy here?',
      'Does it sound boxed in here, as if through a telephone?',
      'Is it hard on the ear here?',
      'Does it sound too sharp here?',
      'Is there too much hiss here?',
    ])
  })

  describe('about a note', () => {
    const NOTE = { note: 'C#4', over: 'Dm', times: 2 }
    const strange = [
      { ...NOTE, part: 'keys', section: 'A', bar: 1, beat: 2.5 },
      { ...NOTE, part: 'keys', section: 'A', bar: 3, beat: 2.5 },
      { ...NOTE, part: 'lead', section: 'B', bar: 3, beat: 2.5 },
      { ...NOTE, part: 'lead', section: 'B', bar: 3, beat: 2.5, note: 'E4' },
      { ...NOTE, part: 'pad', section: 'B', bar: 3, beat: 1 },
      { ...NOTE, part: 'bell', section: 'B', bar: 4, beat: 2.5 },
    ]
    /** Eight bars of A, eight of B and those of B again. */
    const sections = [1, 9, 17].map((bar, index) => ({
      ...{ name: index === 0 ? 'A' : 'B', bar, bars: 8, notesPerBar: 4, parts: [] },
      ...{ startSec: 16 * index, endSec: 16 * index + 16, loudness: -16, levels: {} },
    }))
    const piece = {
      ...{ bars: 24, tempo: [120, 120] as const, key: 'D minor', loop: false, limited: 0 },
      ...{ asked: { loudness: -16, peak: -1 }, sections, parts: [] },
    }
    const heardAt = (bar: number, beat: number, more = strange) =>
      (['wrong_notes', 'rubbing_notes'] as const).map((code) => {
        const outside = code === 'wrong_notes' ? more : []
        const rubbing = code === 'rubbing_notes' ? more : []
        const its = reportOf({ piece: { ...piece, outside, rubbing } })
        const at = { seconds: 40, lasts: 0.5, section: 'B', bar, beat }
        return questionOf(claim(code, [40], 'keys', 'lead', 'pad', 'bell'), at, its)
      })

    it('names the part that plays it there, and no other that has one elsewhere', () => {
      expect(heardAt(11, 2.5)).toEqual([
        'Does a note of the lead sound wrong here?',
        'Does a note of the lead clash with the others here?',
      ])
      // The same bar of the section where it comes again.
      expect(heardAt(19, 1)[0]).toBe('Does a note of the pad sound wrong here?')
      expect(heardAt(20, 2.5)[1]).toBe('Does a note of the bell clash with the others here?')
    })

    it('names both where two parts have one on the same beat', () => {
      const both = [...strange, { ...NOTE, part: 'horn', section: 'B', bar: 3, beat: 2.5 }]
      expect(heardAt(11, 2.5, both)).toEqual([
        'Does a note of the lead or the horn sound wrong here?',
        'Does a note of the lead or the horn clash with the others here?',
      ])
    })
  })
})

// --- Which seconds --------------------------------------------------------------------

/** The seconds of a piece that nobody plays: its bars are all that counts here. */
async function sourceOf(document: JsonObject): Promise<Source> {
  const piece = await pieceOf({
    parts: { it: { sound: 'organ' } },
    ...document,
    sections: Object.fromEntries(
      Object.entries((document.sections ?? {}) as JsonObject).map(([name, section]) => [
        name,
        { play: { it: { hold: 'C3' } }, ...(section as JsonObject) },
      ]),
    ),
  })
  const timeline = new Timeline(piece.form, piece.loop)
  return { seconds: timeline.seconds, timeline }
}

/** Three minutes in bars of two seconds. */
const threeMinutes = (): Promise<Source> =>
  sourceOf({ tempo: 120, sections: { A: { bars: 18 } }, form: 'A A A A A' })

/** A report that says these, each as what its code is, and that came near to those. */
const saying = (claims: readonly Claim[], close: readonly Close[] = []): Report =>
  reportOf({
    problems: claims.filter((each): each is Problem => each.code in PROBLEMS),
    remarks: claims.filter((each): each is Remark => each.code in REMARKS),
    close,
  })

const asking = (report: Report, source: Source, more: { seconds?: number; only?: Code[] } = {}) =>
  choose(report, source, { seconds: 25, ...more })

/** Which times are asked about, in the order of their numbers, each held to be in its place. */
function timesOf({ asked }: Choice, claims: readonly Claim[]): number[] {
  return asked.map(({ claim: { code }, startSec, endSec }) => {
    const all = claims.flatMap((each) => (each.code === code ? (each.at ?? []) : []))
    const inside = all.filter(({ seconds }) => seconds >= startSec && seconds < endSec)
    expect(inside, `${code} from ${startSec} to ${endSec}`).toHaveLength(1)
    const [{ seconds, lasts = 0 }] = inside
    expect(endSec - seconds).toBeGreaterThanOrEqual(Math.min(2, lasts))
    return seconds
  })
}

/** A sound that is another one at each of its samples. */
const noiseOf = (seconds: number, sampleRate = 8000): PlanarAudio => {
  const random = seededRandom(1, 'a sound to cut from')
  const channel = (): Float32Array =>
    Float32Array.from({ length: Math.round(seconds * sampleRate) }, () => 0.9 * random() + 0.05)
  return { channels: [channel(), channel()], sampleRate }
}
const secondsOf = ({ channels, sampleRate }: PlanarAudio): number => channels[0].length / sampleRate

describe('the places of a reel', () => {
  let source: Source
  beforeAll(async () => {
    source = await threeMinutes()
  })

  it('are five in 25 seconds, the problems before the remarks', () => {
    const claims = [
      claim('wrong_notes', [21], 'keys'),
      claim('low_thirds', [61], 'keys'),
      claim('limited', [150]),
      claim('hidden_part', [40, 120], 'pad'),
      claim('crowded_low_end', [100], 'pad', 'bass'),
    ]
    const choice = asking(saying(claims), source)
    expect(timesOf(choice, claims)).toEqual([40, 100, 21, 61, 150])
    expect(choice.asked.map(({ question }) => question)).toEqual([
      'Do you find the pad hard to hear here?',
      'Is it muddy down low here, where the pad and the bass play?',
      'Does a note of the keys sound wrong here?',
      'Do the low notes of the keys sound muddy here?',
      'Do the hits sound pressed flat here?',
    ])
    const lasts = secondsOf(cutOut(noiseOf(180), choice.asked))
    expect(lasts).toBeGreaterThan(20)
    expect(lasts).toBeLessThanOrEqual(25)
    expect(choice.left).toEqual([])
  })

  it('ask about what came near next, and only then about second times', () => {
    const claims = [claim('hidden_part', [40, 120, 160], 'pad'), claim('limited', [20, 80])]
    const close = [claim('silent_part', [60], 'bell')]
    const all = [...claims, ...close]
    expect(timesOf(asking(saying(claims, close), source), all)).toEqual([40, 20, 60, 120, 80])
    const longer = asking(saying(claims, close), source, { seconds: 40 })
    expect(timesOf(longer, all)).toEqual([40, 20, 60, 120, 80, 160])
  })

  it('last three to five seconds each, and together as long as was asked, within one of them', () => {
    const report = saying(
      Array.from({ length: 28 }, (_, n) => claim('hidden_part', [6 * n + 4], 'pad')),
    )
    for (const seconds of [8, 12, 25, 40, 60]) {
      const { asked } = asking(report, source, { seconds })
      const [length] = asked.map(({ startSec, endSec }) => endSec - startSec)
      expect(length).toBeGreaterThan(2.999)
      expect(length).toBeLessThan(5.001)
      for (const { startSec, endSec } of asked) expect(endSec - startSec).toBeCloseTo(length, 6)
      const lasts = secondsOf(cutOut(noiseOf(180), asked))
      expect(lasts).toBeLessThanOrEqual(seconds)
      expect(lasts).toBeGreaterThan(seconds - length)
    }
  })

  it('are longer where there is less to ask about', () => {
    const { asked } = asking(saying([claim('limited', [20, 80])]), source)
    expect(asked.map(({ startSec, endSec }) => Math.round(endSec - startSec))).toEqual([5, 5])
  })

  describe('ask about one thing each', () => {
    it('so what lies where another is asked about is left out, with where that is', () => {
      const [crowded, rubbing] = [
        claim('crowded_low_end', [100], 'pad', 'bass'),
        claim('rubbing_notes', [100.5], 'keys'),
      ]
      const { asked, left } = asking(saying([crowded, claim('limited', [20]), rubbing]), source)
      expect(asked.map(({ claim: { code } }) => code)).toEqual(['crowded_low_end', 'limited'])
      expect(left).toEqual([{ claim: rubbing, at: { seconds: 100.5, lasts: 2 }, number: 1 }])
    })

    it('and it is heard there where a second of it is', () => {
      // From 97.9 to 102.9.
      const crowded = claim('crowded_low_end', [100], 'pad', 'bass')
      const thirds = { ...claim('low_thirds', [], 'keys'), at: [{ seconds: 101.5, lasts: 8 }] }
      const silent = { ...claim('silent_part', [], 'keys'), at: [{ seconds: 102.2, lasts: 8 }] }
      const { asked, left } = asking(saying([crowded, thirds], [silent]), source)
      expect(asked.map(({ startSec, endSec }) => [startSec, endSec])).toEqual([[97.9, 102.9]])
      expect(left.map(({ claim: { code }, number }) => [code, number])).toEqual([
        ['low_thirds', 1],
        ['silent_part', undefined],
      ])
    })

    it('and at another of its times it is asked about after all, before any other is again', () => {
      const claims = [
        claim('crowded_low_end', [100, 60], 'pad', 'bass'),
        claim('rubbing_notes', [100.5, 140], 'keys'),
      ]
      const choice = asking(saying(claims), source)
      expect(timesOf(choice, claims)).toEqual([100, 140, 60])
      expect(choice.left).toEqual([])
    })

    it('and one can begin right where another ends', async () => {
      const slow = await sourceOf({
        tempo: 60,
        meter: '5/4',
        sections: { A: { bars: 10 } },
        form: 'A',
      })
      const claims = [claim('hidden_part', [11], 'pad'), claim('limited', [16])]
      const { asked } = asking(saying(claims), slow)
      expect(asked.map(({ startSec, endSec }) => [startSec, endSec])).toEqual([
        [9.9, 14.9],
        [14.9, 19.9],
      ])
    })

    it('and no two of them have a second in common', () => {
      const seconds = [40, 41, 43, 44.5, 46, 47, 50, 52, 53.5, 58]
      const report = saying(seconds.map((each) => claim('hidden_part', [each], 'pad')))
      const { asked, left } = asking(report, source, { seconds: 60 })
      const inTurn = [...asked].sort((a, b) => a.startSec - b.startSec)
      inTurn.slice(1).forEach(({ startSec }, index) => {
        expect(startSec).toBeGreaterThanOrEqual(inTurn[index].endSec - 1e-6)
      })
      expect(asked.length).toBeGreaterThan(3)
      expect(asked.length + left.length).toBe(seconds.length)
    })
  })

  it('leave out what there is no room for, and say that no other place has it', () => {
    // The one is before all of the places, and the other after them.
    const claims = [30, 50, 70, 90, 110, 10, 130].map((seconds) =>
      claim('hidden_part', [seconds, seconds + 6], 'pad'),
    )
    const { asked, left } = asking(saying(claims), source)
    expect(asked).toHaveLength(5)
    expect(left).toEqual([
      { claim: claims[5], at: { seconds: 10, lasts: 2 } },
      { claim: claims[6], at: { seconds: 130, lasts: 2 } },
    ])
  })

  it('are none of what is true of all of it', () => {
    const report = saying([claim('dry'), claim('limited', [20]), claim('clean')])
    const { asked, left, ofAll } = asking(report, source)
    expect(asked.map(({ claim: { code } }) => code)).toEqual(['limited'])
    expect(left).toEqual([])
    expect(ofAll.map(({ code }) => code)).toEqual(['dry', 'clean'])
    expect(asking(saying([claim('dry')]), source).asked).toEqual([])
  })

  it('are of some codes alone where only those are asked for', () => {
    const claims = [
      ...[claim('hidden_part', [40], 'pad'), claim('hidden_part', [80], 'keys')],
      ...[claim('limited', [20]), claim('dry')],
    ]
    const close = [claim('silent_part', [60], 'bell')]
    const some = asking(saying(claims, close), source, { only: ['limited', 'silent_part'] })
    expect(timesOf(some, [...claims, ...close])).toEqual([20, 60])
    expect([some.left, some.ofAll]).toEqual([[], []])
  })

  describe('begin', () => {
    /** Where the place begins that asks about this, and what the piece has there. */
    const begins = (its: Claim, from: Source = source) => {
      const choice = asking(saying([its]), from)
      timesOf(choice, [its])
      const [{ startSec, at }] = choice.asked
      expect(at.seconds).toBe(startSec)
      return { startSec, section: at.section, bar: at.bar }
    }
    const at = (seconds: number, lasts: number, code: Code = 'wrong_notes') =>
      ({ ...claim(code, [], 'keys'), at: [{ seconds, lasts }] }) as Claim

    it('on the bar line before, where one is near', () => {
      expect(begins(at(41.5, 0.5))).toEqual({ startSec: 39.9, section: 'A', bar: 21 })
      // On the first beat of a bar there has to be something before it as well.
      expect(begins(at(44, 0.1))).toEqual({ startSec: 41.9, section: 'A', bar: 22 })
    })

    it('with the bar that is meant, where the one before leaves too little of it', async () => {
      const slow = await sourceOf({ tempo: 60, sections: { A: { bars: 10 } }, form: 'A A A' })
      expect(begins(at(40, 4, 'hidden_part'), slow)).toEqual({
        ...{ startSec: 39.9, section: 'A', bar: 11 },
      })
    })

    it('on a beat, where a bar is longer than a place', async () => {
      const wide = await sourceOf({
        ...{ tempo: 60, meter: '7/4', sections: { A: { bars: 10 } }, form: 'A A' },
      })
      expect(begins(at(40.5, 1), wide)).toEqual({ startSec: 39.9, section: 'A', bar: 6 })
      expect(begins(at(40.1, 1), wide)).toEqual({ startSec: 38.9, section: 'A', bar: 6 })
    })

    /** Where the places of five such things begin, which last 3.6 seconds each. */
    const beginsAt = (seconds: readonly number[], lasts: number, from: Source): number[] => {
      const { asked } = asking(saying(seconds.map((each) => at(each, lasts))), from)
      expect(asked.map(({ startSec, endSec }) => (endSec - startSec).toFixed(1))).toEqual(
        Array(5).fill('3.6'),
      )
      return asked.map(({ startSec }) => startSec)
    }

    it('on the bar line also where it asks about more than it has room for', () => {
      const starts = beginsAt([20, 40, 60, 80, 100], 16, source)
      expect(starts).toEqual([19.9, 39.9, 59.9, 79.9, 99.9])
    })

    it('a second before, where the bar line leaves less than a second after it', async () => {
      const waltz = await sourceOf({
        ...{ tempo: 60, meter: '3/4', sections: { A: { bars: 40 } }, form: 'A' },
      })
      // Bars of three seconds, and something in the last third of a second of each fifth one.
      const starts = beginsAt([14.7, 29.7, 44.7, 59.7, 74.7], 0.1, waltz)
      expect(starts).toEqual([13.7, 28.7, 43.7, 58.7, 73.7])
    })

    it('a second before, in a sound without bars', () => {
      const { asked } = asking(saying([claim('clipped', [40.5])]), { seconds: 180 })
      expect(asked[0].at).toEqual({ seconds: 39.5, lasts: 5 })
    })

    it('where the tempo has brought the bar line, and after a pickup', async () => {
      const faster = await sourceOf({
        sections: { A: { bars: 8, tempo: [60, 120] }, B: { bars: 8, tempo: 120, pickup: 1 } },
        form: 'B A B',
      })
      // The fifth bar of A, after eight of B.
      const line = faster.timeline?.secondsAt(4 * 12) ?? 0
      const { startSec, ...where } = begins(at(Math.ceil(10 * line + 8) / 10, 0.3), faster)
      expect(where).toEqual({ section: 'A', bar: 13 })
      expect(line - startSec).toBeGreaterThan(0.019)
      expect(line - startSec).toBeLessThan(0.121)
      // The first bar comes half a second after the start, and the upbeat to it is of none.
      expect(begins(at(1.5, 0.3), faster)).toEqual({ startSec: 0.4, section: 'B', bar: 1 })
    })

    it('with the section itself, where that comes again', () => {
      const again = at(108, 36, 'same_again')
      expect(begins(again)).toEqual({ startSec: 107.9, section: 'A', bar: 55 })
      // What was before it is another one, and is not heard with it for want of room.
      const claims = [claim('hidden_part', [114], 'pad'), again]
      const { asked, left } = asking(saying(claims), source, { seconds: 11 })
      expect(asked.map(({ claim: { code } }) => code)).toEqual(['hidden_part'])
      expect(left.map((each) => each.claim)).toEqual([again])
      // Where its bars are not known it begins there as well.
      const { asked: bare } = asking(saying([again]), { seconds: 180 })
      expect(bare.map(({ startSec }) => startSec)).toEqual([107.9])
    })

    it('with what is heard before a silence', async () => {
      const slow = await sourceOf({ tempo: 60, sections: { A: { bars: 10 } }, form: 'A A A' })
      expect(begins(at(40, 12), slow).startSec).toBe(39.9)
      for (const code of ['empty_section', 'silence_inside'] as const) {
        expect(begins(at(40, 12, code), slow).startSec, code).toBe(39)
      }
      expect(begins(at(0, 3, 'silence_before'))).toEqual({ startSec: 0, section: 'A', bar: 1 })
    })
  })

  it('reach over neither the start of a sound nor its end, and are not faded there', () => {
    const seconds = 41.237
    const report = saying([claim('clipped', [0.1]), claim('cut_ending', [39.3])])
    const { asked } = asking(report, { seconds })
    expect(asked.map(({ startSec, endSec }) => [startSec, endSec])).toEqual([
      [0, 5],
      [36.2, seconds],
    ])
    const sound = noiseOf(seconds)
    const [first, last] = asked.map((each) => cutOut(sound, [each]).channels[1])
    expect(first).toContain(sound.channels[1][0])
    expect(last).toContain(sound.channels[1].at(-1))
  })
})

describe('a reel', () => {
  /** Where in a sound these samples stand. */
  const foundAt = (sound: Float32Array, samples: Float32Array): number => {
    for (let at = 0; at + samples.length <= sound.length; at += 1) {
      if (samples.every((x, i) => sound[at + i] === x)) return at
    }
    return -1
  }

  it('has each place as it is in the file, to the sample but for where it is let in and out', () => {
    const sound = noiseOf(30)
    const cuts = [
      { startSec: 12.3, endSec: 15.9 },
      { startSec: 4, endSec: 7.6 },
    ]
    const { channels, sampleRate } = cutOut(sound, cuts)
    expect(sampleRate).toBe(8000)
    expect(channels).toHaveLength(2)
    const faded = 0.02 * 8000
    const heard = channels.map((channel, side) =>
      cuts.map(({ startSec, endSec }) => {
        const [from, to] = [startSec * 8000, endSec * 8000].map(Math.round)
        const at = foundAt(channel, sound.channels[side].slice(from + faded, to - faded))
        expect(at).toBeGreaterThan(0)
        // Just before it is let in and just after it is let out there is silence.
        expect([channel[at - faded - 2], channel[at + to - from - faded + 2]]).toEqual([0, 0])
        return at
      }),
    )
    // The first number comes first, wherever it is in the sound, and both sides go together.
    expect(heard[0][0]).toBeLessThan(heard[0][1])
    expect(heard[1]).toEqual(heard[0])
  })
})

// --- A blind one ----------------------------------------------------------------------

/** A tone that goes on for as long as it is held. At its own note it is as high as `hz`. */
const hum = (id: string, hz: number) =>
  recording(
    id,
    { seconds: 8, note: 60, takes: () => Promise.resolve([take(8, tone(hz, 0.2))]) },
    { role: 'pad' },
  )
// A D of the second one lies at 208 Hz, beside the C of the first.
const finder = finderOf(...[hum('soft', 200), hum('cover', 185), hum('high', 2000)], {
  ...hum('deep', 60),
  role: 'bass',
})

/** Eight bars of two seconds, each as `at` has it, counted from 1. */
const bars = (at: (bar: number) => string): string =>
  Array.from({ length: 8 }, (_, n) => at(n + 1)).join(' | ')

/** Eight bars of a hum with another one over it in two of them, from this one on. */
const covered = (from: number, more: JsonObject = {}, over = 2): JsonObject => {
  const isOver = (bar: number): boolean => bar >= from && bar < from + over
  return {
    bars: 8,
    play: {
      pad: bars((bar) => (isOver(bar) ? 'C4:4' : bar % 2 ? 'E4:4' : 'G4:4')),
      cover: bars((bar) => (isOver(bar) ? 'D4:4' : 'r:4')),
      ...more,
    },
  }
}

/**
 * A minute and a half in which something is said of some bars: a hum is
 * covered in two of eight, five times over, which is more than a report names,
 * and a part that nobody hears plays in the last of them. Of the other bars
 * nothing is said. In the last eight there is next to nothing to hear.
 */
const DOUBTFUL: JsonObject = {
  ...{ title: 'In doubt', tempo: 120, key: 'C major', feel: STRICT },
  parts: {
    pad: { sound: 'soft', level: -4 },
    cover: { sound: 'cover', level: 12 },
    lead: { sound: 'felt-piano' },
    bass: { sound: 'deep' },
    ghost: { sound: 'high', level: -30 },
    murmur: { sound: 'soft', level: -20 },
  },
  sections: {
    A: covered(3),
    B: covered(5, {
      lead: 'C4 D4 E4 F4 | G4 A4 B4 C5 | D5 E5 F5 G5 | A5 B5 C6 D6 | r:4 | r:4 | r:4 | r:4',
    }),
    C: covered(3, { bass: bars((bar) => (bar % 3 ? 'C4:4' : 'F3:4')) }),
    D: covered(5, { lead: 'G4:2 E4:2 | F4:2 D4:2 | E4:4 | D4:4 | r:4 | r:4 | r:4 | r:4' }),
    E: covered(1, { ghost: bars((bar) => (bar > 4 ? 'C4:4' : 'r:4')) }),
    F: { bars: 8, play: { murmur: bars((bar) => (bar % 2 ? 'C4:4' : 'E4:4')) } },
  },
  form: 'A B C D E F',
}

const held = new HeldRenders()

/** A document made into sound, with all that is said of it. */
async function unspoilt(written: JsonObject): Promise<Unspoilt> {
  const { piece, document, issues } = await checkPiece(written, { finder })
  if (!piece || !document) throw new Error(issues.map(issueLine).join('\n'))
  // At half of the usual rate, which takes half of the time.
  const rendered = await renderPiece(piece, { sliceMs: 0, held, sampleRate: 24_000 })
  return { rendered, document, ...(await reportEverywhere(rendered, document, { sliceMs: 0 })) }
}

const tryBlind = (piece: Unspoilt, name: string, more: { seconds?: number; only?: Code[] } = {}) =>
  blindReel(piece, { name, seconds: 25, finder, held, sliceMs: 0, ...more })

async function blind(...of: Parameters<typeof tryBlind>): Promise<BlindReel> {
  const reel = await tryBlind(...of)
  if ('wrong' in reel) throw new Error(reel.wrong)
  return reel
}

const those = ({ truth }: BlindReel, what: ReelTruth['what']): ReelTruth[] =>
  truth.filter((each) => each.what === what)
const stretchOf = ({ at: { seconds, lasts = 0 } }: ReelTruth) => ({
  ...{ startSec: seconds, endSec: seconds + lasts },
})
type Stretched = ReturnType<typeof stretchOf>
const overlap = (one: Stretched, other: Stretched): boolean =>
  one.startSec < other.endSec - 1e-6 && other.startSec < one.endSec - 1e-6

describe('a blind reel', () => {
  let piece: Unspoilt
  /** Twenty of them, each by another name. */
  let reels: readonly BlindReel[]

  /** Has each of the faults do this to a piece, wherever and however strong it is asked for. */
  const plantOnly = (parts: JsonObject): void => {
    for (const fault of FAULTS) {
      vi.spyOn(fault, 'plant').mockImplementation((_, strength, pick) => ({
        ...{ change: { parts }, said: `it is done for the ${strength}th and ${pick}th time` },
      }))
    }
  }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  beforeAll(async () => {
    piece = await unspoilt(DOUBTFUL)
    const made: BlindReel[] = []
    for (let n = 1; n <= 20; n += 1) made.push(await blind(piece, `reel-of-in-doubt@${n}`))
    reels = made
  })

  it('stands on a piece of which a report names less than all that is said', () => {
    const { claims, report } = piece
    const where = claims.problems.map(({ its, where }) => [its.code, where.length])
    expect(where).toEqual([
      ['silent_part', 1],
      ['hidden_part', 5],
    ])
    expect(claims.close).toEqual([])
    expect(claims.remarks.flatMap(({ where }) => where)).toEqual([])
    expect(report.whole.seconds).toBeGreaterThan(96)
  })

  it('has one place that was spoilt and one of which nothing is said, among those of the report', () => {
    for (const { truth } of reels) {
      expect(truth.map(({ number }) => number)).toEqual([1, 2, 3, 4, 5])
      expect(truth.map(({ what }) => what).sort()).toEqual([
        ...['clean', 'found', 'found', 'found', 'spoilt'],
      ])
    }
  })

  it('has places of one length, which have nothing of each other', () => {
    for (const reel of reels) {
      const [{ at }] = reel.truth
      expect(at.lasts).toBeGreaterThan(3)
      expect(new Set(reel.truth.map((each) => each.at.lasts)).size).toBe(1)
      expect(secondsOf(reel.audio)).toBeCloseTo(besideSounds(5) + 5 * (at.lasts ?? 0), 3)
      const places = reel.truth.map(stretchOf)
      places.forEach((place, index) => {
        expect(places.slice(index + 1).filter((other) => overlap(place, other))).toEqual([])
      })
    }
  })

  it('is as it is in the piece, but for the place that was spoilt', () => {
    const { audio } = piece.rendered
    for (const reel of reels) {
      const cuts = reel.truth.map(stretchOf)
      const before = lineUp(cuts.map(({ startSec, endSec }) => excerpt(audio, startSec, endSec)))
      const isSame = before.places.map(({ from, to }) => {
        const [first, last] = [from, to].map((sec) => Math.round(sec * audio.sampleRate))
        return before.audio.channels.every((channel, side) => {
          const its = reel.audio.channels[side].subarray(first, last)
          return its.every((x, i) => x === channel[first + i])
        })
      })
      expect(isSame).toEqual(reel.truth.map(({ what }) => what !== 'spoilt'))
    }
  })

  it('was spoilt where nothing is said, and has its clean place there as well', () => {
    const said = [...piece.claims.problems, ...piece.claims.remarks, ...piece.claims.close]
    const where = said.flatMap((each) => each.where)
    for (const reel of reels) {
      for (const place of [...those(reel, 'spoilt'), ...those(reel, 'clean')]) {
        expect(where.filter((each) => overlap(each, stretchOf(place)))).toEqual([])
        // And where there is something to hear.
        expect(place.at.section).not.toBe('F')
      }
    }
  })

  it('was spoilt where that is heard', () => {
    const { parts } = piece.rendered
    const { form } = piece.rendered.prepared.piece
    const { places } = piece.rendered.prepared.timeline
    expect(form).toHaveLength(6)
    for (const [{ said = '', at, fault }] of reels.map((reel) => those(reel, 'spoilt'))) {
      const [, name] = /"([^"]+)"/.exec(said) ?? []
      const { startSec, endSec } = stretchOf({ at, number: 1, what: 'spoilt' })
      const notes = parts.find(({ part }) => part.name === name)?.notes ?? []
      const [, written, section] = / where (\S+) is written, in (\S+)$/.exec(said) ?? []
      expect(written !== undefined).toBe(fault === 'wrong_note')
      const meant = notes.filter(({ note, beat }) => {
        if (written === undefined) return true
        const place = places.find((each) => beat >= each.beat && beat < each.beat + each.beats)
        return note === readPitch(written) && place?.section.name === section
      })
      // Half a second of it at the least.
      const isThere = ({ atSec, durSec }: { atSec: number; durSec: number }): boolean =>
        atSec < endSec - 0.5 && atSec + durSec > startSec + 0.1
      const where = `${said} from ${startSec} to ${endSec}`
      expect(meant.filter(isThere).length, where).toBeGreaterThan(0)
      // By itself a part is neither late nor too soft: something else has to be heard with it.
      const others = parts.filter(({ part }) => part.name !== name && part.name !== 'ghost')
      const withIt = others.filter(({ notes }) => notes.some(isThere))
      expect(fault === 'second_bass' ? 1 : withIt.length, where).toBeGreaterThan(0)
      // Nobody hears that the part goes which nobody hears.
      expect(said).not.toContain('"ghost" is turned down')
    }
  })

  it('has what a plain one would ask about', () => {
    const { problems } = piece.report
    for (const reel of reels) {
      const found = those(reel, 'found')
      expect(found.map(({ code }) => code).sort()).toEqual([
        ...['hidden_part', 'hidden_part', 'silent_part'],
      ])
      for (const { code, said, at } of found) {
        const problem = problems.find((each) => each.code === code)
        expect(said).toBe(problem?.said)
        const from = at.seconds
        const its = (problem?.at ?? []).filter(
          ({ seconds }) => seconds >= from && seconds < from + (at.lasts ?? 0),
        )
        expect(its).toHaveLength(1)
      }
    }
  })

  it('names what was done and how strong, and what is true of all of the piece', () => {
    for (const reel of reels) {
      const [spoilt] = those(reel, 'spoilt')
      expect(spoilt).toMatchObject({
        ...{ fault: expect.any(String) as unknown, unit: expect.any(String) as unknown },
        ...{ said: expect.any(String) as unknown, strength: expect.any(Number) as unknown },
      })
      expect(spoilt).not.toHaveProperty('code')
      expect(those(reel, 'clean')[0]).not.toHaveProperty('said')
      expect(reel.everywhere).toEqual(piece.report.remarks.map(({ said }) => said))
    }
  })

  it('tells what its own report says of all of the piece, and not one beside something else', async () => {
    // Beside recordings some of what is said beside an even mix is not said, and some more is.
    const { report } = piece
    const remarks = [...report.remarks.slice(1), claim('one_loudness')]
    const its = { ...piece, report: { ...report, remarks } }
    plantOnly({ pad: { level: 2 } })
    expect((await blind(its, 'one')).everywhere).toEqual(remarks.map(({ said }) => said))
  })

  it('is another one by every name, and the same again by the same one', async () => {
    const orders = reels.map(({ truth }) => truth.map(({ what }) => what).join())
    expect(new Set(orders).size).toBeGreaterThan(8)
    for (const what of ['spoilt', 'clean'] as const) {
      const numbers = reels.map((reel) => those(reel, what)[0].number)
      const often = [1, 2, 3, 4, 5].map((n) => numbers.filter((number) => number === n).length)
      expect(Math.min(...often), what).toBeGreaterThan(0)
      expect(Math.max(...often), what).toBeLessThan(9)
    }
    const spoilt = reels.map((reel) => those(reel, 'spoilt')[0])
    const kinds = <T>(of: (each: ReelTruth) => T): number => new Set(spoilt.map(of)).size
    expect(kinds(({ fault }) => fault)).toBeGreaterThan(3)
    expect(kinds(({ said }) => said)).toBeGreaterThan(12)
    expect(kinds(({ at }) => at.seconds)).toBeGreaterThan(4)
    expect(new Set(reels.map((reel) => those(reel, 'clean')[0].at.seconds)).size).toBeGreaterThan(4)
    const again = await blind(piece, 'reel-of-in-doubt@7')
    expect(again).toEqual(reels[6])
  })

  it('asks about some codes alone where only those are asked for', async () => {
    const some = await blind(piece, 'one', { only: ['hidden_part'] })
    expect(those(some, 'found').map(({ code }) => code)).toEqual(Array(3).fill('hidden_part'))
    // What is true of all of it is heard in every place, and is asked about in none.
    const none = await blind(piece, 'one', { only: ['dry'] })
    expect(none.truth.map(({ what }) => what).sort()).toEqual(['clean', 'spoilt'])
    expect(none.everywhere).toHaveLength(4)
  })

  it('has fewer places that are longer, where less is asked about than is said', async () => {
    const { report } = piece
    const [hidden] = report.problems.filter(({ code }) => code === 'hidden_part')
    const at = hidden.at?.slice(0, 1)
    // Four things that are heard at one time, of which one can be asked about.
    const remarks = (['limited', 'low_thirds', 'lopsided'] as const).map((code) => ({
      ...{ ...claim(code, [], 'pad'), at },
    }))
    const its = { ...piece, report: { ...report, problems: [{ ...hidden, at }], remarks } }
    const { truth, audio } = await blind(its, 'one')
    expect(truth.map(({ what }) => what).sort()).toEqual(['clean', 'found', 'spoilt'])
    expect(secondsOf(audio)).toBeCloseTo(besideSounds(3) + 3 * 5, 3)
  })

  it('has places of one length also where one of them is at the very end', async () => {
    // The piece ends between two tenths of a second.
    const { report, rendered } = piece
    const { channels, sampleRate } = rendered.audio
    const end = Math.round(90.063 * sampleRate)
    const audio = { channels: channels.map((channel) => channel.slice(0, end)), sampleRate }
    const problems = [{ ...claim('cut_ending'), at: [{ seconds: 88, lasts: 2 }] }]
    const its = { ...piece, rendered: { ...rendered, audio }, report: { ...report, problems } }
    const { truth } = await blind(its, 'one')
    expect(truth.filter(({ what }) => what === 'found')).toMatchObject([{ code: 'cut_ending' }])
    expect(truth.map(({ at }) => at.lasts)).toEqual([5, 5, 5])
  })

  it('asks about a time beside its own two places, and not over them', async () => {
    // Four seconds of the second section. A place for them begins two before, unless that is taken.
    const hidden = { ...claim('hidden_part', [], 'pad'), at: [{ seconds: 24, lasts: 4 }] }
    const its = { ...piece, report: { ...piece.report, problems: [hidden], remarks: [] } }
    plantOnly({ lead: { level: -12 } })
    const begins = new Set<number>()
    for (const name of ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']) {
      const { truth } = await blind(its, name)
      const [found] = truth.filter(({ what }) => what === 'found')
      const own = truth.filter((each) => each !== found)
      expect(own.filter((each) => overlap(stretchOf(each), stretchOf(found)))).toEqual([])
      begins.add(found.at.seconds)
    }
    expect([...begins].sort()).toEqual([21.9, 23.9])
  })

  it('has two places at the least, however short it is to be', async () => {
    const { truth, audio } = await blind(piece, 'short', { seconds: 8 })
    expect(truth.map(({ what }) => what).sort()).toEqual(['clean', 'spoilt'])
    expect(secondsOf(audio)).toBeCloseTo(besideSounds(2) + 6, 3)
  })

  /** Two times eight bars, with a line that can be bent and a bass under it. */
  const twice = (from: number, over: number): JsonObject => ({
    ...DOUBTFUL,
    sections: {
      A: covered(from, { lead: 'C4 D4 E4 F4 | G4 A4 B4 C5 | D5 E5 F5 G5 | A5 B5 C6 D6' }, over),
      B: covered(from, { bass: bars((bar) => (bar % 3 ? 'C4:4' : 'F3:4')) }, over),
    },
    form: 'A B',
  })

  it('has no clean place where something is said of every bar', async () => {
    const doubted = await unspoilt(twice(1, 8))
    for (const name of ['one', 'two', 'three']) {
      const reel = await blind(doubted, name)
      expect(those(reel, 'spoilt')).toHaveLength(1)
      expect(those(reel, 'clean')).toEqual([])
      expect(those(reel, 'found').length).toBeGreaterThan(1)
      expect(new Set(reel.truth.map(({ at }) => at.lasts)).size).toBe(1)
    }
    // One more that is asked about takes its place, where there is one.
    const often = claim('limited', [1, 5, 9, 13, 17, 21, 25, 29])
    const report = { ...doubted.report, remarks: [often] }
    expect(those(await blind({ ...doubted, report }, 'one'), 'found')).toHaveLength(4)
  })

  it('leaves room for its clean place wherever there is some', async () => {
    // Seven bars of which nothing is said, and one more in which it stops. A place in the middle of
    // the seven leaves too little on both sides.
    const lead = 'C4 D4 E4 F4 | G4 A4 B4 C5 | D5 E5 F5 G5 | A5 B5 C6 D6 | C5 G4 E4 C4 | F4 A4 C5 F5'
    const pad = 'E4:4 | G4:4 | E4:4 | G4:4 | E4:4 | G4:4 | E4:4 | G4:4'
    const narrow = await unspoilt({
      ...DOUBTFUL,
      sections: {
        ...{ A: covered(1, {}, 8) },
        B: { bars: 8, play: { pad, lead: `${lead} | G4 D4 B3 G3 | C4 E4 G4 C5` } },
      },
      form: 'A B',
    })
    for (let n = 1; n <= 12; n += 1) {
      const reel = await blind(narrow, `narrow@${n}`)
      const taken = [...those(reel, 'spoilt'), ...those(reel, 'clean')]
      expect(taken.map(({ at }) => at.seconds).sort()).toEqual([17.9, 23.9])
    }
  })

  it('has what comes late where a note of it begins beside one that is in time', async () => {
    for (const fault of FAULTS) {
      if (fault.name !== 'late') vi.spyOn(fault, 'plant').mockReturnValue(undefined)
    }
    // Four chords, each of them held for four bars. While it is held nobody hears that it came late.
    const pad = ['C4', 'E4', 'C4', 'G4'].map((note) =>
      ['4~', '4~', '4~', '4'].map((beats) => `${note}:${beats}`).join(' | '),
    )
    const lead = Array.from({ length: 16 }, (_, n) => (n % 3 === 1 ? 'r:4' : 'C5:2 E5:2'))
    const held = await unspoilt({
      ...DOUBTFUL,
      parts: { pad: { sound: 'soft' }, lead: { sound: 'felt-piano' } },
      sections: { A: { bars: 16, play: { pad: pad.join(' | '), lead: lead.join(' | ') } } },
      form: 'A',
    })
    expect(held.claims.problems).toEqual([])
    const late: string[] = []
    for (let n = 1; n <= 24; n += 1) {
      const [{ said, at }] = those(await blind(held, `held@${n}`), 'spoilt')
      late.push(said?.split('"')[1] ?? '')
      const begin = held.rendered.parts.map(({ notes }) =>
        notes.some(
          ({ atSec }) => atSec >= at.seconds && atSec < at.seconds + (at.lasts ?? 0) - 0.5,
        ),
      )
      expect(begin, `${said} from ${at.seconds} s`).toEqual([true, true])
    }
    expect(new Set(late)).toEqual(new Set(['pad', 'lead']))
  })

  it('keeps away from what came near as well, and asks nothing about it', async () => {
    const near = await unspoilt(twice(3, 1))
    expect(near.report.problems).toEqual([])
    const where = near.claims.close.flatMap((each) => each.where)
    expect(where.map(({ startSec }) => Math.round(startSec))).toEqual([4, 20])
    for (const name of ['one', 'two', 'three', 'four', 'five', 'six']) {
      const { truth } = await blind(near, name)
      expect(truth.map(({ what }) => what).sort()).toEqual(['clean', 'spoilt'])
      const isNear = truth.filter((place) => where.some((each) => overlap(each, stretchOf(place))))
      expect(isNear).toEqual([])
    }
  })

  it('is none where there is no room for two places', async () => {
    // Four seconds have no place of five, and six have one.
    for (const bars of [2, 3]) {
      const line = (...notes: string[]): string => notes.slice(0, bars).join(' | ')
      const play = { pad: line('C4:4', 'E4:4', 'G4:4'), bass: line('C4:4', 'G3:4', 'C4:4') }
      const short = await unspoilt({
        ...twice(3, 0),
        ...{ form: 'A', sections: { A: { bars, play } } },
      })
      expect(short.report.whole.seconds).toBeLessThan(10)
      expect(await tryBlind(short, 'one')).toEqual({
        wrong: expect.stringMatching(/room/) as unknown,
      })
    }
  })

  it('is not spoilt at one place each time, also where one thing is done to it', async () => {
    plantOnly({ pad: { level: 2 } })
    const spoilt: ReelTruth[] = []
    for (const name of ['one', 'two', 'three', 'four', 'five', 'six']) {
      spoilt.push(...those(await blind(piece, name), 'spoilt'))
    }
    expect(new Set(spoilt.map(({ at }) => at.seconds)).size).toBeGreaterThan(2)
  })

  it('is spoilt elsewhere where nothing came of it the first time', async () => {
    for (const fault of FAULTS) {
      const plant = vi.spyOn(fault, 'plant')
      if (fault.name === 'turned_up') plant.mockReturnValueOnce(undefined)
      else plant.mockReturnValue(undefined)
    }
    expect(those(await blind(piece, 'one'), 'spoilt')).toMatchObject([{ fault: 'turned_up' }])
  })

  it('is none where nothing can be spoilt, or nothing that is heard', async () => {
    const none = { wrong: expect.stringMatching(/spoil/) as unknown }
    for (const fault of FAULTS) vi.spyOn(fault, 'plant').mockReturnValue(undefined)
    expect(await tryBlind(piece, 'one')).toEqual(none)
    // The part that nobody hears goes, which nobody hears. Nor is a tenth of a dB heard anywhere.
    for (const [part, level] of [
      ['ghost', -40],
      ['lead', 0.1],
    ] as const) {
      plantOnly({ [part]: { level } })
      expect(await tryBlind(piece, 'one')).toEqual(none)
    }
  })

  it('is none where it is only heard where something is said, or by itself', async () => {
    // One part covers the other in two bars of each eight, and is next to nothing in the rest.
    const cover = bars((bar) => (bar === 3 || bar === 4 ? 'D4:4' : 'D4:4@1'))
    const faint = await unspoilt({
      ...DOUBTFUL,
      parts: { pad: { sound: 'soft', level: -8 }, cover: { sound: 'cover', level: 12 } },
      sections: { A: covered(3, { cover }), B: covered(3, { cover }) },
      form: 'A B',
    })
    expect(faint.claims.problems.map(({ its, where }) => [its.code, where.length])).toEqual([
      ['hidden_part', 2],
    ])
    const none = { wrong: expect.stringMatching(/spoil/) as unknown }
    plantOnly({ cover: { level: -40 } })
    expect(await tryBlind(faint, 'one')).toEqual(none)
    // The other one is softer everywhere, and beside it there is nothing to tell that by.
    plantOnly({ pad: { level: -14 } })
    expect(await tryBlind(faint, 'one')).toEqual(none)
  })

  it('has its own two places where all is there to hear', async () => {
    // Sixteen seconds that go round, with a part in them that is struck once, from 6.5 to 7.
    const once = await unspoilt({
      ...{ ...DOUBTFUL, form: 'A', loop: true },
      parts: { pad: { sound: 'soft' }, bell: { sound: 'high' } },
      sections: {
        A: {
          bars: 8,
          play: {
            pad: bars((bar) => (bar % 2 ? 'E4:4' : 'G4:4')),
            bell: bars((bar) => (bar === 4 ? 'r:1 C4:1 r:2' : 'r:4')),
          },
        },
      },
    })
    const nothing = { problems: [], remarks: [], close: [] }
    const its = { ...once, claims: nothing, report: { ...once.report, ...nothing } }
    plantOnly({ bell: { level: -12 } })
    const begin = { spoilt: new Set<number>(), clean: new Set<number>() }
    for (const name of ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']) {
      for (const { what, at } of (await blind(its, name)).truth) {
        if (what !== 'found') begin[what].add(at.seconds)
      }
    }
    // Of the place from 1.9 to 6.9 the last alone would be spoilt, and the one from 11.9 has no end.
    expect([...begin.spoilt].sort()).toEqual([3.9, 5.9])
    expect([...begin.clean].sort()).toEqual([0, 9.9])
  })
})
