// What a person said no to is not asked of the next version. Each of these is a
// talk: a version of a piece with what its report says, what they answer when
// they are asked about it, and what that comes to for the report of another one.

import { confirmedIn, deniedIn, fineBandsIn, type Said, type SaidTo } from '../listening/answered'
import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type ReelTruth } from '../listening/kept'
import { BLIND_QUESTION, type Claim, questionOf } from '../listening/questions'
import { saidToIn } from '../listening/said-no'
import {
  type Close,
  type Moment,
  type NoteReport,
  OVER_LOUDNESS,
  type Problem,
  type Remark,
  type Report,
  type WholeReport,
} from '../report'
import { besideProfile, trackOf } from '../report/profile'
import { type FineBand } from '../report/score'
import { type ToolHost } from '../tools/host'
import { hostOf, markedWorks } from './tools-support'
import { noToIn, part, PIECE, report, talk, verdictsOrNone } from './verdicts-support'
import { soundOf } from './works-cases'

// --- A piece of four sections, a bar of which lasts two seconds -----------------------------------

const FORM = ['verse', 'chorus', 'verse', 'bridge']
const PARTS = ['pad', 'bass', 'lead', 'keys']
const SECTIONS = FORM.map((name, index) => ({
  ...{ name, bar: index * 8 + 1, bars: 8, startSec: index * 16, endSec: (index + 1) * 16 },
  ...{ notesPerBar: 8, parts: PARTS, loudness: -16, levels: {} },
}))

/** A moment in a bar of it, with the section that one is in. */
const inBar = (bar: number, more: Partial<Moment> = {}): Moment => ({
  ...{ seconds: (bar - 1) * 2, lasts: 2, section: FORM[Math.floor((bar - 1) / 8)], bar },
  ...more,
})

const said = (more: Partial<Report>, whole: Partial<WholeReport> = {}): Report => {
  const its = report('Harbour at six', {
    piece: { ...PIECE, sections: SECTIONS, parts: PARTS.map(part) },
    ...more,
  })
  return { ...its, whole: { ...its.whole, ...whole } }
}

// --- What a report says of it -----------------------------------------------------------------------

const hidden = (at: readonly Moment[], more: Partial<Problem> = {}): Problem => ({
  ...{ code: 'hidden_part', said: '"pad" is covered', parts: ['pad', 'bass'], at },
  ...{ measured: 0.05, wanted: 0.08, ...more },
})
const crowded = (other: string): Problem => {
  const said = `"pad" is as strong as "${other}" under 112 Hz`
  return hidden([inBar(3)], { code: 'crowded_low_end', said, parts: ['pad', other] })
}
const thirds = (at: readonly Moment[], who = 'lead'): Remark => ({
  ...{ code: 'low_thirds', said: `"${who}" plays thirds or less under B flat 2 in 2 bars` },
  ...{ parts: [who], at },
})
const nearly = (at: readonly Moment[]): Close => ({
  ...{ code: 'hidden_part', said: '"pad" is covered for one bar', parts: ['pad', 'bass'], at },
})
const again = (section: string, at: readonly Moment[]): Remark => ({
  ...{ code: 'same_again', said: `"${section}" is played 3 times and is written once`, at },
})
const DARK: Remark = { code: 'dark', said: 'there is little over 4 kHz, 14 dB less' }
const TOUCH: Remark = {
  code: 'one_touch',
  said: '"lead" (90 of 127) and "keys" (90 of 127) each strike all of their notes about as hard',
  parts: ['lead', 'keys'],
}

/** A note of the piece that is not in its key, and the moment that a report keeps of it. */
const wrongAt = (bar: number, more: Partial<NoteReport> = {}): NoteReport => {
  const { section = '' } = inBar(bar)
  const first = FORM.indexOf(section) * 8
  return {
    ...{ part: 'lead', section, bar: ((bar - 1 - first) % 8) + 1, beat: 2, note: 'F#4' },
    ...{ over: 'Dm7', times: 1, ...more },
  }
}
/** A report on such notes, of which it keeps some times, each on this beat. */
const wrong = (
  outside: readonly NoteReport[],
  bars: readonly number[],
  beat = 2,
): Partial<Report> => ({
  piece: { ...PIECE, sections: SECTIONS, parts: PARTS.map(part), outside },
  remarks: [
    {
      ...{ code: 'wrong_notes', said: 'some notes are outside both the chord and the key' },
      parts: [...new Set(outside.map((note) => note.part))],
      at: bars.map((bar) => inBar(bar, { beat, lasts: 1 })),
    },
  ],
})

/** The same piece with an intro of so many bars before it. */
function behindAnIntro(its: Report, bars: number): Report {
  const later = <T extends { readonly bar?: number }>(each: T): T => ({
    ...each,
    bar: (each.bar ?? 0) + bars,
  })
  const { piece = PIECE, remarks } = its
  const sections = [{ ...SECTIONS[0], name: 'intro', bars }, ...piece.sections.map(later)]
  return {
    ...{ ...its, piece: { ...piece, sections } },
    remarks: remarks.map((each) => ({ ...each, at: each.at?.map(later) })),
  }
}

// --- A talk about it --------------------------------------------------------------------------------

/**
 * In short: `no@1` for a no to that very place in the first version, `else@1` for
 * one to another place, `yes@1` for a yes to what is there as it was, `ask` for none.
 */
const inShort = (said: Said | undefined): string =>
  said
    ? `${said.isYes ? 'yes' : said.isHere ? 'no' : 'else'}${said.of.replace(/^.*(?=@)/, '')}`
    : 'ask'

const claimsIn = ({ problems, remarks, close = [] }: Report): Claim[] => [
  ...problems,
  ...remarks,
  ...close,
]

const without = (its: JsonObject, what: string): JsonObject =>
  Object.fromEntries(Object.entries(its).filter(([key]) => key !== what))

/** A person who hears one version after another, and is asked about each time of all that is said of it. */
function person(host: ToolHost = hostOf()) {
  const { call, made, reel, blindReel } = talk(host)
  const tell = async (words: JsonObject): Promise<void> => {
    const { text, failed } = await call(words)
    if (failed) throw new Error(text)
  }
  const noTo = async (its: Report, name: string) => noToIn(name, its, await verdictsOrNone(host))
  const eachIn = (its: Report, saidTo: SaidTo): string[] =>
    claimsIn(its).flatMap((claim) =>
      (claim.at ?? [undefined]).map((at) => inShort(saidTo(claim, at))),
    )
  /** Changes all that is kept of what they said so far. */
  const rewritten = async (change: (record: JsonObject) => JsonObject): Promise<void> => {
    for (const { name, record } of (await host.records?.all('verdicts')) ?? []) {
      await host.records?.keep('verdicts', name, change(record))
    }
  }
  return {
    host,
    /** Makes the next version with this report and a reel of it, and keeps what they answer to that by number. The first can be thrown away by then. */
    hears: async (its: Report, answers: JsonObject = {}, isThere = true): Promise<void> => {
      const { name } = isThere ? await made(its.title, its) : { name: 'harbour-at-six@1' }
      const asks = claimsIn(its).flatMap((claim) =>
        (claim.at ?? []).flatMap((at) => {
          const question = questionOf(claim, at, its)
          const near = its.close?.some((each) => each === claim)
          return question === undefined
            ? []
            : [{ question, at, code: claim.code, ...(near && { near: true as const }) }]
        }),
      )
      const places = asks.map((ask, index) => ({ number: index + 1, ...ask }))
      const { name: of } = await reel({ title: `Reel of ${its.title}`, of: name, places })
      if (Object.keys(answers).length > 0) await tell({ of, ...answers })
    },
    /** The same with a blind reel, each place of which is one of these. */
    hearsBlind: async (
      its: Report,
      truth: readonly Omit<ReelTruth, 'number'>[],
      answers: JsonObject,
      isThere = true,
    ): Promise<void> => {
      const { name } = isThere ? await made(its.title, its) : { name: 'harbour-at-six@1' }
      const { name: of } = await blindReel(
        {
          ...{ name: `reel-of-${name}`, of: name, blind: true, when: '2026-12-14T17:00:00.000Z' },
          truth: truth.map((each, index) => ({ number: index + 1, ...each })),
        },
        {
          ...{ title: `Reel of ${its.title}`, of: name, blind: true },
          places: truth.map((_, index) => ({ number: index + 1, question: BLIND_QUESTION })),
        },
      )
      await tell({ of, ...answers })
    },
    ...{ tell, rewritten },
    /** All that they said so far is as it was kept before it said which reel each answer is to. */
    keptWithoutReel: () => rewritten((record) => without(record, 'reel')),
    /** The same before a report that is kept said where each section begins, or something else. */
    keptBefore: (what: 'sections' | 'bands' | 'whole' = 'sections') =>
      rewritten((record) => ({ ...record, report: without(record.report as JsonObject, what) })),
    /** What stands of what they said for each time of all that a report says, or for all of what has none. */
    left: async (its: Report, name = 'harbour-at-six@9'): Promise<string[]> =>
      eachIn(its, await noTo(its, name)),
    /** The same with what they said yes to, which is what no reel asks about. */
    heard: async (its: Report, name = 'harbour-at-six@9'): Promise<string[]> =>
      eachIn(its, saidToIn(name, its, await verdictsOrNone(host))),
    /** The version that all of each claim has a no in. */
    denied: async (its: Report, name = 'harbour-at-six@9'): Promise<(string | undefined)[]> => {
      const no = await noTo(its, name)
      return claimsIn(its).map((claim) => deniedIn(claim, no, its))
    },
    /**
     * Where they heard each claim: `@1` for all of it in the first version, else with
     * the band, and with the bar or the section of each place.
     */
    confirmed: async (its: Report, name = 'harbour-at-six@9'): Promise<string[][]> => {
      const saidTo = saidToIn(name, its, await verdictsOrNone(host))
      return claimsIn(its).map((claim) =>
        confirmedIn(claim, saidTo, its).map(({ of, band, at }) =>
          [
            of.replace(/^.*(?=@)/, ''),
            ...(band === undefined ? [] : [band]),
            ...(at === undefined ? [] : [at.bar === undefined ? at.section : `bar ${at.bar}`]),
          ].join(' '),
        ),
      )
    },
    /** In which of its bands each remark is fine by them. */
    fineBands: async (its: Report, name = 'harbour-at-six@9'): Promise<readonly FineBand[]> => {
      const no = await noTo(its, name)
      return its.remarks.flatMap((claim) => fineBandsIn(claim, no, its))
    },
  }
}

// --------------------------------------------------------------------------------------------------

