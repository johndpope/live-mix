// A report read beside recordings that a person chose: what is kept of them,
// how far they span, what lies outside of that, and what is said of it.

import { type Profile, type ProfileTrack } from '../report/profile-figures'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type Role } from '../piece/roles'
import { type PieceReport, type Remark, type Report, reportText, type Score } from '../report'
import { BESIDE, besideEvenMix, besideProfile, oddOneOut, trackOf } from '../report/profile'
import { roomSaid, spansSaid } from '../report/profile-words'
import { BALANCE_BANDS, type PartReport, type Problem, type WholeReport } from '../report/types'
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

/** Another recording, which measures the same unless said. It is not as long, so it is not taken for that one itself. */
const track = (whole: Partial<WholeReport> = {}): ProfileTrack =>
  trackOf({ ...WHOLE, seconds: 90, ...whole })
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
const near = (its: Report, ...tracks: readonly ProfileTrack[]) =>
  besideProfile(its, profile(...tracks)).profile?.near
const codes = ({ remarks }: Report): string[] => remarks.map(({ code }) => code)
const said = ({ remarks }: Report, code: string): string | undefined =>
  remarks.find((each) => each.code === code)?.said
/** The line of a text, or of the text of a report, that starts so. */
const line = (its: Report | string, start: string): string | undefined =>
  (typeof its === 'string' ? its : reportText(its))
    .split('\n')
    .find((each) => each.startsWith(start))

/** What a text says of the recordings that a report is read beside. It begins with its codes where it has any. */
const lineBeside = (its: Report | string): string | undefined =>
  (typeof its === 'string' ? its : reportText(its))
    .split('\n')
    .find((each) => /^(?:(?:too_peaky|lopsided|dark|narrow)\b.* )?beside /.test(each))

/** That the person said of all that a report has for worth a look that it is fine, and what is told behind that. */
const fineIn =
  ({ remarks }: Report) =>
  (its: Problem | Remark): string | undefined =>
    remarks.some((each) => each === its) ? 'slow-lamp@7' : undefined
const FINE = ' (the person said of slow-lamp@7 that this is fine)'

