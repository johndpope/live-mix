// What a report says it did not look at: only what is true of that very piece,
// and in its text no more than one line: all of it the first time, and in the
// versions after that the notes in recordings alone, which a person can be asked.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type LoopFacts } from '../../library/fit'
import { type PartSound } from '../piece/format'
import {
  type Report,
  reportSound,
  reportText,
  type Unseen,
  UNSEEN,
  UNSEEN_SHORT,
  type UnseenCode,
  type WordsOptions,
} from '../report'
import { hiss, recording, take, tone } from './piece-support'
import { CLEAN_PIECES } from './report-pieces'
import { Reporter } from './report-support'
import { soundOfStrings } from './shelf-support'
import { readAssetsFromSource } from './support'

vi.setConfig({ testTimeout: 60_000 })

beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

/** A recording of so many seconds that sounds like `at`. */
const recorded = (
  id: string,
  role: PartSound['role'],
  seconds: number,
  at: (sec: number) => number,
  plays: { note?: number; loop?: LoopFacts | 'bed' } = {},
): PartSound =>
  recording(id, { seconds, takes: () => Promise.resolve([take(seconds, at)]), ...plays }, { role })

/** Two bars at 120. */
const LOOP: LoopFacts = { seconds: 4, tempo: 120, beats: 8, hits: true }

const PHRASE = recorded('phrase', 'voice', 2, tone(330, 0.2))
const RIFF = recorded('riff', 'chords', 4, tone(262, 0.2), {
  ...{ note: 60, loop: { ...LOOP, key: { root: 0, mode: 'minor' } } },
})
const BREAK = recorded('break', 'drums', 4, hiss(0.2), { loop: { ...LOOP, key: null } })
const RAIN = recorded('rain', 'texture', 4, hiss(0.1), { loop: 'bed' })
const HORN = recorded('horn', 'lead', 4, tone(440, 0.2), { note: 69 })
const PLUCK = recorded('pluck', 'pluck', 1, tone(523, 0.2), { note: 72 })
const CLAP = recorded('clap', 'snare', 0.3, hiss(0.4))

const reporter = new Reporter(PHRASE, RIFF, BREAK, RAIN, HORN, PLUCK, CLAP)

/** Two bars at 120 in C minor, of parts that play a sound each. */
const piece = (play: Readonly<Record<string, readonly [sound: string, line: unknown]>>) =>
  ({
    ...{ title: 'A test', tempo: 120, key: 'C minor' },
    parts: Object.fromEntries(Object.entries(play).map(([name, [sound]]) => [name, sound])),
    sections: {
      A: {
        bars: 2,
        play: Object.fromEntries(Object.entries(play).map(([name, [, line]]) => [name, line])),
      },
    },
  }) as unknown as JsonObject

const HELD = { hold: true }
/** The version that a piece was changed from. */
const BEFORE = { name: 'a-test@1', changes: [] }

const unseenIn = async (document: JsonObject): Promise<readonly Unseen[]> =>
  (await reporter.of(document)).report.unseen ?? []
const codesIn = async (document: JsonObject): Promise<UnseenCode[]> =>
  (await unseenIn(document)).map(({ code }) => code)
const partsOf = (code: UnseenCode, unseen: readonly Unseen[]): readonly string[] | undefined =>
  unseen.find((each) => each.code === code)?.parts

