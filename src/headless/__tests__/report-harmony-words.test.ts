// What the text of a report says of the tones: which problems it tells in
// full, the row of the twelve notes, and what of both is another in the next
// version. All of it is told from the reports alone.

import { describe, expect, it } from 'vitest'
import { compareReports, type PieceReport, type Problem, type Report, reportText } from '../report'
import { REPORT_FORMAT } from '../report/types'

const report = (piece: Partial<PieceReport>, problems: readonly Problem[] = []): Report => ({
  ...{ format: REPORT_FORMAT, title: 'A test', problems, remarks: [], close: [] },
  whole: {
    ...{ seconds: 10, sampleRate: 48_000, channels: 2, loudness: -16, loudest: -11, peak: -1 },
    ...{
      range: 4,
      width: -9,
      silence: [0, 0],
      balance: [null, null, null, null, null, null, null],
    },
  },
  piece: {
    ...{ bars: 4, tempo: [96, 96], key: 'D minor', loop: false },
    ...{ asked: { loudness: -16, peak: -1 }, limited: 0, sections: [], parts: [] },
    ...{ outside: [], rubbing: [] },
    ...piece,
  },
})

const problem = (code: Problem['code'], part: string, more: Partial<Problem> = {}): Problem => ({
  ...{ code, said: `"${part}" has ${code}`, parts: [part] },
  ...more,
})

const lines = (of: Report): string[] => reportText(of).split('\n')

describe('the problems of a piece', () => {
  it('are told in full up to five of its tones beside three others, and the rest by name', () => {
    const others = ['a', 'b', 'c', 'd'].map((part) => problem('hidden_part', part))
    const tones = ['e', 'f', 'g', 'h', 'i', 'j', 'k'].map((part) => problem('clash', part))
    const told = lines(report({}, [...others, ...tones])).filter((line) =>
      /^(\d+\.|and:) /.test(line),
    )
    expect(told).toEqual([
      '1. hidden_part: "a" has hidden_part',
      '2. hidden_part: "b" has hidden_part',
      '3. hidden_part: "c" has hidden_part',
      '4. clash: "e" has clash',
      '5. clash: "f" has clash',
      '6. clash: "g" has clash',
      '7. clash: "h" has clash',
      '8. clash: "i" has clash',
      'and: hidden_part "d", clash "j" and clash "k"',
    ])
  })
})

/** Out of a hundred frames so many in which each note is heard, from C to B. */
const HEARD = [12, 0, 41, 0, 9, 30, 25, 6, 0, 28, 0.4, 0]

describe('the row of the twelve notes', () => {
  const rowOf = (piece: Partial<PieceReport>): string | undefined =>
    lines(report(piece)).find((line) => line.startsWith('notes heard'))

  it('has each that is heard, and those apart that are not of the key', () => {
    expect(rowOf({ twelve: HEARD })).toBe(
      'notes heard, in % of the time: C 12, D 41, E 9, F 30, Gb 25, G 6, A 28; outside D minor: Gb',
    )
  })

  it('says them in the names of the key', () => {
    const twelve = HEARD.map((_, note) => (note === 10 || note === 3 ? 20 : 0))
    expect(rowOf({ twelve })).toBe(
      'notes heard, in % of the time: Eb 20, Bb 20; outside D minor: Eb',
    )
    expect(rowOf({ twelve, key: 'E major' })).toBe(
      'notes heard, in % of the time: D# 20, A# 20; outside E major: A#',
    )
  })

  it('says nothing of a key where none is written, and is not there where nothing is heard', () => {
    expect(rowOf({ twelve: HEARD, key: null })).toBe(
      'notes heard, in % of the time: C 12, D 41, E 9, F 30, F# 25, G 6, A 28',
    )
    expect(rowOf({ twelve: HEARD.map(() => 0) })).toBeUndefined()
    expect(rowOf({})).toBeUndefined()
  })
})

describe('the tones of two versions', () => {
  const since = (was: Report, is: Report): string[] => compareReports(was, is)
  const with25 = report({ twelve: HEARD })
  const heard = (note: number, percent: number): Report =>
    report({ twelve: HEARD.map((each, at) => (at === note ? percent : each)) })

  it('are the same where no note is heard five points more or less', () => {
    expect(since(with25, with25)).toEqual([])
    expect(since(with25, heard(2, 45))).toEqual([])
  })

  it('differ in the notes that are heard more or less, and in one outside the key that grows at all', () => {
    expect(since(with25, heard(2, 60))).toEqual(['notes heard: D 41 to 60%'])
    expect(since(heard(6, 3), with25)).toEqual(['notes heard: Gb 3 to 25% (outside D minor)'])
    // Eb comes in with three in a hundred.
    expect(since(with25, heard(3, 3))).toEqual(['notes heard: Eb 0 to 3% (outside D minor)'])
    // That it goes again is no news.
    expect(since(heard(3, 3), with25)).toEqual([])
  })

  it('say of a report from before they were heard neither that what is wrong is new nor that it went', () => {
    const wrong = [
      problem('clash', 'voice', { measured: 1 }),
      problem('hidden_part', 'pad', { measured: 0.05 }),
    ]
    const close = { code: 'close_tones', said: 'close', parts: ['pad'] } as const
    const old = { ...report({}), format: 3, unseen: [] }
    const now = { ...report({ twelve: HEARD }, wrong), unseen: [], remarks: [close] }
    expect(since(old, now)).toEqual(['new: hidden_part "pad"'])
    expect(since(now, old)).toEqual(['answered: hidden_part "pad"'])
    // Of two in which they were heard all of it is said.
    const clean = { ...report({ twelve: HEARD }), unseen: [] }
    expect(since(clean, now)).toEqual([
      'new: clash "voice" and hidden_part "pad"',
      'worth a look now: close_tones "pad"',
    ])
  })

  it('do not say that a note which is a problem now is no longer worth a look', () => {
    const remark = { code: 'wrong_notes', said: 'one note', parts: ['voice', 'keys'] } as const
    const was = { ...report({ twelve: HEARD }), remarks: [remark] }
    const is = report({ twelve: HEARD }, [problem('tone_outside', 'voice', { measured: 1 })])
    expect(since(was, is)).toEqual([
      'new: tone_outside "voice"',
      'no longer worth a look: wrong_notes "keys"',
    ])
    // The other way round it is worth a look now, which is less than it was.
    expect(since(is, was)).toEqual([
      'answered: tone_outside "voice"',
      'worth a look now: wrong_notes "voice" and wrong_notes "keys"',
    ])
  })

  it('say how much is left of what was wrong', () => {
    const was = report({ twelve: HEARD }, [
      problem('clash', 'voice', { measured: 18 }),
      problem('chord_rings_on', 'pad', { measured: 13.4 }),
      problem('out_of_tune', 'horn', { measured: -30 }),
      problem('gone_in_mono', 'air', { measured: 20 }),
      problem('tone_outside', 'lead', { measured: 2 }),
    ])
    const is = report({ twelve: HEARD }, [
      problem('clash', 'voice', { measured: 4 }),
      problem('chord_rings_on', 'pad', { measured: 2 }),
      problem('out_of_tune', 'horn', { measured: -12 }),
      problem('gone_in_mono', 'air', { measured: 20 }),
      problem('overtone_clash', 'bass', { measured: 1 }),
    ])
    expect(since(was, is)).toEqual([
      'answered: tone_outside "lead"',
      'new: overtone_clash "bass"',
      'still: clash "voice" in 4 places (before 18), chord_rings_on "pad" by 2 dB (before 13.4) and out_of_tune "horn" by -12 cents (before -30)',
    ])
  })
})
