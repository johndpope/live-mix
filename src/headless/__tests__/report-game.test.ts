// The report on a rehearsal: what is called wrong in it and what answers that,
// and what of it is told in words. Whoever reads it has heard nothing.

import { describe, expect, it } from 'vitest'

import {
  compareReports,
  gameProblems,
  type GameReport,
  type LineReport,
  type Report,
  reportText,
} from '../report'

const line = (name: string, more: Partial<LineReport> = {}): LineReport => ({
  ...{ name, askedSec: 20, fromSec: 20.1, toSec: 22.6 },
  ...{ underDb: 11.9, under: { music: 13, ambience: 18.4 }, effects: [], stings: [] },
  ...more,
})

const GOOD: GameReport = {
  music: [
    { askedSec: 0, to: 'village', endedSec: null, beganSec: 0.15, why: 'free' },
    { askedSec: 25, to: 'chase', endedSec: 27.4, beganSec: 28.6, why: 'phrase' },
    { askedSec: 36, to: null, endedSec: 38.6, beganSec: null, why: 'phrase' },
  ],
  layers: [{ music: 'village', layer: 'drums', fromSec: 13.8, toSec: 27.4 }],
  neverIn: ['music.village.layers.pads'],
  passages: [
    { music: 'village', layers: [], sectionSec: [3.4, 6.8], seconds: 13.6, loudness: -23.42 },
    { music: 'village', layers: ['drums'], sectionSec: [3.4, 6.8], seconds: 13.6, loudness: -20 },
    { music: 'chase', layers: [], sectionSec: [2.5, 2.5], seconds: 10, loudness: null },
  ],
  sounds: [
    { name: 'step', kind: 'sound', played: 5, dropped: { gap: 4, voices: 1 } },
    { name: 'won', kind: 'sting', played: 1, dropped: {} },
    { name: 'welcome', kind: 'line', played: 1, dropped: {} },
  ],
  lines: [line('welcome')],
  groups: { music: -22.1, ambience: -31, effects: -27.44, voice: -19, rooms: null },
  missing: [],
  silent: [],
  unasked: ['sounds.owl', 'ambience.forest'],
}

const game = (more: Partial<GameReport>): GameReport => ({ ...GOOD, ...more })

const reportOf = (its: GameReport, more: Partial<Report> = {}): Report => ({
  ...{ format: 1, title: 'Harbour', problems: gameProblems(its, undefined), remarks: [] },
  whole: {
    ...{ seconds: 40, sampleRate: 48_000, channels: 2, loudness: -19.2, loudest: -12.6 },
    ...{ peak: -3.1, range: 6.2, width: -14.6, silence: [0.1, 0] },
    balance: [null, null, null, null, null, null, null],
  },
  game: its,
  ...more,
})

describe('what is wrong with a rehearsal', () => {
  const codes = (more: Partial<GameReport>): string[] =>
    gameProblems(game(more), undefined).map(({ code }) => code)

  it('is nothing where all was heard, though much was dropped in between', () => {
    expect(codes({})).toEqual([])
    const silent = { name: 'bell', kind: 'sound', played: 0, dropped: { silent: 3 } } as const
    expect(codes({ sounds: [silent] })).toEqual([])
    expect(codes({ lines: [line('welcome', { underDb: null, under: {} })] })).toEqual([])
    expect(codes({ lines: [line('welcome', { underDb: 10 })] })).toEqual([])
  })

  it('is what could not be had, as the engine says it', () => {
    const said = 'The line "hello" could not be had: its file hello.wav could not be read (Gone).'
    const sounds: GameReport['sounds'] = [
      { name: 'hello', kind: 'line', played: 0, dropped: { missing: 2 } },
    ]
    const [problem, ...others] = gameProblems(game({ missing: [said], sounds }), undefined)
    expect(others).toEqual([])
    expect(problem).toMatchObject({
      ...{ code: 'missing', parts: ['hello'] },
      said: 'the line "hello" could not be had: its file hello.wav could not be read (Gone)',
      how: expect.stringContaining('"folder"') as string,
    })
    const both = gameProblems(game({ missing: [said, 'The music "band" is gone.'] }), undefined)
    expect(both.map((each) => each.said)).toEqual([
      '2 things could not be had, and what is wrong with each is said below',
    ])
    expect(reportText(reportOf(game({ missing: [said, 'The music "band" is gone.'] })))).toContain(
      `missing: ${said}\nmissing: The music "band" is gone.`,
    )
  })

  it('is what is silent, by its place in the bank', () => {
    const silent = ['sounds.door', 'lines.hello']
    const [problem, ...others] = gameProblems(game({ silent }), undefined)
    expect(others).toEqual([])
    expect(problem).toMatchObject({
      ...{ code: 'silent', parts: silent },
      said: 'nothing is heard in sounds.door and lines.hello from start to end',
    })
  })

  it('is what was asked for and never heard, with what keeps it', () => {
    const problems = gameProblems(
      game({
        sounds: [
          { name: 'gull', kind: 'sound', played: 0, dropped: { priority: 1 } },
          { name: 'bye', kind: 'line', played: 0, dropped: { late: 2 } },
          { name: 'hey', kind: 'line', played: 0, dropped: { priority: 1 } },
        ],
      }),
      undefined,
    )
    expect(problems.map(({ code, said }) => `${code}: ${said}`)).toEqual([
      'never_heard: the sound "gull" was asked for once and never heard: too much sounded that matters more',
      'never_heard: the line "bye" was asked for 2 times and never heard: it waited longer for its turn than it can',
      'never_heard: the line "hey" was asked for once and never heard: too many others waited for their turn',
    ])
    expect(problems[0].how).toContain('"priority"')
    expect(problems[1].how).toContain('30 s')
    expect(problems[1].how).toContain('"urgent": true')
  })

  it('is music that was left in the middle of a phrase', () => {
    const [first, second, third] = GOOD.music
    const music = [first, { ...second, why: 'cut' } as const, third]
    const [problem, ...others] = gameProblems(game({ music }), undefined)
    expect(others).toEqual([])
    expect(problem).toMatchObject({ code: 'cut_music', parts: ['village'] })
    expect(problem.said).toContain('"village" was left in the middle of a phrase at 27.4 s')
  })
})

