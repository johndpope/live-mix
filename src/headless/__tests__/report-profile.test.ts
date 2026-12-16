// A report read beside recordings that a person chose: what is kept of them,
// how far they span, what lies outside of that, and what is said of it.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type PieceReport, type Remark, type Report, reportText } from '../report'
import {
  besideEvenMix,
  besideProfile,
  type Profile,
  type ProfileTrack,
  trackOf,
} from '../report/profile'
import { BALANCE_BANDS, type WholeReport } from '../report/types'
import { CLEAN_PIECES } from './report-pieces'
import { Reporter } from './report-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

const WHOLE: WholeReport = {
  ...{ seconds: 101.2, sampleRate: 48_000, channels: 2, loudness: -16, loudest: -11, peak: -2 },
  ...{ range: 5, width: -14, balance: [1, 2, 3, 4, 5, 6, 7], silence: [0, 0] },
}
const EVEN = [0, 0, 0, 0, 0, 0, 0]

const report = (whole: Partial<WholeReport> = {}, more: Partial<Report> = {}): Report => ({
  ...{ format: 1, title: 'Harbour at six', problems: [], remarks: [] },
  whole: { ...WHOLE, ...whole },
  ...more,
})

/** A piece that was asked to be as loud as it is, with its peaks at -1 unless said. */
const piece = (
  more: Partial<PieceReport> = {},
  loudness = -14,
  whole: Partial<WholeReport> = {},
): Report =>
  report(
    { loudness, peak: -1, ...whole },
    {
      piece: {
        ...{ bars: 40, tempo: [96, 96], key: 'D minor', loop: false },
        ...{ asked: { loudness, peak: -1 }, limited: 2.4 },
        ...{ sections: [], parts: [], outside: [], rubbing: [], ...more },
      },
    },
  )

const track = (whole: Partial<WholeReport> = {}): ProfileTrack => trackOf({ ...WHOLE, ...whole })
const profile = (...tracks: readonly ProfileTrack[]): Profile => ({
  title: 'quiet piano records',
  tracks,
})

/** One band of the balance at a level, and the others even. */
const band = (name: string, level: number | null): Partial<WholeReport> => ({
  balance: BALANCE_BANDS.map(([each]) => (each === name ? level : 0)),
})

const outside = (its: Report, ...tracks: readonly ProfileTrack[]) =>
  besideProfile(its, profile(...tracks)).profile?.outside
const codes = ({ remarks }: Report): string[] => remarks.map(({ code }) => code)
const said = ({ remarks }: Report, code: string): string | undefined =>
  remarks.find((each) => each.code === code)?.said
const line = (its: Report, start: string): string | undefined =>
  reportText(its)
    .split('\n')
    .find((each) => each.startsWith(start))

describe('what is kept of a recording', () => {
  it('is what it measures as a whole, with how far its peak lies over its loudness', () => {
    expect(track({ loudness: -9.2, peak: -0.9 })).toEqual({
      ...{ loudness: -9.2, range: 5, width: -14, overLoudness: 8.3, seconds: 101.2 },
      balance: [1, 2, 3, 4, 5, 6, 7],
    })
  })

  it('has null for what could not be measured', () => {
    const { overLoudness, range } = track({ loudness: null, range: null })
    expect([overLoudness, range]).toEqual([null, null])
    expect(track({ peak: null }).overLoudness).toBeNull()
  })
})

/** Each figure moved by so much, with all others left where they are, and how far one can lie from one recording. */
const FIGURES: readonly (readonly [name: string, room: number, by: (db: number) => object])[] = [
  ['loudness', 3, (db) => ({ loudness: -16 + db, peak: -2 + db })],
  ['peaks over loudness', 3, (db) => ({ peak: -2 + db })],
  ['range', 4, (db) => ({ range: 5 + db })],
  ['sides', 6, (db) => ({ width: -14 + db })],
  ...BALANCE_BANDS.map(
    ([name], n) =>
      [
        name,
        6,
        (db: number) => ({
          balance: WHOLE.balance.map((each, m) => (each ?? 0) + (m === n ? db : 0)),
        }),
      ] as const,
  ),
]

describe('what recordings span', () => {
  it.each(FIGURES)('is, for the %s of one alone, %d dB to either side', (figure, room, moved) => {
    const one = track()
    expect(outside(report(moved(room)), one)).toEqual([])
    expect(outside(report(moved(-room)), one)).toEqual([])
    expect(outside(report(moved(room + 0.4)), one)).toEqual([{ figure, by: 0.4 }])
    expect(outside(report(moved(-room - 0.4)), one)).toEqual([{ figure, by: -0.4 }])
  })

  it.each(FIGURES)(
    'goes, for the %s of three, from the lowest to the highest',
    (figure, room, moved) => {
      const three = [track(moved(1)), track(moved(-2)), track()]
      // Around three it is half as wide as around one.
      expect(outside(report(moved(1 + room / 2)), ...three)).toEqual([])
      expect(outside(report(moved(-2 - room / 2)), ...three)).toEqual([])
      expect(outside(report(moved(1.4 + room / 2)), ...three)).toEqual([{ figure, by: 0.4 }])
      expect(outside(report(moved(-2.4 - room / 2)), ...three)).toEqual([{ figure, by: -0.4 }])
    },
  )

  it('is as wide as around one, where one alone has that figure', () => {
    const three = [track(), track({ range: null }), track({ range: null })]
    expect(outside(report({ range: 9 }), ...three)).toEqual([])
    expect(outside(report({ range: 9.3 }), ...three)).toEqual([{ figure: 'range', by: 0.3 }])
    expect(outside(report({ range: 90 }), track({ range: null }))).toEqual([])
  })

  it('has nothing to say of what the sound itself has not', () => {
    expect(outside(report({ loudness: null, range: null }), track())).toEqual([])
  })

  it('is open to one with no sides where a recording has none either', () => {
    const none = { width: null }
    expect(outside(report(none), track())).toEqual([{ figure: 'sides', by: null }])
    expect(outside(report(none), track(), track(none))).toEqual([])
    expect(outside(report({ width: -40 }), track(), track(none))).toEqual([])
    expect(outside(report({ width: 0 }), track(), track(none))).toEqual([
      { figure: 'sides', by: 8 },
    ])
    // Where none has any, nobody knows how wide they would be.
    expect(outside(report({ width: 0 }), track(none))).toEqual([])
  })

  it('names what lies furthest outside first, by how much it is allowed', () => {
    const its = report({ range: 11, width: -5.6, balance: [1, 2, 3, 4, 5, 6, -11] })
    expect(outside(its, track())).toEqual([
      { figure: 'air', by: -12 },
      { figure: 'range', by: 2 },
      { figure: 'sides', by: 2.4 },
    ])
  })
})