describe('what was not looked at in a piece', () => {
  it('is the notes of each part that is a recording, where nobody wrote what is played in it', async () => {
    const { report } = await reporter.of(
      piece({
        // Sung, and nobody knows on which note.
        singer: ['phrase', 'C4:4 | G4:4'],
        // The library knows the key of it, and not what is played in it.
        keys: ['riff', HELD],
        beat: ['break', HELD],
        roof: ['rain', HELD],
        // Two pieces of one long recording, wherever they were cut out of.
        horn: ['horn', { cut: '0s-2s 2s-4s' }],
        // These two are struck as it is written, once for each note.
        pluck: ['pluck', 'C5:4 | Eb5:4'],
        clap: ['clap', 'C4:2 C4:2 | C4:2 C4:2'],
      }),
    )
    expect(partsOf('recorded_notes', report.unseen ?? [])).toEqual([
      ...['singer', 'keys', 'beat', 'roof', 'horn'],
    ])
    expect(partsOf('material', report.unseen ?? [])).toEqual([
      ...['singer', 'keys', 'beat', 'roof', 'horn', 'pluck', 'clap'],
    ])
    expect(reportText(report, { since: BEFORE })).toContain(
      '\nnot looked at: the notes in "singer", "keys", "beat" and 2 more, which are recordings. Ask the person whether they fit.\n',
    )
  })

  it('has no notes and no recordings in it where all of it is written for instruments', async () => {
    const { report } = await reporter.of(CLEAN_PIECES.waltz)
    const codes = (report.unseen ?? []).map(({ code }) => code)
    expect(codes).toEqual(['timing', 'one_speaker'])
    expect(reportText(report, { since: BEFORE })).not.toContain(' looked at')
    expect(reportText(report)).toContain(
      '\nNobody looked at how it sounds from one small speaker, or whether it plays in time.\n',
    )
  })

  it('is the time things come in, where anything is struck', async () => {
    expect(await codesIn(piece({ keys: ['felt-piano', 'C4:4 | Eb4:4'] }))).toContain('timing')
    expect(await codesIn(piece({ horn: ['horn', { cut: '0s-2s 2s-4s' }] }))).toContain('timing')
    expect(await codesIn(piece({ organ: ['organ', { hold: 'C3' }] }))).not.toContain('timing')
  })

  it('is the time of a loop that has hits, though nobody wrote them, and of no other loop', async () => {
    const wash = recorded('wash', 'pad', 4, tone(262, 0.2), {
      loop: { ...LOOP, hits: false, key: null },
    })
    const its = new Reporter(BREAK, RAIN, wash)
    const codesOf = async (loop: string): Promise<UnseenCode[]> => {
      const { report } = await its.of(piece({ it: [loop, HELD] }))
      return (report.unseen ?? []).map(({ code }) => code)
    }
    expect(await codesOf('break')).toEqual(['recorded_notes', 'timing', 'material'])
    expect(await codesOf('rain')).toEqual(['recorded_notes', 'material'])
    expect(await codesOf('wash')).toEqual(['recorded_notes', 'material'])
  })

  it('is what one speaker leaves of it, where its sides are not the same', async () => {
    const alike = await reporter.of(piece({ singer: ['phrase', 'C4:4 | C4:4'] }))
    expect(alike.report.whole.width).toBeNull()
    expect(alike.report.unseen?.map(({ code }) => code)).not.toContain('one_speaker')
    const wide = await reporter.changed(alike.document, { parts: { singer: { pan: 0.8 } } })
    expect(wide.report.unseen?.map(({ code }) => code)).toContain('one_speaker')
  })

  it('is the rooms of its recordings, where they are played with something', async () => {
    const alone = piece({ singer: ['phrase', 'C4:4 | C4:4'] })
    expect(await codesIn(alone)).not.toContain('rooms')
    const over = piece({ singer: ['phrase', 'C4:4 | C4:4'], keys: ['felt-piano', 'C4:4 | C4:4'] })
    // It says which of its parts those are.
    expect((await unseenIn(over)).find(({ code }) => code === 'rooms')).toEqual({
      ...{ code: 'rooms', parts: ['singer'] },
    })
    const written = piece({ tines: ['tine-piano', 'C4:4 | C4:4'], keys: ['felt-piano', 'C4:8'] })
    expect(await codesIn(written)).not.toContain('rooms')
  })

  it('is whether drums and hits are in tune, where there is something to be in tune with', async () => {
    const drums = ['club-kit', { steps: { kick: 'x...x...x...x...|x...x...x...x...' } }] as const
    const keys = ['felt-piano', 'C4:4 | C4:4'] as const
    expect(partsOf('hit_pitch', await unseenIn(piece({ drums, keys })))).toEqual(['drums'])
    expect(await codesIn(piece({ drums }))).not.toContain('hit_pitch')
    expect(await codesIn(piece({ keys }))).not.toContain('hit_pitch')
    const whoosh = recorded('whoosh', 'effect', 1, hiss(0.3))
    const { report } = await new Reporter(whoosh).of(piece({ whoosh: ['whoosh', 'C4:8'], keys }))
    expect(partsOf('hit_pitch', report.unseen ?? [])).toEqual(['whoosh'])
  })

  it('is how good the recordings are, also those that an instrument plays', async () => {
    const bow = await soundOfStrings()
    const { report } = await new Reporter(CLAP, bow).of(
      piece({
        keys: ['felt-piano', 'C4:4 | C4:4'],
        clap: ['clap', 'C4:4 | C4:4'],
        bow: [bow.id, 'C4:4 | Eb4:4'],
      }),
    )
    const unseen = report.unseen ?? []
    expect(partsOf('material', unseen)).toEqual(['clap', 'bow'])
    // What a hit and an instrument play is written.
    expect(partsOf('recorded_notes', unseen)).toBeUndefined()
  })

  it('is nothing in a piece in which nothing is heard, which has more to answer', async () => {
    const nothing = recorded('nothing', 'voice', 1, () => 0)
    const { report } = await new Reporter(nothing).of(piece({ it: ['nothing', 'C4:4 | C4:4'] }))
    expect(report.problems.map(({ code }) => code)).toEqual(['silent'])
    expect(report.unseen).toEqual([])
  })

  it('is said of a piece alone: nobody can say it of a file', async () => {
    const { report } = await reportSound('A file', { audio: take(1, tone(440, 0.3)) })
    expect(report.unseen).toBeUndefined()
    const text = reportText(report, { found: true, allUnseen: true })
    expect(text.match(/looked at/g)).toEqual(['looked at'])
    expect(text).toMatch(
      / Nobody looked at its notes, at its timing, or for noise and clicks in it\.$/,
    )
  })
})