describe('a line with something over it', () => {
  // What is so many dB under a voice has a tenth of its power for each ten.
  const under = (levels: readonly number[]): number =>
    -10 * Math.log10(levels.reduce((sum, db) => sum + 10 ** (-db / 10), 0))
  /** What is told of one line with this under it, in a bank that has no mix. */
  const toldOf = (its: LineReport['under'], more: Partial<LineReport> = {}) => {
    const underDb = Number(under(Object.values(its)).toFixed(1))
    const covered = line('welcome', { ...more, underDb, under: its })
    return gameProblems(game({ lines: [covered] }), undefined)[0]
  }
  /** How far the rest lies under it once the change was made. */
  const mended = (its: LineReport['under']): number => {
    const { mix } = toldOf(its).try as { mix: Record<string, number> }
    return under(Object.entries(its).map(([group, db]) => db - (mix[group] ?? 0)))
  }

  it('is told with a change to the mix that turns down what is near, and no more of it than it has to', () => {
    const its = { music: 5, ambience: 14 }
    const covered = line('welcome', { underDb: Number(under([5, 14]).toFixed(1)), under: its })
    const [problem, ...others] = gameProblems(game({ lines: [covered] }), { music: -2, voice: 1 })
    expect(others).toEqual([])
    expect(problem).toMatchObject({ code: 'covered_line', parts: ['welcome'], measured: 4.5 })
    const { mix } = problem.try as { mix: { music: number } }
    expect(Object.keys(mix)).toEqual(['music'])
    const down = -2 - mix.music
    expect(under([5 + down, 14])).toBeGreaterThanOrEqual(10)
    expect(under([5 + down - 0.5, 14])).toBeLessThan(10)
  })

  it('is told once for all of them, and the change turns down each group as far as one of them needs', () => {
    const lines = [
      line('hello', { underDb: 8, under: { music: 8 } }),
      line('welcome', { underDb: 2, under: { ambience: 2 }, fromSec: 30.14 }),
      line('bye'),
    ]
    const problems = gameProblems(game({ lines }), undefined)
    expect(problems).toHaveLength(1)
    const [{ said, parts, try: change, how }] = problems
    expect(said).toBe(
      '2 lines can hardly be understood, the worst of them "welcome": while it is spoken at 30.1 s the rest is only 2 dB under it, and from 10 dB on a voice is clear. What is nearest is ambience',
    )
    expect(parts).toEqual(['welcome', 'hello'])
    expect(change).toEqual({ mix: { ambience: -8, music: -2 } })
    expect(how).toBeUndefined()
  })

  it('is told with no change where it is an effect, which the mix would turn down for good', () => {
    const its = { music: 11, effects: -9 }
    const loud = line('hello', { underDb: -9, under: its, effects: ['lamp', 'step'] })
    const clear = line('bye', { effects: ['owl'] })
    const [{ said, try: change, how }] = gameProblems(game({ lines: [loud, clear] }), undefined)
    expect(said).toContain('the rest is 9 dB over it')
    expect(said).toContain('What is nearest is effects')
    expect(change).toBeUndefined()
    expect(how).toContain('"level"')
    expect(how).toMatch(/lamp and step$/)
    // The music is too near as well, and is turned down as if there were no effect.
    const both = line('hello', { underDb: 1.6, under: { music: 7, effects: 3 } })
    const [problem] = gameProblems(game({ lines: [both] }), undefined)
    expect(problem.try).toEqual({ mix: { music: -3 } })
    expect(problem.how).toContain('"level"')
  })

  it('is told with no change where a sting is laid over it, since the mix would turn down all music', () => {
    const its = { music: 1, ambience: 4 }
    const covered = line('hello', { underDb: -0.8, under: its, stings: ['won'], effects: ['step'] })
    const [{ said, try: change, how }] = gameProblems(game({ lines: [covered] }), undefined)
    expect(said).toContain('What is nearest is music and ambience')
    expect(change).toEqual({ mix: { ambience: -6 } })
    expect(how).toMatch(/Here that is won$/)
    // The music that is too near to a line with no sting over it is turned down.
    const other = line('bye', { underDb: 7, under: { music: 7 } })
    const [problem] = gameProblems(game({ lines: [covered, other] }), undefined)
    expect(problem.try).toEqual({ mix: { ambience: -6, music: -3 } })
  })

  it('is told with a change that is enough where only all of it together is too near', () => {
    const its = { music: 11, ambience: 12 }
    expect(toldOf(its).try).toEqual({ mix: { music: -2.5, ambience: -1.5 } })
    expect(mended(its)).toBeGreaterThanOrEqual(10)
    // What lies far away already is not turned down for what is near.
    expect(toldOf({ music: -4, ambience: 25 }).try).toEqual({ mix: { music: -14.5 } })
  })

  it('is told with a change that is enough with the effects that sound just then', () => {
    for (const its of [
      { music: 5, effects: 20 },
      { music: 10, effects: 20 },
      { music: 11, ambience: 14, effects: 14 },
    ]) {
      expect(toldOf(its).how).toBeUndefined()
      expect(mended(its)).toBeGreaterThanOrEqual(10)
    }
  })

  it('is told of an effect that leaves too little to the rest, though each is far enough away by itself', () => {
    const { try: change, how } = toldOf({ music: 12, effects: 12 }, { effects: ['step'] })
    expect(change).toBeUndefined()
    expect(how).toMatch(/Here that is step$/)
  })

  it('is never told without a word on what answers it', () => {
    const levels = [3, 9.9, 10.1, 11.4, 12.9, 13.1, 16, 30]
    for (const music of levels) {
      for (const ambience of levels) {
        for (const effects of levels) {
          if (under([music, ambience, effects]) >= 9.95) continue
          const its = { music, ambience, effects }
          const { try: change, how } = toldOf(its)
          expect(change ?? how, JSON.stringify(its)).toBeDefined()
          if (how === undefined) expect(mended(its)).toBeGreaterThanOrEqual(10)
        }
      }
    }
  })
})