const LIMITED: Remark = {
  code: 'limited',
  said: 'its peaks are held down by 7 dB to make it this loud, which takes the edge off what strikes: a lower "mix.loudness" gives it back',
}
const LOPSIDED: Remark = {
  code: 'lopsided',
  said: 'it has far more bass (8 dB) than an even mix that is as loud',
  at: [{ seconds: 12.5, bar: 5 }],
}
const DARK: Remark = {
  code: 'dark',
  said: 'there is little over 4 kHz, 14 dB less than in an even mix, so it sounds as if behind a curtain',
}
const DRY: Remark = {
  code: 'dry',
  said: 'nothing in it stands in a room: a short one that all parts send to puts them in one place, and a long one gives some of them depth',
}
const NARROW: Remark = {
  code: 'narrow',
  said: 'left and right are the same: "pan" moves parts aside, and a space opens it',
}
const SAME: Remark = {
  code: 'same_again',
  said: '"A" is played 4 times and is written once: one that is like it with a part less or a new line keeps it alive',
}

describe('what is worth a look beside recordings', () => {
  it('is nothing of an even mix, where it lies inside of what they span', () => {
    const its = report(
      { width: -20, balance: [0, 8, 0, 0, 0, -14, 0] },
      { remarks: [LIMITED, LOPSIDED, DARK, DRY, NARROW] },
    )
    const dark = trackOf({ ...WHOLE, width: -18, balance: [0, 6, 0, 0, 0, -12, 0] })
    const darker = trackOf({ ...WHOLE, width: -23, balance: [0, 9, 0, 0, 0, -17, 0] })
    const beside = besideProfile(its, profile(dark, darker))
    expect(beside.remarks).toEqual([LIMITED, DRY])
    expect(beside.profile?.outside).toEqual([])
    // What is so beside an even mix can still be read in the data, where that is more.
    expect(beside.profile?.besideEvenMix).toEqual(its.remarks)
    const same = besideProfile({ ...its, remarks: [LIMITED, DRY] }, profile(dark, darker))
    expect(same.profile).not.toHaveProperty('besideEvenMix')
  })

  it('is what lies outside of it, though an even mix is allowed to be so', () => {
    const its = report({ width: -12, balance: [0, 4, 0, 0, 0, -8, 0] }, { remarks: [DRY] })
    const beside = besideProfile(its, profile(track({ width: 0, balance: [0, -5, 0, 0, 0, 1, 0] })))
    expect(codes(beside).sort()).toEqual(['dark', 'dry', 'lopsided', 'narrow'])
    expect(said(beside, 'lopsided')).toContain('more bass (3 dB) than')
    expect(said(beside, 'dark')).toMatch(/ lie 3 dB under .*: brighter sounds/)
    expect(said(beside, 'narrow')).toMatch(/ lie 6 dB under .*: "pan"/)
    for (const code of ['lopsided', 'dark', 'narrow']) {
      expect(said(beside, code)).toContain('"quiet piano records"')
      expect(said(beside, code)).not.toMatch(/even mix/)
    }
  })

  it('is not that it has less of a band, more of its highs or wider sides', () => {
    const its = report({ width: -2, balance: [-20, 0, 0, 0, 0, 13, 0] })
    const beside = besideProfile(its, profile(track({ balance: EVEN })))
    expect(beside.profile?.outside.map(({ figure }) => figure)).toEqual(['sub', 'highs', 'sides'])
    expect(codes(beside)).toEqual(['lopsided'])
    expect(said(beside, 'lopsided')).toContain('more highs (7 dB) than')
  })

  it('is that it has no sides, or no highs, where all recordings have some', () => {
    const its = report({ width: null, balance: [0, 0, 0, 0, 0, null, null] })
    const beside = besideProfile(its, profile(track()))
    expect(codes(beside).sort()).toEqual(['dark', 'narrow'])
    expect(said(beside, 'narrow')).toMatch(/^left and right are the same/)
    expect(said(beside, 'dark')).toMatch(/^it has no highs/)
  })

  it('keeps the time it had', () => {
    const at = [{ seconds: 30, bar: 12 }]
    const its = report(
      { width: -30, balance: [0, 8, 0, 0, 0, -14, null] },
      { remarks: [LOPSIDED, { ...DARK, at }, { ...NARROW, at }] },
    )
    const timesBeside = (bass: number): object => {
      const one = track({ balance: [0, bass, 0, 0, 0, 0, null] })
      return Object.fromEntries(
        besideProfile(its, profile(one)).remarks.map((each) => [each.code, each.at]),
      )
    }
    expect(timesBeside(0)).toEqual({ lopsided: LOPSIDED.at, dark: at, narrow: at })
    expect(timesBeside(8)).toEqual({ dark: at, narrow: at })
  })

  it('has the times at which the peaks were held down, where they are too high', () => {
    const at = [{ seconds: 12.5, bar: 5 }]
    const first = (...remarks: readonly Remark[]): Remark => {
      const its = { ...piece({ overLoudness: 23 }), remarks }
      return besideProfile(its, profile(dense(13))).remarks[0]
    }
    expect(first(DRY, { ...LIMITED, at })).toMatchObject({ code: 'too_peaky', at })
    for (const its of [first(LIMITED), first()]) {
      expect(its.code).toBe('too_peaky')
      expect(its).not.toHaveProperty('at')
    }
  })

  it('has no time where the one it had is of another band', () => {
    const its = report({ balance: [0, 8, 0, 0, 0, 1, 0] }, { remarks: [LOPSIDED] })
    const [other] = besideProfile(its, profile(track({ balance: [0, 8, 0, 0, 0, -9, 0] }))).remarks
    expect(other.said).toContain('highs (4 dB)')
    expect(other).not.toHaveProperty('at')
  })

  it('has the time of the band that is told first, where there are two', () => {
    // An even mix has least of its bass, so the time is that of its bass.
    const its = report({ balance: [0, 8, 0, 7, 0, 0, 0] }, { remarks: [LOPSIDED] })
    const first = (bass: number, mids: number): Remark =>
      besideProfile(its, profile(track({ balance: [0, bass, 0, mids, 0, 0, 0] }))).remarks[0]
    const [ofBass, ofMids] = [first(0, 0), first(1.5, -1)]
    expect(ofBass.said).toContain('more bass (2 dB) and mids (1 dB) than')
    expect(ofBass).toMatchObject({ at: LOPSIDED.at })
    expect(ofMids.said).toContain('more mids (2 dB) and bass (0.5 dB) than')
    expect(ofMids).not.toHaveProperty('at')
  })

  it('leaves the report it is laid over as it was', () => {
    const its = report({ balance: [0, 8, 0, 0, 0, 0, 0] }, { remarks: [LOPSIDED] })
    const before = JSON.stringify(its)
    expect(besideProfile(its, profile(track()))).not.toBe(its)
    expect(JSON.stringify(its)).toBe(before)
  })

  it('can be taken off again, which leaves the report beside an even mix as it was', () => {
    // Its bass is told of beside an even mix as well, or beside this one alone.
    for (const remarks of [[LIMITED, LOPSIDED, DRY], [DRY]]) {
      const its = report({ balance: [0, 8, 0, 0, 0, 0, 0] }, { remarks })
      const beside = besideProfile(its, profile(track({ balance: EVEN })))
      expect(codes(beside)).toContain('lopsided')
      expect(besideEvenMix(beside)).toEqual(its)
      expect(besideEvenMix(its)).toEqual(its)
    }
  })
})