describe('a no to a place of a reel', () => {
  it('is one to that place in every other version, and to no other one', async () => {
    const { hears, left } = person()
    const its = said({ problems: [hidden([inBar(3)])], remarks: [thirds([inBar(11)])] })
    expect(await left(its)).toEqual(['ask', 'ask'])

    await hears(its, { no: [1] })
    expect(await left(its)).toEqual(['no@1', 'ask'])
    // The very same version is asked about no more either.
    expect(await left(its, 'harbour-at-six@1')).toEqual(['no@1', 'ask'])
    expect(await left(its, 'harbour-at-six')).toEqual(['no@1', 'ask'])
    // A number at the end of a title can be that of another piece as well as that of a version.
    expect(await left(its, 'harbour-at-six-2@1')).toEqual(['ask', 'ask'])
    expect(await left(its, 'harbour-at-seven@1')).toEqual(['ask', 'ask'])
  })

  it('stays when they cannot tell of a later one, and goes with a yes', async () => {
    const { hears, left } = person()
    const its = said({ remarks: [thirds([inBar(3)])] })
    await hears(its, { no: [1] })
    await hears(its, { unsure: [1] })
    expect(await left(its)).toEqual(['no@1'])
    await hears(its, { yes: [1] })
    expect(await left(its)).toEqual(['ask'])
    await hears(its, { no: [1] })
    expect(await left(its)).toEqual(['no@4'])
  })

  it('is taken back with an answer that they cannot tell to the same reel', async () => {
    const { hears, tell, left } = person()
    const its = said({ remarks: [thirds([inBar(3)])] })
    await hears(its, { no: [1] })
    await tell({ of: 'reel-of-harbour-at-six@1', unsure: [1] })
    expect(await left(its)).toEqual(['ask'])
  })

  it('is of all of its section by name, wherever that is played, and elsewhere of another one', async () => {
    const { hears, left } = person()
    await hears(said({ remarks: [thirds([inBar(3)])] }), { no: [1] })
    const now = said({ remarks: [thirds([inBar(7), inBar(20), inBar(11), inBar(27)])] })
    expect(await left(now)).toEqual(['no@1', 'no@1', 'else@1', 'else@1'])
  })

  it('is of a note wherever its section is played, by the bar that it has in there', async () => {
    const { hears, left } = person()
    const its = said(wrong([wrongAt(3), wrongAt(5)], [3, 5]))
    // They hear the later one, and not the first.
    await hears(its, { no: [1], yes: [2] })
    expect(await left(its)).toEqual(['no@1', 'ask'])
    // With two bars before it the first lies in the bar of the piece that the other one was in.
    for (const bars of [2, 4]) {
      expect(await left(behindAnIntro(its, bars))).toEqual(['no@1', 'ask'])
    }
    // It is the very same note when its section comes again.
    const twice = [wrongAt(3, { times: 2 }), wrongAt(5, { times: 2 })]
    expect(await left(said(wrong(twice, [3, 19, 21])))).toEqual(['no@1', 'no@1', 'ask'])
  })

  it('goes by the bar of the piece where it was kept before it says where a section begins', async () => {
    const { hears, keptBefore, left } = person()
    const its = said(wrong([wrongAt(3), wrongAt(5)], [3, 5]))
    await hears(its, { no: [1] })
    await keptBefore()
    expect(await left(its)).toEqual(['no@1', 'else@1'])
    expect(await left(said(wrong([wrongAt(3)], [3, 19])))).toEqual(['no@1', 'else@1'])
    // Without the two bars before it, the note of the keys lies where that of the lead did.
    const both = said(wrong([wrongAt(3), wrongAt(5, { part: 'keys' })], [3, 5]))
    const other = person()
    await other.hears(behindAnIntro(both, 2), { no: [1] })
    await other.keptBefore()
    expect(await other.left(both)).toEqual(['else@1', 'ask'])
  })

  it('goes by the seconds where a sound has no sections', async () => {
    const { hears, left } = person()
    const torn = (seconds: number, lasts: number): Report =>
      said({
        piece: undefined,
        remarks: [{ ...DARK, code: 'over_full_scale', at: [{ seconds, lasts }] }],
      })
    await hears(torn(12, 2), { no: [1] })
    expect(await left(torn(13.5, 1))).toEqual(['no@1'])
    expect(await left(torn(10.5, 2))).toEqual(['no@1'])
    // What begins where that ends, or ends where it begins, is another place.
    expect(await left(torn(14, 1))).toEqual(['else@1'])
    expect(await left(torn(10, 2))).toEqual(['else@1'])
    // So are the same seconds once they are in a section.
    const inSection = { ...DARK, code: 'over_full_scale' as const, at: [inBar(7)] }
    expect(await left(said({ remarks: [inSection] }))).toEqual(['else@1'])
  })

  it('is of whom the question names, and of no other part', async () => {
    const { hears, left } = person()
    await hears(said({ remarks: [thirds([inBar(3)])], problems: [hidden([inBar(3)])] }), {
      no: [1, 2],
    })
    expect(await left(said({ remarks: [thirds([inBar(3)], 'keys')] }))).toEqual(['ask'])
    // What covers the pad is not asked about.
    expect(
      await left(said({ problems: [hidden([inBar(3)], { parts: ['pad', 'keys'] })] })),
    ).toEqual(['no@1'])
    expect(
      await left(said({ problems: [hidden([inBar(3)], { parts: ['bass', 'pad'] })] })),
    ).toEqual(['ask'])
    // So a yes to that of another part leaves it as it is.
    await hears(said({ remarks: [thirds([inBar(3)], 'keys')] }), { yes: [1] })
    expect(await left(said({ remarks: [thirds([inBar(3)])] }))).toEqual(['no@1'])
  })

  it('is of those that are meant there, where that is not all of them', async () => {
    const { hears, tell, left } = person()
    const its = said({
      remarks: [
        {
          ...{ code: 'one_bar', said: '"lead" and "keys" play the same bar each over and over' },
          ...{ parts: ['lead', 'keys'] },
          at: [inBar(3, { parts: ['lead'] }), inBar(11, { parts: ['keys'] })],
        },
      ],
    })
    await hears(its)
    await tell({ of: 'harbour-at-six@1', fine: ['one_bar: the lead'] })
    expect(await left(its)).toEqual(['no@1', 'ask'])
  })

  it('is one to as much of it as they were asked about, whatever number the question has by now', async () => {
    const silence = (code: 'silence_before' | 'silence_inside', lasts: number): Report =>
      said({ remarks: [{ code, said: 'it is silent', at: [inBar(3, { lasts })] }] })
    for (const code of ['silence_before', 'silence_inside'] as const) {
      const { hears, left } = person()
      await hears(silence(code, 4.6), { no: [1] })
      expect(await left(silence(code, 4.4))).toEqual(['no@1'])
      expect(await left(silence(code, 9.1))).toEqual(['no@1'])
      expect(await left(silence(code, 9.3))).toEqual(['ask'])
      await hears(silence(code, 7), { yes: [1] })
      expect(await left(silence(code, 4.4))).toEqual(['ask'])
    }
    // That another one lasts longer says nothing of the one that they said no to.
    const twice = (first: number): Report =>
      said({
        remarks: [
          {
            ...{ code: 'silence_inside', said: 'it is silent' },
            at: [inBar(3, { lasts: first }), inBar(11, { lasts: 9 })],
          },
        ],
      })
    const one = person()
    await one.hears(twice(2), { no: [1] })
    expect(await one.left(twice(3.9))).toEqual(['no@1', 'ask'])
    expect(await one.left(twice(4.1))).toEqual(['ask', 'ask'])
    const empty = (measured: number): Report =>
      said({
        problems: [
          {
            ...{ code: 'empty_section', said: 'nothing is heard', sections: ['verse'], measured },
            at: [inBar(3, { lasts: measured })],
          },
        ],
      })
    const { hears, left } = person()
    await hears(empty(4.4), { no: [1] })
    expect([await left(empty(4.6)), await left(empty(8.9))]).toEqual([['no@1'], ['ask']])
  })

  it('is none to another question on the same place', async () => {
    const both = (bass: number, air: number): Report =>
      said(
        { remarks: [{ code: 'lopsided', said: 'one band is far over', at: [inBar(3)] }] },
        { balance: [-9, bass, 2, 0, -3, -2, air] },
      )
    const { hears, left } = person()
    await hears(both(9, 8), { no: [1] })
    expect(await left(both(8, 7))).toEqual(['no@1'])
    // It has no more hiss than it had, and nobody asked them about that.
    expect(await left(both(7, 8))).toEqual(['ask'])
    // A yes to that is none to too much bass either.
    await hears(both(7, 8), { yes: [1] })
    expect(await left(both(8, 7))).toEqual(['no@1'])
    expect(await left(both(7, 8))).toEqual(['ask'])
  })

  it('is of each part that the question was of, and of no other one', async () => {
    const same = (...parts: readonly string[]): Report =>
      said({ remarks: [{ code: 'one_bar', said: 'the same bar', parts, at: [inBar(3)] }] })
    const one = person()
    await one.hears(same('pad', 'bass', 'keys'), { no: [1] })
    expect(await one.left(same('keys', 'pad'))).toEqual(['no@1'])
    expect(await one.left(same('pad', 'bass', 'keys', 'lead'))).toEqual(['ask'])
    // Where it is of some of them alone, those are the ones that it was of.
    const some = same('pad', 'bass')
    const [{ at, ...rest }] = some.remarks
    const first = {
      ...some,
      remarks: [{ ...rest, at: at?.map((its) => ({ ...its, parts: ['pad'] })) }],
    }
    const other = person()
    await other.hears(first, { no: [1] })
    expect([await other.left(same('pad')), await other.left(some)]).toEqual([['no@1'], ['ask']])
    // Of a wrong note it is of whoever plays one there.
    const notes = [wrongAt(3), wrongAt(3, { part: 'keys' }), wrongAt(11, { part: 'pad' })]
    const last = person()
    await last.hears(said(wrong(notes, [3, 11])), { no: [1] })
    expect(await last.left(said(wrong(notes.slice(0, 1), [3])))).toEqual(['no@1'])
    expect(await last.left(said(wrong(notes, [11, 3])))).toEqual(['ask', 'no@1'])
  })

  it('stays beside a yes to a note of another part in that very bar', async () => {
    // The verse is played twice. A report names one note of a bar, and that is another part's in each of the two.
    const [lead, bass] = (['lead', 'bass'] as const).map((part, index) =>
      wrongAt(3, { part, beat: index + 2, times: 2 }),
    )
    const its = (notes: readonly NoteReport[], ...at: readonly (readonly [number, number])[]) => {
      const { piece, remarks = [] } = wrong(notes, [])
      const times = at.map(([bar, beat]) => inBar(bar, { beat, lasts: 1 }))
      return said({ piece, remarks: remarks.map((each) => ({ ...each, at: times })) })
    }
    const { hears, left } = person()
    await hears(its([lead, bass], [19, 2], [3, 3]), { yes: [1], no: [2] })
    expect(await left(its([lead, bass], [19, 2], [3, 3]))).toEqual(['ask', 'no@1'])
    // Once the lead is mended the bass alone is left, which they said no to.
    expect(await left(its([bass], [3, 3], [19, 3]))).toEqual(['no@1', 'no@1'])
  })

  it('leaves a yes to another place of the same section as it is', async () => {
    const { hears, tell, left, heard } = person()
    const its = said({ remarks: [thirds([inBar(3), inBar(20)])] })
    await hears(its, { yes: [1] })
    // They answer one at a time, and the later answer is to the other place.
    await tell({ of: 'reel-of-harbour-at-six@1', no: [2] })
    expect(await left(its)).toEqual(['ask', 'no@1'])
    expect(await heard(its)).toEqual(['yes@1', 'no@1'])
    // Of a third place of that section nobody knows which of the two holds there.
    const three = said({ remarks: [thirds([inBar(3), inBar(20), inBar(6)])] })
    expect(await heard(three)).toEqual(['yes@1', 'no@1', 'ask'])
    await tell({ of: 'reel-of-harbour-at-six@1', no: [1] })
    expect(await left(its)).toEqual(['no@1', 'no@1'])
  })
})

describe('an answer to a blind reel', () => {
  const CLEAN: Omit<ReelTruth, 'number'> = { what: 'clean', at: inBar(25) }
  const SPOILT: Omit<ReelTruth, 'number'> = {
    ...{ what: 'spoilt', at: inBar(20), fault: 'turned_down', strength: 12, unit: 'dB' },
    said: '"lead" is turned down 12 dB',
  }
  const found = ({ code, said: words, at = [] }: Claim, time = 0): Omit<ReelTruth, 'number'> => ({
    ...{ what: 'found', at: at[time], said: words, code },
  })
  const REEL = 'reel-of-harbour-at-six@1'

  it('is one to what the report says at its place, once each place has one', async () => {
    const { hearsBlind, tell, left } = person()
    const keys = hidden([inBar(11)], { parts: ['keys', 'bass'], said: '"keys" is covered' })
    const its = said({ problems: [hidden([inBar(3)]), keys] })
    const [pad] = its.problems
    await hearsBlind(its, [SPOILT, found(pad), CLEAN, found(keys)], { yes: [1], no: [2] })
    // Whatever was left out by then would tell what the places are.
    expect(await left(its)).toEqual(['ask', 'ask'])
    await tell({ of: REEL, no: [3], yes: [4] })
    expect(await left(its)).toEqual(['no@1', 'ask'])
    // What each of them was is told by now, so what they say of one after that is no answer.
    await tell({ of: REEL, no: [4] })
    expect(await left(its)).toEqual(['no@1', 'ask'])
  })

  it('is of whom the report says it there', async () => {
    const notesOf = (...parts: readonly string[]): Report =>
      said(
        wrong(
          parts.map((part) => wrongAt(3, { part })),
          [3],
        ),
      )
    const one = person()
    const its = notesOf('pad', 'bass')
    await one.hearsBlind(its, [found(its.remarks[0]), SPOILT, CLEAN], { yes: [2], no: [1, 3] })
    expect(await one.left(notesOf('pad'))).toEqual(['no@1'])
    expect(await one.left(notesOf('bass'))).toEqual(['no@1'])
    expect(await one.left(notesOf('pad', 'keys'))).toEqual(['ask'])
    // Of two remarks by one code it is the one that has these words.
    const other = person()
    const low = said({ remarks: [thirds([inBar(3)], 'keys'), thirds([inBar(3)])] })
    await other.hearsBlind(low, [SPOILT, found(low.remarks[1]), CLEAN], { yes: [1], no: [2, 3] })
    expect(await other.left(low)).toEqual(['ask', 'no@1'])
  })

  it('is none to a note of one of several parts where nobody knows any more whose it was, and a yes is one to each', async () => {
    const its = said(wrong([wrongAt(3), wrongAt(5, { part: 'keys' })], [3, 5]))
    const reel = [SPOILT, found(its.remarks[0]), CLEAN]
    const one = person()
    await one.hearsBlind(its, reel, { yes: [1], no: [2, 3] })
    expect(await one.left(its)).toEqual(['no@1', 'ask'])
    await one.keptBefore()
    expect(await one.left(its)).toEqual(['ask', 'ask'])
    const other = person()
    await other.hears(its, { no: [1, 2] })
    await other.hearsBlind(its, reel, { yes: [1, 2], no: [3] })
    await other.keptBefore()
    expect(await other.left(its)).toEqual(['ask', 'no@1'])
  })

  it('is one to all that is wrong there, and so to every question on it', async () => {
    const silent = (bar: number, lasts: number): Remark => ({
      ...{ code: 'silence_inside', said: 'it is silent', at: [inBar(bar, { lasts })] },
    })
    const its = said({
      remarks: [
        { code: 'limited', said: 'its peaks are held down', at: [inBar(3)] },
        silent(17, 4),
      ],
    })
    const [limited, silence] = its.remarks
    const { hearsBlind, left } = person()
    await hearsBlind(its, [found(limited), found(silence), SPOILT, CLEAN], {
      yes: [3],
      no: [1, 2, 4],
    })
    // Asked about by its name they would be told how long it lasts.
    const now = said({ remarks: [limited, silent(17, 5), silent(9, 4)] })
    expect(await left(now)).toEqual(['no@1', 'no@1', 'else@1'])
  })

  it('is none to what nobody hears in a few seconds who is not told what to compare', async () => {
    const stops = { said: 'it stops', at: [inBar(32)] }
    const its = said({
      problems: [{ code: 'cut_ending', ...stops }],
      remarks: [
        again('verse', [inBar(17)]),
        { code: 'one_bar', said: 'the same bar', parts: ['bass'], at: [inBar(11)] },
        { code: 'sudden_end', ...stops },
        thirds([inBar(3)]),
      ],
    })
    const claims = [...its.problems, ...its.remarks]
    const { hears, hearsBlind, left } = person()
    await hearsBlind(its, [SPOILT, ...claims.map((claim) => found(claim))], {
      ...{ yes: [1], no: [2, 3, 4, 5, 6] },
    })
    expect(await left(its)).toEqual(['ask', 'ask', 'ask', 'ask', 'no@1'])
    // Asked by its name each is answered, and a yes in a blind one says as little of it.
    await hears(its, { no: [1, 2, 3, 4, 5] })
    await hearsBlind(its, [SPOILT, ...claims.map((claim) => found(claim))], {
      yes: [1, 2, 3, 4, 5, 6],
    })
    expect(await left(its)).toEqual(['no@2', 'no@2', 'no@2', 'no@2', 'ask'])
  })

  it.each<[string, boolean, ...JsonObject[]]>([
    ['heard it', true, { yes: [1], no: [2, 3, 4] }],
    ['did not', false, { no: [1, 2, 3, 4] }],
    ['could not tell', false, { unsure: [1], no: [2, 3, 4] }],
    ['heard it, and the clean one as well', true, { yes: [1, 3], no: [2, 4] }],
    ['heard something in the clean one alone', false, { yes: [3], no: [1, 2, 4] }],
    ['say so after the others', true, { no: [2, 3, 4] }, { yes: [1] }],
    ['say so before them', true, { yes: [1] }, { no: [2, 3, 4] }],
    ['say no at first and yes before the last', true, { no: [1, 2] }, { yes: [1] }, { no: [3, 4] }],
    ['say yes at first and no before the last', false, { yes: [1] }, { no: [1, 2, 3, 4] }],
    ['say so once it was told', false, { no: [1, 2, 3, 4] }, { yes: [1] }],
  ])(
    'is a no only where they heard what was spoilt in that reel: they %s',
    async (_, isOne, first, ...later) => {
      const its = said({ problems: [hidden([inBar(11)])], remarks: [thirds([inBar(3)])] })
      const places = [SPOILT, found(its.problems[0]), CLEAN, found(its.remarks[0])]
      const { hearsBlind, tell, left, keptWithoutReel } = person()
      await hearsBlind(its, places, first)
      for (const answers of later) await tell({ of: REEL, ...answers })
      expect(await left(its)).toEqual(Array(2).fill(isOne ? 'no@1' : 'ask'))
      // Kept before it was kept which reel that was, the first answer to each place counts.
      if (later.length > 0) return
      await keptWithoutReel()
      expect(await left(its)).toEqual(Array(2).fill(isOne ? 'no@1' : 'ask'))
    },
  )

  it('is of the band that stood out most there, and of no other one', async () => {
    const stands = (bass: number, air: number, bar = 3): Report =>
      said(
        { remarks: [{ code: 'lopsided', said: 'two bands are far over', at: [inBar(bar)] }] },
        { balance: [-9, bass, 2, 0, -3, -2, air] },
      )
    const its = stands(9, 8)
    const { hears, hearsBlind, left, keptBefore } = person()
    await hearsBlind(its, [SPOILT, found(its.remarks[0]), CLEAN], { yes: [1], no: [2, 3] })
    expect([await left(stands(8, 7)), await left(stands(7, 8))]).toEqual([['no@1'], ['ask']])
    // A yes there is one to that band as well, and an answer to a later reel takes the place of it.
    await hears(stands(7, 8), { no: [1] })
    await hearsBlind(its, [SPOILT, found(its.remarks[0]), CLEAN], { yes: [1, 2], no: [3] })
    expect([await left(stands(8, 7)), await left(stands(7, 8))]).toEqual([['ask'], ['no@2']])
    await hearsBlind(its, [SPOILT, found(its.remarks[0]), CLEAN], { yes: [1], no: [2, 3] })
    expect(await left(stands(8, 7))).toEqual(['no@4'])
    // Without a balance nobody knows which one it was, and what they said no to stays that.
    await keptBefore('whole')
    expect(await left(stands(7, 8))).toEqual(['no@4'])
  })

  it('takes back what they heard of that band in a reel of the same version before', async () => {
    const its = said(
      { remarks: [{ code: 'lopsided', said: 'its air is far over', at: [inBar(3)] }] },
      { balance: [0, 0, 0, 0, 0, 0, 12] },
    )
    const { hears, hearsBlind, left } = person()
    await hears(its, { yes: [1] })
    expect(await left(its)).toEqual(['ask'])
    await hearsBlind(its, [SPOILT, found(its.remarks[0])], { yes: [1], no: [2] }, false)
    expect(await left(its)).toEqual(['no@1'])
  })

  it('goes by what was spoilt in its own reel, and in no other one', async () => {
    const its = said({ remarks: [thirds([inBar(3)]), thirds([inBar(11)], 'keys')] })
    const [lead, keys] = its.remarks
    const { hearsBlind, left, keptWithoutReel } = person()
    await hearsBlind(its, [SPOILT, found(lead), CLEAN], { no: [1, 2, 3] })
    await hearsBlind(its, [SPOILT, found(keys), CLEAN], { yes: [1], no: [2, 3] })
    expect(await left(its)).toEqual(['ask', 'no@2'])
    // Before it was kept which reel an answer is to, all to one of that name are to one reel.
    await keptWithoutReel()
    expect(await left(its)).toEqual(['ask', 'no@2'])
  })

  it('is no no where nobody knows of anything that was spoilt', async () => {
    const its = said({ remarks: [thirds([inBar(3)])] })
    const { hearsBlind, left, keptWithoutReel } = person()
    await hearsBlind(its, [found(its.remarks[0]), CLEAN], { no: [1, 2] })
    expect(await left(its)).toEqual(['ask'])
    await keptWithoutReel()
    expect(await left(its)).toEqual(['ask'])
  })

  it('is a yes to whatever is wrong there, which has it asked about by its name', async () => {
    const its = said({ remarks: [thirds([inBar(3)])] })
    // That they heard something there holds whatever they heard of what was spoilt.
    for (const answers of [
      { yes: [1, 2], no: [3] },
      { yes: [2], no: [1, 3] },
    ]) {
      const { hears, hearsBlind, heard } = person()
      await hears(its, { no: [1] })
      await hearsBlind(its, [SPOILT, found(its.remarks[0]), CLEAN], answers)
      expect(await heard(its)).toEqual(['ask'])
    }
  })

  it('is none where the report has nothing in these words, but for what they name by its code', async () => {
    const its = said({ remarks: [thirds([inBar(3)], 'keys'), thirds([inBar(3), inBar(11)])] })
    // It was made once more for the reel, and said this in other words then.
    const other = { ...found(its.remarks[1], 1), said: 'the lead plays low' }
    const answers = { yes: [1], no: [2, 3] }
    const { hearsBlind, left } = person()
    await hearsBlind(its, [SPOILT, other, CLEAN], answers)
    expect(await left(its)).toEqual(['ask', 'ask', 'ask'])
    const { hearsBlind: hears, left: leftBy } = person()
    await hears(its, [SPOILT, other, CLEAN], { ...answers, fine: ['low_thirds: the lead'] })
    expect(await leftBy(its)).toEqual(['ask', 'else@1', 'no@1'])
  })
})