describe('the line a report has for it', () => {
  const ALL = Object.keys(UNSEEN) as UnseenCode[]
  const WHOLE: Report['whole'] = {
    ...{ seconds: 8, sampleRate: 48_000, channels: 2, loudness: -16, loudest: -12, peak: -1 },
    ...{ range: 3, width: -9, balance: [], silence: [0, 0] },
  }
  const report = (unseen?: readonly Unseen[]): Report => ({
    ...{ format: 1, title: 'A test', problems: [], remarks: [], whole: WHOLE },
    ...(unseen && { unseen }),
  })
  const ofPiece = (unseen?: readonly Unseen[]): Report => ({
    ...report(unseen),
    piece: {
      ...{ bars: 4, tempo: [96, 96], key: 'D minor', loop: false },
      asked: { loudness: -16, peak: -1 },
      ...{ limited: 0, sections: [], parts: [], outside: [], rubbing: [] },
    },
  })
  const lineIn = (its: Report, options?: WordsOptions): string | undefined =>
    /^(?:not|Nobody) looked at.*/m.exec(reportText(its, options))?.[0]
  const lineOf = (...parts: readonly string[]): string | undefined =>
    lineIn(report([{ code: 'timing' }, { code: 'recorded_notes', parts }]), { since: BEFORE })

  it('says the first time all that is true of the piece, in one sentence', () => {
    const said = (...codes: readonly UnseenCode[]): string | undefined =>
      lineIn(ofPiece(codes.map((code) => ({ code, parts: ['loop'] }))))
    expect(said('timing')).toBe('Nobody looked at whether it plays in time.')
    expect(said('timing', 'one_speaker')).toBe(
      'Nobody looked at how it sounds from one small speaker, or whether it plays in time.',
    )
    expect(said('recorded_notes', 'timing', 'one_speaker')).toBe(
      'Nobody looked at how it sounds from one small speaker, whether it plays in time, or the notes in "loop".',
    )
    expect(said('timing', 'one_speaker', 'hit_pitch')).toBe(
      'Nobody looked at how it sounds from one small speaker, or whether it plays in time and its drums and hits are in tune with the rest.',
    )
    expect(said(...ALL)).toBe(
      'Nobody looked at how it sounds from one small speaker, whether it plays in time, the rooms of its recordings go together, its drums and hits are in tune with the rest and its recordings are clean, or the notes in "loop".',
    )
    // One in which nothing is heard has more to answer, and nothing is known of one from before it.
    for (const none of [ofPiece([]), ofPiece()]) expect(lineIn(none)).toBeUndefined()
  })

  it('has short words for each, which begin after "nobody looked at"', () => {
    expect(Object.keys(UNSEEN_SHORT)).toEqual(ALL)
    for (const code of ALL) {
      const said = lineIn(ofPiece([{ code, parts: ['loop'] }]))
      const short = code === 'recorded_notes' ? 'the notes in "loop"' : UNSEEN_SHORT[code]
      expect(said).toBe(`Nobody looked at ${short}.`)
    }
  })

  it('says all of it of what is measured, and of a sound what can be known of one', () => {
    const sound = report()
    const mono = { ...sound, whole: { ...WHOLE, width: null } }
    // One that was only just made is told of as it was.
    expect(lineIn(sound)).toBeUndefined()
    const said = 'Nobody looked at how it sounds from one small speaker.'
    expect(lineIn(sound, { allUnseen: true })).toBe(said)
    expect(lineIn(mono, { allUnseen: true })).toBeUndefined()
    const its = ofPiece([{ code: 'timing' }, { code: 'one_speaker' }])
    expect(lineIn(its, { since: BEFORE })).toBeUndefined()
    expect(lineIn(its, { since: BEFORE, allUnseen: true })).toBe(lineIn(its))
  })

  it('says of a stretch of a piece what is true of all of it, and of the same parts', () => {
    const its = {
      ...ofPiece([{ code: 'timing' }, { code: 'recorded_notes', parts: ['singer', 'roof'] }]),
      problems: [{ code: 'silent_part', said: '"roof" is not heard', parts: ['roof'] } as const],
    }
    const stretch: WordsOptions = { allUnseen: true, cutFrom: its }
    expect(lineIn(report(), stretch)).toBe(
      'Nobody looked at whether it plays in time, or the notes in "singer".',
    )
    expect(lineIn(report(), { ...stretch, codesSaid: ['timing'] })).toBe(
      'Nobody looked at the notes in "singer".',
    )
    // A report from before this was kept says nothing of it.
    expect(lineIn(report(), { ...stretch, cutFrom: ofPiece() })).toBeUndefined()
  })

  it('names in it no part that is not heard or of whose notes they spoke', () => {
    const its = ofPiece([{ code: 'timing' }, { code: 'recorded_notes', parts: ['singer', 'roof'] }])
    const silent = { code: 'silent_part', said: '"roof" is not heard', parts: ['roof'] } as const
    const one = 'Nobody looked at whether it plays in time, or the notes in "singer".'
    expect(lineIn({ ...its, problems: [silent] })).toBe(one)
    const heard = 'They heard it.'
    expect(lineIn(its, { heard, saidOfNotes: ['roof'] })).toBe(one)
    expect(lineIn(its, { heard, saidOfNotes: [undefined] })).toBe(
      'Nobody looked at whether it plays in time.',
    )
  })

  it('names the parts, one or several', () => {
    expect(lineOf('singer')).toBe(
      'not looked at: the notes in "singer", which is a recording. Ask the person whether they fit.',
    )
    expect(lineOf('singer', 'keys')).toBe(
      'not looked at: the notes in "singer" and "keys", which are recordings. Ask the person whether they fit.',
    )
  })

  it('stays under two hundred characters, however many parts there are and however long their names', () => {
    const long = (n: number): string =>
      `${n} is as long as the name of a part can be in here`.slice(0, 48)
    for (const count of [1, 2, 3, 4, 5, 24, 200]) {
      const parts = Array.from({ length: count }, (_, n) => long(n + 1))
      const line = lineOf(...parts)
      expect(line).toContain('"1 is as long as the n..."')
      expect(line?.length).toBeLessThan(200)
      // The sentence of the first time has that and five more in it.
      const all = lineIn(ofPiece(ALL.map((code) => ({ code, parts }))))
      expect(all).toContain('"1 is as long as the n..."')
      expect(all?.length).toBeLessThan(330)
    }
  })

  it('asks for no recording that is not heard, since nobody can say whether its notes fit', async () => {
    const quiet = await reporter.of({
      ...piece({
        singer: ['phrase', 'C4:4 | G4:4'],
        roof: ['rain', HELD],
        keys: ['felt-piano', 'C4:8'],
      }),
      // Where the piano is held down, what is turned down lies less far under it.
      mix: { loudness: -20 },
    })
    const [both, one, none] = [
      quiet.report,
      ...(await Promise.all(
        [['roof'], ['roof', 'singer']].map(async (off) => {
          const down = Object.fromEntries(off.map((name) => [name, { level: -60 }]))
          const parts = { ...down, keys: { level: 3 } }
          return (await reporter.changed(quiet.document, { parts })).report
        }),
      )),
    ]
    const asked = [both, one, none].map((its) => lineIn(its, { since: BEFORE }))
    expect(asked).toEqual([
      'not looked at: the notes in "singer" and "roof", which are recordings. Ask the person whether they fit.',
      'not looked at: the notes in "singer", which is a recording. Ask the person whether they fit.',
      undefined,
    ])
    // One that is covered is heard, and somebody can say it of that.
    const covered = { code: 'hidden_part', said: '"singer" is covered', parts: ['singer'] } as const
    const its = report([{ code: 'recorded_notes', parts: ['singer'] }])
    expect(lineIn({ ...its, problems: [covered] })).toBe(asked[1])
    // They were not looked at all the same, and the report has both.
    expect(partsOf('recorded_notes', none.unseen ?? [])).toEqual(['singer', 'roof'])
    expect(none.problems.map(({ code }) => code)).toEqual(['silent_part', 'silent_part'])
  })

  it('asks nobody who heard it already, and names no part of whose notes they spoke', () => {
    const its = report([{ code: 'recorded_notes', parts: ['singer', 'roof', 'keys'] }])
    const lineWith = (saidOfNotes?: WordsOptions['saidOfNotes']): string | undefined =>
      lineIn(its, { heard: 'They heard it.', saidOfNotes })
    expect(lineWith()).toBe(
      'not looked at: the notes in "singer", "roof" and "keys", which are recordings.',
    )
    expect(lineWith(['roof', 'singer'])).toBe(
      'not looked at: the notes in "keys", which is a recording.',
    )
    // One that is of no such part is on all of them.
    for (const about of [undefined, 'bass']) expect(lineWith(['roof', about])).toBeUndefined()
  })

  it('is not there in later versions where the rest is true of every piece, and in a report from before it', () => {
    const its = ofPiece([{ code: 'timing' }, { code: 'one_speaker' }])
    expect(lineIn(its, { since: BEFORE })).toBeUndefined()
    expect(lineIn(ofPiece(), { since: BEFORE })).toBeUndefined()
    for (const none of [ofPiece(), report()]) {
      expect(reportText(none)).not.toMatch(/undefined|\n\n\n/)
    }
  })
})