/** A recording at -14 whose peak lies so far over its loudness. */
const dense = (db: number, balance = WHOLE.balance): ProfileTrack =>
  track({ loudness: -14, peak: -14 + db, balance })

describe('peaks that are too high to be as dense', () => {
  const tooHigh = (its: Report, ...tracks: readonly ProfileTrack[]) =>
    besideProfile(its, profile(...tracks)).profile?.tooHigh

  it('are told with what comes off them in all, and what is left for the groups and the parts', () => {
    // Asked at -14 with peaks at -1, which is 13 dB, and held down by 8.
    const its = piece({ overLoudness: 21, limited: 8 })
    const beside = besideProfile(its, profile(dense(13)))
    expect(codes(beside)).toEqual(['too_peaky'])
    expect(said(beside, 'too_peaky')).toBe(
      'at -14 LUFS its last limiter holds 8 dB and makes it 8 dB denser, as dense as that of "quiet piano records": leave 6 dB of that to the limiter, and 2 dB to tape or drive on parts, groups or the mix',
    )
    expect(beside.profile?.tooHigh).toEqual({ by: 8, limiter: 6 })
  })

  it('are told with less for the last limiter where it takes loudness along with them', () => {
    // Held down by 12 dB it came 6 nearer to its loudness, so 6 of that went along with them.
    // Half of the holding takes a little over a third as much along, which is 2.1.
    const its = piece({ overLoudness: 19, limited: 12 })
    expect(tooHigh(its, dense(13))).toEqual({ by: 6, limiter: 3.9 })
    expect(tooHigh(its, dense(9))).toEqual({ by: 7, limiter: 3.9 })
    // Held by less than is let pass, all that went along counts, and no more is guessed.
    const less = piece({ overLoudness: 16, limited: 4 })
    expect(tooHigh(less, dense(5))).toEqual({ by: 8, limiter: 5 })
    const hair = besideProfile(piece({ overLoudness: 17.8, limited: 6.3 }), profile(dense(13)))
    expect(said(hair, 'too_peaky')).toMatch(
      /holds 6\.3 dB and makes it 4\.8 dB denser, .*: leave 4\.6 dB of that to the limiter, and 0\.2 dB to tape/,
    )
  })

  it('are set beside all that they span where it is less dense than that, and not beside the densest', () => {
    // Three of them have 1.5 dB to either side, and one alone has 3.
    const its = piece({ overLoudness: 21, limited: 8 })
    const beside = (...tracks: readonly ProfileTrack[]): string | undefined =>
      said(besideProfile(its, profile(...tracks)), 'too_peaky')
    expect(beside(dense(9), dense(4), dense(10.5))).toBe(
      'at -14 LUFS it is 9 dB less dense before its last limiter than those of "quiet piano records": leave 6 dB of that to the limiter, and 3 dB to tape or drive on parts, groups or the mix',
    )
    expect(beside(dense(9))).toContain('it is 9 dB less dense before its last limiter than that of')
    expect(beside(dense(16), dense(11.5), dense(13))).toContain(
      'holds 8 dB and makes it 8 dB denser, as dense as those of "quiet piano records": leave 6 ',
    )
  })

  it('are not told of in a piece that is among them, unless its last limiter held it hard', () => {
    // It is 4 dB less dense than the densest of them, as others of them are.
    const them = [dense(9), dense(13), dense(14)]
    for (const limited of [0, 5, 6]) {
      const its = piece({ overLoudness: 13 + limited, limited })
      const beside = besideProfile(its, profile(...them))
      expect([codes(beside), beside.profile?.outside]).toEqual([[], []])
    }
    expect(tooHigh(piece({ overLoudness: 19.1, limited: 6.1 }), ...them)).toBeDefined()
  })

  it('are not told of in a piece that is denser than all of them', () => {
    // It lies 13 dB over its loudness, so a hair less than each of these.
    const its = piece({ overLoudness: 21, limited: 12 })
    expect(tooHigh(its, dense(13), dense(16))).toBeDefined()
    expect(tooHigh(its, dense(13.1), dense(16))).toBeUndefined()
    expect(codes(besideProfile(its, profile(dense(13.1), dense(16))))).toEqual([])
  })

  it('are not told of where the last limiter can take all of it', () => {
    const none = (over: number, ...tracks: readonly ProfileTrack[]): void => {
      const beside = besideProfile(piece({ overLoudness: over }), profile(...tracks))
      expect(codes(beside)).toEqual([])
      expect(beside.profile?.tooHigh).toBeUndefined()
    }
    none(19, dense(13))
    none(12, dense(13))
    // Beside its own finished file, for which it was held down by 5 dB.
    none(18, trackOf(piece().whole))
  })

  it('are not guessed where nobody measured them', () => {
    const beside = (its: Report): string[] => codes(besideProfile(its, profile(dense(3))))
    expect(beside(piece({ overLoudness: 21 }))).toEqual(['too_peaky'])
    expect(beside(piece({ overLoudness: null }))).toEqual([])
    expect(beside(piece())).toEqual([])
    expect(beside(report({ loudness: -14, peak: 10 }))).toEqual([])
    const unknown = profile(track({ peak: null }))
    expect(codes(besideProfile(piece({ overLoudness: 21, limited: 8 }), unknown))).toEqual([])
  })
})

