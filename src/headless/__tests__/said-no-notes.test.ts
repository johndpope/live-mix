// Where single notes are wrong a person hears those and no other ones. So what
// they said of a place is said of its notes, in that section: a wrong note that
// comes in another bar since is none that they said no to, and none that they
// heard. What is of how a part sounds goes by the part in that section.

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'

import { type JsonObject } from '../../core/json'
import { setAssetReader } from '../../dsp/assets'
import { type Moment, type Problem, type Remark, type Report } from '../report'
import { keepVerdict } from '../tools/keep-verdict'
import { makeMusic } from '../tools/make-music'
import { makeReel } from '../tools/make-reel'
import { measureAudio } from '../tools/measure-audio'
import { callTool, type HeadlessTool } from '../tools/tool'
import { partKnown, section, timeOf, toldOf } from './harmony-support'
import { inBar, listener, remarkAt, says, SECTIONS, wrongAt, wrongIn } from './said-no-support'
import { readAssetsFromSource } from './support'
import { hostOf } from './tools-support'
import { verdictsOrNone } from './verdicts-support'

vi.setConfig({ testTimeout: 120_000, hookTimeout: 120_000 })
beforeAll(readAssetsFromSource)
afterAll(() => setAssetReader(undefined))

type Code = Problem['code'] | Remark['code']

/** A place where these notes are wrong, the one that gives way first, with the chord that one alone lies outside of. A report from before names none. */
const notes = (bar: number, names?: string, over?: string): Moment =>
  inBar(bar, {
    ...(names !== undefined && { notes: names.split(' ') }),
    ...(over !== undefined && { over }),
  })

const REMARKS: readonly Code[] = ['close_tones', 'low_thirds', 'drum_off_key', 'muddy_pedal']

/** A report of a part with something wrong at these places, and of as many as are measured. */
const told = (code: Code, at: readonly Moment[], measured = at.length): Report =>
  REMARKS.includes(code)
    ? says({ remarks: [remarkAt(code as Remark['code'], at)] })
    : says({ problems: [wrongAt(code as Problem['code'], at, { measured, wanted: 0 })] })

/** What stands for each of some places after one that they said no to, and after one that they said yes to. */
async function afterwards(
  code: Code,
  was: Moment,
  ...now: readonly Moment[]
): Promise<readonly (readonly string[])[]> {
  const answered = async (answer: 'no' | 'yes'): Promise<string[]> => {
    const { hears, left } = listener()
    await hears(told(code, [was]), { [answer]: [1] })
    return (await Promise.all(now.map((at) => left(told(code, [at]))))).flat()
  }
  return [await answered('no'), await answered('yes')]
}