describe('a word that something is fine', () => {
  it('is of the part that it names, and of the section', async () => {
    const { hears, tell, left } = person()
    const its = said({ remarks: [thirds([inBar(3), inBar(11)]), thirds([inBar(3)], 'keys')] })
    await hears(its)
    await tell({ of: 'harbour-at-six@1', fine: ['low_thirds: the lead in the chorus'] })
    expect(await left(its)).toEqual(['else@1', 'no@1', 'ask'])
    await tell({ of: 'harbour-at-six@1', fine: ['low_thirds: the keys'] })
    expect(await left(its)).toEqual(['else@1', 'no@1', 'no@1'])
  })

  it('is of a section alone where the thing is of nobody', async () => {
    const { hears, tell, left } = person()
    const stop = (bar: number): Remark => ({
      code: 'sudden_end',
      said: 'it stops',
      at: [inBar(bar)],
    })
    await hears(said({ remarks: [stop(32)] }))
    await tell({ of: 'harbour-at-six@1', fine: ['sudden_end: the bridge'] })
    expect(await left(said({ remarks: [stop(32)] }))).toEqual(['no@1'])
    expect(await left(said({ remarks: [stop(24)] }))).toEqual(['else@1'])
  })

  it('is of everybody that the report said it of where it is the code alone, and of nobody else', async () => {
    const { hears, tell, left } = person()
    const far = (who: string): Problem => ({
      ...{ code: 'far_part', said: `"${who}" is far away`, parts: [who], at: [inBar(3)] },
    })
    await hears(
      said({ problems: [hidden([inBar(3)]), far('keys')], remarks: [thirds([inBar(3)]), TOUCH] }),
    )
    await tell({ of: 'harbour-at-six@1', fine: ['low_thirds', 'one_touch', 'far_part'] })
    const now = said({
      problems: [far('keys'), far('pad')],
      remarks: [thirds([inBar(27)]), thirds([inBar(3)], 'keys'), TOUCH],
    })
    expect(await left(now)).toEqual(['no@1', 'ask', 'else@1', 'ask', 'no@1'])
  })

  it('is of every section that the report said it of then where it is the code alone, and of no other one', async () => {
    const { hears, tell, left } = person()
    const muddy = (at: readonly Moment[], sections: readonly string[]): Remark => ({
      ...{ code: 'muddy_pedal', said: '"keys" keeps its pedal down', parts: ['keys'] },
      ...{ sections, at },
    })
    const stop = (bar: number): Remark => ({
      ...{ code: 'sudden_end', said: 'it stops', at: [inBar(bar)] },
    })
    const far = (bar: number): Problem => ({
      ...{ code: 'far_part', said: '"keys" is far away', parts: ['keys'], at: [inBar(bar)] },
    })
    await hears(
      said({
        problems: [far(3)],
        remarks: [
          ...[thirds([inBar(3), inBar(19)]), stop(32)],
          // A pedal that is kept down has a remark for each way in which it is.
          ...[muddy([inBar(3)], ['verse']), muddy([inBar(11)], ['chorus'])],
        ],
      }),
    )
    await tell({
      of: 'harbour-at-six@1',
      fine: ['far_part', 'low_thirds', 'sudden_end', 'muddy_pedal'],
    })
    const now = said({
      problems: [far(5), far(11)],
      remarks: [
        ...[thirds([inBar(7), inBar(27)]), stop(32), stop(24)],
        muddy([inBar(5), inBar(13), inBar(27)], ['verse', 'chorus', 'bridge']),
      ],
    })
    expect(await left(now)).toEqual([
      ...['no@1', 'else@1'],
      ...['no@1', 'else@1', 'no@1', 'else@1'],
      ...['no@1', 'no@1', 'else@1'],
    ])
  })

  it('is of a section that has no time where the report names that, and of any where nobody knows', async () => {
    const three = [inBar(3), inBar(5), inBar(7)]
    const afterFine = async (then: Remark): Promise<string[]> => {
      const { hears, tell, left } = person()
      await hears(said({ remarks: [then] }))
      await tell({ of: 'harbour-at-six@1', fine: ['low_thirds'] })
      return left(said({ remarks: [thirds([inBar(3), inBar(11), inBar(27)])] }))
    }
    const named = { ...thirds(three), sections: ['verse', 'chorus'] }
    expect(await afterFine(named)).toEqual(['no@1', 'no@1', 'else@1'])
    // A report that was kept before it named them has room for three times, so there can be more.
    expect(await afterFine(thirds(three))).toEqual(['no@1', 'no@1', 'no@1'])
    expect(await afterFine(thirds(three.slice(1)))).toEqual(['no@1', 'else@1', 'else@1'])
  })

  it('is of the sections of each part by itself where the report says it of two', async () => {
    const { hears, tell, left } = person()
    await hears(said({ remarks: [thirds([inBar(3)]), thirds([inBar(11)], 'pad')] }))
    await tell({ of: 'harbour-at-six@1', fine: ['low_thirds'] })
    const both = [inBar(3), inBar(11)]
    expect(await left(said({ remarks: [thirds(both), thirds(both, 'pad')] }))).toEqual([
      ...['no@1', 'else@1'],
      ...['else@1', 'no@1'],
    ])
  })

  it('is taken back by a code alone in the sections that the report said it of then', async () => {
    const { hears, tell, left } = person()
    await hears(said({ remarks: [thirds([inBar(3), inBar(27)])] }))
    await tell({ of: 'harbour-at-six@1', fine: ['low_thirds'] })
    await hears(said({ remarks: [thirds([inBar(3)])] }))
    await tell({ of: 'harbour-at-six@2', wrong: ['low_thirds'] })
    const now = said({ remarks: [thirds([inBar(5), inBar(27)])] })
    expect(await left(now)).toEqual(['ask', 'no@1'])
  })

  it('is of a part that is covered, whatever covers it by now', async () => {
    const { hears, tell, left } = person()
    const by = (cover: string, measured: number): Report =>
      said({ problems: [hidden([inBar(3)], { parts: ['pad', cover], measured })] })
    await hears(by('bass', 0.06))
    await tell({ of: 'harbour-at-six@1', fine: ['hidden_part: the pad'] })
    expect(await left(by('keys', 0.06))).toEqual(['no@1'])
    expect(await left(by('keys', 0.02))).toEqual(['ask'])
  })

  it('has to be of every part that a remark is of', async () => {
    const { hears, tell, left } = person()
    const its = said({ remarks: [TOUCH] })
    await hears(said({ remarks: [{ ...TOUCH, parts: ['lead'] }] }))
    await tell({ of: 'harbour-at-six@1', fine: ['one_touch'] })
    expect(await left(its)).toEqual(['ask'])
    await hears(
      said({ remarks: [{ ...TOUCH, said: '"keys" strikes all alike', parts: ['keys'] }] }),
    )
    await tell({ of: 'harbour-at-six@2', fine: ['one_touch'] })
    // Each has one, and the later of the two is told.
    expect(await left(its)).toEqual(['no@2'])
  })

  it('is of chords that keep no figure over a machine, however seldom one comes back by now', async () => {
    const { hears, tell, left } = person()
    const loose = (back: string, ...parts: readonly string[]): Report =>
      said({ remarks: [{ code: 'no_figure', said: `their best rhythm comes ${back}`, parts }] })
    await hears(loose('in 3 of 8 bars', 'keys'))
    await tell({ of: 'harbour-at-six@1', fine: ['no_figure'] })
    expect(await left(loose('in 3 of 8 bars', 'keys'))).toEqual(['no@1'])
    expect(await left(loose('once in 16 bars', 'keys'))).toEqual(['no@1'])
    // They heard no other part stray.
    expect(await left(loose('in 3 of 8 bars', 'keys', 'pad'))).toEqual(['ask'])
  })

  it('is one to another place where it is that for one of the parts', async () => {
    const { hears, tell, left } = person()
    const its = said({
      remarks: [
        {
          ...{ code: 'low_thirds', said: '"lead" and "keys" play thirds under B flat 2' },
          ...{ parts: ['lead', 'keys'], at: [inBar(3), inBar(11)] },
        },
      ],
    })
    await hears(its)
    const fine = ['low_thirds: the lead in the verse', 'low_thirds: the keys in the chorus']
    await tell({ of: 'harbour-at-six@1', fine })
    expect(await left(its)).toEqual(['else@1', 'else@1'])
  })

  it('is of the sections that a problem was in, and elsewhere of another one', async () => {
    const { hears, tell, left } = person()
    // A report has room for three moments, and names every section.
    await hears(said({ problems: [hidden([inBar(3)], { sections: ['verse', 'chorus'] })] }))
    await tell({ of: 'harbour-at-six@1', fine: ['hidden_part'] })
    const now = said({ problems: [hidden([inBar(3), inBar(11), inBar(27)])] })
    expect(await left(now)).toEqual(['no@1', 'no@1', 'else@1'])
  })

  it('is of each section that the report said comes again too often', async () => {
    const its = said({ remarks: [again('verse', [inBar(17)]), again('chorus', [inBar(9)])] })
    const now = said({ remarks: [...its.remarks, again('bridge', [inBar(25)])] })
    const { hears, tell, left } = person()
    await hears(its)
    await tell({ of: 'harbour-at-six@1', fine: ['same_again'] })
    expect(await left(now)).toEqual(['no@1', 'no@1', 'ask'])

    // To a place it is one to that section, and asks about the others last, however often they are played by now.
    const other = person()
    await other.hears(its, { no: [1] })
    expect(await other.left(now)).toEqual(['no@1', 'else@1', 'else@1'])
    const sections = [...SECTIONS, ...Array.from({ length: 6 }, () => SECTIONS[3])]
    const often = { ...now, piece: { ...PIECE, sections, parts: PARTS.map(part) } }
    expect(await other.left(often)).toEqual(['no@1', 'else@1', 'else@1'])
  })

  it('has to be of all of it where it is asked about as a whole', async () => {
    const { hears, tell, left } = person()
    const its = said({ remarks: [DARK] })
    await hears(its)
    await tell({ of: 'harbour-at-six@1', fine: ['dark: the chorus', 'dark: the bass'] })
    expect(await left(its)).toEqual(['ask'])
    await tell({ of: 'harbour-at-six@1', fine: ['dark'] })
    expect(await left(its)).toEqual(['no@1'])
  })

  it('goes with a complaint, which is of everybody where neither that nor the report names anybody', async () => {
    const { hears, tell, left } = person()
    const its = said({ remarks: [thirds([inBar(3)]), DARK] })
    await hears(its, { no: [1] })
    await tell({ of: 'harbour-at-six@1', fine: ['dark'] })
    expect(await left(its)).toEqual(['no@1', 'no@1'])
    // The report of the next one says none of it, and they hear both.
    await hears(said({}))
    await tell({ of: 'harbour-at-six@2', wrong: ['low_thirds', 'dark: the bass'] })
    expect(await left(its)).toEqual(['ask', 'ask'])
    // A code alone is of whom the report says it by then, and leaves the no to another part.
    const other = person()
    await other.hears(its, { no: [1] })
    await other.hears(said({ remarks: [thirds([inBar(3)], 'keys')] }))
    await other.tell({ of: 'harbour-at-six@2', wrong: ['low_thirds'] })
    expect(await other.left(said({ remarks: [thirds([inBar(3)])] }))).toEqual(['no@1'])
  })

  it('goes with a complaint of one section where it is asked about as a whole', async () => {
    const { hears, tell, left } = person()
    const its = said({ remarks: [DARK] })
    await hears(its)
    await tell({ of: 'harbour-at-six@1', fine: ['dark'] })
    await hears(its)
    await tell({ of: 'harbour-at-six@2', wrong: ['dark: the chorus'] })
    expect(await left(its)).toEqual(['ask'])
  })

  it('is of the part and of the section that it names where they had called all of it wrong before', async () => {
    const of = 'harbour-at-six@1'
    const its = said({ remarks: [thirds([inBar(3), inBar(11)]), thirds([inBar(3)], 'keys')] })
    const { hears, tell, left } = person()
    await hears(its)
    await tell({ of, wrong: ['low_thirds'] })
    await tell({ of, fine: ['low_thirds: keys'] })
    expect(await left(its)).toEqual(['ask', 'ask', 'no@1'])
    await tell({ of, fine: ['low_thirds: the chorus'] })
    expect(await left(its)).toEqual(['ask', 'no@1', 'no@1'])
    await tell({ of, wrong: ['low_thirds: keys'] })
    expect(await left(its)).toEqual(['ask', 'no@1', 'ask'])
  })

  it('stays when they complain of another part, or of another section', async () => {
    const { hears, tell, left } = person()
    const its = said({ remarks: [thirds([inBar(3)])] })
    await hears(its, { no: [1] })
    await tell({ of: 'harbour-at-six@1', wrong: ['low_thirds: the keys'] })
    await tell({ of: 'harbour-at-six@1', wrong: ['low_thirds: the lead in the bridge'] })
    expect(await left(its)).toEqual(['no@1'])
  })
})