describe('the text of a report beside recordings', () => {
  const its = report({ loudness: -10, peak: 4, range: 4.4, balance: [0, 7.4, 0, 0, 0, 0, 0] })
  const five = profile(
    ...[-15, -14, -16, -15.5, -14.5].map((loudness) =>
      track({ loudness, peak: loudness + 14, balance: [1, -1, 0, 0, 0, 0, -2] }),
    ),
  )

  it('says beside what it was read, of how many, and what lies outside with how far', () => {
    expect(line(besideProfile(its, five), 'beside ')).toBe(
      'beside "quiet piano records", 5 recordings (lopsided): outside in bass +6.4 and loudness +3.0 dB',
    )
  })

  it('has the codes that an answer names this by, and no other', () => {
    const codesIn = (each: Report): string | undefined =>
      /^[^:]*? recordings? ?(?:alone)?(?: \((.*?)\))?: /.exec(line(each, 'beside ') ?? '')?.[1]
    const beside = (whole: Partial<WholeReport>): Report => ({
      ...report(whole),
      remarks: [DRY, NARROW],
    })
    // What is worth a look besides has its own list, with its own codes.
    const wide = besideProfile(beside({ balance: its.whole.balance }), five)
    expect(codesIn(wide)).toBe('lopsided')
    expect(reportText(wide)).toContain('worth a look, by taste (dry):')
    expect(codesIn(besideProfile(beside({}), profile(track())))).toBeUndefined()
    const far = besideProfile(beside({ ...band('highs', -20), width: null }), profile(track()))
    expect(codesIn(far)).toBe('dark and narrow')
  })

  it('tells the balance beside the middle of them', () => {
    expect(line(besideProfile(its, five), 'balance')).toBe(
      'balance, in dB beside their middle: sub -1.0, bass +8.4, low mids 0.0, mids 0.0, upper mids 0.0, highs 0.0, air +2.0',
    )
    const four = profile(...[9, 1, 5, 2].map((level) => track(band('bass', level))))
    expect(line(besideProfile(report(band('bass', 4)), four), 'balance')).toContain('bass +0.5')
  })

  it('leaves out of the balance what either of them has not', () => {
    const beside = besideProfile(report(band('air', null)), profile(track(band('sub', null))))
    expect(line(beside, 'balance')).toMatch(/: bass 0\.0, .*, highs 0\.0$/)
  })

  it('says where nothing lies outside', () => {
    expect(line(besideProfile(report(), profile(track(), track())), 'beside ')).toBe(
      'beside "quiet piano records", 2 recordings: inside all that they span',
    )
    expect(line(besideProfile(report(), profile(track())), 'beside ')).toBe(
      'beside "quiet piano records", one recording alone: inside all that it spans',
    )
  })

  it('says that one is one', () => {
    const its = piece({ overLoudness: 21, limited: 8 })
    const [one, two] = [dense(13), dense(9)].map((each) => besideProfile(its, profile(each)))
    expect(line(one, 'beside ')).toMatch(
      /^beside "quiet piano records", one recording alone \(too_peaky\): /,
    )
    expect(line(one, 'balance')).toMatch(/^balance, in dB beside that recording: sub 0\.0/)
    expect(line(one, 'beside ')).toContain('denser, as dense as that one is: leave 6 ')
    expect(line(two, 'beside ')).toContain('before its last limiter than that one is: leave 6 ')
  })

  it('answers whether that loudness can be had as dense as they are, and what is missing', () => {
    const its = piece({ overLoudness: 21, limited: 8 })
    const beside = besideProfile(its, profile(dense(16), dense(13)))
    expect(line(beside, 'beside ')).toBe(
      'beside "quiet piano records", 2 recordings (too_peaky): inside all that they span; at -14 LUFS its last limiter holds 8 dB and makes it 8 dB denser, as dense as they are: leave 6 dB of that to the limiter, and 2 dB to tape or drive on parts, groups or the mix',
    )
    // It is said once, and not again among what is worth a look.
    expect(reportText(beside)).not.toContain('worth a look')
    const odd = piece({ overLoudness: 23, limited: 9.7 }, -14.26)
    expect(line(besideProfile(odd, profile(dense(13))), 'beside ')).toContain(
      '; at -14.3 LUFS its last limiter holds 9.7 dB and makes it 9.7 dB denser',
    )
    // Its peaks lie outside in its file as well here, which is told with how far.
    const looser = besideProfile(its, profile(dense(10), dense(9)))
    expect(line(looser, 'beside ')).toBe(
      'beside "quiet piano records", 2 recordings (too_peaky): outside in peaks over loudness +1.0 dB; at -14 LUFS it is 9 dB less dense before its last limiter than they are: leave 6 dB of that to the limiter, and 3 dB to tape or drive on parts, groups or the mix',
    )
  })

  /** What the line says to do about a piece, after the figures. */
  const next = (its: Report, ...tracks: readonly ProfileTrack[]): string | undefined => {
    const [, then] = line(besideProfile(its, profile(...tracks)), 'beside ')?.split(' dB; ') ?? []
    return then
  }

  it('tells one that is louder and denser than they are to come down, and nothing of high peaks', () => {
    const its = piece({ overLoudness: 19, limited: 12 }, -10)
    const beside = besideProfile(its, profile(dense(13)))
    expect(line(beside, 'beside ')).toBe(
      'beside "quiet piano records", one recording alone: outside in loudness +1.0 and peaks over loudness -1.0 dB; a lower "mix.loudness" makes it quieter',
    )
    expect(codes(beside)).toEqual([])
  })

  it('says how low "mix.peak" has to be to make a piece denser, which is under its own peak', () => {
    const lower = (peak: string): string => `a "mix.peak" under ${peak} dBTP makes it denser`
    const its = { overLoudness: 15, limited: 2 }
    expect(next(piece(its), dense(9))).toBe(lower('-1.0'))
    // They came out a hair over what was asked, which is the one to go under.
    expect(next(piece(its, -14, { peak: -0.8 }), dense(9))).toBe(lower('-1.0'))
    // Its peaks do not come up to what was asked, so between that and them nothing changes.
    const low = piece({ overLoudness: 11.4, limited: 0 }, -20, { peak: -8.6 })
    expect(next(low, track({ loudness: -20, peak: -12 }))).toBe(lower('-8.6'))
    // Under -12 there is no "mix.peak".
    const [lowest, over] = [-12, -11.9].map((peak) =>
      piece({ overLoudness: 13, limited: 0 }, -25, { peak }),
    )
    const other = track({ loudness: -25, peak: -16 })
    expect(outside(lowest, other)).toEqual([{ figure: 'peaks over loudness', by: 1 }])
    expect(next(lowest, other)).toBeUndefined()
    expect(next(over, other)).toBe(lower('-11.9'))
    // Where more is missing than the last limiter can give, or it holds hard already, that is no way.
    expect(next(piece({ overLoudness: 18.1, limited: 5.1 }), dense(9))).toMatch(/^at -14 LUFS/)
    expect(next(piece({ overLoudness: 14, limited: 7 }), dense(9.9))).toBeUndefined()
  })

  it('says what makes a piece louder, and that it gets denser by that', () => {
    const its = piece({ overLoudness: 14, limited: 0 }, -24, { peak: -10 })
    const louder = 'a higher "mix.loudness" makes it louder'
    expect(outside(its, dense(14))).toEqual([{ figure: 'loudness', by: -7 }])
    expect(next(its, dense(14))).toBe(louder)
    expect(outside(its, dense(10))).toHaveLength(2)
    expect(next(its, dense(10))).toBe(`${louder}, and denser once its peaks come to "mix.peak"`)
    // It is denser than all of them here, and has to get no denser.
    expect(outside(its, dense(20))).toHaveLength(2)
    expect(next(its, dense(20))).toBe(louder)
    // One whose peaks were held hard gets no louder by asking for more.
    const held = (limited: number): Report => piece({ overLoudness: 14, limited }, -24)
    const loud = track({ loudness: -14, peak: 10 })
    expect(outside(held(6.1), loud)?.[0].figure).toBe('loudness')
    expect([held(6), held(6.1)].map((each) => next(each, loud))).toEqual([louder, undefined])
  })

  it('says how a piece gets as wide and as bright as they are', () => {
    const [wider, brighter] = [
      '"pan" moves parts aside, and a space opens it',
      'brighter sounds, a filter that opens, or an EQ that lifts "presence" and "air" bring out its highs',
    ]
    const highs = [0, 0, 0, 0, 0, -20, 0]
    const beside = (whole: Partial<WholeReport>, remarks: readonly Remark[]) =>
      next({ ...piece({}, -14, { balance: EVEN, ...whole }), remarks }, dense(13, EVEN))
    expect(beside({ width: -40 }, [NARROW])).toBe(wider)
    expect(beside({ balance: highs }, [DARK])).toBe(brighter)
    expect(beside({ width: -40, balance: highs }, [DARK, NARROW])).toBe(`${wider}; ${brighter}`)
    // It is so where there is none of it at all, and not where there is too much.
    const none = { width: null, balance: [0, 0, 0, 0, 0, null, 0] }
    const its = { ...piece({}, -14, none), remarks: [DARK, NARROW] }
    expect(line(besideProfile(its, profile(dense(13, EVEN))), 'beside ')).toBe(
      `beside "quiet piano records", one recording alone (dark and narrow): outside in sides (none) and highs (none); ${wider}; ${brighter}`,
    )
    expect(beside({ width: 0, balance: [0, 0, 0, 0, 0, 20, 0] }, [])).toBeUndefined()
  })

  it('has nothing to do about a file, which is what it is', () => {
    const file = report({ loudness: -24, peak: -9, width: -40, balance: [0, 0, 0, 0, 0, -20, 0] })
    const figures = outside(file, dense(9, EVEN))?.map(({ figure }) => figure)
    expect(figures?.sort()).toEqual(['highs', 'loudness', 'peaks over loudness', 'sides'])
    expect(next(file, dense(9, EVEN))).toBeUndefined()
  })

  it('says what it has and none of them has, which is held against nothing', () => {
    const old = track({ width: null, balance: [1, 2, 3, 4, 5, null, null] })
    const beside = besideProfile(report({ width: -3 }), profile(old, old))
    expect(line(beside, 'beside ')).toBe(
      'beside "quiet piano records", 2 recordings: inside all that can be compared; it alone has sides, highs and air',
    )
    expect(beside.profile?.alone).toEqual(['sides', 'highs', 'air'])
    // It lacks what they lack.
    const like = besideProfile(report({ width: null, ...band('air', null) }), profile(old))
    expect(like.profile?.alone).toEqual(['highs'])
    expect(besideProfile(report(), profile(track())).profile).not.toHaveProperty('alone')
  })

  it('says what nobody knows of a sound that is too short for it', () => {
    // It is heard: it has a loudest place, though no loudness as a whole.
    const short = { seconds: 0.2, loudness: null, range: null }
    const beside = besideProfile(report(short), profile(track(), track()))
    expect(line(beside, 'beside ')).toBe(
      'beside "quiet piano records", 2 recordings: inside all that can be compared; it has no loudness, peaks over loudness or range',
    )
    expect(beside.profile?.unknown).toEqual(['loudness', 'peaks over loudness', 'range'])
    // Where nobody knows it of any of them either, there is nothing to say of it.
    const old = besideProfile(report(short), profile(track({ range: null })))
    expect(old.profile?.unknown).toEqual(['loudness', 'peaks over loudness'])
    // What it has none of, and can have, is known of it: it is told as none.
    const none = besideProfile(report({ ...short, width: null }), profile(track()))
    expect(none.profile?.unknown).toEqual(beside.profile?.unknown)
    expect(besideProfile(report(), profile(track())).profile).not.toHaveProperty('unknown')
  })

  it('says both beside what lies outside', () => {
    const its = report({
      seconds: 0.2,
      loudness: null,
      range: null,
      balance: [1, 20, 3, 4, 5, 6, 7],
    })
    const beside = besideProfile(its, profile(track({ width: null }), track({ width: null })))
    expect(beside.profile?.outside).toEqual([{ figure: 'bass', by: 14 }])
    expect(line(beside, 'beside ')).toMatch(
      /: outside in bass \+14\.0 dB; it alone has sides; it has no loudness, peaks over loudness or range$/,
    )
  })

  it('names what is not there as none, and not as a number', () => {
    const none = besideProfile(report({ width: null }), profile(track()))
    expect(line(none, 'beside ')).toMatch(/ alone \(narrow\): outside in sides \(none\)$/)
    const less = besideProfile(report({ ...band('bass', 7), width: null }), five)
    expect(line(less, 'beside ')).toMatch(/: outside in sides \(none\) and bass \+6\.0 dB$/)
    expect(reportText(none) + reportText(less)).not.toMatch(/null|NaN|Infinity/)
  })

  it('says of a silent one what it stands beside, and holds it to nothing', () => {
    const none = { loudness: null, loudest: null, peak: null, range: null, width: null }
    const silent = report({ ...none, balance: EVEN.map(() => null) })
    const beside = besideProfile(silent, five)
    expect(beside.remarks).toEqual([])
    expect(beside.profile?.outside).toEqual([])
    expect(line(beside, 'beside ')).toMatch(/^beside "quiet piano records", 5 recordings: nothing/)
  })

  it('names in full two other things that are worth a look', () => {
    const more = { ...its, remarks: [LIMITED, LOPSIDED, DRY, NARROW, SAME] }
    const text = reportText(besideProfile(more, five))
    expect(text).toContain(`:\n- ${LIMITED.said}\n- ${DRY.said}\n- and 1 more in the report: same`)
  })

  it('is as it was where no recordings are named', () => {
    expect(line(its, 'beside ')).toBeUndefined()
    expect(line(its, 'balance')).toContain('beside an even mix that is as loud: sub 0.0, bass +7.4')
    expect(reportText({ ...its, remarks: [LOPSIDED] })).toContain(`:\n- ${LOPSIDED.said}\n`)
  })
})