describe('what is kept of a recording', () => {
  it('is what it measures as a whole, with how far its peak lies over its loudness', () => {
    expect(trackOf({ ...WHOLE, loudness: -9.2, peak: -0.9 })).toEqual({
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

describe('what lies past recordings', () => {
  it.each(FIGURES)('is near enough, in the %s of one alone, up to %d dB', (figure, room, moved) => {
    const one = track()
    for (const way of [1, -1]) {
      const [within, over] = [room, room + 0.4].map((by) => report(moved(way * by)))
      expect(near(within, one)).toEqual([{ figure, by: way * room }])
      expect(outside(within, one)).toEqual([])
      expect(outside(over, one)).toEqual([{ figure, by: way * (room + 0.4) }])
      expect(near(over, one)).toEqual([])
    }
    expect([near(report(), one), outside(report(), one)]).toEqual([[], []])
  })

  it.each(FIGURES)(
    'counts, in the %s of three, from the lowest or the highest of them',
    (figure, room, moved) => {
      const three = [track(moved(1)), track(moved(-2)), track(moved(0.5))]
      expect(near(report(moved(-1.9)), ...three)).toEqual([])
      // Beside three there is half as much room as beside one.
      expect(near(report(moved(1 + room / 2)), ...three)).toEqual([{ figure, by: room / 2 }])
      expect(near(report(moved(-2 - room / 2)), ...three)).toEqual([{ figure, by: -room / 2 }])
      const [over, under] = [1.4 + room / 2, -2.4 - room / 2].map((db) => report(moved(db)))
      expect(outside(over, ...three)).toEqual([{ figure, by: room / 2 + 0.4 }])
      expect(outside(under, ...three)).toEqual([{ figure, by: -room / 2 - 0.4 }])
    },
  )

  it('has as much room as beside one, where one alone has that figure', () => {
    const three = [track(), track({ range: null }), track({ range: null })]
    expect(outside(report({ range: 9 }), ...three)).toEqual([])
    expect(outside(report({ range: 9.3 }), ...three)).toEqual([{ figure: 'range', by: 4.3 }])
    expect(outside(report({ range: 0.7 }), ...three)).toEqual([{ figure: 'range', by: -4.3 }])
    expect(outside(report({ range: 90 }), track({ range: null }))).toEqual([])
  })

  it('is near enough up to the room as it is told', () => {
    // Beside two it is two thirds of 4 LU, which is told as 2.7.
    const two = [track(), track()]
    expect(roomSaid(two)).toBe(
      '2.7 LU in range, 2 dB in loudness and peaks over loudness and 4 dB in the others',
    )
    expect(near(report({ range: 7.7 }), ...two)).toEqual([{ figure: 'range', by: 2.7 }])
    expect(outside(report({ range: 7.8 }), ...two)).toEqual([{ figure: 'range', by: 2.8 }])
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
      { figure: 'sides', by: 14 },
    ])
    // Where none has any, nobody knows how wide they would be.
    expect(outside(report({ width: 0 }), track(none))).toEqual([])
  })

  it('has what is furthest first, by how much each figure is allowed', () => {
    const its = report({ range: 11, width: -5.6, balance: [1, 2, 3, 4, 8, 7, -11] })
    expect(outside(its, track())).toEqual([
      { figure: 'air', by: -18 },
      { figure: 'range', by: 6 },
      { figure: 'sides', by: 8.4 },
    ])
    expect(near(its, track())).toEqual([
      { figure: 'upper mids', by: 3 },
      { figure: 'highs', by: 1 },
    ])
  })

  it('is told beside what they reached themselves, and how much room there is past that', () => {
    const [soft, loud] = [-16.2, -13.1].map((loudness) => track({ loudness, peak: -1 }))
    const bands = 'sub 1, bass 2, low mids 3, mids 4, upper mids 5, highs 6, air 7 dB'
    expect(spansSaid([soft, loud])).toBe(
      `loudness -16.2 to -13.1 LUFS, peaks over loudness 12.1 to 15.2 dB, range 5 LU, sides -14 dB beside the middle, and beside an even mix ${bands}`,
    )
    expect(roomSaid([soft])).toBe(
      '4 LU in range, 3 dB in loudness and peaks over loudness and 6 dB in the others',
    )
    // A figure that fewer of them have is less sure, and one of them has no end to how little there is.
    const old = track({ width: null })
    expect(spansSaid([soft, loud, old])).toContain(', sides up to -14 dB beside the middle, ')
    expect(roomSaid([soft, loud, old])).toBe(
      '2 LU in range, 4 dB in sides, 1.5 dB in loudness and peaks over loudness and 3 dB in the others',
    )
  })
})

describe('the one of some recordings that lies outside the others', () => {
  /** What lies as far over the others, or under them, in its loudness, its density, its range and its sides. */
  const [over, under] = [
    { loudness: -6, range: 15, width: -1 },
    { loudness: -26, range: 0, width: -27 },
  ]
  const oddOf = (...tracks: readonly ProfileTrack[]): readonly string[] | undefined =>
    oddOneOut(tracks)?.outside.map(({ figure }) => figure)

  it('is told with what it lies outside in, the furthest first, wherever it stands among them', () => {
    const [one, other, far] = [track(), track({ range: 6 }), track(over)]
    for (const tracks of [
      [far, one, other],
      [one, far, other],
      [one, other, one, far],
    ]) {
      expect(oddOneOut(tracks)?.track).toBe(far)
      expect(oddOf(...tracks)).toEqual(['loudness', 'peaks over loudness', 'range', 'sides'])
    }
  })

  it('is none that does so in three figures alone, which one in three of a kind does', () => {
    // Beside the two others there is room for 2 dB in how dense it is, as for a piece.
    expect(oddOf(track(), track(), track({ ...over, peak: 6 }))).toBeUndefined()
    expect(oddOf(track(), track(), track({ ...over, peak: 5.9 }))).toHaveLength(4)
  })

  it('is none where another one does so in as many', () => {
    expect(oddOf(track(), track(), track(over), track(under))).toBeUndefined()
    const more = track({ ...under, balance: [1, 2, 3, 4, 5, 6, 40] })
    expect(oddOf(track(), track(), track(over), more)).toHaveLength(5)
  })

  it('is neither of two, however far apart they are', () => {
    expect(oddOf(track(), track(over))).toBeUndefined()
    expect(oddOf(track(over))).toBeUndefined()
    expect(oddOf()).toBeUndefined()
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
    expect(beside.profile?.besideEvenMix).toEqual({ problems: [], remarks: its.remarks })
    const same = besideProfile({ ...its, remarks: [LIMITED, DRY] }, profile(dark, darker))
    expect(same.profile).not.toHaveProperty('besideEvenMix')
  })

  it('is what lies outside of it, though an even mix is allowed to be so', () => {
    const its = report({ width: -12, balance: [0, 4, 0, 0, 0, -8, 0] }, { remarks: [DRY] })
    const beside = besideProfile(its, profile(track({ width: 0, balance: [0, -5, 0, 0, 0, 1, 0] })))
    expect(codes(beside).sort()).toEqual(['dark', 'dry', 'lopsided', 'narrow'])
    expect(said(beside, 'lopsided')).toContain('more bass (9 dB) than')
    expect(said(beside, 'dark')).toMatch(/ lie 9 dB under that of "[^"]*": brighter sounds/)
    expect(said(beside, 'narrow')).toMatch(/ lie 12 dB under that of "[^"]*": "pan"/)
    for (const code of ['lopsided', 'dark', 'narrow']) {
      expect(said(beside, code)).toContain('"quiet piano records"')
      expect(said(beside, code)).not.toMatch(/even mix/)
    }
    const two = [track({ width: 0 }), track({ width: 4 })]
    expect(said(besideProfile(report({ width: -12 }), profile(...two)), 'narrow')).toContain(
      ' lie 12 dB under the lowest of "quiet piano records"',
    )
  })

  it('is not that it has less of a band, more of its highs or wider sides', () => {
    const its = report({ width: -2, balance: [-20, 0, 0, 0, 0, 13, 0] })
    const beside = besideProfile(its, profile(track({ balance: EVEN })))
    expect(beside.profile?.outside.map(({ figure }) => figure)).toEqual(['sub', 'highs', 'sides'])
    expect(codes(beside)).toEqual(['lopsided'])
    expect(said(beside, 'lopsided')).toBe(
      'it has more highs (13 dB) than that of "quiet piano records": duller sounds, a filter that closes, or a "parametric-eq" on the mix that lowers 6500 Hz take back its highs',
    )
    // Nothing that was tried brings bass back, so it is told alone.
    const low = report({ balance: [0, 13, 0, 0, 0, 0, -13] })
    expect(said(besideProfile(low, profile(track({ balance: EVEN }))), 'lopsided')).toBe(
      'it has more bass (13 dB) than that of "quiet piano records"',
    )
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
    const sections = ['A', 'B']
    expect(first({ ...LIMITED, at, sections })).toMatchObject({ code: 'too_peaky', at, sections })
  })

  it('has no time where the one it had is of another band', () => {
    const its = report({ balance: [0, 8, 0, 0, 0, 1, 0] }, { remarks: [LOPSIDED] })
    const [other] = besideProfile(its, profile(track({ balance: [0, 8, 0, 0, 0, -9, 0] }))).remarks
    expect(other.said).toContain('highs (10 dB)')
    expect(other).not.toHaveProperty('at')
  })

  it('has the time of the band that is told first, where there are two', () => {
    // An even mix has least of its bass, so the time is that of its bass.
    const lopsided = { ...LOPSIDED, sections: ['A', 'B'] }
    const its = report({ balance: [0, 8, 0, 7, 0, 0, 0] }, { remarks: [lopsided] })
    const first = (bass: number, mids: number): Remark =>
      besideProfile(its, profile(track({ balance: [0, bass, 0, mids, 0, 0, 0] }))).remarks[0]
    const [ofBass, ofMids] = [first(0, 0), first(1.5, -1)]
    expect(ofBass.said).toContain('more bass (8 dB) and mids (7 dB) than')
    expect(ofBass).toMatchObject({ at: LOPSIDED.at, sections: ['A', 'B'] })
    expect(ofMids.said).toContain('more mids (8 dB) and bass (6.5 dB) than')
    for (const key of ['at', 'sections']) expect(ofMids).not.toHaveProperty(key)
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

describe('advice that would lead a piece away from recordings', () => {
  const held = (answer: string, db = 8): string =>
    `its peaks are held down by ${db} dB to make it this loud, which takes the edge off what strikes: ${answer}`
  const [quieter, softer, higher] = [
    'a lower "mix.loudness" gives it back',
    'drive on what strikes, or softer hits, leave less to hold down',
    'a higher "mix.peak" leaves less to hold down',
  ]
  const at = (loudness: number, over = 13): ProfileTrack =>
    track({ loudness, peak: loudness + over })

  it('is not to turn down one that is no louder than they are', () => {
    // It lies 13 dB over its loudness in its file, and its last limiter holds 8 dB.
    const its = (over = 18): Report => ({
      ...piece({ overLoudness: over, limited: 8 }),
      remarks: [{ ...LIMITED, said: held(quieter), at: [{ seconds: 3, bar: 2 }] }],
    })
    const limited = (each: Report, ...tracks: readonly ProfileTrack[]): string | undefined =>
      said(besideProfile(each, profile(...tracks)), 'limited')
    expect(limited(its(), at(-12))).toBe(held(softer))
    expect(limited(its(), at(-14))).toBe(held(softer))
    expect(limited(its(), at(-16), at(-13))).toBe(held(softer))
    // One that is denser than all of them has to get no denser.
    expect(limited(its(), at(-12, 17))).toBe(held(higher))
    // One that is louder than all of them can come down, unless it is as dense by that alone.
    for (const loudness of [-16, -20]) {
      expect(limited(its(), at(loudness, 17))).toBe(held(quieter))
    }
    expect(limited(its(21), at(-16))).toBe(held(softer))
    // Nothing says how loud these are.
    expect(limited(its(), track({ loudness: null }))).toBe(held(quieter))
    const [first] = besideProfile(its(), profile(at(-12, 17))).remarks
    expect(first.at).toEqual([{ seconds: 3, bar: 2 }])
  })

  it('is not to turn it down for the lift that it lost either', () => {
    const lift = (its: Report, ...tracks: readonly ProfileTrack[]): string | undefined =>
      line(besideProfile(its, profile(...tracks)), 'lift: ')
    const [less, inParts] = ['ask for a lower "mix.loudness", or ', ''].map(
      (lower) =>
        `lift: holding its peaks down took 2.4 dB from how far its loudest two seconds stand over the rest: ${lower}hold them down in the parts they come from`,
    )
    const its = (over = 18): Report => piece({ overLoudness: over, limited: 8, liftLost: 2.4 })
    for (const near of [at(-6), at(-14), at(-12, 17)]) expect(lift(its(), near)).toBe(inParts)
    expect(lift(its(), at(-16), at(-13))).toBe(inParts)
    // One that is louder than all of them can come down, unless it is as dense by that alone.
    expect(lift(its(), at(-20, 17))).toBe(less)
    expect(lift(its(21), at(-16))).toBe(inParts)
    // One that missed what it asked is told to ask for less where it would be louder than they are.
    const lost = { ...its(26), problems: [missed] }
    expect(lift(lost, at(-20), at(-17))).toBe(less)
    expect(lift(lost, at(-13))).toBe(inParts)
    expect(line(its(), 'lift: ')).toBe(less)
  })

  const missed: Problem = {
    ...{ code: 'loudness_missed', said: 'it came to -17.6 LUFS where -14 was asked' },
    ...{ measured: -17.6, wanted: -14, try: { mix: { loudness: -18 } } },
    how: 'Ask for what it came to, or soften what strikes hardest',
  }
  /** It came to -17.6 LUFS, with its peaks at -1 and held down as far as they can be. */
  const its = {
    ...piece({ overLoudness: 26, limited: 12, asked: { loudness: -14, peak: -1 } }, -17.6),
    problems: [missed, { ...missed, code: 'silent_part' as const }],
  }

  it('is not to ask for less of one that is too quiet and was asked to be louder', () => {
    const [{ try: change, how, ...rest }, other] = besideProfile(its, profile(at(-13, 17))).problems
    expect(change).toBeUndefined()
    expect(how).toBe('Drive on what strikes, or softer hits, bring it there')
    expect(missed).toMatchObject(rest)
    expect(other).toBe(its.problems[1])
    const [{ how: louder }] = besideProfile(its, profile(at(-13, 20))).problems
    expect(louder).toBe('A higher "mix.peak" brings it there')
    const [{ how: denser }] = besideProfile(its, profile(at(-13, 10))).problems
    expect(denser).toBe(how)
    // As it was beside an even mix is told as before.
    expect(besideEvenMix(besideProfile(its, profile(at(-13, 17))))).toEqual(its)
  })

  it('is not to make room for a loudness at which one is louder than they are, or denser', () => {
    const problems = (...tracks: readonly ProfileTrack[]): readonly Problem[] =>
      besideProfile(its, profile(...tracks)).problems
    const less = [{ ...missed, how: 'Ask for what it came to' }, its.problems[1]]
    // It is louder than this one already, and no louder than these two before it comes to -14.
    expect(problems(at(-24))).toEqual(less)
    expect(problems(at(-20), at(-17))).toEqual(less)
    // One of these is as loud as that. Its peaks lie 13 dB over it then, and theirs 17.
    expect(problems(at(-18, 17), at(-13, 17))).toEqual(less)
    // What is among them at -14, or near enough, gets there either way.
    expect(problems(at(-18, 17), at(-13, 12))).toBe(its.problems)
    expect(problems(at(-15.5))).toBe(its.problems)
  })

  it('counts how high its peaks may be in how dense one would be', () => {
    const problems = (peak: number, ...tracks: readonly ProfileTrack[]): readonly Problem[] => {
      const { piece: made } = its
      const asked = made && { ...made, asked: { loudness: -12, peak } }
      return besideProfile({ ...its, piece: asked }, profile(...tracks)).problems
    }
    // It is near enough in its loudness, now and at -12. Its peaks would lie 9 dB over that, where
    // theirs lie 12 and 14, or 11 where they may be as high as -1.
    const [less] = problems(-3, at(-16, 12), at(-13.5, 14))
    expect(less.how).toBe('Ask for what it came to')
    expect(problems(-1, at(-16, 12), at(-13.5, 14))).toBe(its.problems)
    // One that would be less dense than they are is brought nearer by either.
    expect(problems(-1, at(-14.8, 7))).toBe(its.problems)
  })

  it('says the same of what is held down as of the loudness that was missed', () => {
    const both = { ...its, remarks: [{ ...LIMITED, said: held(quieter, 12) }] }
    const told = (...tracks: readonly ProfileTrack[]): readonly (string | undefined)[] => {
      const beside = besideProfile(both, profile(...tracks))
      return [beside.problems[0].how, said(beside, 'limited')]
    }
    const less = ['Ask for what it came to', held(quieter, 12)]
    // It is louder than this one already, and as dense by its last limiter alone.
    expect(besideProfile(both, profile(at(-24))).profile?.tooHigh).toBeDefined()
    expect(told(at(-24))).toEqual(less)
    // It would be louder than these two, or denser, and is not yet.
    expect(told(at(-20), at(-17))).toEqual(less)
    expect(told(at(-18, 17), at(-13, 17))).toEqual(less)
    const [strikes, room] = ['Drive on what strikes, or softer hits,', 'A higher "mix.peak"']
    expect(told(at(-13, 17))).toEqual([`${strikes} bring it there`, held(softer, 12)])
    expect(told(at(-13, 20))).toEqual([`${room} brings it there`, held(higher, 12)])
    expect(told(at(-18, 17), at(-13, 12))).toEqual([missed.how, held(softer, 12)])
  })

  it('is left out where a piece has too much of what it brings', () => {
    const [clean, one, all] = (['clean', 'one_loudness', 'all_play'] as const).map(
      (code): Remark => ({ code, said: code }),
    )
    const left = (whole: Partial<WholeReport>, ...tracks: readonly ProfileTrack[]): string[] =>
      codes(
        besideProfile(
          { ...piece({}, -14, whole), remarks: [DRY, clean, one, all, SAME] },
          profile(...tracks),
        ),
      )
    const every = ['dry', 'clean', 'one_loudness', 'all_play', 'same_again']
    expect(left({}, dense(13))).toEqual(every)
    // It is denser than they are, and then less dense.
    expect(left({}, dense(20))).toEqual(every.filter((each) => each !== 'clean'))
    expect(left({}, dense(8))).toEqual(every)
    expect(left({ width: -2 }, dense(13))).toEqual(every.filter((each) => each !== 'dry'))
    expect(left({ width: -30 }, dense(13))).toEqual(['narrow', ...every])
    expect(left({ range: 12 }, dense(13))).toEqual(['dry', 'clean', 'same_again'])
    expect(left({ range: 0.5 }, dense(13))).toEqual(every)
  })
})

describe('peaks that are too high to be as dense', () => {
  const tooHigh = (its: Report, ...tracks: readonly ProfileTrack[]) =>
    besideProfile(its, profile(...tracks)).profile?.tooHigh

  it('are told with what comes off them in all, and what is left for the groups and the parts', () => {
    // Asked at -14 with peaks at -1, which is 13 dB, and held down by 8.
    const its = piece({ overLoudness: 21, limited: 8 })
    const beside = besideProfile(its, profile(dense(13)))
    expect(codes(beside)).toEqual(['too_peaky'])
    expect(said(beside, 'too_peaky')).toBe(
      'at -14 LUFS its last limiter holds 8 dB and makes it 8 dB denser, as dense as that of "quiet piano records": leave 6 dB of that to the limiter, and 2 dB to drive on parts, groups or the mix',
    )
    expect(beside.profile?.tooHigh).toEqual({ by: 8, limiter: 6 })
  })

  it('are told at the loudness that a piece came to, where it is not the one that was asked', () => {
    // Asked at -14 it came to -17.6, with its peaks held down as far as they can be. They lie 26 dB
    // over that before its last limiter, and 16.6 in its file. At -14 they would lie further over it.
    const missed: Problem = { code: 'loudness_missed', said: 'it came to -17.6 LUFS' }
    const made = (loudness: number, ...problems: readonly Problem[]): Report => ({
      ...piece({ overLoudness: 26, limited: 12, asked: { loudness: -14, peak: -1 } }, loudness),
      problems,
      // What goes with an even mix leaves its room to the line.
      remarks: [LOPSIDED],
    })
    /** That loudness and what is told at it, in the remark and in the line, beside one as loud whose peaks lie so far over that. */
    const told = (its: Report, over: number): readonly unknown[] => {
      const { loudness } = its.whole
      const beside = besideProfile(its, profile(track({ loudness, peak: (loudness ?? 0) + over })))
      const at = /\bat (-[\d.]+) LUFS (its last limiter holds|it is .* less dense)/
      return [said(beside, 'too_peaky'), lineBeside(beside)].map((text) =>
        at.exec(text ?? '')?.slice(1),
      )
    }
    const [holds, lacks] = ['its last limiter holds', 'it is 17 dB less dense']
    expect(told(made(-17.6, missed), 16.6)).toEqual(Array(2).fill(['-17.6', holds]))
    expect(told(made(-17.6, missed), 9)).toEqual(Array(2).fill(['-17.6', lacks]))
    // Near enough to what was asked it has that loudness, and is told at that.
    expect(told(made(-14.9), 13.9)).toEqual(Array(2).fill(['-14', holds]))
  })

  it('are told with less for the last limiter where it takes loudness along with them', () => {
    // Held down by 12 dB it came 6 nearer to its loudness, so 6 of that went along with them.
    // Half of the holding takes a little over a third as much along, which is 2.1.
    const its = piece({ overLoudness: 19, limited: 12 })
    expect(tooHigh(its, dense(13))).toEqual({ by: 6, limiter: 3.9 })
    expect(tooHigh(its, dense(9))).toEqual({ by: 10, limiter: 3.9 })
    // Held by less than is let pass, all that went along counts, and no more is guessed.
    const less = piece({ overLoudness: 16, limited: 4 })
    expect(tooHigh(less, dense(5))).toEqual({ by: 11, limiter: 5 })
    const hair = besideProfile(piece({ overLoudness: 18.4, limited: 7 }), profile(dense(13)))
    expect(said(hair, 'too_peaky')).toMatch(
      /holds 7 dB and makes it 5\.4 dB denser, .*: leave 4\.7 dB of that to the limiter, and 0\.7 dB to drive/,
    )
  })

  it('are set beside the least dense of them where it is not even near that, and not beside the densest', () => {
    // It comes out 13 dB over its loudness. Beside three that is near enough up to 1.5 dB past them.
    // It is near enough in its range as well, which says nothing of how dense it is.
    const its = piece({ overLoudness: 21, limited: 8 }, -14, { range: 5.4 })
    const beside = (...tracks: readonly ProfileTrack[]): string | undefined =>
      said(besideProfile(its, profile(...tracks)), 'too_peaky')
    expect(beside(dense(9), dense(4), dense(10.5))).toBe(
      'at -14 LUFS it is 10.5 dB less dense before its last limiter than those of "quiet piano records": leave 6 dB of that to the limiter, and 4.5 dB to drive on parts, groups or the mix',
    )
    expect(beside(dense(9))).toContain('is 12 dB less dense before its last limiter than that of')
    const denser = 'holds 8 dB and makes it 8 dB denser'
    expect(beside(dense(9), dense(4), dense(11.5))).toContain(
      `${denser}, nearly as dense as those of "quiet piano records": leave 6 `,
    )
    expect(beside(dense(16), dense(11.5), dense(13))).toContain(
      `${denser}, as dense as those of "quiet piano records": leave 6 `,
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
    expect(tooHigh(piece({ overLoudness: 19.5, limited: 6.5 }), ...them)).toBeDefined()
  })

  it('are told of in a piece that is dense enough only where half a dB or more is left for drive', () => {
    // The last limiter takes 6 dB of what it holds, and the rest is left for drive.
    const held = (limited: number, ...tracks: readonly ProfileTrack[]): Report =>
      besideProfile(piece({ overLoudness: 13 + limited, limited }), profile(...tracks))
    const [inside, isNear] = [
      [dense(12), dense(14)],
      [dense(11), dense(11.5)],
    ]
    for (const them of [inside, isNear]) {
      const [less, enough] = [6.4, 6.5].map((limited) => held(limited, ...them))
      expect([codes(less), less.profile?.tooHigh]).toEqual([[], undefined])
      expect([codes(enough), enough.profile?.tooHigh]).toEqual([
        ['too_peaky'],
        { by: 6.5, limiter: 6 },
      ])
      expect(lineBeside(less)).not.toMatch(/drive|too_peaky/)
    }
    // One that is not dense enough gets as near as it can: a tenth of a dB is told of as well.
    const far = held(3, dense(9.9))
    expect(far.profile?.outside).toEqual([{ figure: 'peaks over loudness', by: 3.1 }])
    expect([codes(far), far.profile?.tooHigh]).toEqual([['too_peaky'], { by: 6.1, limiter: 6 }])
    expect(tooHigh(piece({ overLoudness: 16, limited: 3 }), dense(10))).toBeUndefined()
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

  it('says beside what it was read, of how many, and what lies past them with how far from the nearest', () => {
    expect(lineBeside(besideProfile(its, five))).toBe(
      'lopsided beside "quiet piano records", 5 recordings: outside in bass +8.4 and loudness +4.0 dB from the nearest; near enough in air +2.0, sub -1.0 and range -0.6 dB',
    )
  })

  it('has the codes that an answer names this by, and no other', () => {
    const codesIn = (each: Report): string | undefined =>
      /^([a-z_, ]+) beside /.exec(lineBeside(each) ?? '')?.[1]
    const beside = (whole: Partial<WholeReport>, said = ''): Report =>
      report(whole, { remarks: [{ ...DRY, said }, NARROW] })
    // What is worth a look besides has its own list, with its own codes.
    const wide = besideProfile(beside({ balance: its.whole.balance }), five)
    expect(codesIn(wide)).toBe('lopsided')
    expect(reportText(wide)).toContain('worth a look (dry):')
    expect(codesIn(besideProfile(beside({}), profile(track())))).toBeUndefined()
    const far = beside({ ...band('highs', -20), width: null })
    expect(codesIn(besideProfile(far, profile(track())))).toBe('dark and narrow')
    // They stand there as well where the name does not, and where it is one of the recordings.
    const named = [profile(track()), profile(track(), trackOf(far.whole))]
    const texts = named.map((each) => lineBeside(besideProfile(far, each)) ?? '')
    expect(texts[1]).toContain('it is one of the 2, and is read beside the other one alone')
    for (const text of texts) expect(text).toMatch(/^dark and narrow beside .*: outside in /)
  })

  it('has how often one of them was heard that mostly is not, as what is worth a look besides has', () => {
    const far = report({ ...band('highs', -20), width: null }, { remarks: [DRY, NARROW] })
    const its = besideProfile(far, profile(track()))
    const score: Score = {
      ...{ dry: { heard: 1, not: 4 }, dark: { heard: 2, not: 2 }, narrow: { heard: 0, not: 4 } },
    }
    const text = reportText(its, { score })
    const them = 'beside "quiet piano records", one recording alone: outside in '
    expect(text).toContain(`\ndark and narrow (heard 0 times in 4) ${them}`)
    expect(text).toContain(`\n- ${DRY.said} (heard 1 time in 5)\n`)
    expect(reportText(its)).toContain(`\ndark and narrow ${them}`)
  })

  it('has more to answer in its first line, and in its last, where it lies outside', () => {
    const [first, last] = [0, -1].map((n) => (each: Report) => reportText(each).split('\n').at(n))
    const quiet = piece({}, -24, { peak: -11 })
    const beside = besideProfile(quiet, profile(dense(13), dense(14)))
    expect([first, last].map((each) => each(beside))).toEqual([
      'Harbour at six: no problem found, but outside "quiet piano records" in loudness. 1:41, 40 bars, 96 BPM, D minor',
      'This was measured, and nobody has heard it. Bring it nearer, in three rounds at most, then ask the person to listen.',
    ])
    const wrong: Problem = { code: 'silent_part', said: '"bass" makes no sound' }
    const both = besideProfile({ ...quiet, problems: [wrong] }, profile(dense(13)))
    expect([first, last].map((each) => each(both))).toEqual([
      'Harbour at six: 1 problem, and outside "quiet piano records" in loudness. 1:41, 40 bars, 96 BPM, D minor',
      'This was measured, and nobody has heard it. Answer the problems and bring it nearer, in three rounds at most, then ask the person to listen.',
    ])
    // What is wrong with one that is among them is answered as it is beside an even mix.
    const among = { ...piece(), problems: [wrong] }
    for (const each of [among, besideProfile(among, profile(dense(13)))]) {
      expect([first, last].map((of) => of(each))).toEqual([
        'Harbour at six: 1 problem. 1:41, 40 bars, 96 BPM, D minor',
        'This was measured, and nobody has heard it. Answer the problems, in three rounds at most, then ask the person to listen.',
      ])
    }
    // One that is near enough in all of it, and one beside an even mix, are ready to be heard.
    const ready = [
      'Harbour at six: no problem found. 1:41, 40 bars, 96 BPM, D minor',
      'This was measured, and nobody has heard it. Ask the person to listen before you change more.',
    ]
    for (const each of [quiet, besideProfile(quiet, profile(track({ loudness: -22, peak: -9 })))]) {
      expect([first, last].map((of) => of(each))).toEqual(ready)
    }
    // Nobody changes a file. Four figures are named, and of more three, its loudness among them.
    const far = (upperMids: number): string => {
      const balance = [0, 0, 0, 0, upperMids, 0, 30]
      const its = report({ ...{ loudness: -10, peak: 4, range: 20, width: 4 }, balance })
      return reportText(besideProfile(its, profile(track({ balance: EVEN }))), { found: true })
    }
    expect(far(0).split('\n')[0]).toContain(
      ': no problem found, but outside "quiet piano records" in air, range, sides and loudness. ',
    )
    const text = far(20)
    expect(text.split('\n')[0]).toContain(
      ': no problem found, but outside "quiet piano records" in air, range, loudness and 2 more. ',
    )
    expect(text).toMatch(/\nThis was measured, and not heard\. Nobody looked at its notes, [^\n]*$/)
  })

  it('tells the balance beside the middle of them', () => {
    expect(line(besideProfile(its, five), 'balance')).toBe(
      'balance, in dB beside their middle: sub -1.0, bass +8.4, low mids 0.0, mids 0.0, upper mids 0.0, highs 0.0, air +2.0',
    )
    const four = profile(...[9, 1, 5, 2].map((level) => track(band('bass', level))))
    expect(line(besideProfile(report(band('bass', 4)), four), 'balance')).toContain('bass +0.5')
    const [its3, one] = [report(band('bass', 0.3)), profile(track(band('bass', 0.1)))]
    expect(besideProfile(its3, one).profile?.balance).toEqual([0, 0.2, 0, 0, 0, 0, 0])
  })

  it('leaves out of the balance what either of them has not', () => {
    const beside = besideProfile(report(band('air', null)), profile(track(band('sub', null))))
    expect(line(beside, 'balance')).toMatch(/: bass 0\.0, .*, highs 0\.0$/)
  })

  it('says that it lies inside only of one that lies past none of them', () => {
    const beside = (whole: Partial<WholeReport>, ...tracks: readonly ProfileTrack[]) =>
      lineBeside(besideProfile(report(whole), profile(...tracks)))
    expect(beside({}, track(), track())).toBe(
      'beside "quiet piano records", 2 recordings: inside all that they span',
    )
    expect(beside({}, track())).toBe(
      'beside "quiet piano records", one recording alone: inside all that it spans',
    )
    const [soft, loud] = [-14.2, -13].map((loudness) => track({ loudness, peak: loudness + 14 }))
    expect(beside({}, loud, soft)).toBe(
      'beside "quiet piano records", 2 recordings: near enough in all, with loudness -1.8 dB from the nearest',
    )
    expect(beside({ range: 4 }, loud)).toBe(
      'beside "quiet piano records", one recording alone: near enough in all, with loudness -3.0 and range -1.0 dB from it',
    )
    const old = track({ width: null })
    expect(beside({ range: 4 }, old)).toBe(
      'beside "quiet piano records", one recording alone: near enough in all that can be compared, with range -1.0 dB from it; it alone has sides',
    )
  })

  it('reads one of them beside the others, and says so', () => {
    const own = (tracks: readonly ProfileTrack[], whole: Partial<WholeReport> = {}) => {
      const its = report(whole)
      return besideProfile(its, profile(trackOf(its.whole), ...tracks))
    }
    const [soft, loud] = [-18, -17].map((loudness) => track({ loudness, peak: loudness + 14 }))
    const three = own([soft, loud, soft])
    expect(three.profile).toMatchObject({ of: 3, oneOf: 4 })
    expect(lineBeside(three)).toBe(
      'beside "quiet piano records": it is one of the 4, and is read beside the other 3: near enough in all, with loudness +1.0 dB from the nearest',
    )
    // The odd one is found out, which is what it is asked for.
    const odd = own([soft, loud], { loudness: -10, peak: 4 })
    expect(reportText(odd)).toMatch(
      /^.*: no problem found, but outside the others of "quiet piano records" in loudness\. /,
    )
    expect(lineBeside(odd)).toMatch(
      /^beside "quiet piano records": it is one of the 3, and is read beside the other 2: outside in loudness \+7\.0 dB/,
    )
    expect(lineBeside(own([track()]))).toBe(
      'beside "quiet piano records": it is one of the 2, and is read beside the other one alone, which is little to go by: inside all that it spans',
    )
    // Where the first line has the name, the line itself has it only if there is room.
    const short = (tracks: readonly ProfileTrack[]): string | undefined => {
      const loose = piece({ overLoudness: 41.5 }, -14, { width: 9, balance: EVEN })
      return lineBeside(besideProfile(loose, profile(trackOf(loose.whole), ...tracks)))
    }
    const other = track({ loudness: -30, peak: -28, balance: BALANCE_BANDS.map(() => -20) })
    expect(short([other])).toMatch(
      /^too_peaky and lopsided beside the other recording alone, which is little to go by: outside in /,
    )
    expect(short([other, other, other])).toMatch(
      /^too_peaky and lopsided beside the other 3 of the 4 recordings: outside in /,
    )
    // With no other one there is nothing to read it beside.
    const its = report({}, { remarks: [LOPSIDED] })
    expect(besideProfile(its, profile(trackOf(its.whole)))).toBe(its)
    // One that measures the same and is not as long is another one.
    expect(besideProfile(report(), profile(track())).profile).not.toHaveProperty('oneOf')
  })

  it('says that one is one', () => {
    // What goes with an even mix leaves its room to this.
    const its = { ...piece({ overLoudness: 21, limited: 8 }), remarks: [LOPSIDED] }
    const [one, two] = [dense(13), dense(9)].map((each) => besideProfile(its, profile(each)))
    expect(lineBeside(one)).toMatch(
      /^too_peaky beside "quiet piano records", one recording alone: /,
    )
    expect(line(one, 'balance')).toMatch(/^balance, in dB beside that recording: sub 0\.0/)
    expect(lineBeside(one)).toContain('denser, as dense as that one is: leave 6 ')
    expect(lineBeside(two)).toContain('before its last limiter than that one is: leave 6 ')
  })

  it('answers whether that loudness can be had as dense as they are, and what is missing', () => {
    const its = piece({ overLoudness: 21, limited: 8 })
    const beside = besideProfile(its, profile(dense(16), dense(13)))
    expect(lineBeside(beside)).toBe(
      'too_peaky beside "quiet piano records", 2 recordings: inside all that they span; at -14 LUFS its last limiter holds 8 dB and makes it 8 dB denser, as dense as they are: leave 6 dB of that to the limiter, and 2 dB to drive on parts, groups or the mix',
    )
    // It is said once, and not again among what is worth a look.
    expect(reportText(beside)).not.toContain('worth a look')
    // What goes with an even mix leaves its room to the next ones.
    const odd = { ...piece({ overLoudness: 23, limited: 9.7 }, -14.26), remarks: [LOPSIDED] }
    expect(lineBeside(besideProfile(odd, profile(dense(13))))).toContain(
      '; at -14.3 LUFS its last limiter holds 9.7 dB and makes it 9.7 dB denser',
    )
    // Its peaks lie outside in its file as well here, which is told with how far.
    const roomy = { ...its, remarks: [LOPSIDED] }
    const looser = besideProfile(roomy, profile(dense(10), dense(9)))
    expect(lineBeside(looser)).toBe(
      'too_peaky beside "quiet piano records", 2 recordings: outside in peaks over loudness +3.0 dB from the nearest; at -14 LUFS it is 11 dB less dense before its last limiter than they are: leave 6 dB of that to the limiter, and 5 dB to drive on parts, groups or the mix',
    )
  })

  /** Something that is so beside an even mix alone, and leaves its room to what is said of recordings. */
  const ROOM: Remark = { ...LOPSIDED, said: 'x'.repeat(300) }
  /** What the line says to do about a piece, after the figures. */
  const next = (its: Report, ...tracks: readonly ProfileTrack[]): string | undefined => {
    const beside = besideProfile({ ...its, remarks: [ROOM, ...its.remarks] }, profile(...tracks))
    const [, ...then] = lineBeside(beside)?.split('; ') ?? []
    const toDo = then.filter((each) => !each.startsWith('near enough in '))
    return toDo.length > 0 ? toDo.join('; ') : undefined
  }

  it('tells one that is louder and denser than they are to come down, and nothing of high peaks', () => {
    const its = piece({ overLoudness: 19, limited: 12 }, -10)
    const beside = besideProfile(its, profile(dense(13)))
    expect(lineBeside(beside)).toBe(
      'beside "quiet piano records", one recording alone: outside in loudness +4.0 and peaks over loudness -4.0 dB from it; a lower "mix.loudness" makes it quieter',
    )
    expect(codes(beside)).toEqual([])
  })

  it('says how low "mix.peak" has to be to make a piece denser, which is under its own peak', () => {
    const lower = (peak: string): string => `a "mix.peak" under ${peak} dBTP makes it denser`
    const its = { overLoudness: 15, limited: 2 }
    expect(next(piece(its), dense(9.8))).toBe(lower('-1.0'))
    // They came out a hair over what was asked, which is the one to go under.
    expect(next(piece(its, -14, { peak: -0.8 }), dense(9.8))).toBe(lower('-1.0'))
    // Its peaks do not come up to what was asked, so between that and them nothing changes.
    const low = piece({ overLoudness: 11.4, limited: 0 }, -20, { peak: -8.6 })
    expect(next(low, track({ loudness: -20, peak: -12 }))).toBe(lower('-8.6'))
    // Under -12 there is no "mix.peak".
    const [lowest, over] = [-12, -11.9].map((peak) =>
      piece({ overLoudness: 13, limited: 0 }, -25, { peak }),
    )
    const other = track({ loudness: -25, peak: -16 })
    expect(outside(lowest, other)).toEqual([{ figure: 'peaks over loudness', by: 4 }])
    expect(next(lowest, other)).toBeUndefined()
    expect(next(over, other)).toBe(lower('-11.9'))
    // Where it holds hard already, that is no way. What is missing is told in any case.
    const hard = next(piece({ overLoudness: 20, limited: 7 }), dense(9.9))
    expect(hard).toMatch(/^at -14 LUFS it is 10\.1 dB less dense [^;]* 4\.1 dB to drive [^;]*$/)
    expect(hard).not.toContain('"mix.peak"')
  })

  it('says what makes a piece louder, and that it gets denser by that', () => {
    const its = piece({ overLoudness: 14, limited: 0 }, -24, { peak: -10 })
    const louder = 'a higher "mix.loudness" makes it louder'
    expect(outside(its, dense(14))).toEqual([{ figure: 'loudness', by: -10 }])
    expect(next(its, dense(14))).toBe(louder)
    expect(outside(its, dense(10))).toHaveLength(2)
    expect(next(its, dense(10))).toBe(`${louder}, and denser once its peaks come to "mix.peak"`)
    // It is denser than all of them here, and has to get no denser.
    expect(outside(its, dense(20))).toHaveLength(2)
    expect(next(its, dense(20))).toBe(louder)
    const held = (limited: number, loudness: number): Report =>
      piece({ overLoudness: 14, limited }, loudness)
    expect(next(held(0.1, -18), dense(24))).toBe(
      'a higher "mix.peak" makes room for a higher "mix.loudness"',
    )
  })

  it('says how a piece gets louder whose peaks are held hard, which asking for more does not', () => {
    // Its peaks lie 23 dB over its loudness in its file, and a little more before its last limiter.
    const held = (limited: number, more: Partial<Report> = {}, over = 24): Report => ({
      ...piece({ overLoudness: over, limited }, -24),
      ...more,
    })
    const loud = track({ loudness: -14, peak: 9 })
    const room = 'room for a higher "mix.loudness"'
    expect(outside(held(6), loud)).toEqual([{ figure: 'loudness', by: -10 }])
    expect(next(held(6), loud)).toBe('a higher "mix.loudness" makes it louder')
    expect(next(held(6.1), dense(26))).toBe(`drive on what strikes, or softer hits, make ${room}`)
    expect(next(held(6.1), dense(27))).toBe(`a higher "mix.peak" makes ${room}`)
    expect(next(held(8, {}, 30), loud)).toMatch(
      /^at -24 LUFS its last limiter holds 8 dB .*; that makes room for a higher "mix\.loudness"$/,
    )
    // Where the loudness was missed, that problem says what brings it there.
    const missed: Problem = { code: 'loudness_missed', said: 'it came to -24 LUFS' }
    expect(next(held(6.1, { problems: [missed] }), dense(26))).toBeUndefined()
  })

  it('says how one that is too loud gets quieter, and stays as dense where it has to', () => {
    const loud = (overLoudness: number, limited: number, peak = -1): Report =>
      piece({ overLoudness, limited }, -10, { peak })
    const quiet = (over: number): ProfileTrack => track({ loudness: -20, peak: -20 + over })
    const lower = 'a lower "mix.loudness"'
    expect(next(loud(9, 0), quiet(9))).toBe(`${lower} makes it quieter`)
    // Its peaks come down with it where it is less dense than they are, or no denser than it has to be.
    expect(next(loud(9, 0), quiet(5))).toBe(`${lower} and "mix.peak" make it quieter`)
    expect(next(loud(17, 9), quiet(9))).toMatch(
      /^at -10 LUFS its last limiter holds 9 dB .*; a lower "mix\.loudness" and "mix\.peak" make it quieter$/,
    )
    // Lowered alone it would let the peaks stand out further, also where those are fine by them.
    for (const over of [5, 9]) {
      const its = besideProfile(loud(17, 9), profile(quiet(over)))
      expect(codes(its)).toContain('too_peaky')
      expect(lineBeside(reportText(its, { saidNo: fineIn(its) }))).toMatch(
        /outside in loudness [^;]*; a lower "mix\.loudness" and "mix\.peak" make it quieter$/,
      )
    }
  })

  const [LOW, BODY, PRESENCE, AIR] = ['low', 'body', 'presence', 'air'].map(
    (knob) => (does: string) => `an EQ that ${does} "${knob}" brings it nearer`,
  )
  const BELL = 'a "parametric-eq" on the mix that'
  const CUT = 'an EQ with "lowCut" at 80 brings it nearer'
  const LOWER = 'a soft part an octave under the lowest fills its sub'
  /** What there is to do about bands that lie so far from those of one that is even, in a sentence each. */
  const TONES: readonly (readonly [
    what: string,
    bands: Readonly<Record<string, number | null>>,
    said: readonly string[],
  ])[] = [
    ['short of sub', { sub: -9 }, [LOW('lifts')]],
    ['full of sub', { sub: 9 }, [LOW('lowers')]],
    ['short of low mids', { 'low mids': -9 }, [BODY('lifts')]],
    ['full of low mids', { 'low mids': 9 }, [BODY('lowers')]],
    ['short of upper mids', { 'upper mids': -9 }, [PRESENCE('lifts')]],
    ['full of upper mids', { 'upper mids': 9 }, [PRESENCE('lowers')]],
    ['short of air', { air: -20 }, [AIR('lifts')]],
    ['full of air', { air: 20 }, [AIR('lowers')]],
    [
      'short of highs',
      { highs: -20 },
      [`brighter sounds, a filter that opens, or ${BELL} lifts 6500 Hz bring out its highs`],
    ],
    [
      'full of highs',
      { highs: 20 },
      [`duller sounds, a filter that closes, or ${BELL} lowers 6500 Hz take back its highs`],
    ],
    // Nothing that was tried brings these back by half as much as they lie outside by.
    ['short of bass', { bass: -9 }, []],
    ['full of bass', { bass: 9 }, []],
    ['short of mids', { mids: -9 }, []],
    ['full of mids', { mids: 9 }, []],
    // "low" ends at 12 dB, and does no wonders. Of what is not there an EQ lifts nothing.
    ['short of as much sub as "low" brings', { sub: -10 }, [LOW('lifts')]],
    ['short of more sub than "low" brings', { sub: -10.1 }, [LOWER]],
    ['full of as much sub as "low" takes', { sub: 10 }, [LOW('lowers')]],
    ['full of more sub than "low" takes', { sub: 10.1 }, [CUT]],
    ['without any sub', { sub: null }, [LOWER]],
    [
      'without any highs',
      { highs: null },
      ['brighter sounds or a filter that opens bring out its highs'],
    ],
    ['without any air or low mids', { 'low mids': null, air: null }, []],
    // "low" takes the bass along, and nothing brings that back. The cut leaves most of it.
    ['short of sub with too much bass', { sub: -9, bass: 9 }, [LOWER]],
    ['full of sub with too little bass', { sub: 9, bass: -9 }, []],
    ['full of far too much sub with too little bass', { sub: 20, bass: -9 }, [CUT]],
    ['full of both', { sub: 9, bass: 9 }, [LOW('lowers')]],
    [
      'off in several that one EQ brings back',
      { sub: -9, 'low mids': 9, 'upper mids': 9, air: -9 },
      ['an EQ that lifts "low" and "air" and lowers "body" and "presence" brings it nearer'],
    ],
    [
      'full of far too much sub, and off in others',
      { sub: 20, 'low mids': 9, air: -9 },
      ['an EQ with "lowCut" at 80 that lifts "air" and lowers "body" brings it nearer'],
    ],
    // The highs go along with "presence" by half as much, so it is theirs only where both go one way.
    [
      'dull from its upper mids on',
      { 'upper mids': -20, highs: -20, air: -20 },
      [
        'brighter sounds, a filter that opens, or an EQ that lifts "presence" and "air" bring out its highs',
      ],
    ],
    [
      'bright in its upper mids and highs, and full of low mids',
      { 'low mids': 9, 'upper mids': 20, highs: 20 },
      [
        BODY('lowers'),
        'duller sounds, a filter that closes, or an EQ that lowers "presence" take back its highs',
      ],
    ],
    [
      'dull with too little air',
      { highs: -20, air: -20 },
      [
        AIR('lifts'),
        `brighter sounds, a filter that opens, or ${BELL} lifts 6500 Hz bring out its highs`,
      ],
    ],
    // Other sounds would take what lies beside the highs along, which is no way where that has to go the other one.
    [
      'dull with too much air',
      { highs: -20, air: 20 },
      [AIR('lowers'), `${BELL} lifts 6500 Hz brings out its highs`],
    ],
    [
      'bright with too little air',
      { highs: 20, air: -20 },
      [AIR('lifts'), `${BELL} lowers 6500 Hz takes back its highs`],
    ],
    // The highs go half as far as "presence" takes the upper mids, and that bell has 18 dB.
    [
      'dull over too much upper mids',
      { 'upper mids': 8, highs: -7 },
      [PRESENCE('lowers'), `${BELL} lifts 6500 Hz by 11 dB brings out its highs`],
    ],
    [
      'bright over too little upper mids',
      { 'upper mids': -8, highs: 7 },
      [PRESENCE('lifts'), `${BELL} lowers 6500 Hz by 11 dB takes back its highs`],
    ],
    [
      'dull over far too much upper mids',
      { 'upper mids': 20, highs: -11 },
      [PRESENCE('lowers'), `${BELL} lifts 6500 Hz by 17 dB brings out its highs`],
    ],
    [
      'far too dull over far too much upper mids',
      { 'upper mids': 20, highs: -20 },
      [PRESENCE('lowers'), `${BELL} lifts 6500 Hz by 18 dB brings out its highs`],
    ],
    // Those that are near enough would lie outside as well then, where that leaves them no room.
    [
      'nearly dull over too much upper mids',
      { 'upper mids': 8, highs: -2.5 },
      [PRESENCE('lowers'), `${BELL} lifts 6500 Hz by 7 dB keeps its highs`],
    ],
    [
      'nearly bright over too little upper mids',
      { 'upper mids': -8, highs: 2.5 },
      [PRESENCE('lifts'), `${BELL} lowers 6500 Hz by 7 dB keeps its highs`],
    ],
    [
      'full of upper mids, with room for highs that go along',
      { 'upper mids': 8, highs: -2 },
      [PRESENCE('lowers')],
    ],
    [
      'full of upper mids, with highs that go along to where they have to',
      { 'upper mids': 8, highs: 6 },
      [PRESENCE('lowers')],
    ],
    ['without any highs under too much air', { highs: null, air: 20 }, [AIR('lowers')]],
    [
      'dull in its upper mids and highs with too much air',
      { 'upper mids': -20, highs: -20, air: 20 },
      [AIR('lowers'), 'an EQ that lifts "presence" brings out its highs'],
    ],
  ]
  const lastOf = (text: string): string | undefined => text.split('\n').at(-1)
  it.each(TONES)(
    'says what brings one nearer that is %s, and asks for it where there is any',
    (...row) => {
      const [, bands, toDo] = row
      const balance = BALANCE_BANDS.map(([name]) => (name in bands ? bands[name] : 0))
      const its = { ...piece({}, -14, { balance }), remarks: [ROOM] }
      const beside = besideProfile(its, profile(dense(13, EVEN)))
      // Each of them is named with how far it lies outside, whether or not anything helps it.
      for (const [band, by] of Object.entries(bands)) {
        expect(lineBeside(beside)).toContain(
          `${band} ${by === null ? '(none)' : `${by > 0 ? '+' : ''}${by.toFixed(1)}`}`,
        )
      }
      expect(next(its, dense(13, EVEN))).toBe(toDo.length > 0 ? toDo.join('; ') : undefined)
      // Too much of some bands has a code of its own, which the person is told of. Too little has none.
      const ready =
        beside.remarks.length > 0
          ? 'Ask the person to listen, and say what is above.'
          : 'Ask the person to listen before you change more.'
      expect(lastOf(reportText(beside))).toBe(
        `This was measured, and nobody has heard it. ${
          toDo.length > 0
            ? 'Bring it nearer, in three rounds at most, then ask the person to listen.'
            : ready
        }`,
      )
    },
  )

  it('asks for nothing nearer where all that it tells is of a density that is near enough', () => {
    const balance = [0, 9, 0, 0, 0, 0, 0]
    const beside = besideProfile(
      piece({ overLoudness: 21, limited: 8 }, -14, { balance }),
      profile(dense(13, EVEN)),
    )
    expect(lineBeside(beside)).toMatch(
      /: outside in bass \+9\.0 dB from it; at -14 LUFS its last limiter holds 8 dB .*, and 2 dB to drive$/,
    )
    expect(lastOf(reportText(beside))).toMatch(
      /\. Ask the person to listen, and say what is above\.$/,
    )
  })

  it('says in the data what brings back what it has too much of, and what a dull one lacks', () => {
    const inData = (bands: Readonly<Record<string, number>>): readonly unknown[] => {
      const balance = BALANCE_BANDS.map(([name]) => bands[name] ?? 0)
      const beside = besideProfile(piece({}, -14, { balance }), profile(dense(13, EVEN)))
      return ['lopsided', 'dark'].map((code) => said(beside, code)?.split(/ of "[^"]*"/)[1])
    }
    const [dull, bright] = [TONES[8][2], TONES[9][2]].map(([its]) => `: ${its}`)
    expect(inData({ highs: -20 })).toEqual([undefined, dull])
    expect(inData({ highs: 20 })).toEqual([bright, undefined])
    expect(inData({ sub: 9, bass: 9 })).toEqual([`: ${LOW('lowers')}`, undefined])
    expect(inData({ bass: 9, mids: 9 })).toEqual(['', undefined])
    // What it lacks besides the highs has no code of its own, and each is told once.
    expect(inData({ sub: -9, 'low mids': 9, highs: -20, air: -20 })).toEqual([
      `: ${BODY('lowers')}`,
      `: ${AIR('lifts')}; ${dull.slice(2)}`,
    ])
    expect(inData({ highs: -20, air: 20 })).toEqual([
      `: ${AIR('lowers')}`,
      `: ${BELL} lifts 6500 Hz brings out its highs`,
    ])
    // Each has what the other one does to it in view.
    expect(inData({ 'upper mids': 8, highs: -7 })).toEqual([
      `: ${PRESENCE('lowers')}`,
      `: ${BELL} lifts 6500 Hz by 11 dB brings out its highs`,
    ])
    expect(inData({ 'upper mids': 8, highs: -2.5 })).toEqual([
      `: ${PRESENCE('lowers')}; ${BELL} lifts 6500 Hz by 7 dB keeps its highs`,
      undefined,
    ])
  })

  it('says in the data what a sound with no highs at all lacks', () => {
    const none = besideProfile(piece({}, -14, band('highs', null)), profile(dense(13, EVEN)))
    expect(said(none, 'dark')).toBe(
      'it has no highs, and "quiet piano records" has some: brighter sounds or a filter that opens bring out its highs',
    )
  })

  it('keeps the highs in more recordings where those leave less room', () => {
    const its = piece({}, -14, { balance: [0, 0, 0, 0, 8, -1, 0] })
    const like = dense(13, EVEN)
    expect(next(its, like)).toBe(PRESENCE('lowers'))
    expect(next(its, like, like)).toBe(
      `${PRESENCE('lowers')}; ${BELL} lifts 6500 Hz by 5 dB keeps its highs`,
    )
  })

  it('keeps highs that lie between theirs, where "presence" takes them out on the far side', () => {
    /** Beside some whose highs lie from those of an even mix up to so many dB over them. */
    const beside = (
      upperMids: number,
      highs: number,
      spread: number,
      recordings = 3,
    ): string | undefined =>
      next(
        piece({}, -14, { balance: [0, 0, 0, 0, upperMids, highs, 0] }),
        ...Array.from({ length: recordings }, (_, n) =>
          dense(13, [0, 0, 0, 0, 0, (n * spread) / (recordings - 1), 0]),
        ),
      )
    const kept = (db: number): string =>
      `${PRESENCE('lowers')}; ${BELL} lifts 6500 Hz by ${db} dB keeps its highs`
    // They would come to lie 4.5 dB under the lowest, where 3 are near enough. The bell gives back half of its dB.
    expect(beside(9, 0, 4)).toBe(kept(3))
    expect(beside(-9, 4, 4)).toBe(
      `${PRESENCE('lifts')}; ${BELL} lowers 6500 Hz by 3 dB keeps its highs`,
    )
    expect(beside(9, 1.4, 4)).toBe(kept(1))
    expect(beside(9, 1.5, 4)).toBe(PRESENCE('lowers'))
    // "presence" goes no further than 12 dB.
    expect(beside(20, 0, 4)).toBe(kept(6))
    // Beside more of them less is near enough, and all that they lack is 4.5 dB still.
    expect(beside(9, 2, 7, 8)).toBe(kept(2))
    expect(beside(9, 0, 7, 8)).toBe(kept(5))
    // A little over the highest of some that lie close together they are as near to the lowest.
    expect(beside(12, 2, 0.5)).toBe(kept(2))
    // A piece can have as little of them as it likes where one of the recordings has none.
    const none = dense(13, [0, 0, 0, 0, 0, null, 0])
    const its = piece({}, -14, { balance: [0, 0, 0, 0, 9, 0, 0] })
    const three = [dense(13, EVEN), dense(13, EVEN), none]
    expect(next(its, ...three)).toBe(PRESENCE('lowers'))
    expect(besideProfile(its, profile(...three)).profile).not.toHaveProperty('highsInside')
    // Highs past all of theirs lie outside, however far they are from the end that they would come down towards.
    const bright = piece({}, -14, { balance: [0, 0, 0, 0, 12, 4, 0] })
    const even = Array.from({ length: 3 }, () => dense(13, EVEN))
    const { profile: told } = besideProfile(bright, profile(...even))
    expect(told?.outside).toContainEqual({ figure: 'highs', by: 4 })
    expect(told).not.toHaveProperty('highsInside')
  })

  it('has its bass play lower where it has one, and else asks for one more part', () => {
    const plays = (role: Role): string | undefined => {
      const low: PartReport = {
        ...{ name: 'low', sound: 'sub-bass', role, level: 0, notes: 8, bars: 8, different: 4 },
        ...{ loudness: -20, heard: 6 },
      }
      const its = piece({ parts: [low] }, -14, { balance: [-20, 0, 0, 0, 0, 0, 0] })
      return next(its, dense(13, EVEN))
    }
    expect(plays('bass')).toBe('its bass an octave lower fills its sub')
    expect(plays('drone')).toBe(LOWER)
  })

  it('has what was turned over the whole piece in view', () => {
    type Knobs = Readonly<Record<string, number | null>>
    type Bands = Readonly<Record<string, number>>
    const pieceWith = (at: Knobs, bands: Bands): Report => {
      const knobs = Object.entries(at).map(([knob, value]) => [`ambient-eq.${knob}`, value])
      const turnedBy = Object.fromEntries(knobs) as Knobs
      const through = { effects: ['ambient-eq'], turned: turnedBy, inSections: [] }
      const balance = BALANCE_BANDS.map(([name]) => bands[name] ?? 0)
      return piece({ through }, -14, { balance })
    }
    const turned = (at: Knobs, bands: Bands): string | undefined =>
      next(pieceWith(at, bands), dense(13, EVEN))
    // What was turned the other way goes back first, so it reaches further by that.
    expect(turned({ low: -12 }, { sub: -20 })).toBe(LOW('lifts'))
    expect(turned({ low: -12 }, { sub: -20.1 })).toBe(LOWER)
    expect(turned({ low: 6 }, { sub: 15 })).toBe(LOW('lowers'))
    expect(turned({ low: 6 }, { sub: 15.1 })).toBe(CUT)
    // What was turned the same way reaches less far, and at its end it does nothing more.
    expect(turned({ low: -11 }, { sub: 9 })).toBe(LOW('lowers'))
    expect(turned({ low: -12 }, { sub: 9 })).toBeUndefined()
    expect(turned({ low: -12 }, { sub: 11 })).toBe(CUT)
    expect(turned({ low: 12 }, { sub: -9 })).toBeUndefined()
    expect(turned({ low: 12 }, { sub: -11 })).toBe(LOWER)
    expect(turned({ lowCut: 79 }, { sub: 11 })).toBe(CUT)
    expect(turned({ lowCut: 80 }, { sub: 11 })).toBeUndefined()
    // What a cut takes away comes back with nothing but the cut, an octave of it for each 15 dB,
    // and at 40 Hz it takes a dB or two.
    const back = (hz: number): string => `an EQ with "lowCut" at ${hz} brings it nearer`
    expect(turned({ lowCut: 80 }, { sub: -7.5 })).toBe(back(57))
    expect(turned({ lowCut: 120 }, { sub: -30 })).toBe(back(30))
    expect(turned({ lowCut: 120 }, { sub: -60 })).toBe(back(20))
    expect(turned({ lowCut: 41 }, { sub: -9, bass: 9 })).toBe(back(27))
    expect(turned({ lowCut: 40 }, { sub: -26 })).toBe(LOWER)
    const off = { 'low mids': 9, 'upper mids': 9, air: -9 }
    expect(turned({ body: -12, presence: -12, air: 12 }, off)).toBeUndefined()
    expect(turned({ body: 12, presence: null, air: -12 }, off)).toBe(
      'an EQ that lifts "air" and lowers "body" and "presence" brings it nearer',
    )
    // Then the highs are brought back by themselves, and nothing takes them along.
    const bright = 'duller sounds, a filter that closes, or'
    const both = { 'upper mids': 9, highs: 9 }
    const back6500 = `${bright} ${BELL} lowers 6500 Hz take back its highs`
    expect(turned({ presence: -12 }, both)).toBe(back6500)
    const data = besideProfile(pieceWith({ presence: -12 }, both), profile(dense(13, EVEN)))
    expect(said(data, 'lopsided')).toContain(`: ${back6500}`)
    expect(turned({ presence: -12 }, { 'upper mids': 9, highs: -9 })).toBe(
      `${BELL} lifts 6500 Hz brings out its highs`,
    )
    expect(turned({ presence: -12 }, { 'upper mids': 9, highs: -2.5 })).toBeUndefined()
  })

  it('says how a piece gets as wide as they are, or as narrow', () => {
    const [brighter] = TONES[8][2]
    const wider = '"pan" moves parts aside, and a space opens it'
    const highs = [0, 0, 0, 0, 0, -20, 0]
    const beside = (whole: Partial<WholeReport>, remarks: readonly Remark[]) =>
      next({ ...piece({}, -14, { balance: EVEN, ...whole }), remarks }, dense(13, EVEN))
    expect(beside({ width: -40 }, [NARROW])).toBe(wider)
    // At 0.5 it makes a piece 6 dB narrower, so it says how far under 1 it has to go. At 0 no side is left.
    const narrower = (at: string): string =>
      `a "spread" on the mix with "low", "mid" and "high" at ${at} makes it narrower`
    expect(beside({ width: -6.1 }, [])).toBe(narrower('0.4'))
    expect(beside({ width: -7.9 }, [])).toBe(narrower('0.5'))
    expect(beside({ width: 30 }, [])).toBe(narrower('0.1'))
    // Beside so many there is no more than 0.3 dB of room, and at 1 it would stay as it is.
    const many = Array.from({ length: 40 }, () => dense(13, EVEN))
    const hair = piece({}, -14, { balance: EVEN, width: -13.6 })
    expect(outside(hair, ...many)).toEqual([{ figure: 'sides', by: 0.4 }])
    expect(next(hair, ...many)).toBe(narrower('0.9'))
    // Where one stands on the mix, its places are not known here. So it is told how much less they have to be.
    const through = (width: number, ...effects: readonly string[]): string | undefined => {
      const its = { through: { effects, turned: {}, inSections: [] } }
      return next(piece(its, -14, { balance: EVEN, width }), dense(13, EVEN))
    }
    expect(through(-7.9, 'ambient-eq', 'spread', 'saturator')).toBe(
      'the "spread" on the mix makes it narrower at 0.5 times its "low", "mid" and "high"',
    )
    expect(through(-7.9, 'ambient-eq', 'saturator')).toBe(narrower('0.5'))
    expect(through(-40, 'spread')).toBe(wider)
    expect(beside({ width: -40, balance: highs }, [DARK, NARROW])).toBe(`${wider}; ${brighter}`)
    // It is so where there is none of it at all.
    const none = { width: null, balance: [0, 0, 0, 0, 0, null, 0] }
    const its = { ...piece({}, -14, none), remarks: [DARK, NARROW] }
    expect(lineBeside(besideProfile(its, profile(dense(13, EVEN))))).toBe(
      `dark and narrow beside "quiet piano records", one recording alone: outside in sides (none) and highs (none); ${wider}; brighter sounds or a filter that opens bring out its highs`,
    )
  })

  it('names the same things in one sentence where there is no room for one each', () => {
    // What is said of it beside an even mix leaves a little room to this.
    const short = (its: Report, over: number, room = 50): string | undefined => {
      const remarks: readonly Remark[] = [{ code: 'dark', said: 'x'.repeat(room) }]
      return lineBeside(besideProfile({ ...its, remarks }, profile(dense(over, EVEN))))
    }
    const all = piece({}, -24, { peak: -11, width: 0, balance: [0, 0, 0, 0, 0, -20, 0] })
    expect(short(all, 13)).toBe(
      'dark beside that recording alone: outside in loudness -10.0, highs -20.0 and sides +14.0 dB from it; a higher "mix.loudness", a "spread" at 0.2 on the mix and a "parametric-eq" that lifts 6500 Hz bring it nearer',
    )
    const through = { effects: ['spread'], turned: {}, inSections: [] }
    const standing = piece({ through }, -24, { ...all.whole, peak: -11 })
    expect(short(standing, 13)).toBe(
      short(all, 13)?.replace(
        'a "spread" at 0.2 on the mix',
        'the "spread" on the mix at 0.2 times what it is',
      ),
    )
    const one = piece({}, -14, { balance: [9, 20, 20, 20, 0, 0, 0] })
    expect(short(one, 13, 10)).toMatch(/; an EQ that lowers "low" and "body" brings it nearer$/)
    // All that an EQ does is one of the things, and what plays lower is another.
    const dull = piece({}, -14, { balance: [-20, 0, -20, 0, -20, -20, 20] })
    expect(short(dull, 13)).toMatch(
      /; a soft part an octave under the lowest and an EQ that lifts "body" and "presence" and lowers "air" bring it nearer$/,
    )
    // What goes on in the highs is told with how much of it.
    const bright = piece({}, -14, { balance: [20, 0, 0, 0, 8, -3, 0] })
    expect(short(bright, 13, 10)).toMatch(
      /; an EQ with "lowCut" at 80 that lowers "presence" and a "parametric-eq" that lifts 6500 Hz by 7 dB bring it nearer$/,
    )
    // What is not dense enough takes drive, and what is that by its last limiter alone is told so.
    const loose = piece({ overLoudness: 21, limited: 8 }, -14, { balance: [9, 0, 0, 0, 0, 0, 20] })
    expect(short(loose, 9)).toMatch(
      /; drive that takes 6 dB off its peaks and an EQ that lowers "low" and "air" bring it nearer$/,
    )
    expect(short(loose, 13, 10)).toMatch(
      /; its last limiter makes it 8 dB denser: leave 2 dB of that to drive; an EQ that lowers "low" and "air" brings it nearer$/,
    )
    // One whose peaks are held hard gets louder only after something else.
    const held = (over: number, limited = 6.1): Report =>
      piece({ overLoudness: over, limited }, -24, { width: 9, balance: [9, 0, 0, 0, 0, 0, 0] })
    const after = (what: string): string =>
      `; a higher "mix.loudness" after ${what}, a "spread" at 0.1 on the mix and an EQ that lowers "low" bring it nearer`
    expect(short(held(24), 26)).toContain(after('drive on what strikes'))
    expect(short(held(24), 27)).toContain(after('a higher "mix.peak"'))
    expect(short(held(30, 8), 23, 90)).toContain(after('that'))
    // Of highs that are not there an EQ lifts nothing.
    const none = piece({}, -24, { balance: [20, 0, 0, 0, 0, null, 0], width: null })
    expect(short(none, 13, 10)).toMatch(
      /; a higher "mix\.loudness", "pan" or a space and brighter sounds bring it nearer$/,
    )
  })

  /** One that is like the others but for what a code is said of, how dense those are, and what there is to do about it. */
  const ODD: readonly (readonly [code: string, its: Report, over: number, toDo: string])[] = [
    ['too_peaky', piece({ overLoudness: 21, limited: 8 }, -14, { balance: EVEN }), 9, 'drive'],
    ['lopsided', piece({}, -14, { balance: [0, 0, 0, 0, 0, 20, 20] }), 13, 'an EQ that lowers'],
    ['dark', piece({}, -14, { balance: [0, 0, 0, 0, 0, -20, 0] }), 13, 'brighter sounds'],
    ['narrow', piece({}, -14, { balance: EVEN, width: -40 }), 13, '"pan" moves parts aside'],
  ]
  it.each(ODD)('has nothing to do about %s where they said that it is fine', (...row) => {
    const [code, its, over, toDo] = row
    const beside = besideProfile(its, profile(dense(over, EVEN)))
    const [told, said] = [reportText(beside), reportText(beside, { saidNo: fineIn(beside) })]
    const [lies, then] = lineBeside(told)?.split('; ') ?? []
    expect([codes(beside), then.slice(0, toDo.length)]).toEqual([[code], toDo])
    expect(lastOf(told)).toContain(' Bring it nearer, in three rounds at most, ')
    // Where it lies is told all the same, with what they said behind the code.
    expect(lies.startsWith(`${code} beside `)).toBe(true)
    expect(lineBeside(said)).toBe(
      `${code}${FINE} beside "quiet piano records", one recording alone: ${lies.split(': ')[1]}`,
    )
    expect(said.split('\n')[0]).toBe(told.split('\n')[0])
    expect(lastOf(said)).toMatch(/\. Ask the person to listen before you change more\.$/)
    // What lies outside besides is still to come nearer, and what is fine by them no more than before.
    const [, ...bands] = its.whole.balance
    const low = besideProfile(
      { ...its, whole: { ...its.whole, balance: [-9, ...bands] } },
      profile(dense(over, EVEN)),
    )
    const rest = reportText(low, { saidNo: fineIn(low) })
    expect(lastOf(rest)).toBe(lastOf(told))
    expect(lineBeside(rest)).toMatch(/; an EQ that lifts "low" brings it nearer$/)
    expect(lineBeside(rest)).not.toContain(toDo)
  })

  it('has as much to do about something where they said it of one of its times alone', () => {
    const [first, second] = [
      { seconds: 43.2, bar: 17 },
      { seconds: 83.1, bar: 33 },
    ]
    const its = piece({}, -14, { balance: [0, 0, 0, 0, 0, 20, 20] })
    const beside = besideProfile(its, profile(dense(13, EVEN)))
    const [remark] = beside.remarks
    const timed = { ...beside, remarks: [{ ...remark, at: [first, second] }] }
    const text = reportText(timed, {
      saidNo: (_, moment) => (moment === second ? 'slow-lamp@7' : undefined),
    })
    const there = ' (the person said of slow-lamp@7 that this is fine, here at 1:23 (bar 33))'
    expect(text).toContain(`\nlopsided${there} beside `)
    expect(text.replace(there, '')).toBe(reportText(timed))
  })

  it('has as much to do about a band that they said is fine at one of its times alone', () => {
    const its = piece({}, -14, { balance: [14, 0, 0, 0, 0, 0, 12] })
    const beside = besideProfile(its, profile(dense(13, EVEN)))
    const text = reportText(beside, {
      fineBands: [{ band: 'air', of: 'slow-lamp@7', at: { seconds: 83.1, bar: 33 } }],
    })
    const there = ' (the person said of slow-lamp@7 that this is fine in air here at 1:23 (bar 33))'
    expect(text).toContain(`\nlopsided${there} beside `)
    expect(text.replace(there, '')).toBe(reportText(beside))
    expect(text).toContain('an EQ with "lowCut" at 80 that lowers "air" brings it nearer')
  })

  it('still says how it comes nearer in one band where they said that another one is fine', () => {
    const its = piece({}, -14, { balance: [14, 0, 0, 0, 0, 0, 12] })
    const beside = besideProfile(its, profile(dense(13, EVEN)))
    const [told, said] = [
      reportText(beside),
      reportText(beside, { fineBands: [{ band: 'sub', of: 'slow-lamp@7' }] }),
    ]
    // Both are told as outside, and the one that is left has what there is to do about it.
    expect(lineBeside(said)).toBe(
      'lopsided (the person said of slow-lamp@7 that this is fine in sub) beside "quiet piano records", one recording alone: outside in sub +14.0 and air +12.0 dB from it; an EQ that lowers "air" brings it nearer',
    )
    expect(told).toContain('; an EQ with "lowCut" at 80 that lowers "air" brings it nearer')
    expect(said.replace(' (the person said of slow-lamp@7 that this is fine in sub)', '')).toBe(
      told.replace('with "lowCut" at 80 ', ''),
    )
    expect(said.split('\n').at(-1)).toContain(' Bring it nearer, in three rounds at most, ')
  })

  /** One whose bands lie so far from those of one recording that is even. */
  const lopsidedBy = (bands: Readonly<Record<string, number>>): Report => {
    const balance = BALANCE_BANDS.map(([name]) => bands[name] ?? 0)
    // What goes with an even mix leaves its room to this.
    const its = { ...piece({}, -14, { balance }), remarks: [LOPSIDED] }
    return besideProfile(its, profile(dense(13, EVEN)))
  }

  it('takes nothing further out of all that is too much where they said that it is fine', () => {
    const next = (bands: Readonly<Record<string, number>>): string | undefined => {
      const saidNo = ({ code }: Problem | Remark) =>
        code === 'lopsided' ? 'slow-lamp@7' : undefined
      return lineBeside(reportText(lopsidedBy(bands), { saidNo }))
    }
    const alone =
      /outside in [^;]*; a "parametric-eq" on the mix that lifts 6500 Hz brings out its highs$/
    expect(next({ highs: -20, air: 20 })).toMatch(alone)
    expect(next({ 'upper mids': 20, highs: -20 })).toMatch(alone)
    expect(next({ 'upper mids': 20, highs: -20, air: 20 })).toMatch(alone)
    // "presence" would take the highs up by half as much as the upper mids.
    expect(next({ 'upper mids': -20, highs: 20 })).toMatch(/outside in [^;]*$/)
  })

  it.each<
    readonly [
      what: string,
      bands: Readonly<Record<string, number>>,
      fine: readonly string[],
      toDo: RegExp,
    ]
  >([
    ['the only one it has something against', { air: 20 }, ['air'], /outside in [^;]*$/],
    [
      'air over highs that it lacks',
      { highs: -20, air: 20 },
      ['air'],
      /outside in [^;]*; a "parametric-eq" on the mix that lifts 6500 Hz brings out its highs$/,
    ],
    [
      'upper mids where there is too much air as well',
      { 'upper mids': 20, highs: -20, air: 20 },
      ['upper mids'],
      /outside in [^;]*; an EQ that lowers "air" brings it nearer; a "parametric-eq" on the mix that lifts 6500 Hz brings out its highs$/,
    ],
    [
      'both that lie round highs that it lacks',
      { 'upper mids': 20, highs: -20, air: 20 },
      ['upper mids', 'air'],
      /outside in [^;]*; a "parametric-eq" on the mix that lifts 6500 Hz brings out its highs$/,
    ],
    [
      'highs under air that is too much',
      { highs: 20, air: 20 },
      ['highs'],
      /outside in [^;]*; an EQ that lowers "air" brings it nearer$/,
    ],
    [
      'highs over upper mids that it lacks',
      { 'upper mids': -20, highs: 20 },
      ['highs'],
      /outside in [^;]*$/,
    ],
    [
      'bass over sub that it lacks',
      { sub: -9, bass: 20 },
      ['bass'],
      /outside in [^;]*; a soft part an octave under the lowest fills its sub$/,
    ],
  ])('takes no band further out that they said is fine: %s', (_, bands, fine, toDo) => {
    // Something else lies outside as well, so that this is one band of several.
    const beside = lopsidedBy({ mids: 20, ...bands })
    const fineBands = fine.map((name) => ({ band: name, of: 'slow-lamp@7' }))
    expect(lineBeside(reportText(beside, { fineBands }))).toMatch(toDo)
    // Of the bass nothing is told in any case.
    if (!fine.includes('bass')) expect(lineBeside(beside)).not.toMatch(toDo)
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
    expect(lineBeside(beside)).toBe(
      'beside "quiet piano records", 2 recordings: inside all that can be compared; it alone has sides, highs and air',
    )
    expect(beside.profile?.alone).toEqual(['sides', 'highs', 'air'])
    // It lacks what they lack.
    const like = besideProfile(report({ width: null, ...band('air', null) }), profile(old))
    expect(like.profile?.alone).toEqual(['highs'])
    expect(besideProfile(report(), profile(track())).profile).not.toHaveProperty('alone')
  })

  it('says nothing of the range of a stretch, which is not that of all of it', () => {
    const [whole, stretch] = [false, true].map((isStretch) =>
      besideProfile(report({ range: 20 }), profile(track()), isStretch),
    )
    expect(whole.profile?.outside).toEqual([{ figure: 'range', by: 15 }])
    expect(stretch.profile?.outside).toEqual([])
    expect(stretch.profile).not.toHaveProperty('alone')
    expect(stretch.profile).not.toHaveProperty('unknown')
    expect(lineBeside(stretch)).not.toContain('range')
  })

  it('says what nobody knows of a sound that is too short for it', () => {
    // It is heard: it has a loudest place, though no loudness as a whole.
    const short = { seconds: 0.2, loudness: null, range: null }
    const beside = besideProfile(report(short), profile(track(), track()))
    expect(lineBeside(beside)).toBe(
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
    expect(beside.profile?.outside).toEqual([{ figure: 'bass', by: 18 }])
    expect(lineBeside(beside)).toMatch(
      /: outside in bass \+18\.0 dB from the nearest; it alone has sides; it has no loudness, peaks over loudness or range$/,
    )
  })

  it('names what is not there as none, and not as a number', () => {
    const none = besideProfile(report({ width: null }), profile(track()))
    expect(lineBeside(none)).toMatch(/^narrow beside .* alone: outside in sides \(none\)$/)
    const less = besideProfile(report({ ...band('bass', 7), width: null }), five)
    expect(lineBeside(less)).toMatch(
      /: outside in sides \(none\) and bass \+8\.0 dB from the nearest; near enough in /,
    )
    expect(reportText(none) + reportText(less)).not.toMatch(/null|NaN|Infinity/)
  })

  it('says of a silent one what it stands beside, and holds it to nothing', () => {
    const none = { loudness: null, loudest: null, peak: null, range: null, width: null }
    const silent = report({ ...none, balance: EVEN.map(() => null) })
    const beside = besideProfile(silent, five)
    expect(beside.remarks).toEqual([])
    expect(beside.profile?.outside).toEqual([])
    expect(lineBeside(beside)).toMatch(/^beside "quiet piano records", 5 recordings: nothing/)
  })

  it('names in full two other things that are worth a look', () => {
    const more = { ...its, remarks: [LIMITED, LOPSIDED, DRY, NARROW, SAME] }
    const text = reportText(besideProfile(more, five))
    expect(text).toContain(`:\n- ${LIMITED.said}\n- ${DRY.said}\n- and 1 more in the report: same`)
  })

  it('is as it was where no recordings are named', () => {
    expect(lineBeside(its)).toBeUndefined()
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
  const longer = (
    its: Report,
    title: string,
    tracks: readonly ProfileTrack[],
    score?: Score,
  ): number =>
    reportText(besideProfile(its, { title, tracks }), { score }).length -
    reportText(its, { score }).length
  /** One who hardly ever heard what the line on recordings names, and hears all that is told besides. */
  const HARDLY: Score = Object.fromEntries(BESIDE.map((code) => [code, { heard: 10, not: 90 }]))
  /** What takes as long to say as anything that is worth a look, since it names parts. */
  const NAMES: Remark = {
    code: 'one_bar',
    said: `${['a', 'b', 'c', 'd'].map((each) => `"${each.repeat(48)}"`).join(', ')} and 1 more play the same bar each over and over: a fill or a rest now and then keeps it alive`,
  }

  it.each([
    ['nothing', []],
    ['one thing', [LIMITED]],
    ['two things', [DRY, NARROW]],
    ['three things', [LIMITED, LOPSIDED, DRY]],
    ['many things', [LOPSIDED, DARK, DRY, NARROW, SAME, SAME]],
    ['many parts', [LIMITED, LOPSIDED, NARROW, NAMES]],
  ])('is 250 characters at most, with %s worth a look besides', (_, remarks) => {
    const balance = [0, 8, 0, -20, 0, 0, 0]
    const uneven = piece({ overLoudness: 41.5 }, -14, { range: 20, balance })
    // A quotation mark is written as two signs.
    for (const title of [LONG, 'ours', '"'.repeat(48)]) {
      for (const tracks of [far, [track({ balance: EVEN })], [track({ width: null })]]) {
        for (const its of [
          uneven,
          piece({ overLoudness: 41.5 }),
          report(),
          report({ width: null }),
        ]) {
          for (const score of [undefined, HARDLY]) {
            expect(longer({ ...its, remarks }, title, tracks, score)).toBeLessThanOrEqual(250)
          }
        }
      }
    }
  })

  /** One that lies outside of these in everything, with so much said of it beside an even mix alone, which leaves its room to them. */
  const crowded = (
    title: string,
    tracks: readonly ProfileTrack[] = far,
    room = 0,
    more: readonly Remark[] = [],
  ): Report => {
    const remarks = [{ ...LOPSIDED, said: 'x'.repeat(room) }, ...more]
    return besideProfile({ ...piece({ overLoudness: 41.5 }), remarks }, { title, tracks })
  }
  const beside = (title: string, tracks = far, room = 0): string =>
    lineBeside(crowded(title, tracks, room)) ?? ''

  it('is so with a name of any length, though everything else takes the most room it can', () => {
    // An even one is told as 0.0 in each band, and beside these as +42.0 or -42.0.
    // Its upper mids have the longest name of all, and lie furthest outside.
    const its = piece({ overLoudness: 41.5, limited: 38.2 }, -14.5)
    const balance = EVEN.map((_, at) => (at === 4 ? 0.1 : 0))
    const even = { ...its, whole: { ...its.whole, balance, width: 0, range: 20 } }
    const hundred = Array.from({ length: 100 }, (_, n) => far[n % far.length])
    const by = [far, far.slice(1, 2), hundred].flatMap((tracks) =>
      Array.from({ length: 48 }, (_, n) => longer(even, 'x'.repeat(n + 1), tracks)),
    )
    expect(Math.max(...by)).toBeLessThanOrEqual(250)
    expect(Math.min(...by)).toBeGreaterThan(190)
    // Some of what is said takes all of the room that there is.
    const rooms = Array.from({ length: 200 }, (_, room) => crowded('ours', far, room))
    const grown = rooms.map(
      (each) => reportText(each).length - reportText(besideEvenMix(each)).length,
    )
    expect(Math.max(...grown)).toBe(250)
    const { profile: its100 } = besideProfile(even, profile(...hundred))
    expect(its100?.outside[0].figure).toBe('upper mids')
    expect(its100?.tooHigh?.limiter).not.toBe(6)
  })

  /** The figures that a line says it lies outside in, and how many there are more. */
  const namedIn = (said: string): readonly [names: readonly string[], more: number] => {
    const lies = /: outside in ([^;]*)/.exec(said)?.[1] ?? ''
    const names = [...lies.matchAll(/([a-z ]+?) (?:[+-]\d+\.\d|\(none\))/g)].map(([, name]) =>
      name.replace(/^ and /, '').trim(),
    )
    return [names, Number(/ and (\d+) more$/.exec(lies)?.[1] ?? 0)]
  }
  /** What each thing that brings a piece nearer is told for. */
  const FOR: readonly (readonly [toDo: RegExp, figures: readonly string[]])[] = [
    [/"mix\.loudness"/, ['loudness']],
    [/drive that takes|less dense/, ['peaks over loudness']],
    [/"pan"|"spread"/, ['sides']],
    [/"low(?:Cut)?"|an octave (?:lower|under)/, ['sub']],
    [/"body"/, ['low mids']],
    [/"presence"/, ['upper mids']],
    [/"air"/, ['air']],
    [/6500 Hz/, ['highs']],
  ]

  it('names its loudness and all that it says something to do about, and counts the rest', () => {
    // These lie outside of the others in all, and what an EQ does about each is told only where there is room.
    const lacking = [2, 3, 1].map((n) =>
      trackOf({
        ...{ ...WHOLE, loudness: -30 - n, peak: -40, range: 40 + n, width: 40 },
        balance: [-9 - n, 0, -10 - n, 2, -11 - n, 30 + n, -40 - n],
      }),
    )
    const seen = new Set<string>()
    for (const title of [LONG, 'ours']) {
      for (const tracks of [far, lacking]) {
        const all = crowded(title, tracks).profile?.outside.length ?? 0
        for (let room = 0; room < 700; room += 10) {
          const said = beside(title, tracks, room)
          const [names, more] = namedIn(said)
          if (said.includes(` in ${all} figures`)) continue
          expect(names).toContain('loudness')
          expect(names.length + more).toBe(all)
          const [, ...toDo] = said.split('; ')
          for (const [thing, figures] of FOR) {
            if (!toDo.some((each) => thing.test(each))) continue
            expect(names).toEqual(expect.arrayContaining([...figures]))
            seen.add(String(thing))
          }
        }
      }
    }
    expect(seen.size).toBe(FOR.length)
    // The furthest are named besides as long as there is room, and the first line has three.
    expect(namedIn(beside('ours', far, 700))).toEqual([
      expect.arrayContaining(['range', 'mids']),
      0,
    ])
    const [first] = reportText(crowded('ours', far, 700)).split('\n')
    expect(first).toContain('but outside "ours" in sides, air, loudness and 8 more. ')
    // What is told of an earlier version takes none of that room.
    const since = { name: 'harbour-at-six@1', changes: ['the whole +5.5 dB'] }
    expect(reportText(crowded(LONG), { since })).toContain(`\n${beside(LONG)}\n`)
  })

  it('is told besides what the person said is fine, which takes none of that room', () => {
    for (const room of [0, 40, 80, 120, 160, 200]) {
      // What is worth a look besides is in the report in any case, and so is what they said of that.
      const its = crowded(LONG, far, room, [DRY])
      const text = reportText(its, { saidNo: fineIn(its) })
      expect(text.split(FINE)).toHaveLength(6)
      const grown = text.replaceAll(FINE, '').length - reportText(besideEvenMix(its)).length
      expect(grown).toBeLessThanOrEqual(250)
      // However long that is, the rest is told as it was.
      const long = 'x'.repeat(48)
      const told = reportText(its, { saidNo: (each) => fineIn(its)(each) && `${long}@7` })
      expect(told.replaceAll(long, 'slow-lamp')).toBe(text)
    }
  })

  it('tells in full what the person heard, also where there is no room for anything else worth a look', () => {
    const its = crowded(LONG, far, 0, [LIMITED, DRY, SAME])
    expect(reportText(its)).toContain('\n- 3 in the report: limited, dry and same_again\n')
    const isHeard = ({ code }: Problem | Remark): boolean => ['dry', 'same_again'].includes(code)
    const text = reportText(its, {
      saidYes: (each) => (isHeard(each) ? [{ of: 'slow-lamp@7' }] : []),
    })
    const heard = ' (the person heard this in slow-lamp@7)'
    expect(text).toContain(
      `\n- ${DRY.said}${heard}\n- ${SAME.said}${heard}\n- and 1 more in the report: limited\n`,
    )
  })

  it('says more with more room: what to do about three figures first, and then how far everything lies', () => {
    // There is the least room for one of them, and for a name of signs that are written as two each.
    const title = '"'.repeat(48)
    const name = JSON.stringify(title)
    const four = [trackOf(crowded(title).whole), ...far]
    const same = 'it is played four times over and is written once'
    const more = [
      { ...LIMITED, said: '' },
      { ...SAME, said: same },
    ]
    const texts = Array.from({ length: 930 }, (_, room) =>
      reportText(crowded(title, four, room, more)),
    )
    const all = texts[texts.length - 1]
    const codes = 'too_peaky, lopsided, dark and narrow'
    expect(all).toContain(`but outside the others of ${name} in sides, air, loudness and 8 more. `)
    expect(all).toContain(
      `\n${codes} beside ${name}: it is one of the 4, and is read beside the other 3: outside in range -36.0, sides `,
    )
    expect(all).toMatch(
      / less dense before its last limiter than they are: leave .* drive \("driveDb" of a "saturator"\) on parts, groups or the mix; a lower "mix\.loudness" and "mix\.peak" make it quieter; "pan" .* opens it; an EQ .* brings it nearer; a "parametric-eq" .* brings out its highs\n/,
    )
    // Each of these is said with less room than the next, and with all that is more. The first is
    // said with the least there is here.
    const says: readonly ((text: string) => boolean)[] = [
      (text) => / drive that takes 42\.5 dB off its peaks| 42\.5 dB to drive\b/.test(text),
      (text) => text.includes('a lower "mix.loudness" and "mix.peak"'),
      (text) => text.includes('"pan"'),
      (text) => /an EQ (?:with "lowCut" at 80 )?that lowers .*"air"/.test(text),
      (text) => text.includes(' dB from the nearest'),
      (text) => !text.includes('- 2 in the report: limited and same_again'),
      (text) => text.includes(`- ${same}`),
      (text) => text.includes('"presence"'),
      (text) => text.includes('"body"'),
      (text) => text.includes('"lowCut"'),
      (text) => text.includes('that lifts 6500 Hz'),
      (text) => / in sides, (?:air, )?loudness and /.test(text),
      (text) => text.includes(' in sides, air, loudness and 8 more. '),
      (text) => text.includes('"mix.peak" make it quieter'),
      (text) => text.includes('than they are: leave'),
      (text) => namedIn(lineBeside(text) ?? '')[0].length === 11,
      (text) => text.includes(name),
      (text) => text.includes(` beside ${name}`),
      (text) => text.includes('"driveDb"'),
    ]
    const told = [...new Set(texts.map((text) => says.map((is) => is(text)).join(' ')))]
    expect(told).toEqual(says.map((_, n) => says.map((_each, m) => m <= n).join(' ')))
    // An answer names what is said here by its codes, so those are there with the least room as well.
    expect(texts.filter((text) => !text.includes(`\n${codes} beside `))).toEqual([])
  })

  it('names each figure that lies outside where the text is to tell them all, though it has no room for that', () => {
    const its = crowded(LONG)
    const [some, more] = namedIn(lineBeside(its) ?? '')
    expect([some.length + more, more > 0]).toEqual([11, true])
    const whole = { ...its, profile: its.profile && { ...its.profile, isToldWhole: true } }
    const [all, none] = namedIn(lineBeside(whole) ?? '')
    expect([all.length, none]).toEqual([11, 0])
    // There is no room even to count them here.
    const [least, told] = [its, whole].map((each) => reportText(each, { score: HARDLY }))
    expect(least).toContain(' recordings: outside in 11 figures; ')
    expect(namedIn(lineBeside(told) ?? '')).toEqual([all, none])
  })

  it('has a number after the last that is named only where that has one', () => {
    // It is as loud and as dense as they are, so nothing is named before what lies furthest outside.
    const its = piece({}, -31, { peak: -39, range: 41, width: null })
    const lines = Array.from({ length: 200 }, (_, room) => {
      const remarks = [{ ...LOPSIDED, said: 'x'.repeat(room) }]
      const one = besideProfile({ ...its, remarks }, { title: LONG, tracks: far })
      return lineBeside(reportText(one, { score: HARDLY })) ?? ''
    })
    expect(lines.some((each) => each.includes(': outside in sides (none), and 7 more; '))).toBe(
      true,
    )
    expect(lines.filter((each) => each.includes('(none) dB'))).toEqual([])
  })

  it('leaves what is near enough out before anything else', () => {
    const its = (room: number): string => {
      const remarks = [{ ...LOPSIDED, said: 'x'.repeat(room) }]
      const one = { ...piece({}, -14, { range: 6, balance: [20, 0, 0, 0, 0, -20, 0] }), remarks }
      return lineBeside(besideProfile(one, profile(dense(13, EVEN)))) ?? ''
    }
    const [none, some] = [its(60), its(200)]
    const at =
      'lopsided and dark beside "quiet piano records", one recording alone: outside in sub +20.0 and highs -20.0 dB from it'
    const then = 'an EQ with "lowCut" at 80 brings it nearer; brighter sounds, '
    expect(some).toContain(`${at}; near enough in range +1.0 dB; ${then}`)
    expect(none).toContain(`${at}; ${then}`)
  })

  it('counts what cannot be compared where there is no room to name it', () => {
    const old = far.map(({ balance, ...each }) => ({
      ...{ ...each, range: null, width: null },
      balance: [...balance.slice(0, 5), null, null],
    }))
    const lines = Array.from({ length: 40 }, (_, n) => beside('quiet piano records', old, n * 10))
    expect(lines[0]).toMatch(/: outside in [^;]+; 4 cannot be compared; drive /)
    // With more room it is named, and with more yet the rest is said in full as well.
    const [named, inFull] = [
      '; it alone has range, sides, highs and air; at -14 LUFS',
      'parts, groups or the mix',
    ].map((part) => lines.map((each) => each.includes(part)))
    expect(named.indexOf(true)).toBeGreaterThan(0)
    expect(inFull.indexOf(true)).toBeGreaterThan(named.indexOf(true))
  })

  /** Three things that are so beside an even mix alone, which leave their places to one that takes longer than all of them. */
  const LONGEST: readonly Remark[] = [
    ...[LOPSIDED, DARK, NARROW].map((each) => ({ ...each, said: '' })),
    { ...DRY, said: 'x'.repeat(400) },
  ]

  it('leaves something else to the report where that takes the room of what to do', () => {
    // Two things that are so beside an even mix alone leave their places to others.
    const told = (each: Remark, tracks: readonly ProfileTrack[]): string => {
      const remarks = [LIMITED, LOPSIDED, NARROW, each]
      const its = { ...piece({ overLoudness: 41.5 }), remarks }
      return reportText(besideProfile(its, { title: 'ours', tracks }))
    }
    const text = told(NAMES, far)
    expect(text).toContain('\n- and 1 more in the report: one_bar\n\n')
    expect(lineBeside(text)).toMatch(
      /; drive .*, a lower .*, "pan" or a space and an EQ .* bring it nearer$/,
    )
    expect(told(SAME, [dense(14)])).toContain(`\n- ${SAME.said}\n\n`)
    // It takes the only one as well before anything that brings the piece nearer.
    const its = { ...piece({ overLoudness: 41.5 }), remarks: LONGEST }
    const alone = reportText(besideProfile(its, { title: 'ours', tracks: far }))
    expect(alone).toContain('\nworth a look:\n- 1 in the report: dry\n\n')
    expect(lineBeside(alone)).toMatch(/; drive .* and a lower .* bring it nearer$/)
  })

  it('has the name in the line where nothing lies outside, since the first line has none', () => {
    const each = { loudness: -14.9, peak: 0.2, range: 6.1, width: -12.9 }
    const its = report({ ...each, balance: WHOLE.balance.map((level) => (level ?? 0) + 1.1) })
    for (const tracks of [[track()], [trackOf(its.whole), track(), track()]]) {
      const text = reportText(besideProfile(its, { title: LONG, tracks }))
      expect(text).toMatch(/^Harbour at six: no problem found\. /)
      expect(lineBeside(text)).toMatch(/^beside "slow and .*: near enough in all, with loudness /)
      expect(longer(its, LONG, tracks)).toBeLessThanOrEqual(250)
    }
  })

  it('is as short as it can be where there is no room for it at all', () => {
    const lines = (its: Report, tracks: readonly ProfileTrack[]): string[] =>
      reportText(besideProfile(its, { title: LONG, tracks })).split('\n')
    const its = piece({ overLoudness: 41.5 })
    const [first, , , line] = lines(its, [trackOf(its.whole), ...far])
    expect(first).toMatch(
      /, but outside the others of "slow and quiet piano reco\.\.\." in 11 figures\. /,
    )
    expect(line).toBe(
      'too_peaky, lopsided, dark and narrow beside the other 3 of the 4 recordings: outside in 11 figures; drive that takes 42.5 dB off its peaks brings it nearer',
    )
    // One figure is named as shortly as it is counted.
    const one = { ...piece({ overLoudness: 41.5 }, -14, { range: 20 }), remarks: LONGEST }
    const [firstOfOne, , , lineOfOne] = lines(one, [dense(14)])
    expect(firstOfOne).toMatch(/, but outside "slow and quiet piano reco\.\.\." in range\. /)
    expect(lineOfOne).toBe('beside that recording alone: outside in range +15.0 dB from it')
  })

  it('leaves out the codes that an answer names the line by where nothing else is left to go', () => {
    const told = (tracks: readonly ProfileTrack[]): string | undefined =>
      lineBeside(reportText(crowded(LONG, tracks, 10), { score: HARDLY }))
    const often = ['too_peaky', 'lopsided', 'dark', 'narrow'].map(
      (code) => `${code} (heard 10 times in 100)`,
    )
    const rest = ': outside in 11 figures; drive that takes 42.5 dB off its peaks brings it nearer'
    expect(told(far)).toBe(
      `${often.slice(0, 3).join(', ')} and ${often[3]} beside those 3 recordings${rest}`,
    )
    // It takes some words more to say that it is one of them itself.
    const own = trackOf(crowded(LONG).whole)
    expect(told([own, ...far])).toBe(`beside the other 3 of the 4 recordings${rest}`)
  })

  it('has the start of a long name where all of it has no room', () => {
    const roomy = besideProfile(report(), { title: LONG, tracks: [track()] })
    expect(lineBeside(roomy)).toContain(`"${LONG}", one recording alone: inside`)
    const first = (title: string): string => reportText(crowded(title)).split('\n')[0]
    expect(first(LONG)).toContain('outside "slow and quiet piano reco..." in ')
    expect(first('x'.repeat(28))).toContain(`outside "${'x'.repeat(28)}" in `)
    // One letter that takes the room of two is told whole or not at all.
    const [some, more] = ['x'.repeat(23), 'x'.repeat(22)]
    expect(first(`${some}🎹${more}`)).toContain(`outside "${some}🎹..." in `)
    expect(first(`${some}x🎹${more}`)).toContain(`outside "${some}x..." in `)
    expect(first('"'.repeat(14))).toContain(`outside "${'\\"'.repeat(14)}" in `)
    expect(first('"'.repeat(15))).toContain(`outside "${'\\"'.repeat(12)}..." in `)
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
  /** Recordings that measure the same as these, and are not these themselves. */
  const files = (reports: readonly Report[]): Profile =>
    profile(...reports.map(({ whole }) => trackOf({ ...whole, seconds: whole.seconds + 1 })))
  const outsideOf = (its: Report, beside: readonly Report[]): string[] | undefined =>
    besideProfile(its, files(beside)).profile?.outside.map(({ figure }) => figure)
  /** How much nearer its peaks are to its loudness once the last limiter was over it, in dB. */
  const cameDown = ({ piece, whole }: Report): number =>
    (piece?.overLoudness ?? NaN) - (trackOf(whole).overLoudness ?? NaN)

  beforeAll(async () => {
    readAssetsFromSource()
    for (const change of FOURS) made.push(await four(change))
  }, 120_000)
  afterAll(() => setAssetReader(undefined))

  it('lie outside in one figure at most beside the others of their kind', () => {
    const counts = made.map(
      (its) =>
        outsideOf(
          its,
          made.filter((each) => each !== its),
        )?.length,
    )
    expect(counts).toHaveLength(6)
    for (const count of counts) expect(count).toBeLessThanOrEqual(1)
  })

  // Both are darker and wider than the six, which the last step of a mix hardly changes.
  it.each(['alone', 'bedroom'])(
    'lie outside in more where they are of another kind: %s',
    async (kind) => {
      const { report: other } = await reporter.of(CLEAN_PIECES[kind])
      expect(outsideOf(other, made)).toEqual(expect.arrayContaining(['highs', 'sides']))
    },
  )

  it('lie past nothing beside a recording that measures the same', () => {
    for (const its of made) {
      const { outside: out, near: past } = besideProfile(its, files([its])).profile ?? {}
      expect([out, past]).toEqual([[], []])
    }
  })

  it('have peaks too high for their own file where these were held down by more than is let pass', async () => {
    const [soft, hard] = await Promise.all(
      [-15.5, -14.5].map((loudness) => four({ mix: { loudness } })),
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
    expect(loud.piece?.limited).toBeGreaterThan(10)
    const { limiter = NaN } = besideProfile(loud, files([loud])).profile?.tooHigh ?? {}
    expect(Math.abs(limiter - cameDown(soft))).toBeLessThan(0.6)
  })

  it('have them no more with drive on a group of what strikes, as the text says', async () => {
    const [hard] = made
    const drums = { group: 'drums' }
    const driven = await four({
      ...{ mix: { loudness: -12 }, parts: { kick: drums, snare: drums, hats: drums } },
      groups: { drums: { effects: ['analog-drive'] } },
    })
    const beside = files([hard])
    expect(codes(besideProfile(hard, beside))).toContain('too_peaky')
    expect(codes(besideProfile(driven, beside))).not.toContain('too_peaky')
    expect(driven.piece?.overLoudness).toBeLessThan((hard.piece?.overLoudness ?? NaN) - 4)
  })

  it('get narrower by as much as the text says, though no part of them has a "pan"', async () => {
    const { report: wide } = await reporter.of(CLEAN_PIECES.alone)
    const width = wide.whole.width ?? NaN
    const beside = files([{ ...wide, whole: { ...wide.whole, width: width - 11 } }])
    const [, device = '', controls = '', at = ''] =
      /; a "(.+)" on the mix with (.+) at (0\.\d) makes it narrower$/.exec(
        lineBeside(besideProfile(wide, beside)) ?? '',
      ) ?? []
    const params = Object.fromEntries(
      (controls.match(/\w+(?=")/g) ?? []).map((id) => [id, Number(at)]),
    )
    const { report: less } = await reporter.changed(CLEAN_PIECES.alone, {
      mix: { effects: [{ device, params }] },
    })
    // To a tenth of that control it is as wide as they are.
    expect(Math.abs((less.whole.width ?? NaN) - (width - 11))).toBeLessThan(1)
    // It brings nothing else of it past them.
    expect(besideProfile(less, beside).profile?.outside).toEqual([])
  })

  it('get narrower by as much as it says of the "spread" that stands on their mix', async () => {
    const on = (params: JsonObject): JsonObject => ({
      mix: { effects: [{ device: 'spread', params }] },
    })
    const stands = { low: 0.4, mid: 0.9, high: 0.6 }
    const { report: wide } = await reporter.changed(CLEAN_PIECES.alone, on(stands))
    const width = wide.whole.width ?? NaN
    const beside = files([{ ...wide, whole: { ...wide.whole, width: width - 11 } }])
    const [, times] =
      /; the "spread" on the mix makes it narrower at (0\.\d) times its "low", "mid" and "high"$/.exec(
        lineBeside(besideProfile(wide, beside)) ?? '',
      ) ?? []
    expect(times).toBe('0.3')
    const less = Object.entries(stands).map(([id, at]) => [id, at * Number(times)])
    const { report: after } = await reporter.changed(
      CLEAN_PIECES.alone,
      on(Object.fromEntries(less)),
    )
    expect(Math.abs((after.whole.width ?? NaN) - (width - 11))).toBeLessThan(1)
  })

  /** What lies outside in a piece with this on its mix, beside some that are like it but for some bands. */
  const outsideWith = async (
    more: Readonly<Record<string, number>>,
    mix: JsonObject = {},
    recordings = 3,
  ): Promise<{ readonly line?: string; readonly outside: readonly string[] }> => {
    const { report: its } = await reporter.of(CLEAN_PIECES.four)
    const { report: after } = await reporter.changed(CLEAN_PIECES.four, { mix })
    const balance = its.whole.balance.map(
      (each, n) => (each ?? NaN) + (more[BALANCE_BANDS[n][0]] ?? 0),
    )
    const lengths = Array.from({ length: recordings }, (_, n) => 90 + n / 10)
    const beside = files(
      lengths.map((seconds) => ({ ...its, whole: { ...its.whole, seconds, balance } })),
    )
    const read = besideProfile(after, beside)
    const { outside: left = [] } = read.profile ?? {}
    return { line: lineBeside(read), outside: left.map(({ figure }) => figure) }
  }

  it('keep highs that are near enough by what the text says of them, while they lose upper mids', async () => {
    const theirs = { 'upper mids': -8, highs: 2.5 }
    expect((await outsideWith(theirs)).line).toMatch(
      /; an EQ that lowers "presence" brings it nearer; a "parametric-eq" on the mix that lifts 6500 Hz by 7 dB keeps its highs$/,
    )
    const eq = { device: 'ambient-eq', params: { presence: -8 } }
    const bell = { device: 'parametric-eq', params: { band3Freq: 6500, band3Gain: 7 } }
    expect((await outsideWith(theirs, { effects: [eq] })).outside).toEqual(['highs'])
    expect((await outsideWith(theirs, { effects: [eq, bell] })).outside).toEqual([])
  })

  it('keep highs that lie level with those of the recordings by what the text says as well', async () => {
    const theirs = { 'upper mids': -10.5 }
    expect((await outsideWith(theirs)).line).toMatch(
      /; an EQ that lowers "presence" brings it nearer; a "parametric-eq" on the mix that lifts 6500 Hz by 5 dB keeps its highs$/,
    )
    const eq = { device: 'ambient-eq', params: { presence: -10.5 } }
    const bell = { device: 'parametric-eq', params: { band3Freq: 6500, band3Gain: 5 } }
    expect((await outsideWith(theirs, { effects: [eq] })).outside).toEqual(['highs'])
    expect((await outsideWith(theirs, { effects: [eq, bell] })).outside).toEqual([])
  })

  it('come near enough in far too much sub by the cut that the text names, and not by "low"', async () => {
    const eq = (params: JsonObject): JsonObject => ({
      effects: [{ device: 'ambient-eq', params }],
    })
    const theirs = { sub: -14, bass: 2 }
    expect((await outsideWith(theirs)).line).toMatch(
      /; an EQ with "lowCut" at 80 brings it nearer$/,
    )
    // "low" takes the bass along, and the cut leaves most of it. So over too little of that it is told as well.
    const { outside } = await outsideWith(theirs, eq({ low: -12 }))
    expect(outside).toEqual(expect.arrayContaining(['sub', 'bass']))
    expect((await outsideWith(theirs, eq({ lowCut: 80 }))).outside).toEqual([])
    expect((await outsideWith({ ...theirs, bass: 5 })).line).toMatch(
      /: outside in sub \S+ and bass \S+ dB .*; an EQ with "lowCut" at 80 brings it nearer$/,
    )
  })

  it('get near enough where that cut takes too much, and not back to where they were', async () => {
    const cutAt = async (lowCut: number): ReturnType<typeof outsideWith> =>
      outsideWith(
        { sub: -10.5 },
        { effects: [{ device: 'ambient-eq' }], moves: { 'ambient-eq.lowCut': lowCut } },
        5,
      )
    const told = ({ line = '' }: { readonly line?: string }): number =>
      Number(/; an EQ with "lowCut" at (\d+) brings it nearer$/.exec(line)?.[1])
    expect(told(await cutAt(20))).toBe(80)
    const under = await cutAt(80)
    expect(under.line).toContain(': outside in sub -')
    expect((await cutAt(told(under))).outside).toEqual([])
  })

  it.each([
    ['sub', 'an EQ that lowers "low" ', 'an EQ that lifts "low" ', 0.4],
    ['low mids', 'an EQ that lowers "body" ', 'an EQ that lifts "body" ', 0.35],
    ['upper mids', 'an EQ that lowers "presence" ', 'an EQ that lifts "presence" ', 0.6],
    ['highs', ' that lowers 6500 Hz ', ' that lifts 6500 Hz ', 0.5],
    ['air', 'an EQ that lowers "air" ', 'an EQ that lifts "air" ', 0.6],
  ] as const)(
    'come near enough in the %s by what the text names',
    async (band, down, up, share) => {
      const at = BALANCE_BANDS.findIndex(([name]) => name === band)
      const { report: its } = await reporter.of(CLEAN_PIECES.four)
      const level = its.whole.balance[at] ?? NaN
      for (const way of [1, -1]) {
        // Three that are like it but for that band, which it lies past by 5 dB.
        const others = [0, 0.1, 0.2].map((more) => ({
          ...its,
          whole: {
            ...{ ...its.whole, seconds: 90 + more },
            balance: its.whole.balance.map((each, n) => (n === at ? level - way * 5 : each)),
          },
        }))
        const line = lineBeside(besideProfile(its, files(others))) ?? ''
        expect(line).toContain(`outside in ${band} ${way > 0 ? '+' : '-'}5.0 dB`)
        expect(line).toContain(way > 0 ? down : up)
        // As much of it as the piece lies outside by.
        const gain = -way * 5
        const knob = /an EQ that \w+ "(\w+)"/.exec(line)?.[1]
        const band3Freq = Number(/ (\d+) Hz/.exec(line)?.[1])
        const effect: JsonObject = knob
          ? { device: 'ambient-eq', params: { [knob]: gain } }
          : { device: 'parametric-eq', params: { band3Freq, band3Gain: gain } }
        const { report: after } = await reporter.changed(CLEAN_PIECES.four, {
          mix: { effects: [effect] },
        })
        const moved = ((after.whole.balance[at] ?? NaN) - level) / gain
        expect(moved).toBeGreaterThan(share)
        const { outside: left = [] } = besideProfile(after, files(others)).profile ?? {}
        expect(left.map(({ figure }) => figure)).not.toContain(band)
      }
    },
  )
})