describe('what a no is not to', () => {
  it('is a problem that the report only came near to when they said it', async () => {
    const { hears, left } = person()
    await hears(said({ close: [nearly([inBar(3)])] }), { no: [1] })
    expect(await left(said({ close: [nearly([inBar(3)])] }))).toEqual(['no@1'])
    expect(await left(said({ problems: [hidden([inBar(3)])] }))).toEqual(['ask'])

    // The other way round it is less than what they said no to.
    await hears(said({ problems: [hidden([inBar(3)])] }), { no: [1] })
    expect(await left(said({ close: [nearly([inBar(3)])] }))).toEqual(['no@2'])
  })

  it('is that problem in their own words either', async () => {
    const { hears, tell, left } = person()
    await hears(said({ close: [nearly([inBar(3)])] }))
    await tell({ of: 'harbour-at-six@1', fine: ['hidden_part: the pad'] })
    expect(await left(said({ close: [nearly([inBar(3)])] }))).toEqual(['no@1'])
    expect(await left(said({ problems: [hidden([inBar(3)])] }))).toEqual(['ask'])
  })

  it('is a note that the report did not have then, also one beside those that it had', async () => {
    const { hears, left } = person()
    const stays = [wrongAt(3), wrongAt(3, { beat: 4 }), wrongAt(11)]
    await hears(said(wrong(stays, [3, 11])), { no: [1, 2] })
    expect(await left(said(wrong(stays, [3, 11])))).toEqual(['no@1', 'no@1'])
    for (const other of [{ note: 'G#4' }, { beat: 3 }, { over: 'C6' }]) {
      // A report keeps one time of each bar, which is that of its longest.
      const now = said(wrong([...stays, wrongAt(3, other)], [3, 11]))
      expect([other, await left(now)]).toEqual([other, ['ask', 'no@1']])
    }
    // One in another bar is asked about there, and so is the same one in another section.
    expect(await left(said(wrong([...stays, wrongAt(5)], [5, 3, 11])))).toEqual([
      ...['ask', 'no@1', 'no@1'],
    ])
    expect(await left(said(wrong([...stays, wrongAt(27)], [27, 3, 11])))).toEqual([
      ...['ask', 'no@1', 'no@1'],
    ])
  })

  it('is a note of another one of the parts that have one', async () => {
    const { hears, tell, left } = person()
    const its = said(wrong([wrongAt(3), wrongAt(5, { part: 'keys' })], [3, 5]))
    await hears(its)
    await tell({ of: 'harbour-at-six@1', fine: ['wrong_notes: the lead'] })
    expect(await left(its)).toEqual(['no@1', 'ask'])
  })

  it('is a note of another part that came beside theirs, and it stays one to theirs', async () => {
    const both = [wrongAt(3), wrongAt(3, { part: 'keys', beat: 4 })]
    // The time of a bar is that of its longest note. Where that is theirs they would be asked the same word for word.
    const [atTheirs, atOther] = [2, 4].map((beat) => said(wrong(both, [3], beat)))
    const { hears, left, denied } = person()
    await hears(said(wrong([wrongAt(3)], [3])), { no: [1] })
    expect([await left(atTheirs), await denied(atTheirs)]).toEqual([['no@1'], [undefined]])
    expect([await left(atOther), await denied(atOther)]).toEqual([['ask'], [undefined]])
    // With a no to that as well it is all of it.
    await hears(atOther, { no: [1] })
    expect([await left(atOther), await denied(atOther)]).toEqual([['no@2'], ['harbour-at-six@2']])
    expect([await left(atTheirs), await denied(atTheirs)]).toEqual([['no@1'], ['harbour-at-six@1']])
  })

  it('is one more note where a report has no time of any', async () => {
    const { hears, tell, left } = person()
    const untimed = (...bars: readonly number[]): Report => {
      const its = wrong(
        bars.map((bar) => wrongAt(bar)),
        [],
      )
      return said({ ...its, remarks: its.remarks?.map(({ at: _, ...each }) => each) })
    }
    await hears(untimed(3, 11))
    await tell({ of: 'harbour-at-six@1', fine: ['wrong_notes'] })
    expect(await left(untimed(3))).toEqual(['no@1'])
    expect(await left(untimed(3, 5))).toEqual(['ask'])
  })

  it('is a note of another part in that very place', async () => {
    const { hears, left } = person()
    await hears(said(wrong([wrongAt(3)], [3])), { no: [1] })
    expect(await left(said(wrong([wrongAt(3, { part: 'keys' })], [3])))).toEqual(['ask'])
  })

  // Each is as far off as they said no to, then over 3 dB less far, then up to 3 dB further, and then more than that.
  const problem = (code: Problem['code'], more: Partial<Problem>): Report =>
    said({ problems: [{ ...{ code, said: 'so far off', at: [inBar(3)] }, ...more }] })
  const remark = (
    code: Remark['code'],
    {
      limited = 1,
      overLoudness = 12,
      late = -20,
      deep,
      ...whole
    }: Partial<WholeReport> & {
      readonly limited?: number
      readonly overLoudness?: number
      /** How loud its rooms still are half a second later. */
      readonly late?: number
      /** How deep the hole is in the section of that time, which is the first. In the others it is 2 dB. */
      readonly deep?: number
    } = {},
  ): Report =>
    said(
      {
        remarks: [{ code, said: 'so far off', ...(code !== 'dark' && { at: [inBar(3)] }) }],
        piece: {
          ...{ ...PIECE, parts: PARTS.map(part), limited, overLoudness },
          rooms: { all: late + 8, late, space: 'hall', part: 'pad' },
          sections: SECTIONS.map((section, index) => ({
            ...section,
            ...(deep && {
              hole: { deep: index === 0 ? deep : 2, bar: 2, beat: 4.5 },
            }),
          })),
        },
      },
      whole,
    )
  const pad = { parts: ['pad'] }
  const low = { parts: ['pad', 'bass'], wanted: -3 }
  const EVEN = [-9, 7, 2, 0, -3, -13, -20]
  const balance = (band: number, db: number): Partial<WholeReport> => ({
    balance: EVEN.map((each, index) => (index === band ? db : each)),
  })
  /** The verse so many times in a row, and nothing else. */
  const verses = (count: number): Report => {
    const [verse] = SECTIONS
    const sections = Array.from({ length: count }, (_, n) => ({ ...verse, bar: n * 8 + 1 }))
    return said({
      remarks: [again('verse', [inBar(3)])],
      piece: { ...PIECE, sections, parts: PARTS.map(part) },
    })
  }
  const silent = (code: 'silence_before' | 'silence_inside', ...lasts: readonly number[]): Report =>
    said({
      piece: undefined,
      remarks: [
        { code, said: 'it is silent', at: lasts.map((each) => ({ seconds: 9, lasts: each })) },
      ],
    })
  type Further = [code: string, was: Report, less: Report, no: Report, further: Report]
  /** What is told with how many places it is heard in: in three, then in one, in five and in six. */
  const inPlaces = (code: Problem['code'], ...parts: readonly string[]): Further => {
    const places = (measured: number): Report => problem(code, { parts, measured, wanted: 0 })
    return [`${code}, by its places`, places(3), places(1), places(5), places(6)]
  }
  it.each<Further>([
    [
      'silent_part',
      problem('silent_part', { ...pad, measured: -45, wanted: -35 }),
      problem('silent_part', { ...pad, measured: -36, wanted: -35 }),
      problem('silent_part', { ...pad, measured: -48, wanted: -35 }),
      problem('silent_part', { ...pad, measured: -48.1, wanted: -35 }),
    ],
    [
      'silent_part that makes no sound any more',
      problem('silent_part', { ...pad, measured: -60, wanted: -35 }),
      problem('silent_part', { ...pad, measured: -40, wanted: -35 }),
      problem('silent_part', { ...pad, measured: -60, wanted: -35 }),
      problem('silent_part', pad),
    ],
    [
      'far_part',
      problem('far_part', { ...pad, measured: -20, wanted: -15 }),
      problem('far_part', { ...pad, measured: -16, wanted: -15 }),
      problem('far_part', { ...pad, measured: -23, wanted: -15 }),
      problem('far_part', { ...pad, measured: -23.1, wanted: -15 }),
    ],
    [
      'crowded_low_end',
      problem('crowded_low_end', { ...low, measured: 2 }),
      problem('crowded_low_end', { ...low, measured: -2 }),
      problem('crowded_low_end', { ...low, measured: 5 }),
      problem('crowded_low_end', { ...low, measured: 5.1 }),
    ],
    [
      'loudness_missed',
      problem('loudness_missed', { measured: -20, wanted: -14 }),
      problem('loudness_missed', { measured: -16, wanted: -14 }),
      problem('loudness_missed', { measured: -23, wanted: -14 }),
      problem('loudness_missed', { measured: -23.1, wanted: -14 }),
    ],
    [
      'hidden_part',
      problem('hidden_part', { ...pad, measured: 0.02, wanted: 0.08 }),
      problem('hidden_part', { ...pad, measured: 0.06, wanted: 0.08 }),
      problem('hidden_part', { ...pad, measured: 0.0101, wanted: 0.08 }),
      problem('hidden_part', { ...pad, measured: 0.0099, wanted: 0.08 }),
    ],
    [
      'clipped',
      problem('clipped', { measured: 50, wanted: 0 }),
      problem('clipped', { measured: 20, wanted: 0 }),
      problem('clipped', { measured: 99, wanted: 0 }),
      problem('clipped', { measured: 100, wanted: 0 }),
    ],
    [
      'cut_ending',
      problem('cut_ending', { measured: 20 }),
      problem('cut_ending', { measured: 24 }),
      problem('cut_ending', { measured: 17 }),
      problem('cut_ending', { measured: 16.9 }),
    ],
    inPlaces('clash', 'keys', 'lead'),
    inPlaces('clash_in_part', 'keys'),
    inPlaces('overtone_clash', 'bass', 'pad'),
    inPlaces('tone_outside', 'lead'),
    [
      'out_of_tune, to either side',
      problem('out_of_tune', { ...pad, measured: -20, wanted: 0 }),
      problem('out_of_tune', { ...pad, measured: 9, wanted: 0 }),
      problem('out_of_tune', { ...pad, measured: 39, wanted: 0 }),
      problem('out_of_tune', { ...pad, measured: -40, wanted: 0 }),
    ],
    [
      'chord_rings_on',
      problem('chord_rings_on', { ...pad, measured: 5, wanted: 0 }),
      problem('chord_rings_on', { ...pad, measured: 1, wanted: 0 }),
      problem('chord_rings_on', { ...pad, measured: 8, wanted: 0 }),
      problem('chord_rings_on', { ...pad, measured: 8.1, wanted: 0 }),
    ],
    [
      'gone_in_mono',
      problem('gone_in_mono', { ...pad, measured: 10, wanted: 6 }),
      problem('gone_in_mono', { ...pad, measured: 6, wanted: 6 }),
      problem('gone_in_mono', { ...pad, measured: 13, wanted: 6 }),
      problem('gone_in_mono', { ...pad, measured: 13.1, wanted: 6 }),
    ],
    [
      'one_sided',
      problem('one_sided', { measured: 10, wanted: 6 }),
      problem('one_sided', { measured: 6, wanted: 6 }),
      problem('one_sided', { measured: 13, wanted: 6 }),
      problem('one_sided', { measured: 13.1, wanted: 6 }),
    ],
    [
      'limited',
      remark('limited', { limited: 8 }),
      remark('limited', { limited: 4 }),
      remark('limited', { limited: 11 }),
      remark('limited', { limited: 11.1 }),
    ],
    [
      'too_peaky',
      remark('too_peaky', { overLoudness: 18 }),
      remark('too_peaky', { overLoudness: 14 }),
      remark('too_peaky', { overLoudness: 21 }),
      remark('too_peaky', { overLoudness: 21.1 }),
    ],
    [
      'lopsided',
      remark('lopsided', balance(1, 7)),
      remark('lopsided', balance(1, 3)),
      remark('lopsided', balance(1, 10)),
      remark('lopsided', balance(1, 10.1)),
    ],
    [
      'narrow',
      remark('narrow', { width: -20 }),
      remark('narrow', { width: -16 }),
      remark('narrow', { width: -23 }),
      remark('narrow', { width: -23.1 }),
    ],
    [
      'narrow with no sides any more',
      remark('narrow', { width: -20 }),
      remark('narrow', { width: -10 }),
      remark('narrow', { width: -20 }),
      remark('narrow', { width: null }),
    ],
    [
      'dark',
      remark('dark', balance(5, -13)),
      remark('dark', balance(5, -9)),
      remark('dark', balance(5, -16)),
      remark('dark', balance(5, -16.1)),
    ],
    [
      'wet',
      remark('wet', { late: -20 }),
      remark('wet', { late: -24 }),
      remark('wet', { late: -17 }),
      remark('wet', { late: -16.9 }),
    ],
    [
      'over_full_scale',
      remark('over_full_scale', { peak: 4 }),
      remark('over_full_scale', { peak: 0.5 }),
      remark('over_full_scale', { peak: 7 }),
      remark('over_full_scale', { peak: 7.1 }),
    ],
    [
      'hollow',
      remark('hollow', { deep: 14 }),
      remark('hollow', { deep: 10 }),
      remark('hollow', { deep: 17 }),
      remark('hollow', { deep: 17.1 }),
    ],
    ['same_again', verses(6), verses(3), verses(11), verses(12)],
    [
      'silence_before',
      silent('silence_before', 4),
      silent('silence_before', 1.5),
      silent('silence_before', 7.9),
      silent('silence_before', 8.1),
    ],
    [
      'silence_inside, by the longest of those that they heard',
      silent('silence_inside', 4, 2),
      silent('silence_inside', 0.9),
      silent('silence_inside', 7.9),
      silent('silence_inside', 8.1),
    ],
  ])(
    'is something further off than it was, and a yes is none to what is as much nearer: %s',
    async (_, was, less, no, further) => {
      const [{ code }] = claimsIn(was)
      const answered = async (list: 'fine' | 'wrong'): Promise<string[]> => {
        const { hears, tell, heard } = person()
        await hears(was)
        await tell({ of: 'harbour-at-six@1', [list]: [code] })
        return [...(await heard(less)), ...(await heard(no)), ...(await heard(further))]
      }
      expect(await answered('fine')).toEqual(['no@1', 'no@1', 'ask'])
      expect(await answered('wrong')).toEqual(['ask', 'yes@1', 'yes@1'])
    },
  )

  it('is a longer silence by how long that very one was, whatever another one lasts', async () => {
    const both = (before: number): Report => {
      const [first, inside] = [silent('silence_before', before), silent('silence_inside', 6)]
      return { ...first, remarks: [...first.remarks, ...inside.remarks] }
    }
    const { hears, tell, left } = person()
    await hears(both(1.5))
    await tell({ of: 'harbour-at-six@1', fine: ['silence_before'] })
    expect([await left(both(2.5)), await left(both(5))]).toEqual([
      ...[
        ['no@1', 'ask'],
        ['ask', 'ask'],
      ],
    ])
  })

  it('is a section that is silent for twice as long, for whoever said that it is fine', async () => {
    const { hears, tell, left } = person()
    const empty = (measured: number, more: Partial<Problem> = {}): Report =>
      problem('empty_section', { sections: ['verse'], measured, wanted: 0, ...more })
    await hears(empty(4))
    await tell({ of: 'harbour-at-six@1', fine: ['empty_section'] })
    expect([await left(empty(1.9)), await left(empty(7.9)), await left(empty(8.1))]).toEqual([
      ...[['no@1'], ['no@1'], ['ask']],
    ])
    // Nobody asked them about another one.
    const bridge = { sections: ['bridge'], at: [inBar(27)] }
    expect(await left(empty(4, bridge))).toEqual(['ask'])
  })

  it('is another band that stands out, which nobody asked them about', async () => {
    const { hears, tell, left } = person()
    await hears(remark('lopsided', balance(1, 9)))
    await tell({ of: 'harbour-at-six@1', fine: ['lopsided'] })
    // It has as much too much hiss now as it had too much bass.
    expect(await left(remark('lopsided', { balance: [-9, 2, 2, 0, -3, -2, 9] }))).toEqual(['ask'])
    // Another one had no hiss at all.
    const other = person()
    await other.hears(remark('lopsided', { balance: [-9, 9, 2, 0, -3, -2, null] }))
    await other.tell({ of: 'harbour-at-six@1', fine: ['lopsided'] })
    expect(await other.left(remark('lopsided', { balance: [-9, 2, 2, 0, -3, -2, 9] }))).toEqual([
      'ask',
    ])
  })

  /** The same report beside three recordings with an even mix, but for so much bass. */
  const beside = (its: Report, bass = 0): Report =>
    besideProfile(its, {
      title: 'quiet records',
      tracks: [60, 70, 80].map((seconds) =>
        trackOf({ ...its.whole, seconds, balance: [0, bass, 0, 0, 0, 0, 0] }),
      ),
    })
  /** What stands out of all it plays: so much in its sub and so much in its air. */
  const both = (sub: number, air: number): Report =>
    remark('lopsided', { balance: [sub, 0, 0, 0, 0, 0, air] })

  it('is a band that was nearly as high then, which nobody told them of', async () => {
    const { hears, tell, left, keptBefore } = person()
    const over = (lowMids: number, mids: number): Report =>
      remark('lopsided', { balance: [-9, 2, lowMids, mids, -3, -13, -20] })
    await hears(over(5.9, 7))
    await tell({ of: 'harbour-at-six@1', fine: ['lopsided'] })
    const now = async (): Promise<(string | number)[][]> =>
      Promise.all([6.5, 7.5, 8.8, 9].map(async (db) => [db, ...(await left(over(db, 0)))]))
    expect(await now()).toEqual([
      [6.5, 'ask'],
      [7.5, 'ask'],
      [8.8, 'ask'],
      [9, 'ask'],
    ])
    // Of what was kept before it said which bands stood out, each goes by how high it was.
    await keptBefore('bands')
    expect(await now()).toEqual([
      [6.5, 'no@1'],
      [7.5, 'no@1'],
      [8.8, 'no@1'],
      [9, 'ask'],
    ])
  })

  it('is another band beside recordings, though a third one is the strongest over an even mix', async () => {
    const { hears, tell, left } = person()
    const its = (highs: number, air: number): Report =>
      beside(remark('lopsided', { balance: [0, 5, 0, 0, 0, highs, air] }), 5)
    await hears(its(4.5, 1))
    await tell({ of: 'harbour-at-six@1', fine: ['lopsided'] })
    // It rose by no more than what they said no to can rise.
    expect([await left(its(4.5, 1)), await left(its(0, 3.9))]).toEqual([['no@1'], ['ask']])
  })

  it.each([
    ['an even mix', (its: Report) => its],
    ['recordings', beside],
  ])('is the band that a place was not asked about, beside %s', async (_, lay) => {
    const { hears, tell, left, denied } = person()
    await hears(lay(both(14, 12)), { no: [1] })
    expect(await left(lay(both(14, 12)))).toEqual(['no@1'])
    expect(await denied(lay(both(14, 12)))).toEqual([undefined])
    // With the sub in its place it is the air that is asked about.
    expect(await left(lay(both(0, 12)))).toEqual(['ask'])
    // In words it is on both, wherever the air is heard: the report said nothing of that.
    await tell({ of: 'harbour-at-six@1', fine: ['lopsided'] })
    expect(await denied(lay(both(14, 12)))).toEqual(['harbour-at-six@1'])
    const { remarks, ...air } = both(0, 12)
    const elsewhere = { ...air, remarks: remarks.map((each) => ({ ...each, at: [inBar(27)] })) }
    expect(await left(lay(elsewhere))).toEqual(['no@1'])
  })

  it('is told of a band with the times that it is fine at, where the report tells of several', async () => {
    const at = [inBar(3), inBar(11)]
    const its = (air: number): Report => {
      const { remarks, ...rest } = both(14, air)
      const more = { at, sections: ['verse', 'chorus', 'bridge'] }
      return { ...rest, remarks: remarks.map((each) => ({ ...each, ...more })) }
    }
    const { hears, tell, fineBands } = person()
    await hears(its(12), { no: [1] })
    const of = 'harbour-at-six@1'
    const inVerse = { band: 'sub', of, at: { ...at[0], parts: ['sub'] } }
    expect(await fineBands(its(12))).toEqual([inVerse])
    // Where it tells of one alone, its times say all there is to say.
    expect(await fineBands(its(0))).toEqual([])
    // The bridge has no time that could be told.
    await tell({ of, fine: ['lopsided: in the bridge'] })
    expect(await fineBands(its(12))).toEqual([inVerse])
    await tell({ of, fine: ['lopsided: in the chorus'] })
    const inChorus = { band: 'air', of, at: { ...at[1], parts: ['air'] } }
    expect(await fineBands(its(12))).toEqual([{ band: 'sub', of }, inChorus])
  })

  it('is a section in which a band stands out since, though it is the same one', async () => {
    const its = (...bars: readonly number[]): Report => {
      const { remarks, ...rest } = remark('lopsided', balance(1, 9))
      const at = bars.map((bar) => inBar(bar))
      const sections = at.flatMap(({ section }) => section ?? [])
      return { ...rest, remarks: remarks.map((each) => ({ ...each, at, sections })) }
    }
    const { hears, tell, left, denied } = person()
    await hears(its(3, 11))
    await tell({ of: 'harbour-at-six@1', fine: ['lopsided'] })
    expect([await left(its(3, 11)), await denied(its(3, 11))]).toEqual([
      ...[['no@1', 'no@1'], ['harbour-at-six@1']],
    ])
    const now = its(3, 11, 27)
    expect([await left(now), await denied(now)]).toEqual([
      ...[['no@1', 'no@1', 'else@1'], [undefined]],
    ])
  })

  it('is each band that lies further out than it did, by its own figure of then', async () => {
    const { hears, tell, left, denied } = person()
    await hears(both(9, 7))
    await tell({ of: 'harbour-at-six@1', fine: ['lopsided'] })
    const now = async (sub: number, air: number): Promise<(string | undefined)[]> => [
      ...(await left(both(sub, air))),
      ...(await denied(both(sub, air))),
    ]
    expect(await now(12, 10)).toEqual(['no@1', 'harbour-at-six@1'])
    expect(await now(12.1, 7)).toEqual(['ask', undefined])
    expect(await now(9, 10.1)).toEqual(['ask', undefined])
    // The sub is asked about here, and is no further out. The air is.
    expect(await now(10.5, 10.1)).toEqual(['no@1', undefined])
  })

  it('goes by the figure of the same two parts where one of them is in the way of several', async () => {
    const { hears, left } = person()
    const both = (ofBass: number, ofLead: number): Report =>
      said({
        problems: [['bass', ofBass] as const, ['lead', ofLead] as const].map(
          ([other, measured]) => ({
            ...{ code: 'crowded_low_end', said: 'as strong', parts: ['pad', other] },
            ...{ at: [inBar(3)], measured, wanted: -3 },
          }),
        ),
      })
    await hears(both(5, 0), { no: [1, 2] })
    expect(await left(both(5, 5))).toEqual(['no@1', 'ask'])
  })

  it('goes by the figure of that very problem where a part has several', async () => {
    const { hears, left } = person()
    const its = (measured: number): Report => {
      const problems: Problem[] = [
        { code: 'silent_part', said: 'too soft', ...pad, measured: -60, wanted: -35 },
        { code: 'far_part', said: 'too far away', ...pad, measured, wanted: -15 },
      ]
      return said({ problems: problems.map((each) => ({ ...each, at: [inBar(3)] })) })
    }
    await hears(its(-16), { no: [1, 2] })
    // It is as much too soft as it was, and 9 dB further away.
    expect(await left(its(-25))).toEqual(['no@1', 'ask'])
  })

  it('goes by the figure of that very part where several are covered', async () => {
    const { hears, left } = person()
    const its = (ofPad: number): Report =>
      said({
        problems: [
          hidden([inBar(3)], { parts: ['lead', 'keys'], measured: 0.01 }),
          hidden([inBar(3)], { measured: ofPad }),
        ],
      })
    await hears(its(0.07), { no: [1, 2] })
    expect(await left(its(0.02))).toEqual(['no@1', 'ask'])
  })

  it.each(['crowded_low_end', 'clash'] as const)(
    'is a third part beside one of two that they were asked about: %s',
    async (code) => {
      const { hears, tell, left } = person()
      const beside = (...others: readonly string[]): Report =>
        said({
          problems: others.map((other) => ({
            ...{ code, said: 'one beside the other', parts: ['pad', other] },
            at: [inBar(3)],
          })),
        })
      await hears(beside('lead'), { no: [1] })
      await hears(beside('bass'))
      await tell({ of: 'harbour-at-six@2', fine: [`${code}: the pad`] })
      expect(await left(beside('lead', 'bass', 'keys'))).toEqual(['no@1', 'no@2', 'ask'])
      // What they complain of is there, whatever else is.
      await tell({ of: 'harbour-at-six@2', wrong: [`${code}: the pad`] })
      expect(await left(beside('lead', 'bass', 'keys'))).toEqual(['ask', 'ask', 'ask'])
    },
  )

  it.each(['covered_line', 'silent'] as const)(
    'is one more sound or line of a game beside those that they were asked about: %s',
    async (code) => {
      const { hears, tell, left } = person()
      const named = (...parts: readonly string[]): Report =>
        said({ piece: undefined, problems: [{ code, said: 'as it was measured', parts }] })
      await hears(named('hello', 'bye'))
      await tell({ of: 'harbour-at-six@1', fine: [code] })
      expect(await left(named('hello', 'bye'))).toEqual(['no@1'])
      expect(await left(named('hello', 'bye', 'watch out'))).toEqual(['ask'])
    },
  )

  it('is the same part in the way of another one as well, which is a question of its own', async () => {
    const problems = ['lead', 'bass'].map((other) => ({
      ...{ code: 'crowded_low_end', said: `"pad" is as strong as "${other}" under 112 Hz` },
      ...{ parts: ['pad', other], at: [inBar(3)] },
    })) as Problem[]
    const [told, near] = [said({ problems }), said({ close: problems })]
    // What they hear of one of the two takes back no word on the other.
    const both: readonly JsonObject[] = [{ no: [2] }, { yes: [1], no: [2] }]
    for (const answers of both) {
      for (const its of [told, near]) {
        const { hears, left } = person()
        await hears(its, answers)
        expect(await left(its)).toEqual(['ask', 'no@1'])
      }
    }
    const { hearsBlind, left } = person()
    const spoilt = { what: 'spoilt', at: inBar(20), said: '"lead" is turned down' } as const
    const found = problems.map(({ code, said: words }) => ({
      ...({ what: 'found', at: inBar(3), code, said: words } as const),
    }))
    await hearsBlind(told, [spoilt, ...found], { yes: [1, 2], no: [3] })
    expect(await left(told)).toEqual(['ask', 'no@1'])
  })

  it('is no less than they said no to where there is no figure to go by', async () => {
    const { hears, left } = person()
    await hears(said({ problems: [hidden([inBar(3)], { measured: undefined })] }), { no: [1] })
    expect(await left(said({ problems: [hidden([inBar(3)], { measured: 0.001 })] }))).toEqual([
      'no@1',
    ])
    // Before it was kept which sections are played, nobody knows how often one of them was.
    const other = person()
    await other.hears(verses(6), { no: [1] })
    await other.keptBefore()
    expect(await other.left(verses(12))).toEqual(['no@1'])
  })

  it('is the same thing beside a report that somebody took the figures out of', async () => {
    const codes = ['lopsided', 'dark', 'narrow', 'over_full_scale', 'limited', 'too_peaky'] as const
    const { host, call, made } = talk()
    const its = said(
      { remarks: codes.map((code) => ({ code, said: 'so far off' })) },
      { ...balance(1, 9), width: -30, peak: 2 },
    )
    await made(its.title, its)
    await call({ of: 'harbour-at-six@1', fine: [...codes] })
    const { records } = host
    for (const { name, record } of (await records?.all('verdicts')) ?? []) {
      const { problems, remarks } = record.report as JsonObject
      await records?.keep('verdicts', name, { ...record, report: { problems, remarks } })
    }
    const no = noToIn('harbour-at-six@2', its, await verdictsOrNone(host))
    expect(its.remarks.map((claim) => [claim.code, inShort(no(claim))])).toEqual([
      ...codes.map((code) => [code, 'no@1']),
    ])
  })
})