describe('how much longer a report is beside recordings', () => {
  /** A name that is as long as one can be. */
  const LONG = 'slow and quiet piano records from the last years'
  const far = [2, 3, 1].map((n) =>
    trackOf({
      ...{ ...WHOLE, loudness: -30 - n, peak: -40, range: 40 + n, width: 40 },
      balance: EVEN.map((_, at) => (at % 2 ? 40 + n : -40 - n)),
    }),
  )
  const longer = (its: Report, title: string, tracks: readonly ProfileTrack[]): number =>
    reportText(besideProfile(its, { title, tracks })).length - reportText(its).length

  it.each([
    ['nothing', []],
    ['two things', [DRY, NARROW]],
    ['three things', [LIMITED, LOPSIDED, DRY]],
    ['many things', [LOPSIDED, DARK, DRY, NARROW, SAME, SAME]],
  ])('is 250 characters at most, with %s worth a look besides', (_, remarks) => {
    for (const title of [LONG, 'ours']) {
      for (const tracks of [far, [track({ balance: EVEN })], [track({ width: null })]]) {
        for (const its of [piece({ overLoudness: 41.5 }), report(), report({ width: null })]) {
          expect(longer({ ...its, remarks }, title, tracks)).toBeLessThanOrEqual(250)
        }
      }
    }
  })

  it('is so with a name of any length, though everything else takes the most room it can', () => {
    // An even one is told as 0.0 in each band, and beside these as +42.0 or -42.0.
    // Its upper mids have the longest name of all, and lie furthest outside.
    const its = piece({ overLoudness: 41.5, limited: 38.2 }, -14.5)
    const balance = EVEN.map((_, at) => (at === 4 ? 0.1 : 0))
    const even = { ...its, whole: { ...its.whole, balance, width: 0, range: 20 } }
    const hundred = Array.from({ length: 100 }, (_, n) => far[n % far.length])
    for (const tracks of [far, far.slice(1, 2), hundred]) {
      const by = Array.from({ length: 48 }, (_, n) => longer(even, 'x'.repeat(n + 1), tracks))
      // One of these names takes all of the room there is.
      expect(Math.max(...by)).toBe(250)
    }
    const { profile: its100 } = besideProfile(even, profile(...hundred))
    expect(its100?.outside[0].figure).toBe('upper mids')
    expect(its100?.tooHigh?.limiter).not.toBe(6)
  })

  const crowded = (title: string): string =>
    line(besideProfile(piece({ overLoudness: 41.5 }), { title, tracks: far }), 'beside ') ?? ''

  it('names what lies furthest outside where not all has room, and counts the rest', () => {
    expect(crowded(LONG)).toMatch(
      /: outside in [a-z ]+ [+-][\d.]+( dB|, .* dB) and \d+ more; at -14 LUFS/,
    )
    const named = (title: string): number => crowded(title).match(/[+-]\d+\.\d/g)?.length ?? 0
    expect(named('ours')).toBeGreaterThan(named(LONG))
    // What is told of an earlier version takes none of that room.
    const its = besideProfile(piece({ overLoudness: 41.5 }), { title: LONG, tracks: far })
    const since = { name: 'harbour-at-six@1', changes: ['the whole +5.5 dB'] }
    expect(reportText(its, { since })).toContain(`\n${crowded(LONG)}\n`)
  })

  it('says where a piece lies before it says what to do, and all of it where there is room', () => {
    // What goes with an even mix leaves its room to this line, and that is more each time.
    const lines = Array.from({ length: 80 }, (_, n) => {
      const its = {
        ...piece({ overLoudness: 41.5 }),
        remarks: [{ ...LOPSIDED, said: 'x'.repeat(n * 10) }],
      }
      expect(longer(its, LONG, far)).toBeLessThanOrEqual(250)
      return line(besideProfile(its, { title: LONG, tracks: far }), 'beside ') ?? ''
    })
    const told = [...new Set(lines)]
    const all = told[told.length - 1]
    const codes = '(too_peaky, lopsided, dark and narrow)'
    expect(all).toContain(`beside "${LONG}", 3 recordings ${codes}: outside in range `)
    expect(all.match(/ [+-]\d+\.\d/g)).toHaveLength(11)
    expect(all).toMatch(
      / less dense before its last limiter than they are: leave .* on parts, groups or the mix; a lower "mix\.loudness" makes it quieter; "pan" .* opens it; brighter .* its highs$/,
    )
    // What to do goes first where there is less room, the longest of it before the rest.
    const parts = ['parts, groups or', 'makes it quieter', '"pan"', 'brighter']
    const holds = told.map((each) => [
      !/ and \d+ more/.test(each),
      ...parts.map((part) => each.includes(part)),
    ])
    for (const each of holds) expect(each).toEqual([...each].sort().reverse())
    expect(new Set(holds.map(String)).size).toBe(parts.length + 2)
    // How much is missing is said in any case.
    for (const each of told)
      expect(each).toMatch(/: leave 6 dB (of that )?to the limiter, and [\d.]+ dB/)
  })

  it('counts what cannot be compared where there is no room to name it', () => {
    const old = far.map(({ balance, ...each }) => ({
      ...{ ...each, range: null, width: null },
      balance: [...balance.slice(0, 5), null, null],
    }))
    const lines = Array.from({ length: 40 }, (_, n) => {
      const remarks = [{ ...LOPSIDED, said: 'x'.repeat(n * 10) }]
      const its = { ...piece({ overLoudness: 41.5 }), remarks }
      return line(besideProfile(its, profile(...old)), 'beside ') ?? ''
    })
    expect(lines[0]).toMatch(/: outside in [^;]+; 4 cannot be compared; at -14 LUFS/)
    // With more room it is named, and with more yet the rest is said in full as well.
    const [named, inFull] = [
      '; it alone has range, sides, highs and air; at -14 LUFS',
      'parts, groups or the mix',
    ].map((part) => lines.map((each) => each.includes(part)))
    expect(named.indexOf(true)).toBeGreaterThan(0)
    expect(inFull.indexOf(true)).toBeGreaterThan(named.indexOf(true))
  })

  it('is as short as it can be where there is no room for it at all', () => {
    // Two things that are so beside an even mix alone leave their places to two that take long to say.
    const long = (code: 'dry' | 'clean'): Remark => ({ code, said: 'x'.repeat(300) })
    const its = piece({ overLoudness: 41.5 })
    const remarks = [LOPSIDED, NARROW, long('dry'), long('clean')]
    const beside = besideProfile({ ...its, remarks }, { title: LONG, tracks: far })
    expect(line(beside, 'beside ')).toBe(
      'beside "slow and quiet piano reco...", 3 recordings (too_peaky, lopsided, dark and narrow): outside in 11 figures; at -14 LUFS it is 47 dB less dense before its last limiter: leave 6 dB to the limiter, and 41 dB to tape or drive',
    )
  })

  it('has the start of a long name where all of it has no room', () => {
    const roomy = besideProfile(report(), { title: LONG, tracks: [track()] })
    expect(line(roomy, 'beside ')).toContain(`"${LONG}", one recording alone: inside`)
    expect(crowded(LONG)).toMatch(
      /^beside "slow and quiet piano reco\.\.\.", 3 recordings \(too_peaky, lopsided, dark and narrow\): /,
    )
    expect(crowded('x'.repeat(28))).toContain(`"${'x'.repeat(28)}"`)
    // What is written as two signs is one letter, and is cut off whole.
    const [some, more] = ['x'.repeat(24), 'x'.repeat(22)]
    expect(crowded(`${some}🎹${more}`)).toContain(`"${some}🎹..."`)
  })
})

