// A report as text: what comes first, what is left out, and how long it gets.

import { type ProfileReport } from '../report/profile-figures'
import { describe, expect, it } from 'vitest'

import {
  type Moment,
  type PartReport,
  type PieceReport,
  type Problem,
  type Remark,
  type Report,
  outlineText,
  reportText,
  UNSEEN,
  type UnseenCode,
} from '../report'
import { soundAsItComes } from '../piece/sounds'
import { type ToMend } from '../report/game'
import { clock } from '../report/say'
import { type FineBand, type SaidOf, type Score } from '../report/score'
import { type RemarkCode, type SectionReport } from '../report/types'
import { fileText } from './docs-pages'

const part = (name: string, more: Partial<PartReport> = {}): PartReport => ({
  ...{ name, sound: 'chamber-strings', role: 'pad', level: 0, loudness: -22.4, heard: 5.2 },
  ...{ range: ['D3', 'A4'], notes: 64, bars: 32, different: 8 },
  ...more,
})

const section = (
  name: string,
  bar: number,
  parts: readonly string[],
  more: Partial<SectionReport> = {},
): SectionReport => ({
  ...{ name, bar, bars: 8, startSec: bar * 2.5, endSec: bar * 2.5 + 20, loudness: -16.2 },
  ...{ notesPerBar: 24, parts, levels: Object.fromEntries(parts.map((each) => [each, -11.6])) },
  ...more,
})

function report(piece: Partial<PieceReport>, more: Partial<Report> = {}): Report {
  return {
    ...{ format: 1, title: 'Harbour at six', problems: [], remarks: [] },
    whole: {
      ...{ seconds: 101.2, sampleRate: 48_000, channels: 2, loudness: -16.1, loudest: -11 },
      ...{ peak: -1, range: 4.2, width: -14.6, silence: [0, 0] },
      balance: [-3.9, 2.4, 3.5, -2.1, -12.4, -16.6, -24],
    },
    piece: {
      ...{ bars: 40, tempo: [96, 96], key: 'D minor', loop: false },
      asked: { loudness: -16, peak: -1 },
      ...{ limited: 2.4, sections: [], parts: [], outside: [], rubbing: [] },
      ...piece,
    },
    ...more,
  }
}

const NAMES = ['keys', 'bass', 'drums', 'pad', 'lead', 'counter line', 'air', 'bells']
const parts = NAMES.map((name) => part(name))
const FORM = ['intro', 'verse', 'chorus', 'verse', 'chorus', 'bridge', 'chorus', 'outro']
const sections = FORM.map((name, n) => section(name, n * 8 + 1, NAMES))
const FULL = report({ parts, sections })

const problem = (n: number): Report['problems'][number] => ({
  code: 'hidden_part',
  said: `"${NAMES[n]}" is covered in verse and chorus: 5% of its loudness is left beside the rest, where 7% is the least, most of it lost to "pad" between 220 and 890 Hz`,
  ...{ parts: [NAMES[n], 'pad'], sections: ['verse', 'chorus'], measured: 0.05, wanted: 0.07 },
  try: { parts: { [NAMES[n]]: { level: 2 }, pad: { level: -3 } } },
})

describe('a time in a report', () => {
  it.each([
    [0, '0:00'],
    [59.4, '0:59'],
    [59.7, '1:00'],
    [119.6, '2:00'],
    [3599.8, '60:00'],
  ])('is %d seconds in minutes and whole seconds', (seconds, said) => {
    expect(clock(seconds)).toBe(said)
  })
})