describe('what they said of a place where single notes are wrong', () => {
  it.each<[code: Code, notes: string, others: string, over?: string]>([
    ['clash', 'Eb4 D4', 'C#5 D4'],
    ['clash_in_part', 'Db3 C3', 'E3 Eb3'],
    ['overtone_clash', 'C#2 G3', 'D2 G#3'],
    ['close_tones', 'C4 B4', 'F4 E4'],
    ['tone_outside', 'Ab4', 'F#4', 'Dm'],
  ])('is said of those notes in that section: %s', async (code, its, others, over) => {
    expect(
      await afterwards(
        code,
        notes(2, its, over),
        ...[notes(2, its, over), notes(6, its, over)],
        ...[notes(7, others, over), notes(2, others, over)],
        ...[notes(10, its, over), notes(10, others, over)],
      ),
    ).toEqual([
      // In another section it is another place like it, which is asked about once nothing else is left.
      ['no@1', 'no@1', 'ask', 'ask', 'else@1', 'ask'],
      ['yes@1', 'yes@1', 'ask', 'ask', 'ask', 'ask'],
    ])
  })

  it('is said of them however they are written, and whichever of the two gives way', async () => {
    const [no, yes] = [
      ['no@1', 'no@1'],
      ['yes@1', 'yes@1'],
    ]
    const those = [notes(6, 'D#3 D3'), notes(6, 'D3 Eb3')]
    expect(await afterwards('clash_in_part', notes(2, 'Eb3 D3'), ...those)).toEqual([no, yes])
    // An octave higher it is another sound.
    expect(await afterwards('clash_in_part', notes(2, 'Eb3 D3'), notes(6, 'Eb4 D4'))).toEqual([
      ['ask'],
      ['ask'],
    ])
  })

  it('is said of a note by itself over that chord, or in that bar', async () => {
    const was = notes(2, 'Ab4', 'Dm')
    expect(
      await afterwards('tone_outside', was, notes(6, 'Ab4', 'G7'), notes(2, 'Ab4', 'Dm7')),
    ).toEqual([
      ['else@1', 'no@1'],
      ['ask', 'yes@1'],
    ])
    // Where no chord is written nobody knows that it is the same.
    const alone = [notes(6, 'Ab4'), notes(2, 'Ab4')]
    expect(await afterwards('tone_outside', notes(2, 'Ab4'), ...alone)).toEqual([
      ['else@1', 'no@1'],
      ['ask', 'yes@1'],
    ])
    // One that lies outside is told with what rubs in its part as well.
    expect(await afterwards('clash', was, notes(6, 'Ab4', 'Dm'), notes(6, 'Ab4 G4'))).toEqual([
      ['no@1', 'ask'],
      ['yes@1', 'ask'],
    ])
  })

  it('is said of the wrong one in that bar in whichever octave, and by itself as well', async () => {
    // How loud each of them is decides which is told, and a piece that is not made yet has only a guess at that.
    const octaves = [notes(2, 'Bb2 A4'), notes(2, 'A#1 A3'), notes(6, 'Bb2 A4')]
    expect(await afterwards('clash', notes(2, 'Bb2 A3'), ...octaves)).toEqual([
      ['no@1', 'no@1', 'ask'],
      ['yes@1', 'yes@1', 'ask'],
    ])
    const alone = [notes(2, 'F#3', 'G'), notes(6, 'F#3', 'G'), notes(2, 'G3', 'F#m')]
    expect(await afterwards('clash', notes(2, 'F#3 G3'), ...alone)).toEqual([
      ['no@1', 'ask', 'ask'],
      ['yes@1', 'ask', 'ask'],
    ])
  })

  it('is said of none that is beside it now and was not told then', async () => {
    const others = [notes(2, 'C#4 C4'), notes(2, 'C#4 D#4')]
    expect(await afterwards('clash', notes(2, 'C#4 D4'), ...others)).toEqual([
      ['ask', 'ask'],
      ['ask', 'ask'],
    ])
    expect(await afterwards('clash', notes(2, 'F#3', 'G'), notes(2, 'F#3 G3'))).toEqual([
      ['ask'],
      ['ask'],
    ])
  })

  it('goes by the bar of the section where one of the two reports is from before and names none', async () => {
    const [before, since] = [notes(2), notes(2, 'Eb4 D4')]
    const bars = (names?: string): readonly Moment[] => [2, 6, 10].map((bar) => notes(bar, names))
    for (const [was, now] of [
      [before, bars('Eb4 D4')],
      [since, bars()],
      [before, bars()],
    ] as const) {
      expect(await afterwards('clash', was, ...now)).toEqual([
        ['no@1', 'else@1', 'else@1'],
        ['yes@1', 'ask', 'ask'],
      ])
    }
  })

  it('has a reel ask about other notes in their turn, and about the same ones elsewhere last', async () => {
    const { hears, asks } = listener()
    await hears(told('clash', [notes(2, 'Eb4 D4'), notes(4, 'Eb4 D4')]), { no: [1, 2] })
    expect(await asks(told('clash', [notes(10, 'Eb4 D4'), notes(7, 'C#5 D4')]))).toEqual([7, 10])
  })

  it.each<Code>([
    ...(['chord_rings_on', 'out_of_tune', 'unwritten_notes'] as const),
    ...(['low_thirds', 'drum_off_key', 'muddy_pedal'] as const),
  ])('is said of the part in that section where it is how that sounds: %s', async (code) => {
    const now = [notes(7, 'C#5 D4'), notes(10, 'Eb4 D4')]
    expect(await afterwards(code, notes(2, 'Eb4 D4'), ...now)).toEqual([
      ['no@1', 'else@1'],
      ['yes@1', 'ask'],
    ])
  })
})