describe('what they said yes to', () => {
  const of = 'harbour-at-six@1'

  it('leaves nothing to ask in any other version where it is as it was, and is no word on another place', async () => {
    const { hears, heard, left } = person()
    const its = said({ problems: [hidden([inBar(3)])], remarks: [thirds([inBar(11)])] })
    await hears(its, { yes: [1] })
    for (const name of ['harbour-at-six@9', 'harbour-at-six@1', 'harbour-at-six']) {
      expect(await heard(its, name)).toEqual(['yes@1', 'ask'])
    }
    // It is no no, so nothing that the report says is fine by that.
    expect(await left(its)).toEqual(['ask', 'ask'])
    expect(await heard(its, 'harbour-at-six-2@1')).toEqual(['ask', 'ask'])
    const moved = said({ problems: [hidden([inBar(5), inBar(11)])] })
    expect(await heard(moved)).toEqual(['yes@1', 'ask'])
    // What they say of a later one goes before that, but for one that they cannot tell.
    await hears(its, { unsure: [1] })
    expect(await heard(its)).toEqual(['yes@1', 'ask'])
    await hears(its, { no: [1] })
    expect([await heard(its), await heard(its, of)]).toEqual([
      ...[
        ['no@3', 'ask'],
        ['yes@1', 'ask'],
      ],
    ])
    await hears(its, { yes: [1, 2] })
    expect(await heard(its)).toEqual(['yes@4', 'yes@4'])
  })

  it('is what they called wrong by its code, of whom they named and where, and else of all that the report said it of', async () => {
    const { hears, tell, heard } = person()
    const its = said({
      remarks: [thirds([inBar(3), inBar(11)]), thirds([inBar(3)], 'keys'), DARK],
    })
    await hears(its)
    await tell({ of, wrong: ['low_thirds: the lead growls in the chorus'] })
    expect(await heard(its)).toEqual(['ask', 'yes@1', 'ask', 'ask'])
    await tell({ of, wrong: ['low_thirds', 'dark'] })
    expect(await heard(its)).toEqual(['yes@1', 'yes@1', 'yes@1', 'yes@1'])
    // Nobody can have meant a part or a section that it was not said of then.
    const now = said({ remarks: [thirds([inBar(27)]), thirds([inBar(3)], 'pad')] })
    expect(await heard(now)).toEqual(['ask', 'ask'])
    await tell({ of, fine: ['low_thirds: keys'] })
    expect(await heard(its)).toEqual(['yes@1', 'yes@1', 'no@1', 'yes@1'])
  })

  it.each<[what: string, first: Partial<Report>, second: Partial<Report>, name: string]>([
    [
      'part of a problem',
      { problems: [hidden([inBar(3)])] },
      { problems: [hidden([inBar(11)], { parts: ['lead', 'bass'] })] },
      'hidden_part: the pad',
    ],
    [
      'part of a remark',
      { remarks: [thirds([inBar(3)])] },
      { remarks: [thirds([inBar(3)], 'keys')] },
      'low_thirds: the lead',
    ],
    [
      'two that are in the way of each other',
      { problems: [crowded('bass')] },
      { problems: [crowded('lead')] },
      'crowded_low_end: the pad',
    ],
  ])(
    'is by a code alone on those that a report said it of, and on no other %s',
    async (_, first, second, name) => {
      const both = said({
        problems: [first, second].flatMap(({ problems = [] }) => problems),
        remarks: [first, second].flatMap(({ remarks = [] }) => remarks),
      })
      for (const [how, its] of [
        ['wrong', 'yes@1'],
        ['fine', 'no@1'],
      ]) {
        const { hears, tell, heard } = person()
        await hears(said(first))
        await tell({ of, [how]: [name] })
        await hears(said(second))
        await tell({ of: 'harbour-at-six@2', wrong: [name.split(':')[0]] })
        expect(await heard(both)).toEqual([its, 'yes@2'])
      }
    },
  )

  it('is by a code alone on the bands that a report told of, and on any where nobody knows those', async () => {
    const { hears, tell, heard, keptBefore } = person()
    const over = (sub: number, mids: number, air: number): Report =>
      said(
        { remarks: [{ code: 'lopsided', said: 'it stands out' }] },
        {
          balance: [sub, 0, 0, mids, 0, 0, air],
        },
      )
    await hears(over(0, 0, 12))
    await tell({ of, wrong: ['lopsided'] })
    await hears(over(14, 12, 0))
    await tell({ of: 'harbour-at-six@2', wrong: ['lopsided'] })
    const now = async (): Promise<string[][]> =>
      Promise.all([over(0, 0, 12), over(14, 0, 0), over(0, 12, 0)].map((its) => heard(its)))
    expect(await now()).toEqual([['yes@1'], ['yes@2'], ['yes@2']])
    await keptBefore('bands')
    expect(await now()).toEqual([['yes@2'], ['yes@2'], ['yes@2']])
  })

  it('is asked about again once a note of it is another one, or one of several is mended', async () => {
    const { hears, heard } = person()
    const both = [wrongAt(3), wrongAt(3, { beat: 4 }), wrongAt(11)]
    await hears(said(wrong(both, [3, 11])), { yes: [1, 2] })
    expect(await heard(said(wrong(both, [3, 11])))).toEqual(['yes@1', 'yes@1'])
    const [first, second, other] = both
    for (const notes of [
      [first, other],
      [first, { ...second, note: 'G#4' }, other],
      [...both, wrongAt(3, { beat: 3 })],
    ]) {
      expect(await heard(said(wrong(notes, [3, 11])))).toEqual(['ask', 'yes@1'])
    }
    // It is the same bar of its section wherever that is played by now.
    expect(await heard(behindAnIntro(said(wrong(both, [3, 11])), 4))).toEqual(['yes@1', 'yes@1'])
  })

  it('is asked about again once one of the parts that a place was of is mended, since that can be the one', async () => {
    const same = (...parts: readonly string[]): Report =>
      said({ remarks: [{ code: 'one_bar', said: 'the same bar', parts, at: [inBar(3)] }] })
    const { hears, tell, heard } = person()
    await hears(same('pad', 'bass'), { yes: [1] })
    expect([await heard(same('pad', 'bass')), await heard(same('bass'))]).toEqual([
      ...[['yes@1'], ['ask']],
    ])
    // One more that does the same leaves theirs as it was.
    expect(await heard(same('pad', 'bass', 'keys'))).toEqual(['yes@1'])
    // By its name it is that one, whoever else does so.
    await hears(same('pad', 'bass'))
    await tell({ of: 'harbour-at-six@2', wrong: ['one_bar: the pad'] })
    expect([await heard(same('pad', 'keys')), await heard(same('bass'))]).toEqual([
      ...[['yes@2'], ['ask']],
    ])
  })

  it('is none to what the report only comes near to by now, unless it was no more than that', async () => {
    const [told, near] = [
      said({ problems: [hidden([inBar(3)])] }),
      said({ close: [nearly([inBar(3)])] }),
    ]
    const { hears, heard } = person()
    await hears(told, { yes: [1] })
    expect([await heard(told), await heard(near)]).toEqual([['yes@1'], ['ask']])
    const other = person()
    await other.hears(near, { yes: [1] })
    expect([await other.heard(told), await other.heard(near)]).toEqual([['yes@1'], ['yes@1']])
  })

  it('is none to another question on the same place', async () => {
    const both = (bass: number, air: number): Report =>
      said(
        { remarks: [{ code: 'lopsided', said: 'one band is far over', at: [inBar(3)] }] },
        { balance: [-9, bass, 2, 0, -3, -2, air] },
      )
    const { hears, heard } = person()
    await hears(both(9, 8), { yes: [1] })
    expect([await heard(both(8, 7)), await heard(both(7, 8))]).toEqual([['yes@1'], ['ask']])
  })

  it('is held against the least of all that they can have meant, and at a place against that one', async () => {
    const silent = (first: number, other: number): Report =>
      said({
        remarks: [
          {
            ...{ code: 'silence_inside', said: 'it is silent' },
            at: [inBar(3, { lasts: first }), inBar(11, { lasts: other })],
          },
        ],
      })
    const { hears, tell, heard } = person()
    await hears(silent(8, 2), { yes: [1] })
    expect([await heard(silent(4.1, 8)), await heard(silent(3.9, 8))]).toEqual([
      ...[
        ['yes@1', 'ask'],
        ['ask', 'ask'],
      ],
    ])
    await tell({ of, wrong: ['silence_inside'] })
    expect([await heard(silent(3.9, 1.1)), await heard(silent(3.9, 0.9))]).toEqual([
      ...[
        ['yes@1', 'yes@1'],
        ['yes@1', 'ask'],
      ],
    ])
  })

  it('is held against what the report said of that very place, where one part had more of the same', async () => {
    const outside = (measured: number, bar: number): Problem => ({
      ...{ code: 'tone_outside', said: `"pad" leaves the key in ${measured} places` },
      ...{ parts: ['pad'], measured, wanted: 0, at: [inBar(bar)] },
    })
    const pads = (measured: number): Report =>
      said({ problems: [outside(measured, 3), outside(2, 27)] })
    const { hears, heard } = person()
    await hears(pads(8), { yes: [1] })
    expect(await heard(pads(5))).toEqual(['yes@1', 'ask'])
    // Less than half of it is left there, which is still more than there was at the other place.
    expect(await heard(pads(3))).toEqual(['ask', 'ask'])
  })

  it('in one variation is on none of the others', async () => {
    const { hears, heard } = person()
    const its = said({ remarks: [thirds([inBar(3)])] })
    // It is the first of them where there was one alone.
    await hears(its, { yes: [1] })
    expect(await heard(its, 'harbour-at-six@2-1')).toEqual(['yes@1'])
    expect(await heard(its, 'harbour-at-six@2-2')).toEqual(['ask'])
  })
})