describe('a report as text', () => {
  it('fits eight parts and five sections in a page, also with much to say', () => {
    expect(reportText(FULL).length).toBeLessThan(2400)
    const remark = (n: number): Report['remarks'][number] => ({
      code: 'same_again',
      said: `"${FORM[n]}" is played 3 times and is written once: one that is like it with a part less or a new line keeps it alive`,
    })
    const most = {
      ...FULL,
      problems: [0, 1, 2, 4, 5].map(problem),
      remarks: [0, 1, 2, 3, 4].map(remark),
    }
    const since = { name: '@3', changes: ['"keys" -2.0 dB against the rest', '2.4 s longer'] }
    const made = { since, kept: true }
    // No instrument with its preset has a longer name than this one.
    const sound = { sound: 'ringing-order', preset: 'Reeds round a chord' }
    const { piece } = report({ sections, parts: NAMES.map((name) => part(name, sound)) })
    const presets = { ...most, piece }
    expect(reportText(presets, made).length).toBeLessThan(3800)
    // Also in a first version, which says what nobody looked at.
    const unseen = (Object.keys(UNSEEN) as UnseenCode[]).map((code) => ({ code, parts: NAMES }))
    const first = reportText({ ...presets, unseen }, { kept: true })
    expect(first).toMatch(/^bells \| ringing-order: Reeds round a chord \|.*^Nobody looked at /ms)
    expect(first.length).toBeLessThan(3800)
    // Also where they said of all of it that it is fine, or of all but the worst time of each.
    const saidNo = (): string => 'harbour-at-six@12'
    expect(reportText(presets, { ...made, saidNo }).length).toBeLessThan(3800)
    const at = [83, 43, 123].map((seconds) => ({ seconds, bar: 40, section: 'chorus' }))
    const timed = {
      ...{ ...most, problems: most.problems.map((each) => ({ ...each, at })) },
      remarks: most.remarks.map((each) => ({ ...each, at })),
    }
    const saidThere = (_: unknown, moment?: Moment): string | undefined =>
      moment && moment !== at[0] ? 'harbour-at-six@12' : undefined
    // With as many times as that there is no room for the bars of them.
    const text = reportText(timed, { ...made, saidNo: saidThere })
    expect(text.match(/ that this is fine, here at 0:43 and 2:03\)$/gm)).toHaveLength(6)
    expect(text.length).toBeLessThan(3800)
    // Also where they heard each at that one time. With the others beside it there is no room for a place.
    const saidYes = () => [{ of: 'harbour-at-six@12', at: at[0] }]
    const heard = ' \\(the person heard this in harbour-at-six@12'
    const worst = reportText(timed, { ...made, saidYes })
    expect(worst.match(new RegExp(`${heard}, here at 1:23 \\(bar 40\\)\\)$`, 'gm'))).toHaveLength(6)
    expect(worst.length).toBeLessThan(3800)
    const both = reportText(timed, { ...made, saidYes, saidNo: saidThere })
    expect(both.match(new RegExp(`${heard}, and some of it is fine\\)$`, 'gm'))).toHaveLength(6)
    expect(both.length).toBeLessThan(3800)
    // Nothing is behind what they said nothing of then, and what is fine at some of its times has those.
    const [none, fine] = timed.problems
    const some = reportText(timed, {
      ...made,
      saidYes: (its) => (its === none || its === fine ? [] : saidYes()),
      saidNo: (its, moment) => (its === none ? undefined : saidThere(its, moment)),
    })
    const [ofNone, ofFine] = some.split('\n').filter((line) => /^\d\. /.test(line))
    expect(ofNone).toMatch(/, worst at 1:23 \(bar 40\)$/)
    expect(ofFine).toMatch(/ that this is fine, here at 0:43 and 2:03\)$/)
    expect(some.match(new RegExp(`${heard}, and some of it is fine\\)$`, 'gm'))).toHaveLength(4)
    expect(some.length).toBeLessThan(3800)
    // With so much else in it that it is too long without the places as well, it has every one.
    const changes = NAMES.map((name) => `"${name}" -2.0 dB against the rest`)
    const long = { ...made, since: { ...since, changes } }
    const all = reportText(timed, { ...long, saidYes, saidNo: saidThere })
    const places = `${heard}, here at 1:23 \\(bar 40\\), and said of harbour-at-six@12 that it is fine, here at 0:43 \\(bar 40\\) and 2:03 \\(bar 40\\)\\)$`
    expect(all.match(new RegExp(places, 'gm'))).toHaveLength(6)
  })

  it('begins with what was found, and with the change that answers it', () => {
    expect(reportText(FULL).split('\n')[0]).toBe(
      'Harbour at six: no problem found. 1:41, 40 bars, 96 BPM, D minor',
    )
    const [first, named, change] = reportText({ ...FULL, problems: [problem(0)] }).split('\n')
    expect(first).toMatch(/^Harbour at six: 1 problem\./)
    expect(named).toMatch(/^1\. hidden_part: "keys" is covered in verse and chorus/)
    const sent = /^ {3}change: (.*)$/.exec(change)?.[1] ?? ''
    expect(JSON.parse(sent)).toEqual(problem(0).try)
  })

  it('says of the whole what is known of it', () => {
    const line = (name: string, of: Report): string | undefined =>
      reportText(of)
        .split('\n')
        .find((each) => each.startsWith(name))
    const { whole } = FULL
    expect(line('whole', FULL)).toBe(
      'whole: -16.1 LUFS (asked -16), peak -1.0 dBTP, peaks held down 2.4 dB, range 4.2 LU, sides 14.6 dB under the middle',
    )
    const wide = report({ limited: 0 }, { whole: { ...whole, width: 3, range: null } })
    // That nothing was held down is a figure as well, and a line without it says that nobody looked.
    expect(line('whole', wide)).toBe(
      'whole: -16.1 LUFS (asked -16), peak -1.0 dBTP, peaks held down: none, sides 3.0 dB over the middle',
    )
    const file = (momentary?: number | null): string | undefined =>
      line('whole', { ...wide, whole: { ...wide.whole, momentary }, piece: undefined })
    expect(file(-13.2)).toBe(
      'whole: -16.1 LUFS, loudest moment -11.0 LUFS over 50 ms, -13.2 over 400 ms, peak -1.0 dBTP, sides 3.0 dB over the middle',
    )
    // One that is silent has no peak that could be held.
    const silent = { ...whole, loudness: null, peak: null, range: null, width: null }
    expect(line('whole', report({ limited: 0 }, { whole: silent }))).toBeUndefined()
    // One under 400 ms has no second figure, and a report from before it was kept has none either.
    for (const none of [null, undefined]) {
      expect(file(none)).toMatch(/, loudest moment -11\.0 LUFS over 50 ms, peak -1\.0 dBTP, /)
    }
    expect(line('balance', FULL)).toBe(
      'balance, in dB beside an even mix that is as loud: sub -3.9, bass +2.4, low mids +3.5, mids -2.1, upper mids -12.4, highs -16.6, air -24.0',
    )
    const balance = [null, 2.4, null, null, null, null, null]
    expect(line('balance', report({}, { whole: { ...whole, balance } }))).toBeUndefined()
    expect(line('Harbour', report({ loop: true }))).toMatch(/96 BPM, D minor, goes round$/)
  })

  it('says that a big section lost its lift where that is 1.5 dB and more, and what gives it back', () => {
    const lift = (liftLost?: number): string[] =>
      reportText(report({ liftLost }))
        .split('\n')
        .filter((each) => /lift|loudest two/.test(each))
    expect(lift(1.5)).toEqual([
      'lift: holding its peaks down took 1.5 dB from how far its loudest two seconds stand over the rest: ask for a lower "mix.loudness", or hold them down in the parts they come from',
    ])
    expect(lift(1.4)).toEqual([])
    // A report from before this was kept does not know it.
    expect(lift()).toEqual([])
  })

  it('says right under it what it goes through, where that is anything', () => {
    const under = (through?: PieceReport['through']): string | undefined => {
      const lines = reportText(report({ through })).split('\n')
      return lines[lines.findIndex((each) => each.startsWith('whole: ')) + 1]
    }
    const effects = ['ambient-eq', 'tape', 'saturator']
    const none = { turned: {}, inSections: [] }
    expect(under({ chain: 'Slow and wide', effects, ...none })).toBe(
      'mix: the chain "Slow and wide"',
    )
    const house = { chain: 'House and garage', effects }
    const turned = under({ ...house, turned: { 'ambient-eq.air': 3 }, inSections: [] })
    expect(turned).toBe(
      'mix: the chain "House and garage", with ambient-eq.air at 3 (1 in the chain)',
    )
    // It is the line that the docs print.
    expect(fileText('docs/pieces.md')).toContain(`\`${turned}\``)
    const both = { 'ambient-eq.air': 1.5, 'tape.drive': null }
    expect(under({ effects, turned: both, inSections: [] })).toBe(
      'mix: ambient-eq, tape and saturator, with ambient-eq.air at 1.5 and tape.drive that moves',
    )
    // A section that turns the same has its own word, so what was set over the whole is not heard in it.
    expect(under({ effects, turned: both, inSections: ['ambient-eq.air', 'saturator.mix'] })).toBe(
      'mix: ambient-eq, tape and saturator, with ambient-eq.air at 1.5 where no section turns it, tape.drive that moves and saturator.mix that sections turn',
    )
    expect(under({ effects, turned: {}, inSections: ['tape.drive'] })).toBe(
      'mix: ambient-eq, tape and saturator, with tape.drive that sections turn',
    )
    // Nothing is, or it was made before that was kept.
    expect(under()).toMatch(/^balance, /)
  })

  it('tells three problems in full and names the others', () => {
    const text = reportText({ ...FULL, problems: [0, 1, 2, 4].map(problem) })
    expect(text).toContain('3. hidden_part: "drums"')
    expect(text).toContain('\nand: hidden_part "lead"\n')
    expect(text).not.toContain('4. ')
  })

  it('tells a change that is too long to read in words alone', () => {
    const effects = Array.from({ length: 30 }, (_, n) => ({ device: `effect-number-${n}` }))
    const text = reportText({
      ...FULL,
      problems: [{ ...problem(0), try: { parts: { keys: { effects } } }, how: 'Cut it off below' }],
    })
    expect(text).not.toContain('change:')
    expect(text).toContain('   Cut it off below')
  })

  it('tells three remarks in full, and how many more there are', () => {
    const remarks = (['one_bar', 'narrow', 'limited', 'lopsided', 'all_play'] as const).map(
      (code) => ({ code, said: `this is ${code}` }),
    )
    const text = reportText({ ...FULL, remarks })
    expect(text).toContain('\nworth a look (one_bar, narrow and limited):\n- this is one_bar\n')
    expect(text).toContain('- this is limited\n- and 2 more in the report: lopsided and all_play')
  })

  it('tells one remark of each kind before another of a kind that was told', () => {
    const codes = ['rubbing_notes', 'rubbing_notes', 'low_thirds', 'muddy_pedal'] as const
    const remarks = codes.map((code, n): Remark => ({ code, said: `${n}: ${code}` }))
    const told = [
      'worth a look (rubbing_notes, low_thirds and muddy_pedal):',
      ...['- 0: rubbing_notes', '- 2: low_thirds', '- 3: muddy_pedal'],
    ]
    const linesOf = (text: string): string[] => {
      const lines = text.split('\n')
      const from = lines.findIndex((line) => line.startsWith('worth a look'))
      return lines.slice(from, from + 5)
    }
    const its = { ...FULL, remarks }
    expect(linesOf(reportText(its))).toEqual([...told, '- and 1 more in the report: rubbing_notes'])
    // In what was only checked as well, where nothing can be answered by a code yet.
    const { title, whole, piece } = FULL
    if (!piece) throw new Error('there is no piece in the report')
    expect(linesOf(outlineText({ title, seconds: whole.seconds, piece, remarks }))).toEqual([
      ...['worth a look:', ...told.slice(1), '- and 1 more: rubbing_notes'],
    ])
    // What they mostly do not hear is told after all that they do, and what is fine by them last.
    const seldom: Score = { rubbing_notes: { heard: 1, not: 4 } }
    expect(linesOf(reportText(its, { score: seldom })).slice(1, 4)).toEqual([
      ...['- 2: low_thirds', '- 3: muddy_pedal', '- 0: rubbing_notes (heard 1 time in 5)'],
    ])
    const saidNo = (each: Problem | Remark): string | undefined =>
      each === remarks[0] ? '@1' : undefined
    expect(linesOf(reportText(its, { saidNo })).slice(1, 4)).toEqual([
      ...['- 1: rubbing_notes', '- 2: low_thirds', '- 3: muddy_pedal'],
    ])
  })

  it('says where the rest can be read, where it is kept beside the file', () => {
    const remarks = (['one_bar', 'narrow', 'limited', 'lopsided'] as const).map((code) => ({
      ...{ code, said: `this is ${code}` },
    }))
    const its = { ...FULL, remarks }
    const more = { ...its, problems: [0, 1, 2, 4].map(problem) }
    const rest = (of: Report, kept?: boolean): string[] =>
      reportText(of, { kept })
        .split('\n')
        .filter((line) => /^(- )?and/.test(line))
    const there = 'whole under "report" in the .json beside its file'
    for (const problems of [[], [0, 1, 2].map(problem)]) {
      expect(rest({ ...its, problems }, true)).toEqual([`- and 1 more, ${there}: lopsided`])
    }
    // It is said once.
    expect(rest(more, true)).toEqual([
      `and, ${there}: hidden_part "lead"`,
      '- and 1 more there: lopsided',
    ])
    for (const kept of [undefined, false]) {
      expect(rest(more, kept)).toEqual([
        ...['and: hidden_part "lead"', '- and 1 more in the report: lopsided'],
      ])
    }
  })

  it('says who plays, or who rests where those are fewer', () => {
    const text = reportText(
      report({
        parts,
        sections: [
          section('A', 1, NAMES),
          section('B', 9, NAMES.slice(1)),
          section('C', 17, ['keys', 'bass']),
          section('D', 25, []),
        ],
      }),
    )
    const plays = (name: string): string | undefined =>
      new RegExp(`^${name} \\|.*\\| (.*)$`, 'm').exec(text)?.[1]
    expect(['A', 'B', 'C', 'D'].map(plays)).toEqual([
      ...['all', 'all but keys', 'keys and bass', 'nobody'],
    ])
  })

  it('lists a section once, with each place it is played at', () => {
    const text = reportText(FULL)
    expect(text.match(/^chorus \|/gm)).toHaveLength(1)
    expect(text).toContain('chorus | 8 | bar 17 (0:43), bar 33 (1:23) and bar 49 (2:03) |')
  })

  it('says how clear a part is beside the others', () => {
    const clear = (more: Partial<PartReport>): string | undefined =>
      reportText(report({ parts: [part('it', more)] }))
        .split('\n')
        .find((line) => line.startsWith('it |'))
        ?.split(' | ')[4]
    expect(clear({ heard: 4.2 })).toBe('clear')
    expect(clear({ heard: 2 })).toBe('behind')
    expect(clear({ heard: 1.1 })).toBe('faint')
    expect(clear({ heard: 12, loudness: -70 })).toBe('not')
    expect(clear({ heard: 0, loudness: null })).toBe('not')
    expect(clear({ heard: 12, loudness: -70, withSpaces: -40 })).toBe('clear')
  })

  it('says what a part comes to with its spaces, where it is heard through those alone', () => {
    const loud = (more: Partial<PartReport>): string | undefined =>
      /^it \|.*$/m.exec(reportText(report({ parts: [part('it', more)] })))?.[0].split(' | ')[3]
    expect(loud({ loudness: -57.6 })).toBe('-57.6')
    expect(loud({ loudness: -57.6, withSpaces: -36 })).toBe('-57.6, -36.0 with its spaces')
    expect(loud({ loudness: null, withSpaces: -36 })).toBe('silent, -36.0 with its spaces')
    const peaks = { section: 'chorus', over: 6 }
    expect(loud({ loudness: -57.6, withSpaces: -36, peaks })).toBe(
      '-57.6, -36.0 with its spaces, peaks 6 dB over the rest in chorus',
    )
  })

  it('says how loud each part is in each section, where there are several', () => {
    const levels = (of: Report): string[] => {
      const lines = reportText(of).split('\n')
      const from = lines.findIndex((line) => line.startsWith('each part in each section'))
      return from < 0 ? [] : lines.slice(from + 1, from + 4)
    }
    const verse = section('verse', 1, ['keys', 'bass'], { levels: { keys: -6.5, bass: -0.4 } })
    const last = section('end', 9, ['keys'], { levels: { keys: null } })
    // A hand, or what rings on from before, makes it a little softer the second time.
    const again = section('verse', 17, ['keys', 'bass'], { levels: { keys: -8, bass: -1.4 } })
    const two = [part('keys'), part('bass')]
    expect(levels(report({ parts: two, sections: [verse, last, again] }))).toEqual([
      ...['part | verse | end', 'keys | -6 | silent', 'bass | 0 | .'],
    ])
    expect(levels(report({ parts: two, sections: [verse, again] }))).toEqual([])
  })

  it('says how loud a section is the two times that are furthest apart, where it is not as loud each time', () => {
    const played = (loudness: readonly (number | null)[]): string => {
      const text = reportText(
        report({
          parts: [part('keys'), part('bass')],
          sections: loudness.flatMap((each, n) => [
            section('verse', 16 * n + 1, ['keys'], { loudness: each, levels: { keys: each } }),
            section('chorus', 16 * n + 9, ['bass'], { levels: { bass: -3 } }),
          ]),
        }),
      )
      const [verse, , keys] = text.split('\n').filter((line) => /^(verse|keys) \|/.test(line))
      return [verse.split(' | ')[3], keys.split(' | ')[1]].join(', ')
    }
    expect(played([-20, -19.2, -18.6])).toBe('-20.0, -20')
    // Something grows over the whole piece, falls, or comes and goes.
    expect(played([-24, -19, -14.6])).toBe('-24.0 to -14.6, -24 to -15')
    expect(played([-14.6, -19, -24])).toBe('-14.6 to -24.0, -15 to -24')
    expect(played([-19, -24, -14.6])).toBe('-24.0 to -14.6, -24 to -15')
    expect(played([null, -30, -14.6])).toBe('silent to -14.6, silent to -15')
    expect(played([null, null, null])).toBe('silent, silent')
  })

  it('says what a part plays: notes, drums, pieces of a recording, or none of them', () => {
    const text = reportText(
      report({
        parts: [
          part('tune'),
          part('low', { range: ['C2', 'C2'], notes: 0, different: 1 }),
          part('kit', { range: undefined, drums: ['kick', 'snare', 'hat', 'clap', 'rim'] }),
          part('rain', { range: undefined, notes: 0 }),
          part('break', { range: undefined, notes: 0, pieces: 12 }),
          part('horn', { notes: 4, pieces: 1, inside: 1 }),
          part('voice', { range: undefined, notes: 0, pieces: 14, inside: 9 }),
          part('whole', { range: undefined, notes: 0, pieces: 6, inside: 0 }),
        ],
      }),
    )
    expect(text).toContain('| 64 | D3 to A4 | 32, 8 different')
    expect(text).toContain('| held | C2 | 32, all alike')
    expect(text).toContain('| 64 | kick, snare, hat and 2 more |')
    expect(text).toContain('| held | - |')
    expect(text).toContain('| 12 pieces | - |')
    expect(text).toContain('| 4 and 1 piece, 1 begins inside a phrase | D3 to A4 |')
    expect(text).toContain('| 14 pieces, 9 begin inside a phrase | - |')
    expect(text).toContain('| 6 pieces | - |')
  })

  it('names what a part plays by what it is turned down by, however long that is', () => {
    const cell = (sound: string, preset?: string | null): string | undefined =>
      reportText(report({ parts: [part('keys', { sound, preset })] }))
        .split('\n')
        .find((line) => line.startsWith('keys |'))
        ?.split(' | ')[1]
    expect(cell('ladder-bass', 'Warm growl')).toBe('ladder-bass: Warm growl')
    expect(cell('ringing-order', 'Reeds round a chord')).toBe('ringing-order: Reeds round a chord')
    // By its own name an instrument is turned down with all of its presets, also where it plays the one it comes with.
    expect(cell('ladder-bass', soundAsItComes('ladder-bass'))).toBe('ladder-bass: Sequence bass')
    // Some come with settings that no preset has. Another name than its own is there for none of those.
    expect(soundAsItComes('drum-kit')).toBeUndefined()
    expect(cell('drum-kit', 'Brushed')).toBe('drum-kit: Brushed')
    expect(cell('drum-kit', null)).toBe('drum-kit')
    // A preset of the bank and a recording have no presets, also where an effect has the id of the first.
    expect(cell('crystal-pad-drift', 'Drift')).toBe('crystal-pad-drift')
    expect(cell('overtone-singer', 'Drift')).toBe('overtone-singer')
    expect(cell('footsteps-on-a-wet-wooden-stair@12')).toBe('footsteps-on-a-wet-wooden-stair@12')
  })

  it('says that a rhythm goes round, and how often where that is not all the time', () => {
    const figure = { bars: 2, row: 'x..x..x.........|..x...x...x.....', stretches: 16 }
    const said = (counts: { same: number; near: number; again: number }, different = 8) => {
      const text = reportText(
        report({ parts: [part('keys', { different, figure: { ...figure, ...counts } })] }),
      )
      return text
        .split('\n')
        .find((line) => line.startsWith('keys |'))
        ?.split(' | ')
        .at(-1)
    }
    expect(said({ same: 16, near: 16, again: 16 })).toBe('32, 8 different, 2-bar figure')
    // One stroke more or less is still the figure.
    expect(said({ same: 12, near: 15, again: 14 })).toBe('32, 8 different, 2-bar figure 15 of 16')
    // Each section has one of its own.
    expect(said({ same: 8, near: 8, again: 16 })).toBe('32, 8 different, 2-bar figures')
    expect(said({ same: 6, near: 7, again: 13 })).toBe('32, 8 different, 2-bar figures 13 of 16')
    // Two bars can come in any order, and one can not.
    expect(said({ same: 16, near: 16, again: 16 }, 2)).toBe('32, 2 different, 2-bar figure')
    expect(said({ same: 16, near: 16, again: 16 }, 1)).toBe('32, all alike')
  })

  it('cuts a long name short in a table', () => {
    const name = 'a name that is as long as a name can be in here'
    const text = reportText(report({ parts: [part(name)], sections: [section(name, 1, [name])] }))
    expect(text).toContain('\na name that is as lon... |')
  })

  it('says what moved since another one, and that nothing did', () => {
    const since = (changes: string[]): string | undefined =>
      reportText(FULL, { since: { name: '@1', changes } })
        .split('\n')
        .find((line) => line.startsWith('since'))
    expect(since(['the whole +1.0 dB', '2 s longer'])).toBe(
      'since @1: the whole +1.0 dB; 2 s longer; no other figure moved by much',
    )
    expect(since([])).toBe('since @1: no figure moved by much')
    // Where nothing at all is another, that says all of it.
    for (const all of ['nothing in it is different', 'nothing in it is different but its title']) {
      expect(since([all])).toBe(`since @1: ${all}`)
    }
  })

  it('does not leave it at that no problem was found, where a listener minds something at once', () => {
    const told = (
      codes: readonly RemarkCode[],
      more: Partial<Report> = {},
      score: Score = {},
    ): string[] => {
      const remarks = codes.map((code) => ({ code, said: `"keys" has ${code}` }))
      return reportText({ ...FULL, remarks, ...more }, { score }).split('\n')
    }
    expect(told(['dry'])[0]).toMatch(/^Harbour at six: no problem found\. /)
    // What it leaves worth a look is told to them, in as many letters as where nothing is.
    expect(told(['dry']).at(-1)).toMatch(/ Ask the person to listen, and say what is above\.$/)
    expect(told([]).at(-1)).toMatch(/ Ask the person to listen before you change more\.$/)
    const [one, two] = [told(['off_the_beat', 'dry']), told(['ringing_stroke', 'held_noise'])]
    expect(one[0]).toMatch(/^Harbour at six: no problem found, but look at off_the_beat first\. /)
    expect(two[0]).toMatch(/ found, but look at ringing_stroke and held_noise first\. /)
    expect(one.at(-1)).toBe(
      'This was measured, and nobody has heard it. Answer off_the_beat unless that is meant, in three rounds at most, then ask the person to listen, and say what is left.',
    )
    expect(two.at(-1)).toMatch(/ Answer ringing_stroke and held_noise unless that is meant, in /)
    // Whoever has mostly not heard one of them is not sent to it first.
    const seldom = told(['held_noise', 'off_the_beat'], {}, { held_noise: { heard: 1, not: 5 } })
    expect(seldom[0]).toMatch(/ found, but look at off_the_beat first\. /)
    expect(seldom.at(-1)).toMatch(/ Answer off_the_beat unless that is meant, /)
    // A problem comes before it, and is what is asked for first.
    const both = told(['off_the_beat'], { problems: [problem(0)] })
    expect(both[0]).toMatch(/^Harbour at six: 1 problem\. /)
    expect(both.at(-1)).toMatch(/ Answer the problems, in three rounds at most, /)
  })

  it('says once that a part comes by no beat, where a numbered line has it with what to do', () => {
    const off = (...parts: string[]): Remark => ({
      ...{ code: 'off_the_beat', parts },
      said: `${parts.join(' and ')} by no beat`,
    })
    const remarks = [off('keys'), off('keys', 'pad')]
    const told = (its: Partial<ToMend>): string[] => {
      const toMend = [{ said: '"keys" has no tune yet.', ...its }]
      return reportText({ ...FULL, remarks }, { toMend }).split('\n')
    }
    expect(told({})).toContain('- keys by no beat')
    const text = told({ offBeat: ['keys'] })
    expect(text).toContain('1. "keys" has no tune yet.')
    expect(text).not.toContain('- keys by no beat')
    // Of another part beside it nothing was said.
    expect(text).toContain('- keys and pad by no beat')
    // What is kept has all of them.
    expect(remarks).toHaveLength(2)
  })

  it('ends with who has to listen', () => {
    expect(reportText(FULL)).toMatch(/Ask the person to listen before you change more\.$/)
    expect(reportText({ ...FULL, problems: [problem(0)] })).toMatch(
      /in three rounds at most, then ask the person to listen\.$/,
    )
  })
})