describe('what they said of a part that gives way to others', () => {
  /** A report in which it does so to these, at these places. */
  const givesWayTo = (others: readonly string[], ...at: readonly Moment[]): Report =>
    wrongBeside('clash', others, at)
  const wrongBeside = (
    code: Problem['code'],
    others: readonly string[],
    at: readonly Moment[],
  ): Report => says({ problems: [wrongAt(code, at, { parts: ['voice', ...others], measured: 1 })] })
  /** What stands of it after a no and after a yes, each of them to the place in a reel and in words. */
  const stands = async (was: Report, now: Report): Promise<readonly string[]> => {
    const { hears, left } = listener()
    const each: string[] = []
    for (const said of ['no', 'yes'] as const) {
      const asked = listener()
      await asked.hears(was, { [said]: [1] })
      const told = listener()
      await told.hears(was)
      await told.tell({ [said === 'no' ? 'fine' : 'wrong']: [`${was.problems[0].code}: voice`] })
      each.push(...(await asked.left(now)), ...(await told.left(now)))
    }
    await hears(now)
    expect(await left(now)).toEqual(['ask'])
    return each
  }
  const HOLDS = ['no@1', 'no@1', 'yes@1', 'yes@1']
  const ASKED = ['ask', 'ask', 'ask', 'ask']
  const [two, more] = [['keys'], ['keys', 'pad']]

  it('is said of the same notes in that section, whichever parts it gives way to', async () => {
    const [here, there] = [2, 6].map((bar) => notes(bar, 'F#3 G3'))
    const [toKeys, toPad] = [
      { ...here, parts: ['voice', 'keys'] },
      { ...there, parts: ['voice', 'pad'] },
    ]
    for (const [was, now] of [
      [givesWayTo(two, here), givesWayTo(more, toKeys)],
      [givesWayTo(more, toKeys), givesWayTo(two, there)],
      [givesWayTo(more, toKeys), givesWayTo(['pad', 'keys'], toPad)],
    ] as const) {
      expect(await stands(was, now)).toEqual(HOLDS)
    }
    const others = { ...here, notes: ['C#4', 'D4'], parts: ['voice', 'keys'] }
    expect(await stands(givesWayTo(two, here), givesWayTo(more, others))).toEqual(ASKED)
  })

  it('is said of it alone where the question names no other part', async () => {
    const [was, now] = [['keys'], ['pad']].map((others) =>
      wrongBeside('chord_rings_on', others, [notes(2, 'F#3 G3')]),
    )
    expect(await stands(was, now)).toEqual(HOLDS)
  })

  it('is said of two of them at least where one of the two reports names no notes', async () => {
    const [at, since] = [notes(2), notes(2, 'F#3 G3')]
    expect(await stands(givesWayTo(two, at), givesWayTo(more, at))).toEqual(HOLDS)
    expect(await stands(givesWayTo(['pad', 'keys'], at), givesWayTo(two, since))).toEqual(HOLDS)
    expect(await stands(givesWayTo(two, at), givesWayTo(['pad'], at))).toEqual(ASKED)
    expect(await stands(givesWayTo(two, at), givesWayTo(['pad'], since))).toEqual(ASKED)
    expect(await stands(givesWayTo(more, at), givesWayTo(['pad', 'bass'], at))).toEqual(ASKED)
    expect(await stands(givesWayTo([], at), givesWayTo(two, at))).toEqual(ASKED)
    // One that names no time either.
    const untimed = (other: string): Report =>
      says({ problems: [{ code: 'clash', said: 'as it was measured', parts: ['voice', other] }] })
    const { hears, tell, left } = listener()
    await hears(untimed('keys'))
    await tell({ fine: ['clash: voice'] })
    expect([await left(untimed('keys')), await left(untimed('pad'))]).toEqual([['no@1'], ['ask']])
  })
})

