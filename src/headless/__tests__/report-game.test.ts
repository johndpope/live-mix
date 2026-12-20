// The report on a rehearsal: what is called wrong in it and what answers that,
// and what of it is told in words. Whoever reads it has heard nothing.

import { describe, expect, it } from 'vitest'

import {
  compareReports,
  gameProblems,
  type GameReport,
  type LineReport,
  type Problem,
  type Report,
  reportText,
} from '../report'

const line = (name: string, more: Partial<LineReport> = {}): LineReport => ({
  ...{ name, askedSec: 20, fromSec: 20.1, toSec: 22.6 },
  ...{ underDb: 11.9, under: { music: 13, ambience: 18.4 }, effects: [], stings: [] },
  ...more,
})

const VILLAGE = { music: 'village', sectionSec: [3.4, 6.8], roundSec: 13.6 } as const

const GOOD: GameReport = {
  music: [
    { askedSec: 0, to: 'village', endedSec: null, beganSec: 0.15, why: 'free' },
    { askedSec: 25, to: 'chase', endedSec: 27.4, beganSec: 28.6, why: 'phrase' },
    { askedSec: 36, to: null, endedSec: 38.6, beganSec: null, why: 'phrase' },
  ],
  layers: [{ music: 'village', layer: 'drums', fromSec: 13.8, toSec: 27.4, swellSec: 1.5 }],
  neverIn: ['music.village.layers.pads'],
  passages: [
    { ...VILLAGE, layers: [], seconds: 13.6, loudness: -23.42 },
    { ...VILLAGE, layers: ['drums'], seconds: 13.6, loudness: -20 },
    // As in a report from before the length of a round was told.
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

/** What the end held down of a game that comes near to its ceiling now and then. */
const HELD: NonNullable<GameReport['heldDown']> = {
  ...{ ceiling: -1, seconds: 0.6 },
  moments: [
    {
      ...{ sec: 12.3, db: 6 },
      loud: [
        { group: 'effects', names: ['slam', 'step'] },
        { group: 'rooms', names: [] },
      ],
    },
    { sec: 4, db: 2, loud: [{ group: 'music', names: ['chase'] }] },
  ],
}

const reportOf = (its: GameReport, more: Partial<Report> = {}): Report => ({
  ...{ format: 1, title: 'Harbour', problems: gameProblems(its, undefined), remarks: [] },
  whole: {
    ...{ seconds: 40, sampleRate: 48_000, channels: 2, loudness: -19.2, loudest: -12.6 },
    ...{ momentary: -15.3, peak: -3.1, range: 6.2, width: -14.6, silence: [0.1, 0] },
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

  it('is an end that holds the peaks so far down that all else is heard to go with them', () => {
    const [worst] = HELD.moments
    const [problem, ...others] = gameProblems(
      game({ heldDown: { ...HELD, moments: [{ ...worst, db: 7.4 }, ...HELD.moments.slice(1)] } }),
      undefined,
    )
    expect(others).toEqual([])
    expect(problem).toMatchObject({ code: 'held_down', measured: 7.4, wanted: 6 })
    expect(problem.said).toBe(
      'the end holds peaks down by up to 7.4 dB, so that none comes out over -1 dBTP, and all that sounds beside them goes down as far for a moment: 7.4 dB at 12.3 s (effects: slam and step; rooms), 2.0 dB at 4 s (music: chase). In all there were such peaks for 0.6 s',
    )
    expect(problem.how).toContain('lower "level"')
    // Up to 6 dB of it is told among the figures, and is none.
    expect(codes({ heldDown: HELD })).toEqual([])
    expect(codes({ heldDown: { ...HELD, moments: [] } })).toEqual([])
  })

  it('is told by the seconds of the script where only a stretch of that is heard', () => {
    const [first, second, third] = GOOD.music
    const [worst, ...others] = HELD.moments
    const its = game({
      music: [first, { ...second, why: 'cut' }, third],
      lines: [line('welcome', { underDb: 4.5 })],
      heldDown: { ...HELD, moments: [{ ...worst, db: 7.4 }, ...others] },
    })
    const said = [
      ['is spoken at 20.1 s', ' the rest is only 4.5 dB under it'],
      ['7.4 dB at 12.3 s', ' (effects: slam and step; rooms), 2.0 dB at 4 s (music: chase)'],
      ['in the middle of a phrase at 27.4 s', ': no phrase of it ended'],
    ]
    for (const [stretch, clock] of [
      [[12, 30], ' of the script'],
      [undefined, ''],
    ] as const) {
      const problems = gameProblems({ ...its, ...(stretch && { stretch }) }, undefined)
      expect(problems).toHaveLength(said.length)
      problems.forEach((each, index) => expect(each.said).toContain(said[index].join(clock)))
    }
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

describe('a stretch of a script', () => {
  const clipped: Problem = {
    code: 'clipped',
    said: 'it is clipped',
    at: [{ seconds: 2.4, lasts: 0.1 }],
  }
  const stretches = [
    { startSec: 0, endSec: 1, loudness: -31.2 },
    { startSec: 6, endSec: 7, loudness: null },
  ]
  const told = (its: GameReport): string[] =>
    reportText(reportOf(its, { problems: [clipped], stretches })).split('\n')

  it('is told by one clock from its first problem on, which is not that of its file', () => {
    const lines = told(game({ stretch: [57, 64] }))
    expect(lines[1]).toBe('1. clipped: it is clipped, at 59.4 s of the script')
    // It is said before the first line that goes by it, and once.
    const [on] = lines.filter((each) => each.startsWith('heard is the script from 57 to 64 s'))
    expect(lines[lines.indexOf(on) + 1]).toBe('over time, in LUFS: 0:57 -31.2, 1:03 silent')
    expect(lines.filter((each) => each.includes('the file begins at'))).toEqual([on])
  })

  it('that is all of it goes by its own seconds, which are the same', () => {
    const lines = told(GOOD)
    expect(lines[1]).toBe('1. clipped: it is clipped, at 2.4 s')
    expect(lines).toContain('over time, in LUFS: 0:00 -31.2, 0:06 silent')
    expect(lines.join()).not.toContain('of the script')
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
        'whole: -19.2 LUFS, loudest moment -12.6 LUFS over 50 ms, -15.3 over 400 ms, peak -3.1 dBTP, range 6.2 LU, sides 14.6 dB under the middle',
        'each group while it is heard, in LUFS: music -22.1, ambience -31.0, effects -27.4, voice -19.0, rooms silent',
        '',
        'music | asked at | the one before ended | began | why then',
        'village | 0 | - | 0.1 | nothing else played',
        'chase | 25 | 27.4 | 28.6 | what played went on to the end of its phrase',
        'none | 36 | 38.6 | - | what played went on to the end of its phrase',
        'layers: drums of village from 13.8 to 27.4 (swells in over 1.5 s)',
        'never came in: music.village.layers.pads. Who comes in is settled shortly before a phrase begins, by where the dials have got to by then: a dial takes some seconds to glide to where it is turned. No more than 2 come in at one phrase, and one with a "chance" only now and then.',
        '',
        'music | a section lasts, in s | all of it comes again after, in s (what plays for ten minutes wants a minute or more) | layers that were in | for, in s | how loud with no line or sting over it, in LUFS (a danger wants 6 dB over the calm)',
        'village | 3.4 to 6.8 | 13.6 | none | 13.6 | -23.4',
        'village | 3.4 to 6.8 | 13.6 | drums | 13.6 | -20.0',
        'chase | 2.5 | - | none | 10 | -',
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

  it('says how long a layer swelled in, and nothing of that where it was there at once', () => {
    const its = { music: 'village', fromSec: 0.1, toSec: 9 }
    const layers = [
      { ...its, layer: 'low' },
      { ...its, layer: 'high', swellSec: 0.25 },
    ]
    expect(reportText(reportOf(game({ layers })))).toContain(
      '\nlayers: low of village from 0.1 to 9 and high of village from 0.1 to 9 (swells in over 0.25 s)\n',
    )
  })

  it('says what a danger wants only where there are two rows of music to compare', () => {
    const calm: GameReport['passages'][number] = {
      ...{ music: 'village', layers: [], seconds: 16, loudness: -23 },
      sectionSec: [8, 8],
    }
    const danger = { ...calm, layers: ['drums'], loudness: -17 }
    const head = (passages: GameReport['passages']): string | undefined =>
      reportText(reportOf(game({ passages })))
        .split('\n')
        .find((each) => each.startsWith('music | a section lasts'))
    expect(head([calm])).toMatch(/, in LUFS$/)
    expect(head([calm, danger])).toMatch(/, in LUFS \(a danger wants 6 dB over the calm\)$/)
  })

  it('tells what was said when its sounds were made, of more of them than of what is worth a look in a piece', () => {
    const remarks = Array.from({ length: 10 }, (_, n) => ({
      ...{ code: 'as_made' as const, said: `sounds.s${n}: It is silent.` },
    }))
    const text = reportText(reportOf(GOOD, { remarks }))
    expect(text).toContain('- sounds.s7: It is silent.\n- and 2 more in the report: as_made')
  })

  it('says when a sound was heard that an ambience called by itself', () => {
    const [step, ...others] = GOOD.sounds
    const owl = { ...step, name: 'owl', played: 3, dropped: {}, atSec: [12.34, 31, 52.4] }
    const text = reportText(reportOf(game({ sounds: [step, owl, ...others] })))
    expect(text).toContain('\nowl | 3, at 12.3, 31 and 52.4 | -\n')
    expect(text).toContain('\nstep | 5 | 4: ')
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

describe('what goes round in a game', () => {
  const rounds: GameReport['rounds'] = [
    { name: 'sea', ambience: 'quay', fromSec: 0.1, toSec: 40, roundSec: 26, startSec: 0.1 },
    { name: 'mill', fromSec: 12.02, toSec: 31, roundSec: 3.625, startSec: 13.3 },
    { name: 'mill', fromSec: 14, toSec: 40, roundSec: 3.625, startSec: 16.5 },
    { name: 'saw', variation: 1, fromSec: 32, toSec: 40, roundSec: 2, startSec: 33 },
    { name: 'saw', variation: 3, fromSec: 33, toSec: 40, roundSec: 1.5, startSec: 34 },
  ]

  it('has a table that says when a round of each begins', () => {
    const text = reportText(reportOf(game({ rounds })))
    expect(text).toContain(
      [
        '',
        'goes round | from | to | a round lasts, in s | the first whole one begins at',
        'sea of quay | 0.1 | 40 | 26 | 0.1',
        'mill | 12 | 31 | 3.625 | 13.3',
        'mill | 14 | 40 | 3.625 | 16.5',
        'saw (variation 1) | 32 | 40 | 2 | 33',
        'saw (variation 3) | 33 | 40 | 1.5 | 34',
        '',
      ].join('\n'),
    )
    for (const its of [GOOD, game({ rounds: [] })]) {
      expect(reportText(reportOf(its))).not.toContain('goes round')
    }
  })

  it('is told with where in its file it was wherever it is said to be loud', () => {
    const loudest: GameReport['loudest'] = [
      { sec: 31.5, lufs: -12.42, loud: [{ group: 'ambience', names: ['gull', 'sea of quay'] }] },
      {
        ...{ sec: 12.1, lufs: -15 },
        loud: [
          { group: 'effects', names: ['step', 'mill'] },
          { group: 'rooms', names: [] },
        ],
      },
      { sec: 20.8, lufs: -16.1, loud: [{ group: 'effects', names: ['mill'] }] },
    ]
    const text = reportText(reportOf(game({ loudest, rounds })))
    expect(text).toContain(
      '\nloudest, each time over 400 ms: -12.4 LUFS at 31.5 s (ambience: gull and sea of quay at 5.4 of its 26 s), -15.0 LUFS at 12.1 s (effects: step and mill at 2.4 of its 3.6 s; rooms), -16.1 LUFS at 20.8 s (effects: mill at 0.3 and 0.7 of its 3.6 s)\n',
    )
    const sawn = [{ sec: 35.7, lufs: -18, loud: [{ group: 'effects', names: ['saw'] } as const] }]
    expect(reportText(reportOf(game({ loudest: sawn, rounds })))).toContain(
      '(effects: saw (variation 1) at 0.7 of its 2 s and saw (variation 3) at 0.2 of its 1.5 s)',
    )
    expect(reportText(reportOf(GOOD))).not.toContain('loudest, each time')
    const [worst] = HELD.moments
    const heldDown = {
      ...HELD,
      moments: [{ ...worst, loud: [{ group: 'effects', names: ['mill'] } as const] }],
    }
    expect(reportText(reportOf(game({ heldDown, rounds })))).toContain(
      '6.0 dB at 12.3 s (effects: mill at 2.6 of its 3.6 s)',
    )
  })
})

describe('what the end of a game held down', () => {
  it('is told with when that was and what was loud then, once and no more', () => {
    const said = 'dB at 12.3 s (effects: slam and step; rooms), 2.0 dB at 4 s (music: chase)'
    const text = (its: GameReport) => reportText(reportOf(its))
    expect(text(game({ heldDown: HELD }))).toContain(
      `\nheld down at the end, since no peak comes out over -1 dBTP: 6.0 ${said}. In all there were such peaks for 0.6 s\n`,
    )
    const [worst, ...others] = HELD.moments
    const hard = text(game({ heldDown: { ...HELD, moments: [{ ...worst, db: 9 }, ...others] } }))
    expect(hard.split(`9.0 ${said}`)).toHaveLength(2)
    for (const its of [GOOD, game({ heldDown: { ...HELD, moments: [], seconds: 0 } })]) {
      expect(text(its)).not.toMatch(/held down|holds/)
    }
  })

  it('is told apart from another version that held more of it, or less', () => {
    const most = (db: number) =>
      reportOf(
        game({ heldDown: { ...HELD, moments: db === 0 ? [] : [{ ...HELD.moments[0], db }] } }),
        { format: 3, close: [] },
      )
    expect(compareReports(most(5.5), most(2))).toEqual([
      'its peaks are held down 3.5 dB less far at the end',
    ])
    expect(compareReports(most(0), most(2.4))).toEqual([
      'its peaks are held down 2.4 dB further at the end',
    ])
    expect(compareReports(most(2), most(2.9))).toEqual([])
    // Nobody measured it in a report from before.
    expect(compareReports(reportOf(GOOD), most(5))).toEqual([])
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