describe('what the person said is fine', () => {
  const FINE = ' (the person said of slow-lamp@7 that this is fine)'
  /** Says that they said it of what these are of, by a code or by the part that comes first. */
  const fine =
    (...those: readonly string[]) =>
    ({ code, parts = [] }: Problem | Remark): string | undefined =>
      those.includes(parts.at(0) ?? code) ? 'slow-lamp@7' : undefined
  const remarks = (['one_bar', 'narrow', 'limited', 'lopsided', 'all_play'] as const).map(
    (code) => ({ code, said: `this is ${code}` }),
  )
  const linesOf = (more: Partial<Report>, options: Parameters<typeof reportText>[1]): string[] =>
    reportText({ ...FULL, ...more }, options).split('\n')
  /** It is read beside one recording that it is like. */
  const BESIDE: ProfileReport = {
    ...{ title: 'ours', of: 1, balance: [0, 0, 0, 0, 0, 0, 0], outside: [], near: [] },
  }

  it('is said behind a problem, which comes after those that are left and has no change to it', () => {
    const at = [{ seconds: 43.2, bar: 17, section: 'chorus' }]
    const how = 'its own level goes up as well'
    const problems = [
      { ...problem(0), at, how },
      { ...problem(1), how },
    ]
    expect(linesOf({ problems }, { saidNo: fine('keys') }).slice(1, 6)).toEqual([
      `1. hidden_part: ${problem(1).said}`,
      `   change: ${JSON.stringify(problem(1).try)}`,
      `   ${how}`,
      `2. hidden_part: ${problem(0).said}, at 0:43 (bar 17)${FINE}`,
      '',
    ])
    // It leaves its place among those that are told in full to another one.
    const four = linesOf({ problems: [0, 1, 2, 4].map(problem) }, { saidNo: fine('keys', 'bass') })
    expect(four.filter((line) => /^\d\. /.test(line)).map((line) => line.slice(0, 22))).toEqual([
      ...['1. hidden_part: "drums', '2. hidden_part: "lead"', '3. hidden_part: "keys"'],
    ])
    expect(four).toContain(`and: hidden_part "bass"${FINE}`)
  })

  it('is said behind a remark, which comes after those that they seldom hear as well', () => {
    const seldom = { heard: 1, not: 4 }
    const score = { one_bar: seldom, limited: seldom }
    const told = linesOf({ remarks }, { score, saidNo: fine('narrow', 'one_bar') })
    expect(told.slice(told.indexOf('worth a look (lopsided, all_play and limited):'), -2)).toEqual([
      'worth a look (lopsided, all_play and limited):',
      ...['- this is lopsided', '- this is all_play', '- this is limited (heard 1 time in 5)'],
      `- and 2 more in the report: narrow${FINE} and one_bar (heard 1 time in 5)${FINE}`,
    ])
    const two = linesOf({ remarks: remarks.slice(0, 2) }, { score, saidNo: fine('one_bar') })
    expect(two).toContain('- this is narrow')
    expect(two).toContain(`- this is one_bar (heard 1 time in 5)${FINE}`)
    // Where nobody said so it is as it was.
    expect(linesOf({ remarks }, { score, saidNo: fine() })).toEqual(linesOf({ remarks }, { score }))
  })

  it('is said of its times alone where it is not fine at each of them, and moves nothing', () => {
    const at = [43.2, 83.1, 122.8].map((seconds, n): Moment => ({ seconds, bar: 17 + n * 16 }))
    const [keys, bass] = [{ ...problem(0), at }, problem(1)]
    const thirds: Remark = { code: 'low_thirds', said: 'it is low', at }
    /** What they said no to: the version for each of the times that they said it of. */
    const fineAt =
      (its: Problem | Remark, ...of: readonly (string | undefined)[]) =>
      (each: Problem | Remark, moment?: Moment): string | undefined =>
        each === its && moment ? of[at.indexOf(moment)] : undefined
    const said = (time: string, of = 'slow-lamp@7'): string =>
      ` (the person said of ${of} that this is fine, here at ${time})`
    const first = `1. hidden_part: ${keys.said}, worst at 0:43 (bar 17)`
    const change = `   change: ${JSON.stringify(keys.try)}`
    const problems = [keys, bass]
    const told = linesOf({ problems }, { saidNo: fineAt(keys, undefined, 'slow-lamp@7') })
    expect(told.slice(1, 4)).toEqual([
      `${first}${said('1:23 (bar 33)')}`,
      change,
      `2. hidden_part: ${bass.said}`,
    ])
    // It is left to answer, and what is left comes before what is fine at each of its times.
    expect(told.at(-1)).toContain(' Answer the problems, in three rounds at most, ')
    expect(
      linesOf({ problems }, { saidNo: fineAt(keys, 'slow-lamp@7', undefined, 'slow-lamp@7') })[1],
    ).toBe(`${first}${said('0:43 (bar 17) and 2:03 (bar 49)')}`)
    expect(linesOf({ problems }, { saidNo: fineAt(keys, 'slow-lamp@7', 'slow-lamp@6') })[1]).toBe(
      `${first}${said('0:43 (bar 17)')}${said('1:23 (bar 33)', 'slow-lamp@6')}`,
    )

    const saidNo = fineAt(thirds, 'slow-lamp@7')
    const its = [thirds, ...remarks]
    expect(linesOf({ remarks: its }, { saidNo })).toContain(`- it is low${said('0:43 (bar 17)')}`)
    // What is only named has no times, so nothing is said of one of them.
    const more = [...remarks.slice(0, 3), thirds, remarks[3]]
    expect(linesOf({ remarks: more }, { saidNo })).toContain(
      '- and 2 more in the report: low_thirds and lopsided',
    )
    const five = [0, 1, 2].map(problem)
    expect(
      linesOf({ problems: [...five, keys] }, { saidNo: fineAt(keys, 'slow-lamp@7') }),
    ).toContain('and: hidden_part "keys"')
  })

  it('is said of the bands of it that are fine by them, each with its times where it is not all of it', () => {
    const at = [43.2, 83.1, 122.8].map((seconds, n): Moment => ({ seconds, bar: 17 + n * 16 }))
    const [first, second] = at
    const lopsided: Remark = { code: 'lopsided', said: 'there is much of it', at }
    const lineOf = (...fineBands: readonly FineBand[]): string | undefined =>
      linesOf({ remarks: [lopsided] }, { fineBands }).find((line) => line.startsWith('- there'))
    const of = 'slow-lamp@7'
    const all = '- there is much of it (the person said of slow-lamp@7 that this is fine in'
    expect(lineOf({ band: 'sub', of })).toBe(`${all} sub)`)
    expect(lineOf({ band: 'sub', of, at: first }, { band: 'sub', of, at: second })).toBe(
      `${all} sub here at 0:43 (bar 17) and 1:23 (bar 33))`,
    )
    expect(lineOf({ band: 'sub', of }, { band: 'air', of, at: first })).toBe(
      `${all} sub and in air here at 0:43 (bar 17))`,
    )
    expect(lineOf({ band: 'sub', of }, { band: 'air', of: 'slow-lamp@6' })).toBe(
      `${all} sub) (the person said of slow-lamp@6 that this is fine in air)`,
    )
    // Nothing else that a report says is of a band.
    const dark: Remark = { code: 'dark', said: 'it is dark', at }
    expect(linesOf({ remarks: [dark] }, { fineBands: [{ band: 'sub', of }] })).toContain(
      '- it is dark',
    )
  })

  it('is no problem that is left to answer', () => {
    const measured = 'This was measured, and nobody has heard it. '
    const lastOf = (more: Partial<Report>, ...those: readonly string[]): string | undefined =>
      linesOf(more, { saidNo: fine(...those) }).at(-1)
    const problems = [problem(0), problem(1)]
    expect(lastOf({ problems }, 'keys', 'bass')).toBe(
      `${measured}Ask the person to listen before you change more.`,
    )
    expect(lastOf({ problems }, 'bass')).toBe(
      `${measured}Answer the problems, but for those the person said are fine, in three rounds at most, then ask the person to listen.`,
    )
    expect(lastOf({ problems })).toBe(
      `${measured}Answer the problems, in three rounds at most, then ask the person to listen.`,
    )
    // It is still to come nearer to recordings that it lies outside of, where it is told by what.
    const [profile, ranging] = ['sides', 'range'].map((figure) => ({
      ...BESIDE,
      outside: [{ figure, by: -9 }],
    }))
    expect(lastOf({ problems, profile: ranging }, 'keys', 'bass')).toBe(
      `${measured}Ask the person to listen before you change more.`,
    )
    expect(lastOf({ problems, profile }, 'keys', 'bass')).toBe(
      `${measured}Bring it nearer, in three rounds at most, then ask the person to listen.`,
    )
    expect(lastOf({ problems, profile }, 'keys')).toBe(
      `${measured}Answer the problems, but for those the person said are fine, and bring it nearer, in three rounds at most, then ask the person to listen.`,
    )
  })

  it('is said behind the code of what is told in the line on recordings', () => {
    const [NARROW, LIMITED] = [remarks[1], remarks[2]]
    const profile = { ...BESIDE, outside: [{ figure: 'sides', by: -9 }] }
    const its = { profile, remarks: [NARROW, LIMITED] }
    const lineOf = (...those: readonly string[]): string | undefined =>
      linesOf(its, { saidNo: fine(...those) }).find((line) => line.includes('beside "ours", '))
    const outside = 'outside in sides -9.0 dB from it'
    expect(lineOf('limited')).toBe(
      `narrow beside "ours", one recording alone: ${outside}; "pan" moves parts aside, and a space opens it`,
    )
    // There is nothing to do about what is fine by them, and nothing to come nearer in.
    expect(lineOf('narrow', 'limited')).toBe(
      `narrow${FINE} beside "ours", one recording alone: ${outside}`,
    )
    const told = linesOf(its, { saidNo: fine('narrow', 'limited') })
    expect(told).toContain(`- this is limited${FINE}`)
    expect(told.at(-1)).toMatch(/\. Ask the person to listen before you change more\.$/)
  })
})

