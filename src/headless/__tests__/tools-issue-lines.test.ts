// How an answer lists what is wrong with a document and what was mended in
// it: what is said of several places once, and nothing that changes the music
// behind what only comes again until its section is full.

import { describe, expect, it } from 'vitest'

import { type JsonObject } from '../../core/json'
import { type Issue } from '../issues'
import { checkPiece } from '../piece/check'
import { mendedLines, wrongLines } from '../tools/issue-lines'

const mended = (path: string, message: string, more: Partial<Issue> = {}): Issue => ({
  ...{ kind: 'mended', path, message },
  ...more,
})
/** The list alone, without its head and the empty line after it. */
const linesOf = (...issues: readonly Issue[]): string[] => mendedLines(issues).slice(1, -1)

describe('what was mended', () => {
  it('has a head and an empty line after it, and is no line where nothing was', () => {
    expect(mendedLines([mended('title', 'is missing')])).toEqual([
      ...['filled in or mended:', '- title: is missing', ''],
    ])
    expect(mendedLines([{ kind: 'wrong', path: 'title', message: 'is a list' }])).toEqual([])
  })

  it('is told once where it is the same of several parts or bars', () => {
    const empty = 'holds no notes, so nothing is played'
    const short = 'holds 3 beats, so a rest of 1 was added at its end: C4:3'
    expect(
      linesOf(
        mended('sections.A.play.keys', empty),
        mended('sections.A.play.bass', short, { bar: 2 }),
        mended('sections.B.play.keys', empty),
        mended('sections.A.play.bass', short, { bar: 4 }),
        mended('sections.B.play.bass', short, { bar: 1 }),
      ),
    ).toEqual([
      `- sections.A.play.keys and sections.B.play.keys: ${empty}`,
      `- sections.A.play.bass, bars 2 and 4; sections.B.play.bass, bar 1: ${short}`,
    ])
  })

  it('names four places of it, and says how many more there are', () => {
    const all = Array.from({ length: 9 }, (_, i) => mended(`parts.p${i + 1}.level`, 'is loud'))
    expect(linesOf(...all)).toEqual([
      '- parts.p1.level, parts.p2.level, parts.p3.level, parts.p4.level and 5 more: is loud',
    ])
    // One more is named as well, since to say that there is one takes as much room.
    expect(linesOf(...all.slice(0, 5))).toEqual([
      '- parts.p1.level, parts.p2.level, parts.p3.level, parts.p4.level and parts.p5.level: is loud',
    ])
  })

  it('begins with what the music is without or has otherwise, and only then says how something was read', () => {
    expect(
      linesOf(
        mended('mix.preset', 'the chain "X" is on, and is kept as what it stands for: {}'),
        mended('parts.bass.role', '"low" was read as "bass"'),
        mended('form', 'does not name "Z", so that is not heard'),
        mended('parts.bass.level', 'a level in dB goes from -60 to 12: 30 was brought to 12'),
      ),
    ).toEqual([
      '- form: does not name "Z", so that is not heard',
      '- parts.bass.level: a level in dB goes from -60 to 12: 30 was brought to 12',
      '- mix.preset: the chain "X" is on, and is kept as what it stands for: {}',
      '- parts.bass.role: "low" was read as "bass"',
    ])
  })

  it('is cut after twelve lines, whatever each of them says of', () => {
    const lines = linesOf(...Array.from({ length: 15 }, (_, i) => mended(`p${i}`, `is ${i}`)))
    expect(lines).toHaveLength(13)
    expect(lines.at(-1)).toBe('- and 3 more')
  })
})

/** A piece of four bars to a section, in which some parts have fewer. */
const issuesOf = async (
  sections: Readonly<Record<string, JsonObject>>,
): Promise<readonly Issue[]> => {
  const parts = Object.values(sections).flatMap((play) => Object.keys(play))
  const { issues } = await checkPiece({
    ...{ title: 'A test', tempo: 100 },
    parts: Object.fromEntries(
      parts.map((name) => [name, { sound: name === 'kit' ? 'drum-kit' : 'sub-bass' }]),
    ),
    sections: Object.fromEntries(
      Object.entries(sections).map(([name, play]) => [name, { bars: 4, play }]),
    ),
    form: Object.keys(sections),
  })
  return issues
}

describe('what repeats to fill its section', () => {
  it('is told as it is where that is one part alone', async () => {
    const issues = await issuesOf({ A: { keys: 'C3:4 | D3:4' } })
    expect(linesOf(...issues)).toEqual(['- sections.A.play.keys: 2 bars repeat to fill 4'])
  })

  it('is one line after all the rest, section by section', async () => {
    const issues = await issuesOf({
      A: {
        keys: 'C3:4 | D3:4',
        bass: 'C2:4',
        kit: {
          steps: { kick: 'x---------------', snare: '.... x... .... x... | .... x... .... x.x.' },
        },
      },
      B: { bass: 'C2:4', keys: 'C3:4 | C3:4 | C3:4 | C3:3' },
    })
    expect(linesOf(...issues)).toEqual([
      '- sections.B.play.keys, bar 4: holds 3 beats where 4 fit, so a rest of 1 was added at its end: "C3:3"',
      '- what is shorter than its section repeats to fill it, with this many bars of its own: in A (4 bars) keys 2, bass 1, kit 1 of kick and 2 of snare; in B (4 bars) bass 1',
    ])
  })

  it('is no such thing where the last time is cut off: a bar is missing there, or is one too many', async () => {
    const issues = await issuesOf({
      A: { keys: 'C3:4 | D3:4 | E3:4', bass: 'C2:4', pad: 'C2:4 | C2:4' },
    })
    expect(linesOf(...issues)[0]).toBe(
      '- sections.A.play.keys: 3 bars repeat to fill 4, the last time cut off after 1',
    )
    expect(linesOf(...issues)).toHaveLength(2)
  })

  it('takes no room from anything else, however much of it there is', async () => {
    const play = Object.fromEntries(Array.from({ length: 8 }, (_, i) => [`p${i}`, 'C3:4']))
    const names = Array.from({ length: 10 }, (_, i) => `S${i}`)
    const sections = Object.fromEntries(names.map((name) => [name, play]))
    const issues = await issuesOf({ ...sections, Z: { p1: 'C3:4 | C3:4 | C3:4 | C3:3' } })
    const lines = linesOf(...issues)
    expect(lines[0]).toBe(
      '- sections.Z.play.p1, bar 4: holds 3 beats where 4 fit, so a rest of 1 was added at its end: "C3:3"',
    )
    // Sixty of the eighty are told, eight to a section.
    expect(lines.slice(1)).toEqual([
      expect.stringMatching(/: in S0 \(4 bars\) p0 1, p1 1, .*, p7 1; in S1 .*, p3 1$/),
      '- and 20 more that repeat',
    ])
  })
})

describe('what is wrong', () => {
  it('is told once where it is the same in several places, so that all of it is told', () => {
    const wrong = (path: string, message: string, bar?: number): Issue => ({
      ...{ kind: 'wrong', path, message },
      ...(bar !== undefined && { bar }),
    })
    const many = Array.from({ length: 30 }, (_, i) => wrong('chords', 'there is no "Hx"', i + 1))
    expect(wrongLines([...many, wrong('form', 'names no section')])).toEqual([
      `- chords, bars ${Array.from({ length: 24 }, (_, i) => i + 1).join(', ')} and 6 more: there is no "Hx"`,
      '- form: names no section',
    ])
  })
})