/** Six of one kind: the same parts with other sounds, levels and tempos, each as loud as such a piece is made. */
const FOURS: readonly JsonObject[] = [
  { mix: { loudness: -12 } },
  {
    ...{ tempo: 98, mix: { loudness: -12 } },
    parts: {
      ...{ kick: { preset: 'Deep and round' }, snare: { preset: 'Small and tight' } },
      bass: { preset: 'Short thump' },
    },
  },
  {
    ...{ tempo: 110, mix: { loudness: -11 } },
    parts: {
      ...{ kick: { preset: 'Tight and dry' }, bass: { preset: 'Rubber bass' } },
      chords: { sound: 'tine-piano', preset: 'Barking stage' },
    },
  },
  {
    ...{ tempo: 102, mix: { loudness: -13 } },
    parts: {
      ...{ snare: { preset: 'Pushed hard' }, hats: { preset: 'High and snappy', level: -2 } },
      chords: { preset: 'Accordion', level: 1 },
    },
  },
  {
    ...{ tempo: 94, mix: { loudness: -12.5 } },
    parts: {
      ...{ kick: { level: 2 }, bass: { sound: 'string-bass', preset: 'Bright pick' } },
      chords: { sound: 'guitar', preset: 'Muted pattern' },
    },
  },
  {
    ...{ tempo: 114, mix: { loudness: -11.5 } },
    parts: {
      ...{ kick: { preset: 'Low and heavy' }, snare: { preset: 'Dusty' } },
      ...{ bass: { level: -2 }, chords: { level: -2 } },
    },
  },
]