describe('what they said in words of all that a report tells of such a thing', () => {
  /** What stands for each place of a second version, after these words on the first. */
  const after = async (words: JsonObject, was: Report, now: Report): Promise<string[]> => {
    const { hears, tell, left } = listener()
    await hears(was)
    await tell(words)
    return left(now)
  }
  const FINE = { fine: ['clash: voice'] }
  const WRONG = { wrong: ['clash: voice'] }
  const now = told('clash', [notes(5, 'Eb4 D4'), notes(6, 'Eb4 D4'), notes(7, 'C#5 D4')])

  it.each<[what: string, was: Report]>([
    ['two', told('clash', [notes(2, 'Eb4 D4'), notes(4, 'Eb4 D4')])],
    [
      'three',
      told(
        'clash',
        [2, 3, 4].map((bar) => notes(bar, 'Eb4 D4')),
      ),
    ],
    // Of those that begin in one bar it has the worst alone.
    ['two of three', told('clash', [notes(2, 'Eb4 D4'), notes(4, 'Eb4 D4')], 3)],
  ])('is said of the notes at each of its places where it has all of them: %s', async (_, was) => {
    expect(await after(FINE, was, now)).toEqual(['no@1', 'no@1', 'ask'])
    expect(await after(WRONG, was, now)).toEqual(['yes@1', 'yes@1', 'ask'])
  })

  it('is held against how often those are heard in all of it, in whichever section', async () => {
    const heardIn = (...bars: readonly number[]): Report =>
      told(
        'clash',
        bars.map((bar) => notes(bar, 'Eb4 D4')),
      )
    expect(await after(FINE, heardIn(2, 10, 12), heardIn(2, 4, 12))).toEqual([
      ...['no@1', 'no@1', 'no@1'],
    ])
    expect(await after(FINE, heardIn(2), heardIn(2, 12))).toEqual(['ask', 'ask'])
    // In the same bar of a section that is played twice it is another octave of them as well.
    const twice = [1, 9].map((bar, index) => ({ ...SECTIONS[index], name: 'A', bar }))
    const at = [notes(2, 'Bb2 A3'), { ...notes(10, 'Bb2 A4'), section: 'A' }]
    const both = says({ problems: [wrongAt('clash', at, { measured: 2, wanted: 0 })] }, twice)
    expect(await after(FINE, told('clash', [at[0]]), both)).toEqual(['ask', 'ask'])
  })

  it('goes by how many there are where it had more than it keeps, since nobody knows them all', async () => {
    const was = (measured: number): Report =>
      told('clash', [notes(2, 'Eb4 D4'), notes(3, 'Eb4 D4'), notes(4, 'Eb4 D4')], measured)
    const [as, more] = [4, 9].map((measured) => told('clash', [notes(7, 'C#5 D4')], measured))
    expect([await after(FINE, was(4), as), await after(FINE, was(4), more)]).toEqual([
      ['no@1'],
      ['ask'],
    ])
    expect(await after(WRONG, was(4), as)).toEqual(['yes@1'])
  })

  it('is said of the section that they name, and there of its notes', async () => {
    const both = told('clash', [notes(2, 'Eb4 D4'), notes(10, 'C#5 D4')])
    const inA = { fine: ['clash: voice in A'] }
    const places = [
      notes(4, 'Eb4 D4'),
      notes(5, 'C#5 D4'),
      notes(12, 'Eb4 D4'),
      notes(13, 'C#5 D4'),
    ]
    const each = await Promise.all(
      places.map(async (at) => (await after(inA, both, told('clash', [at], 2)))[0]),
    )
    expect(each).toEqual(['no@1', 'ask', 'else@1', 'ask'])
  })

  it('goes by the bar where the report is from before and names no notes', async () => {
    expect(await after(FINE, told('clash', [notes(6), notes(4)]), now)).toEqual([
      ...['else@1', 'no@1', 'else@1'],
    ])
    // What has no figure and as many places as are kept can have had more.
    const close = (...bars: readonly number[]): Report =>
      told(
        'close_tones',
        bars.map((bar) => notes(bar, 'C4 B4')),
      )
    const other = told('close_tones', [notes(7, 'F4 E4')])
    const fine = { fine: ['close_tones'] }
    expect(await after(fine, close(2, 3), other)).toEqual(['ask'])
    expect(await after(fine, close(2, 3, 4), other)).toEqual(['no@1'])
  })
})