describe('where they heard what a report says', () => {
  const of = 'harbour-at-six@1'

  it('is each place that they said yes to, for as long as it is there as it was', async () => {
    const { hears, confirmed } = person()
    const its = said({
      problems: [hidden([inBar(3)])],
      remarks: [thirds([inBar(11), inBar(3), inBar(27)]), thirds([inBar(11)], 'keys')],
    })
    expect(await confirmed(its)).toEqual([[], [], []])
    await hears(its, { yes: [2, 4], no: [1, 3] })
    expect(await confirmed(its)).toEqual([[], ['@1 bar 11', '@1 bar 27'], []])
    // Also where that is all there is of it, since they were asked about no other one.
    await hears(its, { yes: [5] })
    expect(await confirmed(its)).toEqual([[], ['@1 bar 11', '@1 bar 27'], ['@2 bar 11']])
    const now = said({ remarks: [thirds([inBar(13), inBar(3)])] })
    expect(await confirmed(now)).toEqual([['@1 bar 13']])
    // Less of it than that is for them to judge anew.
    const measured = (figure: number): Report =>
      said({ problems: [hidden([inBar(3)], { measured: figure })] })
    const other = person()
    await other.hears(measured(0.02), { yes: [1] })
    expect([await other.confirmed(measured(0.03)), await other.confirmed(measured(0.05))]).toEqual([
      ...[[['@1 bar 3']], [[]]],
    ])
  })

  it('is all of it where they called it wrong by its code, and the section where they named one', async () => {
    const { hears, tell, confirmed } = person()
    const its = said({
      remarks: [
        { ...thirds([inBar(3), inBar(11)]), sections: ['verse', 'chorus', 'bridge'] },
        DARK,
      ],
    })
    await hears(its)
    await tell({ of, wrong: ['low_thirds: in the chorus'] })
    expect(await confirmed(its)).toEqual([['@1 bar 11'], []])
    await tell({ of, wrong: ['low_thirds: in the bridge'] })
    expect(await confirmed(its)).toEqual([['@1 bar 11', '@1 bridge'], []])
    await tell({ of, wrong: ['low_thirds: the lead', 'dark'] })
    expect(await confirmed(its)).toEqual([['@1'], ['@1']])
    // A place that is fine by them since is no place of that any more, and what is left has its places.
    await tell({ of: 'reel-of-harbour-at-six@1', no: [2] })
    expect(await confirmed(its)).toEqual([['@1 bar 3', '@1 bridge'], ['@1']])
    // So it is where that section has all of it.
    const one = person()
    const there = said({ remarks: [thirds([inBar(11)])] })
    await one.hears(there)
    await one.tell({ of, wrong: ['low_thirds: in the chorus'] })
    expect(await one.confirmed(there)).toEqual([['@1 bar 11']])
    // Of what is asked about as a whole a word on one section is none, as a no would be none.
    const whole = person()
    const even: Remark = {
      ...{ code: 'one_touch', said: '"keys" is about as loud all along', parts: ['keys'] },
      ...{ at: [inBar(3)], sections: ['verse', 'bridge'] },
    }
    const all = said({ remarks: [DARK, even] })
    await whole.hears(all)
    await whole.tell({ of, wrong: ['dark: in the verse', 'one_touch: the keys in the bridge'] })
    expect(await whole.confirmed(all)).toEqual([[], []])
    await whole.tell({ of, wrong: ['one_touch: the keys'] })
    expect(await whole.confirmed(all)).toEqual([[], ['@1']])
  })

  it('is of each version by itself, the newest that they said it of', async () => {
    const { hears, tell, confirmed } = person()
    const its = said({ remarks: [thirds([inBar(3), inBar(11), inBar(27)])] })
    await hears(its)
    await tell({ of, wrong: ['low_thirds'] })
    await hears(its, { yes: [2] })
    expect(await confirmed(its)).toEqual([['@1 bar 3', '@2 bar 11', '@1 bar 27']])
    await tell({ of: 'harbour-at-six@2', wrong: ['low_thirds'] })
    expect(await confirmed(its)).toEqual([['@2']])
    // They hear it at one more of its places, which is no less than all of it.
    await tell({ of: 'reel-of-harbour-at-six@2', yes: [3] })
    expect(await confirmed(its)).toEqual([['@2']])
    // Two versions that each had one half of it are two words on all of it.
    const [low, high] = [thirds([inBar(3)]), thirds([inBar(11)])]
    const halves = person()
    await halves.hears(said({ remarks: [low] }))
    await halves.tell({ of, wrong: ['low_thirds'] })
    await halves.hears(said({ remarks: [high] }))
    await halves.tell({ of: 'harbour-at-six@2', wrong: ['low_thirds'] })
    const both = said({ remarks: [thirds([inBar(3), inBar(11)])] })
    expect(await halves.confirmed(both)).toEqual([['@1', '@2']])
  })

  it('is none that they gave to a place of a blind reel, whatever that was', async () => {
    const { hearsBlind, confirmed } = person()
    const low = thirds([inBar(3)])
    const its = said({ remarks: [low] })
    const place = { what: 'found', code: low.code, said: low.said, at: inBar(3) } as const
    const spoilt = { what: 'spoilt', at: inBar(20) } as const
    await hearsBlind(its, [place, spoilt], { yes: [1, 2] })
    expect(await confirmed(its)).toEqual([[]])
  })

  it('is told of the band that it is in, where the report tells of several', async () => {
    const at = [inBar(3), inBar(11)]
    const its = (sub: number, air: number): Report => {
      const balance = [sub, 0, 0, 0, 0, 0, air]
      const lopsided: Remark = { code: 'lopsided', said: 'it stands out', at }
      return said({ remarks: [{ ...lopsided, sections: ['verse', 'chorus'] }] }, { balance })
    }
    const { hears, tell, confirmed } = person()
    await hears(its(14, 12), { yes: [1] })
    expect(await confirmed(its(14, 12))).toEqual([['@1 sub bar 3']])
    // Where it tells of one alone, that is the one.
    expect(await confirmed(its(14, 0))).toEqual([['@1 bar 3']])
    expect(await confirmed(its(0, 12))).toEqual([[]])
    await tell({ of, wrong: ['lopsided'] })
    expect(await confirmed(its(14, 12))).toEqual([['@1 sub', '@1 air']])
    await tell({ of, fine: ['lopsided: in the chorus'] })
    expect(await confirmed(its(14, 12))).toEqual([['@1 sub bar 3', '@1 air bar 3']])
  })
})