describe('a rehearsal in words', () => {
  it('has its verdict first, then a table of the music, of the sounds and of the lines', () => {
    expect(reportText(reportOf(GOOD))).toBe(
      [
        'Harbour: no problem found. 40.0 s, 2 channels, 48 kHz',
        '',
        'whole: -19.2 LUFS, loudest moment -12.6 LUFS, peak -3.1 dBTP, range 6.2 LU, sides 14.6 dB under the middle',
        'each group while it is heard, in LUFS: music -22.1, ambience -31.0, effects -27.4, voice -19.0, rooms silent',
        '',
        'music | asked at | the one before ended | began | why then',
        'village | 0 | - | 0.1 | nothing else played',
        'chase | 25 | 27.4 | 28.6 | what played went on to the end of its phrase',
        'none | 36 | 38.6 | - | what played went on to the end of its phrase',
        'layers: drums of village from 13.8 to 27.4',
        'never came in: music.village.layers.pads. Who comes in is settled shortly before a phrase begins, by where the dials have got to by then: a dial takes some seconds to glide to where it is turned. No more than 2 come in at one phrase, and one with a "chance" only now and then.',
        '',
        'music | a section lasts, in s | layers that were in | for, in s | how loud with no line or sting over it, in LUFS',
        'village | 3.4 to 6.8 | none | 13.6 | -23.4',
        'village | 3.4 to 6.8 | drums | 13.6 | -20.0',
        'chase | 2.5 | none | 10 | -',
        '',
        'sound | played | dropped',
        'step | 5 | 4: too soon after the one before; 1: as many of it as may sound at once were sounding',
        'won (sting) | 1 | -',
        'welcome (line) | 1 | -',
        '',
        'line | asked at | spoken | the rest under it, in dB',
        'welcome | 20 | 20.1 to 22.6 | 11.9: music 13.0 and ambience 18.4',
        '',
        'never asked for: sounds.owl and ambience.forest',
        '',
        'This was measured, and nobody has heard it. Ask the person to listen before you change more.',
      ].join('\n'),
    )
  })

  it('tells what was said when its sounds were made, of more of them than of what is worth a look in a piece', () => {
    const remarks = Array.from({ length: 10 }, (_, n) => ({
      ...{ code: 'as_made' as const, said: `sounds.s${n}: It is silent.` },
    }))
    const text = reportText(reportOf(GOOD, { remarks }))
    expect(text).toContain('- sounds.s7: It is silent.\n- and 2 more in the report: as_made')
  })

  it('names the sounds that an ambience had and did not call, which nobody has heard', () => {
    const silent = (name: string, more: Partial<GameReport['sounds'][number]> = {}) => ({
      ...{ name, kind: 'sound' as const, played: 0, dropped: {} },
      ...more,
    })
    const [step] = GOOD.sounds
    const others = [silent('bell', { dropped: { silent: 1 } }), silent('bye', { kind: 'line' })]
    const text = reportText(reportOf(game({ sounds: [step, silent('owl'), ...others] })))
    expect(text).toContain(
      '\nnot called by the ambience in this time: owl. Have the script play it once, or nobody has heard it.\n',
    )
    const both = reportText(reportOf(game({ sounds: [silent('owl'), silent('gull')] })))
    expect(both).toContain(
      'owl and gull. Have the script play each once, or nobody has heard them.',
    )
    expect(reportText(reportOf(GOOD))).not.toContain('not called')
  })

  it('stays short where a game has much in it, with what was dropped before the rest', () => {
    const sounds = Array.from({ length: 60 }, (_, n) => ({
      ...{ name: `sound ${n}`, kind: 'sound' as const, played: 1 },
      dropped: n === 50 ? { gap: 2 } : {},
    }))
    const text = reportText(reportOf(game({ sounds })))
    const head = 'sound | played | dropped\nsound 50 | 1 | 2: too soon after the one before'
    expect(text).toContain(`${head}\nsound 0 | 1 | -\nsound 1 | 1 | -`)
    expect(text).toContain('sound 22 | 1 | -\nand 36 more in the report')
    expect(text).not.toContain('sound 23')
  })
})

