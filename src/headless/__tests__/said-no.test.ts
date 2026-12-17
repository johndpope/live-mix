// What a person said no to is not asked of the next version. Each of these is a
// talk: a version of a piece with what its report says, what they answer when
// they are asked about it, and what that comes to for the report of another one.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type ReelTruth } from '../listening/kept'
import { BLIND_QUESTION, type Claim, questionOf } from '../listening/questions'
import { deniedIn, noToIn, type SaidNo } from '../listening/said-no'
import { verdictsOrNone } from '../listening/verdicts'
import {
  type Close,
  type Moment,
  type NoteReport,
  type Problem,
  type Remark,
  type Report,
  type WholeReport,
} from '../report'
import { part, PIECE, report, talk } from './verdicts-support'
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
/** A report on such notes, of which it keeps some times. */
const wrong = (outside: readonly NoteReport[], bars: readonly number[]): Partial<Report> => ({
  piece: { ...PIECE, sections: SECTIONS, parts: PARTS.map(part), outside },
  remarks: [
    {
      ...{ code: 'wrong_notes', said: 'some notes are outside both the chord and the key' },
      parts: [...new Set(outside.map((note) => note.part))],
      at: bars.map((bar) => inBar(bar, { beat: 2, lasts: 1 })),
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

/** In short: `no@1` for a no to that very place in the first version, `else@1` for one to another place, `ask` for none. */
const inShort = (no: SaidNo | undefined): string =>
  no ? `${no.isHere ? 'no' : 'else'}${no.of.replace(/^.*(?=@)/, '')}` : 'ask'

const claimsIn = ({ problems, remarks, close = [] }: Report): Claim[] => [
  ...problems,
  ...remarks,
  ...close,
]

/** A person who hears one version after another, and is asked about each time of all that is said of it. */
function person() {
  const { host, call, made, reel, blindReel } = talk()
  const tell = async (words: JsonObject): Promise<void> => {
    const { text, failed } = await call(words)
    if (failed) throw new Error(text)
  }
  const noTo = async (its: Report, name: string) => noToIn(name, its, await verdictsOrNone(host))
  return {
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
    ): Promise<void> => {
      const { name } = await made(its.title, its)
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
    tell,
    /** All that they said so far is as it was kept before it said where each section begins. */
    keptBefore: async (): Promise<void> => {
      for (const { name, record } of (await host.records?.all('verdicts')) ?? []) {
        const report = Object.entries(record.report ?? {}).filter(([key]) => key !== 'sections')
        await host.records?.keep('verdicts', name, {
          ...record,
          report: Object.fromEntries(report),
        })
      }
    },
    /** What stands of what they said for each time of all that a report says, or for all of what has none. */
    left: async (its: Report, name = 'harbour-at-six@9'): Promise<string[]> => {
      const no = await noTo(its, name)
      return claimsIn(its).flatMap((claim) =>
        (claim.at ?? [undefined]).map((at) => inShort(no(claim, at))),
      )
    },
    /** The version that all of each claim has a no in. */
    denied: async (its: Report, name = 'harbour-at-six@9'): Promise<(string | undefined)[]> => {
      const no = await noTo(its, name)
      return claimsIn(its).map((claim) => deniedIn(claim, no))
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
    // What they say yes to is there, whatever they were asked.
    await hears(both(7, 8), { yes: [1] })
    expect(await left(both(8, 7))).toEqual(['ask'])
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

  it('leaves a yes to another place of the same section as it is', async () => {
    const { hears, tell, left } = person()
    const its = said({ remarks: [thirds([inBar(3), inBar(20)])] })
    await hears(its, { yes: [1] })
    // They answer one at a time, and the later answer is to the other place.
    await tell({ of: 'reel-of-harbour-at-six@1', no: [2] })
    expect(await left(its)).toEqual(['ask', 'ask'])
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
    const same = (...parts: readonly string[]): Report =>
      said({ remarks: [{ code: 'one_bar', said: 'the same bar', parts, at: [inBar(3)] }] })
    const one = person()
    const its = same('pad', 'bass')
    await one.hearsBlind(its, [found(its.remarks[0]), SPOILT, CLEAN], { yes: [2], no: [1, 3] })
    expect(await one.left(same('pad'))).toEqual(['no@1'])
    expect(await one.left(same('bass'))).toEqual(['no@1'])
    expect(await one.left(same('pad', 'keys'))).toEqual(['ask'])
    // Of two remarks by one code it is the one that has these words.
    const other = person()
    const low = said({ remarks: [thirds([inBar(3)], 'keys'), thirds([inBar(3)])] })
    await other.hearsBlind(low, [SPOILT, found(low.remarks[1]), CLEAN], { yes: [1], no: [2, 3] })
    expect(await other.left(low)).toEqual(['ask', 'no@1'])
  })

  it('is none to a note of one of several parts where nobody knows any more whose it was', async () => {
    const { hearsBlind, keptBefore, left } = person()
    const its = said(wrong([wrongAt(3), wrongAt(5, { part: 'keys' })], [3, 5]))
    await hearsBlind(its, [SPOILT, found(its.remarks[0]), CLEAN], { yes: [1], no: [2, 3] })
    expect(await left(its)).toEqual(['no@1', 'ask'])
    await keptBefore()
    expect(await left(its)).toEqual(['ask', 'ask'])
  })

  it('is one to all that is wrong there, and so to every question on it', async () => {
    const its = said({
      remarks: [
        { code: 'limited', said: 'its peaks are held down', at: [inBar(3)] },
        again('verse', [inBar(17)]),
      ],
    })
    const [limited, comes] = its.remarks
    const { hearsBlind, left } = person()
    await hearsBlind(its, [found(limited), found(comes), SPOILT, CLEAN], {
      yes: [3],
      no: [1, 2, 4],
    })
    const now = said({ remarks: [...its.remarks, again('chorus', [inBar(9)])] })
    expect(await left(now)).toEqual(['no@1', 'no@1', 'else@1'])
  })

  it('is a yes to whatever is wrong there, which has it asked about by its name', async () => {
    const { hears, hearsBlind, left } = person()
    const its = said({ remarks: [thirds([inBar(3)])] })
    await hears(its, { no: [1] })
    await hearsBlind(its, [SPOILT, found(its.remarks[0]), CLEAN], { yes: [1, 2], no: [3] })
    expect(await left(its)).toEqual(['ask'])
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
    expect(await left(now)).toEqual(['no@1', 'ask', 'no@1', 'ask', 'no@1'])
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

  it('goes with a complaint, which is of everybody where it names nobody', async () => {
    const { hears, tell, left } = person()
    const its = said({ remarks: [thirds([inBar(3)]), DARK] })
    await hears(its, { no: [1] })
    await tell({ of: 'harbour-at-six@1', fine: ['dark'] })
    expect(await left(its)).toEqual(['no@1', 'no@1'])
    // The report of the next one says none of it, and they hear both.
    await hears(said({}))
    await tell({ of: 'harbour-at-six@2', wrong: ['low_thirds', 'dark: the bass'] })
    expect(await left(its)).toEqual(['ask', 'ask'])
    // They name nobody with a code alone, whomever the report says it of by then.
    const other = person()
    await other.hears(its, { no: [1] })
    await other.hears(said({ remarks: [thirds([inBar(3)], 'keys')] }))
    await other.tell({ of: 'harbour-at-six@2', wrong: ['low_thirds'] })
    expect(await other.left(said({ remarks: [thirds([inBar(3)])] }))).toEqual(['ask'])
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
    const others: readonly Partial<NoteReport>[] = [
      { note: 'G#4' },
      { beat: 3 },
      { over: 'C6' },
      { part: 'keys', beat: 4 },
    ]
    for (const other of others) {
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
      ...whole
    }: Partial<WholeReport> & {
      readonly limited?: number
      readonly overLoudness?: number
    } = {},
  ): Report =>
    said(
      {
        remarks: [{ code, said: 'so far off', ...(code !== 'dark' && { at: [inBar(3)] }) }],
        piece: { ...PIECE, sections: SECTIONS, parts: PARTS.map(part), limited, overLoudness },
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
  it.each<[code: string, was: Report, less: Report, no: Report, further: Report]>([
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
      'over_full_scale',
      remark('over_full_scale', { peak: 4 }),
      remark('over_full_scale', { peak: 0.5 }),
      remark('over_full_scale', { peak: 7 }),
      remark('over_full_scale', { peak: 7.1 }),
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
      silent('silence_inside', 1.5),
      silent('silence_inside', 7.9),
      silent('silence_inside', 8.1),
    ],
  ])('is something further off than it was: %s', async (_, was, less, no, further) => {
    const { hears, tell, left } = person()
    await hears(was)
    const [{ code }] = claimsIn(was)
    await tell({ of: 'harbour-at-six@1', fine: [code] })
    expect([await left(less), await left(no), await left(further)]).toEqual([
      ...[['no@1'], ['no@1'], ['ask']],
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

  it('is a third part beside one of two that they were asked about', async () => {
    const { hears, tell, left } = person()
    const beside = (...others: readonly string[]): Report =>
      said({
        problems: others.map((other) => ({
          ...{ code: 'crowded_low_end', said: 'as strong', parts: ['pad', other] },
          at: [inBar(3)],
        })),
      })
    await hears(beside('lead'), { no: [1] })
    await hears(beside('bass'))
    await tell({ of: 'harbour-at-six@2', fine: ['crowded_low_end: the pad'] })
    expect(await left(beside('lead', 'bass', 'keys'))).toEqual(['no@1', 'no@2', 'ask'])
    // What they complain of is there, whatever else is.
    await tell({ of: 'harbour-at-six@2', wrong: ['crowded_low_end: the pad'] })
    expect(await left(beside('lead', 'bass', 'keys'))).toEqual(['ask', 'ask', 'ask'])
  })

  it('is no less than they said no to where there is no figure to go by', async () => {
    const { hears, left } = person()
    await hears(said({ problems: [hidden([inBar(3)], { measured: undefined })] }), { no: [1] })
    expect(await left(said({ problems: [hidden([inBar(3)], { measured: 0.001 })] }))).toEqual([
      'no@1',
    ])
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

describe('a no to a reel of a piece that was thrown away', () => {
  it('is one to that place, and to no note, since nobody knows which there were', async () => {
    const { hears, left } = person()
    const notes = wrong([wrongAt(3)], [3])
    const remarks = [thirds([inBar(3)]), ...(notes.remarks ?? [])]
    const its = said({ ...notes, problems: [hidden([inBar(3)])], remarks })
    await hears(its, { no: [1, 2, 3] }, false)
    expect(await left(its)).toEqual(['no@1', 'no@1', 'ask'])
  })

  it('is none to a part where they said it in words, since nobody knows whom those name', async () => {
    const { hears, tell, left } = person()
    const end: Remark = { code: 'sudden_end', said: 'it stops', at: [inBar(32)] }
    const its = said({ remarks: [thirds([inBar(3)]), end] })
    await hears(its, {}, false)
    await tell({ of: 'reel-of-harbour-at-six@1', fine: ['low_thirds: the lead', 'sudden_end'] })
    expect(await left(its)).toEqual(['ask', 'no@1'])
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

  it('of a sound in several variations are those that were said of all of it', async () => {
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
      const noTo = noToIn(name, its('sudden_end'), await verdictsOrNone(host))
      return its('sudden_end').remarks.map((claim) => deniedIn(claim, noTo))
    }
    // An answer to a reel does not say which of several it was cut from.
    expect([await no('door@2'), await no('door@2-1')]).toEqual([['door@1'], [undefined]])
    await call({ of: 'door@1', fine: ['sudden_end'] })
    expect([await no('door@2'), await no('door@2-1')]).toEqual([['door@1'], ['door@1']])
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
      deniedIn(its.remarks[0], noToIn(name, its, await verdictsOrNone(host)))
    await saysNoTo('steps@1-2')
    expect([await no('steps@2-1'), await no('steps@2-2')]).toEqual([undefined, 'steps@1'])
    expect(await no('steps@2')).toBeUndefined()
    // The first of them is the one that a sound with no other goes on from.
    await saysNoTo('steps@1-1')
    expect([await no('steps@2-1'), await no('steps@2')]).toEqual(['steps@1', 'steps@1'])
  })
})