describe('a no to a reel of a piece that was thrown away', () => {
  it('is one to that place, and to no note, since nobody knows which there were', async () => {
    const { hears, left } = person()
    const notes = wrong([wrongAt(3)], [3])
    const remarks = [thirds([inBar(3)]), ...(notes.remarks ?? [])]
    const its = said({ ...notes, problems: [hidden([inBar(3)])], remarks })
    await hears(its, { no: [1, 2, 3] }, false)
    expect(await left(its)).toEqual(['no@1', 'no@1', 'ask'])
    const other = person()
    await other.hears(its, { yes: [1, 2, 3] }, false)
    expect(await other.heard(its)).toEqual(['yes@1', 'yes@1', 'ask'])
  })

  it('is none to a part where they said it in words, since nobody knows whom those name', async () => {
    const { hears, tell, left, heard } = person()
    const end: Remark = { code: 'sudden_end', said: 'it stops', at: [inBar(32)] }
    const its = said({ remarks: [thirds([inBar(3)]), end] })
    await hears(its, {}, false)
    const named = ['low_thirds: the lead', 'sudden_end']
    await tell({ of: 'reel-of-harbour-at-six@1', fine: named })
    expect(await left(its)).toEqual(['ask', 'no@1'])
    await tell({ of: 'reel-of-harbour-at-six@1', wrong: named })
    expect(await heard(its)).toEqual(['ask', 'yes@1'])
  })
})

describe('several of them', () => {
  it('pass over one that is not to what is there now, and go by the one before it', async () => {
    const { hears, left } = person()
    const its = (measured: number): Report => said({ problems: [hidden([inBar(3)], { measured })] })
    await hears(its(0.02), { no: [1] })
    await hears(its(0.07), { no: [1] })
    expect(await left(its(0.06))).toEqual(['no@2'])
    expect(await left(its(0.02))).toEqual(['no@1'])
    expect(await left(its(0.005))).toEqual(['ask'])
  })

  it('go by one to that very place before a later one to another place', async () => {
    const { hears, left } = person()
    await hears(said({ remarks: [thirds([inBar(3)])] }), { no: [1] })
    await hears(said({ remarks: [thirds([inBar(11)])] }), { yes: [1] })
    const now = said({ remarks: [thirds([inBar(3), inBar(11), inBar(27)])] })
    // The newest word on none of these places is the yes, so nothing says to ask about that last.
    expect(await left(now)).toEqual(['no@1', 'ask', 'ask'])
  })

  it('go by what they said of the very version, and else by the one that was made last, whichever they spoke of last', async () => {
    const { hears, tell, left } = person()
    const its = said({ remarks: [thirds([inBar(3)])] })
    const reelOf = (version: number): string => `reel-of-harbour-at-six@${version}`
    const now = (): Promise<string[]> =>
      Promise.all(
        [1, 2, 3].map(async (version) => (await left(its, `harbour-at-six@${version}`))[0]),
      )
    await hears(its)
    await hears(its, { no: [1] })
    expect(await now()).toEqual(['no@2', 'no@2', 'no@2'])
    // They hear it in the older one after all, which is no word on what was made since.
    await tell({ of: reelOf(1), yes: [1] })
    expect(await now()).toEqual(['ask', 'no@2', 'no@2'])
    // And the other way about.
    await tell({ of: reelOf(2), yes: [1] })
    await tell({ of: reelOf(1), no: [1] })
    expect(await now()).toEqual(['no@1', 'ask', 'ask'])
  })

  it('to one place are to that one also after they called all of it wrong, and in one breath with that', async () => {
    const its = said({ remarks: [thirds([inBar(3), inBar(11), inBar(27)])] })
    const [of, reelOf] = ['harbour-at-six@1', 'reel-of-harbour-at-six@1']
    const { hears, tell, left } = person()
    await hears(its)
    await tell({ of, wrong: ['low_thirds'] })
    await tell({ of: reelOf, no: [2] })
    expect(await left(its)).toEqual(['ask', 'no@1', 'ask'])
    await tell({ of: reelOf, no: [3] })
    expect(await left(its)).toEqual(['ask', 'no@1', 'no@1'])
    await tell({ of, wrong: ['low_thirds: lead'] })
    expect(await left(its)).toEqual(['ask', 'ask', 'ask'])
    await tell({ of: reelOf, no: [1], wrong: ['low_thirds'] })
    expect(await left(its)).toEqual(['no@1', 'ask', 'ask'])
  })

  it('make all of a thing one they said no to once each of its times has a no', async () => {
    const { hears, tell, denied } = person()
    const its = said({ remarks: [thirds([inBar(3), inBar(11)]), DARK] })
    await hears(its, { no: [2] })
    expect(await denied(its)).toEqual([undefined, undefined])
    await hears(its, { no: [1] })
    await tell({ of: 'harbour-at-six@2', fine: ['dark'] })
    // The version that is told is the one they said it of at the worst time.
    expect(await denied(its)).toEqual(['harbour-at-six@2', 'harbour-at-six@2'])
    // What is true of all of it is asked about as a whole, wherever a report has it.
    const timed = said({ remarks: [{ ...DARK, at: [inBar(3)] }] })
    expect(await denied(timed)).toEqual(['harbour-at-six@2'])
    const other = person()
    await other.hears(timed)
    await other.tell({ of: 'harbour-at-six@1', fine: ['dark: the verse'] })
    expect(await other.denied(timed)).toEqual([undefined])
  })

  it('leave a thing open that names a section in which they were asked about nothing', async () => {
    // A report keeps three times, and names every section.
    const of = (...sections: readonly string[]): Report => {
      const bySection = sections.map((section) => ({ section, measured: 0.05 }))
      return said({ problems: [hidden([inBar(3), inBar(5), inBar(17)], { sections, bySection })] })
    }
    const its = of('verse', 'bridge')
    const { hears, left, denied } = person()
    await hears(its, { no: [1, 2, 3] })
    expect(await left(its)).toEqual(['no@1', 'no@1', 'no@1'])
    expect(await denied(its)).toEqual([undefined])
    // The next one has a time there, and they are asked.
    await hears(said({ problems: [hidden([inBar(27)])] }), { no: [1] })
    expect(await denied(its)).toEqual(['harbour-at-six@1'])

    const other = person()
    await other.hears(its)
    await other.tell({ of: 'harbour-at-six@1', fine: ['hidden_part: the pad in the verse'] })
    expect(await other.denied(its)).toEqual([undefined])
    await other.tell({ of: 'harbour-at-six@1', fine: ['hidden_part: the pad in the bridge'] })
    expect(await other.denied(its)).toEqual(['harbour-at-six@1'])

    // The code alone is on every section that it was said of then, and on no later one.
    const last = person()
    await last.hears(its)
    await last.tell({ of: 'harbour-at-six@1', fine: ['hidden_part'] })
    const more = of('verse', 'bridge', 'chorus')
    expect([await last.denied(its), await last.denied(more)]).toEqual([
      ...[['harbour-at-six@1'], [undefined]],
    ])
  })

  it('leave a thing open that names a part in which they were asked about nothing', async () => {
    const parts = ['pad', 'bass', 'lead', 'keys']
    const its = said({
      remarks: [
        {
          ...{ code: 'one_bar', said: 'they play the same bar each over and over', parts },
          sections: ['verse', 'chorus', 'bridge'],
          // Each comes in later than the one before, and the last after three times.
          at: [
            inBar(3, { parts: ['pad'] }),
            inBar(11, { parts: ['pad', 'bass'] }),
            inBar(27, { parts: ['bass', 'lead'] }),
          ],
        },
      ],
    })
    const { hears, tell, left, denied } = person()
    await hears(its, { no: [1, 2, 3] })
    expect(await left(its)).toEqual(['no@1', 'no@1', 'no@1'])
    expect(await denied(its)).toEqual([undefined])
    await tell({ of: 'harbour-at-six@1', fine: ['one_bar: the keys'] })
    expect(await denied(its)).toEqual(['harbour-at-six@1'])
  })

  it('leave wrong notes open where one of them is of another part, or in a bar of no time', async () => {
    const { hears, tell, left, denied } = person()
    // A bar has one time, and the question on it names who plays on that beat.
    const its = said(wrong([wrongAt(3), wrongAt(3, { part: 'keys', beat: 4 })], [3]))
    await hears(its, { no: [1] })
    expect(await left(its)).toEqual(['no@1'])
    expect(await denied(its)).toEqual([undefined])
    await tell({ of: 'harbour-at-six@1', fine: ['wrong_notes: the keys'] })
    expect(await denied(its)).toEqual(['harbour-at-six@1'])
    // Two notes of one part in one bar are heard together.
    const one = person()
    const twice = said(wrong([wrongAt(3), wrongAt(3, { beat: 4 })], [3]))
    await one.hears(twice, { no: [1] })
    expect(await one.denied(twice)).toEqual(['harbour-at-six@1'])

    const many = person()
    const last = (more: Partial<NoteReport> = {}): Report =>
      said(wrong([wrongAt(3), wrongAt(5), wrongAt(11), wrongAt(27, more)], [3, 5, 11]))
    const four = last()
    await many.hears(four, { no: [1, 2, 3] })
    expect(await many.left(four)).toEqual(['no@1', 'no@1', 'no@1'])
    expect(await many.denied(four)).toEqual([undefined])
    await many.tell({ of: 'harbour-at-six@1', fine: ['wrong_notes'] })
    expect(await many.denied(four)).toEqual(['harbour-at-six@1'])
    // The one of no time is another note by now.
    expect(await many.denied(last({ note: 'G#4' }))).toEqual([undefined])
  })

  it('are to a note wherever its section is played', async () => {
    const { hears, keptBefore, denied } = person()
    // Of a note that comes twice the report keeps the later time alone.
    const its = said(wrong([wrongAt(3, { times: 2 }), wrongAt(5, { times: 2 })], [19, 5]))
    await hears(its, { no: [1, 2] })
    expect(await denied(its)).toEqual(['harbour-at-six@1'])
    await keptBefore()
    expect(await denied(its)).toEqual(['harbour-at-six@1'])
  })

  it('of a sound in several variations are those that were said of all of it, and of its first those of one that has no other', async () => {
    const { host, call, made, reel } = talk()
    const its = (code: Remark['code']): Report =>
      report('Door', { piece: undefined, remarks: [{ code, said: 'so', at: [{ seconds: 9 }] }] })
    await made('Door', its('sudden_end'), { kind: 'sound' })
    const [{ at, code }] = its('sudden_end').remarks
    const question = 'It ends here. Does it stop too suddenly?'
    await reel({
      title: 'Reel of Door',
      of: 'door@1',
      places: [{ number: 1, question, at: at?.[0], code }],
    })
    await call({ of: 'reel-of-door@1', no: [1] })
    const no = async (name: string): Promise<(string | undefined)[]> => {
      const door = its('sudden_end')
      const noTo = noToIn(name, door, await verdictsOrNone(host))
      return door.remarks.map((claim) => deniedIn(claim, noTo, door))
    }
    const all = async (): Promise<(string | undefined)[][]> =>
      Promise.all(['door@2', 'door@2-1', 'door@2-2'].map(no))
    // Made once more in several, the first of them is that very sound.
    expect(await all()).toEqual([['door@1'], ['door@1'], [undefined]])
    // Before it was kept what a reel was cut from, it can have been any of several.
    const [{ name, record }] = (await host.records?.all('verdicts')) ?? []
    await host.records?.keep('verdicts', name, without(record, 'reel'))
    expect(await all()).toEqual([['door@1'], [undefined], [undefined]])
    await call({ of: 'door@1', fine: ['sudden_end'] })
    expect(await all()).toEqual([['door@1'], ['door@1'], ['door@1']])
  })

  it('of one of its variations are words on that one, in every version', async () => {
    const { host, call, made } = talk()
    const stops = (said: string): Report =>
      report('Steps', { piece: undefined, problems: [{ code: 'cut_ending', said }] })
    const document: JsonObject = { title: 'Steps', variations: 3 }
    const audio = [soundOf(1), soundOf(2), soundOf(3)]
    const each = stops('it stops. The same is wrong with variations 2 and 3')
    await made('Steps', each, { kind: 'sound', document, audio })
    const its = stops('it stops')
    const all = async (): Promise<(string | undefined)[]> => {
      const verdicts = await verdictsOrNone(host)
      return ['steps@1-3', 'steps@2-3', 'steps@1-2', 'steps@2-1', 'steps@2'].map((name) =>
        deniedIn(its.problems[0], noToIn(name, its, verdicts), its),
      )
    }
    const none = undefined
    await call({ of: 'steps@1-3', fine: ['cut_ending'] })
    expect(await all()).toEqual(['steps@1-3', 'steps@1-3', none, none, none])
    // The first of them is the one that a sound with no other goes on from.
    await call({ of: 'steps@1-1', fine: ['cut_ending'] })
    expect(await all()).toEqual(['steps@1-3', 'steps@1-3', none, 'steps@1-1', 'steps@1-1'])
    await call({ of: 'steps@1-3', wrong: ['cut_ending'] })
    expect(await all()).toEqual([none, none, none, 'steps@1-1', 'steps@1-1'])
    // What they heard in it is told of that one as well.
    const heard = saidToIn('steps@2-3', its, await verdictsOrNone(host))(its.problems[0])
    expect(heard).toMatchObject({ isYes: true, of: 'steps@1-3' })
  })

  it('of one of its variations take the place of what they had said of all of them, and of no other one', async () => {
    const { host, call, made } = talk()
    const its = report('Steps', {
      ...{ piece: undefined, problems: [{ code: 'cut_ending', said: 'it stops' }] },
    })
    const document: JsonObject = { title: 'Steps', variations: 2 }
    await made('Steps', its, { kind: 'sound', document, audio: [soundOf(1), soundOf(2)] })
    const all = async (): Promise<(string | undefined)[]> => {
      const verdicts = await verdictsOrNone(host)
      return ['steps@1-1', 'steps@1-2', 'steps@2-2'].map((name) =>
        deniedIn(its.problems[0], noToIn(name, its, verdicts), its),
      )
    }
    const none = undefined
    await call({ of: 'steps@1', wrong: ['cut_ending'] })
    expect(await all()).toEqual([none, none, none])
    await call({ of: 'steps@1-2', fine: ['cut_ending'] })
    expect(await all()).toEqual([none, 'steps@1-2', 'steps@1-2'])
    // What they say of all of them later is of that one as well.
    await call({ of: 'steps@1', wrong: ['cut_ending'] })
    expect(await all()).toEqual([none, none, none])
  })

  it('of one of its variations are those to a reel that was cut from that one', async () => {
    const { host, call, made, reel } = talk()
    const its = report('Steps', {
      piece: undefined,
      remarks: [{ code: 'sudden_end', said: 'so', at: [{ seconds: 9 }] }],
    })
    const document: JsonObject = { title: 'Steps', variations: 2 }
    await made('Steps', its, { kind: 'sound', document, audio: [soundOf(1), soundOf(2)] })
    const [{ at, code }] = its.remarks
    const question = 'It ends here. Does it stop too suddenly?'
    const saysNoTo = async (of: string): Promise<void> => {
      const places = [{ number: 1, question, at: at?.[0], code }]
      const { name } = await reel({ title: 'Reel of Steps', of, places })
      await call({ of: name, no: [1] })
    }
    const no = async (name: string): Promise<string | undefined> =>
      deniedIn(its.remarks[0], noToIn(name, its, await verdictsOrNone(host)), its)
    await saysNoTo('steps@1-2')
    expect([await no('steps@2-1'), await no('steps@2-2')]).toEqual([undefined, 'steps@1-2'])
    expect(await no('steps@2')).toBeUndefined()
    // The first of them is the one that a sound with no other goes on from.
    await saysNoTo('steps@1-1')
    expect([await no('steps@2-1'), await no('steps@2')]).toEqual(['steps@1-1', 'steps@1-1'])
  })

  it('of one of its variations are those to the band that a reel of that one asked about', async () => {
    const { host, call, made, reel } = talk()
    const at = { seconds: 9 }
    const its = (bass: number, air: number): Report => {
      const { whole, ...more } = report('Steps', {
        piece: undefined,
        remarks: [{ code: 'lopsided', said: 'so', at: [at] }],
      })
      return { ...more, whole: { ...whole, balance: [0, bass, 0, 0, 0, 0, air] } }
    }
    const document: JsonObject = { title: 'Steps', variations: 3 }
    const audio = [soundOf(1), soundOf(2), soundOf(3)]
    // What is kept with their answer is the report of the first of them.
    await made('Steps', its(9, 7), { kind: 'sound', document, audio })
    const places = [
      { number: 1, question: 'Is there too much hiss here?', at, code: 'lopsided' as const },
    ]
    const { name } = await reel({ title: 'Reel of Steps', of: 'steps@1-3', places })
    await call({ of: name, no: [1] })
    const no = async (now: Report): Promise<string> =>
      inShort(noToIn('steps@2-3', now, await verdictsOrNone(host))(now.remarks[0], at))
    expect([await no(its(0, 9)), await no(its(9, 0))]).toEqual(['no@1-3', 'ask'])
  })
})