describe('two rehearsals of one script', () => {
  it('that came to the same are not different', () => {
    expect(compareReports(reportOf(GOOD), reportOf(GOOD))).toEqual([])
  })

  it('are told apart by their groups, their lines, their music and how often a sound was heard', () => {
    const [first, second, third] = GOOD.music
    const [step, ...others] = GOOD.sounds
    const after = game({
      groups: { ...GOOD.groups, music: -26.1, voice: -19.2 },
      lines: [line('welcome', { underDb: 15.4 })],
      music: [first, { ...second, beganSec: 26.2 }, third],
      sounds: [{ ...step, played: 9 }, ...others],
    })
    expect(compareReports(reportOf(GOOD), reportOf(after))).toEqual([
      'music -4.0 dB',
      'the rest under "welcome" 3.5 dB further down',
      'the music "chase" 2.4 s sooner',
      'heard: step 9 times where it was 5 times',
    ])
  })

  it('are as far apart as their figures read, however a number is kept', () => {
    const [village, ...others] = GOOD.music
    const began = (beganSec: number) =>
      reportOf(game({ music: [{ ...village, beganSec }, ...others] }))
    // A tenth of a second lies between the two, and taken from each other they come out a hair short of it.
    for (const [was, is] of [
      [0.05, 0.15],
      [0.11, 0.21],
      [17.6, 17.7],
    ] as const) {
      expect(is - was).toBeLessThan(0.1)
      expect(compareReports(began(was), began(is))).toEqual(['the music "village" 0.1 s later'])
    }
    const under = (underDb: number) => reportOf(game({ lines: [line('welcome', { underDb })] }))
    expect(compareReports(under(3.1), under(4.1))).toEqual([
      'the rest under "welcome" 1 dB further down',
    ])
  })

  it('say of a sound that was heard once, or never, that it was', () => {
    const heard = (...played: number[]) =>
      reportOf(
        game({
          sounds: played.map((each, n) => ({
            ...{ name: `sound ${n}`, kind: 'sound' as const, played: each, dropped: {} },
          })),
        }),
      )
    expect(compareReports(heard(1, 5, 0), heard(5, 1, 1))).toEqual([
      'heard: sound 0 5 times where it was once, sound 1 once where it was 5 times and sound 2 once where it was never',
    ])
  })
})
