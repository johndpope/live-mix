// What a person is asked about a sound, and which seconds of it they hear for
// that. "Yes" has to agree with the report wherever it is asked, or the answers
// say the opposite of what was heard.

import { type NoTo } from '../listening/answered'
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { seededRandom } from '../../core/clips/chance'
import { type JsonObject } from '../../core/json'
import { decodeWav, encodeWav, type PlanarAudio } from '../../core/render/encode'
import { setAssetReader } from '../../dsp/assets'
import { type Fault, FAULTS } from '../faults'
import { rest } from '../faults/silences'
import { issueLine } from '../issues'
import { isAlike } from '../listening/alike'
import { type BlindReel, blindReel, type Unspoilt } from '../listening/blind-reel'
import { type ReelTruth } from '../listening/kept'
import { besideSounds, excerpt, lineUp } from '../listening/line-up'
import { type Claim, questionOf, questionOfAll, questionOfWhole } from '../listening/questions'
import { type Choice, choose, cutOut, momentIn, type Source, type Wanted } from '../listening/reel'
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
import { finderOf, hiss, pieceOf, recording, STRICT, take, tone } from './piece-support'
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
    ['clash', ['lead', 'keys'], 'Do the notes of the lead and the keys clash here?'],
    ['clash_in_part', ['keys'], 'Do two notes of the keys clash with each other here?'],
    ['chord_rings_on', ['keys', 'bass'], 'Do the notes of the keys ring on for too long here?'],
    [
      'overtone_clash',
      ['bass', 'lead'],
      'Does something in the sound of the bass clash with the lead here?',
    ],
    ['out_of_tune', ['lead', 'keys'], 'Do you find the lead out of tune with the rest here?'],
    ['tone_outside', ['lead'], 'Does a note of the lead sound wrong here?'],
    ['unwritten_notes', ['bells'], 'Do the notes of the bells sound like the wrong ones here?'],
    ['wrong_notes', ['lead'], 'Does a note of the lead sound wrong here?'],
    ['rubbing_notes', ['lead'], 'Does a note of the lead clash with the others here?'],
    ['low_thirds', ['keys'], 'Do the low notes of the keys sound muddy here?'],
    ['drum_off_key', ['hats'], 'Does something in the hats ring out of tune here?'],
    ['muddy_pedal', ['keys'], 'Do the low notes of the keys ring on for too long here?'],
    ['close_tones', ['keys'], 'Do the notes of the keys clash here?'],
    ['limited', [], 'Do the hits sound pressed flat here?'],
    ['too_peaky', [], 'Do the hits sound pressed flat here?'],
    ['lopsided', [], 'Is there too much bass here?'],
    ['wet', [], 'Does one note ring on into the next here, as if the room were too big?'],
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
    ['ringing_stroke', ['drums'], 'Do you hear a short tick in the drums that sticks out here?'],
    ['held_noise', ['rain'], 'Is there a noise under it here that you would rather not hear?'],
    ['off_the_beat', ['guitar'], 'Does the guitar come too early or too late here?'],
    ['hollow', ['keys'], 'Is it empty here each time between the chords of the keys?'],
    ['bare_tone', ['lead'], 'Is the lead as plain as a whistle to you here?'],
    ['low_note_stops', ['bass'], 'Does the bass stop too early here, before the rest?'],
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

  it('names the parts that are meant at that time, where those are not all', () => {
    const asked = (at: Moment) => questionOf(claim('one_bar', [43.2], 'kick', 'hats'), at, report)
    expect(asked(AT)).toContain('in the kick or the hats?')
    expect(asked({ ...AT, parts: ['kick'] })).toContain('in the kick?')
    const clash = claim('clash', [43.2], 'lead', 'keys', 'pad')
    expect(questionOf(clash, { ...AT, parts: ['lead', 'pad'] }, report)).toBe(
      'Do the notes of the lead and the pad clash here?',
    )
  })

  it('is there for every code but those that are true of all of a sound, or of all that a part plays', () => {
    const codes = [...Object.keys(PROBLEMS), ...Object.keys(REMARKS)] as Code[]
    const said = codes.map((code) => claim(code, [43.2], 'keys', 'bass') as Claim)
    const without = said.filter((each) => questionOf(each, AT, report) === undefined)
    expect(without.map(({ code }) => code)).toEqual([
      // A speaker of its own is no place in it, and what is said of a rehearsal is said of all of it.
      ...[
        'silent',
        'one_sided',
        'gone_in_mono',
        'missing',
        'never_heard',
        'covered_line',
        'held_down',
        'cut_music',
        'gap_in_music',
      ],
      ...['struck_at_once', 'one_touch', 'no_figure', 'bare'],
      ...['dark', 'dry', 'clean', 'narrow', 'one_loudness', 'all_play', 'as_made'],
    ])
    expect(codes).toHaveLength(ASKED.length + without.length)
    // Those have one about all of it.
    expect(said.filter((each) => questionOfAll(each) !== undefined)).toEqual(without)
  })

  it.each([
    ['silent', 'Do you miss "keys" in it?'],
    ['one_sided', 'Does nearly all of it come from one side, left or right?'],
    ['gone_in_mono', 'Do you miss the keys when you play it on one speaker?'],
    ['struck_at_once', 'Do the chords of the keys sound to you as if a machine strikes them?'],
    ['one_touch', 'Do the notes of the keys sound too even to you, all about as loud?'],
    [
      'no_figure',
      'Over these drums, do you miss a rhythm in the chords of the keys that comes back?',
    ],
    ['bare', 'Over these drums, does it sound empty to you between the chords of the keys?'],
    ['dark', 'Does all of it sound dark to you, as if from behind a curtain?'],
    ['dry', 'Does all of it sound dry to you, as if there were no room around it?'],
    ['clean', 'Does all of it sound too clean to you, with nothing rough or warm in it?'],
    ['narrow', 'Does all of it sound narrow to you, as if it came from one spot?'],
    ['one_loudness', 'Does it stay equally loud to you, from beginning to end?'],
    ['all_play', 'Do you miss a stretch of it in which something stays out for a while?'],
    ['missing', 'Do you miss a sound in it that should be there?'],
    ['never_heard', 'Do you miss "keys" in it?'],
    ['covered_line', 'Is "keys" hard to understand in it?'],
    ['held_down', 'Does all else in it duck away for a moment when something loud comes?'],
    ['cut_music', 'Does the music "keys" break off before it has come to an end?'],
    ['gap_in_music', 'Does the music "keys" all but stop for a while in it?'],
    ['as_made', 'Does anything in it sound otherwise than it was meant to?'],
  ] as const)(
    'about all of a sound of which %s is said agrees with the report as well',
    (code, question) => {
      expect(questionOfAll(claim(code, [], 'keys'))).toBe(question)
    },
  )

  it('about something with no sound is of that alone in a game, and of all of it in a piece', () => {
    const asked = (...of: string[]) => questionOfAll(claim('silent', [], ...of))
    expect(asked('sounds.door', 'lines.hello')).toBe(
      'Do you miss "sounds.door" or "lines.hello" in it?',
    )
    expect(asked()).toBe('Is there nothing to hear in it, from beginning to end?')
  })

  it('on what one speaker leaves is about all of it where no part is named', () => {
    expect(questionOfAll(claim('gone_in_mono', []))).toBe(
      'Is most of it gone when you play it on one speaker?',
    )
  })

  it('about all of a sound is what a place would be asked, with nothing on where that is', () => {
    const otherwise: Partial<Record<Code, string>> = {
      empty_section: 'Is it silent for too long anywhere in it?',
      silence_inside: 'Is it silent for too long anywhere in it?',
      silence_before: 'Is it silent for too long before it begins?',
      cut_ending: 'Does it stop too suddenly?',
      sudden_end: 'Does it stop too suddenly?',
      same_again: 'Do you hear the same too often in it?',
      one_bar: 'Do you miss a change in the hats?',
    }
    for (const [code, parts, question] of ASKED) {
      const its = claim(code, [43.2], ...parts) as Claim
      // Whether it has a time makes no difference.
      const asked = [its, { ...its, at: undefined }].map((each) => questionOfWhole(each, report))
      const wanted = otherwise[code] ?? question.replace(' here', '')
      expect(asked).toEqual([wanted, wanted])
      expect(wanted).toMatch(/^[A-Z](?:(?! here\b)[^\n_\d]){10,90}\?$/)
    }
    // What is true of all of it is asked as it is anyhow.
    const dry = claim('dry')
    expect(questionOfWhole(dry, report)).toBe(questionOfAll(dry))
  })

  it('about the balance of all of a sound is of each band that is told of, beside recordings of theirs', () => {
    const asked = (
      balance: readonly number[],
      ...past: readonly [figure: string, by: number][]
    ) => {
      const outside = past.map(([figure, by]) => ({ figure, by }))
      const profile = { title: 'some', of: 3, balance: [], outside, near: [] }
      const whole = { ...reportOf().whole, balance }
      return questionOfWhole(
        claim('lopsided'),
        reportOf({ whole, ...(past.length > 0 && { profile }) }),
      )
    }
    const rumbles = [14, 0, 0, 0, 0, 0, 12]
    expect(asked(rumbles)).toBe('Does it rumble too much, or is there too much hiss?')
    expect(asked(rumbles, ['bass', 3.4])).toBe('Is there too much bass?')
    expect(
      asked(rumbles, ['highs', 3], ['mids', -5], ['air', 3], ['mids', 2], ['loudness', 4]),
    ).toBe(
      'Does it sound boxed in, as if through a telephone, or does it sound too sharp, or is there too much hiss?',
    )
    expect(asked([])).toBeUndefined()
  })

  it('about all that some parts play names three of them at the most', () => {
    const asked = (...parts: string[]) => questionOfAll(claim('one_touch', [], ...parts))
    expect(asked('keys', 'bass')).toContain('the notes of the keys or the bass sound')
    expect(asked('keys', 'bass', 'pad', 'bell')).toContain(
      'of the keys, the bass, the pad or another part sound',
    )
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

    it('names who plays it in the first bar of a section that has just been played', () => {
      const first = [...strange, { ...NOTE, part: 'horn', section: 'B', bar: 1, beat: 2.5 }]
      expect(heardAt(17, 2.5, first)[0]).toBe('Does a note of the horn sound wrong here?')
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

const asking = (report: Report, source: Source, more: Partial<Wanted> = {}): Choice =>
  choose(report, source, { seconds: 25, ...more })

/**
 * Which times are asked about, in the order of their numbers. Each is held to
 * be in its place: a little after it begins, and with as much of it as an ear
 * needs. A section that comes again is heard from its first beat on.
 */
function timesOf({ asked }: Choice, claims: readonly Claim[]): number[] {
  return asked.map(({ claim: { code }, at, startSec, endSec }) => {
    const all = claims.flatMap((each) => (each.code === code ? (each.at ?? []) : []))
    const inside = all.filter(({ seconds }) => seconds >= startSec && seconds < endSec)
    const where = `${code} from ${startSec} to ${endSec}`
    expect(inside, where).toHaveLength(1)
    const [{ seconds, lasts = 0 }] = inside
    expect(at.seconds).toBe(seconds)
    expect(endSec - seconds, where).toBeGreaterThanOrEqual(Math.min(2, lasts))
    const before = seconds - startSec
    if (startSec > 0 && code !== 'same_again') expect(before, where).toBeGreaterThan(0.299)
    expect(before, where).toBeLessThan(1.601)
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

  it('are only as long as leaves room for the next thing, before anything is asked about again', () => {
    // The next section begins 4.4 seconds after the first of the notes.
    const [wrong, again] = [claim('wrong_notes', [33.6, 10.5], 'lead'), claim('same_again', [38])]
    const choice = asking(saying([wrong, again]), source)
    expect(timesOf(choice, [wrong, again])).toEqual([33.6, 38, 10.5])
    expect(choice.left).toEqual([])
    const [{ startSec, endSec }] = choice.asked
    expect(endSec - startSec).toBeGreaterThan(4)
  })

  it('ask about no less where the reel is to be longer, and leave nothing out while its seconds are free', () => {
    const random = seededRandom(1, 'some claims')
    const codes = ['hidden_part', 'wrong_notes', 'low_thirds', 'limited', 'one_bar', 'silent_part']
    for (let n = 0; n < 40; n += 1) {
      // Up to nine things within half a minute, where one is often near another.
      const claims = Array.from({ length: 3 + Math.floor(random() * 7) }, (_, index) => ({
        ...claim(codes[index % codes.length] as Code, [], `part ${index}`),
        at: Array.from({ length: 1 + Math.floor(random() * 3) }, () => ({
          ...{ seconds: Math.round(300 * random()) / 10, lasts: Math.ceil(40 * random()) / 10 },
        })),
      })) as Claim[]
      let most = 0
      for (let seconds = 8; seconds <= 60; seconds += 4) {
        const { asked, left } = asking(saying(claims), source, { seconds })
        const things = new Set(asked.map((place) => place.claim)).size
        expect(things, `of ${n} in ${seconds} s`).toBeGreaterThanOrEqual(most)
        expect(things + left.length).toBe(claims.length)
        most = things
        // One more of the shortest would not fit beside them.
        const lasts = asked.reduce((sum, { startSec, endSec }) => sum + endSec - startSec, 0)
        const isFull = lasts + 3 + besideSounds(asked.length + 1) > seconds
        for (const { number } of left) expect(number !== undefined || isFull).toBe(true)
      }
    }
  })

  describe('ask about one thing each', () => {
    it('so what lies where another is asked about is left out, with where that is', () => {
      const [crowded, rubbing] = [
        claim('crowded_low_end', [100], 'pad', 'bass'),
        claim('rubbing_notes', [100.5], 'keys'),
      ]
      const { asked, left } = asking(saying([crowded, claim('limited', [20]), rubbing]), source)
      expect(asked.map(({ claim: { code } }) => code)).toEqual(['crowded_low_end', 'limited'])
      expect(left).toEqual([
        {
          ...{ claim: rubbing, at: { seconds: 100.5, lasts: 2 }, name: 'rubbing_notes' },
          ...{ number: 1, isHeard: true },
        },
      ])
    })

    it('and it is heard there where a second of it is, wherever that began', () => {
      const place = { ...claim('crowded_low_end', [], 'pad', 'bass') }
      const heardAt = (seconds: number, lasts: number): (readonly unknown[])[] => {
        const other = { ...claim('low_thirds', [], 'keys'), at: [{ seconds, lasts }] }
        const crowded = { ...place, at: [{ seconds: 100, lasts: 2 }] }
        const { asked, left } = asking(saying([crowded, other]), source)
        expect(asked.map(({ claim: { code } }) => code)).toEqual(['crowded_low_end'])
        const [{ startSec, endSec }] = asked
        expect([startSec, endSec]).toEqual([98.9, 103.9])
        return left.map(({ number, isHeard }) => [number, isHeard])
      }
      expect(heardAt(100.6, 8)).toEqual([[1, true]])
      expect(heardAt(100.3, 0.1)).toEqual([[1, true]])
      // From long before the place to long after it.
      expect(heardAt(98.2, 40)).toEqual([[1, true]])
    })

    it('and what begins too soon after a place for one of its own is said to', () => {
      const soft = (name: string, seconds: number, lasts: number) => ({
        ...{ ...claim('hidden_part', [], name), at: [{ seconds, lasts }] },
      })
      // With four more to ask about each has 3.6 seconds, and half a second of the one is all there is of it.
      const [first, second] = [soft('pad', 100, 0.5), soft('choir', 101.8, 2)]
      const others = [20, 40, 60, 140].map((seconds, index) => soft(`part ${index}`, seconds, 1))
      const { asked, left } = asking(saying([...others, first, second]), source)
      expect(asked.map((place) => place.claim)).toEqual([...others, first])
      expect(asked[4]).toMatchObject({ startSec: 98.9, endSec: 102.5 })
      expect(left).toEqual([
        { claim: second, at: second.at[0], name: 'hidden_part choir', number: 5 },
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
    // The one has just the room before the first of the places, and the other is after them.
    const claims = [30, 50, 70, 90, 110, 26, 130].map((seconds) =>
      claim('hidden_part', [seconds, seconds + 6], 'pad'),
    )
    const { asked, left } = asking(saying(claims), source)
    expect(asked).toHaveLength(5)
    expect(asked[0]).toMatchObject({ startSec: 28.9, endSec: 32.5 })
    // By that name the others are asked about as well: there is one for each of them once less is.
    const name = 'hidden_part pad'
    expect(left).toEqual([
      { claim: claims[5], at: { seconds: 26, lasts: 2 }, name },
      { claim: claims[6], at: { seconds: 130, lasts: 2 }, name },
    ])
  })

  it('are of what is left out by its name, call after call, until all of it was asked about', () => {
    // Seven parts that nobody hears in the same two bars, and a remark about one of them.
    const soft = ['pad', 'choir', 'bell', 'harp', 'horn', 'flute', 'reed'].map((name, index) => ({
      ...{ ...claim('silent_part', [], name), at: [{ seconds: 100 + index / 10, lasts: 4 }] },
    }))
    const all: readonly Claim[] = [...soft, claim('one_bar', [100.2], 'bell')]
    const met = new Set<Claim>()
    let only: string[] | undefined
    for (let calls = 1; calls <= all.length; calls += 1) {
      const { asked, left } = asking(saying(all), source, { only })
      for (const place of asked) met.add(place.claim)
      expect(met.size).toBe(calls)
      expect(met.size + left.length).toBe(all.length)
      only = left.flatMap(({ name }) => name ?? [])
      expect(only).toHaveLength(left.length)
    }
    expect(only).toEqual([])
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

  it('are of one part, or of one section, where it is asked for with that after its code', () => {
    const when = (seconds: number, section: string) => ({ at: [{ seconds, lasts: 2, section }] })
    const claims = [
      { ...claim('hidden_part', [], 'pad', 'organ'), ...when(40, 'A') },
      { ...claim('hidden_part', [], 'choir', 'organ'), ...when(60, 'B') },
      { ...claim('crowded_low_end', [], 'choir', 'bass'), ...when(80, 'B') },
      { ...claim('same_again'), ...when(108, 'C') },
      { ...claim('same_again'), ...when(144, 'D') },
    ]
    const askedBy = (...only: string[]): number[] =>
      asking(saying(claims), source, { only }).asked.map(({ at }) => at.seconds)
    expect(askedBy('hidden_part')).toEqual([40, 60])
    expect(askedBy('hidden_part choir')).toEqual([60])
    expect(askedBy('hidden_part A')).toEqual([40])
    expect(askedBy('hidden_part choir B', 'same_again D')).toEqual([60, 144])
    expect(askedBy('crowded_low_end choir')).toEqual([80])
    expect(askedBy('crowded_low_end bass')).toEqual([80])
    // What covers a part is none that is hidden, and nothing is found by a part of its name.
    expect(askedBy('hidden_part organ')).toEqual([])
    expect(askedBy('hidden_part choir A', 'hidden', 'choir')).toEqual([])
  })

  it('are those in one section alone where that is named, the worst of them first', () => {
    const when = (seconds: number, section: string) => ({ seconds, lasts: 2, section })
    // A report names each section in which a part is hidden, and keeps three times.
    const pad = {
      ...claim('hidden_part', [], 'pad', 'organ'),
      ...{ sections: ['A', 'B', 'C'], at: [when(60, 'B'), when(40, 'A'), when(80, 'B')] },
    }
    const keys = { ...claim('low_thirds', [], 'keys'), at: [when(100, 'A'), when(120, 'B')] }
    const askedBy = (only: readonly string[], seconds = 25): number[] =>
      timesOf(asking(saying([pad, keys]), source, { seconds, only }), [pad, keys])
    expect(askedBy(['hidden_part A'])).toEqual([40])
    expect(askedBy(['hidden_part pad B'])).toEqual([60, 80])
    expect(askedBy(['hidden_part A', 'low_thirds B'])).toEqual([40, 120])
    // Its own code asks about all of it, whatever else is named.
    expect(askedBy(['hidden_part A', 'hidden_part'])).toEqual([60, 40, 80])
    // Where there is room for one place, it is that of the problem.
    expect(askedBy(['low_thirds', 'hidden_part A'], 8)).toEqual([40])
    // Nothing can be asked in a section that has none of the times.
    expect(askedBy(['hidden_part C', 'hidden_part pad C'])).toEqual([])
  })

  describe('of what they said no to before', () => {
    const when = (seconds: number, section: string) => ({ seconds, lasts: 2, section })
    const pad = { ...claim('hidden_part', [], 'pad', 'organ'), at: [when(40, 'A'), when(60, 'B')] }
    const choir = { ...claim('hidden_part', [], 'choir', 'organ'), at: [when(80, 'B')] }
    const keys = { ...claim('low_thirds', [], 'keys'), at: [when(100, 'B')] }
    const claims: readonly Claim[] = [pad, choir, keys]

    /** What they said no to: at these seconds that very place, and at those another one like it. */
    const noAt =
      (here: readonly number[], elsewhere: readonly number[] = []): NoTo =>
      (_, { seconds } = { seconds: NaN }) =>
        [here, elsewhere].some((all) => all.includes(seconds))
          ? { of: `piece@${seconds}`, isHere: here.includes(seconds) }
          : undefined

    it('are those that are like it elsewhere, once there is nothing else to ask', () => {
      /** The first that is asked about, of a file that has room for one, and all in their turn. */
      const inTurn = (...elsewhere: readonly number[]): readonly number[][] =>
        [8, 25].map((seconds) => {
          const choice = asking(saying(claims), source, { seconds, saidTo: noAt([], elsewhere) })
          expect(choice.denied).toEqual([])
          return timesOf(choice, claims)
        })
      expect(inTurn()).toEqual([[40], [40, 80, 100, 60]])
      expect(inTurn(40, 60)).toEqual([[80], [80, 100, 40, 60]])
      expect(inTurn(40)).toEqual([[80], [80, 100, 60, 40]])
      expect(inTurn(60, 80)).toEqual([[40], [40, 100, 80, 60]])
      expect(inTurn(40, 60, 80)).toEqual([[100], [100, 40, 80, 60]])
    })

    it('are none of that very place, which leaves the others their room', () => {
      const { asked, left, denied } = asking(saying(claims), source, {
        ...{ seconds: 8, saidTo: noAt([40, 80]) },
      })
      expect(asked.map(({ at }) => at.seconds)).toEqual([100])
      // The pad is asked about at its other time, once there is room for that.
      expect(left).toEqual([{ claim: pad, at: when(60, 'B'), name: 'hidden_part pad' }])
      expect(denied).toEqual([
        { claim: pad, at: when(40, 'A'), of: 'piece@40' },
        { claim: choir, at: when(80, 'B'), of: 'piece@80', name: 'hidden_part choir' },
      ])
    })

    it('are told of each time by itself where others of the same thing are still asked about', () => {
      const its = { ...pad, at: [when(40, 'A'), when(60, 'B'), when(120, 'B')] }
      const asked = (noTo: NoTo) => {
        const choice = asking(saying([its, keys]), source, { saidTo: noTo })
        return [timesOf(choice, [its, keys]), choice.denied]
      }
      // For one time of a thing that is asked about at another no call is offered.
      expect(asked(noAt([60]))).toEqual([
        [40, 100, 120],
        [{ claim: its, at: when(60, 'B'), of: 'piece@60' }],
      ])
      expect(asked(noAt([40, 120]))).toEqual([
        [100, 60],
        [
          { claim: its, at: when(40, 'A'), of: 'piece@40' },
          { claim: its, at: when(120, 'B'), of: 'piece@120' },
        ],
      ])
      // One of all of its times is told once, by the time at which it is worst.
      expect(asked(noAt([40, 60, 120]))).toEqual([
        [100],
        [{ claim: its, at: when(40, 'A'), of: 'piece@40', name: 'hidden_part' }],
      ])
    })

    it('are none of a name that is asked for either, unless they said no to all that it names', () => {
      const bell = { ...claim('hidden_part', [140], 'bell', 'organ') }
      const by = (only: readonly string[], ...noes: readonly number[]) => {
        const report = saying(claims, [bell])
        const choice = asking(report, source, { only, saidTo: noAt(noes) })
        expect(choice.left).toEqual([])
        return [
          timesOf(choice, [...claims, bell]),
          choice.denied.map(({ at, name }) => [at?.seconds, name]),
        ]
      }
      expect(by(['hidden_part pad'], 40)).toEqual([[60], [[40, undefined]]])
      expect(by(['hidden_part pad'], 40, 60)).toEqual([[40, 60], []])
      // The choir and the bell go by that name as well, and one of those was only near to it.
      expect(by(['hidden_part'], 40, 60)).toEqual([[80, 140], [[40, 'hidden_part pad']]])
      expect(by(['hidden_part'], 40, 60, 80)).toEqual([
        [140],
        [
          [40, 'hidden_part pad'],
          [80, 'hidden_part choir'],
        ],
      ])
      expect(by(['hidden_part'], 40, 60, 80, 140)).toEqual([[40, 80, 140, 60], []])
      // Each name is taken by itself.
      expect(by(['hidden_part', 'low_thirds'], 40, 60, 100)).toEqual([
        [80, 100, 140],
        [[40, 'hidden_part pad']],
      ])
      expect(by(['hidden_part', 'hidden_part pad'], 40, 60)).toEqual([[40, 80, 140, 60], []])
    })

    it('are those in a section again where that is named and they said no to each of its times', () => {
      const its = { ...pad, at: [when(40, 'A'), when(60, 'B'), when(120, 'B')] }
      const by = (only: readonly string[], ...noes: readonly number[]) => {
        const said = [its, choir, keys]
        const choice = asking(saying(said), source, { only, saidTo: noAt(noes) })
        return [timesOf(choice, said), choice.denied.map(({ at, name }) => [at?.seconds, name])]
      }
      // Another one is still to be asked about in B, so by its code alone it is left out.
      expect(by(['hidden_part pad'], 40)).toEqual([[60, 120], [[40, undefined]]])
      expect(by(['hidden_part pad A'], 40)).toEqual([[40], []])
      expect(by(['hidden_part A'], 40)).toEqual([[40], []])
      expect(by(['hidden_part pad', 'hidden_part A'], 40)).toEqual([[40, 60, 120], []])
      // Beside a name that asks about it everywhere, the section brings back what is in there alone.
      expect(by(['hidden_part pad', 'hidden_part A'], 40, 60)).toEqual([
        [40, 120],
        [[60, undefined]],
      ])
      // Something is left to ask in B, by the pad at first and then by the choir, which has that name too.
      expect(by(['hidden_part pad B'], 60)).toEqual([[120], [[60, undefined]]])
      expect(by(['hidden_part pad B'], 60, 120)).toEqual([[60, 120], []])
      expect(by(['hidden_part B'], 60, 120)).toEqual([
        [80],
        [
          [60, undefined],
          [120, undefined],
        ],
      ])
      expect(by(['hidden_part B'], 60, 120, 80)).toEqual([[60, 80, 120], []])
      // By the name of a section nothing is asked elsewhere, also once they have said no to all of it.
      expect(by(['hidden_part pad A'], 40, 60)).toEqual([[40], []])
      expect(by(['hidden_part pad A'], 40, 60, 120)).toEqual([[40], []])
      // And what is left out is told by its time in there.
      expect(by(['hidden_part B'], 40, 60, 120)).toEqual([[80], [[60, 'hidden_part pad']]])
    })

    it('are named by what asks about them alone, beside all that is asked and all that is left', () => {
      const denied = (noTo: NoTo, its: readonly Claim[] = claims, seconds = 25) =>
        asking(saying(its), source, { seconds, saidTo: noTo }).denied.map((each) => each.name)
      expect(denied(noAt([40, 60, 80, 100]))).toEqual(['hidden_part', 'hidden_part', 'low_thirds'])
      expect(denied(noAt([80]))).toEqual(['hidden_part choir'])
      const more = { ...pad, at: [when(120, 'A')] }
      // Nothing asks about one of the two alone. Of what there is no room for the same is so.
      expect(denied(noAt([120]), [pad, more])).toEqual([undefined])
      expect(denied(noAt([120]), [keys, pad, more], 8)).toEqual([undefined])
      // The name of a section is that of all that is hidden there, also where that was not asked for.
      const [later, harp] = [
        { ...pad, at: [when(60, 'B')] },
        { ...claim('hidden_part', [], 'harp', 'organ'), at: [when(140, 'A')] },
      ]
      const only = ['hidden_part pad']
      const named = (...its: readonly Claim[]) =>
        asking(saying(its), source, { only, saidTo: noAt([120]) }).denied.map((each) => each.name)
      expect(named(later, more)).toEqual(['hidden_part A'])
      expect(named(later, more, harp)).toEqual(['hidden_part pad A'])
      // What was asked for in one section goes by no name of another, which would ask there.
      const twin = { ...pad, at: [when(120, 'B')] }
      const inB = { only: ['hidden_part B'], saidTo: noAt([40, 60]) }
      expect(asking(saying([pad, twin]), source, inB).denied).toEqual([
        { claim: pad, at: when(60, 'B'), of: 'piece@60' },
      ])
    })

    it('are not asked about by the name that is offered for another time of the same thing', () => {
      const low = (at: readonly Moment[], ...parts: string[]) => ({
        ...{ ...claim('crowded_low_end', [], ...parts), at },
      })
      const [one, two] = [
        low([when(20, 'A'), when(30, 'B')], 'pad', 'bass'),
        low([when(60, 'A'), when(70, 'B')], 'bass', 'keys'),
      ]
      /** The name of the third pair, of which they said no to one time, and what a call with it asks about. */
      const offered = (its: Claim, seconds: number): readonly unknown[] => {
        const report = saying([one, two, its])
        const more = { saidTo: noAt([140]) }
        const { left } = asking(report, source, { ...more, seconds })
        expect(left.map((each) => [each.claim, each.at.seconds])).toEqual([[its, 100]])
        const [{ name = '' }] = left
        return [name, timesOf(asking(report, source, { ...more, only: [name] }), [one, two, its])]
      }
      const pair = (...at: readonly Moment[]) => low(at, 'pad', 'keys')
      expect(offered(pair(when(140, 'D'), when(100, 'C')), 12)).toEqual([
        ...['crowded_low_end C', [100]],
      ])
      // Where the others have every name of it, one that asks about as little else as can be.
      const [open, closed] = [when(100, 'B'), when(140, 'D')]
      for (const its of [pair(closed, open), pair(open, closed)]) {
        expect(offered(its, 12)).toEqual(['crowded_low_end keys B', [70, 100]])
      }
    })

    it('are none of what is true of all of it either', () => {
      const [dry, clean] = [claim('dry'), claim('clean')]
      const noTo: NoTo = (its, at) =>
        its === dry && at === undefined ? { of: 'piece@1', isHere: true } : undefined
      const { ofAll, denied } = asking(saying([dry, keys, clean]), source, { saidTo: noTo })
      expect(ofAll).toEqual([clean])
      expect(denied).toEqual([{ claim: dry, of: 'piece@1', name: 'dry' }])
    })
  })

  describe('begin', () => {
    /** Where the place begins that asks about this, and what the piece has there. */
    const begins = (its: Claim, from: Source = source) => {
      const choice = asking(saying([its]), from)
      timesOf(choice, [its])
      const [place] = choice.asked
      const { seconds, section, bar } = momentIn(place, from)
      expect(seconds).toBe(place.startSec)
      return { startSec: seconds, section, bar }
    }
    const at = (seconds: number, lasts: number, code: Code = 'wrong_notes') =>
      ({ ...claim(code, [], 'keys'), at: [{ seconds, lasts }] }) as Claim

    it('on the bar line before, where one is near', () => {
      expect(begins(at(41.5, 0.5))).toEqual({ startSec: 39.9, section: 'A', bar: 21 })
    })

    it('a beat or two before what is on the first beat of a bar, so that something comes before it', async () => {
      expect(begins(at(44, 0.1))).toEqual({ startSec: 42.9, section: 'A', bar: 22 })
      const slow = await sourceOf({ tempo: 60, sections: { A: { bars: 10 } }, form: 'A A A' })
      expect(begins(at(40, 4, 'hidden_part'), slow)).toEqual({
        ...{ startSec: 38.9, section: 'A', bar: 10 },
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

    it('no later where it asks about more than it has room for', () => {
      const starts = beginsAt([20, 40, 60, 80, 100], 16, source)
      expect(starts).toEqual([18.9, 38.9, 58.9, 78.9, 98.9])
    })

    it('no sooner than two seconds of it are heard, where a place is as short as any', () => {
      const startsOf = (lasts: number): number[] => {
        const claims = [21.5, 41.5, 61.5, 81.5, 101.5].map((each) => at(each, lasts))
        const { asked } = asking(saying(claims), source, { seconds: 22 })
        for (const { startSec, endSec } of asked) expect(endSec - startSec).toBeCloseTo(3, 6)
        return asked.map(({ startSec }) => startSec)
      }
      expect(startsOf(0.5)).toEqual([19.9, 39.9, 59.9, 79.9, 99.9])
      expect(startsOf(4)).toEqual([20.9, 40.9, 60.9, 80.9, 100.9])
    })

    it('on a beat, where the bar line leaves less than a second after it', async () => {
      const waltz = await sourceOf({
        ...{ tempo: 60, meter: '3/4', sections: { A: { bars: 40 } }, form: 'A' },
      })
      // Bars of three seconds, and something in the last third of a second of each fifth one.
      const starts = beginsAt([14.7, 29.7, 44.7, 59.7, 74.7], 0.1, waltz)
      expect(starts).toEqual([13.9, 28.9, 43.9, 58.9, 73.9])
    })

    it('a second before, in a sound without bars', () => {
      const { asked } = asking(saying([claim('clipped', [40.5])]), { seconds: 180 })
      expect(asked[0]).toMatchObject({
        startSec: 39.5,
        endSec: 44.5,
        at: { seconds: 40.5, lasts: 2 },
      })
    })

    it('a moment before, where another place goes on until then', () => {
      const claims = [claim('clipped', [40.5, 45])]
      const { asked } = asking(saying(claims), { seconds: 180 })
      expect(asked.map(({ startSec, endSec }) => [startSec, endSec])).toEqual([
        [39.5, 44.5],
        [44.7, 49.7],
      ])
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
      const claims = [claim('hidden_part', [110.5], 'pad'), again]
      const { asked, left } = asking(saying(claims), source)
      expect(asked.map(({ claim: { code } }) => code)).toEqual(['hidden_part'])
      expect(left.map((each) => each.claim)).toEqual([again])
      // Where its bars are not known it begins there as well.
      const { asked: bare } = asking(saying([again]), { seconds: 180 })
      expect(bare.map(({ startSec }) => startSec)).toEqual([107.9])
    })

    it('with what is heard before a silence, and with the sound where that begins with one', async () => {
      const slow = await sourceOf({ tempo: 60, sections: { A: { bars: 10 } }, form: 'A A A' })
      for (const code of ['empty_section', 'silence_inside'] as const) {
        expect(begins(at(40, 12, code), slow).startSec, code).toBe(38.9)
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
      // As much as an ear needs, and no more: what is asked about is heard early in it.
      [38.2, seconds],
    ])
    const sound = noiseOf(seconds)
    const [first, last] = asked.map((each) => cutOut(sound, [each]).channels[1])
    expect(first).toContain(sound.channels[1][0])
    expect(last).toContain(sound.channels[1].at(-1))
    // Also where every place is as short as any: the last of them goes on for that rest of a tenth.
    const more = [0.1, 8, 16, 24].map((each) => claim('clipped', [each]))
    const short = asking(
      saying([...more, claim('cut_ending', [39.3])]),
      { seconds },
      { seconds: 22 },
    )
    expect(short.asked.map(({ startSec, endSec }) => [startSec, endSec])).toEqual([
      ...[
        [0, 3],
        [7, 10],
        [15, 18],
        [23, 26],
      ],
      [38.2, seconds],
    ])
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

describe('two sounds', () => {
  const sound = noiseOf(3)
  /** The same sound, once this was done to each of its samples. */
  const but = (at: (x: number, sec: number, side: number) => number): PlanarAudio => ({
    ...sound,
    channels: sound.channels.map((channel, side) => channel.map((x, i) => at(x, i / 8000, side))),
  })

  it('are one where one of them went through a file of 16 bits', () => {
    expect(isAlike(sound, decodeWav(encodeWav(sound, { bitDepth: 16 })))).toBe(true)
    const none = but(() => 0)
    expect(isAlike(none, none)).toBe(true)
  })

  it('are two where they differ for a tenth of a second in one channel, or a little everywhere', () => {
    const knocked = but((x, sec, side) => (side === 1 && sec >= 2 && sec < 2.1 ? 0.99 * x : x))
    expect(isAlike(sound, knocked)).toBe(false)
    expect(isAlike(knocked, sound)).toBe(false)
    expect(
      isAlike(
        sound,
        but((x) => 0.99 * x),
      ),
    ).toBe(false)
  })

  it('are two where one goes on for longer, has another rate or has one channel', () => {
    const { channels, sampleRate } = sound
    const longer = channels.map((channel) => Float32Array.of(...channel, 0))
    for (const other of [
      { channels: longer, sampleRate },
      { channels, sampleRate: 2 * sampleRate },
      { channels: channels.slice(0, 1), sampleRate },
    ]) {
      expect(isAlike(sound, other)).toBe(false)
      expect(isAlike(other, sound)).toBe(false)
    }
  })
})

// --- A blind one ----------------------------------------------------------------------

/** A sound that goes on for as long as it is held. */
const lasting = (id: string, at: (sec: number) => number) =>
  recording(
    id,
    { seconds: 8, note: 60, takes: () => Promise.resolve([take(8, at)]) },
    { role: 'pad' },
  )

/** A tone. At its own note it is as high as `hz`. */
const hum = (id: string, hz: number) => lasting(id, tone(hz, 0.2))

/** What a noise has between 40 and 400 Hz. No tone is in it, so it covers one and rubs with none. */
const wash = (id: string) => {
  const [noise, low, lowest] = [hiss(2), [0, 0, 0], [0, 0, 0]]
  return lasting(id, () => {
    let value = noise()
    low.forEach((was, i) => {
      value = was + 0.051 * (value - was)
      low[i] = value
    })
    // Under that it would crowd the bass, and that is another thing to say of it.
    lowest.forEach((was, i) => {
      lowest[i] = was + 0.005 * (value - was)
      value -= lowest[i]
    })
    return value
  })
}

// Each of the tones is the note that is written for it, or that note in another octave.
const finder = finderOf(...[hum('soft', 261.63), wash('cover'), hum('high', 2093)], {
  ...hum('deep', 65.41),
  role: 'bass',
})

/** Eight bars of two seconds, each as `at` has it, counted from 1. */
const bars = (at: (bar: number) => string): string =>
  Array.from({ length: 8 }, (_, n) => at(n + 1)).join(' | ')

/** Eight bars of a hum with a wash over it in two of them, from this one on. */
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
    pad: { sound: 'soft', level: -7 },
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
    D: covered(5, { lead: 'G4:2 E4:2 | F4:2 D4:2 | C5:4 | D4:4 | r:4 | r:4 | r:4 | r:4' }),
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

const tryBlind = (
  piece: Unspoilt,
  draw: string,
  more: Partial<Wanted & { readonly before: ReelTruth }> = {},
) => blindReel(piece, { draw, seconds: 25, finder, held, sliceMs: 0, ...more })

async function blind(...of: Parameters<typeof tryBlind>): Promise<BlindReel> {
  const reel = await tryBlind(...of)
  if ('wrong' in reel) throw new Error(reel.wrong)
  return reel
}

const those = ({ truth }: BlindReel, what: ReelTruth['what']): ReelTruth[] =>
  truth.filter((each) => each.what === what)
/** What was done to the place that was spoilt, or why there is no reel. */
const spoiltIn = (reel: Awaited<ReturnType<typeof tryBlind>>): string | undefined =>
  'wrong' in reel ? reel.wrong : those(reel, 'spoilt')[0].said
const UNSPOILT = 'nothing that is spoilt in it would be heard'
/** What is heard of the piece in a place. */
const stretchOf = ({ at, cut: { seconds, lasts = 0 } = at }: Pick<ReelTruth, 'at' | 'cut'>) => ({
  ...{ startSec: seconds, endSec: seconds + lasts },
})
const lastsOf = (truth: readonly ReelTruth[]): number[] =>
  truth.map(({ at, cut }) => (cut ?? at).lasts ?? 0)
type Stretched = ReturnType<typeof stretchOf>
const overlap = (one: Stretched, other: Stretched): boolean =>
  one.startSec < other.endSec - 1e-6 && other.startSec < one.endSec - 1e-6

describe('a blind reel', () => {
  let piece: Unspoilt
  /** Twenty of them, each by another draw. */
  let reels: readonly BlindReel[]

  /** Has each of the faults do this to a piece, wherever and however strong it is asked for, or each of one kind. */
  const plantOnly = (parts: JsonObject, kind?: Fault['of']): void => {
    for (const fault of FAULTS) {
      vi.spyOn(fault, 'plant').mockImplementation((_, strength, pick) =>
        kind === undefined || fault.of === kind
          ? { change: { parts }, said: `it is done for the ${strength}th and ${pick}th time` }
          : undefined,
      )
    }
  }

  afterEach(() => {
    vi.restoreAllMocks()
  })

  beforeAll(async () => {
    piece = await unspoilt(DOUBTFUL)
    const made: BlindReel[] = []
    for (let n = 1; n <= 20; n += 1) made.push(await blind(piece, `draw ${n}`))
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
      const lasts = lastsOf(reel.truth)
      expect(lasts[0]).toBeGreaterThan(3)
      expect(new Set(lasts).size).toBe(1)
      expect(secondsOf(reel.audio)).toBeCloseTo(besideSounds(5) + 5 * lasts[0], 3)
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
      const { startSec, endSec } = stretchOf({ at })
      // What is done to all of it is heard in whatever plays there.
      const own = parts.filter(({ part }) => name === undefined || part.name === name)
      const notes = own.flatMap((each) => each.notes)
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

  it('is not spoilt where the part is alone until the last half second', async () => {
    plantOnly({ pad: { level: 2 } })
    const others = piece.rendered.parts.filter(({ part }) => !['pad', 'ghost'].includes(part.name))
    for (const draw of ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']) {
      const [{ at }] = those(await blind(piece, draw), 'spoilt')
      const { startSec, endSec } = stretchOf({ at })
      const withIt = others.filter(({ notes }) =>
        notes.some(({ atSec, durSec }) => atSec < endSec - 0.5 && atSec + durSec > startSec + 0.1),
      )
      expect(withIt.length, `from ${startSec} to ${endSec}`).toBeGreaterThan(0)
    }
  })

  it('has what a plain one would ask about', () => {
    const { problems } = piece.report
    for (const reel of reels) {
      const found = those(reel, 'found')
      expect(found.map(({ code }) => code).sort()).toEqual([
        ...['hidden_part', 'hidden_part', 'silent_part'],
      ])
      for (const place of found) {
        const problem = problems.find(({ code }) => code === place.code)
        expect(place.said).toBe(problem?.said)
        // It has the time that the report has, and is cut out with something before it.
        expect(problem?.at).toContainEqual(place.at)
        const { startSec, endSec } = stretchOf(place)
        expect(place.at.seconds - startSec).toBeGreaterThan(0.299)
        expect(place.at.seconds - startSec).toBeLessThan(1.601)
        expect(endSec - place.at.seconds).toBeGreaterThan(1.999)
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

  it('says how strong that was as it was planted', () => {
    for (const reel of reels) {
      const [{ said, fault, strength = 0 }] = those(reel, 'spoilt')
      const its = FAULTS.find(({ name }) => name === fault)
      const planted = Array.from({ length: 200 }, (_, pick) => its?.plant(piece, strength, pick))
      expect(planted.map((each) => each?.said)).toContain(said)
    }
  })

  it('is another one by every draw, and the same again by the same one', async () => {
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
    const again = await blind(piece, 'draw 7')
    expect(again).toEqual(reels[6])
  })

  it('is not the same as the one before, also by the same draw', async () => {
    for (const n of [1, 2, 3, 4]) {
      const [before] = those(reels[n - 1], 'spoilt')
      const [next] = those(await blind(piece, `draw ${n}`, { before }), 'spoilt')
      const isThere = overlap(stretchOf(next), stretchOf(before))
      expect(next.said === before.said && isThere, next.said).toBe(false)
    }
  })

  it('is spoilt elsewhere than the one before where one thing alone can be done to it', async () => {
    for (const fault of FAULTS) {
      const planted = { change: { parts: { pad: { level: 2 } } }, said: 'it is done' }
      vi.spyOn(fault, 'plant').mockReturnValue(planted)
    }
    for (const draw of ['one', 'two', 'three', 'four']) {
      const [before] = those(await blind(piece, draw), 'spoilt')
      const [next] = those(await blind(piece, draw, { before }), 'spoilt')
      expect(next.said).toBe(before.said)
      expect(overlap(stretchOf(next), stretchOf(before))).toBe(false)
      // And there once more where nothing else can be spoilt.
      const everywhere = { ...before, at: { seconds: 0, lasts: 100 } }
      const [again] = those(await blind(piece, draw, { before: everywhere }), 'spoilt')
      expect([again.said, again.at]).toEqual([before.said, before.at])
    }
  })

  it('has another thing done to it where the first could only be done where it was', async () => {
    FAULTS.forEach((fault, index) => {
      const said = index % 2 === 0 ? 'this is done' : 'that is done'
      vi.spyOn(fault, 'plant').mockReturnValue({ change: { parts: { pad: { level: 2 } } }, said })
    })
    // The one before had it done from the first second to the last.
    const at = { seconds: 0, lasts: piece.report.whole.seconds }
    const before: ReelTruth = { number: 1, what: 'spoilt', said: 'this is done', at }
    for (const draw of ['one', 'two', 'three', 'four', 'five', 'six']) {
      const [{ said }] = those(await blind(piece, draw, { before }), 'spoilt')
      expect(said).toBe('that is done')
    }
  })

  it('asks last about what they said no to elsewhere, and nothing about what they said no to there', async () => {
    /** What is asked about, where they said no to these codes. */
    const foundIn = async (seconds: number, isHere = false, ...codes: Code[]) => {
      const noTo: NoTo = ({ code }) =>
        codes.includes(code) ? { of: 'piece@1', isHere } : undefined
      const reel = await blind(piece, 'one', { seconds, saidTo: noTo })
      // Nothing that is told of a blind one says what they said no to.
      expect(Object.keys(reel)).toEqual(['audio', 'truth', 'everywhere'])
      expect(reel.everywhere).toEqual(piece.report.remarks.map(({ said }) => said))
      return those(reel, 'found').map(({ code }) => code)
    }
    expect(await foundIn(15)).toEqual(['silent_part'])
    expect(await foundIn(15, false, 'silent_part')).toEqual(['hidden_part'])
    expect(await foundIn(15, true, 'silent_part', 'dry')).toEqual(['hidden_part'])
    expect((await foundIn(25, true, 'hidden_part')).sort()).toEqual(['silent_part'])
  })

  it('asks about some codes alone where only those are asked for', async () => {
    const some = await blind(piece, 'one', { only: ['hidden_part'] })
    expect(those(some, 'found').map(({ code }) => code)).toEqual(Array(3).fill('hidden_part'))
    // What is true of all of it is asked about at no place.
    const none = await blind(piece, 'one', { only: ['dry'] })
    expect(none.truth.map(({ what }) => what).sort()).toEqual(['clean', 'spoilt'])
    expect(none.everywhere).toEqual(piece.report.remarks.map(({ said }) => said))
  })

  it('asks about one section alone where only that is asked for', async () => {
    const [{ at: times = [] }] = piece.report.problems.filter(({ code }) => code === 'hidden_part')
    const [, { section = '', seconds }] = times
    const reel = await blind(piece, 'one', { only: [`hidden_part ${section}`] })
    expect(those(reel, 'found').map(({ at }) => at.seconds)).toEqual([seconds])
  })

  it('asks about no time of those that they said no to there, unless it is each of them', async () => {
    const [{ at: times = [] }] = piece.report.problems.filter(({ code }) => code === 'hidden_part')
    /** Which times of the only thing that is asked for are asked about, where they said no to some. */
    const askedOf = async (...noes: readonly number[]) => {
      const noTo: NoTo = (_, at) =>
        noes.some((n) => times[n] === at) ? { of: 'piece@1', isHere: true } : undefined
      const reel = await blind(piece, 'one', { only: ['hidden_part'], saidTo: noTo })
      return those(reel, 'found')
        .map(({ at }) => times.findIndex(({ seconds }) => seconds === at.seconds))
        .sort()
    }
    expect(await askedOf()).toEqual([0, 1, 2])
    expect(await askedOf(0)).toEqual([1, 2])
    expect(await askedOf(0, 1, 2)).toEqual([0, 1, 2])
  })

  it('asks about nothing that a few seconds cannot show to who is not told what to compare', async () => {
    const { report } = piece
    const [hidden] = report.problems.filter(({ code }) => code === 'hidden_part')
    const early = [{ seconds: 8, lasts: 2, section: 'A', bar: 5 }]
    const stop = [{ seconds: report.whole.seconds - 0.5, lasts: 0.5 }]
    const problems = [{ ...claim('cut_ending', []), at: stop }, hidden]
    const remarks = [
      { ...claim('same_again', []), at: early },
      { ...claim('one_bar', [], 'pad'), at: early },
      { ...claim('sudden_end', []), at: stop },
    ]
    const its = { ...piece, report: { ...report, problems, remarks } }
    const { truth, everywhere } = await blind(its, 'one', { seconds: 60 })
    expect(those({ truth } as BlindReel, 'found').map(({ code }) => code)).toEqual(
      Array(3).fill('hidden_part'),
    )
    // That is of no place, and is not true of all of it either.
    expect(everywhere).toEqual([])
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
    const problems = [{ ...claim('clipped'), at: [{ seconds: 88, lasts: 2 }] }]
    const its = { ...piece, rendered: { ...rendered, audio }, report: { ...report, problems } }
    const { truth } = await blind(its, 'one')
    expect(truth.filter(({ what }) => what === 'found')).toMatchObject([{ code: 'clipped' }])
    expect(lastsOf(truth)).toEqual([5, 5, 5])
  })

  it('asks about a time where a plain one would, and has its own two places beside that', async () => {
    // Four seconds of the second section. The place for them begins two beats before.
    const hidden = { ...claim('hidden_part', [], 'pad'), at: [{ seconds: 24, lasts: 4 }] }
    const its = { ...piece, report: { ...piece.report, problems: [hidden], remarks: [] } }
    plantOnly({ lead: { level: -12 } })
    for (const draw of ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight']) {
      const { truth } = await blind(its, draw)
      const [found] = truth.filter(({ what }) => what === 'found')
      const own = truth.filter((each) => each !== found)
      expect(own).toHaveLength(2)
      expect(own.filter((each) => overlap(stretchOf(each), stretchOf(found)))).toEqual([])
      expect(found).toMatchObject({
        at: { seconds: 24, lasts: 4 },
        cut: { seconds: 22.9, lasts: 5 },
      })
    }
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
      // It stops at its end as well, and has two bars alike. Neither is asked about in one of these.
      expect(new Set(those(reel, 'found').map(({ code }) => code))).toEqual(
        new Set(['hidden_part']),
      )
      expect(new Set(lastsOf(reel.truth)).size).toBe(1)
      expect(reel.noClean).toBe(
        'Something is said of nearly every bar, so there is none where nothing was found.',
      )
    }
    // One more that is asked about takes its place, where there is one.
    const often = claim('limited', [1, 5, 9, 13, 17, 21, 25, 29])
    const report = { ...doubted.report, remarks: [often] }
    expect(those(await blind({ ...doubted, report }, 'one'), 'found')).toHaveLength(4)
  })

  it('keeps what the report says of the very seconds that were spoilt', async () => {
    const doubted = await unspoilt(twice(1, 8))
    const saidIn = async (its: Unspoilt, draw: string): Promise<ReelTruth['saidThere']> =>
      those(await blind(its, draw), 'spoilt')[0].saidThere
    // One bar is played over and over from the eleventh on, which the first of these reaches into.
    expect(await saidIn(doubted, 'one')).toEqual(['hidden_part', 'one_bar'])
    expect(await saidIn(doubted, 'two')).toEqual(['hidden_part'])
    expect(await saidIn(doubted, 'three')).toEqual(['hidden_part'])
    // What it only came near to it does not say.
    const { problems, remarks } = doubted.claims
    const near = { ...doubted, claims: { problems: [], remarks, close: problems } }
    expect(await saidIn(near, 'one')).toEqual(['one_bar'])
    // Where there is room for it the place lies where nothing is said.
    expect(reels.filter((reel) => 'saidThere' in those(reel, 'spoilt')[0])).toEqual([])
  })

  /** Something is said of the first eight bars and of the last one, in which it stops, and nothing of so many between them. */
  const freeFor = (between: number): Promise<Unspoilt> => {
    const bars = between + 1
    const lead =
      'C4 D4 E4 F4 | G4 A4 B4 C5 | D5 E5 F5 G5 | A5 B5 C6 D6 | C5 G4 E4 C4 | F4 A4 C5 F5 | G4 D4 B3 G3'
    const first = (line: string): string => line.split(' | ').slice(0, bars).join(' | ')
    const pad = 'E4:4 | G4:4 | E4:4 | G4:4 | E4:4 | G4:4 | E4:4'
    return unspoilt({
      ...DOUBTFUL,
      sections: {
        ...{ A: covered(1, {}, 8) },
        B: { bars, play: { pad: first(pad), lead: first(lead) } },
      },
      form: 'A B',
    })
  }

  it('leaves room for its clean place wherever there is some', async () => {
    // Twelve seconds of which nothing is said. A place in the middle of them leaves too little on both sides.
    const narrow = await freeFor(6)
    for (let n = 1; n <= 12; n += 1) {
      const { truth, noClean } = await blind(narrow, `narrow ${n}`)
      expect(truth.map(({ what }) => what).sort()).toEqual(['clean', 'found', 'spoilt'])
      expect(noClean).toBeUndefined()
    }
  })

  it('has no clean place where there is room for one alone of which nothing is said', async () => {
    const short = await freeFor(2)
    for (const draw of ['one', 'two', 'three', 'four']) {
      const { truth, noClean } = await blind(short, draw)
      expect(truth.map(({ what }) => what).sort()).toEqual(['found', 'spoilt'])
      expect(truth.find(({ what }) => what === 'spoilt')?.at.section).toBe('B')
      expect(noClean).toBe('There was no room for one where nothing was found.')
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
      parts: { pad: { sound: 'soft', role: 'chords' }, lead: { sound: 'felt-piano' } },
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

  it('has nothing come late that swells, nor anything that such a part alone is beside', async () => {
    const nothing = { problems: [], remarks: [], close: [] }
    /** Which of the parts of such a piece are heard to come late, where each of them does so by itself. */
    const heardLate = async (parts: JsonObject, play: JsonObject): Promise<string[]> => {
      const sections = { A: { bars: 8, play } }
      const its = await unspoilt({ ...DOUBTFUL, parts, sections, form: 'A' })
      const clean = { ...its, claims: nothing, report: { ...its.report, ...nothing } }
      const all: string[] = []
      for (const name of Object.keys(parts)) {
        plantOnly({ [name]: { feel: { late: 60 } } })
        if (spoiltIn(await tryBlind(clean, 'one')) !== UNSPOILT) all.push(name)
      }
      return all
    }
    const two = { pad: { sound: 'soft' }, lead: { sound: 'felt-piano' } }
    const play = {
      pad: bars((bar) => (bar % 2 ? 'E4:4' : 'G4:4')),
      lead: bars((bar) => (bar % 2 ? 'C5:2 E5:2' : 'G4:2 D5:2')),
    }
    expect(await heardLate(two, play)).toEqual([])
    // With one more that is played in time each of those two is heard beside the other.
    const bass = bars((bar) => (bar % 2 ? 'C4:2 C4:2' : 'G3:2 G3:2'))
    const three = { ...two, bass: { sound: 'deep' } }
    expect(await heardLate(three, { ...play, bass })).toEqual(['lead', 'bass'])
  })

  it('has the note that was spoilt in it, and not only what that leaves of the phase of a bass', async () => {
    for (const fault of FAULTS) {
      if (fault.name !== 'wrong_note') vi.spyOn(fault, 'plant').mockReturnValue(undefined)
    }
    // Every bar has a note of its own in the bass, whose one voice goes on from each to the next.
    const line = ['C2', 'D2', 'E2', 'F2', 'G2', 'A2', 'B2', 'C3', 'D3', 'E3', 'F3', 'G3']
    // No note of a chord is spoilt, and with the pad there is something beside the bass in each bar.
    const play = {
      pad: line.map(() => '[E4 G4]:4').join(' | '),
      low: line.map((note) => `${note}:4`).join(' | '),
    }
    const sliding = await unspoilt({
      ...DOUBTFUL,
      parts: { pad: { sound: 'soft' }, low: { sound: 'sub-bass' } },
      sections: { A: { bars: 12, play } },
      form: 'A',
    })
    const nothing = { problems: [], remarks: [], close: [] }
    const its = { ...sliding, claims: nothing, report: { ...sliding.report, ...nothing } }
    for (let n = 1; n <= 12; n += 1) {
      const [{ said = '', at }] = those(await blind(its, `sliding ${n}`), 'spoilt')
      const [, written] = /^"low" plays .* where (\S+) is written/.exec(said) ?? []
      // A bar lasts two seconds.
      const begins = 2 * line.indexOf(written)
      expect(begins, said).toBeGreaterThanOrEqual(0)
      const { startSec, endSec } = stretchOf({ at })
      const where = `${said} at ${begins} s, and it goes from ${startSec} to ${endSec}`
      expect(begins >= startSec && begins < endSec - 0.5, where).toBe(true)
    }
  })

  it('is spoilt by nothing that has a bar of the piece begin at another time', async () => {
    /** What was done where this section is played a little faster as well, and else why there is none. */
    const doneWith = async (...faster: readonly string[]): Promise<string | undefined> => {
      const sections = Object.fromEntries(faster.map((name) => [name, { tempo: 120.01 }]))
      for (const fault of FAULTS) {
        const planted = { change: { parts: { pad: { level: 2 } }, sections }, said: 'it is done' }
        vi.spyOn(fault, 'plant').mockReturnValue(planted)
      }
      return spoiltIn(await tryBlind(piece, 'one'))
    }
    expect(await doneWith()).toBe('it is done')
    // In sixteen seconds it is ahead by more than a thousandth of one, and all that comes after with it.
    expect(await doneWith('A')).toBe(UNSPOILT)
    expect(await doneWith('E')).toBe(UNSPOILT)
  })

  it('is spoilt by no note that has a hand play all of it at other times', async () => {
    for (const fault of FAULTS) {
      if (fault.name !== 'wrong_note') vi.spyOn(fault, 'plant').mockReturnValue(undefined)
    }
    // Each note of the lead is a phrase by itself, by which a hand gives and takes.
    const lead = bars((bar) => (bar % 2 ? (bar % 4 === 1 ? 'C5:4' : 'F5:4') : 'r:4'))
    const pad = bars((bar) => (bar % 2 ? '[C4 E4]:4' : '[E4 G4]:4'))
    const nothing = { problems: [], remarks: [], close: [] }
    /** Of such a piece nothing is said, so what is heard of a note decides. */
    const playedBy = async (more: JsonObject): Promise<Unspoilt> => {
      const its = await unspoilt({
        ...{ title: 'By a hand', tempo: 96, key: 'C major', form: 'A', ...more },
        parts: { pad: { sound: 'soft' }, lead: { sound: 'felt-piano' } },
        sections: { A: { bars: 8, play: { pad, lead } } },
      })
      return { ...its, claims: nothing, report: { ...its.report, ...nothing } }
    }
    const doneTo = async (more: JsonObject): Promise<string | undefined> =>
      spoiltIn(await tryBlind(await playedBy(more), 'one'))
    expect(await doneTo({ feel: STRICT })).toMatch(/^"lead" plays /)
    expect(await doneTo({ performing: true })).toBe(UNSPOILT)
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

  it('keeps away from what a remark speaks of, also where that is not asked about', async () => {
    const low = bars((bar) => (bar === 3 || bar === 4 ? '[C2 E2]:4' : 'C5:2 E5:2'))
    const pad = bars((bar) => (bar % 2 ? 'E4:4' : 'G4:4'))
    const blurred = await unspoilt({
      ...DOUBTFUL,
      parts: { pad: { sound: 'soft' }, lead: { sound: 'felt-piano' } },
      sections: {
        ...{ A: { bars: 8, play: { pad, lead: low } } },
        B: { bars: 8, play: { pad, lead: low } },
      },
      form: 'A B',
    })
    expect(blurred.report.problems).toEqual([])
    const said = blurred.claims.remarks.filter(({ where }) => where.length > 0)
    expect(said.map(({ its }) => its.code)).toEqual(['low_thirds', 'sudden_end'])
    const where = said.flatMap((each) => each.where)
    expect(where.map(({ startSec }) => Math.round(startSec))).toEqual([4, 20, 30])
    for (const draw of ['one', 'two', 'three', 'four', 'five', 'six']) {
      const { truth } = await blind(blurred, draw, { only: ['dry'] })
      expect(truth.map(({ what }) => what).sort()).toEqual(['clean', 'spoilt'])
      const isSaid = truth.filter((place) => where.some((each) => overlap(each, stretchOf(place))))
      expect(isSaid).toEqual([])
    }
  })

  it('has shorter places where there is no room for longer ones', async () => {
    // Ten seconds and what rings on: two of five seconds do not both begin with a beat in them.
    const short = await unspoilt({
      ...DOUBTFUL,
      parts: { pad: { sound: 'soft' }, lead: { sound: 'felt-piano' } },
      sections: {
        A: {
          bars: 5,
          play: {
            pad: 'C4:4 | E4:4 | G4:4 | E4:4 | C4:4',
            lead: 'C5:2 E5:2 | G4:4 | E5:2 C5:2 | G4:4 | E5:4',
          },
        },
      },
      form: 'A',
    })
    expect(short.report.whole.seconds).toBeGreaterThan(10)
    expect(short.report.whole.seconds).toBeLessThan(11)
    const nothing = { problems: [], remarks: [], close: [] }
    const its = { ...short, claims: nothing, report: { ...short.report, ...nothing } }
    for (const seconds of [25, 8]) {
      for (const draw of ['one', 'two', 'three']) {
        const { truth } = await blind(its, draw, { seconds })
        expect(truth.map(({ what }) => what).sort()).toEqual(['clean', 'spoilt'])
        const [lasts, other] = lastsOf(truth)
        expect(other).toBe(lasts)
        expect(lasts).toBeGreaterThan(2.99)
        expect(lasts).toBeLessThan(5)
      }
    }
  })

  it('is none where there is no room for two places', async () => {
    // In four seconds and in six there is one of three seconds, and none beside it that begins with a beat.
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

  it('is none where the part that is spoilt rests wherever nothing is said', async () => {
    // Once it is softer, all that it covered is louder at the end of the mix, also where it is not there.
    plantOnly({ cover: { level: -12 } })
    expect(await tryBlind(piece, 'one')).toEqual({ wrong: UNSPOILT })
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

  /** Sixteen seconds that go round, of which nothing is said: a hum, and a bell over it that plays this. */
  const withBell = async (bell: string, more: JsonObject = {}): Promise<Unspoilt> => {
    const its = await unspoilt({
      ...{ ...DOUBTFUL, form: 'A', loop: true },
      parts: { pad: { sound: 'soft' }, bell: { sound: 'high' } },
      sections: {
        A: { bars: 8, play: { pad: bars((bar) => (bar % 2 ? 'E4:4' : 'G4:4')), bell, ...more } },
      },
    })
    const nothing = { problems: [], remarks: [], close: [] }
    return { ...its, claims: nothing, report: { ...its.report, ...nothing } }
  }

  it('is spoilt by what is done to a part where that plays through half of the place at the least', async () => {
    // The bell comes in at the eighth second, over a hum that was far softer until then.
    const its = await withBell(
      bars((bar) => (bar > 4 ? 'C4:1 C4 C4 C4' : 'r:4')),
      { pad: bars((bar) => `${bar % 2 ? 'E4' : 'G4'}:4${bar > 4 ? '' : '@30'}`) },
    )
    plantOnly({ bell: { level: -12 } }, 'part')
    const begin = new Set<number>()
    for (let n = 1; n <= 12; n += 1) {
      const [{ at }] = those(await blind(its, `through ${n}`), 'spoilt')
      expect(at.lasts).toBe(5)
      begin.add(at.seconds)
    }
    // Four and a half seconds count, and in the last half of a second nothing does.
    expect(Math.min(...begin)).toBeGreaterThan(5.5)
    expect(begin.size).toBeGreaterThan(3)
  })

  it('is spoilt by what is done to a drum as well, of which each stroke counts for a second after it', async () => {
    /** What was done to a bell that is struck for a moment, on the first beat of each so many bars. */
    const doneEach = async (often: number): Promise<string | undefined> => {
      const its = await withBell(bars((bar) => (bar % often === 0 ? 'C4:.5 r:3.5' : 'r:4')))
      plantOnly({ bell: { level: -12 } }, 'part')
      return spoiltIn(await tryBlind(its, 'one'))
    }
    // Of ten seconds it is heard in two at the most, and in two bars there are four.
    expect(await doneEach(1)).toMatch(/^it is done/)
    expect(await doneEach(4)).toBe(UNSPOILT)
  })

  it('is not spoilt by what goes on far softer than the place is, once all else in it is gone', async () => {
    /** What was done to a bell that is struck in a bar of the hum, and rings on so loud over three bars without it. */
    const doneAt = async (velocity: number): Promise<string | undefined> => {
      const its = await withBell(
        bars((bar) => (bar % 4 === 0 ? 'C4:.5 r:3.5' : `C4:4@${velocity}`)),
        { pad: bars((bar) => (bar % 4 === 0 ? 'G4:4' : 'r:4')) },
      )
      plantOnly({ bell: { level: -12 } }, 'part')
      return spoiltIn(await tryBlind(its, 'one'))
    }
    expect(await doneAt(40)).toMatch(/^it is done/)
    expect(await doneAt(1)).toBe(UNSPOILT)
  })

  it('is not spoilt by what goes on under something far louder', async () => {
    /** What was done to a bell that is struck for a moment, and then goes on so loud while the hum swells for a second. */
    const doneAt = async (velocity: number): Promise<string | undefined> => {
      const its = await withBell(
        bars((bar) => (bar === 4 ? `C4:.25@60 r:1.75 C4:2@${velocity}` : 'r:4')),
        { pad: bars((bar) => (bar === 4 ? 'G4:2@10 G4:2@127' : 'G4:4@10')) },
      )
      plantOnly({ bell: { level: -12 } }, 'place')
      return spoiltIn(await tryBlind(its, 'one'))
    }
    expect(await doneAt(40)).toMatch(/^it is done/)
    expect(await doneAt(5)).toBe(UNSPOILT)
  })

  it('is spoilt by what is over soon where that is heard for a third of a second', async () => {
    /** What was done to a bell that is struck once and held for so many beats. */
    const doneFor = async (beats: number, kind: Fault['of']): Promise<string | undefined> => {
      const its = await withBell(
        bars((bar) => (bar === 4 ? `r:1 C4:${beats} r:${3 - beats}` : 'r:4')),
      )
      plantOnly({ bell: { level: -12 } }, kind)
      return spoiltIn(await tryBlind(its, 'one'))
    }
    expect(await doneFor(1, 'place')).toMatch(/^it is done/)
    expect(await doneFor(0.25, 'place')).toBe(UNSPOILT)
    // As a part that is turned down it would be told of a place in which that is struck once.
    expect(await doneFor(1, 'part')).toBe(UNSPOILT)
  })

  it('is not spoilt by what is heard for that long only with the last half second of the place', async () => {
    /** What was done to a bell that is struck so many beats into the last bar, as late as any place reaches. */
    const doneFrom = async (beat: number): Promise<string | undefined> => {
      const its = await withBell(
        bars((bar) => (bar === 8 ? `r:${beat} C4:1 r:${3 - beat}` : 'r:4')),
      )
      plantOnly({ bell: { level: -12 } }, 'place')
      return spoiltIn(await tryBlind(its, 'one'))
    }
    // The last place ends a tenth before the piece. Four tenths of the bell count in it, and then three.
    expect(await doneFrom(2)).toMatch(/^it is done/)
    expect(await doneFrom(2.2)).toBe(UNSPOILT)
  })

  /** What a silence comes to in the place that it was planted in. */
  interface Silent {
    readonly said: string
    readonly where: string
    /** When it begins in the piece as it is heard, with all that is silent there anyway. */
    readonly fromSec: number
    /** Whether something is heard before it and after it. */
    readonly isInside: boolean
  }

  /**
   * Spoils a piece by a silence and nothing else, and sees each time that a third
   * of a second is heard in the place before it, and after it as much before the
   * last half second, or that half of the place is silent. Gives what was done.
   */
  const silentIn = async (its: Unspoilt, draws: readonly number[]): Promise<readonly Silent[]> => {
    for (const fault of FAULTS) {
      if (fault.name !== 'rest') vi.spyOn(fault, 'plant').mockReturnValue(undefined)
    }
    const { audio } = its.rendered
    const done: Silent[] = []
    for (const draw of draws) {
      const reel = await blind(its, `silent ${draw}`)
      const cuts = reel.truth.map(stretchOf)
      const { places } = lineUp(
        cuts.map(({ startSec, endSec }) => excerpt(audio, startSec, endSec)),
      )
      const at = reel.truth.findIndex(({ what }) => what === 'spoilt')
      const rate = reel.audio.sampleRate
      const [first, last] = [places[at].from, places[at].to].map((sec) => Math.round(sec * rate))
      const place = reel.audio.channels[0].subarray(first, last)
      const isHeard = Array.from({ length: Math.floor((10 * place.length) / rate) }, (_, tenth) =>
        place
          .subarray((tenth * rate) / 10, ((tenth + 1) * rate) / 10)
          .some((x) => Math.abs(x) > 0.01),
      )
      const [from, to] = [isHeard.indexOf(false), isHeard.lastIndexOf(false) + 1]
      const { said = '' } = reel.truth[at]
      const where = `${draw}: ${said}, from ${from} to ${to} of ${isHeard.length} tenths of a second`
      expect(to, where).toBeGreaterThan(from)
      const isInside = from >= 3 && isHeard.length - to >= 8
      expect(isInside || to - from >= isHeard.length / 2 - 3, where).toBe(true)
      done.push({ said, where, fromSec: cuts[at].startSec + from / 10, isInside })
    }
    return done
  }

  it('is silent for a while only where that is told from a place that begins late or is over early', async () => {
    // Sixteen seconds that never stop by themselves.
    const its = await withBell(bars(() => 'C4 C4 C4 C4'))
    // Of forty draws, those in which a place is kept out for it, and one with half of its place silent.
    const done = await silentIn(its, [8, 9, 12, 22, 24, 38])
    // Of each length there is one that can be told.
    expect(new Set(done.map(({ said }) => said)).size).toBe(4)
  })

  it('takes a pause of the piece itself for nothing that is heard beside a silence', async () => {
    // Next to nothing plays in the fourth bar, and the silence that is planted begins with the fifth.
    const its = await withBell(
      bars((bar) => (bar === 4 ? 'r:4' : 'C4:1 C4 C4 C4')),
      { pad: bars((bar) => (bar === 4 ? 'G4:4@1' : 'G4:4')) },
    )
    // One beat each time, which is never half of a place. Most places that hold it begin in the
    // pause, so if that counted as heard, about every other draw would be one of those.
    const { plant } = rest
    vi.spyOn(rest, 'plant').mockImplementation((piece, _, pick) => plant(piece, 1, pick))
    const done = await silentIn(its, [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12])
    // As it is heard it begins with the pause, two seconds before that beat.
    for (const { where, fromSec, isInside } of done) {
      expect(fromSec, where).toBeCloseTo(6.1, 1)
      expect(isInside, where).toBe(true)
    }
  })

  it('has its own two places where all is there to hear', async () => {
    // A part that is struck once, from 6.5 to 7.
    const its = await withBell(bars((bar) => (bar === 4 ? 'r:1 C4:1 r:2' : 'r:4')))
    plantOnly({ bell: { level: -12 } })
    const begin = { spoilt: new Set<number>(), clean: new Set<number>() }
    for (let n = 1; n <= 24; n += 1) {
      for (const { what, at } of (await blind(its, `once ${n}`)).truth) {
        if (what !== 'found') begin[what].add(at.seconds)
      }
    }
    // Of the place from 1.9 to 6.9 the last alone would be spoilt, and the one from 11.4 has no end.
    expect(begin.spoilt.size).toBeGreaterThan(5)
    expect(Math.min(...begin.spoilt)).toBeGreaterThan(2.3)
    expect(Math.max(...begin.spoilt)).toBeLessThan(6.5)
    expect(begin.clean.size).toBeGreaterThan(5)
    expect(Math.min(...begin.clean)).toBe(0)
    expect(Math.max(...begin.clean)).toBeLessThan(11.1)
  })
})