describe('a place that a report has of notes that are wrong', () => {
  /** What each place of one code names: its notes, and the chord of one by itself. */
  const namedIn = async (code: Code, ...of: Parameters<typeof toldOf>): Promise<string[]> => {
    const { problems, remarks } = await toldOf(...of)
    return [...problems, ...remarks]
      .filter((each) => each.code === code)
      .flatMap(({ at = [] }) => at)
      .map(({ notes: its = [], over }) => [its.join(' '), ...(over ? [over] : [])].join(' over '))
  }
  const IN_D = { key: 'D minor' }

  it('names the two of them, or one by itself with the chord that it is heard over', async () => {
    const play = {
      ...{ keys: '[D4 F4]:8 r:8', bass: 'D2:16', voice: 'Eb4:4 F#4:4 G#4:4 r:4' },
    }
    expect(await namedIn('clash', section('Dm | Dm | Dm | Dm', play, IN_D))).toEqual([
      ...['Eb4 D4', 'Gb4 F4', 'Ab4 over Dm'],
    ])
    const alone = { keys: '[D4 F4]:4', voice: 'G#4:4' }
    expect(await namedIn('tone_outside', section('Dm', alone, IN_D))).toEqual(['Ab4 over Dm'])
    expect(await namedIn('clash_in_part', section('Dm', { keys: '[C4 C#5]:4' }, IN_D))).toEqual([
      'Db5 C4',
    ])
    const seventh = { keys: '[C4 E4 G4]:4', voice: 'B4:4' }
    expect(await namedIn('close_tones', section('Cmaj7', seventh))).toEqual(['C4 B4'])
  })

  it('names them beside what a tune holds, and beside an overtone', async () => {
    const parts = {
      tune: { sound: 'flute', role: 'lead' },
      strings: { sound: 'tine-piano', role: 'pad' },
    }
    const A = { bars: 1, chords: 'Bbmaj7', play: { tune: 'Bb4:4', strings: 'A4:4' } }
    const held = { key: 'F major', parts, sections: { A } }
    expect(await namedIn('close_tones', held)).toEqual(['A4 Bb4'])
    // The third partial of the C#2 is a G#3, which lies 2 dB over the tone it rubs with.
    const low = partKnown('bass', [[37, 0, 4]], timeOf('A'))
    const loud = low.tones.map((tone) => ({
      ...tone,
      partialsBeside: tone.partialsBeside.map((_, index) => (index === 2 ? 2 : NaN)),
    }))
    const driven = section('A', { bass: 'C#2:4', voice: 'G3:4' }, { key: 'D major' })
    expect(await namedIn('overtone_clash', driven, { bass: { ...low, tones: loud } })).toEqual([
      'C#2 G3',
    ])
  })

  it('names none where it is the whole of a part that is wrong', async () => {
    const flat = section('Am | Am', { keys: '[A3 C4 E4]:8', voice: 'A4:8' })
    expect(await namedIn('out_of_tune', flat, { voice: [[68.6, 0, 8]] })).toEqual([''])
  })
})