describe('what a report said of a version and nobody answered there', () => {
  /** A person in a folder, and what {} says there is left to ask: each code with the newest version that it is left of, and with how many those are. */
  function asked(folder?: ToolHost) {
    const their = person(folder)
    const { host, hears, tell } = their
    const { told } = talk(host)
    const left = async (): Promise<string[]> =>
      (await told({})).flatMap(
        (line) => /^No answer yet to (.*?)(?:: make_reel|, which no place)/.exec(line)?.[1] ?? [],
      )
    /** Makes the next version with this report, of which they say nothing but that they like it. */
    const likes = async (its: Report): Promise<void> => {
      await hears(its)
      const made = await host.works.all()
      const { versions = [] } = made.find(({ name }) => name === 'harbour-at-six') ?? {}
      await tell({ of: `harbour-at-six@${versions.at(-1)}`, liked: ['it'] })
    }
    return { ...their, left, likes }
  }

  it('is left to ask, but for what they said no to in another version', async () => {
    const { hears, likes, left, tell } = asked()
    const its = said({ remarks: [thirds([inBar(3)]), DARK] })
    await likes(its)
    expect(await left()).toEqual(['low_thirds in harbour-at-six@1', 'dark in harbour-at-six@1'])
    await hears(its, { no: [1] })
    expect(await left()).toEqual(['dark (2 versions) in harbour-at-six@2'])
    await tell({ of: 'harbour-at-six@2', fine: ['dark'] })
    expect(await left()).toEqual([])
    // It is as it was where they said yes to it after that, which leaves nothing to ask of it either.
    await hears(its, { yes: [1] })
    expect(await left()).toEqual([])
  })

  it('is left where that was another place of it, another part, or less of it than there is now', async () => {
    const { hears, likes, left } = asked()
    const its = said({ remarks: [thirds([inBar(3)])], problems: [hidden([inBar(3)])] })
    await hears(its, { no: [1, 2] })
    await likes(said({ remarks: [thirds([inBar(3), inBar(11)])] }))
    await likes(said({ remarks: [thirds([inBar(3)]), thirds([inBar(3)], 'keys')] }))
    // A quarter of what was left of the pad is six dB less.
    await likes(said({ problems: [hidden([inBar(3)], { measured: 0.0125 })] }))
    await likes(its)
    expect(await left()).toEqual([
      'low_thirds (2 versions) in harbour-at-six@3 and to hidden_part in harbour-at-six@4',
    ])
  })

  it('goes by the notes, the sections and the bands that are kept of a report', async () => {
    const { hears, likes, left } = asked()
    const notes = said(wrong([wrongAt(3), wrongAt(5)], [3, 5]))
    await hears(notes, { no: [1, 2] })
    await likes(behindAnIntro(notes, 4))
    expect(await left()).toEqual([])
    await likes(said(wrong([wrongAt(3), wrongAt(6)], [3, 6])))
    expect(await left()).toEqual(['wrong_notes in harbour-at-six@3'])

    const strong = (balance: readonly number[]): Report =>
      said({ remarks: [{ code: 'lopsided', said: 'so', at: [inBar(3)] }] }, { balance })
    await hears(strong([0, 9, 0, 0, 0, 0, 0]), { no: [1] })
    await likes(strong([0, 9, 0, 0, 0, 0, 7]))
    await likes(strong([0, 7, 0, 0, 0, 0, 9]))
    expect(await left()).toEqual([
      'wrong_notes in harbour-at-six@3 and to lopsided in harbour-at-six@6',
    ])
  })

  it('is left where that was said of a piece in another folder that has its title', async () => {
    const { host, hears, likes, left } = asked()
    const its = said({ remarks: [thirds([inBar(3)])] })
    const other = person(hostOf({ records: host.records, works: markedWorks('another-folder') }))
    await other.hears(its)
    await other.hears(its, { no: [1] })
    await likes(its)
    expect(await left()).toEqual(['low_thirds in harbour-at-six@1'])
    await hears(its, { no: [1] })
    expect(await left()).toEqual([])
  })

  it('goes by the report on that very version, whatever another folder has under its name', async () => {
    const { host, hears, likes, left } = asked()
    const [its, another] = [3, 11].map((bar) => said({ remarks: [thirds([inBar(bar)])] }))
    await hears(its, { no: [1] })
    await likes(its)
    expect(await left()).toEqual([])
    const other = asked(hostOf({ records: host.records, works: markedWorks('another-folder') }))
    // What was made there before tells its versions from the ones here.
    await other.hears({ ...another, title: 'Low tide' })
    for (let n = 0; n < 2; n += 1) await other.hears(another)
    await other.tell({ of: 'harbour-at-six@2', liked: ['it'] })
    // That is what is left there, and no word on this one.
    expect(await other.left()).toEqual(['low_thirds in harbour-at-six@2'])
    expect(await left()).toEqual([])
  })

  it('goes by the report on the version itself, also where less of it is kept with what they said', async () => {
    const { hears, likes, left, keptBefore } = asked()
    const at = [inBar(3)]
    const lopsided = said(
      { remarks: [{ code: 'lopsided', said: 'so', at }] },
      { balance: [0, 9, 0, 0, 0, 0, 0] },
    )
    await hears(lopsided, { no: [1] })
    await likes(lopsided)
    expect(await left()).toEqual([])
    await keptBefore('whole')
    expect(await left()).toEqual([])

    // Beside recordings hits can stick out, and no more is kept of those than what they are called.
    const peaky = said({ remarks: [{ code: 'too_peaky', said: 'so', at }] })
    const outside = [{ figure: OVER_LOUDNESS, by: 3 }]
    const recordings = { title: 'Rain songs', of: 3, balance: [], outside, near: [] }
    await hears(peaky, { no: [1] })
    await likes(peaky)
    await likes({ ...peaky, profile: recordings })
    expect(await left()).toEqual(['too_peaky in harbour-at-six@5'])
  })

  it('is left also under a code that a later version of this package kept, and that has no question here', async () => {
    const { likes, tell, left, rewritten } = asked()
    const its = said({ remarks: [thirds([inBar(3)]), DARK] })
    const later = <Its>(all: Its): Its => {
      const text = JSON.stringify(all).replaceAll('low_thirds', 'new_low')
      return JSON.parse(text.replaceAll('"dark"', '"new_dark"')) as Its
    }
    await likes(its)
    await tell({ of: 'harbour-at-six@1', fine: ['dark'] })
    await rewritten(later)
    for (let n = 0; n < 2; n += 1) await likes(later(its))
    expect(await left()).toEqual(['new_low (2 versions) in harbour-at-six@3'])
  })

  it('is left where the next word on that version was held against a report that says it no more', async () => {
    const { host, likes, tell, left } = asked()
    await likes(said({ remarks: [DARK] }))
    await tell({ of: 'harbour-at-six@1', liked: ['the ending'] })
    // It can have been read beside some recordings by then, which are as dark.
    const all = (await host.records?.all('verdicts')) ?? []
    const last = Math.max(...all.map(({ record }) => Number(record.turn)))
    for (const { name, record } of all.filter((each) => each.record.turn === last)) {
      const report = { ...(record.report as JsonObject), remarks: [] }
      await host.records?.keep('verdicts', name, { ...record, report })
    }
    expect(await left()).toEqual(['dark in harbour-at-six@1'])
  })
})