describe('what the person heard before', () => {
  const OF = 'slow-lamp@7'
  const HEARD = ` (the person heard this in ${OF})`
  const FINE = ` (the person said of ${OF} that this is fine)`
  const isOf = ({ code, parts = [] }: Problem | Remark, those: readonly string[]): boolean =>
    those.includes(parts.at(0) ?? code)
  /** What they said of what these are of, by a code or by the part that comes first: that they heard it, and that it is fine. */
  const said = (heard: readonly string[], fine: readonly string[] = []) => ({
    saidYes: (its: Problem | Remark): readonly SaidOf[] => (isOf(its, heard) ? [{ of: OF }] : []),
    saidNo: (its: Problem | Remark): string | undefined => (isOf(its, fine) ? OF : undefined),
  })
  const remarks = (['one_bar', 'narrow', 'limited', 'dark', 'all_play'] as const).map((code) => ({
    ...{ code, said: `this is ${code}` },
  }))
  const BARE: Remark = { code: 'bare', said: 'there is nothing between them' }
  const linesOf = (more: Partial<Report>, options: Parameters<typeof reportText>[1]): string[] =>
    reportText({ ...FULL, ...more }, options).split('\n')
  /** The lines on what is worth a look, with the one over them. */
  const worth = (lines: readonly string[]): string[] => {
    const from = lines.findIndex((line) => line.startsWith('worth a look'))
    return lines.slice(from).filter((line) => /^(?:worth|- )/.test(line))
  }
  /** What the first line has behind the title, and the last one behind what it always says. */
  const ends = (more: Partial<Report>, options: Parameters<typeof reportText>[1]): string[] => {
    const lines = linesOf(more, options)
    return [
      lines[0].slice('Harbour at six: '.length, lines[0].indexOf('. ')),
      lines[lines.length - 1].slice('This was measured, and nobody has heard it. '.length),
    ]
  }
  const thenAsk = ', in three rounds at most, then ask the person to listen, and say what is left.'

  it('is said behind a remark, which comes before all that they said nothing of', () => {
    const score: Score = { limited: { heard: 1, not: 4 }, one_bar: { heard: 1, not: 4 } }
    expect(worth(linesOf({ remarks }, { score, ...said(['limited'], ['narrow']) }))).toEqual([
      'worth a look (limited, dark and all_play):',
      `- this is limited (heard 1 time in 5)${HEARD}`,
      ...['- this is dark', '- this is all_play'],
      `- and 2 more in the report: one_bar (heard 1 time in 5) and narrow${FINE}`,
    ])
    // Of so many that not all of them are told in full it is said behind the name as well.
    expect(
      worth(linesOf({ remarks }, said(['all_play', 'dark', 'limited', 'narrow']))).slice(-1),
    ).toEqual([`- and 2 more in the report: all_play${HEARD} and one_bar`])
    // Where nobody said so it is as it was.
    expect(linesOf({ remarks }, said([]))).toEqual(linesOf({ remarks }, {}))
  })

  it('is said of a piece that was only checked as well', () => {
    const { title, whole, piece } = FULL
    if (!piece) throw new Error('there is no piece in the report')
    const outline = { title, seconds: whole.seconds, piece, remarks }
    expect(worth(outlineText(outline, said(['limited'], ['one_bar'])).split('\n'))).toEqual([
      ...['worth a look:', `- this is limited${HEARD}`, '- this is narrow', '- this is dark'],
      `- and 2 more: all_play and one_bar${FINE}`,
    ])
    expect(outlineText(outline, said([]))).toBe(outlineText(outline))
  })

  it('is said behind a problem, which keeps its place and its change', () => {
    const problems = [0, 1, 2, 4].map(problem)
    const lines = linesOf({ problems }, said(['bass', 'lead'], ['keys']))
    expect(lines.slice(1, 8)).toEqual([
      `1. hidden_part: ${problem(1).said}${HEARD}`,
      `   change: ${JSON.stringify(problem(1).try)}`,
      `2. hidden_part: ${problem(2).said}`,
      `   change: ${JSON.stringify(problem(2).try)}`,
      `3. hidden_part: ${problem(4).said}${HEARD}`,
      `   change: ${JSON.stringify(problem(4).try)}`,
      `and: hidden_part "keys"${FINE}`,
    ])
    const five = linesOf({ problems: [0, 1, 2, 4, 5].map(problem) }, said(['counter line']))
    expect(five).toContain(`and: hidden_part "lead" and hidden_part "counter line"${HEARD}`)
  })

  it('is named in the first line and is to be answered, whether that is meant or not', () => {
    expect(ends({ remarks }, said(['limited', 'dark']))).toEqual([
      'no problem found, but look at limited and dark first',
      `Answer limited and dark${thenAsk}`,
    ])
    // It is named once, however many there are of it.
    const twice = [...remarks, { ...remarks[2], said: 'so is this' }]
    expect(ends({ remarks: twice }, said(['limited']))).toEqual([
      'no problem found, but look at limited first',
      `Answer limited${thenAsk}`,
    ])
    // What a listener minds at once can be meant for as long as nobody heard it.
    expect(ends({ remarks: [...remarks, BARE] }, said(['limited']))).toEqual([
      'no problem found, but look at limited and bare first',
      `Answer limited, and bare unless that is meant${thenAsk}`,
    ])
    expect(ends({ remarks: [...remarks, BARE] }, said(['bare']))).toEqual([
      'no problem found, but look at bare first',
      `Answer bare${thenAsk}`,
    ])
    const unlessMeant = [
      'no problem found, but look at bare first',
      `Answer bare unless that is meant${thenAsk}`,
    ]
    expect(ends({ remarks: [BARE] }, said([]))).toEqual(unlessMeant)
    // Of two parts it is named once as well, and where they heard one of them no more as what can be meant.
    const ofTwo = [BARE, { ...BARE, parts: ['lead'] }]
    expect(ends({ remarks: ofTwo }, said([]))).toEqual(unlessMeant)
    for (const heard of ['bare', 'lead']) {
      expect(ends({ remarks: ofTwo }, said([heard]))).toEqual([
        'no problem found, but look at bare first',
        'Answer bare, in three rounds at most, then ask the person to listen.',
      ])
    }
    // Nobody tells them what they said themselves, or what is fine by them.
    expect(ends({ remarks: [BARE] }, said(['bare']))[1]).toMatch(/ ask the person to listen\.$/)
    expect(ends({ remarks }, said(['dark'], ['limited', 'narrow', 'one_bar', 'all_play']))).toEqual(
      [
        'no problem found, but look at dark first',
        'Answer dark, in three rounds at most, then ask the person to listen.',
      ],
    )
  })

  it('is to be answered beside the problems that are left, which come first', () => {
    const problems = [problem(0), problem(1)]
    expect(ends({ problems, remarks }, said(['limited', 'dark']))).toEqual([
      '2 problems',
      `Answer the problems, limited and dark${thenAsk}`,
    ])
    expect(ends({ problems, remarks }, said(['limited'], ['keys']))).toEqual([
      '2 problems',
      `Answer the problems, but for those the person said are fine, and limited${thenAsk}`,
    ])
    expect(ends({ problems, remarks }, said(['limited'], ['keys', 'bass']))).toEqual([
      '2 problems, but look at limited first',
      `Answer limited${thenAsk}`,
    ])
    // A problem that they heard is one of the problems.
    expect(ends({ problems, remarks }, said(['bass']))).toEqual([
      '2 problems',
      `Answer the problems${thenAsk}`,
    ])
  })

  it('has its places where it is not all of it, and behind them those that are fine', () => {
    const at = [43.2, 83.1, 122.8].map((seconds, n): Moment => ({ seconds, bar: 17 + n * 16 }))
    const [first, second, third] = at
    const thirds: Remark = { code: 'low_thirds', said: 'it is low', at }
    const lineOf = (
      yes: readonly SaidOf[],
      no: readonly (string | undefined)[] = [],
      its = thirds,
    ): string | undefined =>
      linesOf(
        { remarks: [its] },
        {
          saidYes: (each) => (each === its ? yes : []),
          saidNo: (each, moment) => (each === its && moment ? no[at.indexOf(moment)] : undefined),
        },
      ).find((line) => line.startsWith('- it is'))
    const heard = '- it is low (the person heard this in'
    expect(lineOf([{ of: OF, at: second }])).toBe(`${heard} ${OF}, here at 1:23 (bar 33))`)
    expect(lineOf([{ of: OF, at: second }], ['slow-lamp@9', undefined, 'slow-lamp@9'])).toBe(
      `${heard} ${OF}, here at 1:23 (bar 33), and said of slow-lamp@9 that it is fine, here at 0:43 (bar 17) and 2:03 (bar 49))`,
    )
    expect(
      lineOf(
        [
          { of: OF, at: first },
          { of: 'slow-lamp@6', at: third },
        ],
        [undefined, OF],
      ),
    ).toBe(
      `${heard} ${OF}, here at 0:43 (bar 17), and in slow-lamp@6, here at 2:03 (bar 49), and said of ${OF} that it is fine, here at 1:23 (bar 33))`,
    )
    // A section that it names and has no time in is told by its name.
    expect(lineOf([{ of: OF, at: { seconds: NaN, section: 'bridge' } }])).toBe(
      `${heard} ${OF}, in bridge)`,
    )
    expect(
      lineOf([
        { of: OF, at: second },
        { of: OF, at: { seconds: NaN, section: 'bridge' } },
      ]),
    ).toBe(`${heard} ${OF}, here at 1:23 (bar 33) and in bridge)`)
    // What is wrong with an end is at the end, and not where that section or the bar of it begins.
    const end: Moment = { seconds: 97.2, lasts: 4, section: 'bridge', bar: 39 }
    const sudden: Remark = { code: 'sudden_end', said: 'it is over at once', at: [end] }
    expect(lineOf([{ of: OF, at: end }], [], sudden)).toBe(
      `- it is over at once (the person heard this in ${OF}, here at 1:41)`,
    )
    // A band is told of alone.
    const lopsided: Remark = { code: 'lopsided', said: 'it is loud down there', at }
    const [yes, fineBands] = [
      [{ of: OF, band: 'sub', at: first }],
      [{ of: 'slow-lamp@6', band: 'air' }],
    ]
    const banded = linesOf({ remarks: [lopsided] }, { saidYes: () => yes, fineBands })
    expect(banded).toContain(
      `- it is loud down there (the person heard this in ${OF}, in sub here at 0:43 (bar 17), and said of slow-lamp@6 that it is fine in air)`,
    )
  })

  it('is said behind the code of what is told in the line on recordings', () => {
    const profile: ProfileReport = {
      ...{ title: 'ours', of: 1, balance: [0, 0, 0, 0, 0, 0, 0], near: [] },
      outside: [{ figure: 'sides', by: -9 }],
    }
    const its = { profile, remarks: [1, 2, 4, 0].map((n) => remarks[n]) }
    const lines = linesOf(its, said(['narrow', 'one_bar', 'all_play']))
    expect(lines[0]).toContain(' in sides, and look at narrow, all_play and one_bar first. ')
    expect(lines.find((line) => line.includes('beside "ours", '))).toBe(
      `narrow${HEARD} beside "ours", one recording alone: outside in sides -9.0 dB from it; "pan" moves parts aside, and a space opens it`,
    )
    expect(worth(lines).slice(1, 3)).toEqual([
      ...[`- this is all_play${HEARD}`, `- this is one_bar${HEARD}`],
    ])
    expect(lines.at(-1)).toContain(
      ' Answer narrow, all_play and one_bar, and bring it nearer, in three rounds at most, ',
    )
  })
})