describe('what a model is told of the next version', () => {
  it.each<[what: string, was: Report, answers: JsonObject, now: Report, line: string]>([
    [
      'after a no to a note by itself, of another one in another bar',
      told('tone_outside', [notes(2, 'Ab4', 'Dm')]),
      { no: [1] },
      told('tone_outside', [notes(7, 'Gb4', 'Dm')]),
      '1. tone_outside: as it was measured, at 0:12 (bar 7)',
    ],
    [
      'after a yes to two that rub, of two others in another bar',
      told('clash', [notes(2, 'Eb4 D4')]),
      { yes: [1] },
      told('clash', [notes(7, 'Db5 D4')]),
      '1. clash: as it was measured, at 0:12 (bar 7)',
    ],
    [
      'after a no in one section and a yes to all of the other, of as many of others where it was one',
      told('clash', [notes(12, 'Eb4 D4'), notes(2, 'Eb4 D4'), notes(10, 'Eb4 D4')], 6),
      { no: [2], yes: [1, 3] },
      told('clash', [notes(8, 'Db5 D4'), notes(3, 'Db5 D4'), notes(4, 'Db5 D4')], 6),
      '1. clash: as it was measured, worst at 0:14 (bar 8)',
    ],
  ])('says nothing of them, and has a reel ask: %s', async (_, was, answers, now, line) => {
    const { hears, asks, next, shown } = listener()
    await hears(was, answers)
    // It asks about two places of one kind at most.
    const bars = now.problems[0].at?.map(({ bar }) => bar)
    expect(await asks(now)).toEqual(bars?.slice(0, 2))
    await next(now)
    expect(wrongIn(await shown())).toEqual([line])
  })

  it('says that it is fine where the same notes are heard, in whatever bar', async () => {
    const { hears, asks, next, shown } = listener()
    await hears(told('clash', [notes(2, 'Eb4 D4')]), { no: [1] })
    const now = told('clash', [notes(6, 'Eb4 D4')])
    expect(await asks(now)).toEqual([])
    await next(now)
    expect(wrongIn(await shown())).toEqual([
      '1. clash: as it was measured, at 0:10 (bar 6) (the person said of harbour-at-six@1 that this is fine)',
    ])
  })

  it('is so from the first call to the last: a piece, a reel of it, a no and the next version', async () => {
    const host = hostOf()
    const say = async (tool: HeadlessTool, args: JsonObject): Promise<string[]> => {
      const { text, failed } = await callTool(tool, args, host)
      expect(failed, text).toBeUndefined()
      return text.split('\n')
    }
    /** Eight bars of A4 over a low D, of which one has another note. */
    const voice = (bar: number, note: string): string =>
      Array.from({ length: 8 }, (_, index) => (index + 1 === bar ? note : 'A4:4')).join(' | ')
    const [chords, bass] = ['Dm', 'D2:4'].map((each) => Array(8).fill(each).join(' | '))
    const piece = {
      ...{ title: 'Alone', tempo: 120, key: 'D minor' },
      parts: { bass: { sound: 'string-bass' }, voice: { sound: 'flute' } },
      sections: { A: { bars: 8, chords, play: { bass, voice: voice(2, 'Ab4:4') } } },
    }
    const inDoubt = async (of: string): Promise<string[]> =>
      (await say(makeReel, { of, blind: false })).filter((line) => line.includes('sound wrong'))
    expect(wrongIn(await say(makeMusic, { piece }))).toEqual([
      expect.stringMatching(/^1\. tone_outside: "voice" holds Ab4 over Dm .* bar 2, /),
    ])
    expect(await inDoubt('alone@1')).toEqual([
      '1. at 0:02 (bar 2): Does a note of the voice sound wrong here?',
    ])
    await say(keepVerdict, { of: 'reel-of-alone@1', no: [1] })
    const another = { sections: { A: { play: { voice: voice(7, 'F#4:4') } } } }
    expect(wrongIn(await say(makeMusic, { from: 'alone@1', change: another }))).toEqual([
      expect.stringMatching(/^1\. tone_outside: "voice" holds Gb4 over Dm [^(]*\(0:12\)[^(]*$/),
    ])
    expect(await inDoubt('alone@2')).toEqual([
      '1. at 0:12 (bar 7): Does a note of the voice sound wrong here?',
    ])
  })
})

describe('the notes of a place that they were asked about', () => {
  it('are kept with what they said, and told of a blind reel in no answer while it is open', async () => {
    const [first, second] = [notes(2, 'Ab4', 'Dm'), notes(6, 'Ab4', 'Dm')]
    const { host, hears, hearsBlind } = listener()
    await hears(told('tone_outside', [first]), { no: [1] })
    await hears(told('tone_outside', [second]))
    await hearsBlind(told('tone_outside', [second]))
    const reel = 'reel-of-harbour-at-six@2'
    for (const [tool, args] of [
      [keepVerdict, { of: reel, yes: [1] }],
      [keepVerdict, { of: reel }],
      [measureAudio, { of: reel }],
    ] as const) {
      const { text, data } = await callTool(tool, args, host)
      expect(JSON.stringify([text, data])).not.toMatch(/Ab4|Dm|bar/)
    }
    expect((await verdictsOrNone(host)).flatMap(({ labels }) => labels)).toMatchObject([
      { code: 'tone_outside', at: first },
    ])
    expect((await host.records?.all('reels'))?.map(({ record }) => record)).toMatchObject([
      { truth: [{ what: 'found', at: second }, { what: 'spoilt' }] },
    ])
  })
})
