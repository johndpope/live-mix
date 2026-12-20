// What a report says it did not look at: only what is true of that very piece,
// and in its text no more than one line: all of it the first time, and in the
// versions after that the notes in recordings alone, which a person can be asked.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type LoopFacts } from '../../library/fit'
import { type Made, type PartSound } from '../piece/format'
import {
  type GameReport,
  type ProblemCode,
  type RemarkCode,
  type Report,
  reportSound,
  reportText,
  type Unseen,
  UNSEEN,
  UNSEEN_SHORT,
  type UnseenCode,
  type WordsOptions,
} from '../report'
import { unseenLines } from '../report/unseen'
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

/** Of a rehearsal nothing counts here but that it is one. */
const GAME = {} as unknown as GameReport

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
const BREATH = recorded('breath', 'voice', 2, hiss(0.1))
const SAND = recorded('sand', 'texture', 4, hiss(0.1))

const reporter = new Reporter(PHRASE, RIFF, BREAK, RAIN, HORN, PLUCK, CLAP, BREATH, SAND)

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
  it('is the notes of each part that is a recording, where none is heard and nobody wrote them', async () => {
    const { report } = await reporter.of(
      piece({
        // Nobody wrote what is played in these three, and a tone is heard in each.
        singer: ['phrase', 'C4:4 | G4:4'],
        keys: ['riff', HELD],
        horn: ['horn', { cut: '0s-2s 2s-4s' }],
        // In these there is none.
        beat: ['break', HELD],
        roof: ['rain', HELD],
        breath: ['breath', 'C4:4 | G4:4'],
        sand: ['sand', { cut: '0s-2s 2s-4s' }],
        // These two are struck as it is written, once for each note.
        pluck: ['pluck', 'C5:4 | Eb5:4'],
        clap: ['clap', 'C4:2 C4:2 | C4:2 C4:2'],
      }),
    )
    expect(partsOf('recorded_notes', report.unseen ?? [])).toEqual([
      ...['beat', 'roof', 'breath', 'sand'],
    ])
    expect(partsOf('material', report.unseen ?? [])).toEqual([
      ...['singer', 'keys', 'horn', 'beat', 'roof', 'breath', 'sand', 'pluck', 'clap'],
    ])
    expect(reportText(report, { since: BEFORE })).toContain(
      '\nnot made out: the notes in "beat", "roof", "breath" and "sand", which are recordings. Ask the person whether they fit.\n',
    )
  })

  it('calls what was made here what it is, and counts as recorded only what has a recording in it', async () => {
    const effect = { as: 'sound effect', ofRecordings: false } as const
    const made = (id: string, as: Made): PartSound => ({
      ...recorded(id, 'effect', 1, hiss(0.3)),
      made: as,
    })
    const its = new Reporter(
      BREATH,
      ...[made('switch', effect), made('step', { ...effect, ofRecordings: true })],
      ...[made('gate', effect), made('tide', { as: 'piece', ofRecordings: false })],
    )
    const unseenBeside = async (...sounds: readonly string[]) => {
      const lines = sounds.map((id) => [id, [id, 'C4:4 | C4:4']] as const)
      const { report } = await its.of(
        piece({ keys: ['felt-piano', 'C4:4'], ...Object.fromEntries(lines) }),
      )
      const text = reportText(report, { since: BEFORE })
      const line = /^not made out: the notes in (.*)$/m.exec(text)?.[1]
      return { line, unseen: report.unseen ?? [] }
    }
    const alone = await unseenBeside('switch')
    expect(alone.line).toBe('"switch", which is a sound effect. Ask the person whether they fit.')
    // No microphone stood in a room for it, and nobody cut it out of anything.
    for (const code of ['rooms', 'material'] as const)
      expect(partsOf(code, alone.unseen)).toBeUndefined()
    const [two, all] = [
      await unseenBeside('switch', 'gate'),
      await unseenBeside('breath', 'switch', 'gate', 'step', 'tide'),
    ]
    expect(two.line).toBe(
      '"switch" and "gate", which are sound effects. Ask the person whether they fit.',
    )
    expect(all.line).toBe(
      '"breath", "switch", "gate" and 2 more, which are a recording, sound effects and a piece. Ask the person whether they fit.',
    )
    for (const code of ['rooms', 'material'] as const)
      expect(partsOf(code, all.unseen)).toEqual(['breath', 'step'])
  })

  it('is no note of a cymbal, which has none, whatever it is in the mix', async () => {
    const swell = recording(
      'swell',
      { seconds: 2, isCymbal: true, takes: () => Promise.resolve([take(2, hiss(0.2))]) },
      { made: { as: 'sound effect', ofRecordings: false } },
    )
    for (const role of ['effect', 'texture'] as const) {
      const its = new Reporter({ ...swell, role })
      const { report } = await its.of(
        piece({ keys: ['felt-piano', 'C4:4'], swell: ['swell', 'C4:4 | C4:4'] }),
      )
      expect(partsOf('recorded_notes', report.unseen ?? []), role).toBeUndefined()
    }
  })

  it('is no note of one that goes round, or is cut into pieces, either', async () => {
    const hats = recorded('hats', 'hats', 4, hiss(0.2), { loop: { ...LOOP, key: null } })
    const its = new Reporter(
      { ...hats, name: 'Hat Loop' },
      { ...recorded('ride', 'hats', 4, hiss(0.2)), name: 'Ride 3' },
    )
    const unread = async (sound: string, line: unknown) => {
      const { report } = await its.of(piece({ keys: ['felt-piano', 'C4:4'], it: [sound, line] }))
      return partsOf('recorded_notes', report.unseen ?? [])
    }
    expect(await unread('hats', HELD)).toBeUndefined()
    expect(await unread('ride', { cut: '0s-2s 2s-4s' })).toBeUndefined()
  })

  it('has no notes and no recordings in it where all of it is written for instruments', async () => {
    const { report } = await reporter.of(CLEAN_PIECES.waltz)
    const codes = (report.unseen ?? []).map(({ code }) => code)
    expect(codes).toEqual(['timing', 'one_speaker'])
    expect(reportText(report, { since: BEFORE })).not.toMatch(/looked at|not made out/)
    expect(reportText(report)).toContain('\nNobody looked at its timing or its parts in mono.\n')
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
    // In that one there is a tone, so its notes are known.
    expect(await codesOf('wash')).toEqual(['material'])
  })

  it('is what one speaker leaves of its parts, where its sides are not the same', async () => {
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
    /^(?:not made out|Nobody looked at).*/m.exec(reportText(its, options))?.[0]
  const lineOf = (...parts: readonly string[]): string | undefined =>
    lineIn(report([{ code: 'timing' }, { code: 'recorded_notes', parts }]), { since: BEFORE })

  it('says the first time all that is true of the piece, in one sentence', () => {
    const said = (...codes: readonly UnseenCode[]): string | undefined =>
      lineIn(ofPiece(codes.map((code) => ({ code, parts: ['loop'] }))))
    expect(said('timing')).toBe('Nobody looked at its timing.')
    expect(said('timing', 'one_speaker')).toBe('Nobody looked at its timing or its parts in mono.')
    expect(said('recorded_notes', 'timing', 'one_speaker')).toBe(
      'Nobody looked at its timing, its parts in mono or whether the notes in "loop" fit.',
    )
    expect(said('timing', 'one_speaker', 'hit_pitch')).toBe(
      'Nobody looked at its timing, its parts in mono or the tuning of its drums and hits.',
    )
    expect(said(...ALL)).toBe(
      'Nobody looked at its timing, its parts in mono, how the rooms of its recordings go together, the tuning of its drums and hits, how clean its recordings are or whether the notes in "loop" fit.',
    )
    // One in which nothing is heard has more to answer, and nothing is known of one from before it.
    for (const none of [ofPiece([]), ofPiece()]) expect(lineIn(none)).toBeUndefined()
  })

  it('has short words for each, which begin after "nobody looked at"', () => {
    expect(Object.keys(UNSEEN_SHORT)).toEqual(ALL)
    for (const code of ALL) {
      const said = lineIn(ofPiece([{ code, parts: ['loop'] }]))
      const short =
        code === 'recorded_notes' ? 'whether the notes in "loop" fit' : UNSEEN_SHORT[code]
      expect(said).toBe(`Nobody looked at ${short}.`)
    }
  })

  it('says all of it of what is measured, and nothing of a sound, whose two sides are told of', () => {
    for (const width of [-9, 200, null]) {
      const sound = { ...report(), whole: { ...WHOLE, width } }
      expect(lineIn(sound)).toBeUndefined()
      expect(lineIn(sound, { allUnseen: true })).toBeUndefined()
    }
    // Those of a game are told of by nobody. Where both are the same one speaker leaves all of it.
    const ofGame = (width: number | null): readonly string[] =>
      unseenLines({ ...report(), game: GAME, whole: { ...WHOLE, width } }, {}, true)
    expect(ofGame(-9)).toEqual(['Nobody looked at its sound in mono.'])
    expect(ofGame(null)).toEqual([])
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
      'Nobody looked at its timing or whether the notes in "singer" fit.',
    )
    expect(lineIn(report(), { ...stretch, codesSaid: ['timing'] })).toBe(
      'Nobody looked at whether the notes in "singer" fit.',
    )
    // A report from before this was kept says nothing of it.
    expect(lineIn(report(), { ...stretch, cutFrom: ofPiece() })).toBeUndefined()
  })

  it('leaves room in it for what the report says of one of them all the same', () => {
    const unseen: readonly Unseen[] = [
      ...([{ code: 'timing' }, { code: 'one_speaker' }] as const),
      { code: 'hit_pitch', parts: ['kick', 'clap'] },
      { code: 'material', parts: ['singer'] },
    ]
    const endOf = (
      found: Partial<Pick<Report, 'problems' | 'remarks'>>,
      codesSaid?: readonly string[],
      of = unseen,
    ): string | undefined => {
      const line = lineIn({ ...ofPiece(of), ...found }, { codesSaid })
      expect(line).toMatch(/^Nobody looked at its [^.]*\.$/)
      return /, but .*/.exec(line ?? '')?.[0]
    }
    const said = 'what it is'
    const problem = (code: ProblemCode, ...parts: readonly string[]) => ({
      problems: [{ code, said, parts }],
    })
    const remark = (code: RemarkCode, ...parts: readonly string[]) => ({
      remarks: [{ code, said, parts }],
    })
    const spoken = [
      ...[remark('off_the_beat', 'singer'), problem('gone_in_mono', 'keys')],
      ...[remark('drum_off_key', 'kick'), problem('clash', 'bass', 'kick')],
      ...[problem('tone_outside', 'clap'), remark('close_tones', 'keys', 'clap')],
      problem('overtone_clash', 'bass', 'clap'),
      ...[remark('held_noise', 'singer'), remark('ringing_stroke', 'keys', 'singer')],
    ]
    for (const found of spoken)
      expect(endOf(found), JSON.stringify(found)).toBe(', but for what the report says of them.')
    // What is said of other parts, or of something else, is nothing of these.
    const other = [
      ...[{}, remark('too_peaky'), problem('hidden_part', 'kick'), problem('clash', 'bass')],
      ...[remark('close_tones', 'keys', 'bass'), remark('held_noise', 'organ')],
    ]
    for (const found of other) expect(endOf(found), JSON.stringify(found)).toBeUndefined()
    // Nor is it of the ones that they spoke of, which are not in it.
    const strays = remark('off_the_beat', 'singer')
    expect(endOf(strays, ['timing'])).toBeUndefined()
    expect(endOf(strays, ['one_speaker'])).toBe(', but for what the report says of them.')
    expect(endOf(strays, [], [{ code: 'timing' }])).toBe(', but for what the report says of it.')
    const notes = { code: 'recorded_notes', parts: ['singer'] } as const
    expect(endOf(strays, [], [notes, { code: 'timing' }])).toMatch(/ says of them\.$/)
    // Of a stretch that is known from the report on all of the piece.
    const whole = { ...ofPiece(unseen), ...strays }
    expect(lineIn(report(), { allUnseen: true, cutFrom: whole })).toMatch(/ says of them\.$/)
  })

  it('names in it no part that is not heard or of whose notes they spoke', () => {
    const its = ofPiece([{ code: 'timing' }, { code: 'recorded_notes', parts: ['singer', 'roof'] }])
    const silent = { code: 'silent_part', said: '"roof" is not heard', parts: ['roof'] } as const
    const one = 'Nobody looked at its timing or whether the notes in "singer" fit.'
    expect(lineIn({ ...its, problems: [silent] })).toBe(one)
    const heard = 'They heard it.'
    expect(lineIn(its, { heard, saidOfNotes: ['roof'] })).toBe(one)
    expect(lineIn(its, { heard, saidOfNotes: [undefined] })).toBe('Nobody looked at its timing.')
  })

  it('names the parts, one or several', () => {
    expect(lineOf('singer')).toBe(
      'not made out: the notes in "singer", which is a recording. Ask the person whether they fit.',
    )
    expect(lineOf('singer', 'keys')).toBe(
      'not made out: the notes in "singer" and "keys", which are recordings. Ask the person whether they fit.',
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
      expect(all?.length).toBeLessThan(345)
    }
  })

  it('asks for no recording that is not heard, since nobody can say whether its notes fit', async () => {
    const quiet = await reporter.of({
      ...piece({
        beat: ['break', HELD],
        roof: ['rain', HELD],
        keys: ['felt-piano', 'C4:8'],
      }),
      // Where the piano is held down, what is turned down lies less far under it.
      mix: { loudness: -20 },
    })
    const [both, one, none] = [
      quiet.report,
      ...(await Promise.all(
        [['roof'], ['roof', 'beat']].map(async (off) => {
          const down = Object.fromEntries(off.map((name) => [name, { level: -60 }]))
          const parts = { ...down, keys: { level: 3 } }
          return (await reporter.changed(quiet.document, { parts })).report
        }),
      )),
    ]
    const asked = [both, one, none].map((its) => lineIn(its, { since: BEFORE }))
    expect(asked).toEqual([
      'not made out: the notes in "beat" and "roof", which are recordings. Ask the person whether they fit.',
      'not made out: the notes in "beat", which is a recording. Ask the person whether they fit.',
      undefined,
    ])
    // One that is covered is heard, and somebody can say it of that.
    const covered = { code: 'hidden_part', said: '"beat" is covered', parts: ['beat'] } as const
    const its = report([{ code: 'recorded_notes', parts: ['beat'] }])
    expect(lineIn({ ...its, problems: [covered] })).toBe(asked[1])
    // They were not made out all the same, and the report has both.
    expect(partsOf('recorded_notes', none.unseen ?? [])).toEqual(['beat', 'roof'])
    expect(none.problems.map(({ code }) => code)).toEqual(['silent_part', 'silent_part'])
  })

  it('asks nobody who heard it already, and names no part of whose notes they spoke', () => {
    const its = report([{ code: 'recorded_notes', parts: ['singer', 'roof', 'keys'] }])
    const lineWith = (saidOfNotes?: WordsOptions['saidOfNotes']): string | undefined =>
      lineIn(its, { heard: 'They heard it.', saidOfNotes })
    expect(lineWith()).toBe(
      'not made out: the notes in "singer", "roof" and "keys", which are recordings.',
    )
    expect(lineWith(['roof', 'singer'])).toBe(
      'not made out: the notes in "keys", which is a recording.',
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