describe('pieces that were made', () => {
  const reporter = new Reporter()
  const made: Report[] = []
  const four = (change: JsonObject): Promise<Report> =>
    reporter.changed(CLEAN_PIECES.four, change).then((its) => its.report)
  const files = (reports: readonly Report[]): Profile =>
    profile(...reports.map(({ whole }) => trackOf(whole)))
  const outsideOf = (its: Report, beside: readonly Report[]): number | undefined =>
    besideProfile(its, files(beside)).profile?.outside.length
  /** How much nearer its peaks are to its loudness once the last limiter was over it, in dB. */
  const cameDown = ({ piece, whole }: Report): number =>
    (piece?.overLoudness ?? NaN) - (trackOf(whole).overLoudness ?? NaN)

  beforeAll(async () => {
    readAssetsFromSource()
    for (const change of FOURS) made.push(await four(change))
  }, 120_000)
  afterAll(() => setAssetReader(undefined))

  it('lie outside in one figure at most beside the others of their kind', () => {
    const counts = made.map((its) =>
      outsideOf(
        its,
        made.filter((each) => each !== its),
      ),
    )
    expect(counts).toHaveLength(6)
    for (const count of counts) expect(count).toBeLessThanOrEqual(1)
  })

  it.each(['alone', 'bedroom'])(
    'lie outside in more where they are of another kind: %s',
    async (kind) => {
      const { report: other } = await reporter.of(CLEAN_PIECES[kind])
      expect(outsideOf(other, made)).toBeGreaterThan(2)
    },
  )

  it('lie outside in nothing beside their own finished file', () => {
    for (const its of made) expect(outsideOf(its, [its])).toBe(0)
  })

  it('have peaks too high for their own file where these were held down by more than is let pass', async () => {
    const [soft, hard] = await Promise.all(
      [-16, -14.5].map((loudness) => four({ mix: { loudness } })),
    )
    expect(soft.piece?.limited).toBeGreaterThan(5)
    expect(soft.piece?.limited).toBeLessThan(6)
    expect(codes(besideProfile(soft, files([soft])))).not.toContain('too_peaky')
    expect(hard.piece?.limited).toBeLessThan(9)
    for (const its of [hard, ...made]) {
      expect(its.piece?.limited).toBeGreaterThan(6)
      const beside = besideProfile(its, files([its]))
      expect(codes(beside)).toContain('too_peaky')
      expect(beside.profile?.tooHigh?.by).toBeCloseTo(cameDown(its))
    }
    // The same piece says what about 6 dB of holding are worth.
    const [loud] = made
    expect(loud.piece?.limited).toBeGreaterThan(11)
    const { limiter = NaN } = besideProfile(loud, files([loud])).profile?.tooHigh ?? {}
    expect(Math.abs(limiter - cameDown(soft))).toBeLessThan(0.6)
  })

  it('have them no more with tape on a group of what strikes, as the text says', async () => {
    const [hard] = made
    const drums = { group: 'drums' }
    const taped = await four({
      ...{ mix: { loudness: -12 }, parts: { kick: drums, snare: drums, hats: drums } },
      groups: { drums: { effects: [{ device: 'tape', preset: 'Hot glue' }] } },
    })
    const beside = files([hard])
    expect(codes(besideProfile(hard, beside))).toContain('too_peaky')
    expect(codes(besideProfile(taped, beside))).not.toContain('too_peaky')
    expect(taped.piece?.overLoudness).toBeLessThan((hard.piece?.overLoudness ?? NaN) - 4)
  })
})
